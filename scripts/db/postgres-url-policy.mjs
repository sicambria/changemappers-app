const ALLOWED_QUERY_KEYS = new Set(['schema', 'sslmode']);
const TLS_MODES = new Set(['disable', 'require', 'verify-full']);
const ALLOWED_PG_ENV = new Set(['PGAPPNAME', 'PG_COLOR']);

function assertNoPgEnvironmentOverrides(env, label) {
  for (const key of Object.keys(env)) {
    if (/^PG[A-Z0-9_]*$/iu.test(key) && !ALLOWED_PG_ENV.has(key.toUpperCase())) {
      throw new Error(`${label} cannot be used while PostgreSQL environment override ${key} is set.`);
    }
  }
}

function assertAuthority(url, label) {
  const isPostgresScheme = ['postgres:', 'postgresql:'].includes(url.protocol);
  const hasIdentity = [url.hostname, url.port, url.username, url.password, url.pathname.slice(1)].every(Boolean);
  if (!isPostgresScheme || !hasIdentity || url.hash) {
    throw new Error(`${label} must provide PostgreSQL scheme, host, port, username, password, and database in the URL authority.`);
  }
  try {
    decodeURIComponent(url.username);
    decodeURIComponent(url.password);
    decodeURIComponent(url.pathname.slice(1));
  } catch {
    throw new Error(`${label} contains malformed percent-encoding in its authority or database.`);
  }
}

function assertSupportedQuery(url, label) {
  const seen = new Set();
  for (const [key, value] of url.searchParams) {
    if (seen.has(key)) {
      if (key === 'schema') throw new Error(`${label} must select only the public schema; alternate or ambiguous search paths are unsupported.`);
      throw new Error(`${label} contains a duplicate PostgreSQL URL parameter: ${key}.`);
    }
    seen.add(key);
    if (!ALLOWED_QUERY_KEYS.has(key)) {
      throw new Error(`${label} contains an unsupported PostgreSQL URL parameter: ${key}.`);
    }
    if (key === 'schema' && value !== 'public') {
      throw new Error(`${label} must select only the public schema; alternate or ambiguous search paths are unsupported.`);
    }
    if (key === 'sslmode' && !TLS_MODES.has(value)) {
      throw new Error(`${label} has an unsupported sslmode; use disable, require, or verify-full.`);
    }
  }
}

/** Validate connection identity consistently across Prisma and node-postgres.
 * @param {string} databaseUrl
 * @param {string} label
 * @param {Record<string, string | undefined>} env
 */
export function assertPostgresUrl(databaseUrl, label = 'Database URL', env = process.env) {
  let url;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error(`${label} must be a valid PostgreSQL URL with an explicit endpoint and database.`);
  }

  assertAuthority(url, label);
  assertSupportedQuery(url, label);
  assertNoPgEnvironmentOverrides(env, label);
  return url;
}

/** Backwards-compatible export; the policy now validates the full connection identity.
 * @param {string} databaseUrl
 * @param {string} label
 * @param {Record<string, string | undefined>} env
 */
export function assertPublicSchemaUrl(databaseUrl, label = 'Database URL', env = process.env) {
  return assertPostgresUrl(databaseUrl, label, env);
}

/** Build an explicit node-postgres config from the same validated URL authority.
 * @param {string} databaseUrl
 * @param {string} label
 * @param {Record<string, string | undefined>} env
 */
export function createPgConnectionConfig(databaseUrl, label = 'Database URL', env = process.env) {
  const url = assertPostgresUrl(databaseUrl, label, env);
  let user;
  let password;
  let database;
  try {
    user = decodeURIComponent(url.username);
    password = decodeURIComponent(url.password);
    database = decodeURIComponent(url.pathname.slice(1));
  } catch {
    throw new Error(`${label} contains malformed percent-encoding in its authority or database.`);
  }

  const sslmode = url.searchParams.get('sslmode');
  let ssl;
  switch (sslmode) {
    case 'disable':
      ssl = false;
      break;
    case 'require':
      // Preserve the installed pg-connection-string behavior: `require` verifies
      // the server certificate. Do not weaken it while converting URL to config.
      ssl = { rejectUnauthorized: true };
      break;
    case 'verify-full':
      ssl = { rejectUnauthorized: true };
      break;
    default:
      ssl = undefined;
  }

  return {
    host: url.hostname.replaceAll(/(?:^\[|\]$)/gu, ''),
    port: Number(url.port),
    user,
    password,
    database,
    ...(ssl === undefined ? {} : { ssl }),
  };
}

const TASK_PAIRS = [
  [/^changemappers_e2e_([a-z0-9][a-z0-9_]*)$/u, /^changemappers_e2e_shadow_([a-z0-9][a-z0-9_]*)$/u],
  [/^changemappers_integration_([a-z0-9][a-z0-9_]*)$/u, /^changemappers_integration_shadow_([a-z0-9][a-z0-9_]*)$/u],
];

/**
 * True when a task-suffixed target and shadow belong to the same task
 * (e.g. changemappers_e2e_taska + changemappers_e2e_shadow_taska). Names that
 * are not in a task-suffixed class return null so callers apply their own rule.
 */
export function shadowSuffixMatchesTarget(targetName, shadowName) {
  for (const [targetRe, shadowRe] of TASK_PAIRS) {
    const target = targetRe.exec(targetName);
    if (!target) continue;
    const shadow = shadowRe.exec(shadowName);
    return Boolean(shadow) && shadow[1] === target[1];
  }
  return null;
}
