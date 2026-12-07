/**
 * visual-spec §8 contrast floors, computed from the shipped Lume tokens
 * (renderer theme/lume.css) for every palette × colour scheme (issue #22).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { evaluateFloors } from '../../tools/contrast/floors.js';
import { LUME_CSS_PATH, loadLumeTokens, parseLumeTokens } from '../../tools/contrast/lumeTokens.js';
import { composite, contrastRatio, parseColor } from '../../tools/contrast/wcag.js';

describe('WCAG 2.2 contrast math', () => {
  it('matches the reference extremes', () => {
    expect(contrastRatio(parseColor('#000'), parseColor('#ffffff'))).toBeCloseTo(21, 5);
    expect(contrastRatio(parseColor('#777777'), parseColor('#777777'))).toBe(1);
  });

  it('reproduces the issue #22 values for the pre-v0.6.1 light accents', () => {
    const inverse = parseColor('#FCFCFD');
    expect(contrastRatio(inverse, parseColor('#1F8FA3'))).toBeCloseTo(3.71, 2);
    expect(contrastRatio(inverse, parseColor('#B36B2E'))).toBeCloseTo(4.05, 2);
    expect(contrastRatio(inverse, parseColor('#0F7AB8'))).toBeCloseTo(4.56, 2);
  });

  it('composites translucent layers source-over', () => {
    const half = composite(parseColor('rgba(0, 0, 0, 0.5)'), parseColor('#ffffff'));
    expect(half).toEqual({ r: 127.5, g: 127.5, b: 127.5, a: 1 });
  });
});

describe('Lume token cascade', () => {
  const tokens = loadLumeTokens();

  it('resolves light-mode palette overrides over the light :root', () => {
    expect(tokens.light.petrol['accent']).toBe('#0f7ab8');
    expect(tokens.dark.petrol['accent']).toBe('#52b0e2');
    expect(tokens.light.atelier['accent']).toBe('#ab6325');
    expect(tokens.dark.atelier['accent']).toBe('#e0a26b');
    expect(tokens.light.lagoon['accent']).toBe('#1b8092');
    expect(tokens.dark.lagoon['accent']).toBe('#6fc8d6');
    expect(tokens.light.lagoon['text-inverse']).toBe('#fcfcfd');
    expect(tokens.dark.atelier['text-inverse']).toBe('#1f2127');
  });

  it('resolves var() references', () => {
    expect(tokens.light.lagoon['accent-fill-top']).toBe(tokens.light.lagoon['accent']);
  });

  it('rejects a stylesheet without the light-mode block', () => {
    expect(() => parseLumeTokens(':root { --lume-accent: #000; }')).toThrow(/light-mode/);
  });

  it('fails loudly instead of falling back when a palette block is not understood', () => {
    const css = readFileSync(LUME_CSS_PATH, 'utf8');
    const reformatted = css.replace(":root[data-palette='atelier'] {", ':root[data-palette=atelier ] {');
    expect(() => parseLumeTokens(reformatted)).toThrow(/not understood/);
    const missing = css.replace(":root[data-palette='petrol'] {", ':root[data-palette="lagoon"] {');
    expect(() => parseLumeTokens(missing)).toThrow(/expected one block each/);
  });

  it('accepts double-quoted palette selectors', () => {
    const css = readFileSync(LUME_CSS_PATH, 'utf8').replaceAll("[data-palette='atelier']", '[data-palette="atelier"]');
    expect(parseLumeTokens(css).light.atelier['accent']).toBe('#ab6325');
  });
});

describe('visual-spec §8 floors (gate checks)', () => {
  const results = evaluateFloors(loadLumeTokens()).filter((r) => r.kind === 'gate');

  it('evaluates three distinct palettes per scheme', () => {
    const tokens = loadLumeTokens();
    for (const scheme of ['light', 'dark'] as const) {
      const accents = new Set(Object.values(tokens[scheme]).map((t) => t['accent']));
      expect(accents.size).toBe(3);
    }
    expect(results.length).toBeGreaterThan(0);
  });

  it.each(results.map((r) => [`${r.scheme} ${r.palette}: ${r.check} ≥ ${r.floor}`, r] as const))(
    '%s',
    (_label, r) => {
      expect(r.ratio).toBeGreaterThanOrEqual(r.floor);
    },
  );
});
