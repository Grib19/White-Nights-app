-- Режим тестирования: флаги функций, тестировщики и опубликованные версии
CREATE TABLE IF NOT EXISTS feature_flags (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'off',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS flag_testers (
  flag_id TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  PRIMARY KEY (flag_id, user_id)
);

CREATE TABLE IF NOT EXISTS releases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  version TEXT NOT NULL,
  title TEXT NOT NULL,
  notes TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS release_seen (
  user_id INTEGER NOT NULL,
  release_id INTEGER NOT NULL,
  PRIMARY KEY (user_id, release_id)
);

INSERT OR IGNORE INTO feature_flags (id, title, state) VALUES ('committee_reports', 'Жалобы в комсоставе', 'published');
INSERT OR IGNORE INTO feature_flags (id, title, state) VALUES ('committee_broadcast', 'Рассылка комсостава', 'published');
