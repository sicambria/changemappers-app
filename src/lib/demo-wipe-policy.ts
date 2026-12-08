/**
 * Environment policy for the destructive "wipe demo data" admin action.
 *
 * Server-only (reads `process.env`), but deliberately NOT a `'use server'` module: it is a
 * plain synchronous predicate, so it can be imported by both the server action and the
 * admin page without violating the rule that every `'use server'` export must be async.
 *
 * The wipe is allowed ONLY in a non-production environment that has explicitly opted in via
 * `ALLOW_DEMO_WIPE=1`. Production can NEVER satisfy this.
 */
export function isDemoWipeAllowed(): boolean {
  return process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEMO_WIPE === '1';
}
