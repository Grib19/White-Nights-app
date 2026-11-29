-- Веса критериев больше не настраиваются
DELETE FROM app_settings WHERE key = 'rating_weights';
