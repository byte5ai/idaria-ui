/**
 * Resolves the shipped Lume token values (renderer `theme/lume.css`) per
 * colour scheme and palette, following the same cascade the browser applies:
 *
 *   dark  = :root  →  :root[data-palette=p]
 *   light = :root  →  @media(light) :root  →  :root[data-palette=p]  →  @media(light) :root[data-palette=p]
 *
 * (`:root[data-palette]` outranks the light-mode `:root` by specificity, so
 * the dark palette block sits before the light `:root` override only in
 * source order, not in the cascade.) Only single-line custom properties are
 * read; `var(--x)` references are resolved against the same token set.
 *
 * The parser expects today's file shape and fails loudly on anything else
 * rather than resolving a wrong palette: comments are stripped; every `:root`
 * rule must sit either before the one light-mode media block (dark scope) or
 * inside it (light scope); each scope must define exactly the Petrol and
 * Atelier palette blocks (Lagoon is the unattributed default).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export type Scheme = 'dark' | 'light';
export type PaletteName = 'lagoon' | 'petrol' | 'atelier';
export type TokenMap = Readonly<Record<string, string>>;

export const SCHEMES: readonly Scheme[] = ['light', 'dark'];
export const PALETTES: readonly PaletteName[] = ['lagoon', 'petrol', 'atelier'];

export const LUME_CSS_PATH = fileURLToPath(
  new URL('../../src/renderer/src/theme/lume.css', import.meta.url),
);

const LIGHT_MEDIA = '@media (prefers-color-scheme: light) {';
const ROOT_BLOCK_RE = /:root(?:\[data-palette=(['"]?)(\w+)\1\])?\s*\{([^{}]*)\}/g;
const ROOT_RE = /:root\b/g;
const COMMENT_RE = /\/\*[\s\S]*?\*\//g;
/** Palettes with their own block; Lagoon is the default and has none. */
const ATTRIBUTED_PALETTES: readonly PaletteName[] = ['petrol', 'atelier'];
const DECL_RE = /--lume-([\w-]+)\s*:\s*([^;]+);/g;
const VAR_RE = /^var\(--lume-([\w-]+)\)$/;
const MAX_VAR_DEPTH = 8;

interface RootBlocks {
  readonly base: TokenMap;
  readonly palettes: Readonly<Record<string, TokenMap>>;
}

/** Text between the opening brace of `opener` and its matching close brace. */
function balancedBody(css: string, opener: string): string {
  const start = css.indexOf(opener);
  if (start < 0) throw new Error(`lume.css: "${opener}" not found`);
  let depth = 0;
  for (let i = start + opener.length - 1; i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}') depth--;
    if (depth === 0) return css.slice(start + opener.length, i);
  }
  throw new Error(`lume.css: unbalanced braces after "${opener}"`);
}

function declarations(body: string): TokenMap {
  const singleLine = [...body.matchAll(DECL_RE)].filter(([, , value]) => !value?.includes('\n'));
  return Object.fromEntries(singleLine.map(([, name, value]) => [name, value?.trim() ?? '']));
}

function rootBlocks(css: string, scope: string): RootBlocks {
  const blocks = [...css.matchAll(ROOT_BLOCK_RE)];
  const rootCount = [...css.matchAll(ROOT_RE)].length;
  if (blocks.length !== rootCount) {
    throw new Error(`lume.css (${scope}): ${rootCount - blocks.length} :root rule(s) not understood`);
  }
  const base = blocks.filter(([, , palette]) => palette === undefined);
  const palettes = blocks.filter(([, , palette]) => palette !== undefined);
  const names = palettes.map(([, , palette]) => palette ?? '').sort();
  if (names.join() !== [...ATTRIBUTED_PALETTES].sort().join()) {
    throw new Error(
      `lume.css (${scope}): expected one block each for ${ATTRIBUTED_PALETTES.join(', ')}, found [${names.join(', ')}]`,
    );
  }
  return {
    base: Object.assign({}, ...base.map(([, , , body]) => declarations(body ?? ''))) as TokenMap,
    palettes: Object.fromEntries(
      palettes.map(([, , palette, body]) => [palette, declarations(body ?? '')]),
    ),
  };
}

function resolveVars(tokens: TokenMap): TokenMap {
  const resolve = (value: string, depth: number): string => {
    const ref = VAR_RE.exec(value);
    if (!ref?.[1]) return value;
    const target = tokens[ref[1]];
    if (target === undefined || depth >= MAX_VAR_DEPTH) {
      throw new Error(`lume.css: cannot resolve ${value}`);
    }
    return resolve(target, depth + 1);
  };
  return Object.fromEntries(Object.entries(tokens).map(([k, v]) => [k, resolve(v, 0)]));
}

export type LumeTokenSet = Readonly<Record<Scheme, Readonly<Record<PaletteName, TokenMap>>>>;

/** All resolved tokens for every scheme × palette, read from `css`. */
export function parseLumeTokens(source: string): LumeTokenSet {
  const css = source.replace(COMMENT_RE, '');
  const mediaStart = css.indexOf(LIGHT_MEDIA);
  if (mediaStart < 0) throw new Error('lume.css: light-mode media block not found');
  const lightBody = balancedBody(css, LIGHT_MEDIA);
  const rest = css.slice(mediaStart + LIGHT_MEDIA.length + lightBody.length);
  if (rest.includes(':root')) throw new Error('lume.css: :root rule after the light-mode block');
  const dark = rootBlocks(css.slice(0, mediaStart), 'dark');
  const light = rootBlocks(lightBody, 'light');

  const forPalette = (scheme: Scheme, palette: PaletteName): TokenMap =>
    resolveVars({
      ...dark.base,
      ...(scheme === 'light' ? light.base : {}),
      ...dark.palettes[palette],
      ...(scheme === 'light' ? light.palettes[palette] : {}),
    });

  const perScheme = (scheme: Scheme): Record<PaletteName, TokenMap> => ({
    lagoon: forPalette(scheme, 'lagoon'),
    petrol: forPalette(scheme, 'petrol'),
    atelier: forPalette(scheme, 'atelier'),
  });
  return { dark: perScheme('dark'), light: perScheme('light') };
}

export function loadLumeTokens(path: string = LUME_CSS_PATH): LumeTokenSet {
  return parseLumeTokens(readFileSync(path, 'utf8'));
}
