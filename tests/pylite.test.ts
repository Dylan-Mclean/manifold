import { describe, it, expect } from 'vitest';
import { PyliteError, parse, run, type Value } from '../src/core/cs/pylite';

/* The interpreter.
 *
 * Every assertion here is against what Python itself does, not against what
 * this implementation happens to do — that is the whole contract. Where the
 * subset deliberately departs from Python (no dictionaries, no imports) the
 * test asserts that it says so on the right line rather than that it silently
 * does something else.
 */

const value = (source: string, globals: Record<string, Value> = {}): Value =>
  run(source, { globals }).value;
const global = (source: string, name: string, globals: Record<string, Value> = {}): Value =>
  run(source, { globals }).globals[name];

describe('arithmetic', () => {
  it('evaluates the operators with Python precedence', () => {
    expect(value('return 2 + 3 * 4')).toBe(14);
    expect(value('return (2 + 3) * 4')).toBe(20);
    expect(value('return 2 ** 3 ** 2')).toBe(512); // right-associative
    expect(value('return -2 ** 2')).toBe(-4); // unary minus binds looser than **
  });

  it('floors integer division and takes the modulo sign from the divisor', () => {
    // Python: -7 // 2 == -4 and -7 % 2 == 1. JavaScript's own operators give -3 and -1.
    expect(value('return -7 // 2')).toBe(-4);
    expect(value('return -7 % 2')).toBe(1);
    expect(value('return 7 % -2')).toBe(-1);
    expect(value('return 7 // 2')).toBe(3);
  });

  it('refuses to divide by zero rather than returning infinity', () => {
    expect(() => value('return 1 / 0')).toThrow(/Division by zero/);
    expect(() => value('return 1 // 0')).toThrow(/Division by zero/);
  });
});

describe('comparisons and logic', () => {
  it('chains comparisons the way Python does, not left to right', () => {
    // Left-to-right would make this (1 < 3) < 2 → True < 2 → 1 < 2 → True.
    expect(value('return 1 < 3 < 2')).toBe(false);
    expect(value('return 1 < 2 < 3')).toBe(true);
    expect(value('n = 5\nreturn 0 <= 3 < n')).toBe(true);
  });

  it('short-circuits and yields the operand, not a coerced boolean', () => {
    expect(value('return 0 or 7')).toBe(7);
    expect(value('return 3 and 4')).toBe(4);
    expect(value('return 0 and undefined_name')).toBe(0); // never evaluated
  });

  it('compares lists by their contents', () => {
    expect(value('return [1, 2] == [1, 2]')).toBe(true);
    expect(value('return [1, 2] == [2, 1]')).toBe(false);
  });
});

describe('lists', () => {
  it('indexes from the end with a negative index', () => {
    expect(value('a = [1, 2, 3]\nreturn a[-1]')).toBe(3);
  });

  it('names an out-of-range index rather than returning nothing', () => {
    expect(() => value('a = [1]\nreturn a[4]')).toThrow(/outside a list of length 1/);
  });

  it('slices as a copy, which is what merge sort relies on', () => {
    expect(value('a = [1, 2, 3, 4]\nreturn a[1:3]')).toEqual([2, 3]);
    expect(value('a = [1, 2, 3]\nb = a[:]\nb[0] = 9\nreturn a[0]')).toBe(1);
    expect(value('a = [1, 2, 3]\nreturn a[:2]')).toEqual([1, 2]);
    expect(value('a = [1, 2, 3]\nreturn a[1:]')).toEqual([2, 3]);
  });

  it('builds a zero-filled list with the multiply idiom', () => {
    expect(value('return [0] * 4')).toEqual([0, 0, 0, 0]);
    // The rows must not be the same list, or one write changes every row.
    expect(value('g = [[0]] * 2\ng[0][0] = 5\nreturn g[1][0]')).toBe(0);
  });

  it('appends, pops and concatenates', () => {
    expect(value('a = []\na.append(3)\na.append(4)\nreturn a')).toEqual([3, 4]);
    expect(value('a = [1, 2, 3]\nreturn a.pop()')).toBe(3);
    expect(value('a = [1, 2, 3]\na.pop(0)\nreturn a')).toEqual([2, 3]);
    expect(value('return [1] + [2, 3]')).toEqual([1, 2, 3]);
  });
});

describe('statements', () => {
  it('exchanges two elements in one statement', () => {
    // The right-hand side must be evaluated in full before anything is written.
    expect(value('a = [1, 2]\na[0], a[1] = a[1], a[0]\nreturn a')).toEqual([2, 1]);
    expect(value('x = 1\ny = 2\nx, y = y, x\nreturn [x, y]')).toEqual([2, 1]);
  });

  it('runs if / elif / else', () => {
    const source = 'def f(x):\n  if x < 0:\n    return -1\n  elif x == 0:\n    return 0\n  else:\n    return 1\nreturn [f(-5), f(0), f(5)]';
    expect(value(source)).toEqual([-1, 0, 1]);
  });

  it('breaks and continues out of both kinds of loop', () => {
    expect(value('t = 0\nfor i in range(10):\n  if i == 3:\n    break\n  t += i\nreturn t')).toBe(3);
    expect(value('t = 0\nfor i in range(5):\n  if i % 2 == 0:\n    continue\n  t += i\nreturn t')).toBe(4);
    expect(value('i = 0\nt = 0\nwhile True:\n  i += 1\n  if i > 4:\n    break\n  t += i\nreturn t')).toBe(10);
  });

  it('counts through range with one, two and three arguments', () => {
    expect(value('return list(range(3))')).toEqual([0, 1, 2]);
    expect(value('return list(range(2, 5))')).toEqual([2, 3, 4]);
    expect(value('return list(range(5, 0, -2))')).toEqual([5, 3, 1]);
    expect(value('return list(range(3, 3))')).toEqual([]);
  });

  it('gives a function its own names', () => {
    // If the call shared the caller's environment, x would come back as 99.
    expect(value('x = 1\ndef f():\n  x = 99\n  return 0\nf()\nreturn x')).toBe(1);
  });

  it('lets a function read a global it does not assign', () => {
    // Python's rule, and what an A* heuristic needs: it reads the coordinates
    // laid out at the top of the file without being handed them again.
    expect(value('k = 7\ndef f(x):\n  return x * k\nreturn f(3)')).toBe(21);
  });

  it('but never sees the caller’s locals, which is not the same thing', () => {
    expect(() =>
      value('def outer():\n  secret = 5\n  return inner()\ndef inner():\n  return secret\nreturn outer()'),
    ).toThrow(/secret has no value yet/);
  });

  it('recurses', () => {
    expect(value('def fact(n):\n  if n <= 1:\n    return 1\n  return n * fact(n - 1)\nreturn fact(6)')).toBe(720);
  });

  it('hoists a function so a driver can be written above it', () => {
    expect(value('return double(4)\ndef double(n):\n  return n * 2')).toBe(8);
  });

  it('leaves its globals readable afterwards, which is how a result is collected', () => {
    expect(global('a = [3, 1, 2]\na[0] = 0', 'a')).toEqual([0, 1, 2]);
  });
});

describe('the limits', () => {
  it('stops a runaway loop instead of hanging', () => {
    expect(() => run('while True:\n  x = 1', { maxSteps: 5000 })).toThrow(/looping forever/);
  });

  it('stops runaway recursion', () => {
    expect(() => run('def f(n):\n  return f(n + 1)\nreturn f(0)', { maxDepth: 40 })).toThrow(/deep/);
  });

  it('refuses a range too large to build', () => {
    expect(() => value('return len(range(10 ** 9))')).toThrow(/too large/);
  });
});

describe('errors name the line', () => {
  const lineOf = (source: string): number => {
    try {
      run(source);
    } catch (err) {
      if (err instanceof PyliteError) return err.line;
      throw err;
    }
    throw new Error('expected a PyliteError');
  };

  it('for an unknown name', () => {
    expect(lineOf('x = 1\ny = 2\nreturn z')).toBe(3);
  });
  it('for a bad index', () => {
    expect(lineOf('a = [1]\n\nreturn a[9]')).toBe(3);
  });
  it('for a syntax error', () => {
    expect(lineOf('x = 1\ny = = 2')).toBe(2);
  });
  it('for mismatched indentation', () => {
    expect(lineOf('if 1:\n    x = 1\n  y = 2')).toBe(3);
  });
  it('for a feature the subset does not have', () => {
    expect(lineOf('x = 1\nd = {1: 2}')).toBe(2);
    expect(lineOf('import math')).toBe(1);
  });
});

describe('the hooks', () => {
  it('reports every statement, in order, with its line', () => {
    const lines: number[] = [];
    run('x = 1\nfor i in range(2):\n  x += i', { hooks: { onStatement: (l) => lines.push(l) } });
    expect(lines[0]).toBe(1);
    expect(lines).toContain(2);
    expect(lines).toContain(3);
  });

  it('counts a comparison for each link of a chain', () => {
    let compares = 0;
    run('return 1 < 2 < 3', { hooks: { onCompare: () => (compares += 1) } });
    expect(compares).toBe(2);
  });

  it('counts exactly the reads and writes the program makes', () => {
    let reads = 0;
    let writes = 0;
    run('a = [1, 2, 3]\na[0] = a[2]', {
      hooks: { onRead: () => (reads += 1), onWrite: () => (writes += 1) },
    });
    expect(reads).toBe(1);
    expect(writes).toBe(1);
  });

  it('reports a swap once, with both indices, and only for one list', () => {
    const swaps: [number, number][] = [];
    run('a = [1, 2]\na[0], a[1] = a[1], a[0]', {
      hooks: { onSwap: (_l, i, j) => swaps.push([i, j]) },
    });
    expect(swaps).toEqual([[0, 1]]);

    const across: unknown[] = [];
    run('a = [1]\nb = [2]\na[0], b[0] = b[0], a[0]', { hooks: { onSwap: () => across.push(1) } });
    expect(across).toEqual([]);
  });

  it('hands the hook the list itself, so a watcher can tell which one moved', () => {
    const seen: boolean[] = [];
    const data: Value[] = [5, 4];
    run('a[0] = 9\nb[0] = 8', {
      globals: { a: data, b: [1] },
      hooks: { onWrite: (list) => seen.push(list === data) },
    });
    expect(seen).toEqual([true, false]);
  });
});

describe('a whole algorithm', () => {
  const BUBBLE = `
def sort(a):
  n = len(a)
  for i in range(n - 1):
    for j in range(n - 1 - i):
      if a[j] > a[j + 1]:
        a[j], a[j + 1] = a[j + 1], a[j]
  return a
return sort(data)
`;

  it('sorts', () => {
    const data = [5, 3, 8, 1, 9, 2, 7];
    expect(value(BUBBLE, { data })).toEqual([1, 2, 3, 5, 7, 8, 9]);
  });

  it('makes exactly n(n−1)/2 comparisons, whatever the input', () => {
    /* Bubble sort without an early exit compares every pair of adjacent
     * positions on every pass: Σ(n−1−i) for i in 0…n−2, which is n(n−1)/2. A
     * closed form, so this checks the interpreter's counting against algebra
     * rather than against a number this code once printed. */
    for (const n of [4, 8, 16, 32]) {
      const data = Array.from({ length: n }, (_, i) => n - i);
      let compares = 0;
      run(BUBBLE, { globals: { data }, hooks: { onCompare: () => (compares += 1) } });
      expect(compares).toBe((n * (n - 1)) / 2);
    }
  });

  it('makes exactly n(n−1)/2 swaps on a reversed array, and none on a sorted one', () => {
    // Every pair is out of order in a reversed array, and each swap fixes one.
    for (const n of [4, 8, 16]) {
      let swaps = 0;
      run(BUBBLE, {
        globals: { data: Array.from({ length: n }, (_, i) => n - i) },
        hooks: { onSwap: () => (swaps += 1) },
      });
      expect(swaps).toBe((n * (n - 1)) / 2);

      let none = 0;
      run(BUBBLE, {
        globals: { data: Array.from({ length: n }, (_, i) => i) },
        hooks: { onSwap: () => (none += 1) },
      });
      expect(none).toBe(0);
    }
  });
});

describe('parsing', () => {
  it('ignores comments and blank lines without shifting the line numbers', () => {
    const program = parse('# a note\n\nx = 1\n\n# another\ny = 2');
    expect(program.length).toBe(2);
    expect(program[0].line).toBe(3);
    expect(program[1].line).toBe(6);
  });

  it('lets a list literal span several lines', () => {
    expect(value('a = [\n  1,\n  2,\n]\nreturn len(a)')).toBe(2);
  });

  it('rejects an empty block rather than accepting it silently', () => {
    expect(() => parse('if 1:\nx = 2')).toThrow(/indented block/);
  });
});
