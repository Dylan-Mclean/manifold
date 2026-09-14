/* The nine sorts, in the four languages that are not executed.
 *
 * Every string below is a translation of the Python in `algorithms.ts` — the
 * same algorithm, the same order of operations, the same names wherever the
 * language permits them. None of it is ever run: the renderer has no
 * `unsafe-eval` and would not execute somebody's C in a web page if it did, so
 * what is asked of these is only that they be faithful and that they line up.
 * Lining up is the `//@k` marker at the end of a line, meaning "this line is
 * Python line k of that algorithm's source", counting from 1 at `def sort(a):`.
 * `listing()` strips the markers before display. Lines that answer to nothing
 * in the Python — a closing brace, a type, an `#include`, a forward
 * declaration, a `free()` where Python has a garbage collector — carry no
 * marker and simply never highlight, which is the honest outcome: there is
 * nothing for them to correspond to.
 */

import type { TranslationSet } from './translations';

export const SORT_TRANSLATIONS: Record<string, TranslationSet> = {
  bubble: {
    javascript: `function sort(a) { //@1
  const n = a.length; //@2
  for (let i = 0; i < n - 1; i++) { //@3
    let swapped = false; //@4
    for (let j = 0; j < n - 1 - i; j++) { //@5
      if (a[j] > a[j + 1]) { //@6
        [a[j], a[j + 1]] = [a[j + 1], a[j]]; //@7
        swapped = true; //@8
      }
    }
    if (!swapped) { //@9
      break; //@10
    }
  }
  return a; //@11
}
`,
    c: `void sort(int a[], int n) { //@1
    for (int i = 0; i < n - 1; i++) { //@3
        int swapped = 0; //@4
        for (int j = 0; j < n - 1 - i; j++) { //@5
            if (a[j] > a[j + 1]) { //@6
                int t = a[j]; //@7
                a[j] = a[j + 1]; //@7
                a[j + 1] = t; //@7
                swapped = 1; //@8
            }
        }
        if (!swapped) { //@9
            break; //@10
        }
    }
}
`,
    cpp: `#include <utility>
#include <vector>

void sort(std::vector<int>& a) { //@1
    int n = static_cast<int>(a.size()); //@2
    for (int i = 0; i < n - 1; i++) { //@3
        bool swapped = false; //@4
        for (int j = 0; j < n - 1 - i; j++) { //@5
            if (a[j] > a[j + 1]) { //@6
                std::swap(a[j], a[j + 1]); //@7
                swapped = true; //@8
            }
        }
        if (!swapped) { //@9
            break; //@10
        }
    }
}
`,
    java: `static void sort(int[] a) { //@1
    int n = a.length; //@2
    for (int i = 0; i < n - 1; i++) { //@3
        boolean swapped = false; //@4
        for (int j = 0; j < n - 1 - i; j++) { //@5
            if (a[j] > a[j + 1]) { //@6
                int t = a[j]; //@7
                a[j] = a[j + 1]; //@7
                a[j + 1] = t; //@7
                swapped = true; //@8
            }
        }
        if (!swapped) { //@9
            break; //@10
        }
    }
}
`,
  },

  insertion: {
    javascript: `function sort(a) { //@1
  for (let i = 1; i < a.length; i++) { //@2
    const key = a[i]; //@3
    let j = i - 1; //@4
    while (j >= 0 && a[j] > key) { //@5
      a[j + 1] = a[j]; //@6
      j -= 1; //@7
    }
    a[j + 1] = key; //@8
  }
  return a; //@9
}
`,
    c: `void sort(int a[], int n) { //@1
    for (int i = 1; i < n; i++) { //@2
        int key = a[i]; //@3
        int j = i - 1; //@4
        while (j >= 0 && a[j] > key) { //@5
            a[j + 1] = a[j]; //@6
            j -= 1; //@7
        }
        a[j + 1] = key; //@8
    }
}
`,
    cpp: `#include <vector>

void sort(std::vector<int>& a) { //@1
    int n = static_cast<int>(a.size());
    for (int i = 1; i < n; i++) { //@2
        int key = a[i]; //@3
        int j = i - 1; //@4
        while (j >= 0 && a[j] > key) { //@5
            a[j + 1] = a[j]; //@6
            j -= 1; //@7
        }
        a[j + 1] = key; //@8
    }
}
`,
    java: `static void sort(int[] a) { //@1
    for (int i = 1; i < a.length; i++) { //@2
        int key = a[i]; //@3
        int j = i - 1; //@4
        while (j >= 0 && a[j] > key) { //@5
            a[j + 1] = a[j]; //@6
            j -= 1; //@7
        }
        a[j + 1] = key; //@8
    }
}
`,
  },

  selection: {
    javascript: `function sort(a) { //@1
  const n = a.length; //@2
  for (let i = 0; i < n; i++) { //@3
    let least = i; //@4
    for (let j = i + 1; j < n; j++) { //@5
      if (a[j] < a[least]) { //@6
        least = j; //@7
      }
    }
    if (least !== i) { //@8
      [a[i], a[least]] = [a[least], a[i]]; //@9
    }
  }
  return a; //@10
}
`,
    c: `void sort(int a[], int n) { //@1
    for (int i = 0; i < n; i++) { //@3
        int least = i; //@4
        for (int j = i + 1; j < n; j++) { //@5
            if (a[j] < a[least]) { //@6
                least = j; //@7
            }
        }
        if (least != i) { //@8
            int t = a[i]; //@9
            a[i] = a[least]; //@9
            a[least] = t; //@9
        }
    }
}
`,
    cpp: `#include <utility>
#include <vector>

void sort(std::vector<int>& a) { //@1
    int n = static_cast<int>(a.size()); //@2
    for (int i = 0; i < n; i++) { //@3
        int least = i; //@4
        for (int j = i + 1; j < n; j++) { //@5
            if (a[j] < a[least]) { //@6
                least = j; //@7
            }
        }
        if (least != i) { //@8
            std::swap(a[i], a[least]); //@9
        }
    }
}
`,
    java: `static void sort(int[] a) { //@1
    int n = a.length; //@2
    for (int i = 0; i < n; i++) { //@3
        int least = i; //@4
        for (int j = i + 1; j < n; j++) { //@5
            if (a[j] < a[least]) { //@6
                least = j; //@7
            }
        }
        if (least != i) { //@8
            int t = a[i]; //@9
            a[i] = a[least]; //@9
            a[least] = t; //@9
        }
    }
}
`,
  },

  shell: {
    javascript: `function sort(a) { //@1
  const n = a.length; //@2
  let gap = Math.floor(n / 2); //@3
  while (gap > 0) { //@4
    for (let i = gap; i < n; i++) { //@5
      const key = a[i]; //@6
      let j = i; //@7
      while (j >= gap && a[j - gap] > key) { //@8
        a[j] = a[j - gap]; //@9
        j -= gap; //@10
      }
      a[j] = key; //@11
    }
    gap = Math.floor(gap / 2); //@12
  }
  return a; //@13
}
`,
    c: `void sort(int a[], int n) { //@1
    int gap = n / 2; //@3
    while (gap > 0) { //@4
        for (int i = gap; i < n; i++) { //@5
            int key = a[i]; //@6
            int j = i; //@7
            while (j >= gap && a[j - gap] > key) { //@8
                a[j] = a[j - gap]; //@9
                j -= gap; //@10
            }
            a[j] = key; //@11
        }
        gap = gap / 2; //@12
    }
}
`,
    cpp: `#include <vector>

void sort(std::vector<int>& a) { //@1
    int n = static_cast<int>(a.size()); //@2
    int gap = n / 2; //@3
    while (gap > 0) { //@4
        for (int i = gap; i < n; i++) { //@5
            int key = a[i]; //@6
            int j = i; //@7
            while (j >= gap && a[j - gap] > key) { //@8
                a[j] = a[j - gap]; //@9
                j -= gap; //@10
            }
            a[j] = key; //@11
        }
        gap = gap / 2; //@12
    }
}
`,
    java: `static void sort(int[] a) { //@1
    int n = a.length; //@2
    int gap = n / 2; //@3
    while (gap > 0) { //@4
        for (int i = gap; i < n; i++) { //@5
            int key = a[i]; //@6
            int j = i; //@7
            while (j >= gap && a[j - gap] > key) { //@8
                a[j] = a[j - gap]; //@9
                j -= gap; //@10
            }
            a[j] = key; //@11
        }
        gap = gap / 2; //@12
    }
}
`,
  },

  merge: {
    javascript: `function sort(a) { //@1
  mergeSort(a, 0, a.length - 1); //@2
  return a; //@3
}

function mergeSort(a, lo, hi) { //@5
  if (lo >= hi) { //@6
    return; //@7
  }
  const mid = Math.floor((lo + hi) / 2); //@8
  mergeSort(a, lo, mid); //@9
  mergeSort(a, mid + 1, hi); //@10
  merge(a, lo, mid, hi); //@11
}

function merge(a, lo, mid, hi) { //@13
  const left = a.slice(lo, mid + 1); //@14
  const right = a.slice(mid + 1, hi + 1); //@15
  let i = 0; //@16
  let j = 0; //@17
  let k = lo; //@18
  while (i < left.length && j < right.length) { //@19
    if (left[i] <= right[j]) { //@20
      a[k] = left[i]; //@21
      i += 1; //@22
    } else { //@23
      a[k] = right[j]; //@24
      j += 1; //@25
    }
    k += 1; //@26
  }
  while (i < left.length) { //@27
    a[k] = left[i]; //@28
    i += 1; //@29
    k += 1; //@30
  }
  while (j < right.length) { //@31
    a[k] = right[j]; //@32
    j += 1; //@33
    k += 1; //@34
  }
}
`,
    c: `#include <stdlib.h>

void merge_sort(int a[], int lo, int hi);
void merge(int a[], int lo, int mid, int hi);

void sort(int a[], int n) { //@1
    merge_sort(a, 0, n - 1); //@2
}

void merge_sort(int a[], int lo, int hi) { //@5
    if (lo >= hi) { //@6
        return; //@7
    }
    int mid = (lo + hi) / 2; //@8
    merge_sort(a, lo, mid); //@9
    merge_sort(a, mid + 1, hi); //@10
    merge(a, lo, mid, hi); //@11
}

void merge(int a[], int lo, int mid, int hi) { //@13
    int n_left = mid - lo + 1; //@14
    int *left = calloc(n_left, sizeof(int)); //@14
    for (int t = 0; t < n_left; t++) { //@14
        left[t] = a[lo + t]; //@14
    }
    int n_right = hi - mid; //@15
    int *right = calloc(n_right, sizeof(int)); //@15
    for (int t = 0; t < n_right; t++) { //@15
        right[t] = a[mid + 1 + t]; //@15
    }
    int i = 0; //@16
    int j = 0; //@17
    int k = lo; //@18
    while (i < n_left && j < n_right) { //@19
        if (left[i] <= right[j]) { //@20
            a[k] = left[i]; //@21
            i += 1; //@22
        } else { //@23
            a[k] = right[j]; //@24
            j += 1; //@25
        }
        k += 1; //@26
    }
    while (i < n_left) { //@27
        a[k] = left[i]; //@28
        i += 1; //@29
        k += 1; //@30
    }
    while (j < n_right) { //@31
        a[k] = right[j]; //@32
        j += 1; //@33
        k += 1; //@34
    }
    free(left);
    free(right);
}
`,
    cpp: `#include <cstddef>
#include <vector>

void merge_sort(std::vector<int>& a, int lo, int hi);
void merge(std::vector<int>& a, int lo, int mid, int hi);

void sort(std::vector<int>& a) { //@1
    merge_sort(a, 0, static_cast<int>(a.size()) - 1); //@2
}

void merge_sort(std::vector<int>& a, int lo, int hi) { //@5
    if (lo >= hi) { //@6
        return; //@7
    }
    int mid = (lo + hi) / 2; //@8
    merge_sort(a, lo, mid); //@9
    merge_sort(a, mid + 1, hi); //@10
    merge(a, lo, mid, hi); //@11
}

void merge(std::vector<int>& a, int lo, int mid, int hi) { //@13
    std::vector<int> left(a.begin() + lo, a.begin() + mid + 1); //@14
    std::vector<int> right(a.begin() + mid + 1, a.begin() + hi + 1); //@15
    std::size_t i = 0; //@16
    std::size_t j = 0; //@17
    int k = lo; //@18
    while (i < left.size() && j < right.size()) { //@19
        if (left[i] <= right[j]) { //@20
            a[k] = left[i]; //@21
            i += 1; //@22
        } else { //@23
            a[k] = right[j]; //@24
            j += 1; //@25
        }
        k += 1; //@26
    }
    while (i < left.size()) { //@27
        a[k] = left[i]; //@28
        i += 1; //@29
        k += 1; //@30
    }
    while (j < right.size()) { //@31
        a[k] = right[j]; //@32
        j += 1; //@33
        k += 1; //@34
    }
}
`,
    java: `static void sort(int[] a) { //@1
    mergeSort(a, 0, a.length - 1); //@2
}

static void mergeSort(int[] a, int lo, int hi) { //@5
    if (lo >= hi) { //@6
        return; //@7
    }
    int mid = (lo + hi) / 2; //@8
    mergeSort(a, lo, mid); //@9
    mergeSort(a, mid + 1, hi); //@10
    merge(a, lo, mid, hi); //@11
}

static void merge(int[] a, int lo, int mid, int hi) { //@13
    int[] left = java.util.Arrays.copyOfRange(a, lo, mid + 1); //@14
    int[] right = java.util.Arrays.copyOfRange(a, mid + 1, hi + 1); //@15
    int i = 0; //@16
    int j = 0; //@17
    int k = lo; //@18
    while (i < left.length && j < right.length) { //@19
        if (left[i] <= right[j]) { //@20
            a[k] = left[i]; //@21
            i += 1; //@22
        } else { //@23
            a[k] = right[j]; //@24
            j += 1; //@25
        }
        k += 1; //@26
    }
    while (i < left.length) { //@27
        a[k] = left[i]; //@28
        i += 1; //@29
        k += 1; //@30
    }
    while (j < right.length) { //@31
        a[k] = right[j]; //@32
        j += 1; //@33
        k += 1; //@34
    }
}
`,
  },

  quick: {
    javascript: `function sort(a) { //@1
  quicksort(a, 0, a.length - 1); //@2
  return a; //@3
}

function quicksort(a, lo, hi) { //@5
  if (lo >= hi) { //@6
    return; //@7
  }
  const p = partition(a, lo, hi); //@8
  quicksort(a, lo, p - 1); //@9
  quicksort(a, p + 1, hi); //@10
}

function partition(a, lo, hi) { //@12
  const pivot = a[hi]; //@13
  let i = lo; //@14
  for (let j = lo; j < hi; j++) { //@15
    if (a[j] <= pivot) { //@16
      [a[i], a[j]] = [a[j], a[i]]; //@17
      i += 1; //@18
    }
  }
  [a[i], a[hi]] = [a[hi], a[i]]; //@19
  return i; //@20
}
`,
    c: `void quicksort(int a[], int lo, int hi);
int partition(int a[], int lo, int hi);

void sort(int a[], int n) { //@1
    quicksort(a, 0, n - 1); //@2
}

void quicksort(int a[], int lo, int hi) { //@5
    if (lo >= hi) { //@6
        return; //@7
    }
    int p = partition(a, lo, hi); //@8
    quicksort(a, lo, p - 1); //@9
    quicksort(a, p + 1, hi); //@10
}

int partition(int a[], int lo, int hi) { //@12
    int pivot = a[hi]; //@13
    int i = lo; //@14
    for (int j = lo; j < hi; j++) { //@15
        if (a[j] <= pivot) { //@16
            int t = a[i]; //@17
            a[i] = a[j]; //@17
            a[j] = t; //@17
            i += 1; //@18
        }
    }
    int t = a[i]; //@19
    a[i] = a[hi]; //@19
    a[hi] = t; //@19
    return i; //@20
}
`,
    cpp: `#include <utility>
#include <vector>

void quicksort(std::vector<int>& a, int lo, int hi);
int partition(std::vector<int>& a, int lo, int hi);

void sort(std::vector<int>& a) { //@1
    quicksort(a, 0, static_cast<int>(a.size()) - 1); //@2
}

void quicksort(std::vector<int>& a, int lo, int hi) { //@5
    if (lo >= hi) { //@6
        return; //@7
    }
    int p = partition(a, lo, hi); //@8
    quicksort(a, lo, p - 1); //@9
    quicksort(a, p + 1, hi); //@10
}

int partition(std::vector<int>& a, int lo, int hi) { //@12
    int pivot = a[hi]; //@13
    int i = lo; //@14
    for (int j = lo; j < hi; j++) { //@15
        if (a[j] <= pivot) { //@16
            std::swap(a[i], a[j]); //@17
            i += 1; //@18
        }
    }
    std::swap(a[i], a[hi]); //@19
    return i; //@20
}
`,
    java: `static void sort(int[] a) { //@1
    quicksort(a, 0, a.length - 1); //@2
}

static void quicksort(int[] a, int lo, int hi) { //@5
    if (lo >= hi) { //@6
        return; //@7
    }
    int p = partition(a, lo, hi); //@8
    quicksort(a, lo, p - 1); //@9
    quicksort(a, p + 1, hi); //@10
}

static int partition(int[] a, int lo, int hi) { //@12
    int pivot = a[hi]; //@13
    int i = lo; //@14
    for (int j = lo; j < hi; j++) { //@15
        if (a[j] <= pivot) { //@16
            int t = a[i]; //@17
            a[i] = a[j]; //@17
            a[j] = t; //@17
            i += 1; //@18
        }
    }
    int t = a[i]; //@19
    a[i] = a[hi]; //@19
    a[hi] = t; //@19
    return i; //@20
}
`,
  },

  heap: {
    javascript: `function sort(a) { //@1
  const n = a.length; //@2
  for (let i = Math.floor(n / 2) - 1; i >= 0; i--) { //@3
    sift(a, i, n); //@4
  }
  for (let end = n - 1; end > 0; end--) { //@5
    [a[0], a[end]] = [a[end], a[0]]; //@6
    sift(a, 0, end); //@7
  }
  return a; //@8
}

function sift(a, root, size) { //@10
  while (true) { //@11
    let largest = root; //@12
    const left = 2 * root + 1; //@13
    const right = 2 * root + 2; //@14
    if (left < size && a[left] > a[largest]) { //@15
      largest = left; //@16
    }
    if (right < size && a[right] > a[largest]) { //@17
      largest = right; //@18
    }
    if (largest === root) { //@19
      return; //@20
    }
    [a[root], a[largest]] = [a[largest], a[root]]; //@21
    root = largest; //@22
  }
}
`,
    c: `void sift(int a[], int root, int size);

void sort(int a[], int n) { //@1
    for (int i = n / 2 - 1; i >= 0; i--) { //@3
        sift(a, i, n); //@4
    }
    for (int end = n - 1; end > 0; end--) { //@5
        int t = a[0]; //@6
        a[0] = a[end]; //@6
        a[end] = t; //@6
        sift(a, 0, end); //@7
    }
}

void sift(int a[], int root, int size) { //@10
    while (1) { //@11
        int largest = root; //@12
        int left = 2 * root + 1; //@13
        int right = 2 * root + 2; //@14
        if (left < size && a[left] > a[largest]) { //@15
            largest = left; //@16
        }
        if (right < size && a[right] > a[largest]) { //@17
            largest = right; //@18
        }
        if (largest == root) { //@19
            return; //@20
        }
        int t = a[root]; //@21
        a[root] = a[largest]; //@21
        a[largest] = t; //@21
        root = largest; //@22
    }
}
`,
    cpp: `#include <utility>
#include <vector>

void sift(std::vector<int>& a, int root, int size);

void sort(std::vector<int>& a) { //@1
    int n = static_cast<int>(a.size()); //@2
    for (int i = n / 2 - 1; i >= 0; i--) { //@3
        sift(a, i, n); //@4
    }
    for (int end = n - 1; end > 0; end--) { //@5
        std::swap(a[0], a[end]); //@6
        sift(a, 0, end); //@7
    }
}

void sift(std::vector<int>& a, int root, int size) { //@10
    while (true) { //@11
        int largest = root; //@12
        int left = 2 * root + 1; //@13
        int right = 2 * root + 2; //@14
        if (left < size && a[left] > a[largest]) { //@15
            largest = left; //@16
        }
        if (right < size && a[right] > a[largest]) { //@17
            largest = right; //@18
        }
        if (largest == root) { //@19
            return; //@20
        }
        std::swap(a[root], a[largest]); //@21
        root = largest; //@22
    }
}
`,
    java: `static void sort(int[] a) { //@1
    int n = a.length; //@2
    for (int i = n / 2 - 1; i >= 0; i--) { //@3
        sift(a, i, n); //@4
    }
    for (int end = n - 1; end > 0; end--) { //@5
        int t = a[0]; //@6
        a[0] = a[end]; //@6
        a[end] = t; //@6
        sift(a, 0, end); //@7
    }
}

static void sift(int[] a, int root, int size) { //@10
    while (true) { //@11
        int largest = root; //@12
        int left = 2 * root + 1; //@13
        int right = 2 * root + 2; //@14
        if (left < size && a[left] > a[largest]) { //@15
            largest = left; //@16
        }
        if (right < size && a[right] > a[largest]) { //@17
            largest = right; //@18
        }
        if (largest == root) { //@19
            return; //@20
        }
        int t = a[root]; //@21
        a[root] = a[largest]; //@21
        a[largest] = t; //@21
        root = largest; //@22
    }
}
`,
  },

  counting: {
    javascript: `function sort(a) { //@1
  const n = a.length; //@2
  if (n === 0) { //@3
    return a; //@4
  }
  const top = Math.max(...a); //@5
  const count = new Array(top + 1).fill(0); //@6
  for (const v of a) { //@7
    count[v] += 1; //@8
  }
  let k = 0; //@9
  for (let v = 0; v <= top; v++) { //@10
    while (count[v] > 0) { //@11
      a[k] = v; //@12
      count[v] -= 1; //@13
      k += 1; //@14
    }
  }
  return a; //@15
}
`,
    c: `#include <stdlib.h>

void sort(int a[], int n) { //@1
    if (n == 0) { //@3
        return; //@4
    }
    int top = a[0]; //@5
    for (int t = 1; t < n; t++) { //@5
        if (a[t] > top) { //@5
            top = a[t]; //@5
        }
    }
    int *count = calloc(top + 1, sizeof(int)); //@6
    for (int t = 0; t < n; t++) { //@7
        int v = a[t]; //@7
        count[v] += 1; //@8
    }
    int k = 0; //@9
    for (int v = 0; v <= top; v++) { //@10
        while (count[v] > 0) { //@11
            a[k] = v; //@12
            count[v] -= 1; //@13
            k += 1; //@14
        }
    }
    free(count);
}
`,
    cpp: `#include <algorithm>
#include <vector>

void sort(std::vector<int>& a) { //@1
    int n = static_cast<int>(a.size()); //@2
    if (n == 0) { //@3
        return; //@4
    }
    int top = *std::max_element(a.begin(), a.end()); //@5
    std::vector<int> count(top + 1, 0); //@6
    for (int v : a) { //@7
        count[v] += 1; //@8
    }
    int k = 0; //@9
    for (int v = 0; v <= top; v++) { //@10
        while (count[v] > 0) { //@11
            a[k] = v; //@12
            count[v] -= 1; //@13
            k += 1; //@14
        }
    }
}
`,
    java: `static void sort(int[] a) { //@1
    int n = a.length; //@2
    if (n == 0) { //@3
        return; //@4
    }
    int top = a[0]; //@5
    for (int t = 1; t < n; t++) { //@5
        if (a[t] > top) { //@5
            top = a[t]; //@5
        }
    }
    int[] count = new int[top + 1]; //@6
    for (int v : a) { //@7
        count[v] += 1; //@8
    }
    int k = 0; //@9
    for (int v = 0; v <= top; v++) { //@10
        while (count[v] > 0) { //@11
            a[k] = v; //@12
            count[v] -= 1; //@13
            k += 1; //@14
        }
    }
}
`,
  },

  radix: {
    javascript: `function sort(a) { //@1
  let place = 1; //@2
  const top = Math.max(...a); //@3
  while (Math.floor(top / place) > 0) { //@4
    countingPass(a, place); //@5
    place = place * 10; //@6
  }
  return a; //@7
}

function countingPass(a, place) { //@9
  const n = a.length; //@10
  const out = new Array(n).fill(0); //@11
  const count = new Array(10).fill(0); //@12
  for (let i = 0; i < n; i++) { //@13
    const digit = Math.floor(a[i] / place) % 10; //@14
    count[digit] += 1; //@15
  }
  for (let d = 1; d < 10; d++) { //@16
    count[d] += count[d - 1]; //@17
  }
  for (let i = n - 1; i >= 0; i--) { //@18
    const digit = Math.floor(a[i] / place) % 10; //@19
    count[digit] -= 1; //@20
    out[count[digit]] = a[i]; //@21
  }
  for (let i = 0; i < n; i++) { //@22
    a[i] = out[i]; //@23
  }
}
`,
    c: `#include <stdlib.h>

void counting_pass(int a[], int n, int place);

void sort(int a[], int n) { //@1
    int place = 1; //@2
    int top = a[0]; //@3
    for (int t = 1; t < n; t++) { //@3
        if (a[t] > top) { //@3
            top = a[t]; //@3
        }
    }
    while (top / place > 0) { //@4
        counting_pass(a, n, place); //@5
        place = place * 10; //@6
    }
}

void counting_pass(int a[], int n, int place) { //@9
    int *out = calloc(n, sizeof(int)); //@11
    int count[10] = {0}; //@12
    for (int i = 0; i < n; i++) { //@13
        int digit = (a[i] / place) % 10; //@14
        count[digit] += 1; //@15
    }
    for (int d = 1; d < 10; d++) { //@16
        count[d] += count[d - 1]; //@17
    }
    for (int i = n - 1; i >= 0; i--) { //@18
        int digit = (a[i] / place) % 10; //@19
        count[digit] -= 1; //@20
        out[count[digit]] = a[i]; //@21
    }
    for (int i = 0; i < n; i++) { //@22
        a[i] = out[i]; //@23
    }
    free(out);
}
`,
    cpp: `#include <algorithm>
#include <vector>

void counting_pass(std::vector<int>& a, int place);

void sort(std::vector<int>& a) { //@1
    int place = 1; //@2
    int top = *std::max_element(a.begin(), a.end()); //@3
    while (top / place > 0) { //@4
        counting_pass(a, place); //@5
        place = place * 10; //@6
    }
}

void counting_pass(std::vector<int>& a, int place) { //@9
    int n = static_cast<int>(a.size()); //@10
    std::vector<int> out(n, 0); //@11
    std::vector<int> count(10, 0); //@12
    for (int i = 0; i < n; i++) { //@13
        int digit = (a[i] / place) % 10; //@14
        count[digit] += 1; //@15
    }
    for (int d = 1; d < 10; d++) { //@16
        count[d] += count[d - 1]; //@17
    }
    for (int i = n - 1; i >= 0; i--) { //@18
        int digit = (a[i] / place) % 10; //@19
        count[digit] -= 1; //@20
        out[count[digit]] = a[i]; //@21
    }
    for (int i = 0; i < n; i++) { //@22
        a[i] = out[i]; //@23
    }
}
`,
    java: `static void sort(int[] a) { //@1
    int place = 1; //@2
    int top = a[0]; //@3
    for (int t = 1; t < a.length; t++) { //@3
        if (a[t] > top) { //@3
            top = a[t]; //@3
        }
    }
    while (top / place > 0) { //@4
        countingPass(a, place); //@5
        place = place * 10; //@6
    }
}

static void countingPass(int[] a, int place) { //@9
    int n = a.length; //@10
    int[] out = new int[n]; //@11
    int[] count = new int[10]; //@12
    for (int i = 0; i < n; i++) { //@13
        int digit = (a[i] / place) % 10; //@14
        count[digit] += 1; //@15
    }
    for (int d = 1; d < 10; d++) { //@16
        count[d] += count[d - 1]; //@17
    }
    for (int i = n - 1; i >= 0; i--) { //@18
        int digit = (a[i] / place) % 10; //@19
        count[digit] -= 1; //@20
        out[count[digit]] = a[i]; //@21
    }
    for (int i = 0; i < n; i++) { //@22
        a[i] = out[i]; //@23
    }
}
`,
  },
};
