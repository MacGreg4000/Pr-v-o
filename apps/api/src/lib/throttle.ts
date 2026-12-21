import { AppError } from './errors.ts';

/** Attente croissante après 5 échecs sur une même adresse. En mémoire : suffisant pour une seule instance (D37). */
export class Throttle {
  #failures = new Map<string, { count: number; until: number }>();

  /** À appeler avant la vérification : compte l'essai, pour que des essais simultanés ne passent pas. */
  hit(key: string, now = Date.now()): number {
    const f = this.#failures.get(key) ?? { count: 0, until: 0 };
    if (f.until > now) throw new AppError(429, 'too_many_attempts');
    f.count += 1;
    if (f.count >= 5) f.until = now + Math.min(15 * 60_000, 30_000 * 2 ** (f.count - 5));
    this.#failures.delete(key);
    this.#failures.set(key, f);
    if (this.#failures.size > 10_000) this.#failures.delete(this.#failures.keys().next().value!);
    return f.count;
  }
  reset(key: string) { this.#failures.delete(key); }
}
