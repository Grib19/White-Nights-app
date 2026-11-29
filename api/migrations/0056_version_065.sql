-- Текущая версия сайта 0.6.5
INSERT INTO app_settings (key, value) VALUES ('app_version', '0.6.5')
ON CONFLICT(key) DO UPDATE SET value = '0.6.5';
