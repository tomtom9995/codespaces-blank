/** Cell helpers. Cells are addressed by (x, z) or a flat index z * width + x. */
export interface GridSize {
  width: number;
  depth: number;
}

export interface Cell {
  x: number;
  z: number;
}

export function cellIndex(g: GridSize, x: number, z: number): number {
  return z * g.width + x;
}

export function cellOf(g: GridSize, index: number): Cell {
  return { x: index % g.width, z: Math.floor(index / g.width) };
}

export function inBounds(g: GridSize, x: number, z: number): boolean {
  return x >= 0 && z >= 0 && x < g.width && z < g.depth;
}

/** Orthogonal neighbours in a fixed order (+x, -x, +z, -z) for determinism. */
export const DIRS: readonly Cell[] = [
  { x: 1, z: 0 },
  { x: -1, z: 0 },
  { x: 0, z: 1 },
  { x: 0, z: -1 },
];
