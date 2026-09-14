/* The catalogue.
 *
 * Three families, each a single goal with interchangeable ways of reaching it,
 * because that is the comparison worth making: nine ways to put an array in
 * order, six ways to get across a map, four ways to find a value. Swapping the
 * algorithm and watching the same goal being met differently is the whole
 * point of the mode.
 *
 * The Python is the implementation — it is what runs, what the animation is
 * made of, and what the operation counts describe. The other four languages are
 * reference translations of the same algorithm, line-aligned so the highlight
 * follows in whichever one is on screen, but they are not executed: the
 * renderer has no `unsafe-eval` and would not run somebody's C in a web page
 * even if it did.
 *
 * Conventions the visualisers rely on, and which the starter code follows:
 *
 *   sort    the list is called `a` and is sorted in place, ascending
 *   search  `a` is the sorted list, `target` the value, `found` the answer
 *           (−1 for absent), with `lo`, `hi`, `mid` and `i` watched as they move
 *   path    `dist`, `visited` and `parent` are lists indexed by node, and the
 *           route is read back by following `parent` from `goal`
 *
 * Custom code that keeps to those names gets the same picture. Code that does
 * not still runs, and still gets counted and fitted; it just has less to draw.
 */

import type { Value } from './pylite';
import { INF, makeArray, makeGraph, searchTarget, type ArrayShape } from './datasets';
import { TRANSLATIONS } from './translations';

export type Family = 'sort' | 'search' | 'path';
export type Language = 'python' | 'javascript' | 'c' | 'cpp' | 'java';

export const LANGUAGES: { id: Language; label: string; runnable: boolean }[] = [
  { id: 'python', label: 'Python', runnable: true },
  { id: 'javascript', label: 'JavaScript', runnable: false },
  { id: 'c', label: 'C', runnable: false },
  { id: 'cpp', label: 'C++', runnable: false },
  { id: 'java', label: 'Java', runnable: false },
];

export interface FamilyInfo {
  id: Family;
  name: string;
  goal: string;
  blurb: string;
  /** The global the picture is made from. */
  observe: string;
  /** Globals shown beside the picture and used to drive it. */
  watch: string[];
}

export const FAMILIES: FamilyInfo[] = [
  {
    id: 'sort',
    name: 'Sorting',
    goal: 'Put the array in ascending order.',
    blurb:
      'Each bar is a number and its height is its value. Every algorithm here ends with the same picture — a staircase — and they differ only in how they get there and how much work it takes.',
    observe: 'a',
    watch: [],
  },
  {
    id: 'search',
    name: 'Searching',
    goal: 'Find where a value sits in a sorted array.',
    blurb:
      'The array is already in order. What changes is how much of it each method has to look at: the window that is still in play is shaded, and the probe is marked.',
    observe: 'a',
    watch: ['lo', 'hi', 'mid', 'i', 'found', 'step'],
  },
  {
    id: 'path',
    name: 'Pathfinding',
    goal: 'Get from the start to the goal as cheaply as possible.',
    blurb:
      'A road network with distances along each street. Nodes light up as they are settled and streets light up as they are chosen, so the difference between an algorithm that finds the cheapest route and one that merely finds a route is visible rather than asserted.',
    observe: '',
    watch: ['dist', 'visited', 'parent', 'u', 'queue', 'stack'],
  },
];

export const FAMILY_BY_ID = new Map(FAMILIES.map((f) => [f.id, f]));

export interface Complexity {
  best: string;
  average: string;
  worst: string;
  space: string;
  /** Whether equal elements keep their original order. Sorting only. */
  stable?: boolean;
  /** The recurrence or sum the bound comes from. */
  derivation: string;
  /** The theoretical operation count, drawn against the measured one. */
  curve: (n: number) => number;
  /** What the numbers mean, in a sentence or two. */
  notes: string;
}

export interface Algorithm {
  id: string;
  family: Family;
  name: string;
  blurb: string;
  python: string;
  complexity: Complexity;
}

/* Helpers for the curves. A theoretical count is quoted up to a constant, and
 * the constant is fitted to the measurement rather than guessed, so these are
 * shapes not values — see fitScale() below. */
const lg = (n: number) => Math.log2(Math.max(2, n));

// ------------------------------------------------------------------ sorting

const SORTS: Algorithm[] = [
  {
    id: 'bubble',
    family: 'sort',
    name: 'Bubble sort',
    blurb: 'Walk the array swapping neighbours that are out of order, and repeat until a pass changes nothing.',
    python: `def sort(a):
    n = len(a)
    for i in range(n - 1):
        swapped = False
        for j in range(n - 1 - i):
            if a[j] > a[j + 1]:
                a[j], a[j + 1] = a[j + 1], a[j]
                swapped = True
        if not swapped:
            break
    return a

sort(a)
`,
    complexity: {
      best: 'Θ(n)',
      average: 'Θ(n²)',
      worst: 'Θ(n²)',
      space: 'O(1)',
      stable: true,
      derivation: 'Pass i compares n−1−i adjacent pairs, so Σ(n−1−i) for i = 0…n−2 = n(n−1)/2.',
      curve: (n) => (n * (n - 1)) / 2,
      notes:
        'The flag is what buys the linear best case: an already-sorted array is one pass of n−1 comparisons and no swaps. Nothing else rescues it — every swap moves an element one place, and an element that starts n positions from home needs n of them.',
    },
  },
  {
    id: 'insertion',
    family: 'sort',
    name: 'Insertion sort',
    blurb: 'Grow a sorted prefix, sliding each new element back to where it belongs.',
    python: `def sort(a):
    for i in range(1, len(a)):
        key = a[i]
        j = i - 1
        while j >= 0 and a[j] > key:
            a[j + 1] = a[j]
            j -= 1
        a[j + 1] = key
    return a

sort(a)
`,
    complexity: {
      best: 'Θ(n)',
      average: 'Θ(n²)',
      worst: 'Θ(n²)',
      space: 'O(1)',
      stable: true,
      derivation: 'Element i moves back by its number of inversions; the total is the inversion count, at most n(n−1)/2.',
      curve: (n) => (n * (n - 1)) / 4,
      notes:
        'The one quadratic sort worth keeping. Its cost is the number of inversions in the input, not the size of it, so on nearly-sorted data it really is linear — which is why the fast sorts switch to it for small sub-arrays.',
    },
  },
  {
    id: 'selection',
    family: 'sort',
    name: 'Selection sort',
    blurb: 'Find the smallest remaining element and put it in place. Repeat.',
    python: `def sort(a):
    n = len(a)
    for i in range(n):
        least = i
        for j in range(i + 1, n):
            if a[j] < a[least]:
                least = j
        if least != i:
            a[i], a[least] = a[least], a[i]
    return a

sort(a)
`,
    complexity: {
      best: 'Θ(n²)',
      average: 'Θ(n²)',
      worst: 'Θ(n²)',
      space: 'O(1)',
      stable: false,
      derivation: 'Pass i scans n−1−i elements regardless of their values: Σ = n(n−1)/2, always.',
      curve: (n) => (n * (n - 1)) / 2,
      notes:
        'The only sort here whose best and worst cases are the same: it cannot finish early because it cannot know the minimum without looking at everything. What it does have is at most n−1 swaps, which matters when a swap is expensive and a comparison is not.',
    },
  },
  {
    id: 'shell',
    family: 'sort',
    name: 'Shell sort',
    blurb: 'Insertion sort on elements a gap apart, with the gap shrinking to one.',
    python: `def sort(a):
    n = len(a)
    gap = n // 2
    while gap > 0:
        for i in range(gap, n):
            key = a[i]
            j = i
            while j >= gap and a[j - gap] > key:
                a[j] = a[j - gap]
                j -= gap
            a[j] = key
        gap = gap // 2
    return a

sort(a)
`,
    complexity: {
      best: 'Θ(n log n)',
      average: '≈ Θ(n^1.5)',
      worst: 'Θ(n²)',
      space: 'O(1)',
      stable: false,
      derivation: 'Θ(n²) for the halving gaps used here; better sequences reach Θ(n^4/3).',
      curve: (n) => Math.pow(n, 1.5),
      notes:
        'The first pass moves elements a long way for very little, so the final gap-of-one pass has almost nothing left to do. Its exact complexity depends entirely on the gap sequence and for most sequences is still an open problem — one of the few genuinely unsolved questions in elementary algorithms.',
    },
  },
  {
    id: 'merge',
    family: 'sort',
    name: 'Merge sort',
    blurb: 'Sort each half, then walk the two sorted halves together.',
    python: `def sort(a):
    merge_sort(a, 0, len(a) - 1)
    return a

def merge_sort(a, lo, hi):
    if lo >= hi:
        return
    mid = (lo + hi) // 2
    merge_sort(a, lo, mid)
    merge_sort(a, mid + 1, hi)
    merge(a, lo, mid, hi)

def merge(a, lo, mid, hi):
    left = a[lo:mid + 1]
    right = a[mid + 1:hi + 1]
    i = 0
    j = 0
    k = lo
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            a[k] = left[i]
            i += 1
        else:
            a[k] = right[j]
            j += 1
        k += 1
    while i < len(left):
        a[k] = left[i]
        i += 1
        k += 1
    while j < len(right):
        a[k] = right[j]
        j += 1
        k += 1

sort(a)
`,
    complexity: {
      best: 'Θ(n log n)',
      average: 'Θ(n log n)',
      worst: 'Θ(n log n)',
      space: 'O(n)',
      stable: true,
      derivation: 'T(n) = 2T(n/2) + Θ(n), which the master theorem puts at Θ(n log n).',
      curve: (n) => n * lg(n),
      notes:
        'The only n log n sort here with no bad case at all — the split does not depend on the values, so nothing an adversary can do changes the recursion. The price is the O(n) scratch space, which is why quicksort is usually preferred in memory and merge sort on disk.',
    },
  },
  {
    id: 'quick',
    family: 'sort',
    name: 'Quicksort',
    blurb: 'Partition around a pivot so everything smaller is left of it, then sort each side.',
    python: `def sort(a):
    quicksort(a, 0, len(a) - 1)
    return a

def quicksort(a, lo, hi):
    if lo >= hi:
        return
    p = partition(a, lo, hi)
    quicksort(a, lo, p - 1)
    quicksort(a, p + 1, hi)

def partition(a, lo, hi):
    pivot = a[hi]
    i = lo
    for j in range(lo, hi):
        if a[j] <= pivot:
            a[i], a[j] = a[j], a[i]
            i += 1
    a[i], a[hi] = a[hi], a[i]
    return i

sort(a)
`,
    complexity: {
      best: 'Θ(n log n)',
      average: 'Θ(n log n)',
      worst: 'Θ(n²)',
      space: 'O(log n) average',
      stable: false,
      derivation: 'An even split gives T(n) = 2T(n/2) + Θ(n); the worst split gives T(n) = T(n−1) + Θ(n) = Θ(n²).',
      curve: (n) => 2 * n * lg(n),
      notes:
        'Fastest in practice, and the reason is the constant rather than the exponent: partitioning is one sequential pass with no scratch array. This version takes the last element as its pivot, so an already-sorted input is its worst case — run it on "Already sorted" and watch the fit change. Real implementations pick a random or median-of-three pivot precisely to make that input unlikely rather than certain.',
    },
  },
  {
    id: 'heap',
    family: 'sort',
    name: 'Heapsort',
    blurb: 'Build a max-heap in the array, then repeatedly move the root to the end.',
    python: `def sort(a):
    n = len(a)
    for i in range(n // 2 - 1, -1, -1):
        sift(a, i, n)
    for end in range(n - 1, 0, -1):
        a[0], a[end] = a[end], a[0]
        sift(a, 0, end)
    return a

def sift(a, root, size):
    while True:
        largest = root
        left = 2 * root + 1
        right = 2 * root + 2
        if left < size and a[left] > a[largest]:
            largest = left
        if right < size and a[right] > a[largest]:
            largest = right
        if largest == root:
            return
        a[root], a[largest] = a[largest], a[root]
        root = largest

sort(a)
`,
    complexity: {
      best: 'Θ(n log n)',
      average: 'Θ(n log n)',
      worst: 'Θ(n log n)',
      space: 'O(1)',
      stable: false,
      derivation: 'Building the heap is Θ(n); each of the n extractions sifts down Θ(log n).',
      curve: (n) => 2 * n * lg(n),
      notes:
        'Guaranteed n log n *and* constant space — the only algorithm here with both. It loses to quicksort in practice anyway, because sifting jumps between a[i], a[2i+1] and a[2i+2], which is exactly the access pattern a cache cannot predict.',
    },
  },
  {
    id: 'counting',
    family: 'sort',
    name: 'Counting sort',
    blurb: 'Count how many of each value there are, then write them back out in order.',
    python: `def sort(a):
    n = len(a)
    if n == 0:
        return a
    top = max(a)
    count = [0] * (top + 1)
    for v in a:
        count[v] += 1
    k = 0
    for v in range(top + 1):
        while count[v] > 0:
            a[k] = v
            count[v] -= 1
            k += 1
    return a

sort(a)
`,
    complexity: {
      best: 'Θ(n + k)',
      average: 'Θ(n + k)',
      worst: 'Θ(n + k)',
      space: 'O(k)',
      stable: true,
      derivation: 'One pass to count, one pass over the k buckets to write back.',
      curve: (n) => n,
      notes:
        'It never compares one element against another, which is how it gets under the Ω(n log n) bound that binds every algorithm above — that bound is about comparison sorts, and this is not one. The catch is k, the range of values: here k is fixed at 99, so the measured curve is linear. Sorting arbitrary 32-bit integers this way would need a four-billion-entry counter.',
    },
  },
  {
    id: 'radix',
    family: 'sort',
    name: 'Radix sort',
    blurb: 'Counting-sort by the last digit, then the next, until the digits run out.',
    python: `def sort(a):
    place = 1
    top = max(a)
    while top // place > 0:
        counting_pass(a, place)
        place = place * 10
    return a

def counting_pass(a, place):
    n = len(a)
    out = [0] * n
    count = [0] * 10
    for i in range(n):
        digit = (a[i] // place) % 10
        count[digit] += 1
    for d in range(1, 10):
        count[d] += count[d - 1]
    for i in range(n - 1, -1, -1):
        digit = (a[i] // place) % 10
        count[digit] -= 1
        out[count[digit]] = a[i]
    for i in range(n):
        a[i] = out[i]

sort(a)
`,
    complexity: {
      best: 'Θ(d(n + b))',
      average: 'Θ(d(n + b))',
      worst: 'Θ(d(n + b))',
      space: 'O(n + b)',
      stable: true,
      derivation: 'd passes of a counting sort over b = 10 buckets, each Θ(n + b).',
      curve: (n) => 2 * n,
      notes:
        'Each pass must be stable or the work of the previous pass is destroyed — that is the whole trick, and it is why the last loop walks backwards. With values under 100 there are two passes, so the cost is about twice a counting sort and still linear in n.',
    },
  },
];

// ---------------------------------------------------------------- searching

const SEARCHES: Algorithm[] = [
  {
    id: 'linear',
    family: 'search',
    name: 'Linear search',
    blurb: 'Look at every element until the value turns up.',
    python: `found = -1
i = 0
while i < len(a):
    if a[i] == target:
        found = i
        break
    i += 1
`,
    complexity: {
      best: 'Θ(1)',
      average: 'Θ(n)',
      worst: 'Θ(n)',
      space: 'O(1)',
      derivation: 'A value equally likely to be anywhere is found after n/2 probes on average.',
      curve: (n) => n / 2,
      notes:
        'The only method here that does not need the array sorted — and the only one worth using on a handful of elements, where the branch predictor makes a sequential scan faster than any amount of cleverness.',
    },
  },
  {
    id: 'binary',
    family: 'search',
    name: 'Binary search',
    blurb: 'Halve the window each time by comparing against its middle.',
    python: `lo = 0
hi = len(a) - 1
found = -1
while lo <= hi:
    mid = (lo + hi) // 2
    if a[mid] == target:
        found = mid
        break
    elif a[mid] < target:
        lo = mid + 1
    else:
        hi = mid - 1
`,
    complexity: {
      best: 'Θ(1)',
      average: 'Θ(log n)',
      worst: 'Θ(log n)',
      space: 'O(1)',
      derivation: 'The window halves each iteration, so it takes ⌊log₂ n⌋ + 1 probes to reach one element.',
      curve: (n) => lg(n),
      notes:
        'Information-theoretically optimal for comparisons: each one answers a yes/no question, n outcomes need log₂ n answers, and this achieves it. Note `(lo + hi) // 2` — in a language with fixed-width integers that expression overflows for large arrays, a bug that sat in the JDK for nine years.',
    },
  },
  {
    id: 'jump',
    family: 'search',
    name: 'Jump search',
    blurb: 'Stride forward in fixed jumps until you overshoot, then walk back linearly.',
    python: `n = len(a)
step = int(n ** 0.5)
if step < 1:
    step = 1
lo = 0
found = -1
while lo < n and a[min(lo + step, n - 1)] < target:
    lo = lo + step
hi = min(lo + step, n - 1)
i = lo
while i <= hi:
    if a[i] == target:
        found = i
        break
    i += 1
`,
    complexity: {
      best: 'Θ(1)',
      average: 'Θ(√n)',
      worst: 'Θ(√n)',
      space: 'O(1)',
      derivation: 'n/s jumps then s steps; minimising n/s + s over s gives s = √n and cost 2√n.',
      curve: (n) => 2 * Math.sqrt(n),
      notes:
        'Worse than binary search on any array in memory. It earns its place where jumping backwards is expensive or impossible — a tape, a singly-linked structure, a paged index — because it only ever moves forwards.',
    },
  },
  {
    id: 'interpolation',
    family: 'search',
    name: 'Interpolation search',
    blurb: 'Guess where the value should be from how far along the range it sits.',
    python: `lo = 0
hi = len(a) - 1
found = -1
while lo <= hi and a[lo] <= target and target <= a[hi]:
    if a[hi] == a[lo]:
        mid = lo
    else:
        mid = lo + ((target - a[lo]) * (hi - lo)) // (a[hi] - a[lo])
    if a[mid] == target:
        found = mid
        break
    elif a[mid] < target:
        lo = mid + 1
    else:
        hi = mid - 1
`,
    complexity: {
      best: 'Θ(1)',
      average: 'Θ(log log n)',
      worst: 'Θ(n)',
      space: 'O(1)',
      derivation: 'On uniform data each probe cuts the window to about its square root, giving log log n.',
      curve: (n) => Math.max(1, Math.log2(lg(n))),
      notes:
        'How a person looks up "Watson" in a phone book — near the back, not in the middle. Genuinely faster than binary search on evenly-spread data, and degrades to a linear scan on clustered data, which is why nothing uses it by default. Try it on "Few distinct values".',
    },
  },
];

// -------------------------------------------------------------- pathfinding

const PATHS: Algorithm[] = [
  {
    id: 'bfs',
    family: 'path',
    name: 'Breadth-first search',
    blurb: 'Spread outwards a street at a time, ignoring how long each street is.',
    python: `dist = [INF] * n
parent = [-1] * n
visited = [0] * n
queue = [start]
dist[start] = 0
visited[start] = 1
while len(queue) > 0:
    u = queue.pop(0)
    if u == goal:
        break
    for v in adj[u]:
        if visited[v] == 0:
            visited[v] = 1
            dist[v] = dist[u] + 1
            parent[v] = u
            queue.append(v)
`,
    complexity: {
      best: 'Θ(V + E)',
      average: 'Θ(V + E)',
      worst: 'Θ(V + E)',
      space: 'O(V)',
      derivation: 'Each node is dequeued once and each edge examined once from each end.',
      curve: (n) => 4 * n,
      notes:
        'Finds the route with the fewest streets, which is only the cheapest route if every street is the same length. Look at the cost of the route it returns against Dijkstra’s: on a map with distances they are usually different, and that difference is the whole reason weighted algorithms exist.',
    },
  },
  {
    id: 'dfs',
    family: 'path',
    name: 'Depth-first search',
    blurb: 'Follow one road as far as it goes, then back up and try the next.',
    python: `dist = [INF] * n
parent = [-1] * n
visited = [0] * n
stack = [start]
dist[start] = 0
while len(stack) > 0:
    u = stack.pop()
    if visited[u] == 1:
        continue
    visited[u] = 1
    if u == goal:
        break
    for v in adj[u]:
        if visited[v] == 0:
            parent[v] = u
            dist[v] = dist[u] + 1
            stack.append(v)
`,
    complexity: {
      best: 'Θ(V + E)',
      average: 'Θ(V + E)',
      worst: 'Θ(V + E)',
      space: 'O(V)',
      derivation: 'Same accounting as breadth-first: every node once, every edge once from each end.',
      curve: (n) => 4 * n,
      notes:
        'The same cost as breadth-first and a far worse route: it commits to the first road out of every junction and only reconsiders when that road dead-ends. It is the right tool for "is there a route at all", for cycle detection and for topological order — not for "which route".',
    },
  },
  {
    id: 'dijkstra',
    family: 'path',
    name: 'Dijkstra',
    blurb: 'Always settle the unvisited node that is cheapest to reach so far.',
    python: `dist = [INF] * n
parent = [-1] * n
visited = [0] * n
dist[start] = 0
for _ in range(n):
    u = -1
    best = INF
    for i in range(n):
        if visited[i] == 0 and dist[i] < best:
            best = dist[i]
            u = i
    if u == -1:
        break
    visited[u] = 1
    if u == goal:
        break
    for v in adj[u]:
        if dist[u] + W[u][v] < dist[v]:
            dist[v] = dist[u] + W[u][v]
            parent[v] = u
`,
    complexity: {
      best: 'Θ(V²)',
      average: 'Θ(V²)',
      worst: 'Θ(V²)',
      space: 'O(V)',
      derivation: 'V rounds, each scanning V nodes for the cheapest; the relaxations add Θ(E) in total.',
      curve: (n) => n * n,
      notes:
        'The scan for the cheapest node is what makes this Θ(V²). Replacing it with a binary heap gives O((V + E) log V), which is better on a sparse map like this one and worse on a dense one. The scan is written out here because it is the part worth seeing: the invariant is that a settled node’s distance is final, and that holds only because no edge is negative.',
    },
  },
  {
    id: 'astar',
    family: 'path',
    name: 'A*',
    blurb: 'Dijkstra, but prefer nodes that are also closer to the goal as the crow flies.',
    python: `dist = [INF] * n
parent = [-1] * n
visited = [0] * n
dist[start] = 0
for _ in range(n):
    u = -1
    best = INF
    for i in range(n):
        if visited[i] == 0 and dist[i] + h(i) < best:
            best = dist[i] + h(i)
            u = i
    if u == -1:
        break
    visited[u] = 1
    if u == goal:
        break
    for v in adj[u]:
        if dist[u] + W[u][v] < dist[v]:
            dist[v] = dist[u] + W[u][v]
            parent[v] = u

def h(i):
    dx = px[i] - px[goal]
    dy = py[i] - py[goal]
    return ((dx * dx + dy * dy) ** 0.5) * 100
`,
    complexity: {
      best: 'Θ(V)',
      average: 'Θ(V²) worst, far less in practice',
      worst: 'Θ(V²)',
      space: 'O(V)',
      derivation: 'Same bound as Dijkstra; the heuristic changes the constant, not the exponent.',
      curve: (n) => n * n,
      notes:
        'The heuristic never overestimates — straight-line distance cannot exceed distance along roads — and that is exactly the condition under which A* returns the same route as Dijkstra. Compare the count of settled nodes between the two: the route is identical and the work is not. Make h return 0 and you have Dijkstra back.',
    },
  },
  {
    id: 'greedy',
    family: 'path',
    name: 'Greedy best-first',
    blurb: 'Always go to whichever junction is nearest the goal in a straight line.',
    python: `dist = [INF] * n
parent = [-1] * n
visited = [0] * n
dist[start] = 0
for _ in range(n):
    u = -1
    best = INF
    for i in range(n):
        if visited[i] == 0 and dist[i] < INF and h(i) < best:
            best = h(i)
            u = i
    if u == -1:
        break
    visited[u] = 1
    if u == goal:
        break
    for v in adj[u]:
        if dist[v] == INF:
            dist[v] = dist[u] + W[u][v]
            parent[v] = u

def h(i):
    dx = px[i] - px[goal]
    dy = py[i] - py[goal]
    return ((dx * dx + dy * dy) ** 0.5) * 100
`,
    complexity: {
      best: 'Θ(V)',
      average: 'Θ(V²)',
      worst: 'Θ(V²)',
      space: 'O(V)',
      derivation: 'The same scan as Dijkstra, ordered by the heuristic alone.',
      curve: (n) => n * n,
      notes:
        'A* with the cost-so-far dropped, and it shows: it usually settles the fewest nodes of anything here and it routinely returns a route that is not the cheapest, because a junction pointing at the goal may be at the end of a long detour. This is the algorithm to run beside A* to see what the g term is actually for.',
    },
  },
  {
    id: 'bellman-ford',
    family: 'path',
    name: 'Bellman–Ford',
    blurb: 'Relax every street, over and over, until nothing improves.',
    python: `dist = [INF] * n
parent = [-1] * n
visited = [0] * n
dist[start] = 0
for round in range(n - 1):
    changed = 0
    for u in range(n):
        if dist[u] == INF:
            continue
        visited[u] = 1
        for v in adj[u]:
            if dist[u] + W[u][v] < dist[v]:
                dist[v] = dist[u] + W[u][v]
                parent[v] = u
                changed = 1
    if changed == 0:
        break
`,
    complexity: {
      best: 'Θ(E)',
      average: 'Θ(V·E)',
      worst: 'Θ(V·E)',
      space: 'O(V)',
      derivation: 'A shortest path has at most V−1 edges, so V−1 rounds over all E edges suffice.',
      curve: (n) => 6 * n * n,
      notes:
        'Slower than Dijkstra and it buys something real: it works with negative edge weights, which break Dijkstra’s invariant outright, and a V-th round that still improves something proves a negative cycle exists. The early exit means it usually stops long before V−1 rounds.',
    },
  },
];

export const ALGORITHMS: Algorithm[] = [...SORTS, ...SEARCHES, ...PATHS];
export const ALGORITHM_BY_ID = new Map(ALGORITHMS.map((a) => [a.id, a]));

export const algorithmsIn = (family: Family): Algorithm[] => ALGORITHMS.filter((a) => a.family === family);

/**
 * The source in one language, and where each of its lines came from.
 *
 * Translations carry a `//@k` marker on the lines that correspond to Python
 * line k, colocated with the code rather than kept in a separate table, which
 * is the only way a hand-maintained alignment stays correct. The marker is
 * stripped here, so nothing downstream has to know about it.
 */
export interface Listing {
  code: string;
  /** Python line (1-based) each line of this listing corresponds to, or 0. */
  origin: number[];
}

const MARKER = /\s*\/\/@(\d+)\s*$/;

export function listing(algorithm: Algorithm, language: Language): Listing {
  if (language === 'python') {
    const lines = algorithm.python.replace(/\n$/, '').split('\n');
    return { code: lines.join('\n'), origin: lines.map((_, i) => i + 1) };
  }
  const raw = TRANSLATIONS[algorithm.id]?.[language];
  if (!raw) return { code: `// No ${language} translation for ${algorithm.id}.`, origin: [0] };
  const lines = raw.replace(/\n$/, '').split('\n');
  const origin: number[] = [];
  const code = lines.map((line) => {
    const m = MARKER.exec(line);
    origin.push(m ? Number(m[1]) : 0);
    return m ? line.slice(0, m.index) : line;
  });
  return { code: code.join('\n'), origin };
}

// --------------------------------------------------------------- the inputs

export interface Dataset {
  globals: Record<string, Value>;
  /** For the search family, the value being looked for. */
  target?: number;
}

/** What an algorithm in this family is handed, at this size. */
export function datasetFor(family: Family, n: number, shape: ArrayShape, seed: number): Dataset {
  if (family === 'path') {
    const graph = makeGraph(n, seed);
    return {
      globals: {
        n: graph.n,
        adj: graph.adj.map((row) => [...row]),
        W: graph.w.map((row) => [...row]),
        px: [...graph.px],
        py: [...graph.py],
        start: graph.start,
        goal: graph.goal,
        INF,
      },
    };
  }
  if (family === 'search') {
    // Searching only means anything on sorted data, whatever shape is chosen.
    const a = makeArray(n, shape === 'few' ? 'few' : 'random', seed).sort((x, y) => x - y);
    const target = searchTarget(a, seed + 1);
    return { globals: { a, target }, target };
  }
  return { globals: { a: makeArray(n, shape, seed) } };
}

/**
 * Scales a theoretical curve to the measurements it is drawn against.
 *
 * A quoted complexity is a shape, not a count — Θ(n log n) says nothing about
 * whether the constant is 1 or 20 — so plotting `n log n` raw against measured
 * operations would put the two lines in different parts of the chart and prove
 * nothing. The constant is fitted by least squares in log space, the same way
 * the empirical fit does it, and what the reader then compares is the shape.
 */
export function fitScale(curve: (n: number) => number, points: { n: number; cost: number }[]): number {
  const usable = points.filter((p) => p.cost > 0 && curve(p.n) > 0);
  if (!usable.length) return 1;
  const mean =
    usable.reduce((acc, p) => acc + Math.log(p.cost) - Math.log(curve(p.n)), 0) / usable.length;
  return Math.exp(mean);
}
