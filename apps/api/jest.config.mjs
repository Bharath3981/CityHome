/** API tests: the real Express app against a real Postgres test database. @type {import("jest").Config} */
export default {
  testEnvironment: "node",
  roots: ["<rootDir>/test"],
  // SWC turns TypeScript into CommonJS, which Jest runs without experimental flags.
  transform: {
    "^.+\\.ts$": ["@swc/jest", { jsc: { parser: { syntax: "typescript" }, target: "es2022" }, module: { type: "commonjs" } }],
  },
  // Source files import "./x.js" (ES modules) although the file on disk is "x.ts".
  moduleNameMapper: { "^(\\.{1,2}/.*)\\.js$": "$1" },
  globalSetup: "<rootDir>/test/global-setup.ts",
  setupFiles: ["<rootDir>/test/env.ts"],
  setupFilesAfterEnv: ["<rootDir>/test/after-env.ts"],
  maxWorkers: 1, // the test files share one database
  clearMocks: true,
  restoreMocks: true,
};
