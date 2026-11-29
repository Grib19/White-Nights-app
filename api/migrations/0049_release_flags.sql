-- Версия хранит список флагов, которые в неё вошли
ALTER TABLE releases ADD COLUMN flags TEXT NOT NULL DEFAULT '[]';
