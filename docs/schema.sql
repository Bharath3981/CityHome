-- City Home (learning demo): PostgreSQL schema, design version 1.
-- Money is an integer in cents. Carts are NOT here: they live in DynamoDB with a time-to-live (see ARCHITECTURE.md).

CREATE TYPE location_kind  AS ENUM ('WAREHOUSE','SHOWROOM');
CREATE TYPE fulfilment     AS ENUM ('DELIVERY','PICKUP');
CREATE TYPE order_status   AS ENUM ('PENDING_PAYMENT','PAYMENT_FAILED','CONFIRMED','PREPARING',
                                    'PARTIALLY_SHIPPED','SHIPPED','DELIVERED','CANCELLED');
CREATE TYPE payment_status AS ENUM ('REQUIRES_PAYMENT','PROCESSING','SUCCEEDED','FAILED','CANCELLED');
CREATE TYPE reservation_status AS ENUM ('HELD','CONSUMED','RELEASED');
CREATE TYPE return_status  AS ENUM ('REQUESTED','APPROVED','REJECTED','RECEIVED','REFUNDED');

-- ---------- people ----------
CREATE TABLE app_user (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email              text NOT NULL UNIQUE CHECK (email = lower(email)),
  name               text NOT NULL,
  password_hash      text,                       -- null for social login
  role               text NOT NULL DEFAULT 'CUSTOMER' CHECK (role IN ('CUSTOMER','STAFF','MANAGER','ADMIN')),
  stripe_customer_id text UNIQUE,
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE address (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  line1       text NOT NULL,
  line2       text,
  city        text NOT NULL,
  state       text NOT NULL,
  postal_code text NOT NULL,
  phone       text NOT NULL,
  is_default  boolean NOT NULL DEFAULT false
);
CREATE INDEX address_user_idx ON address(user_id);
CREATE UNIQUE INDEX address_one_default_idx ON address(user_id) WHERE is_default;

-- ---------- catalog ----------
CREATE TABLE category (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES category(id),
  name      text NOT NULL,
  slug      text NOT NULL UNIQUE,
  position  int  NOT NULL DEFAULT 0
);

CREATE TABLE brand (
  id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE
);

CREATE TABLE collection (                         -- "the Sunrise collection"
  id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE
);

CREATE TABLE product (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number        bigint GENERATED ALWAYS AS IDENTITY UNIQUE,   -- used in the address: /product/<number>/<slug>
  category_id   uuid NOT NULL REFERENCES category(id),
  brand_id      uuid REFERENCES brand(id),
  collection_id uuid REFERENCES collection(id),
  name          text NOT NULL,
  slug          text NOT NULL,
  description   text NOT NULL DEFAULT '',
  specs         jsonb NOT NULL DEFAULT '{}',
  status        text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','ARCHIVED')),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX product_category_idx ON product(category_id) WHERE status = 'PUBLISHED';

CREATE TABLE variant (                            -- one color or size: the thing you can buy
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id       uuid NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  sku              text NOT NULL UNIQUE,
  color_name       text NOT NULL,
  color_hex        text CHECK (color_hex ~ '^#[0-9a-fA-F]{6}$'),
  material         text,
  width_in         numeric(6,2),
  height_in        numeric(6,2),
  depth_in         numeric(6,2),
  price_minor      bigint NOT NULL CHECK (price_minor >= 0),
  compare_at_minor bigint CHECK (compare_at_minor >= price_minor),   -- the struck-through price
  currency         char(3) NOT NULL DEFAULT 'USD',
  active           boolean NOT NULL DEFAULT true
);
CREATE INDEX variant_product_idx ON variant(product_id);

CREATE TABLE product_media (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES variant(id) ON DELETE CASCADE,
  kind       text NOT NULL DEFAULT 'IMAGE' CHECK (kind IN ('IMAGE','VIDEO')),
  s3_key     text NOT NULL,
  alt_text   text NOT NULL,                       -- required: accessibility
  position   int  NOT NULL DEFAULT 0
);

-- ---------- where stock is, and where we deliver ----------
CREATE TABLE location (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind        location_kind NOT NULL,
  name        text NOT NULL,
  postal_code text NOT NULL,
  timezone    text NOT NULL
);

CREATE TABLE delivery_zone (
  postal_code  text PRIMARY KEY,
  warehouse_id uuid NOT NULL REFERENCES location(id),
  lead_days    int NOT NULL CHECK (lead_days >= 0),
  fee_minor    bigint NOT NULL DEFAULT 0 CHECK (fee_minor >= 0)
);

CREATE TABLE delivery_day (                       -- how many deliveries one warehouse can do on a date
  warehouse_id uuid NOT NULL REFERENCES location(id),
  day          date NOT NULL,
  capacity     int NOT NULL CHECK (capacity >= 0),
  booked       int NOT NULL DEFAULT 0 CHECK (booked >= 0),
  PRIMARY KEY (warehouse_id, day),
  CHECK (booked <= capacity)
);

CREATE TABLE inventory (
  location_id uuid NOT NULL REFERENCES location(id),
  variant_id  uuid NOT NULL REFERENCES variant(id),
  on_hand     int NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
  reserved    int NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  PRIMARY KEY (location_id, variant_id),
  CHECK (reserved <= on_hand)                     -- the database refuses to oversell
);

-- ---------- promotions ----------
CREATE TABLE coupon (
  code               text PRIMARY KEY,
  kind               text NOT NULL CHECK (kind IN ('PERCENT','AMOUNT','FREE_DELIVERY')),
  value              bigint NOT NULL CHECK (value >= 0),
  min_subtotal_minor bigint NOT NULL DEFAULT 0,
  max_redemptions    int,
  per_user_limit     int NOT NULL DEFAULT 1,
  starts_at          timestamptz NOT NULL,
  ends_at            timestamptz NOT NULL
);

-- ---------- orders ----------
CREATE TABLE customer_order (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number           bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  user_id          uuid REFERENCES app_user(id),            -- null: guest checkout
  email            text NOT NULL,
  status           order_status NOT NULL DEFAULT 'PENDING_PAYMENT',
  fulfilment       fulfilment NOT NULL,
  location_id      uuid NOT NULL REFERENCES location(id),   -- warehouse, or the pickup showroom
  promised_date    date NOT NULL,
  delivery_address jsonb,                                   -- a copy, not a link
  coupon_code      text REFERENCES coupon(code),
  subtotal_minor   bigint NOT NULL,
  discount_minor   bigint NOT NULL DEFAULT 0,
  tax_minor        bigint NOT NULL DEFAULT 0,
  delivery_minor   bigint NOT NULL DEFAULT 0,
  total_minor      bigint NOT NULL CHECK (total_minor >= 0),
  currency         char(3) NOT NULL DEFAULT 'USD',
  version          int NOT NULL DEFAULT 1,                  -- optimistic locking
  placed_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (total_minor = subtotal_minor - discount_minor + tax_minor + delivery_minor),
  CHECK (fulfilment = 'PICKUP' OR delivery_address IS NOT NULL)
);
CREATE INDEX order_user_idx ON customer_order(user_id, placed_at DESC);
CREATE INDEX order_queue_idx ON customer_order(location_id, status, promised_date);

CREATE TABLE order_item (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id         uuid NOT NULL REFERENCES customer_order(id) ON DELETE CASCADE,
  variant_id       uuid NOT NULL REFERENCES variant(id),
  sku              text NOT NULL,                  -- snapshot at purchase time
  name             text NOT NULL,
  unit_price_minor bigint NOT NULL,
  quantity         int NOT NULL CHECK (quantity > 0),
  line_total_minor bigint NOT NULL
);
CREATE INDEX order_item_order_idx ON order_item(order_id);

CREATE TABLE shipment (                            -- one order can arrive in several deliveries
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id       uuid NOT NULL REFERENCES customer_order(id) ON DELETE CASCADE,
  scheduled_date date NOT NULL,
  shipped_at     timestamptz,
  delivered_at   timestamptz
);

CREATE TABLE shipment_item (
  shipment_id   uuid NOT NULL REFERENCES shipment(id) ON DELETE CASCADE,
  order_item_id uuid NOT NULL REFERENCES order_item(id),
  quantity      int NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (shipment_id, order_item_id)
);

CREATE TABLE order_status_history (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id    uuid NOT NULL REFERENCES customer_order(id) ON DELETE CASCADE,
  from_status order_status,
  to_status   order_status NOT NULL,
  changed_by  uuid REFERENCES app_user(id),        -- null: the system
  note        text,
  changed_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE stock_reservation (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id    uuid NOT NULL REFERENCES customer_order(id) ON DELETE CASCADE,
  location_id uuid NOT NULL,
  variant_id  uuid NOT NULL,
  quantity    int NOT NULL CHECK (quantity > 0),
  status      reservation_status NOT NULL DEFAULT 'HELD',
  expires_at  timestamptz,                          -- set while unpaid
  FOREIGN KEY (location_id, variant_id) REFERENCES inventory(location_id, variant_id)
);
CREATE INDEX reservation_expiry_idx ON stock_reservation(expires_at) WHERE status = 'HELD';

CREATE TABLE coupon_redemption (
  coupon_code text NOT NULL REFERENCES coupon(code),
  order_id    uuid NOT NULL UNIQUE REFERENCES customer_order(id) ON DELETE CASCADE,
  email       text NOT NULL,
  PRIMARY KEY (coupon_code, order_id)
);

-- ---------- money ----------
CREATE TABLE payment (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id                 uuid NOT NULL REFERENCES customer_order(id),
  stripe_payment_intent_id text NOT NULL UNIQUE,
  method_type              text,                    -- card, affirm, paypal (as Stripe reports it)
  status                   payment_status NOT NULL DEFAULT 'REQUIRES_PAYMENT',
  amount_minor             bigint NOT NULL CHECK (amount_minor > 0),
  refunded_minor           bigint NOT NULL DEFAULT 0 CHECK (refunded_minor >= 0),
  currency                 char(3) NOT NULL DEFAULT 'USD',
  created_at               timestamptz NOT NULL DEFAULT now(),
  CHECK (refunded_minor <= amount_minor)            -- never give back more than was paid
);
CREATE INDEX payment_order_idx ON payment(order_id);

CREATE TABLE return_request (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL REFERENCES order_item(id),
  quantity      int NOT NULL CHECK (quantity > 0),
  reason        text NOT NULL,
  status        return_status NOT NULL DEFAULT 'REQUESTED',
  requested_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE refund (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id        uuid NOT NULL REFERENCES payment(id),
  return_request_id uuid REFERENCES return_request(id),
  stripe_refund_id  text UNIQUE,
  amount_minor      bigint NOT NULL CHECK (amount_minor > 0),
  reason            text NOT NULL,
  created_by        uuid REFERENCES app_user(id),
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- ---------- shoppers' content ----------
CREATE TABLE review (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES app_user(id),
  rating     int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body       text NOT NULL,
  approved   boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, user_id)
);

CREATE TABLE question (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  user_id    uuid REFERENCES app_user(id),
  body       text NOT NULL,
  answer     text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE wishlist_item (
  user_id    uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES variant(id) ON DELETE CASCADE,
  added_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, variant_id)
);

-- ---------- reliability ----------
CREATE TABLE webhook_event (
  provider     text NOT NULL,
  event_id     text NOT NULL,
  type         text NOT NULL,
  payload      jsonb NOT NULL,
  received_at  timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  PRIMARY KEY (provider, event_id)                  -- the same event is stored once
);

CREATE TABLE idempotency_key (
  scope        text NOT NULL,                       -- the user id, or the guest cart id
  key          text NOT NULL,
  request_hash text NOT NULL,                       -- same key, other body: refuse
  status_code  int,
  response     jsonb,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, key)
);

CREATE TABLE outbox (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  aggregate_id uuid NOT NULL,
  event_type   text NOT NULL,
  payload      jsonb NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
CREATE INDEX outbox_unpublished_idx ON outbox(id) WHERE published_at IS NULL;

CREATE TABLE audit_log (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id  uuid REFERENCES app_user(id),
  action    text NOT NULL,
  entity    text NOT NULL,
  entity_id text NOT NULL,
  detail    jsonb NOT NULL DEFAULT '{}',
  at        timestamptz NOT NULL DEFAULT now()
);
