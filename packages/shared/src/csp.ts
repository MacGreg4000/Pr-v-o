import { z } from 'zod';

/**
 * Le navigateur refuse eval (politique de sécurité) : zod ne doit même pas tester s'il le peut, sinon chaque page signale une violation.
 * Exécuté au chargement, avant tout schéma : ce fichier est le premier exporté par index.ts.
 */
if (typeof document !== 'undefined') z.config({ jitless: true });
