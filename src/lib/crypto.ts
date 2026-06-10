// Client-side E2E encryption helpers (WebCrypto).
// Key NEVER leaves the browser. Derived from user password + per-user salt.

const PBKDF2_ITER = 250_000;

function b64encode(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function b64decode(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function deriveKey(password: string, saltB64: string): Promise<CryptoKey> {
  const salt = b64decode(saltB64);
  const baseKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations: PBKDF2_ITER, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptBlob(data: ArrayBuffer, key: CryptoKey): Promise<{ blob: Blob; ivB64: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, data);
  return { blob: new Blob([ct]), ivB64: b64encode(iv) };
}

export async function decryptBlob(data: ArrayBuffer, ivB64: string, key: CryptoKey): Promise<ArrayBuffer> {
  const iv = b64decode(ivB64);
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, data);
}

export async function encryptString(text: string, key: CryptoKey): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    new TextEncoder().encode(text),
  );
  // pack as base64(iv) + ":" + base64(ct)
  return `${b64encode(iv)}:${b64encode(ct)}`;
}

export async function decryptString(packed: string, key: CryptoKey): Promise<string> {
  const [ivB64, ctB64] = packed.split(":");
  if (!ivB64 || !ctB64) throw new Error("Malformed encrypted string");
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: b64decode(ivB64) as BufferSource },
    key,
    b64decode(ctB64) as BufferSource,
  );
  return new TextDecoder().decode(pt);
}

export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Compressão gzip via Web Streams (suportado em todos os browsers modernos).
export async function gzipCompress(data: ArrayBuffer): Promise<ArrayBuffer> {
  // @ts-expect-error - CompressionStream existe no browser
  const cs = new CompressionStream("gzip");
  const stream = new Blob([data]).stream().pipeThrough(cs);
  return await new Response(stream).arrayBuffer();
}

export async function gzipDecompress(data: ArrayBuffer): Promise<ArrayBuffer> {
  // @ts-expect-error - DecompressionStream existe no browser
  const ds = new DecompressionStream("gzip");
  const stream = new Blob([data]).stream().pipeThrough(ds);
  return await new Response(stream).arrayBuffer();
}

// Verifier: encrypt a known string with the derived key so that on next
// unlock we can confirm the password matches without storing it.
const VERIFIER_TEXT = "lovable-backup-verifier-v1";

export async function makeVerifier(key: CryptoKey): Promise<string> {
  return encryptString(VERIFIER_TEXT, key);
}

export async function checkVerifier(verifier: string, key: CryptoKey): Promise<boolean> {
  try {
    const v = await decryptString(verifier, key);
    return v === VERIFIER_TEXT;
  } catch {
    return false;
  }
}