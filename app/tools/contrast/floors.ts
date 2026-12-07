/**
 * visual-spec §8 contrast floors, evaluated against the shipped token values.
 *
 * `gate` checks are the §8 floors (plus the accent states a text.inverse
 * label also sits on: the primary-button fill runs accent → accent.hover and
 * presses to accent.active). `info` checks are reported but do not fail: they
 * are not §8 floors today and are listed so the numbers stay visible.
 */
import { composite, contrastRatio, parseColor, type Rgba } from './wcag.js';
import {
  PALETTES,
  SCHEMES,
  type LumeTokenSet,
  type PaletteName,
  type Scheme,
  type TokenMap,
} from './lumeTokens.js';

export type CheckKind = 'gate' | 'info';

export interface FloorResult {
  readonly scheme: Scheme;
  readonly palette: PaletteName;
  readonly check: string;
  readonly kind: CheckKind;
  readonly floor: number;
  readonly ratio: number;
  readonly pass: boolean;
}

interface CheckSpec {
  readonly check: string;
  readonly kind: CheckKind;
  readonly floor: number;
  /** Foreground token, then background layers bottom-up (translucent ones are composited). */
  readonly fg: string;
  readonly bg: readonly string[];
}

/** Canvas is a top→btm gradient (§2.2) — every canvas check runs against both stops. */
const CANVAS_STOPS = ['bg-top', 'bg-btm'] as const;

const onCanvas = (
  check: string,
  fg: string,
  floor: number,
  kind: CheckKind = 'gate',
): CheckSpec[] =>
  CANVAS_STOPS.map((stop) => ({ check: `${check} on ${stop}`, kind, floor, fg, bg: [stop] }));

export const CHECKS: readonly CheckSpec[] = [
  ...onCanvas('text.primary', 'text', 7),
  ...onCanvas('text.secondary', 'text-secondary', 4.5),
  { check: 'text.inverse on accent', kind: 'gate', floor: 4.5, fg: 'text-inverse', bg: ['accent'] },
  {
    check: 'text.inverse on accent.hover',
    kind: 'gate',
    floor: 4.5,
    fg: 'text-inverse',
    bg: ['accent-hover'],
  },
  {
    check: 'text.inverse on accent.active',
    kind: 'gate',
    floor: 4.5,
    fg: 'text-inverse',
    bg: ['accent-active'],
  },
  ...onCanvas('accent (non-text)', 'accent', 3),
  ...onCanvas('accent.hover (non-text)', 'accent-hover', 3),
  // text.accent resolves to accent (§2.3) — body-size link text would want 4.5.
  ...onCanvas('text.accent as body text', 'accent', 4.5, 'info'),
  {
    check: 'text.primary on accent.subtle over surface',
    kind: 'info',
    floor: 7,
    fg: 'text',
    bg: ['surface-btm', 'accent-subtle'],
  },
  // §8 Lume note: glow-core at full coverage over a raised surface.
  {
    check: 'text.primary on glow-core over raised',
    kind: 'info',
    floor: 4.5,
    fg: 'text',
    bg: ['raised-top', 'accent-glow-core'],
  },
];

function token(tokens: TokenMap, name: string): Rgba {
  const value = tokens[name];
  if (value === undefined) throw new Error(`token --lume-${name} is not defined`);
  return parseColor(value);
}

function flatten(tokens: TokenMap, layers: readonly string[]): Rgba {
  const [bottom, ...rest] = layers.map((name) => token(tokens, name));
  if (!bottom) throw new Error('a check needs at least one background layer');
  return rest.reduce((acc, layer) => composite(layer, acc), bottom);
}

export function evaluateFloors(tokens: LumeTokenSet): FloorResult[] {
  return SCHEMES.flatMap((scheme) =>
    PALETTES.flatMap((palette) => {
      const set = tokens[scheme][palette];
      return CHECKS.map((spec) => {
        const bg = flatten(set, spec.bg);
        const fg = composite(token(set, spec.fg), bg);
        const ratio = contrastRatio(fg, bg);
        return {
          scheme,
          palette,
          check: spec.check,
          kind: spec.kind,
          floor: spec.floor,
          ratio,
          pass: ratio >= spec.floor,
        };
      });
    }),
  );
}
