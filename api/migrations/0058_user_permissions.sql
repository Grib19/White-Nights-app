-- Личные права участников и скрытые тестовые аккаунты
ALTER TABLE users ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS user_permissions (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  feature TEXT NOT NULL,
  allowed INTEGER NOT NULL,
  PRIMARY KEY (user_id, feature)
);
