import { describe, it, expect } from 'vitest';
import {
  ALGORITHMS,
  algorithmsIn,
  datasetFor,
  listing,
  LANGUAGES,
  type Algorithm,
  type Language,
} from '../src/core/cs/algorithms';
import { ARRAY_SHAPES, INF, makeArray, makeGraph, type Graph } from '../src/core/cs/datasets';
import { measure, trace } from '../src/core/cs/trace';
import { fit } from '../src/core/cs/complexity';
import { run, type Value } from '../src/core/cs/pylite';

/* The algorithms.
 *
 * Two kinds of assertion, and the distinction matters. Correctness is checked
 * against a definition — a sorted array is one that is ascending and is a
 * permutation of its input; a shortest path is the one a reference
 * implementation written separately in TypeScript agrees on. Cost is checked
 * against a closed form — selection sort makes exactly n(n−1)/2 comparisons,
 * binary search makes at most ⌊log₂n⌋+1 probes. Nothing here is compared
 * against output this code once produced.
 */

const sorts = algorithmsIn('sort');
const searches = algorithmsIn('search');
const paths = algorithmsIn('path');

/** Runs an algorithm's own Python on a dataset and hands back the globals. */
function execute(algorithm: Algorithm, n: number, shape: Parameters<typeof datasetFor>[2], seed = 7) {
  const dataset = datasetFor(algorithm.family, n, shape, seed);
  const result = trace(algorithm.python, {
    globals: dataset.globals,
    observe: algorithm.family === 'path' ? '' : 'a',
    watch: ['lo', 'hi', 'mid', 'i', 'found', 'dist', 'parent', 'visited'],
    maxFrames: 40000,
  });
  return { dataset, ...result };
}

const numbers = (v: Value): number[] => (Array.isArray(v) ? v.map((x) => (typeof x === 'number' ? x : NaN)) : []);

describe('the catalogue itself', () => {
  it('has the three families, with the algorithms the mode promises', () => {
    expect(sorts.length).toBe(9);
    expect(searches.length).toBe(4);
    expect(paths.length).toBe(6);
    expect(new Set(ALGORITHMS.map((a) => a.id)).size).toBe(ALGORITHMS.length);
  });

  it('gives every algorithm a translation in every language', () => {
    for (const algorithm of ALGORITHMS) {
      for (const { id } of LANGUAGES) {
        const { code } = listing(algorithm, id as Language);
        expect(code, `${algorithm.id} in ${id}`).not.toMatch(/No .* translation/);
        expect(code.trim().length, `${algorithm.id} in ${id}`).toBeGreaterThan(40);
      }
    }
  });

  it('aligns every translated line to a line that exists, in order', () => {
    for (const algorithm of ALGORITHMS) {
      const pythonLines = algorithm.python.replace(/\n$/, '').split('\n').length;
      for (const { id } of LANGUAGES) {
        if (id === 'python') continue;
        const { code, origin } = listing(algorithm, id as Language);
        const where = `${algorithm.id} in ${id}`;
        expect(origin.length, where).toBe(code.split('\n').length);
        let previous = 0;
        for (const line of origin) {
          if (line === 0) continue;
          expect(line, `${where}: marker past the end of the Python`).toBeLessThanOrEqual(pythonLines);
          // Non-decreasing: a marker that jumps backwards is a copy-paste from
          // another algorithm, which is exactly what this is here to catch.
          expect(line, `${where}: markers out of order`).toBeGreaterThanOrEqual(previous);
          previous = line;
        }
        expect(origin.some((l) => l > 0), `${where}: no alignment markers at all`).toBe(true);
        // The marker itself must never survive into what is displayed.
        expect(code, where).not.toMatch(/\/\/@\d+\s*$/m);
      }
    }
  });

  it('quotes a complexity and a derivation for each', () => {
    for (const a of ALGORITHMS) {
      expect(a.complexity.best, a.id).toMatch(/[ΘO]/);
      expect(a.complexity.worst, a.id).toMatch(/[ΘO]/);
      expect(a.complexity.derivation.length, a.id).toBeGreaterThan(20);
      expect(a.complexity.curve(64), a.id).toBeGreaterThan(0);
      expect(a.complexity.curve(128), a.id).toBeGreaterThanOrEqual(a.complexity.curve(64));
    }
  });
});

describe('every sort sorts', () => {
  for (const algorithm of sorts) {
    it(`${algorithm.name} leaves a permutation of the input in ascending order`, () => {
      for (const { id: shape } of ARRAY_SHAPES) {
        for (const n of [1, 2, 7, 33]) {
          const { globals, error } = execute(algorithm, n, shape);
          expect(error, `${algorithm.id} at n=${n} ${shape}`).toBeNull();
          const out = numbers(globals.a);
          const input = makeArray(n, shape, 7);
          expect(out.length, `${algorithm.id} ${shape} n=${n}`).toBe(n);
          for (let i = 1; i < out.length; i++) {
            expect(out[i - 1] <= out[i], `${algorithm.id} ${shape} n=${n} at ${i}`).toBe(true);
          }
          // Sorted is not enough: an algorithm that returned [1,1,1] would pass.
          expect([...out].sort((x, y) => x - y)).toEqual([...input].sort((x, y) => x - y));
        }
      }
    });
  }
});

describe('what a sort costs, against the closed form', () => {
  const compares = (algorithm: Algorithm, data: number[]): number => {
    let count = 0;
    run(algorithm.python, { globals: { a: [...data] }, hooks: { onCompare: () => (count += 1) } });
    return count;
  };

  const find = (id: string) => sorts.find((a) => a.id === id)!;

  it('selection sort compares the same number of times whatever the input', () => {
    /* n(n−1)/2 for the inner scan, plus the n outer `least != i` tests. It
     * cannot stop early — that is the point of the algorithm — so the total is
     * identical on sorted, shuffled and reversed input, and this asserts the
     * exact figure rather than merely that the three agree. */
    for (const n of [5, 12, 40]) {
      for (const shape of ['random', 'sorted', 'reversed'] as const) {
        expect(compares(find('selection'), makeArray(n, shape, 3))).toBe((n * (n - 1)) / 2 + n);
      }
    }
  });

  it('bubble sort hits n(n−1)/2 on a reversed array and n−1 on a sorted one', () => {
    for (const n of [5, 12, 40]) {
      expect(compares(find('bubble'), makeArray(n, 'reversed', 3))).toBe((n * (n - 1)) / 2);
      // One pass, n−1 comparisons, then the flag stops it. That flag is the
      // only reason the best case is linear.
      expect(compares(find('bubble'), makeArray(n, 'sorted', 3))).toBe(n - 1);
    }
  });

  it('insertion sort costs the number of inversions, plus the loop guards', () => {
    /* Each `while j >= 0 and a[j] > key` iteration is two comparisons when it
     * continues; the loop ends on either the bound (one comparison) or the
     * order test (two). So: 2·inversions + (guards). Rather than derive the
     * exact constant, the check is the shape — a sorted array does the minimum
     * and a reversed one does the maximum, and the maximum is ~4× the minimum
     * bound n−1 at n = 40. */
    const sortedCost = compares(find('insertion'), makeArray(40, 'sorted', 3));
    const reversedCost = compares(find('insertion'), makeArray(40, 'reversed', 3));
    expect(sortedCost).toBeLessThan(3 * 40);
    expect(reversedCost).toBeGreaterThan(20 * 40);
  });

  it('counting and radix never compare two elements, so the order costs them nothing', () => {
    /* They do evaluate loop guards, and those are counted like any other
     * comparison — what they never do is compare one element against another.
     * The observable consequence is that the count does not move when the input
     * is reordered, which no comparison sort can manage. */
    for (const id of ['counting', 'radix']) {
      const shuffled = compares(find(id), makeArray(60, 'random', 3));
      const sorted = compares(find(id), makeArray(60, 'sorted', 3));
      const reversed = compares(find(id), makeArray(60, 'reversed', 3));
      expect(sorted, id).toBe(shuffled);
      expect(reversed, id).toBe(shuffled);
    }
    // The contrast: a comparison sort's count moves a long way on the same data.
    expect(compares(find('bubble'), makeArray(60, 'sorted', 3))).not.toBe(
      compares(find('bubble'), makeArray(60, 'reversed', 3)),
    );
  });

  it('quicksort degrades on the sorted input its pivot choice cannot handle', () => {
    const shuffled = compares(find('quick'), makeArray(60, 'random', 3));
    const sorted = compares(find('quick'), makeArray(60, 'sorted', 3));
    // Every partition peels off exactly one element, so the partition scans
    // alone come to n(n−1)/2; the recursion guards add the rest.
    expect(sorted).toBeGreaterThanOrEqual((60 * (60 - 1)) / 2);
    expect(sorted).toBeGreaterThan(2 * shuffled);
  });

  it('merge sort does about n log n comparisons and does not care about the input', () => {
    const n = 64;
    const expected = n * Math.log2(n);
    for (const shape of ['random', 'sorted', 'reversed'] as const) {
      const cost = compares(find('merge'), makeArray(n, shape, 3));
      /* Merging two runs of length m takes between m and 2m−1 element
       * comparisons, so the element comparisons alone sit between ½n log n and
       * n log n. Each merge step also evaluates the two-part `while` guard, so
       * the counted total is a small multiple of that — the point of the bound
       * is that all three inputs land in the same band, which is merge sort's
       * defining property. */
      expect(cost, shape).toBeGreaterThan(expected * 0.4);
      expect(cost, shape).toBeLessThan(expected * 6);
    }
  });
});

describe('every search finds the value', () => {
  for (const algorithm of searches) {
    it(`${algorithm.name} returns the index the value is actually at`, () => {
      for (const n of [1, 2, 9, 40, 101]) {
        const { globals, dataset, error } = execute(algorithm, n, 'random');
        expect(error, `${algorithm.id} at n=${n}`).toBeNull();
        const a = numbers(dataset.globals.a);
        const found = globals.found;
        expect(typeof found).toBe('number');
        expect(found, `${algorithm.id} at n=${n} said not found`).not.toBe(-1);
        expect(a[found as number], `${algorithm.id} at n=${n}`).toBe(dataset.target);
      }
    });

    it(`${algorithm.name} returns −1 for a value that is not there`, () => {
      const a = Array.from({ length: 40 }, (_, i) => 2 * i + 2);
      const result = run(algorithm.python, { globals: { a, target: 7 } });
      expect(result.globals.found, algorithm.id).toBe(-1);
    });
  }

  it('binary search never probes more than ⌊log₂n⌋ + 1 times', () => {
    const binary = searches.find((a) => a.id === 'binary')!;
    for (const n of [7, 40, 101, 513]) {
      const a = Array.from({ length: n }, (_, i) => i * 2);
      // The hardest target is one that is absent: the window must shrink to nothing.
      let probes = 0;
      run(binary.python, {
        globals: { a, target: -1 },
        hooks: { onRead: () => (probes += 1) },
      });
      // Two reads of a[mid] per iteration (the == then the <), so halve it.
      const iterations = probes / 2;
      expect(iterations, `n=${n}`).toBeLessThanOrEqual(Math.floor(Math.log2(n)) + 1);
    }
  });

  it('linear search probes every element before giving up', () => {
    const linear = searches.find((a) => a.id === 'linear')!;
    const a = Array.from({ length: 50 }, (_, i) => i);
    let probes = 0;
    run(linear.python, { globals: { a, target: 999 }, hooks: { onRead: () => (probes += 1) } });
    expect(probes).toBe(50);
  });
});

// --------------------------------------------------------------- pathfinding

/** A shortest path worked out independently, to check the catalogue against. */
function referenceShortest(g: Graph): { cost: number[]; hops: number[] } {
  const cost = new Array<number>(g.n).fill(INF);
  const hops = new Array<number>(g.n).fill(INF);
  const done = new Array<boolean>(g.n).fill(false);
  cost[g.start] = 0;
  hops[g.start] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < g.n; i++) if (!done[i] && cost[i] < (u < 0 ? INF : cost[u])) u = i;
    if (u < 0) break;
    done[u] = true;
    for (const v of g.adj[u]) {
      if (cost[u] + g.w[u][v] < cost[v]) {
        cost[v] = cost[u] + g.w[u][v];
        hops[v] = hops[u] + 1;
      }
    }
  }
  // Fewest hops is a separate question, and needs its own sweep.
  const bfsHops = new Array<number>(g.n).fill(INF);
  bfsHops[g.start] = 0;
  const queue = [g.start];
  while (queue.length) {
    const u = queue.shift() as number;
    for (const v of g.adj[u]) {
      if (bfsHops[v] === INF) {
        bfsHops[v] = bfsHops[u] + 1;
        queue.push(v);
      }
    }
  }
  return { cost, hops: bfsHops };
}

/** Walks `parent` back from the goal and adds up what the route actually costs. */
function routeOf(g: Graph, parent: number[]): { cost: number; hops: number } | null {
  const seen = new Set<number>();
  let node = g.goal;
  let cost = 0;
  let hops = 0;
  while (node !== g.start) {
    const up = parent[node];
    if (up === undefined || up < 0 || seen.has(node)) return null;
    seen.add(node);
    if (g.w[up][node] >= INF) return null;
    cost += g.w[up][node];
    hops += 1;
    node = up;
    if (hops > g.n) return null;
  }
  return { cost, hops };
}

describe('every path algorithm gets there', () => {
  const graph = makeGraph(36, 11);
  const reference = referenceShortest(graph);

  const routeFrom = (algorithm: Algorithm) => {
    const dataset = datasetFor('path', 36, 'random', 11);
    const result = run(algorithm.python, { globals: dataset.globals, maxSteps: 2_000_000 });
    const parent = numbers(result.globals.parent);
    return { route: routeOf(graph, parent), globals: result.globals };
  };

  it('the test graph is connected, or none of this means anything', () => {
    expect(reference.cost[graph.goal]).toBeLessThan(INF);
    expect(graph.start).not.toBe(graph.goal);
  });

  for (const algorithm of paths) {
    it(`${algorithm.name} returns a route that really connects start to goal`, () => {
      const { route } = routeFrom(algorithm);
      expect(route, algorithm.id).not.toBeNull();
      expect(route!.cost, algorithm.id).toBeGreaterThan(0);
    });
  }

  it('Dijkstra, A* and Bellman–Ford all find the cheapest route, and it is the reference one', () => {
    for (const id of ['dijkstra', 'astar', 'bellman-ford']) {
      const { route } = routeFrom(paths.find((a) => a.id === id)!);
      expect(route!.cost, id).toBe(reference.cost[graph.goal]);
    }
  });

  it('breadth-first finds the fewest streets, which is a different question', () => {
    const { route } = routeFrom(paths.find((a) => a.id === 'bfs')!);
    expect(route!.hops).toBe(reference.hops[graph.goal]);
    // And its route is at least as expensive as the cheapest one — usually more.
    expect(route!.cost).toBeGreaterThanOrEqual(reference.cost[graph.goal]);
  });

  it('depth-first and greedy find a route but not the cheapest one', () => {
    for (const id of ['dfs', 'greedy']) {
      const { route } = routeFrom(paths.find((a) => a.id === id)!);
      expect(route!.cost, id).toBeGreaterThanOrEqual(reference.cost[graph.goal]);
    }
  });

  it('A* settles fewer nodes than Dijkstra while returning the same route', () => {
    const settled = (id: string) => {
      const { globals } = routeFrom(paths.find((a) => a.id === id)!);
      return numbers(globals.visited).reduce((acc, v) => acc + (v ? 1 : 0), 0);
    };
    /* This is the entire argument for A*, and it is worth a test rather than a
     * sentence: the heuristic is admissible, so the answer is unchanged, and it
     * is informative, so the work is less. */
    expect(settled('astar')).toBeLessThan(settled('dijkstra'));
  });
});

// ---------------------------------------------------------------- the timeline

describe('the trace', () => {
  it('ends with the array actually sorted, frame by frame', () => {
    const bubble = sorts.find((a) => a.id === 'bubble')!;
    const { frames, error } = execute(bubble, 24, 'random');
    expect(error).toBeNull();
    const last = frames[frames.length - 1];
    for (let i = 1; i < last.data.length; i++) expect(last.data[i - 1] <= last.data[i]).toBe(true);
  });

  it('never moves an element without a frame recording it', () => {
    const insertion = sorts.find((a) => a.id === 'insertion')!;
    const { frames } = execute(insertion, 16, 'reversed');
    /* Consecutive frames may share their array — that is the copy-on-change
     * optimisation — but no *change* may happen between two frames that both
     * claim the same contents. Checked by replaying: every difference between
     * neighbouring frames must be at an index the later frame is focused on. */
    for (let f = 1; f < frames.length; f++) {
      const before = frames[f - 1].data;
      const after = frames[f].data;
      if (before === after) continue;
      const moved: number[] = [];
      for (let i = 0; i < after.length; i++) if (before[i] !== after[i]) moved.push(i);
      for (const index of moved) {
        expect(frames[f].focus.includes(index) || frames[f].kind === 'update' || frames[f].kind === 'end').toBe(true);
      }
    }
  });

  it('gives binary search a timeline even though it barely touches the array', () => {
    const binary = searches.find((a) => a.id === 'binary')!;
    const { frames } = execute(binary, 64, 'random');
    // `lo = mid + 1` writes to no list at all; without the watched-name rule
    // those steps would be invisible and the window would appear to teleport.
    expect(frames.some((f) => f.kind === 'update')).toBe(true);
    expect(frames.length).toBeGreaterThan(6);
  });

  it('reports a failure with the line, and keeps the frames it managed', () => {
    const result = trace('a[0] = 1\nb = undefined_name\n', { globals: { a: [5] }, observe: 'a' });
    expect(result.error?.line).toBe(2);
    expect(result.error?.message).toMatch(/undefined_name/);
    expect(result.frames.length).toBeGreaterThan(1);
  });

  it('says so when it runs out of frames instead of pretending to be complete', () => {
    const bubble = sorts.find((a) => a.id === 'bubble')!;
    const result = trace(bubble.python, {
      globals: { a: makeArray(60, 'reversed', 1) },
      observe: 'a',
      maxFrames: 50,
    });
    expect(result.truncated).toBe(true);
    expect(result.frames.length).toBeLessThanOrEqual(51);
    // Truncating the recording must not truncate the run.
    const out = numbers(result.globals.a);
    for (let i = 1; i < out.length; i++) expect(out[i - 1] <= out[i]).toBe(true);
  });
});

// --------------------------------------------------------------- complexity

describe('the measured complexity agrees with the quoted one', () => {
  const sizes = [8, 16, 32, 64, 128];
  const measureSort = (id: string, shape: Parameters<typeof makeArray>[1] = 'random') => {
    const algorithm = sorts.find((a) => a.id === id)!;
    const { points, error } = measure(algorithm.python, sizes, (n) => ({ a: makeArray(n, shape, 5) }));
    expect(error, id).toBeNull();
    return fit(points.map((p) => ({ n: p.n, cost: p.operations })));
  };

  it('puts the quadratic sorts at an exponent near 2', () => {
    for (const id of ['bubble', 'selection', 'insertion']) {
      const f = measureSort(id);
      expect(f, id).not.toBeNull();
      expect(f!.exponent, `${id} exponent ${f!.exponent}`).toBeGreaterThan(1.7);
      expect(f!.exponent, `${id} exponent ${f!.exponent}`).toBeLessThan(2.3);
      expect(f!.model.id, id).toBe('quadratic');
    }
  });

  it('puts the n log n sorts between linear and quadratic, and picks n log n', () => {
    for (const id of ['merge', 'heap', 'quick']) {
      const f = measureSort(id);
      expect(f!.exponent, `${id} exponent ${f!.exponent}`).toBeGreaterThan(1.0);
      expect(f!.exponent, `${id} exponent ${f!.exponent}`).toBeLessThan(1.6);
      expect(f!.model.id, id).toBe('linearithmic');
    }
  });

  it('puts the counting sorts at linear, once n is past the fixed value range', () => {
    /* Counting sort is Θ(n + k), and k is fixed at 99 here. Measured over
     * 8…128 the k term dominates and the curve looks flatter than linear —
     * which is true, and worth knowing, and not what the quoted Θ(n + k) is
     * about. Measured where n ≫ k, the n term takes over and it is linear. */
    const big = [128, 256, 512, 1024, 2048];
    for (const id of ['counting', 'radix']) {
      const algorithm = sorts.find((a) => a.id === id)!;
      const { points, error } = measure(algorithm.python, big, (n) => ({ a: makeArray(n, 'random', 5) }));
      expect(error, id).toBeNull();
      const f = fit(points.map((p) => ({ n: p.n, cost: p.operations })));
      expect(f!.model.id, `${id} measured ${f!.model.id}`).toBe('linear');
    }

    // And the small-n behaviour is real, not noise: the constant k shows up.
    const small = measureSort('counting');
    expect(small!.exponent).toBeLessThan(1);
  });

  it('catches quicksort falling to quadratic on the input its pivot cannot handle', () => {
    expect(measureSort('quick', 'sorted')!.model.id).toBe('quadratic');
    expect(measureSort('quick', 'random')!.model.id).toBe('linearithmic');
  });

  it('puts binary search at log n and linear search at n', () => {
    const bigger = [64, 128, 256, 512, 1024];
    for (const [id, expected] of [
      ['binary', 'log'],
      ['linear', 'linear'],
      ['jump', 'sqrt'],
    ] as const) {
      const algorithm = searches.find((a) => a.id === id)!;
      const { points } = measure(algorithm.python, bigger, (n) => {
        const a = Array.from({ length: n }, (_, i) => i * 2);
        // Absent, so every method does its full worst case rather than getting lucky.
        return { a, target: -1 };
      });
      const f = fit(points.map((p) => ({ n: p.n, cost: p.counts.statements })));
      expect(f!.model.id, `${id} measured ${f!.model.id}`).toBe(expected);
    }
  });
});
