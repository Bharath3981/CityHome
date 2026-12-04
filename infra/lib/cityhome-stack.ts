// The back end of the shop on AWS. The web app (Next.js) is hosted separately and calls the API.
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import * as cdk from "aws-cdk-lib";
import * as apigw from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import * as codebuild from "aws-cdk-lib/aws-codebuild";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as elasticache from "aws-cdk-lib/aws-elasticache";
import * as events from "aws-cdk-lib/aws-events";
import * as targets from "aws-cdk-lib/aws-events-targets";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import * as rds from "aws-cdk-lib/aws-rds";
import { Asset } from "aws-cdk-lib/aws-s3-assets";
import * as secrets from "aws-cdk-lib/aws-secretsmanager";
import * as sns from "aws-cdk-lib/aws-sns";
import { EmailSubscription } from "aws-cdk-lib/aws-sns-subscriptions";
import * as sqs from "aws-cdk-lib/aws-sqs";
import type { Construct } from "constructs";

const API_DIR = join(fileURLToPath(new URL(".", import.meta.url)), "../../apps/api");
const { Duration, RemovalPolicy } = cdk;

export interface CityHomeProps extends cdk.StackProps {
  webOrigin: string;
  alarmEmail?: string;
  mailFrom?: string; // an address or domain verified in SES; without it no email function is made
  redis: boolean;
}

export class CityHomeStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: CityHomeProps) {
    super(scope, id, { ...props, terminationProtection: true });

    // ---------- network ----------
    // The database has no way to or from the internet. The functions go out (Stripe, AWS) through one NAT gateway.
    const vpc = new ec2.Vpc(this, "Vpc", {
      maxAzs: 2,
      natGateways: 1,
      subnetConfiguration: [
        { name: "public", subnetType: ec2.SubnetType.PUBLIC, cidrMask: 24 },
        { name: "app", subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS, cidrMask: 22 },
        { name: "data", subnetType: ec2.SubnetType.PRIVATE_ISOLATED, cidrMask: 24 },
      ],
      gatewayEndpoints: { dynamodb: { service: ec2.GatewayVpcEndpointAwsService.DYNAMODB } },
    });
    const appGroup = new ec2.SecurityGroup(this, "AppGroup", { vpc, description: "functions and migrations" });

    // ---------- data ----------
    const database = new rds.DatabaseInstance(this, "Database", {
      engine: rds.DatabaseInstanceEngine.postgres({ version: rds.PostgresEngineVersion.VER_15 }),
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      databaseName: "cityhome",
      credentials: rds.Credentials.fromGeneratedSecret("cityhome"),
      allocatedStorage: 20,
      storageEncrypted: true,
      publiclyAccessible: false,
      backupRetention: Duration.days(7),
      deletionProtection: true,
      removalPolicy: RemovalPolicy.SNAPSHOT,
    });
    database.connections.allowDefaultPortFrom(appGroup);

    const carts = new dynamodb.Table(this, "Carts", {
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: "ttl",
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      removalPolicy: RemovalPolicy.RETAIN,
    });

    let redisUrl: string | undefined;
    if (props.redis) {
      const group = new ec2.SecurityGroup(this, "RedisGroup", { vpc, allowAllOutbound: false });
      group.addIngressRule(appGroup, ec2.Port.tcp(6379));
      const subnets = new elasticache.CfnSubnetGroup(this, "RedisSubnets", { description: "data subnets", subnetIds: vpc.isolatedSubnets.map((s) => s.subnetId) });
      const cache = new elasticache.CfnCacheCluster(this, "Redis", {
        engine: "redis",
        cacheNodeType: "cache.t4g.micro",
        numCacheNodes: 1,
        cacheSubnetGroupName: subnets.ref,
        vpcSecurityGroupIds: [group.securityGroupId],
      });
      redisUrl = `redis://${cache.attrRedisEndpointAddress}:${cache.attrRedisEndpointPort}`;
    }

    // JWT_SECRET is generated. The Stripe TEST keys are typed into the secret by hand after the first deploy.
    const appSecret = new secrets.Secret(this, "AppSecret", {
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ STRIPE_SECRET_KEY: "", STRIPE_PUBLISHABLE_KEY: "", STRIPE_WEBHOOK_SECRET: "" }),
        generateStringKey: "JWT_SECRET",
        passwordLength: 64,
        excludePunctuation: true,
      },
    });

    // ---------- events ----------
    const deadLetters = new sqs.Queue(this, "EmailDeadLetters", { retentionPeriod: Duration.days(14), enforceSSL: true });
    const emailQueue = new sqs.Queue(this, "EmailQueue", {
      visibilityTimeout: Duration.seconds(180), // six times the function's time limit
      deadLetterQueue: { queue: deadLetters, maxReceiveCount: 5 },
      enforceSSL: true,
    });
    const bus = new events.EventBus(this, "Bus");
    new events.Rule(this, "OrderEvents", {
      eventBus: bus,
      eventPattern: { source: ["cityhome.api"] },
      // the queue gets only the detail: the same message the local worker reads
      targets: [new targets.SqsQueue(emailQueue, { message: events.RuleTargetInput.fromEventPath("$.detail") })],
    });

    // ---------- functions ----------
    const functions: NodejsFunction[] = [];
    const fn = (name: string, file: string, environment: Record<string, string>, timeout = 30) => {
      const made = new NodejsFunction(this, name, {
        entry: join(API_DIR, `src/lambda/${file}.ts`),
        projectRoot: API_DIR,
        depsLockFilePath: join(API_DIR, "yarn.lock"),
        runtime: lambda.Runtime.NODEJS_22_X,
        architecture: lambda.Architecture.ARM_64,
        memorySize: 512,
        timeout: Duration.seconds(timeout),
        tracing: lambda.Tracing.ACTIVE,
        logGroup: new logs.LogGroup(this, `${name}Logs`, { retention: logs.RetentionDays.ONE_MONTH }),
        vpc,
        vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
        securityGroups: [appGroup],
        environment: {
          NODE_ENV: "production",
          NODE_OPTIONS: "--enable-source-maps",
          WEB_ORIGIN: props.webOrigin,
          CART_TABLE: carts.tableName,
          DB_SECRET_ARN: database.secret!.secretArn,
          APP_SECRET_ARN: appSecret.secretArn,
          ...(redisUrl ? { REDIS_URL: redisUrl } : {}),
          ...environment,
        },
        bundling: {
          target: "node22",
          sourceMap: true,
          // Prisma needs its engine and schema next to the code
          commandHooks: {
            beforeBundling: () => [],
            beforeInstall: () => [],
            afterBundling: (inputDir, outputDir) => [
              `cp ${inputDir}/node_modules/.prisma/client/libquery_engine-linux-arm64-openssl-3.0.x.so.node ${outputDir}/`,
              `cp ${inputDir}/node_modules/.prisma/client/schema.prisma ${outputDir}/`,
            ],
          },
        },
      });
      database.secret!.grantRead(made);
      appSecret.grantRead(made);
      functions.push(made);
      return made;
    };

    const api = fn("Api", "api", {});
    carts.grantReadWriteData(api);

    const publisher = fn("Publisher", "publish", { EVENT_BUS: bus.eventBusName }, 50);
    bus.grantPutEventsTo(publisher);
    const sweeper = fn("Sweeper", "sweep", {}, 50);
    for (const [name, target] of [["PublishEveryMinute", publisher], ["SweepEveryMinute", sweeper]] as const) {
      new events.Rule(this, name, { schedule: events.Schedule.rate(Duration.minutes(1)), targets: [new targets.LambdaFunction(target)] });
    }

    if (props.mailFrom) {
      const mailer = fn("Mailer", "email", { MAIL_FROM: props.mailFrom });
      mailer.addEventSource(new SqsEventSource(emailQueue, { batchSize: 5, reportBatchItemFailures: true }));
      // only this sender
      mailer.addToRolePolicy(
        new iam.PolicyStatement({ actions: ["ses:SendEmail"], resources: [this.formatArn({ service: "ses", resource: "identity", resourceName: "*" })], conditions: { StringEquals: { "ses:FromAddress": props.mailFrom } } }),
      );
    }

    // ---------- the public address ----------
    const http = new apigw.HttpApi(this, "HttpApi", { defaultIntegration: new HttpLambdaIntegration("ApiIntegration", api) });
    (http.defaultStage!.node.defaultChild as apigw.CfnStage).defaultRouteSettings = { throttlingRateLimit: 50, throttlingBurstLimit: 100 };

    // ---------- database migrations ----------
    // The database is private, so migrations run inside the network: aws codebuild start-build --project-name <output>
    const source = new Asset(this, "MigrationSource", { path: API_DIR, exclude: ["node_modules", "dist", "coverage", ".mail", ".env", ".env.*", "test", "*.log"] });
    const secretVar = (field: string) => ({ type: codebuild.BuildEnvironmentVariableType.SECRETS_MANAGER, value: `${database.secret!.secretArn}:${field}` });
    const migrate = new codebuild.Project(this, "Migrate", {
      source: codebuild.Source.s3({ bucket: source.bucket, path: source.s3ObjectKey }),
      environment: { buildImage: codebuild.LinuxArmBuildImage.AMAZON_LINUX_2023_STANDARD_3_0 },
      vpc,
      subnetSelection: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      securityGroups: [appGroup],
      environmentVariables: { DB_USER: secretVar("username"), DB_PASSWORD: secretVar("password"), DB_HOST: secretVar("host") },
      buildSpec: codebuild.BuildSpec.fromObject({
        version: "0.2",
        phases: {
          install: { "runtime-versions": { nodejs: 22 }, commands: ["yarn install --frozen-lockfile"] },
          build: {
            commands: [
              'export DATABASE_URL="postgresql://$DB_USER:$(node -p \'encodeURIComponent(process.env.DB_PASSWORD)\')@$DB_HOST:5432/cityhome?sslmode=require"',
              "yarn db:deploy",
            ],
          },
        },
      }),
    });
    database.secret!.grantRead(migrate);

    // ---------- alarms ----------
    const topic = new sns.Topic(this, "Alarms", { enforceSSL: true });
    if (props.alarmEmail) topic.addSubscription(new EmailSubscription(props.alarmEmail));
    const alarm = (name: string, metric: cloudwatch.IMetric, threshold: number, description: string, periods = 1, below = false) =>
      new cloudwatch.Alarm(this, name, {
        metric,
        threshold,
        evaluationPeriods: periods,
        alarmDescription: `${description} See docs/RUNBOOK.md#${name.toLowerCase()}`,
        comparisonOperator: below ? cloudwatch.ComparisonOperator.LESS_THAN_THRESHOLD : cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(new SnsAction(topic));
    const every5 = { period: Duration.minutes(5) };

    alarm("Api5xx", http.metricServerError({ ...every5, statistic: "Sum" }), 5, "The API is failing.");
    alarm("ApiSlow", http.metricLatency({ ...every5, statistic: "p95" }), 2000, "The API is slow.", 3);
    for (const f of functions) alarm(`${f.node.id}Errors`, f.metricErrors({ ...every5, statistic: "Sum" }), 0, "A function failed.", 2);
    alarm("DeadLetters", deadLetters.metricApproximateNumberOfMessagesVisible({ ...every5, statistic: "Maximum" }), 0, "Messages could not be handled.");
    alarm("QueueOld", emailQueue.metricApproximateAgeOfOldestMessage({ ...every5, statistic: "Maximum" }), 300, "Emails are waiting too long.", 2);
    alarm("DatabaseBusy", database.metricCPUUtilization(every5), 80, "The database is busy.", 3);
    alarm("DatabaseFull", database.metricFreeStorageSpace(every5), 2 * 1024 ** 3, "The database is running out of disk.", 1, true);

    // Real visitors' Web Vitals, from the API's log lines (Phase 9).
    for (const vital of ["LCP", "INP", "CLS"]) {
      const metric = new logs.MetricFilter(this, `Vital${vital}`, {
        logGroup: api.logGroup,
        metricNamespace: "CityHome",
        metricName: vital,
        filterPattern: logs.FilterPattern.stringValue("$.vital.name", "=", vital),
        metricValue: "$.vital.value",
      }).metric({ ...every5, period: Duration.hours(1), statistic: "p75" });
      if (vital === "LCP") alarm("SlowPages", metric, 2500, "Pages show their content too slowly for visitors.", 3);
    }

    new cdk.CfnOutput(this, "ApiUrl", { value: http.apiEndpoint });
    new cdk.CfnOutput(this, "MigrationProject", { value: migrate.projectName });
    new cdk.CfnOutput(this, "AppSecretName", { value: appSecret.secretName });
    new cdk.CfnOutput(this, "AlarmTopic", { value: topic.topicArn });
  }
}
