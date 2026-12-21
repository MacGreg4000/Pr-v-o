-- L'organe de concertation est saisi, jamais supposé : NULL = « à compléter ».
ALTER TABLE companies
  ALTER COLUMN consultation_body DROP NOT NULL,
  ALTER COLUMN consultation_body DROP DEFAULT,
  ALTER COLUMN has_cppt DROP NOT NULL,
  ALTER COLUMN has_cppt DROP DEFAULT,
  ADD CHECK ((has_cppt IS NULL) = (consultation_body IS NULL));

-- L'ancienne valeur par défaut ne prouve pas un choix : elle est à confirmer.
UPDATE companies SET consultation_body = NULL, has_cppt = NULL WHERE consultation_body = 'direct';
