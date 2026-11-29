-- Активность: заходы, устройства и время на платформе.
-- Строка = участник + день (по Томску) + устройство; время суммируется сигналами из вкладки.
CREATE TABLE IF NOT EXISTS activity (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  device TEXT NOT NULL,
  seconds INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day, device)
);

CREATE INDEX IF NOT EXISTS activity_day ON activity(day);
