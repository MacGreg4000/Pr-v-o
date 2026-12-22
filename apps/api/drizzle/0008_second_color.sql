-- Couleur secondaire choisie par l'entreprise. NULL = choisie par l'app selon la couleur principale.
ALTER TABLE companies ADD COLUMN second_color TEXT CHECK (second_color ~ '^#[0-9a-f]{6}$');
