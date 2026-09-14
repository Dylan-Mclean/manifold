/* The pathfinding algorithms in the four languages that are never executed.
 *
 * Every function here is a line-by-line translation of the Python held in
 * `PATHS` in algorithms.ts — same algorithm, same order of operations, same
 * names — written so a reader can see what the idea looks like with explicit
 * types, manual memory and no slices. Nothing in this file runs: the renderer
 * has no `unsafe-eval` and would not execute a reader's C in a web page if it
 * did, so what matters is that each translation is faithful and that it lines
 * up. Lining up is the `//@k` marker at the end of a line, meaning "this line
 * is line k of that algorithm's Python"; `listing()` strips the markers before
 * display and uses them to keep the executing line highlighted when the reader
 * switches language. Lines with no Python counterpart — a closing brace, a
 * declaration, the plumbing that hands an array its length — carry no marker
 * and simply never highlight. These are excerpts, so no includes, no `main`,
 * no class wrapper; the graph arrives the way the Python receives it, as `n`,
 * `adj`, `W`, `px`/`py`, `start`, `goal` and `INF`, and each signature takes
 * only the pieces its algorithm actually touches.
 */

import type { TranslationSet } from './translations';

export const PATH_TRANSLATIONS: Record<string, TranslationSet> = {
  bfs: {
    javascript: `function bfs(n, adj, start, goal, INF) {
  const dist = new Array(n).fill(INF);                //@1
  const parent = new Array(n).fill(-1);               //@2
  const visited = new Array(n).fill(0);               //@3
  const queue = [start];                              //@4
  let head = 0; // a read index, not shift(): shift() is O(n) per call
  dist[start] = 0;                                    //@5
  visited[start] = 1;                                 //@6
  while (head < queue.length) {                       //@7
    const u = queue[head++];                          //@8
    if (u === goal) {                                 //@9
      break;                                          //@10
    }
    for (const v of adj[u]) {                         //@11
      if (visited[v] === 0) {                         //@12
        visited[v] = 1;                               //@13
        dist[v] = dist[u] + 1;                        //@14
        parent[v] = u;                                //@15
        queue.push(v);                                //@16
      }
    }
  }
}
`,
    c: `void bfs(int n, int **adj, int *degree, int start, int goal, int INF) {
    int dist[n];
    for (int i = 0; i < n; i++) dist[i] = INF;        //@1
    int parent[n];
    for (int i = 0; i < n; i++) parent[i] = -1;       //@2
    int visited[n];
    for (int i = 0; i < n; i++) visited[i] = 0;       //@3
    int queue[n], head = 0, tail = 0;  /* each node is enqueued at most once */
    queue[tail++] = start;                            //@4
    dist[start] = 0;                                  //@5
    visited[start] = 1;                               //@6
    while (head < tail) {                             //@7
        int u = queue[head++];                        //@8
        if (u == goal) {                              //@9
            break;                                    //@10
        }
        for (int k = 0; k < degree[u]; k++) {         //@11
            int v = adj[u][k];                        //@11
            if (visited[v] == 0) {                    //@12
                visited[v] = 1;                       //@13
                dist[v] = dist[u] + 1;                //@14
                parent[v] = u;                        //@15
                queue[tail++] = v;                    //@16
            }
        }
    }
}
`,
    cpp: `void bfs(int n, const std::vector<std::vector<int>>& adj, int start, int goal, int INF) {
    std::vector<int> dist(n, INF);                    //@1
    std::vector<int> parent(n, -1);                   //@2
    std::vector<int> visited(n, 0);                   //@3
    std::queue<int> queue;
    queue.push(start);                                //@4
    dist[start] = 0;                                  //@5
    visited[start] = 1;                               //@6
    while (!queue.empty()) {                          //@7
        int u = queue.front();                        //@8
        queue.pop();                                  //@8
        if (u == goal) {                              //@9
            break;                                    //@10
        }
        for (int v : adj[u]) {                        //@11
            if (visited[v] == 0) {                    //@12
                visited[v] = 1;                       //@13
                dist[v] = dist[u] + 1;                //@14
                parent[v] = u;                        //@15
                queue.push(v);                        //@16
            }
        }
    }
}
`,
    java: `static void bfs(int n, int[][] adj, int start, int goal, int INF) {
    int[] dist = new int[n];
    Arrays.fill(dist, INF);                           //@1
    int[] parent = new int[n];
    Arrays.fill(parent, -1);                          //@2
    int[] visited = new int[n];                       //@3
    ArrayDeque<Integer> queue = new ArrayDeque<>();
    queue.add(start);                                 //@4
    dist[start] = 0;                                  //@5
    visited[start] = 1;                               //@6
    while (!queue.isEmpty()) {                        //@7
        int u = queue.poll();                         //@8
        if (u == goal) {                              //@9
            break;                                    //@10
        }
        for (int v : adj[u]) {                        //@11
            if (visited[v] == 0) {                    //@12
                visited[v] = 1;                       //@13
                dist[v] = dist[u] + 1;                //@14
                parent[v] = u;                        //@15
                queue.add(v);                         //@16
            }
        }
    }
}
`,
  },

  dfs: {
    javascript: `function dfs(n, adj, start, goal, INF) {
  const dist = new Array(n).fill(INF);                //@1
  const parent = new Array(n).fill(-1);               //@2
  const visited = new Array(n).fill(0);               //@3
  const stack = [start];                              //@4
  dist[start] = 0;                                    //@5
  while (stack.length > 0) {                          //@6
    const u = stack.pop();                            //@7
    if (visited[u] === 1) {                           //@8
      continue;                                       //@9
    }
    visited[u] = 1;                                   //@10
    if (u === goal) {                                 //@11
      break;                                          //@12
    }
    for (const v of adj[u]) {                         //@13
      if (visited[v] === 0) {                         //@14
        parent[v] = u;                                //@15
        dist[v] = dist[u] + 1;                        //@16
        stack.push(v);                                //@17
      }
    }
  }
}
`,
    c: `void dfs(int n, int **adj, int *degree, int start, int goal, int INF) {
    int dist[n];
    for (int i = 0; i < n; i++) dist[i] = INF;        //@1
    int parent[n];
    for (int i = 0; i < n; i++) parent[i] = -1;       //@2
    int visited[n];
    for (int i = 0; i < n; i++) visited[i] = 0;       //@3
    int cap = 1;  /* a node is pushed once per edge into it, so sum the degrees */
    for (int i = 0; i < n; i++) cap += degree[i];
    int stack[cap], top = 0;
    stack[top++] = start;                             //@4
    dist[start] = 0;                                  //@5
    while (top > 0) {                                 //@6
        int u = stack[--top];                         //@7
        if (visited[u] == 1) {                        //@8
            continue;                                 //@9
        }
        visited[u] = 1;                               //@10
        if (u == goal) {                              //@11
            break;                                    //@12
        }
        for (int k = 0; k < degree[u]; k++) {         //@13
            int v = adj[u][k];                        //@13
            if (visited[v] == 0) {                    //@14
                parent[v] = u;                        //@15
                dist[v] = dist[u] + 1;                //@16
                stack[top++] = v;                     //@17
            }
        }
    }
}
`,
    cpp: `void dfs(int n, const std::vector<std::vector<int>>& adj, int start, int goal, int INF) {
    std::vector<int> dist(n, INF);                    //@1
    std::vector<int> parent(n, -1);                   //@2
    std::vector<int> visited(n, 0);                   //@3
    std::vector<int> stack = {start};                 //@4
    dist[start] = 0;                                  //@5
    while (!stack.empty()) {                          //@6
        int u = stack.back();                         //@7
        stack.pop_back();                             //@7
        if (visited[u] == 1) {                        //@8
            continue;                                 //@9
        }
        visited[u] = 1;                               //@10
        if (u == goal) {                              //@11
            break;                                    //@12
        }
        for (int v : adj[u]) {                        //@13
            if (visited[v] == 0) {                    //@14
                parent[v] = u;                        //@15
                dist[v] = dist[u] + 1;                //@16
                stack.push_back(v);                   //@17
            }
        }
    }
}
`,
    java: `static void dfs(int n, int[][] adj, int start, int goal, int INF) {
    int[] dist = new int[n];
    Arrays.fill(dist, INF);                           //@1
    int[] parent = new int[n];
    Arrays.fill(parent, -1);                          //@2
    int[] visited = new int[n];                       //@3
    ArrayDeque<Integer> stack = new ArrayDeque<>();
    stack.push(start);                                //@4
    dist[start] = 0;                                  //@5
    while (!stack.isEmpty()) {                        //@6
        int u = stack.pop();                          //@7
        if (visited[u] == 1) {                        //@8
            continue;                                 //@9
        }
        visited[u] = 1;                               //@10
        if (u == goal) {                              //@11
            break;                                    //@12
        }
        for (int v : adj[u]) {                        //@13
            if (visited[v] == 0) {                    //@14
                parent[v] = u;                        //@15
                dist[v] = dist[u] + 1;                //@16
                stack.push(v);                        //@17
            }
        }
    }
}
`,
  },

  dijkstra: {
    javascript: `function dijkstra(n, adj, W, start, goal, INF) {
  const dist = new Array(n).fill(INF);                //@1
  const parent = new Array(n).fill(-1);               //@2
  const visited = new Array(n).fill(0);               //@3
  dist[start] = 0;                                    //@4
  for (let step = 0; step < n; step++) {              //@5
    let u = -1;                                       //@6
    let best = INF;                                   //@7
    for (let i = 0; i < n; i++) {                     //@8
      if (visited[i] === 0 && dist[i] < best) {       //@9
        best = dist[i];                               //@10
        u = i;                                        //@11
      }
    }
    if (u === -1) {                                   //@12
      break;                                          //@13
    }
    visited[u] = 1;                                   //@14
    if (u === goal) {                                 //@15
      break;                                          //@16
    }
    for (const v of adj[u]) {                         //@17
      if (dist[u] + W[u][v] < dist[v]) {              //@18
        dist[v] = dist[u] + W[u][v];                  //@19
        parent[v] = u;                                //@20
      }
    }
  }
}
`,
    c: `void dijkstra(int n, int **adj, int *degree, int **W, int start, int goal, int INF) {
    int dist[n];
    for (int i = 0; i < n; i++) dist[i] = INF;        //@1
    int parent[n];
    for (int i = 0; i < n; i++) parent[i] = -1;       //@2
    int visited[n];
    for (int i = 0; i < n; i++) visited[i] = 0;       //@3
    dist[start] = 0;                                  //@4
    for (int step = 0; step < n; step++) {            //@5
        int u = -1;                                   //@6
        int best = INF;                               //@7
        for (int i = 0; i < n; i++) {                 //@8
            if (visited[i] == 0 && dist[i] < best) {  //@9
                best = dist[i];                       //@10
                u = i;                                //@11
            }
        }
        if (u == -1) {                                //@12
            break;                                    //@13
        }
        visited[u] = 1;                               //@14
        if (u == goal) {                              //@15
            break;                                    //@16
        }
        for (int k = 0; k < degree[u]; k++) {         //@17
            int v = adj[u][k];                        //@17
            if (dist[u] + W[u][v] < dist[v]) {        //@18
                dist[v] = dist[u] + W[u][v];          //@19
                parent[v] = u;                        //@20
            }
        }
    }
}
`,
    cpp: `void dijkstra(int n, const std::vector<std::vector<int>>& adj,
              const std::vector<std::vector<int>>& W, int start, int goal, int INF) {
    std::vector<int> dist(n, INF);                    //@1
    std::vector<int> parent(n, -1);                   //@2
    std::vector<int> visited(n, 0);                   //@3
    dist[start] = 0;                                  //@4
    for (int step = 0; step < n; step++) {            //@5
        int u = -1;                                   //@6
        int best = INF;                               //@7
        for (int i = 0; i < n; i++) {                 //@8
            if (visited[i] == 0 && dist[i] < best) {  //@9
                best = dist[i];                       //@10
                u = i;                                //@11
            }
        }
        if (u == -1) {                                //@12
            break;                                    //@13
        }
        visited[u] = 1;                               //@14
        if (u == goal) {                              //@15
            break;                                    //@16
        }
        for (int v : adj[u]) {                        //@17
            if (dist[u] + W[u][v] < dist[v]) {        //@18
                dist[v] = dist[u] + W[u][v];          //@19
                parent[v] = u;                        //@20
            }
        }
    }
}
`,
    java: `static void dijkstra(int n, int[][] adj, int[][] W, int start, int goal, int INF) {
    int[] dist = new int[n];
    Arrays.fill(dist, INF);                           //@1
    int[] parent = new int[n];
    Arrays.fill(parent, -1);                          //@2
    int[] visited = new int[n];                       //@3
    dist[start] = 0;                                  //@4
    for (int step = 0; step < n; step++) {            //@5
        int u = -1;                                   //@6
        int best = INF;                               //@7
        for (int i = 0; i < n; i++) {                 //@8
            if (visited[i] == 0 && dist[i] < best) {  //@9
                best = dist[i];                       //@10
                u = i;                                //@11
            }
        }
        if (u == -1) {                                //@12
            break;                                    //@13
        }
        visited[u] = 1;                               //@14
        if (u == goal) {                              //@15
            break;                                    //@16
        }
        for (int v : adj[u]) {                        //@17
            if (dist[u] + W[u][v] < dist[v]) {        //@18
                dist[v] = dist[u] + W[u][v];          //@19
                parent[v] = u;                        //@20
            }
        }
    }
}
`,
  },

  astar: {
    javascript: `function astar(n, adj, W, px, py, start, goal, INF) {
  const dist = new Array(n).fill(INF);                     //@1
  const parent = new Array(n).fill(-1);                    //@2
  const visited = new Array(n).fill(0);                    //@3
  dist[start] = 0;                                         //@4
  for (let step = 0; step < n; step++) {                   //@5
    let u = -1;                                            //@6
    let best = INF;                                        //@7
    for (let i = 0; i < n; i++) {                          //@8
      if (visited[i] === 0 && dist[i] + h(i) < best) {     //@9
        best = dist[i] + h(i);                             //@10
        u = i;                                             //@11
      }
    }
    if (u === -1) {                                        //@12
      break;                                               //@13
    }
    visited[u] = 1;                                        //@14
    if (u === goal) {                                      //@15
      break;                                               //@16
    }
    for (const v of adj[u]) {                              //@17
      if (dist[u] + W[u][v] < dist[v]) {                   //@18
        dist[v] = dist[u] + W[u][v];                       //@19
        parent[v] = u;                                     //@20
      }
    }
  }

  function h(i) {                                          //@22
    const dx = px[i] - px[goal];                           //@23
    const dy = py[i] - py[goal];                           //@24
    return Math.sqrt(dx * dx + dy * dy) * 100;             //@25
  }
}
`,
    c: `static double h(int i, double *px, double *py, int goal);

void astar(int n, int **adj, int *degree, int **W, double *px, double *py,
           int start, int goal, int INF) {
    int dist[n];
    for (int i = 0; i < n; i++) dist[i] = INF;                       //@1
    int parent[n];
    for (int i = 0; i < n; i++) parent[i] = -1;                      //@2
    int visited[n];
    for (int i = 0; i < n; i++) visited[i] = 0;                      //@3
    dist[start] = 0;                                                 //@4
    for (int step = 0; step < n; step++) {                           //@5
        int u = -1;                                                  //@6
        double best = INF;                                           //@7
        for (int i = 0; i < n; i++) {                                //@8
            if (visited[i] == 0 && dist[i] + h(i, px, py, goal) < best) {   //@9
                best = dist[i] + h(i, px, py, goal);                 //@10
                u = i;                                               //@11
            }
        }
        if (u == -1) {                                               //@12
            break;                                                   //@13
        }
        visited[u] = 1;                                              //@14
        if (u == goal) {                                             //@15
            break;                                                   //@16
        }
        for (int k = 0; k < degree[u]; k++) {                        //@17
            int v = adj[u][k];                                       //@17
            if (dist[u] + W[u][v] < dist[v]) {                       //@18
                dist[v] = dist[u] + W[u][v];                         //@19
                parent[v] = u;                                       //@20
            }
        }
    }
}

static double h(int i, double *px, double *py, int goal) {           //@22
    double dx = px[i] - px[goal];                                    //@23
    double dy = py[i] - py[goal];                                    //@24
    return sqrt(dx * dx + dy * dy) * 100.0;                          //@25
}
`,
    cpp: `static double h(int i, const std::vector<double>& px, const std::vector<double>& py, int goal);

void astar(int n, const std::vector<std::vector<int>>& adj,
           const std::vector<std::vector<int>>& W,
           const std::vector<double>& px, const std::vector<double>& py,
           int start, int goal, int INF) {
    std::vector<int> dist(n, INF);                                   //@1
    std::vector<int> parent(n, -1);                                  //@2
    std::vector<int> visited(n, 0);                                  //@3
    dist[start] = 0;                                                 //@4
    for (int step = 0; step < n; step++) {                           //@5
        int u = -1;                                                  //@6
        double best = INF;                                           //@7
        for (int i = 0; i < n; i++) {                                //@8
            if (visited[i] == 0 && dist[i] + h(i, px, py, goal) < best) {   //@9
                best = dist[i] + h(i, px, py, goal);                 //@10
                u = i;                                               //@11
            }
        }
        if (u == -1) {                                               //@12
            break;                                                   //@13
        }
        visited[u] = 1;                                              //@14
        if (u == goal) {                                             //@15
            break;                                                   //@16
        }
        for (int v : adj[u]) {                                       //@17
            if (dist[u] + W[u][v] < dist[v]) {                       //@18
                dist[v] = dist[u] + W[u][v];                         //@19
                parent[v] = u;                                       //@20
            }
        }
    }
}

static double h(int i, const std::vector<double>& px, const std::vector<double>& py, int goal) {   //@22
    double dx = px[i] - px[goal];                                    //@23
    double dy = py[i] - py[goal];                                    //@24
    return std::sqrt(dx * dx + dy * dy) * 100.0;                     //@25
}
`,
    java: `static void astar(int n, int[][] adj, int[][] W, double[] px, double[] py,
                  int start, int goal, int INF) {
    int[] dist = new int[n];
    Arrays.fill(dist, INF);                                          //@1
    int[] parent = new int[n];
    Arrays.fill(parent, -1);                                         //@2
    int[] visited = new int[n];                                      //@3
    dist[start] = 0;                                                 //@4
    for (int step = 0; step < n; step++) {                           //@5
        int u = -1;                                                  //@6
        double best = INF;                                           //@7
        for (int i = 0; i < n; i++) {                                //@8
            if (visited[i] == 0 && dist[i] + h(i, px, py, goal) < best) {   //@9
                best = dist[i] + h(i, px, py, goal);                 //@10
                u = i;                                               //@11
            }
        }
        if (u == -1) {                                               //@12
            break;                                                   //@13
        }
        visited[u] = 1;                                              //@14
        if (u == goal) {                                             //@15
            break;                                                   //@16
        }
        for (int v : adj[u]) {                                       //@17
            if (dist[u] + W[u][v] < dist[v]) {                       //@18
                dist[v] = dist[u] + W[u][v];                         //@19
                parent[v] = u;                                       //@20
            }
        }
    }
}

static double h(int i, double[] px, double[] py, int goal) {         //@22
    double dx = px[i] - px[goal];                                    //@23
    double dy = py[i] - py[goal];                                    //@24
    return Math.sqrt(dx * dx + dy * dy) * 100;                       //@25
}
`,
  },

  greedy: {
    javascript: `function greedy(n, adj, W, px, py, start, goal, INF) {
  const dist = new Array(n).fill(INF);                                //@1
  const parent = new Array(n).fill(-1);                               //@2
  const visited = new Array(n).fill(0);                               //@3
  dist[start] = 0;                                                    //@4
  for (let step = 0; step < n; step++) {                              //@5
    let u = -1;                                                       //@6
    let best = INF;                                                   //@7
    for (let i = 0; i < n; i++) {                                     //@8
      if (visited[i] === 0 && dist[i] < INF && h(i) < best) {         //@9
        best = h(i);                                                  //@10
        u = i;                                                        //@11
      }
    }
    if (u === -1) {                                                   //@12
      break;                                                          //@13
    }
    visited[u] = 1;                                                   //@14
    if (u === goal) {                                                 //@15
      break;                                                          //@16
    }
    for (const v of adj[u]) {                                         //@17
      if (dist[v] === INF) {                                          //@18
        dist[v] = dist[u] + W[u][v];                                  //@19
        parent[v] = u;                                                //@20
      }
    }
  }

  function h(i) {                                                     //@22
    const dx = px[i] - px[goal];                                      //@23
    const dy = py[i] - py[goal];                                      //@24
    return Math.sqrt(dx * dx + dy * dy) * 100;                        //@25
  }
}
`,
    c: `static double h(int i, double *px, double *py, int goal);

void greedy(int n, int **adj, int *degree, int **W, double *px, double *py,
            int start, int goal, int INF) {
    int dist[n];
    for (int i = 0; i < n; i++) dist[i] = INF;                        //@1
    int parent[n];
    for (int i = 0; i < n; i++) parent[i] = -1;                       //@2
    int visited[n];
    for (int i = 0; i < n; i++) visited[i] = 0;                       //@3
    dist[start] = 0;                                                  //@4
    for (int step = 0; step < n; step++) {                            //@5
        int u = -1;                                                   //@6
        double best = INF;                                            //@7
        for (int i = 0; i < n; i++) {                                 //@8
            if (visited[i] == 0 && dist[i] < INF && h(i, px, py, goal) < best) {   //@9
                best = h(i, px, py, goal);                            //@10
                u = i;                                                //@11
            }
        }
        if (u == -1) {                                                //@12
            break;                                                    //@13
        }
        visited[u] = 1;                                               //@14
        if (u == goal) {                                              //@15
            break;                                                    //@16
        }
        for (int k = 0; k < degree[u]; k++) {                         //@17
            int v = adj[u][k];                                        //@17
            if (dist[v] == INF) {                                     //@18
                dist[v] = dist[u] + W[u][v];                          //@19
                parent[v] = u;                                        //@20
            }
        }
    }
}

static double h(int i, double *px, double *py, int goal) {            //@22
    double dx = px[i] - px[goal];                                     //@23
    double dy = py[i] - py[goal];                                     //@24
    return sqrt(dx * dx + dy * dy) * 100.0;                           //@25
}
`,
    cpp: `static double h(int i, const std::vector<double>& px, const std::vector<double>& py, int goal);

void greedy(int n, const std::vector<std::vector<int>>& adj,
            const std::vector<std::vector<int>>& W,
            const std::vector<double>& px, const std::vector<double>& py,
            int start, int goal, int INF) {
    std::vector<int> dist(n, INF);                                    //@1
    std::vector<int> parent(n, -1);                                   //@2
    std::vector<int> visited(n, 0);                                   //@3
    dist[start] = 0;                                                  //@4
    for (int step = 0; step < n; step++) {                            //@5
        int u = -1;                                                   //@6
        double best = INF;                                            //@7
        for (int i = 0; i < n; i++) {                                 //@8
            if (visited[i] == 0 && dist[i] < INF && h(i, px, py, goal) < best) {   //@9
                best = h(i, px, py, goal);                            //@10
                u = i;                                                //@11
            }
        }
        if (u == -1) {                                                //@12
            break;                                                    //@13
        }
        visited[u] = 1;                                               //@14
        if (u == goal) {                                              //@15
            break;                                                    //@16
        }
        for (int v : adj[u]) {                                        //@17
            if (dist[v] == INF) {                                     //@18
                dist[v] = dist[u] + W[u][v];                          //@19
                parent[v] = u;                                        //@20
            }
        }
    }
}

static double h(int i, const std::vector<double>& px, const std::vector<double>& py, int goal) {   //@22
    double dx = px[i] - px[goal];                                     //@23
    double dy = py[i] - py[goal];                                     //@24
    return std::sqrt(dx * dx + dy * dy) * 100.0;                      //@25
}
`,
    java: `static void greedy(int n, int[][] adj, int[][] W, double[] px, double[] py,
                   int start, int goal, int INF) {
    int[] dist = new int[n];
    Arrays.fill(dist, INF);                                           //@1
    int[] parent = new int[n];
    Arrays.fill(parent, -1);                                          //@2
    int[] visited = new int[n];                                       //@3
    dist[start] = 0;                                                  //@4
    for (int step = 0; step < n; step++) {                            //@5
        int u = -1;                                                   //@6
        double best = INF;                                            //@7
        for (int i = 0; i < n; i++) {                                 //@8
            if (visited[i] == 0 && dist[i] < INF && h(i, px, py, goal) < best) {   //@9
                best = h(i, px, py, goal);                            //@10
                u = i;                                                //@11
            }
        }
        if (u == -1) {                                                //@12
            break;                                                    //@13
        }
        visited[u] = 1;                                               //@14
        if (u == goal) {                                              //@15
            break;                                                    //@16
        }
        for (int v : adj[u]) {                                        //@17
            if (dist[v] == INF) {                                     //@18
                dist[v] = dist[u] + W[u][v];                          //@19
                parent[v] = u;                                        //@20
            }
        }
    }
}

static double h(int i, double[] px, double[] py, int goal) {          //@22
    double dx = px[i] - px[goal];                                     //@23
    double dy = py[i] - py[goal];                                     //@24
    return Math.sqrt(dx * dx + dy * dy) * 100;                        //@25
}
`,
  },

  'bellman-ford': {
    javascript: `function bellmanFord(n, adj, W, start, INF) {
  const dist = new Array(n).fill(INF);                //@1
  const parent = new Array(n).fill(-1);               //@2
  const visited = new Array(n).fill(0);               //@3
  dist[start] = 0;                                    //@4
  for (let round = 0; round < n - 1; round++) {       //@5
    let changed = 0;                                  //@6
    for (let u = 0; u < n; u++) {                     //@7
      if (dist[u] === INF) {                          //@8
        continue;                                     //@9
      }
      visited[u] = 1;                                 //@10
      for (const v of adj[u]) {                       //@11
        if (dist[u] + W[u][v] < dist[v]) {            //@12
          dist[v] = dist[u] + W[u][v];                //@13
          parent[v] = u;                              //@14
          changed = 1;                                //@15
        }
      }
    }
    if (changed === 0) {                              //@16
      break;                                          //@17
    }
  }
}
`,
    c: `void bellman_ford(int n, int **adj, int *degree, int **W, int start, int INF) {
    int dist[n];
    for (int i = 0; i < n; i++) dist[i] = INF;        //@1
    int parent[n];
    for (int i = 0; i < n; i++) parent[i] = -1;       //@2
    int visited[n];
    for (int i = 0; i < n; i++) visited[i] = 0;       //@3
    dist[start] = 0;                                  //@4
    for (int round = 0; round < n - 1; round++) {     //@5
        int changed = 0;                              //@6
        for (int u = 0; u < n; u++) {                 //@7
            if (dist[u] == INF) {                     //@8
                continue;                             //@9
            }
            visited[u] = 1;                           //@10
            for (int k = 0; k < degree[u]; k++) {     //@11
                int v = adj[u][k];                    //@11
                if (dist[u] + W[u][v] < dist[v]) {    //@12
                    dist[v] = dist[u] + W[u][v];      //@13
                    parent[v] = u;                    //@14
                    changed = 1;                      //@15
                }
            }
        }
        if (changed == 0) {                           //@16
            break;                                    //@17
        }
    }
}
`,
    cpp: `void bellmanFord(int n, const std::vector<std::vector<int>>& adj,
                 const std::vector<std::vector<int>>& W, int start, int INF) {
    std::vector<int> dist(n, INF);                    //@1
    std::vector<int> parent(n, -1);                   //@2
    std::vector<int> visited(n, 0);                   //@3
    dist[start] = 0;                                  //@4
    for (int round = 0; round < n - 1; round++) {     //@5
        int changed = 0;                              //@6
        for (int u = 0; u < n; u++) {                 //@7
            if (dist[u] == INF) {                     //@8
                continue;                             //@9
            }
            visited[u] = 1;                           //@10
            for (int v : adj[u]) {                    //@11
                if (dist[u] + W[u][v] < dist[v]) {    //@12
                    dist[v] = dist[u] + W[u][v];      //@13
                    parent[v] = u;                    //@14
                    changed = 1;                      //@15
                }
            }
        }
        if (changed == 0) {                           //@16
            break;                                    //@17
        }
    }
}
`,
    java: `static void bellmanFord(int n, int[][] adj, int[][] W, int start, int INF) {
    int[] dist = new int[n];
    Arrays.fill(dist, INF);                           //@1
    int[] parent = new int[n];
    Arrays.fill(parent, -1);                          //@2
    int[] visited = new int[n];                       //@3
    dist[start] = 0;                                  //@4
    for (int round = 0; round < n - 1; round++) {     //@5
        int changed = 0;                              //@6
        for (int u = 0; u < n; u++) {                 //@7
            if (dist[u] == INF) {                     //@8
                continue;                             //@9
            }
            visited[u] = 1;                           //@10
            for (int v : adj[u]) {                    //@11
                if (dist[u] + W[u][v] < dist[v]) {    //@12
                    dist[v] = dist[u] + W[u][v];      //@13
                    parent[v] = u;                    //@14
                    changed = 1;                      //@15
                }
            }
        }
        if (changed == 0) {                           //@16
            break;                                    //@17
        }
    }
}
`,
  },
};
