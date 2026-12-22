import { expect, test } from 'vitest';
import { companySchema, contrastWithWhite, isReadableBrandColor, isVisibleSecondColor, normalizeBce, resolveLegalRef, SPF_CODE_HOME, LEGAL_TEXTS, CODE_TITLES } from '../src/index.ts';

test('BCE : clé modulo 97', () => {
  const key = String(97 - (1234567 % 97)).padStart(2, '0');
  expect(normalizeBce(`BE 0123.456.7${key}`)).toBe(`0123.456.7${key}`);
  expect(normalizeBce(`01234567${key === '01' ? '02' : '01'}`)).toBeNull();
  expect(normalizeBce('abc')).toBeNull();
  expect(normalizeBce('0000.000.000')).toBeNull();
  expect(normalizeBce('0000.000.000', true)).toBe('0000.000.000');
});

test('couleur : refusée si le texte blanc devient illisible', () => {
  expect(contrastWithWhite('#000000')).toBeCloseTo(21, 1);
  expect(isReadableBrandColor('#0a5db8')).toBe(true);
  expect(isReadableBrandColor('#ffe08a')).toBe(false);
  expect(isReadableBrandColor('red')).toBe(false);
  for (const c of ['#ff8a1f', '#facc15', '#475569']) expect(isVisibleSecondColor(c), c).toBe(true);
  for (const c of ['#ffffff', '#fffbe6', '#000000', 'red']) expect(isVisibleSecondColor(c), c).toBe(false);
});

test('entreprise : champs vides à null, site web en https seulement', () => {
  expect(companySchema.parse({ phone: ' ', email: '' })).toEqual({ phone: null, email: null });
  expect(companySchema.safeParse({ website: 'javascript:alert(1)' }).success).toBe(false);
  expect(companySchema.safeParse({ website: 'http://exemple.test' }).success).toBe(false);
});

test('références légales : le bon PDF, jamais la page générale', () => {
  for (const ref of ['I.2-6', 'I.2-8', 'I.2-11', 'I.6-2', 'II.1-2', 'II.1-6', 'II.1-15', 'II.3-54', 'II.7-24', 'III.3-22', 'VI.1-27', 'IX.2-26', 'ANN-II.1-1', 'IV.2-14', 'IV.5-5', 'VI.3-4', 'RGPT-281'])
    expect(resolveLegalRef(ref).url, ref).not.toBe(SPF_CODE_HOME);
  expect(resolveLegalRef('inconnu').url).toBe(SPF_CODE_HOME);
});

test('références légales : domaines officiels seulement', () => {
  for (const s of [...Object.values(LEGAL_TEXTS), ...Object.values(CODE_TITLES)])
    expect(['emploi.belgique.be', 'employment.belgium.be', 'www.ejustice.just.fgov.be']).toContain(new URL(s.url).hostname);
});
