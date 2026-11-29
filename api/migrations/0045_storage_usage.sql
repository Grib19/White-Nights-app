-- Учёт занятого места в хранилище KV: размер каждого файла
CREATE TABLE IF NOT EXISTS storage_files (
  key TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  bytes INTEGER NOT NULL
);
