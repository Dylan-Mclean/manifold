/* The inputs the algorithms are run on.
 *
 * Deterministic from a seed, because a visualisation that reshuffles itself
 * every time the panel re-renders is impossible to reason about, and because a
 * complexity measurement compares sizes: if n = 64 and n = 128 got differently
 * *shaped* inputs, the curve would be measuring the generator rather than the
 * algorithm.
 */

import type { Value } from './pylite';

/** A small deterministic generator — mulberry32. Same seed, same data, anywhere. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type ArrayShape = 'random' | 'reversed' | 'sorted' | 'nearly' | 'few';

export const ARRAY_SHAPES: { id: ArrayShape; label: string; hint: string }[] = [
  { id: 'random', label: 'Shuffled', hint: 'The average case every quoted figure assumes.' },
  { id: 'sorted', label: 'Already sorted', hint: 'The best case — and quicksort’s worst.' },
  { id: 'reversed', label: 'Reversed', hint: 'Every pair out of order.' },
  { id: 'nearly', label: 'Nearly sorted', hint: 'A few elements out of place; insertion sort’s home ground.' },
  { id: 'few', label: 'Few distinct values', hint: 'Lots of ties, which some partitions handle badly.' },
];

/** Values stay in 1…MAX_VALUE so counting and radix sort have a bounded range. */
export const MAX_VALUE = 99;

export function makeArray(n: number, shape: ArrayShape, seed: number): number[] {
  const random = rng(seed);
  const size = Math.max(1, Math.round(n));
  const base = Array.from({ length: size }, (_, i) => 1 + Math.round(((i + 1) / size) * (MAX_VALUE - 1)));

  switch (shape) {
    case 'sorted':
      return base;
    case 'reversed':
      return base.slice().reverse();
    case 'nearly': {
      const out = base.slice();
      // A tenth of the array displaced, which is what "nearly sorted" means in
      // the claim that insertion sort is linear on it.
      for (let k = 0; k < Math.max(1, Math.round(size / 10)); k++) {
        const i = Math.floor(random() * size);
        const j = Math.min(size - 1, i + 1 + Math.floor(random() * 3));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    }
    case 'few': {
      const levels = [10, 40, 70, 95];
      return Array.from({ length: size }, () => levels[Math.floor(random() * levels.length)]);
    }
    case 'random':
    default: {
      const out = base.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    }
  }
}

// -------------------------------------------------------------------- graphs

export interface Graph {
  n: number;
  /** Node positions in the unit square, for drawing and for the A* heuristic. */
  px: number[];
  py: number[];
  /** Neighbours of each node. */
  adj: number[][];
  /** Weight matrix, INF where there is no edge. */
  w: number[][];
  edges: { u: number; v: number; w: number }[];
  start: number;
  goal: number;
}

export const INF = 1e9;

/**
 * A road network rather than a grid: nodes scattered on a jittered lattice,
 * joined to their nearest few neighbours, with the straight-line distance as
 * the weight.
 *
 * Distance as the weight is not decoration — it is what makes A*'s heuristic
 * admissible, and therefore what makes A* find the same route as Dijkstra while
 * looking at fewer nodes. A graph with arbitrary weights would let A* return a
 * worse answer, which is a fine thing to demonstrate but a terrible default.
 */
export function makeGraph(n: number, seed: number): Graph {
  const random = rng(seed);
  const count = Math.max(4, Math.round(n));
  const cols = Math.ceil(Math.sqrt(count));
  const px: number[] = [];
  const py: number[] = [];
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    px.push((col + 0.5 + (random() - 0.5) * 0.7) / cols);
    py.push((row + 0.5 + (random() - 0.5) * 0.7) / Math.ceil(count / cols));
  }

  const dist = (a: number, b: number) => Math.hypot(px[a] - px[b], py[a] - py[b]);
  const adj: number[][] = Array.from({ length: count }, () => []);
  const w: number[][] = Array.from({ length: count }, () => new Array<number>(count).fill(INF));
  const edges: { u: number; v: number; w: number }[] = [];

  const link = (a: number, b: number) => {
    if (a === b || w[a][b] !== INF) return;
    // Rounded to whole units so the route costs in the readout are readable,
    // and floored at 1 so no edge is free.
    const weight = Math.max(1, Math.round(dist(a, b) * 100));
    w[a][b] = weight;
    w[b][a] = weight;
    adj[a].push(b);
    adj[b].push(a);
    edges.push({ u: a, v: b, w: weight });
  };

  // Each node to its three nearest, which gives a planar-looking mesh.
  for (let i = 0; i < count; i++) {
    const near = Array.from({ length: count }, (_, j) => j)
      .filter((j) => j !== i)
      .sort((a, b) => dist(i, a) - dist(i, b))
      .slice(0, 3);
    for (const j of near) link(i, j);
  }

  /* Nearest-neighbour linking leaves islands, and an unreachable goal makes
   * every algorithm look broken in the same way. Union-find, then one edge
   * between the nearest pair of any two remaining components. */
  const parent = Array.from({ length: count }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number): boolean => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return false;
    parent[ra] = rb;
    return true;
  };
  for (const e of edges) union(e.u, e.v);
  for (;;) {
    const roots = new Set<number>();
    for (let i = 0; i < count; i++) roots.add(find(i));
    if (roots.size <= 1) break;
    let best: { a: number; b: number; d: number } | null = null;
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        if (find(i) === find(j)) continue;
        const d = dist(i, j);
        if (!best || d < best.d) best = { a: i, b: j, d };
      }
    }
    if (!best) break;
    link(best.a, best.b);
    union(best.a, best.b);
  }

  // Opposite corners, so every algorithm has a long way to go and the
  // difference in how much of the map each one looks at is visible.
  let start = 0;
  let goal = 0;
  let bestScore = Infinity;
  let worstScore = -Infinity;
  for (let i = 0; i < count; i++) {
    const corner = px[i] + py[i];
    if (corner < bestScore) {
      bestScore = corner;
      start = i;
    }
    if (corner > worstScore) {
      worstScore = corner;
      goal = i;
    }
  }

  return { n: count, px, py, adj, w, edges, start, goal };
}

/** The globals a path algorithm is handed. */
export function graphGlobals(g: Graph): Record<string, Value> {
  return {
    n: g.n,
    adj: g.adj.map((row) => [...row]),
    W: g.w.map((row) => [...row]),
    px: [...g.px],
    py: [...g.py],
    start: g.start,
    goal: g.goal,
    INF,
  };
}

/** The target a search looks for: a value that is present, at a middling index. */
export function searchTarget(sorted: number[], seed: number): number {
  const random = rng(seed);
  return sorted[Math.floor(random() * sorted.length)] ?? 0;
}
