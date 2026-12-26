/**
 * simple-account-kit — Pure WebCrypto Identity, Password KDF, UMK & RSA-OAEP Keyring Layer.
 * Zero Node.js dependencies; works identically in Electron, iOS Safari PWA, Capacitor, and Node 20+.
 */
import { AccountError, type AccountKeyBundle, type AesGcmEnvelope, type UnlockedKeyring } from './types';

export const DEFAULT_KDF_ITERATIONS = 100000;
const IV_BYTES = 12;
const enc = new TextEncoder();
const dec = new TextDecoder();

function bs(u: Uint8Array): BufferSource {
  return u as unknown as BufferSource;
}

function subtle(): SubtleCrypto {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (!c || !c.subtle) {
    throw new AccountError({ code: 'CRYPTO_ERROR', message: 'WebCrypto (crypto.subtle) 不可用' });
  }
  return c.subtle;
}

// ============================================================
// 1. Monotonic LWW Clock & Encoding Helpers
// ============================================================

let _lastTsMs = 0;

export function nextMonotonicTimestamp(previousTs?: string): string {
  let now = Date.now();
  if (previousTs) {
    const prevMs = Date.parse(previousTs.includes('T') ? previousTs : previousTs.replace(' ', 'T') + 'Z');
    if (Number.isFinite(prevMs) && prevMs >= now) {
      now = prevMs + 1;
    }
  }
  if (now <= _lastTsMs) now = _lastTsMs + 1;
  _lastTsMs = now;
  const d = new Date(now);
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return (
    `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ` +
    `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}.${pad(d.getUTCMilliseconds(), 3)}`
  );
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  let s = (b64 || '').trim().replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  while (s.length % 4 !== 0) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  for (let off = 0; off < length; off += 65536) {
    globalThis.crypto.getRandomValues(out.subarray(off, Math.min(length, off + 65536)));
  }
  return out;
}

export function randomBase64(length = 32): string {
  return bytesToBase64(randomBytes(length));
}

export function generateUuid(): string {
  const c = globalThis.crypto as Crypto & { randomUUID?: () => string };
  if (typeof c.randomUUID === 'function') return c.randomUUID();
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === 'string' ? enc.encode(data) : data;
  const digest = new Uint8Array(await subtle().digest('SHA-256', bs(bytes)));
  return Array.from(digest, (x) => x.toString(16).padStart(2, '0')).join('');
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

// ============================================================
// 2. Password KDF & Legacy Hash Compatibility
// ============================================================

export async function deriveKeyBytesFromPassword(
  password: string,
  saltB64: string,
  iterations = DEFAULT_KDF_ITERATIONS,
): Promise<Uint8Array> {
  const base = await subtle().importKey('raw', bs(enc.encode(password)), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle().deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: bs(base64ToBytes(saltB64)), iterations },
    base,
    256,
  );
  return new Uint8Array(bits);
}

/** Format: `pbkdf2_sha256$<iterations>$<salt_b64>$<hash_b64>`. */
export async function hashPassword(
  password: string,
  existingSaltB64?: string,
  iterations = DEFAULT_KDF_ITERATIONS,
): Promise<string> {
  const salt = existingSaltB64 || randomBase64(16);
  const key = await deriveKeyBytesFromPassword(password, salt, iterations);
  return `pbkdf2_sha256$${iterations}$${salt}$${bytesToBase64(key)}`;
}

/** Legacy SimpleLedger weak mobile hash (read-only verification so old accounts auto-upgrade on login). */
export function legacyJianzhangMobileHash(password: string): string {
  const input = `jz_salt_v1:${password}`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `msha:${hex1}${hex2}${(input.length >>> 0).toString(16).padStart(8, '0')}`;
}

export function isLegacyPasswordHash(storedHash: string): boolean {
  const s = String(storedHash || '');
  return !s.startsWith('pbkdf2_sha256$') && !s.startsWith('pbkdf2$');
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  try {
    const raw = String(storedHash || '');
    if (!raw) return false;
    if (raw.startsWith('msha:')) {
      return constantTimeEqual(enc.encode(legacyJianzhangMobileHash(password)), enc.encode(raw));
    }
    const parts = raw.split('$');
    if (parts.length !== 4 || (parts[0] !== 'pbkdf2_sha256' && parts[0] !== 'pbkdf2')) return false;
    const iterations = Number.parseInt(parts[1], 10);
    if (!Number.isFinite(iterations) || iterations <= 0) return false;
    const key = await deriveKeyBytesFromPassword(password, parts[2], iterations);
    return constantTimeEqual(key, base64ToBytes(parts[3]));
  } catch {
    return false;
  }
}

/**
 * Deterministic canonical hash of an AuthSnapshot (100% wire-aligned with `simple-sync-kit`).
 */
export async function canonicalAuthSnapshotHash(snapshot: {
  members?: Array<Record<string, unknown>>;
  deleted_members?: Array<Record<string, unknown>>;
}): Promise<string> {
  const members = (snapshot?.members || [])
    .filter((x) => x && (x.username || x.member_uuid))
    .map((x) => [
      String(x.username || '').trim().toLowerCase(),
      String(x.member_uuid || '').trim(),
      String(x.display_name ?? x.name ?? ''),
      String(x.password_hash || ''),
      String(x.kdf_salt || ''),
      String(x.wrapped_umk || ''),
      String(x.public_key || ''),
      String(x.wrapped_private_key || ''),
      String(x.auth_updated_at ?? x.updated_at ?? ''),
      String(x.avatar_color || ''),
    ])
    .sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));

  const deleted = (snapshot?.deleted_members || [])
    .filter((x) => x && (x.username || x.entity_uuid || x.member_uuid))
    .map((x) => [
      String(x.username || '').trim().toLowerCase(),
      String(x.entity_uuid ?? x.member_uuid ?? '').trim(),
      String(x.deleted_at || ''),
    ])
    .sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));

  return sha256Hex(JSON.stringify({ m: members, d: deleted }));
}

// ============================================================
// 3. AES-256-GCM & Key Wrapping
// ============================================================

export async function importAesKeyFromRaw(
  rawKeyBytes: Uint8Array,
  usages: KeyUsage[] = ['encrypt', 'decrypt'],
): Promise<CryptoKey> {
  if (rawKeyBytes.length !== 32) {
    throw new AccountError({ code: 'CRYPTO_ERROR', message: 'AES-256 密钥长度必须为 32 字节' });
  }
  return subtle().importKey('raw', bs(rawKeyBytes), { name: 'AES-GCM' }, false, usages);
}

export async function encryptBytesAesGcm(
  plain: Uint8Array,
  rawKeyBytes: Uint8Array,
  aad?: Uint8Array,
): Promise<AesGcmEnvelope> {
  const key = await importAesKeyFromRaw(rawKeyBytes, ['encrypt']);
  const iv = randomBytes(IV_BYTES);
  const params: AesGcmParams = { name: 'AES-GCM', iv: bs(iv), tagLength: 128 };
  if (aad) params.additionalData = bs(aad);
  const ct = new Uint8Array(await subtle().encrypt(params, key, bs(plain)));
  return { v: 1, alg: 'AES-256-GCM', iv: bytesToBase64(iv), ct: bytesToBase64(ct) };
}

export async function decryptBytesAesGcm(
  env: AesGcmEnvelope,
  rawKeyBytes: Uint8Array,
  aad?: Uint8Array,
): Promise<Uint8Array> {
  const key = await importAesKeyFromRaw(rawKeyBytes, ['decrypt']);
  const params: AesGcmParams = { name: 'AES-GCM', iv: bs(base64ToBytes(env.iv)), tagLength: 128 };
  if (aad) params.additionalData = bs(aad);
  return new Uint8Array(await subtle().decrypt(params, key, bs(base64ToBytes(env.ct))));
}

function encodeEnvelopeString(env: AesGcmEnvelope): string {
  return JSON.stringify(env);
}

function decodeEnvelopeString(raw: string): AesGcmEnvelope {
  const trimmed = String(raw || '').trim();
  if (trimmed.startsWith('{')) {
    return JSON.parse(trimmed) as AesGcmEnvelope;
  }
  // Support compact `iv:ct` legacy representation
  const parts = trimmed.split(':');
  if (parts.length === 2 && parts[0] && parts[1]) {
    return { v: 1, alg: 'AES-256-GCM', iv: parts[0], ct: parts[1] };
  }
  throw new AccountError({ code: 'CRYPTO_ERROR', message: '无效的密钥信封格式' });
}

// ============================================================
// 4. Account Keyring (UMK + RSA-OAEP-2048)
// ============================================================

export async function createAccountKeyBundle(
  password: string,
  iterations = DEFAULT_KDF_ITERATIONS,
): Promise<{ bundle: AccountKeyBundle; umkB64: string; privateKey: CryptoKey; privateKeyPkcs8B64: string }> {
  const kdfSalt = randomBase64(16);
  const kek = await deriveKeyBytesFromPassword(password, kdfSalt, iterations);
  const umkBytes = randomBytes(32);
  const umkB64 = bytesToBase64(umkBytes);

  const keyPair = await subtle().generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['encrypt', 'decrypt'],
  );

  const spki = new Uint8Array(await subtle().exportKey('spki', keyPair.publicKey));
  const pkcs8 = new Uint8Array(await subtle().exportKey('pkcs8', keyPair.privateKey));
  const wrappedUmkEnv = await encryptBytesAesGcm(umkBytes, kek);
  // Wrap PKCS#8 private key with UMK (bit-for-bit compatible with SimpleWell, SimpleLedger & simple-sync-kit):
  // changing password only needs to re-wrap UMK while wrapped_private_key stays valid!
  const wrappedPrivEnv = await encryptBytesAesGcm(pkcs8, umkBytes);

  return {
    bundle: {
      kdf_salt: kdfSalt,
      wrapped_umk: encodeEnvelopeString(wrappedUmkEnv),
      public_key: bytesToBase64(spki),
      wrapped_private_key: encodeEnvelopeString(wrappedPrivEnv),
      kdf_iterations: iterations,
    },
    umkB64,
    privateKey: keyPair.privateKey,
    privateKeyPkcs8B64: bytesToBase64(pkcs8),
  };
}

export async function unlockAccountKeyring(params: {
  accountId: string;
  username: string;
  password: string;
  bundle: AccountKeyBundle;
}): Promise<UnlockedKeyring> {
  const { accountId, username, password, bundle } = params;
  const iterations = bundle.kdf_iterations ?? DEFAULT_KDF_ITERATIONS;
  const kek = await deriveKeyBytesFromPassword(password, bundle.kdf_salt, iterations);
  const umkBytes = await decryptBytesAesGcm(decodeEnvelopeString(bundle.wrapped_umk), kek);
  const umkKey = await importAesKeyFromRaw(umkBytes, ['encrypt', 'decrypt']);

  let privateKey: CryptoKey | undefined;
  let privateKeyPkcs8B64: string | undefined;
  if (bundle.wrapped_private_key) {
    try {
      const env = decodeEnvelopeString(bundle.wrapped_private_key);
      let pkcs8: Uint8Array;
      try {
        // Primary standard: wrapped under UMK (compatible with SimpleWell, SimpleLedger & simple-sync-kit)
        pkcs8 = await decryptBytesAesGcm(env, umkBytes);
      } catch {
        // Fallback: wrapped under KEK
        pkcs8 = await decryptBytesAesGcm(env, kek);
      }
      privateKeyPkcs8B64 = bytesToBase64(pkcs8);
      privateKey = await subtle().importKey('pkcs8', bs(pkcs8), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, [
        'decrypt',
      ]);
    } catch {
      // Allow unlocking UMK even if an older legacy account had no RSA private key yet
    }
  }

  return {
    accountId,
    username,
    umkB64: bytesToBase64(umkBytes),
    umkKey,
    privateKey,
    privateKeyPkcs8B64,
    publicKeyB64: bundle.public_key || undefined,
  };
}

/**
 * Lossless password change: re-wraps BOTH existing UMK AND RSA private key under a new PBKDF2 KEK.
 * Zero business data or shared envelopes need to be re-encrypted!
 */
export async function rewrapKeyringWithNewPassword(
  keyring: UnlockedKeyring,
  newPassword: string,
  iterations = DEFAULT_KDF_ITERATIONS,
): Promise<AccountKeyBundle> {
  const kdfSalt = randomBase64(16);
  const newKek = await deriveKeyBytesFromPassword(newPassword, kdfSalt, iterations);
  const umkBytes = base64ToBytes(keyring.umkB64);
  const wrappedUmk = encodeEnvelopeString(await encryptBytesAesGcm(umkBytes, newKek));

  let publicKey = keyring.publicKeyB64 || '';
  let wrappedPrivateKey = '';
  if (keyring.privateKeyPkcs8B64) {
    wrappedPrivateKey = encodeEnvelopeString(
      await encryptBytesAesGcm(base64ToBytes(keyring.privateKeyPkcs8B64), umkBytes),
    );
  } else {
    const fresh = await subtle().generateKey(
      { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['encrypt', 'decrypt'],
    );
    publicKey = bytesToBase64(new Uint8Array(await subtle().exportKey('spki', fresh.publicKey)));
    const pkcs8 = new Uint8Array(await subtle().exportKey('pkcs8', fresh.privateKey));
    wrappedPrivateKey = encodeEnvelopeString(await encryptBytesAesGcm(pkcs8, umkBytes));
  }

  return {
    kdf_salt: kdfSalt,
    wrapped_umk: wrappedUmk,
    public_key: publicKey,
    wrapped_private_key: wrappedPrivateKey,
    kdf_iterations: iterations,
  };
}

// ============================================================
// 5. Shared Book Key (SMK / LK) RSA-OAEP Key Envelopes
// ============================================================

export function generateSharedBookKeyB64(): string {
  return randomBase64(32);
}

export async function wrapKeyWithRsaPublic(rawKeyB64: string, publicKeySpkiB64: string): Promise<string> {
  const spki = base64ToBytes(publicKeySpkiB64);
  const pub = await subtle().importKey('spki', bs(spki), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
  const wrapped = await subtle().encrypt({ name: 'RSA-OAEP' }, pub, bs(base64ToBytes(rawKeyB64)));
  return bytesToBase64(new Uint8Array(wrapped));
}

export async function unwrapKeyWithRsaPrivate(wrappedB64: string, privateKey: CryptoKey): Promise<string> {
  const raw = await subtle().decrypt({ name: 'RSA-OAEP' }, privateKey, bs(base64ToBytes(wrappedB64)));
  return bytesToBase64(new Uint8Array(raw));
}

export async function wrapSharedBookKeyForMembers(
  sharedKeyB64: string,
  memberPublicKeys: Record<string, string>,
): Promise<Record<string, string>> {
  const envelopes: Record<string, string> = {};
  for (const [rawUsername, pubKey] of Object.entries(memberPublicKeys || {})) {
    const uname = rawUsername.trim().toLowerCase();
    if (!uname || !pubKey) continue;
    envelopes[uname] = await wrapKeyWithRsaPublic(sharedKeyB64, pubKey);
  }
  return envelopes;
}
