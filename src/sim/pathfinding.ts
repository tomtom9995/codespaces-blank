import { DIRS, cellIndex, inBounds, type GridSize } from './grid';

/**
 * A* on a 4-connected grid with a Manhattan heuristic.
 * `walkable(index)` decides passability; the goal cell is always enterable
 * (guests walk *onto* a chair). Ties are broken by insertion order, so
 * results are deterministic.
 * Returns the cell indices from start (exclusive) to goal (inclusive),
 * [] if start === goal, or null if unreachable.
 */
export function findPath(
  g: GridSize,
  start: number,
  goal: number,
  walkable: (index: number) => boolean,
  edgeOk: (from: number, to: number) => boolean = () => true,
): number[] | null {
  if (start === goal) return [];
  const n = g.width * g.depth;
  if (start < 0 || goal < 0 || start >= n || goal >= n) return null;

  const gx = goal % g.width;
  const gz = Math.floor(goal / g.width);
  const h = (i: number) => Math.abs((i % g.width) - gx) + Math.abs(Math.floor(i / g.width) - gz);

  const gScore = new Float64Array(n).fill(Infinity);
  const came = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const heap = new MinHeap();
  gScore[start] = 0;
  heap.push(start, h(start));

  while (heap.size > 0) {
    const cur = heap.pop();
    if (cur === goal) return reconstruct(came, start, goal);
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % g.width;
    const cz = Math.floor(cur / g.width);
    for (const d of DIRS) {
      const nx = cx + d.x;
      const nz = cz + d.z;
      if (!inBounds(g, nx, nz)) continue;
      const ni = cellIndex(g, nx, nz);
      if (closed[ni]) continue;
      if (ni !== goal && !walkable(ni)) continue;
      if (!edgeOk(cur, ni)) continue;
      const tentative = (gScore[cur] ?? Infinity) + 1;
      if (tentative < (gScore[ni] ?? Infinity)) {
        gScore[ni] = tentative;
        came[ni] = cur;
        heap.push(ni, tentative + h(ni));
      }
    }
  }
  return null;
}

function reconstruct(came: Int32Array, start: number, goal: number): number[] {
  const path: number[] = [];
  let c = goal;
  while (c !== start) {
    path.push(c);
    c = came[c] ?? start;
  }
  return path.reverse();
}

/** Binary min-heap keyed by f, ties resolved by insertion sequence. */
class MinHeap {
  private items: number[] = [];
  private keys: number[] = [];
  private seqs: number[] = [];
  private seq = 0;

  get size(): number {
    return this.items.length;
  }

  push(item: number, key: number): void {
    this.items.push(item);
    this.keys.push(key);
    this.seqs.push(this.seq++);
    this.up(this.items.length - 1);
  }

  pop(): number {
    const top = this.items[0] as number;
    const lastItem = this.items.pop() as number;
    const lastKey = this.keys.pop() as number;
    const lastSeq = this.seqs.pop() as number;
    if (this.items.length > 0) {
      this.items[0] = lastItem;
      this.keys[0] = lastKey;
      this.seqs[0] = lastSeq;
      this.down(0);
    }
    return top;
  }

  private less(a: number, b: number): boolean {
    const ka = this.keys[a] as number;
    const kb = this.keys[b] as number;
    return ka < kb || (ka === kb && (this.seqs[a] as number) < (this.seqs[b] as number));
  }

  private swap(a: number, b: number): void {
    [this.items[a], this.items[b]] = [this.items[b] as number, this.items[a] as number];
    [this.keys[a], this.keys[b]] = [this.keys[b] as number, this.keys[a] as number];
    [this.seqs[a], this.seqs[b]] = [this.seqs[b] as number, this.seqs[a] as number];
  }

  private up(i: number): void {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(i, p)) break;
      this.swap(i, p);
      i = p;
    }
  }

  private down(i: number): void {
    const n = this.items.length;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < n && this.less(l, m)) m = l;
      if (r < n && this.less(r, m)) m = r;
      if (m === i) break;
      this.swap(i, m);
      i = m;
    }
  }
}
