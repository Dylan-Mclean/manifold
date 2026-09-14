/* Whether this browser has been greeted before.
 *
 * Manifold has no account and no server, so "have you been here before" can
 * only be answered by the browser itself. One key, one boolean, and every
 * access wrapped: private browsing refuses `localStorage` outright, and an
 * application that cannot open because it could not find out whether to say
 * hello is a worse failure than greeting somebody twice.
 *
 * Deliberately separate from the autosave in share.ts. That key holds a
 * project and is cleared when the person starts a new one; this one outlives
 * every project they will ever make, and clearing it would re-greet them.
 */

const WELCOME_KEY = 'manifold.welcome.v1';

/** True when the welcome has already been shown and dismissed on this browser. */
export function hasSeenWelcome(): boolean {
  try {
    return localStorage.getItem(WELCOME_KEY) === '1';
  } catch {
    /* No storage means no memory of a previous visit, and the honest answer to
     * "have they been here?" is then "assume yes". Greeting somebody on every
     * single load because their browser will not remember the answer is worse
     * than never greeting them at all. */
    return true;
  }
}

export function markWelcomeSeen(): void {
  try {
    localStorage.setItem(WELCOME_KEY, '1');
  } catch {
    /* Nothing to do and nothing to tell them: the dialog has been dismissed
     * for this session either way. */
  }
}

/** Used by the tests, and by anyone who wants to see the greeting again. */
export function clearWelcomeSeen(): void {
  try {
    localStorage.removeItem(WELCOME_KEY);
  } catch {
    /* As above. */
  }
}
