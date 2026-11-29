-- Текущая версия сайта и её автоматическое повышение при публикации
INSERT INTO app_settings (key, value) VALUES ('app_version', '0.7') ON CONFLICT(key) DO UPDATE SET value = '0.7';
