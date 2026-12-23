import { type Company, isoDay, type Me } from '@preveo/shared';
import type { Identity } from '@preveo/exports';
import type { Photo } from '@preveo/exports/report';
import { brand } from '@preveo/ui-tokens';

export const today = () => isoDay(new Date());
export const shortDate = (iso: string | null | undefined) => (iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('fr-BE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '–');
export const dateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('fr-BE', { dateStyle: 'long', timeStyle: 'short' }) : '–');
export const longDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' });
export const dataUrl = (b: Blob) => new Promise<string>((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = ko; r.readAsDataURL(b); });
export const byText = <T,>(f: (x: T) => string) => (a: T, b: T) => f(a).localeCompare(f(b), 'fr', { numeric: true });

/** En-tête de tous les documents : logo et coordonnées, copiés au moment de l'émission. */
export function identity(c: Company, logo: string | null): Identity {
  const address = [c.street, [c.postalCode, c.city].filter(Boolean).join(' ')].filter(Boolean) as string[];
  return {
    name: [c.name, c.legalForm].filter(Boolean).join(' '), color: c.brandColor ?? brand.color, second: c.secondColor, footer: c.documentFooter, logo,
    lines: [...address, c.bceNumber ? `BCE ${c.bceNumber}` : '', [c.phone, c.email].filter(Boolean).join(' · '), c.website ?? ''].filter(Boolean),
  };
}
export async function logoData(c: Company, me: Me) {
  if (!c.logoMediaId) return null;
  try { const r = await fetch(`/api/company/logo/${c.logoMediaId}?organization=${me.organizationId}`); return r.ok ? await dataUrl(await r.blob()) : null; } catch { return null; }
}
/** Télécharge ou ouvre un fichier créé sur l'appareil. */
export function saveBlob(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
/** Second essai : les très grandes photos passent parfois par une image ordinaire quand la voie rapide manque de mémoire. */
async function decode(file: Blob) {
  const url = URL.createObjectURL(file), img = new Image();
  img.src = url;
  try { await img.decode(); return img; } catch { return null; } finally { URL.revokeObjectURL(url); }
}
/** Photo réduite à 1600 px avant d'être gardée : moins de place sur l'appareil, envoi plus rapide. */
export async function shrinkPhoto(file: Blob, max = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => decode(file));
  if (!bitmap?.width) return file;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if (bitmap instanceof ImageBitmap) bitmap.close();
  return new Promise((done) => canvas.toBlob((b) => done(b ?? file), 'image/jpeg', 0.8));
}
/** Photo prête pour un PDF, avec ses dimensions. Null si l'image est illisible. */
export async function pdfPhoto(blob: Blob, max: number): Promise<Photo | null> {
  const small = await shrinkPhoto(blob, max), src = await dataUrl(small), img = new Image();
  img.src = src;
  try { await img.decode(); } catch { return null; }
  // pdfmake ne lit que le JPEG et le PNG.
  return /^image\/(jpeg|png)$/.test(small.type) && img.naturalWidth ? { src, w: img.naturalWidth, h: img.naturalHeight } : null;
}
/** Version réduite pour le PDF : un rapport plein de photos doit rester léger sur un téléphone. */
export async function thumbData(blob: Blob) { return dataUrl(blob.type.startsWith('image/') ? await shrinkPhoto(blob, 700) : blob); }
