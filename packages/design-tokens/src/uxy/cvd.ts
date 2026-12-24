/**
 * Colour-vision deficiency and colour difference, for the categorical series (docs/DESIGN_TOKENS.md
 * §3, "series order"). Pure: hex in, numbers out.
 *
 * Simulation: Machado, Oliveira and Fernandes (2009), "A Physiologically-based Model for Simulation
 * of Color Vision Deficiency", at severity 1.0, applied to linear-light sRGB and clipped to [0, 1].
 * Difference: Euclidean distance in OKLab (Ottosson 2020), times 100. The series gates are
 * calibrated to exactly this pair, so the model is part of the rule, not an implementation detail.
 */
import type { Hex } from './color.ts';
import { linearOf, oklabOfLinear, type Triple } from './oklab.ts';

export const DEFICIENCIES = ['protan', 'deutan'] as const;
export type Deficiency = (typeof DEFICIENCIES)[number];

type Row = readonly [number, number, number];
type Matrix = readonly [Row, Row, Row];

/** Machado 2009, Table 1, severity 1.0. */
const MACHADO: Readonly<Record<Deficiency, Matrix>> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
};

const unit = (v: number): number => Math.min(1, Math.max(0, v));

const apply = (m: Matrix, [r, g, b]: Triple): Triple => [
  unit(m[0][0] * r + m[0][1] * g + m[0][2] * b),
  unit(m[1][0] * r + m[1][1] * g + m[1][2] * b),
  unit(m[2][0] * r + m[2][1] * g + m[2][2] * b),
];

/** How a painted colour reads under a deficiency, in linear-light sRGB. */
export const simulate = (hex: Hex, kind: Deficiency): Triple => apply(MACHADO[kind], linearOf(hex));

/**
 * The difference of two painted colours: OKLab distance × 100, under normal vision or, given a
 * deficiency, as a reader with it sees them.
 */
export const deltaE = (a: Hex, b: Hex, kind?: Deficiency): number => {
  const read = (hex: Hex): Triple => oklabOfLinear(kind ? simulate(hex, kind) : linearOf(hex));
  const [p, q] = [read(a), read(b)];
  return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};
