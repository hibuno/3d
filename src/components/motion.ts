export const motions = ["Turntable", "Explode", "Swing", "Tumble"] as const;
export type Motion = (typeof motions)[number];
export const easing = {
  Linear: (t: number) => t,
  "Ease in": (t: number) => t * t * t,
  "Ease out": (t: number) => 1 - (1 - t) ** 3,
  "Ease in-out": (t: number) => t * t * (3 - 2 * t),
};
export type Easing = keyof typeof easing;
