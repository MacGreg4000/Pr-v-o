/** Numéro d'entreprise belge : « 0123.456.749 ». Renvoie null si le format ou la clé (modulo 97) est faux. */
export function normalizeBce(input: string, allowExample = false): string | null {
  const digits = input.replace(/^\s*BE/i, '').replace(/[\s.]/g, '');
  const ten = digits.length === 9 ? `0${digits}` : digits;
  if (!/^[01]\d{9}$/.test(ten)) return null;
  const isExample = ten === '0000000000';
  if (isExample ? !allowExample : 97 - (Number(ten.slice(0, 8)) % 97) !== Number(ten.slice(8))) return null;
  return `${ten.slice(0, 4)}.${ten.slice(4, 7)}.${ten.slice(7)}`;
}

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** Contraste entre une couleur et le blanc (WCAG). */
export const contrastWithWhite = (hex: string): number => 1.05 / (luminance(hex) + 0.05);

/** Une couleur d'entreprise porte du texte blanc : il doit rester lisible. */
export const isReadableBrandColor = (hex: string): boolean =>
  /^#[0-9a-f]{6}$/i.test(hex) && contrastWithWhite(hex) >= 4.5;

/** La couleur secondaire porte un texte noir ou blanc selon sa clarté : seuls les presque blancs et presque noirs, invisibles sur le fond, sont refusés. */
export const isVisibleSecondColor = (hex: string): boolean =>
  /^#[0-9a-f]{6}$/i.test(hex) && contrastWithWhite(hex) >= 1.3 && luminance(hex) >= 0.02;
