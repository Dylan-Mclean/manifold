/* The four searching algorithms in the languages that are not executed.
 *
 * Each entry here is a translation of the Python held in `algorithms.ts` — that
 * Python is the implementation, the one thing the tracer actually runs; these
 * are the same algorithm written out with explicit types, a real signature and
 * no slices, so a reader can see what the idea costs in a language that will
 * not hand it a list. Nothing in this file is ever compiled or executed. What
 * matters about it is that it is faithful and that it lines up: a `//@k` at the
 * end of a line means "this line is line k of that algorithm's Python", counted
 * from 1, and it is what keeps the executing line highlighted when the reader
 * switches language. The Python is top-level code operating on a global `a` and
 * `target`, so each translation wraps it in a `search` function returning the
 * found index, and the markers map that function's body onto the Python;
 * signatures, declarations and closing braces have no counterpart and so carry
 * no marker and never highlight.
 */

import type { TranslationSet } from './translations';

export const SEARCH_TRANSLATIONS: Record<string, TranslationSet> = {
  linear: {
    javascript: `function search(a, target) {
  let found = -1;//@1
  let i = 0;//@2
  while (i < a.length) {//@3
    if (a[i] === target) {//@4
      found = i;//@5
      break;//@6
    }
    i += 1;//@7
  }
  return found;
}
`,
    c: `int search(const int a[], int n, int target) {
    int found = -1;//@1
    int i = 0;//@2
    while (i < n) {//@3
        if (a[i] == target) {//@4
            found = i;//@5
            break;//@6
        }
        i += 1;//@7
    }
    return found;
}
`,
    cpp: `int search(const std::vector<int>& a, int target) {
    int found = -1;//@1
    int i = 0;//@2
    while (i < static_cast<int>(a.size())) {//@3
        if (a[i] == target) {//@4
            found = i;//@5
            break;//@6
        }
        i += 1;//@7
    }
    return found;
}
`,
    java: `static int search(int[] a, int target) {
    int found = -1;//@1
    int i = 0;//@2
    while (i < a.length) {//@3
        if (a[i] == target) {//@4
            found = i;//@5
            break;//@6
        }
        i += 1;//@7
    }
    return found;
}
`,
  },

  binary: {
    javascript: `function search(a, target) {
  let lo = 0;//@1
  let hi = a.length - 1;//@2
  let found = -1;//@3
  while (lo <= hi) {//@4
    const mid = Math.floor((lo + hi) / 2);//@5
    if (a[mid] === target) {//@6
      found = mid;//@7
      break;//@8
    } else if (a[mid] < target) {//@9
      lo = mid + 1;//@10
    } else {//@11
      hi = mid - 1;//@12
    }
  }
  return found;
}
`,
    c: `int search(const int a[], int n, int target) {
    int lo = 0;//@1
    int hi = n - 1;//@2
    int found = -1;//@3
    while (lo <= hi) {//@4
        int mid = (lo + hi) / 2;//@5
        if (a[mid] == target) {//@6
            found = mid;//@7
            break;//@8
        } else if (a[mid] < target) {//@9
            lo = mid + 1;//@10
        } else {//@11
            hi = mid - 1;//@12
        }
    }
    return found;
}
`,
    cpp: `int search(const std::vector<int>& a, int target) {
    int lo = 0;//@1
    int hi = static_cast<int>(a.size()) - 1;//@2
    int found = -1;//@3
    while (lo <= hi) {//@4
        int mid = (lo + hi) / 2;//@5
        if (a[mid] == target) {//@6
            found = mid;//@7
            break;//@8
        } else if (a[mid] < target) {//@9
            lo = mid + 1;//@10
        } else {//@11
            hi = mid - 1;//@12
        }
    }
    return found;
}
`,
    java: `static int search(int[] a, int target) {
    int lo = 0;//@1
    int hi = a.length - 1;//@2
    int found = -1;//@3
    while (lo <= hi) {//@4
        int mid = (lo + hi) / 2;//@5
        if (a[mid] == target) {//@6
            found = mid;//@7
            break;//@8
        } else if (a[mid] < target) {//@9
            lo = mid + 1;//@10
        } else {//@11
            hi = mid - 1;//@12
        }
    }
    return found;
}
`,
  },

  jump: {
    javascript: `function search(a, target) {
  const n = a.length;//@1
  let step = Math.floor(Math.sqrt(n));//@2
  if (step < 1) {//@3
    step = 1;//@4
  }
  let lo = 0;//@5
  let found = -1;//@6
  while (lo < n && a[Math.min(lo + step, n - 1)] < target) {//@7
    lo = lo + step;//@8
  }
  const hi = Math.min(lo + step, n - 1);//@9
  let i = lo;//@10
  while (i <= hi) {//@11
    if (a[i] === target) {//@12
      found = i;//@13
      break;//@14
    }
    i += 1;//@15
  }
  return found;
}
`,
    c: `int search(const int a[], int n, int target) {
    int step = (int)sqrt((double)n);//@2
    if (step < 1) {//@3
        step = 1;//@4
    }
    int lo = 0;//@5
    int found = -1;//@6
    while (lo < n && a[(lo + step < n - 1) ? (lo + step) : (n - 1)] < target) {//@7
        lo = lo + step;//@8
    }
    int hi = (lo + step < n - 1) ? (lo + step) : (n - 1);//@9
    int i = lo;//@10
    while (i <= hi) {//@11
        if (a[i] == target) {//@12
            found = i;//@13
            break;//@14
        }
        i += 1;//@15
    }
    return found;
}
`,
    cpp: `int search(const std::vector<int>& a, int target) {
    int n = static_cast<int>(a.size());//@1
    int step = static_cast<int>(std::sqrt(static_cast<double>(n)));//@2
    if (step < 1) {//@3
        step = 1;//@4
    }
    int lo = 0;//@5
    int found = -1;//@6
    while (lo < n && a[std::min(lo + step, n - 1)] < target) {//@7
        lo = lo + step;//@8
    }
    int hi = std::min(lo + step, n - 1);//@9
    int i = lo;//@10
    while (i <= hi) {//@11
        if (a[i] == target) {//@12
            found = i;//@13
            break;//@14
        }
        i += 1;//@15
    }
    return found;
}
`,
    java: `static int search(int[] a, int target) {
    int n = a.length;//@1
    int step = (int) Math.sqrt((double) n);//@2
    if (step < 1) {//@3
        step = 1;//@4
    }
    int lo = 0;//@5
    int found = -1;//@6
    while (lo < n && a[Math.min(lo + step, n - 1)] < target) {//@7
        lo = lo + step;//@8
    }
    int hi = Math.min(lo + step, n - 1);//@9
    int i = lo;//@10
    while (i <= hi) {//@11
        if (a[i] == target) {//@12
            found = i;//@13
            break;//@14
        }
        i += 1;//@15
    }
    return found;
}
`,
  },

  interpolation: {
    javascript: `function search(a, target) {
  let lo = 0;//@1
  let hi = a.length - 1;//@2
  let found = -1;//@3
  while (lo <= hi && a[lo] <= target && target <= a[hi]) {//@4
    let mid;
    if (a[hi] === a[lo]) {//@5
      mid = lo;//@6
    } else {//@7
      mid = lo + Math.floor(((target - a[lo]) * (hi - lo)) / (a[hi] - a[lo]));//@8
    }
    if (a[mid] === target) {//@9
      found = mid;//@10
      break;//@11
    } else if (a[mid] < target) {//@12
      lo = mid + 1;//@13
    } else {//@14
      hi = mid - 1;//@15
    }
  }
  return found;
}
`,
    c: `int search(const int a[], int n, int target) {
    int lo = 0;//@1
    int hi = n - 1;//@2
    int found = -1;//@3
    while (lo <= hi && a[lo] <= target && target <= a[hi]) {//@4
        int mid;
        if (a[hi] == a[lo]) {//@5
            mid = lo;//@6
        } else {//@7
            mid = lo + ((target - a[lo]) * (hi - lo)) / (a[hi] - a[lo]);//@8
        }
        if (a[mid] == target) {//@9
            found = mid;//@10
            break;//@11
        } else if (a[mid] < target) {//@12
            lo = mid + 1;//@13
        } else {//@14
            hi = mid - 1;//@15
        }
    }
    return found;
}
`,
    cpp: `int search(const std::vector<int>& a, int target) {
    int lo = 0;//@1
    int hi = static_cast<int>(a.size()) - 1;//@2
    int found = -1;//@3
    while (lo <= hi && a[lo] <= target && target <= a[hi]) {//@4
        int mid;
        if (a[hi] == a[lo]) {//@5
            mid = lo;//@6
        } else {//@7
            mid = lo + ((target - a[lo]) * (hi - lo)) / (a[hi] - a[lo]);//@8
        }
        if (a[mid] == target) {//@9
            found = mid;//@10
            break;//@11
        } else if (a[mid] < target) {//@12
            lo = mid + 1;//@13
        } else {//@14
            hi = mid - 1;//@15
        }
    }
    return found;
}
`,
    java: `static int search(int[] a, int target) {
    int lo = 0;//@1
    int hi = a.length - 1;//@2
    int found = -1;//@3
    while (lo <= hi && a[lo] <= target && target <= a[hi]) {//@4
        int mid;
        if (a[hi] == a[lo]) {//@5
            mid = lo;//@6
        } else {//@7
            mid = lo + ((target - a[lo]) * (hi - lo)) / (a[hi] - a[lo]);//@8
        }
        if (a[mid] == target) {//@9
            found = mid;//@10
            break;//@11
        } else if (a[mid] < target) {//@12
            lo = mid + 1;//@13
        } else {//@14
            hi = mid - 1;//@15
        }
    }
    return found;
}
`,
  },
};
