-- Статистика отряда уходит в режим тестирования
INSERT OR IGNORE INTO feature_flags (id, title, state) VALUES ('rating', 'Статистика отряда', 'testing');
