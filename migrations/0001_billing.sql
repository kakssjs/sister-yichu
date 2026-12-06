PRAGMA foreign_keys = ON;
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  recovery_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  free_used INTEGER NOT NULL DEFAULT 0 CHECK(free_used BETWEEN 0 AND 3),
  credits INTEGER NOT NULL DEFAULT 0 CHECK(credits >= 0),
  subscription_expires INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  plan TEXT NOT NULL CHECK(plan IN ('single','month','quarter','year')),
  amount_fen INTEGER NOT NULL,
  months INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','closed')),
  created_at INTEGER NOT NULL,
  paid_at INTEGER,
  trade_no TEXT UNIQUE,
  last_checked INTEGER NOT NULL DEFAULT 0,
  CHECK((plan='single' AND amount_fen=50 AND months=0)
     OR (plan='month' AND amount_fen=1000 AND months=1)
     OR (plan='quarter' AND amount_fen=2500 AND months=3)
     OR (plan='year' AND amount_fen=8888 AND months=12))
);
CREATE INDEX orders_user ON orders(user_id,created_at DESC);
-- 在同一事务内确认订单并发放权益。重复通知或查询不会重复入账。
CREATE TRIGGER paid_order AFTER UPDATE OF status ON orders
WHEN NEW.status='paid' AND OLD.status<>'paid'
BEGIN
  UPDATE users SET
    credits = credits + CASE WHEN NEW.plan='single' THEN 1 ELSE 0 END,
    subscription_expires = CASE WHEN NEW.months=0 THEN subscription_expires ELSE
      -- 中国时区的自然月；月末向目标月的最后一天靠齐，保留时分秒。
      unixepoch(datetime(max(subscription_expires,NEW.paid_at)+28800,'unixepoch','start of month',
        '+'||NEW.months||' months',
        '+'||(min(
          CAST(strftime('%d',max(subscription_expires,NEW.paid_at)+28800,'unixepoch') AS INTEGER),
          CAST(strftime('%d',max(subscription_expires,NEW.paid_at)+28800,'unixepoch','start of month','+'||(NEW.months+1)||' months','-1 day') AS INTEGER)
        )-1)||' days',
        '+'||((max(subscription_expires,NEW.paid_at)+28800)%86400)||' seconds'))-28800 END
  WHERE id=NEW.user_id;
END;
CREATE TABLE generations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  request_key TEXT NOT NULL,
  charge TEXT NOT NULL CHECK(charge IN ('member','free','credit')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','succeeded','failed')),
  created_at INTEGER NOT NULL,
  object_key TEXT,
  UNIQUE(user_id, request_key)
);
CREATE UNIQUE INDEX one_pending_generation ON generations(user_id) WHERE status='pending';
CREATE INDEX generations_user ON generations(user_id,created_at DESC);
CREATE TRIGGER reserve_generation AFTER INSERT ON generations BEGIN
  UPDATE users SET free_used=free_used+CASE WHEN NEW.charge='free' THEN 1 ELSE 0 END,
    credits=credits-CASE WHEN NEW.charge='credit' THEN 1 ELSE 0 END WHERE id=NEW.user_id;
END;
CREATE TRIGGER refund_generation AFTER UPDATE OF status ON generations
WHEN OLD.status='pending' AND NEW.status='failed'
BEGIN
  UPDATE users SET free_used=free_used-CASE WHEN NEW.charge='free' THEN 1 ELSE 0 END,
    credits=credits+CASE WHEN NEW.charge='credit' THEN 1 ELSE 0 END WHERE id=NEW.user_id;
END;
