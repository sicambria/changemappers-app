import { ed25519 } from '@noble/curves/ed25519.js';

const DID_KEY_ED25519_MULTICODEC_PREFIX = new Uint8Array([0xed, 0x01]);
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const TEXT_ENCODER = new TextEncoder();

export interface P2PIdentitySidecar {
  algorithm: 'Ed25519';
  did: string;
  publicKey: string;
  privateKey: string;
  createdAt: string;
}

export interface SignedJsonBundle<TPayload> {
  payload: TPayload;
  signature: {
    algorithm: 'Ed25519';
    did: string;
    publicKey: string;
    signature: string;
    signedAt: string;
  };
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCodePoint(byte);
  });

  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
}

export function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replaceAll('-', '+').replaceAll('_', '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.codePointAt(0) ?? 0);
}

export function bytesToBase58(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';

  const digits = [0];
  for (const byte of bytes) {
    let carry = byte;
    for (let index = 0; index < digits.length; index += 1) {
      const value = digits[index] * 256 + carry;
      digits[index] = value % 58;
      carry = Math.floor(value / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }

  let output = '';
  for (const byte of bytes) {
    if (byte !== 0) break;
    output += BASE58_ALPHABET[0];
  }

  for (let index = digits.length - 1; index >= 0; index -= 1) {
    output += BASE58_ALPHABET[digits[index]];
  }

  return output;
}

export function publicKeyToDidKey(publicKey: Uint8Array): string {
  const multicodecKey = new Uint8Array(DID_KEY_ED25519_MULTICODEC_PREFIX.length + publicKey.length);
  multicodecKey.set(DID_KEY_ED25519_MULTICODEC_PREFIX);
  multicodecKey.set(publicKey, DID_KEY_ED25519_MULTICODEC_PREFIX.length);
  return `did:key:z${bytesToBase58(multicodecKey)}`;
}

export function generateP2PIdentitySidecar(): P2PIdentitySidecar {
  const keypair = ed25519.keygen();
  return {
    algorithm: 'Ed25519',
    did: publicKeyToDidKey(keypair.publicKey),
    publicKey: bytesToBase64Url(keypair.publicKey),
    privateKey: bytesToBase64Url(keypair.secretKey),
    createdAt: new Date().toISOString(),
  };
}

export function stableStringify(value: unknown): string {
  if (value === undefined) {
    return 'null';
  }

  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'null';
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }

  const record = value as Record<string, unknown>;
  // Canonical JSON for ed25519 signing/verification: object keys MUST be ordered by
  // Unicode code point so the serialization is deterministic and byte-identical across
  // runtimes (Node vs browser ICU). A locale-aware comparator (localeCompare) would make
  // the signature input environment-dependent and break cross-peer verification — so the
  // default code-point .sort() is required here, not a defect.
  return `{${Object.keys(record)
    .sort() // NOSONAR — see comment above: locale-independent code-point order is mandatory for signing
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(',')}}`;
}

/**
 * Maximum accepted bundle age (AUDIT-20261019-048): local-only sidecar bundles
 * are verified seconds after minting, so 24h is generous while still bounding
 * ancient-replay. Small future skew tolerates clock drift between devices.
 */
export const MAX_BUNDLE_AGE_MS = 24 * 60 * 60 * 1000;
export const MAX_BUNDLE_FUTURE_SKEW_MS = 5 * 60 * 1000;

export function signJsonPayload<TPayload>(
  payload: TPayload,
  identity: P2PIdentitySidecar,
): SignedJsonBundle<TPayload> {
  const privateKey = base64UrlToBytes(identity.privateKey);
  const signature = ed25519.sign(TEXT_ENCODER.encode(stableStringify(payload)), privateKey);

  return {
    payload,
    signature: {
      algorithm: 'Ed25519',
      did: identity.did,
      publicKey: identity.publicKey,
      signature: bytesToBase64Url(signature),
      signedAt: new Date().toISOString(),
    },
  };
}

/** Decodes + length-checks the cryptographic inputs, or null when malformed. */
function decodeBundleParts(signature: {
  publicKey: unknown;
  signature: unknown;
}): { publicKeyBytes: Uint8Array; signatureBytes: Uint8Array } | null {
  try {
    if (typeof signature.publicKey !== 'string' || typeof signature.signature !== 'string') return null;
    const publicKeyBytes = base64UrlToBytes(signature.publicKey);
    const signatureBytes = base64UrlToBytes(signature.signature);
    if (publicKeyBytes.length !== 32 || signatureBytes.length !== 64) return null;
    return { publicKeyBytes, signatureBytes };
  } catch {
    return null;
  }
}

/** Shape + did-binding gate: returns the parsed cryptographic inputs, or null
 * when the bundle is malformed or the did does not name the enclosed key. */
function parseBundleSignature(bundle: SignedJsonBundle<unknown>): {
  payload: unknown;
  publicKeyBytes: Uint8Array;
  signatureBytes: Uint8Array;
} | null {
  try {
    if (!bundle || typeof bundle !== 'object') return null;
    const { payload, signature } = bundle;
    if (!signature || typeof signature !== 'object') return null;
    if (signature.algorithm !== 'Ed25519') return null;
    if (typeof signature.did !== 'string') return null;
    const parts = decodeBundleParts(signature);
    if (!parts) return null;
    // did-binding: the enclosed did must be the did:key of the enclosed key.
    if (publicKeyToDidKey(parts.publicKeyBytes) !== signature.did) return null;
    return { payload, ...parts };
  } catch {
    return null;
  }
}

/** Freshness gate: rejects ancient replays and far-future stamps. */
function isFreshSignedAt(signedAt: string): boolean {
  const signedAtMs = Date.parse(signedAt);
  if (!Number.isFinite(signedAtMs)) return false;
  const ageMs = Date.now() - signedAtMs;
  return ageMs <= MAX_BUNDLE_AGE_MS && ageMs >= -MAX_BUNDLE_FUTURE_SKEW_MS;
}

/**
 * Trust model (AUDIT-20261019-048): this verifies SELF-CONSISTENCY, not trust.
 * It proves the bundle was signed by the holder of the enclosed public key,
 * that the enclosed did matches that key, that the stamp is fresh, and that
 * the algorithm is the one this codebase speaks. It does NOT anchor the key
 * to any trusted registry — anyone can mint a self-signed bundle with the
 * shipped generator — so a `true` result must never grant cross-peer
 * authority today. Usage is local-only sidecar; revisit before any
 * cross-peer use. Never throws: malformed input returns `false` (repo
 * never-throw boundary convention).
 */
export function verifySignedJsonBundle(bundle: SignedJsonBundle<unknown>): boolean {
  const parsed = parseBundleSignature(bundle);
  if (!parsed) return false;
  const signedAt = bundle.signature.signedAt;
  if (typeof signedAt !== 'string' || !isFreshSignedAt(signedAt)) return false;
  try {
    return ed25519.verify(
      parsed.signatureBytes,
      TEXT_ENCODER.encode(stableStringify(parsed.payload)),
      parsed.publicKeyBytes,
    );
  } catch {
    return false;
  }
}
