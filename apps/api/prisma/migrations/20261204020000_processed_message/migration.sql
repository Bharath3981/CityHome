-- A queue may deliver a message more than once. This is how a consumer remembers what it has already done.
CREATE TABLE processed_message (
  consumer     text NOT NULL,
  message_id   text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (consumer, message_id)
);
