'use strict';

// packages/core/src/types.ts
var SIMPLE_ACCOUNT_KIT_VERSION = "1.1.0";
var AccountError = class extends Error {
  code;
  detail;
  constructor(params) {
    super(params.message);
    this.name = "AccountError";
    this.code = params.code;
    this.detail = params.detail;
  }
};

// packages/core/src/crypto.ts
var DEFAULT_KDF_ITERATIONS = 1e5;
var IV_BYTES = 12;
var enc = new TextEncoder();
new TextDecoder();
function bs(u) {
  return u;
}
function subtle() {
  const c = globalThis.crypto;
  if (!c || !c.subtle) {
    throw new AccountError({ code: "CRYPTO_ERROR", message: "WebCrypto (crypto.subtle) \u4E0D\u53EF\u7528" });
  }
  return c.subtle;
}
var _lastTsMs = 0;
function nextMonotonicTimestamp(previousTs) {
  let now = Date.now();
  if (previousTs) {
    const prevMs = Date.parse(previousTs.includes("T") ? previousTs : previousTs.replace(" ", "T") + "Z");
    if (Number.isFinite(prevMs) && prevMs >= now) {
      now = prevMs + 1;
    }
  }
  if (now <= _lastTsMs) now = _lastTsMs + 1;
  _lastTsMs = now;
  const d = new Date(now);
  const pad = (n, len = 2) => String(n).padStart(len, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}.${pad(d.getUTCMilliseconds(), 3)}`;
}
function bytesToBase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 32768) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  }
  return btoa(bin);
}
function base64ToBytes(b64) {
  let s = (b64 || "").trim().replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
  while (s.length % 4 !== 0) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function randomBytes(length) {
  const out = new Uint8Array(length);
  for (let off = 0; off < length; off += 65536) {
    globalThis.crypto.getRandomValues(out.subarray(off, Math.min(length, off + 65536)));
  }
  return out;
}
function randomBase64(length = 32) {
  return bytesToBase64(randomBytes(length));
}
function generateUuid() {
  const c = globalThis.crypto;
  if (typeof c.randomUUID === "function") return c.randomUUID();
  const b = randomBytes(16);
  b[6] = b[6] & 15 | 64;
  b[8] = b[8] & 63 | 128;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
async function sha256Hex(data) {
  const bytes = typeof data === "string" ? enc.encode(data) : data;
  const digest = new Uint8Array(await subtle().digest("SHA-256", bs(bytes)));
  return Array.from(digest, (x) => x.toString(16).padStart(2, "0")).join("");
}
function constantTimeEqual(a, b) {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}
async function deriveKeyBytesFromPassword(password, saltB64, iterations = DEFAULT_KDF_ITERATIONS) {
  const base = await subtle().importKey("raw", bs(enc.encode(password)), "PBKDF2", false, ["deriveBits"]);
  const bits = await subtle().deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: bs(base64ToBytes(saltB64)), iterations },
    base,
    256
  );
  return new Uint8Array(bits);
}
async function hashPassword(password, existingSaltB64, iterations = DEFAULT_KDF_ITERATIONS) {
  const salt = existingSaltB64 || randomBase64(16);
  const key = await deriveKeyBytesFromPassword(password, salt, iterations);
  return `pbkdf2_sha256$${iterations}$${salt}$${bytesToBase64(key)}`;
}
function legacyJianzhangMobileHash(password) {
  const input = `jz_salt_v1:${password}`;
  let h1 = 3735928559 ^ input.length;
  let h2 = 1103547991 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ h1 >>> 16, 2246822507) ^ Math.imul(h2 ^ h2 >>> 13, 3266489909);
  h2 = Math.imul(h2 ^ h2 >>> 16, 2246822507) ^ Math.imul(h1 ^ h1 >>> 13, 3266489909);
  const hex1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const hex2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `msha:${hex1}${hex2}${(input.length >>> 0).toString(16).padStart(8, "0")}`;
}
function isLegacyPasswordHash(storedHash) {
  const s = String(storedHash || "");
  return !s.startsWith("pbkdf2_sha256$") && !s.startsWith("pbkdf2$");
}
async function verifyPassword(password, storedHash) {
  try {
    const raw = String(storedHash || "");
    if (!raw) return false;
    if (raw.startsWith("msha:")) {
      return constantTimeEqual(enc.encode(legacyJianzhangMobileHash(password)), enc.encode(raw));
    }
    const parts = raw.split("$");
    if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256" && parts[0] !== "pbkdf2") return false;
    const iterations = Number.parseInt(parts[1], 10);
    if (!Number.isFinite(iterations) || iterations <= 0) return false;
    const key = await deriveKeyBytesFromPassword(password, parts[2], iterations);
    return constantTimeEqual(key, base64ToBytes(parts[3]));
  } catch {
    return false;
  }
}
async function canonicalAuthSnapshotHash(snapshot) {
  const members = (snapshot?.members || []).filter((x) => x && (x.username || x.member_uuid)).map((x) => [
    String(x.username || "").trim().toLowerCase(),
    String(x.member_uuid || "").trim(),
    String(x.display_name ?? x.name ?? ""),
    String(x.password_hash || ""),
    String(x.kdf_salt || ""),
    String(x.wrapped_umk || ""),
    String(x.public_key || ""),
    String(x.wrapped_private_key || ""),
    String(x.auth_updated_at ?? x.updated_at ?? ""),
    String(x.avatar_color || "")
  ]).sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  const deleted = (snapshot?.deleted_members || []).filter((x) => x && (x.username || x.entity_uuid || x.member_uuid)).map((x) => [
    String(x.username || "").trim().toLowerCase(),
    String(x.entity_uuid ?? x.member_uuid ?? "").trim(),
    String(x.deleted_at || "")
  ]).sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  return sha256Hex(JSON.stringify({ m: members, d: deleted }));
}
async function importAesKeyFromRaw(rawKeyBytes, usages = ["encrypt", "decrypt"]) {
  if (rawKeyBytes.length !== 32) {
    throw new AccountError({ code: "CRYPTO_ERROR", message: "AES-256 \u5BC6\u94A5\u957F\u5EA6\u5FC5\u987B\u4E3A 32 \u5B57\u8282" });
  }
  return subtle().importKey("raw", bs(rawKeyBytes), { name: "AES-GCM" }, false, usages);
}
async function encryptBytesAesGcm(plain, rawKeyBytes, aad) {
  const key = await importAesKeyFromRaw(rawKeyBytes, ["encrypt"]);
  const iv = randomBytes(IV_BYTES);
  const params = { name: "AES-GCM", iv: bs(iv), tagLength: 128 };
  if (aad) params.additionalData = bs(aad);
  const ct = new Uint8Array(await subtle().encrypt(params, key, bs(plain)));
  return { v: 1, alg: "AES-256-GCM", iv: bytesToBase64(iv), ct: bytesToBase64(ct) };
}
async function decryptBytesAesGcm(env, rawKeyBytes, aad) {
  const key = await importAesKeyFromRaw(rawKeyBytes, ["decrypt"]);
  const params = { name: "AES-GCM", iv: bs(base64ToBytes(env.iv)), tagLength: 128 };
  if (aad) params.additionalData = bs(aad);
  return new Uint8Array(await subtle().decrypt(params, key, bs(base64ToBytes(env.ct))));
}
function encodeEnvelopeString(env) {
  return JSON.stringify(env);
}
function decodeEnvelopeString(raw) {
  const trimmed = String(raw || "").trim();
  if (trimmed.startsWith("{")) {
    return JSON.parse(trimmed);
  }
  const parts = trimmed.split(":");
  if (parts.length === 2 && parts[0] && parts[1]) {
    return { v: 1, alg: "AES-256-GCM", iv: parts[0], ct: parts[1] };
  }
  throw new AccountError({ code: "CRYPTO_ERROR", message: "\u65E0\u6548\u7684\u5BC6\u94A5\u4FE1\u5C01\u683C\u5F0F" });
}
async function createAccountKeyBundle(password, iterations = DEFAULT_KDF_ITERATIONS) {
  const kdfSalt = randomBase64(16);
  const kek = await deriveKeyBytesFromPassword(password, kdfSalt, iterations);
  const umkBytes = randomBytes(32);
  const umkB64 = bytesToBase64(umkBytes);
  const keyPair = await subtle().generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256"
    },
    true,
    ["encrypt", "decrypt"]
  );
  const spki = new Uint8Array(await subtle().exportKey("spki", keyPair.publicKey));
  const pkcs8 = new Uint8Array(await subtle().exportKey("pkcs8", keyPair.privateKey));
  const wrappedUmkEnv = await encryptBytesAesGcm(umkBytes, kek);
  const wrappedPrivEnv = await encryptBytesAesGcm(pkcs8, umkBytes);
  return {
    bundle: {
      kdf_salt: kdfSalt,
      wrapped_umk: encodeEnvelopeString(wrappedUmkEnv),
      public_key: bytesToBase64(spki),
      wrapped_private_key: encodeEnvelopeString(wrappedPrivEnv),
      kdf_iterations: iterations
    },
    umkB64,
    privateKey: keyPair.privateKey,
    privateKeyPkcs8B64: bytesToBase64(pkcs8)
  };
}
async function unlockAccountKeyring(params) {
  const { accountId, username, password, bundle } = params;
  const iterations = bundle.kdf_iterations ?? DEFAULT_KDF_ITERATIONS;
  const kek = await deriveKeyBytesFromPassword(password, bundle.kdf_salt, iterations);
  const umkBytes = await decryptBytesAesGcm(decodeEnvelopeString(bundle.wrapped_umk), kek);
  const umkKey = await importAesKeyFromRaw(umkBytes, ["encrypt", "decrypt"]);
  let privateKey;
  let privateKeyPkcs8B64;
  if (bundle.wrapped_private_key) {
    try {
      const env = decodeEnvelopeString(bundle.wrapped_private_key);
      let pkcs8;
      try {
        pkcs8 = await decryptBytesAesGcm(env, umkBytes);
      } catch {
        pkcs8 = await decryptBytesAesGcm(env, kek);
      }
      privateKeyPkcs8B64 = bytesToBase64(pkcs8);
      privateKey = await subtle().importKey("pkcs8", bs(pkcs8), { name: "RSA-OAEP", hash: "SHA-256" }, false, [
        "decrypt"
      ]);
    } catch {
    }
  }
  return {
    accountId,
    username,
    umkB64: bytesToBase64(umkBytes),
    umkKey,
    privateKey,
    privateKeyPkcs8B64,
    publicKeyB64: bundle.public_key || void 0
  };
}
async function rewrapKeyringWithNewPassword(keyring, newPassword, iterations = DEFAULT_KDF_ITERATIONS) {
  const kdfSalt = randomBase64(16);
  const newKek = await deriveKeyBytesFromPassword(newPassword, kdfSalt, iterations);
  const umkBytes = base64ToBytes(keyring.umkB64);
  const wrappedUmk = encodeEnvelopeString(await encryptBytesAesGcm(umkBytes, newKek));
  let publicKey = keyring.publicKeyB64 || "";
  let wrappedPrivateKey = "";
  if (keyring.privateKeyPkcs8B64) {
    wrappedPrivateKey = encodeEnvelopeString(
      await encryptBytesAesGcm(base64ToBytes(keyring.privateKeyPkcs8B64), umkBytes)
    );
  } else {
    const fresh = await subtle().generateKey(
      { name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
      true,
      ["encrypt", "decrypt"]
    );
    publicKey = bytesToBase64(new Uint8Array(await subtle().exportKey("spki", fresh.publicKey)));
    const pkcs8 = new Uint8Array(await subtle().exportKey("pkcs8", fresh.privateKey));
    wrappedPrivateKey = encodeEnvelopeString(await encryptBytesAesGcm(pkcs8, umkBytes));
  }
  return {
    kdf_salt: kdfSalt,
    wrapped_umk: wrappedUmk,
    public_key: publicKey,
    wrapped_private_key: wrappedPrivateKey,
    kdf_iterations: iterations
  };
}
function generateSharedBookKeyB64() {
  return randomBase64(32);
}
async function wrapKeyWithRsaPublic(rawKeyB64, publicKeySpkiB64) {
  const spki = base64ToBytes(publicKeySpkiB64);
  const pub = await subtle().importKey("spki", bs(spki), { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]);
  const wrapped = await subtle().encrypt({ name: "RSA-OAEP" }, pub, bs(base64ToBytes(rawKeyB64)));
  return bytesToBase64(new Uint8Array(wrapped));
}
async function unwrapKeyWithRsaPrivate(wrappedB64, privateKey) {
  const raw = await subtle().decrypt({ name: "RSA-OAEP" }, privateKey, bs(base64ToBytes(wrappedB64)));
  return bytesToBase64(new Uint8Array(raw));
}
async function wrapSharedBookKeyForMembers(sharedKeyB64, memberPublicKeys) {
  const envelopes = {};
  for (const [rawUsername, pubKey] of Object.entries(memberPublicKeys || {})) {
    const uname = rawUsername.trim().toLowerCase();
    if (!uname || !pubKey) continue;
    envelopes[uname] = await wrapKeyWithRsaPublic(sharedKeyB64, pubKey);
  }
  return envelopes;
}

// packages/core/src/rbac.ts
function isSystemAdmin(account) {
  if (!account) return false;
  return account.system_role === "admin" || account.is_default === true || account.username.trim().toLowerCase() === "admin";
}
function getEffectiveBookRole(actorAccountId, book, grants) {
  if (!actorAccountId || !book || book.is_archived) return null;
  if (book.owner_account_id === actorAccountId) return "owner";
  if (book.visibility !== "shared") return null;
  const hit = grants.find((g) => g.book_id === book.id && g.account_id === actorAccountId);
  if (!hit) return null;
  return hit.role === "owner" ? "editor" : hit.role;
}
function canViewBook(actorAccountId, book, grants) {
  return getEffectiveBookRole(actorAccountId, book, grants) !== null;
}
function canEditBook(actorAccountId, book, grants) {
  const role = getEffectiveBookRole(actorAccountId, book, grants);
  return role === "owner" || role === "editor";
}
function canManageBookMetadata(actorAccountId, book, grants) {
  return getEffectiveBookRole(actorAccountId, book, grants) === "owner";
}
function canManageBookSharing(actorAccountId, book, grants) {
  return getEffectiveBookRole(actorAccountId, book, grants) === "owner";
}
function canTransferBookOwnership(actor, book, grants, options = {}) {
  if (!actor || !book || book.is_archived) return false;
  if (getEffectiveBookRole(actor.id, book, grants) === "owner") return true;
  if (options.allowAdminOverride && isSystemAdmin(actor)) return true;
  return false;
}
function canDeleteBook(actorAccountId, book, grants) {
  if (!book || book.is_default) return false;
  return getEffectiveBookRole(actorAccountId, book, grants) === "owner";
}
function canMigrateRecords(params) {
  const { actor, sourceBook, sourceGrants, targetBook, targetGrants, allowAdminOverride } = params;
  if (!actor || !sourceBook || !targetBook || sourceBook.is_archived || targetBook.is_archived) return false;
  if (allowAdminOverride && isSystemAdmin(actor)) return true;
  return canEditBook(actor.id, sourceBook, sourceGrants) && canEditBook(actor.id, targetBook, targetGrants);
}
function assertAuthenticated(account) {
  if (!account) {
    throw new AccountError({ code: "UNAUTHENTICATED", message: "\u8BF7\u5148\u767B\u5F55\u8D26\u53F7\u540E\u518D\u6267\u884C\u6B64\u64CD\u4F5C" });
  }
  return account;
}
function assertSystemAdmin(account) {
  const authed = assertAuthenticated(account);
  if (!isSystemAdmin(authed)) {
    throw new AccountError({ code: "FORBIDDEN", message: "\u4EC5\u7BA1\u7406\u5458\uFF08admin\uFF09\u8D26\u53F7\u53EF\u6267\u884C\u6B64\u64CD\u4F5C" });
  }
  return authed;
}
function assertCanEditBook(actorAccountId, book, grants) {
  if (!actorAccountId) {
    throw new AccountError({ code: "UNAUTHENTICATED", message: "\u8BF7\u5148\u767B\u5F55" });
  }
  if (!book || book.is_archived) {
    throw new AccountError({ code: "NOT_FOUND", message: "\u76EE\u6807\u8D26\u672C\u4E0D\u5B58\u5728\u6216\u5DF2\u5F52\u6863" });
  }
  if (!canEditBook(actorAccountId, book, grants)) {
    throw new AccountError({ code: "FORBIDDEN", message: `\u60A8\u5BF9\u8D26\u672C\u300C${book.name}\u300D\u6CA1\u6709\u7F16\u8F91\u6743\u9650` });
  }
}
function assertCanManageBookSharing(actorAccountId, book, grants) {
  if (!actorAccountId) {
    throw new AccountError({ code: "UNAUTHENTICATED", message: "\u8BF7\u5148\u767B\u5F55" });
  }
  if (!book || book.is_archived) {
    throw new AccountError({ code: "NOT_FOUND", message: "\u8D26\u672C\u4E0D\u5B58\u5728\u6216\u5DF2\u5F52\u6863" });
  }
  if (!canManageBookSharing(actorAccountId, book, grants)) {
    throw new AccountError({ code: "FORBIDDEN", message: "\u4EC5\u8D26\u672C\u6240\u6709\u8005\u53EF\u4EE5\u8BBE\u7F6E\u5206\u4EAB\u4E0E\u6210\u5458\u6743\u9650" });
  }
}
function assertCanTransferBookOwnership(actor, book, grants, options = {}) {
  const authed = assertAuthenticated(actor);
  if (!book || book.is_archived) {
    throw new AccountError({ code: "NOT_FOUND", message: "\u8D26\u672C\u4E0D\u5B58\u5728\u6216\u5DF2\u5F52\u6863" });
  }
  if (!canTransferBookOwnership(authed, book, grants, options)) {
    throw new AccountError({
      code: "FORBIDDEN",
      message: options.allowAdminOverride ? "\u4EC5\u8D26\u672C\u6240\u6709\u8005\u6216\u7BA1\u7406\u5458\u53EF\u4EE5\u8F6C\u79FB\u8D26\u672C\u6240\u6709\u6743" : "\u4EC5\u5F53\u524D\u8D26\u672C\u6240\u6709\u8005\u53EF\u4EE5\u8F6C\u79FB\u8D26\u672C\u6240\u6709\u6743"
    });
  }
}

// packages/core/src/memoryStores.ts
var MemoryAccountStore = class {
  accounts = /* @__PURE__ */ new Map();
  tombstones = /* @__PURE__ */ new Map();
  kv = /* @__PURE__ */ new Map();
  listAccounts() {
    return [...this.accounts.values()].map((a) => ({ ...a }));
  }
  findAccountById(id) {
    const a = this.accounts.get(id);
    return a ? { ...a } : null;
  }
  findAccountByUsername(username) {
    const needle = username.trim().toLowerCase();
    for (const a of this.accounts.values()) {
      if (a.username.trim().toLowerCase() === needle) return { ...a };
    }
    return null;
  }
  findAccountByUuid(uuid) {
    for (const a of this.accounts.values()) {
      if (a.member_uuid === uuid) return { ...a };
    }
    return null;
  }
  insertAccount(account) {
    this.accounts.set(account.id, { ...account });
  }
  updateAccount(id, patch) {
    const cur = this.accounts.get(id);
    if (!cur) return;
    this.accounts.set(id, { ...cur, ...patch });
  }
  deleteAccount(id) {
    this.accounts.delete(id);
  }
  listDeletedTombstones() {
    return [...this.tombstones.values()].map((t) => ({ ...t }));
  }
  upsertDeletedTombstone(tombstone) {
    const key = tombstone.username.trim().toLowerCase() || tombstone.member_uuid || "";
    if (!key) return;
    const prev = this.tombstones.get(key);
    if (!prev || tombstone.deleted_at > prev.deleted_at) {
      this.tombstones.set(key, { ...tombstone });
    }
  }
  removeDeletedTombstone(username, memberUuid) {
    const key = username.trim().toLowerCase();
    if (key) this.tombstones.delete(key);
    if (memberUuid) {
      for (const [k, v] of this.tombstones.entries()) {
        if (v.member_uuid === memberUuid) this.tombstones.delete(k);
      }
    }
  }
  getKv(key) {
    return this.kv.get(key) ?? null;
  }
  setKv(key, value) {
    this.kv.set(key, value);
  }
  clearAll() {
    this.accounts.clear();
    this.tombstones.clear();
    this.kv.clear();
  }
};
var MemoryBookStore = class {
  books = /* @__PURE__ */ new Map();
  grants = /* @__PURE__ */ new Map();
  recordTombstones = /* @__PURE__ */ new Map();
  aclByUser = /* @__PURE__ */ new Map();
  archivedTs = {};
  uuidAliases = {};
  listBooks(options = {}) {
    const out = [];
    for (const b of this.books.values()) {
      if (!options.includeArchived && b.is_archived) continue;
      out.push({ ...b, meta: b.meta ? { ...b.meta } : void 0 });
    }
    return out;
  }
  findBookById(id) {
    const b = this.books.get(id);
    return b ? { ...b, meta: b.meta ? { ...b.meta } : void 0 } : null;
  }
  findBookByUuid(uuid, includeArchived = false) {
    for (const b of this.books.values()) {
      if (b.book_uuid === uuid && (includeArchived || !b.is_archived)) {
        return { ...b, meta: b.meta ? { ...b.meta } : void 0 };
      }
    }
    return null;
  }
  insertBook(book) {
    this.books.set(book.id, { ...book, meta: book.meta ? { ...book.meta } : void 0 });
  }
  updateBook(id, patch) {
    const cur = this.books.get(id);
    if (!cur) return;
    this.books.set(id, { ...cur, ...patch });
  }
  listBookGrants(bookId) {
    return (this.grants.get(bookId) ?? []).map((g) => ({ ...g }));
  }
  listGrantsForAccount(accountId) {
    const out = [];
    for (const list of this.grants.values()) {
      for (const g of list) {
        if (g.account_id === accountId) out.push({ ...g });
      }
    }
    return out;
  }
  replaceBookGrants(bookId, grants) {
    this.grants.set(
      bookId,
      grants.map((g) => ({ ...g }))
    );
  }
  upsertBookGrant(grant) {
    const list = this.grants.get(grant.book_id) ?? [];
    const idx = list.findIndex((g) => g.account_id === grant.account_id);
    if (idx >= 0) list[idx] = { ...grant };
    else list.push({ ...grant });
    this.grants.set(grant.book_id, list);
  }
  removeBookGrant(bookId, accountId) {
    const list = this.grants.get(bookId);
    if (!list) return;
    this.grants.set(
      bookId,
      list.filter((g) => g.account_id !== accountId)
    );
  }
  removeAllGrantsForAccount(accountId) {
    for (const [bookId, list] of this.grants.entries()) {
      this.grants.set(
        bookId,
        list.filter((g) => g.account_id !== accountId)
      );
    }
  }
  upsertRecordTombstone(tombstone) {
    let map = this.recordTombstones.get(tombstone.book_id);
    if (!map) {
      map = /* @__PURE__ */ new Map();
      this.recordTombstones.set(tombstone.book_id, map);
    }
    const prev = map.get(tombstone.record_key);
    if (!prev || tombstone.deleted_at > prev.deleted_at) {
      map.set(tombstone.record_key, { ...tombstone });
    }
  }
  removeRecordTombstone(bookId, recordKey) {
    this.recordTombstones.get(bookId)?.delete(recordKey);
  }
  listRecordTombstones(bookId) {
    const map = this.recordTombstones.get(bookId);
    return map ? [...map.values()].map((t) => ({ ...t })) : [];
  }
  getAclState(username) {
    const k = username.trim().toLowerCase();
    return { ...this.aclByUser.get(k) ?? {} };
  }
  setAclState(username, state) {
    this.aclByUser.set(username.trim().toLowerCase(), { ...state });
  }
  getArchivedTimestamps() {
    return { ...this.archivedTs };
  }
  setArchivedTimestamps(map) {
    this.archivedTs = { ...map };
  }
  getUuidAliases() {
    return { ...this.uuidAliases };
  }
  setUuidAliases(map) {
    this.uuidAliases = { ...map };
  }
  clearAll() {
    this.books.clear();
    this.grants.clear();
    this.recordTombstones.clear();
    this.aclByUser.clear();
    this.archivedTs = {};
    this.uuidAliases = {};
  }
};

// packages/core/src/accountManager.ts
function toPublicAccountProfile(a) {
  return {
    id: a.id,
    member_uuid: a.member_uuid,
    username: a.username,
    display_name: a.display_name,
    avatar_color: a.avatar_color,
    system_role: a.system_role,
    is_default: a.is_default,
    public_key: a.public_key,
    auth_updated_at: a.auth_updated_at,
    created_at: a.created_at
  };
}
var AccountManager = class {
  store;
  bookStore;
  onPrePasswordResetBackup;
  onAccountCreated;
  minPasswordLength;
  currentAccountId = null;
  unlockedKeyring = null;
  constructor(options) {
    this.store = options.store;
    this.bookStore = options.bookStore;
    this.onPrePasswordResetBackup = options.onPrePasswordResetBackup;
    this.onAccountCreated = options.onAccountCreated;
    this.minPasswordLength = options.minPasswordLength ?? 6;
  }
  // ============================================================
  // Session & Inspection
  // ============================================================
  getCurrentAccount() {
    if (!this.currentAccountId) return null;
    return this.store.findAccountById(this.currentAccountId);
  }
  getCurrentPublicProfile() {
    const cur = this.getCurrentAccount();
    return cur ? toPublicAccountProfile(cur) : null;
  }
  getCurrentAccountId() {
    return this.currentAccountId;
  }
  getCurrentUsername() {
    return this.getCurrentAccount()?.username ?? null;
  }
  getUnlockedKeyring() {
    return this.unlockedKeyring;
  }
  isCurrentAccountAdmin() {
    return isSystemAdmin(this.getCurrentAccount());
  }
  listAccounts() {
    return this.store.listAccounts().map(toPublicAccountProfile);
  }
  listAccountRecords() {
    return this.store.listAccounts();
  }
  /** Idempotently bootstrap a default administrator account on a brand-new installation. */
  async ensureDefaultAdmin(params = {}) {
    const existing = this.store.listAccounts();
    const found = existing.find((a) => isSystemAdmin(a));
    if (found) return found;
    return this.createAccountInternal({
      username: params.username ?? "admin",
      password: params.password ?? "123456",
      display_name: params.display_name ?? "\u7BA1\u7406\u5458",
      avatar_color: params.avatar_color ?? "#0D9488",
      system_role: "admin",
      is_default: true
    });
  }
  // ============================================================
  // Authentication (Register / Login / Logout / Change Password)
  // ============================================================
  async register(input) {
    const created = await this.createAccountInternal(input);
    if (input.auto_login !== false) {
      const keyring = await unlockAccountKeyring({
        accountId: created.id,
        username: created.username,
        password: input.password,
        bundle: {
          kdf_salt: created.kdf_salt,
          wrapped_umk: created.wrapped_umk,
          public_key: created.public_key,
          wrapped_private_key: created.wrapped_private_key
        }
      });
      this.currentAccountId = created.id;
      this.unlockedKeyring = keyring;
      return { account: toPublicAccountProfile(created), keyring };
    }
    return { account: toPublicAccountProfile(created) };
  }
  async login(usernameOrDisplayName, password) {
    const needle = String(usernameOrDisplayName || "").trim();
    if (!needle) {
      throw new AccountError({ code: "VALIDATION_ERROR", message: "\u8BF7\u8F93\u5165\u767B\u5F55\u8D26\u53F7" });
    }
    let record = this.store.findAccountByUsername(needle);
    if (!record) {
      record = this.store.listAccounts().find((a) => a.display_name.trim().toLowerCase() === needle.toLowerCase()) ?? null;
    }
    if (!record) {
      throw new AccountError({
        code: "INVALID_CREDENTIALS",
        message: `\u8D26\u53F7\u300C${needle}\u300D\u4E0D\u5B58\u5728\uFF08\u5982\u5728\u5176\u4ED6\u8BBE\u5907\u65B0\u5EFA\uFF0C\u8BF7\u5148\u4ECE\u4E91\u7AEF\u62C9\u53D6\u8D26\u53F7\uFF09`
      });
    }
    const ok = await verifyPassword(password, record.password_hash);
    if (!ok) {
      throw new AccountError({ code: "INVALID_CREDENTIALS", message: "\u5BC6\u7801\u9519\u8BEF\uFF0C\u8BF7\u91CD\u65B0\u8F93\u5165" });
    }
    let upgradedLegacyHash = false;
    let effectiveRecord = record;
    const needsHashUpgrade = isLegacyPasswordHash(record.password_hash);
    const needsKeyBundle = !record.kdf_salt || !record.wrapped_umk;
    if (needsHashUpgrade || needsKeyBundle) {
      const ts = nextMonotonicTimestamp(record.auth_updated_at);
      const nextHash = needsHashUpgrade ? await hashPassword(password) : record.password_hash;
      const patch = {
        password_hash: nextHash,
        auth_updated_at: ts
      };
      if (needsKeyBundle) {
        const created = await createAccountKeyBundle(password);
        patch.kdf_salt = created.bundle.kdf_salt;
        patch.wrapped_umk = created.bundle.wrapped_umk;
        patch.public_key = created.bundle.public_key;
        patch.wrapped_private_key = created.bundle.wrapped_private_key;
      }
      this.store.updateAccount(record.id, patch);
      effectiveRecord = this.store.findAccountById(record.id) ?? { ...record, ...patch };
      upgradedLegacyHash = needsHashUpgrade;
      await this.store.persist?.();
    }
    const keyring = await unlockAccountKeyring({
      accountId: effectiveRecord.id,
      username: effectiveRecord.username,
      password,
      bundle: {
        kdf_salt: effectiveRecord.kdf_salt,
        wrapped_umk: effectiveRecord.wrapped_umk,
        public_key: effectiveRecord.public_key,
        wrapped_private_key: effectiveRecord.wrapped_private_key
      }
    });
    this.currentAccountId = effectiveRecord.id;
    this.unlockedKeyring = keyring;
    return {
      account: toPublicAccountProfile(effectiveRecord),
      keyring,
      upgradedLegacyHash
    };
  }
  logout() {
    this.currentAccountId = null;
    this.unlockedKeyring = null;
  }
  /** Change own password with lossless UMK & RSA private key re-wrapping (zero data re-encryption). */
  async changePassword(oldPassword, newPassword) {
    const cur = assertAuthenticated(this.getCurrentAccount());
    this.validatePassword(newPassword);
    const ok = await verifyPassword(oldPassword, cur.password_hash);
    if (!ok) {
      throw new AccountError({ code: "INVALID_CREDENTIALS", message: "\u539F\u5BC6\u7801\u4E0D\u6B63\u786E" });
    }
    const keyring = this.unlockedKeyring && this.unlockedKeyring.accountId === cur.id ? this.unlockedKeyring : await unlockAccountKeyring({
      accountId: cur.id,
      username: cur.username,
      password: oldPassword,
      bundle: {
        kdf_salt: cur.kdf_salt,
        wrapped_umk: cur.wrapped_umk,
        public_key: cur.public_key,
        wrapped_private_key: cur.wrapped_private_key
      }
    });
    const nextHash = await hashPassword(newPassword);
    const rewrapped = await rewrapKeyringWithNewPassword(keyring, newPassword);
    const ts = nextMonotonicTimestamp(cur.auth_updated_at);
    this.store.updateAccount(cur.id, {
      password_hash: nextHash,
      kdf_salt: rewrapped.kdf_salt,
      wrapped_umk: rewrapped.wrapped_umk,
      public_key: rewrapped.public_key,
      wrapped_private_key: rewrapped.wrapped_private_key,
      auth_updated_at: ts
    });
    await this.store.persist?.();
    const updated = this.store.findAccountById(cur.id);
    this.unlockedKeyring = {
      ...keyring,
      publicKeyB64: updated.public_key || keyring.publicKeyB64
    };
    return toPublicAccountProfile(updated);
  }
  /** Commercial compliance: self-service in-app account deletion with tombstone propagation. */
  async deleteSelfAccount(confirmPassword) {
    const cur = assertAuthenticated(this.getCurrentAccount());
    if (cur.is_default || cur.username.trim().toLowerCase() === "admin") {
      throw new AccountError({ code: "CANNOT_DELETE_DEFAULT", message: "\u9ED8\u8BA4\u7BA1\u7406\u5458\u8D26\u53F7\u4E0D\u53EF\u6CE8\u9500\u5220\u9664" });
    }
    const ok = await verifyPassword(confirmPassword, cur.password_hash);
    if (!ok) {
      throw new AccountError({ code: "INVALID_CREDENTIALS", message: "\u5BC6\u7801\u9A8C\u8BC1\u5931\u8D25\uFF0C\u65E0\u6CD5\u6CE8\u9500\u8D26\u53F7" });
    }
    const deletedAt = await this.removeAccountWithTombstone(cur);
    this.logout();
    return { deleted_username: cur.username, deleted_at: deletedAt };
  }
  // ============================================================
  // Admin All-Accounts Management Console
  // ============================================================
  async adminCreateAccount(input) {
    assertSystemAdmin(this.getCurrentAccount());
    const created = await this.createAccountInternal({
      username: input.username,
      password: input.password,
      display_name: input.display_name,
      avatar_color: input.avatar_color,
      system_role: input.system_role ?? "member",
      is_default: false
    });
    return toPublicAccountProfile(created);
  }
  async adminUpdateAccount(input) {
    const actor = assertSystemAdmin(this.getCurrentAccount());
    const target = this.store.findAccountById(input.account_id);
    if (!target) {
      throw new AccountError({ code: "NOT_FOUND", message: "\u76EE\u6807\u8D26\u53F7\u4E0D\u5B58\u5728" });
    }
    const nextUsername = input.username != null ? input.username.trim() : target.username;
    if (nextUsername.length < 2) {
      throw new AccountError({ code: "VALIDATION_ERROR", message: "\u767B\u5F55\u8D26\u53F7\u81F3\u5C11\u9700\u8981 2 \u4E2A\u5B57\u7B26" });
    }
    if (target.is_default && nextUsername.toLowerCase() !== target.username.toLowerCase()) {
      throw new AccountError({ code: "FORBIDDEN", message: "\u9ED8\u8BA4\u7BA1\u7406\u5458\u8D26\u53F7\u540D\u4E0D\u53EF\u4FEE\u6539" });
    }
    if (nextUsername.toLowerCase() !== target.username.toLowerCase()) {
      const dup = this.store.findAccountByUsername(nextUsername);
      if (dup && dup.id !== target.id) {
        throw new AccountError({ code: "CONFLICT", message: `\u8D26\u53F7\u540D\u300C${nextUsername}\u300D\u5DF2\u88AB\u5360\u7528` });
      }
    }
    const nextDisplay = input.display_name != null ? input.display_name.trim() || nextUsername : target.display_name;
    const nextColor = input.avatar_color || target.avatar_color;
    const nextRole = target.is_default ? "admin" : input.system_role ?? target.system_role;
    const ts = nextMonotonicTimestamp(target.auth_updated_at);
    const patch = {
      username: nextUsername,
      display_name: nextDisplay,
      avatar_color: nextColor,
      system_role: nextRole,
      auth_updated_at: ts
    };
    let backupFile;
    if (input.new_password && input.new_password.length > 0) {
      this.validatePassword(input.new_password);
      backupFile = await this.onPrePasswordResetBackup?.(target.username);
      patch.password_hash = await hashPassword(input.new_password);
      if (target.id === actor.id && this.unlockedKeyring?.accountId === target.id) {
        const rewrapped = await rewrapKeyringWithNewPassword(this.unlockedKeyring, input.new_password);
        patch.kdf_salt = rewrapped.kdf_salt;
        patch.wrapped_umk = rewrapped.wrapped_umk;
        patch.public_key = rewrapped.public_key;
        patch.wrapped_private_key = rewrapped.wrapped_private_key;
      } else {
        const fresh = await createAccountKeyBundle(input.new_password);
        patch.kdf_salt = fresh.bundle.kdf_salt;
        patch.wrapped_umk = fresh.bundle.wrapped_umk;
        patch.public_key = fresh.bundle.public_key;
        patch.wrapped_private_key = fresh.bundle.wrapped_private_key;
      }
    }
    this.store.updateAccount(target.id, patch);
    await this.store.persist?.();
    const updated = this.store.findAccountById(target.id);
    return { account: toPublicAccountProfile(updated), backup_file: backupFile };
  }
  async adminDeleteAccount(accountId) {
    const actor = assertSystemAdmin(this.getCurrentAccount());
    const target = this.store.findAccountById(accountId);
    if (!target) {
      throw new AccountError({ code: "NOT_FOUND", message: "\u76EE\u6807\u8D26\u53F7\u4E0D\u5B58\u5728" });
    }
    if (target.is_default || target.username.trim().toLowerCase() === "admin" || target.id === actor.id) {
      throw new AccountError({ code: "CANNOT_DELETE_DEFAULT", message: "\u4E0D\u53EF\u5220\u9664\u9ED8\u8BA4\u7BA1\u7406\u5458\u8D26\u53F7\u6216\u5F53\u524D\u767B\u5F55\u8D26\u53F7" });
    }
    const deletedAt = await this.removeAccountWithTombstone(target);
    return { deleted_username: target.username, deleted_at: deletedAt };
  }
  // ============================================================
  // Login-Screen Dual-Mode Local Password Reset
  // ============================================================
  async resetLocalPassword(input) {
    const uname = String(input.username || "").trim();
    if (!uname) {
      throw new AccountError({ code: "VALIDATION_ERROR", message: "\u8BF7\u9009\u62E9\u6216\u8F93\u5165\u8981\u91CD\u7F6E\u5BC6\u7801\u7684\u8D26\u53F7" });
    }
    this.validatePassword(input.new_password);
    const target = this.store.findAccountByUsername(uname);
    if (!target) {
      throw new AccountError({ code: "NOT_FOUND", message: `\u672C\u673A\u4E0D\u5B58\u5728\u8D26\u53F7\u300C${uname}\u300D` });
    }
    if (input.mode === "admin_auth") {
      const admin = this.store.listAccounts().find((a) => isSystemAdmin(a));
      if (!admin) {
        throw new AccountError({ code: "NOT_FOUND", message: "\u672A\u627E\u5230\u672C\u673A\u7BA1\u7406\u5458\u8D26\u53F7\uFF0C\u8BF7\u6539\u7528\u672C\u673A\u7D27\u6025\u91CD\u7F6E" });
      }
      const ok = await verifyPassword(input.admin_password || "", admin.password_hash);
      if (!ok) {
        throw new AccountError({ code: "INVALID_CREDENTIALS", message: "\u7BA1\u7406\u5458\u5BC6\u7801\u4E0D\u6B63\u786E\uFF0C\u8BF7\u91CD\u8BD5\u6216\u6539\u7528\u672C\u673A\u7D27\u6025\u91CD\u7F6E" });
      }
    } else {
      const phrase = String(input.confirm_phrase || "").trim();
      if (phrase.toUpperCase() !== "RESET" && phrase.toLowerCase() !== target.username.toLowerCase()) {
        throw new AccountError({
          code: "VALIDATION_ERROR",
          message: `\u672C\u673A\u7D27\u6025\u91CD\u7F6E\u9700\u8F93\u5165\u786E\u8BA4\u53E3\u4EE4 RESET \u6216\u8D26\u53F7\u540D\u300C${target.username}\u300D`
        });
      }
    }
    const backupFile = await this.onPrePasswordResetBackup?.(target.username);
    const ts = nextMonotonicTimestamp(target.auth_updated_at);
    const nextHash = await hashPassword(input.new_password);
    const fresh = await createAccountKeyBundle(input.new_password);
    this.store.updateAccount(target.id, {
      password_hash: nextHash,
      kdf_salt: fresh.bundle.kdf_salt,
      wrapped_umk: fresh.bundle.wrapped_umk,
      public_key: fresh.bundle.public_key,
      wrapped_private_key: fresh.bundle.wrapped_private_key,
      auth_updated_at: ts
    });
    if (this.currentAccountId === target.id) {
      this.logout();
    }
    await this.store.persist?.();
    return {
      account: toPublicAccountProfile(this.store.findAccountById(target.id)),
      backup_file: backupFile
    };
  }
  /**
   * Clean cross-platform local factory reset ("本机初始化"):
   * Wipes local accounts, tombstones, books, grants, ACL state, and logs out cleanly so
   * desktop/mobile/PWA devices can re-pair or pull fresh cloud accounts after a broken setup or 401 loop.
   */
  async resetLocalState(options) {
    const phrase = String(options?.confirmPhrase || "").trim();
    if (phrase.toUpperCase() !== "RESET" && phrase !== "\u521D\u59CB\u5316") {
      throw new AccountError({
        code: "VALIDATION_ERROR",
        message: "\u672C\u673A\u521D\u59CB\u5316\u9700\u8F93\u5165\u786E\u8BA4\u53E3\u4EE4 RESET \u6216 \u521D\u59CB\u5316"
      });
    }
    await options.onBeforeReset?.();
    const clearedAccounts = this.store.listAccounts().length;
    const clearedBooks = this.bookStore ? this.bookStore.listBooks({ includeArchived: true }).length : 0;
    if (this.store.clearAll) {
      this.store.clearAll();
    } else {
      for (const acc of this.store.listAccounts()) {
        this.store.deleteAccount(acc.id);
      }
      for (const t of this.store.listDeletedTombstones()) {
        this.store.removeDeletedTombstone(t.username, t.member_uuid);
      }
    }
    if (this.bookStore) {
      if (this.bookStore.clearAll) {
        this.bookStore.clearAll();
      } else {
        for (const b of this.bookStore.listBooks({ includeArchived: true })) {
          this.bookStore.replaceBookGrants(b.id, []);
          this.bookStore.updateBook(b.id, { is_archived: true, pending_push: false });
        }
        this.bookStore.setArchivedTimestamps({});
        this.bookStore.setUuidAliases({});
      }
    }
    this.logout();
    await this.store.persist?.();
    await this.bookStore?.persist?.();
    await options.onAfterReset?.();
    return {
      cleared_accounts: clearedAccounts,
      cleared_books: clearedBooks,
      reset_at: nextMonotonicTimestamp()
    };
  }
  // ============================================================
  // Cross-Device Auth Snapshot Export & Convergence (simple-sync-kit compatible)
  // ============================================================
  exportAuthSnapshot() {
    const accounts = this.store.listAccounts();
    const deleted = this.store.listDeletedTombstones();
    let latest = "";
    const members = accounts.map((a) => {
      if (a.auth_updated_at > latest) latest = a.auth_updated_at;
      return {
        member_uuid: a.member_uuid,
        username: a.username,
        display_name: a.display_name,
        name: a.display_name,
        avatar_color: a.avatar_color,
        system_role: a.system_role,
        is_default: a.is_default ? 1 : 0,
        password_hash: a.password_hash,
        kdf_salt: a.kdf_salt,
        wrapped_umk: a.wrapped_umk,
        public_key: a.public_key,
        wrapped_private_key: a.wrapped_private_key,
        auth_updated_at: a.auth_updated_at,
        created_at: a.created_at
      };
    });
    const deletedMembers = deleted.map((d) => {
      if (d.deleted_at > latest) latest = d.deleted_at;
      return {
        username: d.username,
        member_uuid: d.member_uuid || "",
        entity_uuid: d.member_uuid || "",
        deleted_at: d.deleted_at
      };
    });
    return {
      schema: "simple_sync_auth_v2",
      updated_at: latest || (/* @__PURE__ */ new Date()).toISOString(),
      members,
      deleted_members: deletedMembers
    };
  }
  async mergeAuthSnapshot(remote) {
    const res = {
      merged: 0,
      added: 0,
      updated: 0,
      deleted: 0,
      activeKeyBundleChanged: false,
      activeAccountDeleted: false
    };
    if (!remote || typeof remote !== "object") return res;
    const deletedMap = /* @__PURE__ */ new Map();
    for (const d of this.store.listDeletedTombstones()) {
      if (d.username) deletedMap.set(d.username.trim().toLowerCase(), d.deleted_at);
      if (d.member_uuid) deletedMap.set(`uuid:${d.member_uuid}`, d.deleted_at);
    }
    for (const rd of remote.deleted_members || []) {
      const uname = String(rd?.username || "").trim().toLowerCase();
      const muuid = String(rd?.member_uuid ?? rd?.entity_uuid ?? "").trim();
      const delAt = String(rd?.deleted_at || "").trim();
      if (!delAt || !uname && !muuid) continue;
      this.store.upsertDeletedTombstone({ username: uname, member_uuid: muuid || void 0, deleted_at: delAt });
      if (uname && delAt > (deletedMap.get(uname) || "")) deletedMap.set(uname, delAt);
      if (muuid && delAt > (deletedMap.get(`uuid:${muuid}`) || "")) deletedMap.set(`uuid:${muuid}`, delAt);
      const local = (muuid ? this.store.findAccountByUuid(muuid) : null) ?? (uname ? this.store.findAccountByUsername(uname) : null);
      if (local && !local.is_default && local.username.toLowerCase() !== "admin" && delAt >= local.auth_updated_at) {
        this.store.deleteAccount(local.id);
        this.bookStore?.removeAllGrantsForAccount(local.id);
        if (this.currentAccountId === local.id) {
          this.logout();
          res.activeAccountDeleted = true;
        }
        res.deleted++;
        res.merged++;
      }
    }
    for (const rm of remote.members || []) {
      const uname = String(rm?.username || "").trim();
      const unameLower = uname.toLowerCase();
      const muuid = String(rm?.member_uuid || "").trim();
      const rTs = String(rm?.auth_updated_at ?? rm?.updated_at ?? "").trim();
      if (!uname) continue;
      const tombTs = Math.max(
        0,
        Date.parse((deletedMap.get(unameLower) || "").replace(" ", "T")) || 0,
        Date.parse((muuid ? deletedMap.get(`uuid:${muuid}`) || "" : "").replace(" ", "T")) || 0
      );
      const rMs = Date.parse(rTs.replace(" ", "T")) || 0;
      const tombStr = (deletedMap.get(unameLower) || "") > (muuid ? deletedMap.get(`uuid:${muuid}`) || "" : "") ? deletedMap.get(unameLower) || "" : muuid ? deletedMap.get(`uuid:${muuid}`) || "" : "";
      if (tombStr && (!rTs || rTs <= tombStr) && tombTs >= rMs) {
        continue;
      }
      if (tombStr && rTs > tombStr) {
        this.store.removeDeletedTombstone(unameLower, muuid || void 0);
      }
      const local = (muuid ? this.store.findAccountByUuid(muuid) : null) ?? this.store.findAccountByUsername(uname);
      const displayName = String(rm.display_name ?? rm.name ?? uname).trim() || uname;
      const avatarColor = String(rm.avatar_color || "#0EA5E9");
      const systemRole = rm.system_role === "admin" || Number(rm.is_default) === 1 || unameLower === "admin" ? "admin" : "member";
      const isDefault = Number(rm.is_default) === 1 || unameLower === "admin";
      const passwordHash = String(rm.password_hash || "");
      const kdfSalt = String(rm.kdf_salt || "");
      const wrappedUmk = String(rm.wrapped_umk || "");
      const publicKey = String(rm.public_key || "");
      const wrappedPriv = String(rm.wrapped_private_key || "");
      if (!local) {
        const nowTs = rTs || nextMonotonicTimestamp();
        const rec = {
          id: generateUuid(),
          member_uuid: muuid || generateUuid(),
          username: uname,
          display_name: displayName,
          avatar_color: avatarColor,
          system_role: systemRole,
          is_default: isDefault,
          password_hash: passwordHash,
          kdf_salt: kdfSalt,
          wrapped_umk: wrappedUmk,
          public_key: publicKey,
          wrapped_private_key: wrappedPriv,
          auth_updated_at: nowTs,
          created_at: String(rm.created_at || nowTs)
        };
        this.store.insertAccount(rec);
        res.added++;
        res.merged++;
      } else {
        const shouldUpgradeMissingKey = !local.wrapped_umk && Boolean(wrappedUmk) || !local.public_key && Boolean(publicKey);
        const remoteNewer = Boolean(rTs && (!local.auth_updated_at || rTs > local.auth_updated_at));
        if (remoteNewer || shouldUpgradeMissingKey) {
          if (this.currentAccountId === local.id && wrappedUmk && local.wrapped_umk && wrappedUmk !== local.wrapped_umk) {
            res.activeKeyBundleChanged = true;
          }
          this.store.updateAccount(local.id, {
            member_uuid: muuid || local.member_uuid,
            username: uname,
            display_name: displayName,
            avatar_color: avatarColor,
            system_role: local.is_default ? "admin" : systemRole,
            password_hash: passwordHash || local.password_hash,
            kdf_salt: kdfSalt || local.kdf_salt,
            wrapped_umk: wrappedUmk || local.wrapped_umk,
            public_key: publicKey || local.public_key,
            wrapped_private_key: wrappedPriv || local.wrapped_private_key,
            auth_updated_at: rTs || local.auth_updated_at
          });
          res.updated++;
          res.merged++;
        }
      }
    }
    if (res.merged > 0) {
      await this.store.persist?.();
    }
    return res;
  }
  // ============================================================
  // Internal Helpers
  // ============================================================
  validatePassword(password) {
    if (!password || password.length < this.minPasswordLength) {
      throw new AccountError({
        code: "VALIDATION_ERROR",
        message: `\u5BC6\u7801\u957F\u5EA6\u4E0D\u80FD\u5C11\u4E8E ${this.minPasswordLength} \u4F4D`
      });
    }
  }
  async createAccountInternal(input) {
    const uname = String(input.username || "").trim();
    if (uname.length < 2) {
      throw new AccountError({ code: "VALIDATION_ERROR", message: "\u767B\u5F55\u8D26\u53F7\u81F3\u5C11\u9700\u8981 2 \u4E2A\u5B57\u7B26" });
    }
    this.validatePassword(input.password);
    if (this.store.findAccountByUsername(uname)) {
      throw new AccountError({ code: "CONFLICT", message: `\u8D26\u53F7\u300C${uname}\u300D\u5DF2\u5B58\u5728` });
    }
    const ts = nextMonotonicTimestamp();
    const passwordHash = await hashPassword(input.password);
    const { bundle } = await createAccountKeyBundle(input.password);
    const isDefault = Boolean(input.is_default) || uname.toLowerCase() === "admin";
    const record = {
      id: generateUuid(),
      member_uuid: generateUuid(),
      username: uname,
      display_name: String(input.display_name || "").trim() || uname,
      avatar_color: input.avatar_color || "#0EA5E9",
      system_role: isDefault ? "admin" : input.system_role ?? "member",
      is_default: isDefault,
      password_hash: passwordHash,
      kdf_salt: bundle.kdf_salt,
      wrapped_umk: bundle.wrapped_umk,
      public_key: bundle.public_key,
      wrapped_private_key: bundle.wrapped_private_key,
      auth_updated_at: ts,
      created_at: ts
    };
    this.store.removeDeletedTombstone(uname, record.member_uuid);
    this.store.insertAccount(record);
    await this.onAccountCreated?.(record);
    await this.store.persist?.();
    return record;
  }
  async removeAccountWithTombstone(target) {
    const ts = nextMonotonicTimestamp(target.auth_updated_at);
    this.store.upsertDeletedTombstone({
      username: target.username.trim().toLowerCase(),
      member_uuid: target.member_uuid,
      deleted_at: ts
    });
    if (this.bookStore) {
      for (const b of this.bookStore.listBooks()) {
        if (b.owner_account_id === target.id && b.visibility === "private") {
          this.bookStore.updateBook(b.id, { is_archived: true, updated_at: ts, pending_push: true });
        }
      }
      this.bookStore.removeAllGrantsForAccount(target.id);
      await this.bookStore.persist?.();
    }
    this.store.deleteAccount(target.id);
    await this.store.persist?.();
    return ts;
  }
};

// packages/core/src/bookManager.ts
var BookAccessManager = class {
  constructor(accountStore, bookStore) {
    this.accountStore = accountStore;
    this.bookStore = bookStore;
  }
  accountStore;
  bookStore;
  // ============================================================
  // Book CRUD & Visibility Queries
  // ============================================================
  listVisibleBooks(actorAccountId, options = {}) {
    const actor = this.accountStore.findAccountById(actorAccountId);
    if (!actor) return [];
    const accounts = new Map(this.accountStore.listAccounts().map((a) => [a.id, a]));
    const out = [];
    for (const book of this.bookStore.listBooks({ includeArchived: false })) {
      const grants = this.bookStore.listBookGrants(book.id);
      const role = getEffectiveBookRole(actor.id, book, grants);
      if (!role) continue;
      out.push(this.hydrateBook(book, actor, role, grants, accounts, options.allowAdminOverrideTransfer ?? true));
    }
    return out.sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.created_at.localeCompare(b.created_at));
  }
  /**
   * Books to export/sync for the current account: visible active books PLUS any book marked `pending_push`
   * (e.g. a newly archived book or a book whose ownership was just transferred away with `keepOldOwnerRole: 'none'`).
   */
  listSyncableBooks(actorAccountId) {
    const out = /* @__PURE__ */ new Map();
    for (const b of this.bookStore.listBooks({ includeArchived: true })) {
      if (b.pending_push) {
        out.set(b.id, b);
        continue;
      }
      if (b.is_archived) continue;
      const grants = this.bookStore.listBookGrants(b.id);
      if (getEffectiveBookRole(actorAccountId, b, grants) !== null) {
        out.set(b.id, b);
      }
    }
    return [...out.values()];
  }
  getBookWithAccess(actorAccountId, bookId) {
    const actor = this.accountStore.findAccountById(actorAccountId);
    const book = this.bookStore.findBookById(bookId);
    if (!actor || !book || book.is_archived) return null;
    const grants = this.bookStore.listBookGrants(book.id);
    const role = getEffectiveBookRole(actor.id, book, grants);
    if (!role) return null;
    const accounts = new Map(this.accountStore.listAccounts().map((a) => [a.id, a]));
    return this.hydrateBook(book, actor, role, grants, accounts, true);
  }
  getBookRole(actorAccountId, bookId) {
    const book = this.bookStore.findBookById(bookId);
    if (!book) return null;
    return getEffectiveBookRole(actorAccountId, book, this.bookStore.listBookGrants(bookId));
  }
  async createBook(actorAccountId, input) {
    const actor = assertAuthenticated(this.accountStore.findAccountById(actorAccountId));
    const name = String(input.name || "").trim();
    if (!name) {
      throw new AccountError({ code: "VALIDATION_ERROR", message: "\u8D26\u672C\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A" });
    }
    this.assertUniqueBookName(name, actor.id);
    const ts = nextMonotonicTimestamp();
    const book = {
      id: generateUuid(),
      book_uuid: input.book_uuid || generateUuid(),
      name,
      description: input.description?.trim() ?? "",
      icon: input.icon ?? "Wallet",
      color: input.color ?? "#0D9488",
      owner_account_id: actor.id,
      visibility: input.visibility ?? "private",
      is_default: Boolean(input.is_default),
      is_archived: false,
      book_key_b64: input.book_key_b64 || generateSharedBookKeyB64(),
      sharing_updated_at: ts,
      updated_at: ts,
      created_at: ts,
      pending_push: false,
      meta: input.meta
    };
    this.bookStore.insertBook(book);
    this.bookStore.replaceBookGrants(book.id, [{ book_id: book.id, account_id: actor.id, role: "owner", granted_at: ts }]);
    await this.bookStore.persist?.();
    return this.getBookWithAccess(actor.id, book.id);
  }
  async updateBook(actorAccountId, bookId, input) {
    const actor = assertAuthenticated(this.accountStore.findAccountById(actorAccountId));
    const book = this.bookStore.findBookById(bookId);
    if (!book || book.is_archived) {
      throw new AccountError({ code: "NOT_FOUND", message: "\u8D26\u672C\u4E0D\u5B58\u5728\u6216\u5DF2\u5F52\u6863" });
    }
    const grants = this.bookStore.listBookGrants(bookId);
    if (getEffectiveBookRole(actor.id, book, grants) !== "owner") {
      throw new AccountError({ code: "FORBIDDEN", message: "\u4EC5\u8D26\u672C\u6240\u6709\u8005\u53EF\u4EE5\u4FEE\u6539\u8D26\u672C\u57FA\u672C\u4FE1\u606F" });
    }
    const nextName = input.name != null ? input.name.trim() : book.name;
    if (!nextName) {
      throw new AccountError({ code: "VALIDATION_ERROR", message: "\u8D26\u672C\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A" });
    }
    if (nextName !== book.name) {
      this.assertUniqueBookName(nextName, book.owner_account_id, book.id);
    }
    const ts = nextMonotonicTimestamp(book.updated_at);
    this.bookStore.updateBook(book.id, {
      name: nextName,
      description: input.description != null ? input.description.trim() : book.description,
      icon: input.icon ?? book.icon,
      color: input.color ?? book.color,
      meta: input.meta !== void 0 ? input.meta : book.meta,
      updated_at: ts
    });
    await this.bookStore.persist?.();
    return this.getBookWithAccess(actor.id, book.id);
  }
  async archiveBook(actorAccountId, bookId, options = {}) {
    const actor = assertAuthenticated(this.accountStore.findAccountById(actorAccountId));
    const book = this.bookStore.findBookById(bookId);
    if (!book || book.is_archived) {
      throw new AccountError({ code: "NOT_FOUND", message: "\u8D26\u672C\u4E0D\u5B58\u5728\u6216\u5DF2\u5F52\u6863" });
    }
    if (book.is_default) {
      throw new AccountError({ code: "CANNOT_DELETE_DEFAULT", message: "\u9ED8\u8BA4\u8D26\u672C\u4E0D\u53EF\u5220\u9664" });
    }
    const grants = this.bookStore.listBookGrants(bookId);
    if (!canDeleteBook(actor.id, book, grants)) {
      throw new AccountError({ code: "FORBIDDEN", message: "\u4EC5\u8D26\u672C\u6240\u6709\u8005\u53EF\u4EE5\u5F52\u6863\u5220\u9664\u8BE5\u8D26\u672C" });
    }
    if (options.requireAtLeastOneRemaining) {
      const visible = this.listVisibleBooks(actor.id);
      if (visible.length <= 1) {
        throw new AccountError({ code: "LAST_BOOK_PROTECTED", message: "\u81F3\u5C11\u9700\u8981\u4FDD\u7559\u4E00\u4E2A\u53EF\u7528\u8D26\u672C" });
      }
    }
    const prevTs = book.updated_at > book.sharing_updated_at ? book.updated_at : book.sharing_updated_at;
    const ts = nextMonotonicTimestamp(prevTs);
    this.bookStore.updateBook(book.id, { is_archived: true, updated_at: ts, pending_push: true });
    this.recordBookArchivedTs(book.book_uuid, ts);
    await this.bookStore.persist?.();
    return { book_uuid: book.book_uuid, archived_at: ts };
  }
  // ============================================================
  // Sharing, Permission Grants & Private <-> Shared Conversion
  // ============================================================
  async updateBookSharing(actorAccountId, bookId, visibility, grantsInput) {
    const actor = assertAuthenticated(this.accountStore.findAccountById(actorAccountId));
    const book = this.bookStore.findBookById(bookId);
    const existingGrants = book ? this.bookStore.listBookGrants(bookId) : [];
    assertCanManageBookSharing(actor.id, book, existingGrants);
    const targetBook = book;
    const rotatedKey = generateSharedBookKeyB64();
    const prevTs = targetBook.sharing_updated_at > targetBook.updated_at ? targetBook.sharing_updated_at : targetBook.updated_at;
    const ts = nextMonotonicTimestamp(prevTs);
    const nextGrants = [
      { book_id: targetBook.id, account_id: targetBook.owner_account_id, role: "owner", granted_at: ts }
    ];
    if (visibility === "shared") {
      const seen = /* @__PURE__ */ new Set([targetBook.owner_account_id]);
      for (const g of grantsInput) {
        if (!g.account_id || seen.has(g.account_id)) continue;
        if (!this.accountStore.findAccountById(g.account_id)) continue;
        seen.add(g.account_id);
        nextGrants.push({
          book_id: targetBook.id,
          account_id: g.account_id,
          role: g.role === "viewer" ? "viewer" : "editor",
          granted_at: ts
        });
      }
    }
    this.bookStore.updateBook(targetBook.id, {
      visibility,
      book_key_b64: rotatedKey,
      sharing_updated_at: ts,
      updated_at: ts,
      pending_push: true
    });
    this.bookStore.replaceBookGrants(targetBook.id, nextGrants);
    await this.bookStore.persist?.();
    const keyEnvelopes = visibility === "shared" ? await wrapSharedBookKeyForMembers(rotatedKey, this.getMemberPublicKeysForBook(targetBook.id)) : {};
    return {
      book: this.getBookWithAccess(actor.id, targetBook.id),
      rotated_key_b64: rotatedKey,
      key_envelopes: keyEnvelopes,
      sharing_updated_at: ts
    };
  }
  /** Convenience helper for converting a book between private and shared modes cleanly. */
  async convertBookVisibility(actorAccountId, bookId, targetVisibility, grantsWhenShared = []) {
    return this.updateBookSharing(
      actorAccountId,
      bookId,
      targetVisibility,
      targetVisibility === "shared" ? grantsWhenShared : []
    );
  }
  // ============================================================
  // Book Ownership Transfer (with forced shared envelope & pending_push)
  // ============================================================
  async transferBookOwnership(actorAccountId, bookId, newOwnerAccountId, options = {}) {
    const actor = assertAuthenticated(this.accountStore.findAccountById(actorAccountId));
    const book = this.bookStore.findBookById(bookId);
    const grants = book ? this.bookStore.listBookGrants(bookId) : [];
    const allowAdminOverride = options.allowAdminOverride ?? true;
    assertCanTransferBookOwnership(actor, book, grants, { allowAdminOverride });
    const targetBook = book;
    if (targetBook.owner_account_id === newOwnerAccountId) {
      throw new AccountError({ code: "CONFLICT", message: "\u8BE5\u8D26\u672C\u5DF2\u7ECF\u5F52\u5C5E\u4E8E\u76EE\u6807\u8D26\u53F7" });
    }
    const newOwner = this.accountStore.findAccountById(newOwnerAccountId);
    if (!newOwner) {
      throw new AccountError({ code: "NOT_FOUND", message: "\u76EE\u6807\u8D26\u53F7\u4E0D\u5B58\u5728" });
    }
    const keepOldOwnerRole = options.keepOldOwnerRole ?? "editor";
    const oldOwnerId = targetBook.owner_account_id;
    const prevTs = targetBook.sharing_updated_at > targetBook.updated_at ? targetBook.sharing_updated_at : targetBook.updated_at;
    const ts = nextMonotonicTimestamp(prevTs);
    const rotatedKey = generateSharedBookKeyB64();
    const nextGrants = grants.filter((g) => g.account_id !== oldOwnerId && g.account_id !== newOwnerAccountId).map((g) => ({ ...g }));
    nextGrants.push({ book_id: targetBook.id, account_id: newOwnerAccountId, role: "owner", granted_at: ts });
    if (keepOldOwnerRole !== "none") {
      nextGrants.push({ book_id: targetBook.id, account_id: oldOwnerId, role: keepOldOwnerRole, granted_at: ts });
    }
    this.bookStore.updateBook(targetBook.id, {
      owner_account_id: newOwnerAccountId,
      visibility: "shared",
      book_key_b64: rotatedKey,
      sharing_updated_at: ts,
      updated_at: ts,
      pending_push: true
    });
    this.bookStore.replaceBookGrants(targetBook.id, nextGrants);
    await this.bookStore.persist?.();
    const keyEnvelopes = await wrapSharedBookKeyForMembers(rotatedKey, this.getMemberPublicKeysForBook(targetBook.id));
    return {
      book: this.bookStore.findBookById(targetBook.id),
      previous_owner_id: oldOwnerId,
      new_owner_id: newOwnerAccountId,
      keep_old_owner_role: keepOldOwnerRole,
      rotated_key_b64: rotatedKey,
      key_envelopes: keyEnvelopes,
      sharing_updated_at: ts,
      pending_push: true
    };
  }
  clearBookPendingPush(bookIdOrUuid) {
    const byId = this.bookStore.findBookById(bookIdOrUuid);
    const book = byId ?? this.bookStore.findBookByUuid(bookIdOrUuid, true);
    if (book && book.pending_push) {
      this.bookStore.updateBook(book.id, { pending_push: false });
    }
  }
  getMemberPublicKeysForBook(bookId) {
    const book = this.bookStore.findBookById(bookId);
    if (!book) return {};
    const ids = /* @__PURE__ */ new Set([book.owner_account_id]);
    for (const g of this.bookStore.listBookGrants(bookId)) {
      ids.add(g.account_id);
    }
    const map = {};
    for (const id of ids) {
      const a = this.accountStore.findAccountById(id);
      if (a && a.username && a.public_key) {
        map[a.username.trim().toLowerCase()] = a.public_key;
      }
    }
    return map;
  }
  async buildKeyEnvelopesForBook(bookId) {
    const book = this.bookStore.findBookById(bookId);
    if (!book || !book.book_key_b64 || book.visibility !== "shared") return {};
    return wrapSharedBookKeyForMembers(book.book_key_b64, this.getMemberPublicKeysForBook(bookId));
  }
  // ============================================================
  // Anti-Tamper Remote Envelope ACL Engine (battle-tested from SimpleLedger)
  // ============================================================
  recordBookArchivedTs(bookUuid, ts) {
    const uuid = this.resolveBookUuid(bookUuid);
    if (!uuid || !ts) return;
    const map = this.bookStore.getArchivedTimestamps();
    if (ts > (map[uuid] || "")) {
      map[uuid] = ts;
      this.bookStore.setArchivedTimestamps(map);
    }
  }
  /**
   * Evaluate non-sensitive outer shard envelope headers BEFORE/INSTEAD OF decryption:
   * - Propagates share revocation / private-switch immediately even when the revoked member cannot decrypt the rotated key.
   * - Defers `is_archived: true` until AFTER authenticated AES-GCM decryption when the member CAN decrypt (prevents header tampering!).
   * - Rejects stale shards older than a known revocation or authenticated archive timestamp; grants win same-epoch ties.
   */
  evaluateRemoteBookEnvelope(header, currentUsername) {
    const uuid = this.resolveBookUuid(header.book_uuid);
    if (!uuid) return { changed: false, skipDecrypt: false };
    const uname = currentUsername.trim().toLowerCase();
    const ownerU = String(header.owner_username || "").trim().toLowerCase();
    const aclTs = String(header.sharing_updated_at || "");
    const bookTs = String(header.book_updated_at || header.updated_at || "");
    let changed = false;
    const delMap = this.bookStore.getArchivedTimestamps();
    const loc = this.bookStore.findBookByUuid(uuid, true);
    const hasEnvelope = header.scope === "shared" && Boolean(header.key_envelopes && header.key_envelopes[uname]);
    const canAttemptDecrypt = header.scope === "private" && ownerU === uname || hasEnvelope;
    if (header.is_archived) {
      if (!canAttemptDecrypt) {
        if (!loc) return { changed, skipDecrypt: true };
      } else if (!loc) {
        return { changed, skipDecrypt: false };
      }
    } else if (delMap[uuid] && (!bookTs || bookTs <= delMap[uuid])) {
      if (!loc || loc.is_archived) {
        return { changed, skipDecrypt: true };
      }
    }
    if (ownerU && ownerU !== uname) {
      const aclMap = this.bookStore.getAclState(uname);
      const prev = aclMap[uuid];
      if (!hasEnvelope) {
        const locShareTs = loc?.sharing_updated_at || "";
        const cmpBase = prev?.ts && prev.ts > locShareTs ? prev.ts : locShareTs;
        if (aclTs && aclTs > cmpBase) {
          aclMap[uuid] = { ts: aclTs, revoked: true };
          this.bookStore.setAclState(uname, aclMap);
          if (loc) {
            const curAcc = this.accountStore.findAccountByUsername(uname);
            const ownerAcc = this.accountStore.findAccountByUsername(ownerU);
            const hadRole = curAcc ? getEffectiveBookRole(curAcc.id, loc, this.bookStore.listBookGrants(loc.id)) !== null : false;
            if (ownerAcc && loc.owner_account_id !== ownerAcc.id) {
              this.bookStore.updateBook(loc.id, { owner_account_id: ownerAcc.id });
              this.bookStore.upsertBookGrant({ book_id: loc.id, account_id: ownerAcc.id, role: "owner", granted_at: aclTs });
            }
            if (curAcc && (loc.owner_account_id !== curAcc.id || ownerAcc)) {
              this.bookStore.removeBookGrant(loc.id, curAcc.id);
            } else {
              this.bookStore.updateBook(loc.id, { is_archived: true });
            }
            if (header.scope === "private") {
              this.bookStore.updateBook(loc.id, { visibility: "private" });
            }
            if (hadRole) changed = true;
          }
        }
        return {
          changed,
          skipDecrypt: true,
          revokedBookUuid: aclMap[uuid]?.revoked ? uuid : void 0
        };
      }
      if (prev?.revoked && (!aclTs || aclTs < prev.ts)) {
        return { changed, skipDecrypt: true, revokedBookUuid: uuid };
      }
      if (aclTs && (!prev || aclTs >= prev.ts) && (!prev || prev.revoked || aclTs > prev.ts)) {
        aclMap[uuid] = { ts: aclTs, revoked: false };
        this.bookStore.setAclState(uname, aclMap);
      }
    }
    return {
      changed,
      skipDecrypt: false,
      unwrappedForUsername: hasEnvelope ? uname : void 0
    };
  }
  /** Adopt a newer rotated shared book key unwrapped from a remote shard envelope. */
  adoptSharedKeyIfNewer(bookIdOrUuid, sharedKeyB64, remoteSharingTs) {
    if (!sharedKeyB64) return false;
    const book = this.bookStore.findBookById(bookIdOrUuid) ?? this.bookStore.findBookByUuid(bookIdOrUuid, true);
    if (!book) return false;
    if (remoteSharingTs && book.sharing_updated_at && remoteSharingTs < book.sharing_updated_at) {
      return false;
    }
    if (book.book_key_b64 === sharedKeyB64 && (!remoteSharingTs || remoteSharingTs <= book.sharing_updated_at)) {
      return false;
    }
    this.bookStore.updateBook(book.id, {
      book_key_b64: sharedKeyB64,
      sharing_updated_at: remoteSharingTs && remoteSharingTs > book.sharing_updated_at ? remoteSharingTs : book.sharing_updated_at
    });
    return true;
  }
  /** Authoritatively apply owner's synced membership list for a shared book. */
  syncSharedBookMembership(bookId, ownerUsername, sharedMembers) {
    const book = this.bookStore.findBookById(bookId);
    if (!book) return;
    const owner = ownerUsername ? this.accountStore.findAccountByUsername(ownerUsername) : null;
    const effectiveOwnerId = owner?.id ?? book.owner_account_id;
    const ts = nextMonotonicTimestamp(book.sharing_updated_at);
    const grants = [
      { book_id: book.id, account_id: effectiveOwnerId, role: "owner", granted_at: ts }
    ];
    const seen = /* @__PURE__ */ new Set([effectiveOwnerId]);
    for (const sm of sharedMembers || []) {
      const acc = sm.username ? this.accountStore.findAccountByUsername(sm.username) : sm.display_name ? this.accountStore.listAccounts().find((a) => a.display_name === sm.display_name) ?? null : null;
      if (!acc || seen.has(acc.id)) continue;
      seen.add(acc.id);
      const role = sm.role === "viewer" ? "viewer" : "editor";
      grants.push({ book_id: book.id, account_id: acc.id, role, granted_at: ts });
    }
    if (owner) {
      this.bookStore.updateBook(book.id, { owner_account_id: owner.id, visibility: "shared" });
    }
    this.bookStore.replaceBookGrants(book.id, grants);
  }
  // ============================================================
  // Book Identity Reconciliation & Dedup
  // ============================================================
  resolveBookUuid(uuid) {
    const clean = String(uuid || "").trim();
    if (!clean) return "";
    const aliases = this.bookStore.getUuidAliases();
    let cur = clean;
    const seen = /* @__PURE__ */ new Set();
    while (aliases[cur] && !seen.has(cur)) {
      seen.add(cur);
      cur = aliases[cur];
    }
    return cur;
  }
  registerBookUuidAlias(fromUuid, toCanonicalUuid) {
    const src = String(fromUuid || "").trim();
    const dst = this.resolveBookUuid(toCanonicalUuid);
    if (!src || !dst || src === dst) return;
    const aliases = this.bookStore.getUuidAliases();
    aliases[src] = dst;
    this.bookStore.setUuidAliases(aliases);
  }
  /** Match an incoming synced book by UUID first, then reconcile same-name + same-owner books created offline on two devices. */
  reconcileIncomingBook(incomingUuid, name, ownerUsername) {
    const resolved = this.resolveBookUuid(incomingUuid);
    const byUuid = this.bookStore.findBookByUuid(resolved, true);
    if (byUuid) return byUuid;
    const owner = this.accountStore.findAccountByUsername(ownerUsername);
    if (!owner) return null;
    const cleanName = name.trim();
    const match = this.bookStore.listBooks({ includeArchived: false }).find((b) => b.owner_account_id === owner.id && b.name.trim() === cleanName);
    if (!match) return null;
    if (resolved < match.book_uuid) {
      this.registerBookUuidAlias(match.book_uuid, resolved);
      this.bookStore.updateBook(match.id, { book_uuid: resolved });
    } else {
      this.registerBookUuidAlias(resolved, match.book_uuid);
    }
    return this.bookStore.findBookById(match.id);
  }
  planBookDeduplication() {
    const active = this.bookStore.listBooks({ includeArchived: false });
    const byOwnerAndName = /* @__PURE__ */ new Map();
    for (const b of active) {
      const k = `${b.owner_account_id}::${b.name.trim().toLowerCase()}`;
      const list = byOwnerAndName.get(k) ?? [];
      list.push(b);
      byOwnerAndName.set(k, list);
    }
    const candidates = [];
    for (const group of byOwnerAndName.values()) {
      if (group.length < 2) continue;
      group.sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.book_uuid.localeCompare(b.book_uuid));
      const keep = group[0];
      for (let i = 1; i < group.length; i++) {
        candidates.push({
          keep_book_id: keep.id,
          duplicate_book_id: group[i].id,
          keep_uuid: keep.book_uuid,
          duplicate_uuid: group[i].book_uuid,
          reason: "same_name_and_owner"
        });
      }
    }
    return candidates;
  }
  /**
   * Execute all deduplication candidates deterministically & idempotently:
   * - Calls host `onMergeDuplicate` so domain records (transactions / visits / exams) move into `keep_book_id`.
   * - Merges member grants & anti-resurrection record tombstones into `keep_book_id`.
   * - Archives `duplicate_book_id` with monotonic timestamp + `pending_push: true` and registers `duplicate_uuid -> keep_uuid` alias.
   * Re-running after completion is guaranteed to be a 0-op (`merged_count: 0`).
   */
  async executeBookDeduplication(onMergeDuplicate) {
    const candidates = this.planBookDeduplication();
    if (candidates.length === 0) {
      return { merged_count: 0, merged: [] };
    }
    const merged = [];
    for (const candidate of candidates) {
      const keep = this.bookStore.findBookById(candidate.keep_book_id);
      const dup = this.bookStore.findBookById(candidate.duplicate_book_id);
      if (!keep || keep.is_archived || !dup || dup.is_archived) continue;
      await onMergeDuplicate?.(candidate);
      const keepGrants = this.bookStore.listBookGrants(keep.id);
      const keepByAcc = new Map(keepGrants.map((g) => [g.account_id, g]));
      let grantsChanged = false;
      for (const g of this.bookStore.listBookGrants(dup.id)) {
        if (g.account_id === keep.owner_account_id) continue;
        const existing = keepByAcc.get(g.account_id);
        const normalizedRole = g.role === "viewer" ? "viewer" : "editor";
        if (!existing) {
          keepByAcc.set(g.account_id, {
            book_id: keep.id,
            account_id: g.account_id,
            role: normalizedRole,
            granted_at: g.granted_at
          });
          grantsChanged = true;
        } else if (existing.role === "viewer" && normalizedRole === "editor") {
          keepByAcc.set(g.account_id, { ...existing, role: "editor" });
          grantsChanged = true;
        }
      }
      if (grantsChanged) {
        this.bookStore.replaceBookGrants(keep.id, [...keepByAcc.values()]);
      }
      for (const tomb of this.bookStore.listRecordTombstones(dup.id)) {
        this.bookStore.upsertRecordTombstone({
          book_id: keep.id,
          record_key: tomb.record_key,
          deleted_at: tomb.deleted_at
        });
      }
      const dupBase = dup.updated_at > dup.sharing_updated_at ? dup.updated_at : dup.sharing_updated_at;
      const archivedAt = nextMonotonicTimestamp(dupBase);
      this.bookStore.updateBook(dup.id, {
        is_archived: true,
        updated_at: archivedAt,
        pending_push: true
      });
      this.recordBookArchivedTs(dup.book_uuid, archivedAt);
      this.registerBookUuidAlias(dup.book_uuid, keep.book_uuid);
      const keepNextTs = nextMonotonicTimestamp(keep.updated_at > archivedAt ? keep.updated_at : archivedAt);
      this.bookStore.updateBook(keep.id, {
        visibility: keep.visibility === "shared" || dup.visibility === "shared" ? "shared" : "private",
        updated_at: keepNextTs,
        pending_push: true
      });
      merged.push({
        ...candidate,
        archived_at: archivedAt
      });
    }
    if (merged.length > 0) {
      await this.bookStore.persist?.();
    }
    return { merged_count: merged.length, merged };
  }
  // ============================================================
  // Private Helpers
  // ============================================================
  assertUniqueBookName(name, ownerAccountId, excludeBookId) {
    const clean = name.trim().toLowerCase();
    const dup = this.bookStore.listBooks({ includeArchived: false }).find((b) => b.owner_account_id === ownerAccountId && b.id !== excludeBookId && b.name.trim().toLowerCase() === clean);
    if (dup) {
      throw new AccountError({ code: "CONFLICT", message: `\u5DF2\u5B58\u5728\u540C\u540D\u8D26\u672C\u300C${name.trim()}\u300D` });
    }
  }
  hydrateBook(book, actor, role, grants, accounts, allowAdminOverrideTransfer) {
    const owner = accounts.get(book.owner_account_id);
    const sharedMembers = [];
    for (const g of grants) {
      const acc = accounts.get(g.account_id);
      if (!acc) continue;
      sharedMembers.push({
        account_id: acc.id,
        username: acc.username,
        display_name: acc.display_name,
        avatar_color: acc.avatar_color,
        role: g.account_id === book.owner_account_id ? "owner" : g.role
      });
    }
    return {
      ...book,
      owner_username: owner?.username ?? "",
      owner_display_name: owner?.display_name ?? "",
      current_role: role,
      can_edit: canEditBook(actor.id, book, grants),
      can_manage_sharing: canManageBookSharing(actor.id, book, grants),
      can_transfer: canTransferBookOwnership(actor, book, grants, { allowAdminOverride: allowAdminOverrideTransfer }),
      can_delete: canDeleteBook(actor.id, book, grants),
      shared_members: sharedMembers
    };
  }
};
var RecordMigrationCoordinator = class {
  constructor(accountStore, bookStore) {
    this.accountStore = accountStore;
    this.bookStore = bookStore;
  }
  accountStore;
  bookStore;
  /**
   * Move one or more domain records from their source book(s) to `target_book_id` with full RBAC checks
   * and anti-resurrection tombstone hygiene so multi-device sync never duplicates migrated records back
   * into the old book!
   */
  async migrateRecords(plan) {
    const actor = assertAuthenticated(this.accountStore.findAccountById(plan.actor_account_id));
    const targetBook = this.bookStore.findBookById(plan.target_book_id);
    if (!targetBook || targetBook.is_archived) {
      throw new AccountError({ code: "NOT_FOUND", message: "\u76EE\u6807\u8D26\u672C\u4E0D\u5B58\u5728\u6216\u5DF2\u5F52\u6863" });
    }
    const targetGrants = this.bookStore.listBookGrants(targetBook.id);
    if (!(plan.allow_admin_override && isSystemAdmin(actor))) {
      assertCanEditBook(actor.id, targetBook, targetGrants);
    }
    const toMove = [];
    let skippedSame = 0;
    const sourceBooks = /* @__PURE__ */ new Map();
    for (const item of plan.items || []) {
      if (item.source_book_id === targetBook.id) {
        skippedSame++;
        continue;
      }
      let src = sourceBooks.get(item.source_book_id);
      if (!src) {
        const found = this.bookStore.findBookById(item.source_book_id);
        if (!found || found.is_archived) {
          throw new AccountError({ code: "NOT_FOUND", message: `\u6E90\u8D26\u672C\u4E0D\u5B58\u5728\uFF1A${item.source_book_id}` });
        }
        const srcGrants = this.bookStore.listBookGrants(found.id);
        const allowed = canMigrateRecords({
          actor,
          sourceBook: found,
          sourceGrants: srcGrants,
          targetBook,
          targetGrants,
          allowAdminOverride: plan.allow_admin_override
        });
        if (!allowed) {
          throw new AccountError({
            code: "FORBIDDEN",
            message: `\u65E0\u6743\u5C06\u8BB0\u5F55\u4ECE\u300C${found.name}\u300D\u8FC1\u79FB\u5230\u300C${targetBook.name}\u300D`
          });
        }
        sourceBooks.set(found.id, found);
        src = found;
      }
      toMove.push(item);
    }
    const ts = nextMonotonicTimestamp(targetBook.updated_at);
    if (toMove.length === 0) {
      return {
        moved_count: 0,
        skipped_same_book: skippedSame,
        affected_source_book_ids: [],
        target_book_id: targetBook.id,
        source_tombstones_written: 0,
        target_tombstones_cleared: 0,
        timestamp: ts
      };
    }
    await plan.onMoveRecords({ movedItems: toMove, targetBook, timestamp: ts });
    let writtenTombstones = 0;
    let clearedTombstones = 0;
    for (const item of toMove) {
      const key = String(item.record_key || "").trim();
      if (!key) continue;
      const itemTs = nextMonotonicTimestamp(item.previous_updated_at || ts);
      this.bookStore.upsertRecordTombstone({
        book_id: item.source_book_id,
        record_key: key,
        deleted_at: itemTs
      });
      writtenTombstones++;
      this.bookStore.removeRecordTombstone(targetBook.id, key);
      clearedTombstones++;
    }
    for (const src of sourceBooks.values()) {
      this.bookStore.updateBook(src.id, { updated_at: nextMonotonicTimestamp(src.updated_at) });
    }
    this.bookStore.updateBook(targetBook.id, { updated_at: nextMonotonicTimestamp(ts) });
    await this.bookStore.persist?.();
    return {
      moved_count: toMove.length,
      skipped_same_book: skippedSame,
      affected_source_book_ids: [...sourceBooks.keys()],
      target_book_id: targetBook.id,
      source_tombstones_written: writtenTombstones,
      target_tombstones_cleared: clearedTombstones,
      timestamp: ts
    };
  }
};
function createSharePackage(params) {
  return {
    format: "simple_share_pkg_v1",
    app_id: params.appId,
    exported_at: (/* @__PURE__ */ new Date()).toISOString(),
    book_uuid: params.book.book_uuid,
    book_name: params.book.name,
    owner_username: params.ownerUsername,
    items: params.items
  };
}
function parseSharePackage(rawJson) {
  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new AccountError({ code: "VALIDATION_ERROR", message: "\u534F\u540C\u5206\u4EAB\u5305 JSON \u683C\u5F0F\u65E0\u6548" });
  }
  if (parsed && parsed.format === "simple_share_pkg_v1" && Array.isArray(parsed.items)) {
    return parsed;
  }
  if (parsed && parsed.format === "jianzhang_shared_ledger_v1" && Array.isArray(parsed.transactions)) {
    return {
      format: "simple_share_pkg_v1",
      app_id: "SimpleLedger",
      exported_at: String(parsed.exported_at || (/* @__PURE__ */ new Date()).toISOString()),
      book_uuid: String(parsed.ledger_uuid || ""),
      book_name: String(parsed.ledger_name || ""),
      items: parsed.transactions
    };
  }
  throw new AccountError({ code: "VALIDATION_ERROR", message: "\u4E0D\u652F\u6301\u7684\u5171\u4EAB\u534F\u540C\u5305\u683C\u5F0F" });
}

// packages/core/src/syncBridge.ts
function createSyncAccountBridge(accounts, books) {
  return {
    getCurrentUsername() {
      return accounts.getCurrentUsername();
    },
    getUnlockedKeys() {
      const kr = accounts.getUnlockedKeyring();
      if (!kr) return null;
      return {
        umkB64: kr.umkB64,
        umkKey: kr.umkKey,
        privateKey: kr.privateKey,
        publicKeyB64: kr.publicKeyB64
      };
    },
    exportAuthSnapshot() {
      return accounts.exportAuthSnapshot();
    },
    async mergeAuthSnapshot(remote) {
      const r = await accounts.mergeAuthSnapshot(remote);
      return r.merged;
    },
    async listSyncScopes() {
      const curId = accounts.getCurrentAccountId();
      if (!curId) return [];
      const syncable = books.listSyncableBooks(curId);
      const accountMap = new Map(accounts.listAccountRecords().map((a) => [a.id, a]));
      const out = [];
      for (const b of syncable) {
        const owner = accountMap.get(b.owner_account_id);
        const memberPublicKeys = b.visibility === "shared" ? books.getMemberPublicKeysForBook(b.id) : void 0;
        const keyEnvelopes = b.visibility === "shared" ? await books.buildKeyEnvelopesForBook(b.id) : void 0;
        out.push({
          scopeId: b.book_uuid,
          name: b.name,
          visibility: b.visibility,
          ownerUsername: owner?.username,
          sharingUpdatedAt: b.sharing_updated_at,
          updatedAt: b.updated_at,
          isArchived: b.is_archived ? 1 : 0,
          sharedKeyB64: b.visibility === "shared" ? b.book_key_b64 : void 0,
          memberPublicKeys,
          keyEnvelopes,
          pendingPush: Boolean(b.pending_push)
        });
      }
      return out;
    },
    onRemoteScopeEnvelope(header) {
      const uname = accounts.getCurrentUsername();
      if (!uname) return { changed: false, skipDecrypt: true };
      return books.evaluateRemoteBookEnvelope(header, uname);
    },
    onScopeSharedKeyUnwrapped(scopeUuid, sharedKeyB64, sharingUpdatedAt) {
      return books.adoptSharedKeyIfNewer(scopeUuid, sharedKeyB64, sharingUpdatedAt || "");
    },
    clearScopePendingPush(scopeUuid) {
      books.clearBookPendingPush(scopeUuid);
    }
  };
}

exports.AccountError = AccountError;
exports.AccountManager = AccountManager;
exports.BookAccessManager = BookAccessManager;
exports.DEFAULT_KDF_ITERATIONS = DEFAULT_KDF_ITERATIONS;
exports.MemoryAccountStore = MemoryAccountStore;
exports.MemoryBookStore = MemoryBookStore;
exports.RecordMigrationCoordinator = RecordMigrationCoordinator;
exports.SIMPLE_ACCOUNT_KIT_VERSION = SIMPLE_ACCOUNT_KIT_VERSION;
exports.assertAuthenticated = assertAuthenticated;
exports.assertCanEditBook = assertCanEditBook;
exports.assertCanManageBookSharing = assertCanManageBookSharing;
exports.assertCanTransferBookOwnership = assertCanTransferBookOwnership;
exports.assertSystemAdmin = assertSystemAdmin;
exports.base64ToBytes = base64ToBytes;
exports.bytesToBase64 = bytesToBase64;
exports.canDeleteBook = canDeleteBook;
exports.canEditBook = canEditBook;
exports.canManageBookMetadata = canManageBookMetadata;
exports.canManageBookSharing = canManageBookSharing;
exports.canMigrateRecords = canMigrateRecords;
exports.canTransferBookOwnership = canTransferBookOwnership;
exports.canViewBook = canViewBook;
exports.canonicalAuthSnapshotHash = canonicalAuthSnapshotHash;
exports.createAccountKeyBundle = createAccountKeyBundle;
exports.createSharePackage = createSharePackage;
exports.createSyncAccountBridge = createSyncAccountBridge;
exports.decryptBytesAesGcm = decryptBytesAesGcm;
exports.deriveKeyBytesFromPassword = deriveKeyBytesFromPassword;
exports.encryptBytesAesGcm = encryptBytesAesGcm;
exports.generateSharedBookKeyB64 = generateSharedBookKeyB64;
exports.generateUuid = generateUuid;
exports.getEffectiveBookRole = getEffectiveBookRole;
exports.hashPassword = hashPassword;
exports.importAesKeyFromRaw = importAesKeyFromRaw;
exports.isLegacyPasswordHash = isLegacyPasswordHash;
exports.isSystemAdmin = isSystemAdmin;
exports.legacyJianzhangMobileHash = legacyJianzhangMobileHash;
exports.nextMonotonicTimestamp = nextMonotonicTimestamp;
exports.parseSharePackage = parseSharePackage;
exports.randomBase64 = randomBase64;
exports.randomBytes = randomBytes;
exports.rewrapKeyringWithNewPassword = rewrapKeyringWithNewPassword;
exports.sha256Hex = sha256Hex;
exports.toPublicAccountProfile = toPublicAccountProfile;
exports.unlockAccountKeyring = unlockAccountKeyring;
exports.unwrapKeyWithRsaPrivate = unwrapKeyWithRsaPrivate;
exports.verifyPassword = verifyPassword;
exports.wrapKeyWithRsaPublic = wrapKeyWithRsaPublic;
exports.wrapSharedBookKeyForMembers = wrapSharedBookKeyForMembers;
