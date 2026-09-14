/* The same algorithms in the languages that are not executed.
 *
 * Python is the implementation; these are translations of it, kept beside it so
 * a reader can see what the same idea looks like with explicit types, manual
 * memory and no slices. They are never run — the renderer has no `unsafe-eval`
 * and would not execute a user's C in a web page if it did — so what matters
 * about them is that they are faithful and that they line up.
 *
 * Lining up is done with a `//@k` marker at the end of a line, meaning "this
 * line is Python line k". The marker is stripped before display (see
 * `listing()` in algorithms.ts) and is what lets the executing line stay
 * highlighted when the reader switches language. Lines with no marker — a
 * closing brace, a declaration with no Python counterpart — simply never
 * highlight, which is honest: there is nothing for them to correspond to.
 *
 * A test checks that every algorithm has all four translations, that no marker
 * points past the end of its Python, and that the markers are non-decreasing,
 * which catches a copy-paste that left another algorithm's numbers behind.
 */

import type { Language } from './algorithms';
import { SORT_TRANSLATIONS } from './translations.sort';
import { SEARCH_TRANSLATIONS } from './translations.search';
import { PATH_TRANSLATIONS } from './translations.path';

export type TranslationSet = Partial<Record<Exclude<Language, 'python'>, string>>;

export const TRANSLATIONS: Record<string, TranslationSet> = {
  ...SORT_TRANSLATIONS,
  ...SEARCH_TRANSLATIONS,
  ...PATH_TRANSLATIONS,
};
