ALTER TABLE orders ADD COLUMN benefit_seconds INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN refunded_at INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX one_pending_order ON orders(user_id) WHERE status='pending';
CREATE TABLE payment_notifications (
  notify_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  trade_no TEXT NOT NULL,
  trade_status TEXT NOT NULL,
  received_at INTEGER NOT NULL
);

DROP TRIGGER paid_order;
CREATE TRIGGER paid_order AFTER UPDATE OF status ON orders
WHEN NEW.status='paid' AND OLD.status<>'paid'
BEGIN
  UPDATE orders SET benefit_seconds=-max((SELECT subscription_expires FROM users WHERE id=NEW.user_id),NEW.paid_at)
    WHERE id=NEW.id AND NEW.months>0;
  UPDATE users SET
    credits=credits+CASE WHEN NEW.plan='single' THEN 1 ELSE 0 END,
    subscription_expires=CASE WHEN NEW.months=0 THEN subscription_expires ELSE
      unixepoch(datetime(max(subscription_expires,NEW.paid_at)+28800,'unixepoch','start of month',
        '+'||NEW.months||' months',
        '+'||(min(
          CAST(strftime('%d',max(subscription_expires,NEW.paid_at)+28800,'unixepoch') AS INTEGER),
          CAST(strftime('%d',max(subscription_expires,NEW.paid_at)+28800,'unixepoch','start of month','+'||(NEW.months+1)||' months','-1 day') AS INTEGER)
        )-1)||' days',
        '+'||((max(subscription_expires,NEW.paid_at)+28800)%86400)||' seconds'))-28800 END
    WHERE id=NEW.user_id;
  UPDATE orders SET benefit_seconds=benefit_seconds+(SELECT subscription_expires FROM users WHERE id=NEW.user_id)
    WHERE id=NEW.id AND NEW.months>0;
END;

CREATE TABLE payment_refunds (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id),
  amount_fen INTEGER NOT NULL CHECK(amount_fen>0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed')),
  created_at INTEGER NOT NULL,
  submitted_at INTEGER NOT NULL DEFAULT 0,
  last_checked INTEGER NOT NULL DEFAULT 0
);
-- 整单退款先原子保留尚未使用的权益。未知资金结果不得恢复权益或再次创建退款。
CREATE TRIGGER reserve_payment_refund BEFORE INSERT ON payment_refunds BEGIN
  SELECT CASE WHEN NOT EXISTS(
    SELECT 1 FROM orders o JOIN users u ON u.id=o.user_id
    WHERE o.id=NEW.order_id AND o.status='paid' AND o.refunded_at=0 AND o.amount_fen=NEW.amount_fen
      AND NOT EXISTS(SELECT 1 FROM generations g WHERE g.user_id=u.id AND g.status='pending')
      AND ((o.months=0 AND u.credits>=1)
        OR (o.months>0 AND o.benefit_seconds>0 AND u.subscription_expires>NEW.created_at
          AND NOT EXISTS(SELECT 1 FROM generations g WHERE g.user_id=u.id AND g.charge='member'
            AND g.admin_run=0 AND g.status='succeeded' AND g.created_at>=o.paid_at)))
  ) THEN RAISE(ABORT,'REFUND_REQUIRES_MANUAL_REVIEW') END;
END;
CREATE TRIGGER hold_refund_benefit AFTER INSERT ON payment_refunds BEGIN
  UPDATE users SET credits=credits-CASE WHEN (SELECT months FROM orders WHERE id=NEW.order_id)=0 THEN 1 ELSE 0 END,
    subscription_expires=CASE WHEN (SELECT months FROM orders WHERE id=NEW.order_id)=0 THEN subscription_expires
      ELSE max(NEW.created_at,subscription_expires-(SELECT benefit_seconds FROM orders WHERE id=NEW.order_id)) END
    WHERE id=(SELECT user_id FROM orders WHERE id=NEW.order_id);
END;
