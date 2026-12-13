import type { Star } from "./content";

// Resting projections within the map, with depth in front of the galactic plane.
export const STARS: Record<Star, readonly [number, number, number]> = {
  personal: [.46, .093, 1.6],
  relationship: [.727, .184, 2.35],
  investment: [.835, .48, 1.3],
  health: [.78, .734, 2.6],
  mindfulness: [.48, .837, 1.65],
  engineering: [.234, .744, 2.15],
  research: [.15, .496, 1.45],
  communication: [.225, .249, 2.55],
  human: [.495, .485, 2.8],
};
export const LINKS: [Star, Star][] = [
  ["communication", "personal"], ["personal", "relationship"], ["relationship", "investment"],
  ["investment", "health"], ["health", "mindfulness"], ["mindfulness", "engineering"],
  ["engineering", "research"], ["research", "communication"],
  ["personal", "human"], ["investment", "human"], ["mindfulness", "human"], ["research", "human"],
];

export type Projection = Record<Star, { x: number; y: number }>;
export function restingMap(): Projection {
  return Object.fromEntries(Object.entries(STARS).map(([id, [x, y]]) => [id, { x, y }])) as Projection;
}
export interface MapBounds { x: number; y: number; width: number; height: number }
