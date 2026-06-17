// Persistent upload queue backed by IndexedDB.
// Stores the raw file blob plus metadata so the queue survives reloads,
// network drops, and the WebView being killed in the background on Android.
// The encryption + presign + PUT still happens in the page; this module
// only persists state and provides a retry helper.

const DB_NAME = "real-backup";
const DB_VERSION = 1;
const STORE = "pendingUploads";

export type PendingUpload = {
  id: string;
  name: string;
  type: string;
  size: number;
  blob: Blob;
  hash?: string;
  createdAt: number;
  attempts: number;
  lastError?: string;
};

function isClient(): boolean {
  return typeof window !== "undefined" && typeof indexedDB !== "undefined";
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise(async (resolve, reject) => {
    try {
      const db = await openDB();
      const t = db.transaction(STORE, mode);
      const store = t.objectStore(STORE);
      const req = fn(store);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      t.oncomplete = () => db.close();
    } catch (err) {
      reject(err);
    }
  });
}

export async function addPending(file: File): Promise<PendingUpload | null> {
  if (!isClient()) return null;
  const item: PendingUpload = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    name: file.name,
    type: file.type,
    size: file.size,
    blob: file,
    createdAt: Date.now(),
    attempts: 0,
  };
  await tx("readwrite", (s) => s.put(item));
  return item;
}

export async function removePending(id: string): Promise<void> {
  if (!isClient()) return;
  await tx("readwrite", (s) => s.delete(id));
}

export async function listPending(): Promise<PendingUpload[]> {
  if (!isClient()) return [];
  return new Promise(async (resolve, reject) => {
    try {
      const db = await openDB();
      const t = db.transaction(STORE, "readonly");
      const store = t.objectStore(STORE);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as PendingUpload[]) ?? []);
      req.onerror = () => reject(req.error);
      t.oncomplete = () => db.close();
    } catch (err) {
      reject(err);
    }
  });
}

export async function updatePending(id: string, patch: Partial<PendingUpload>): Promise<void> {
  if (!isClient()) return;
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction(STORE, "readwrite");
    const store = t.objectStore(STORE);
    const get = store.get(id);
    get.onsuccess = () => {
      const existing = get.result as PendingUpload | undefined;
      if (!existing) {
        resolve();
        return;
      }
      const merged = { ...existing, ...patch };
      const put = store.put(merged);
      put.onsuccess = () => resolve();
      put.onerror = () => reject(put.error);
    };
    get.onerror = () => reject(get.error);
    t.oncomplete = () => db.close();
  });
}

/**
 * Retry an async operation with exponential backoff. Throws the last error
 * if all attempts fail or if `onlineRequired` is true and we're offline.
 * Steps wait 1s, 2s, 4s, 8s, 16s, 30s (capped).
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: {
    attempts?: number;
    shouldRetry?: (err: unknown) => boolean;
    onAttempt?: (n: number, err: unknown) => void;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const maxAttempts = opts.attempts ?? 6;
  let lastErr: unknown;
  for (let i = 0; i < maxAttempts; i++) {
    if (opts.signal?.aborted) throw new Error("aborted");
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const retry = opts.shouldRetry ? opts.shouldRetry(err) : true;
      if (!retry || i === maxAttempts - 1) throw err;
      opts.onAttempt?.(i + 1, err);
      const delay = Math.min(30_000, 1000 * 2 ** i);
      await waitOrOnline(delay, opts.signal);
    }
  }
  throw lastErr;
}

function waitOrOnline(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      // Offline: wait for `online` instead of burning the backoff window.
      const onOnline = () => {
        cleanup();
        resolve();
      };
      const onAbort = () => {
        cleanup();
        resolve();
      };
      const cleanup = () => {
        window.removeEventListener("online", onOnline);
        signal?.removeEventListener("abort", onAbort);
      };
      window.addEventListener("online", onOnline, { once: true });
      signal?.addEventListener("abort", onAbort, { once: true });
      return;
    }
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      resolve();
    }, { once: true });
  });
}

export function isRetriableError(err: unknown): boolean {
  if (!err) return false;
  const msg = err instanceof Error ? err.message : String(err);
  // Network errors and 5xx are retriable. 4xx (auth, validation) are not.
  if (/network|fetch|aborted|timeout|Erro de rede/i.test(msg)) return true;
  const m = msg.match(/\b(5\d{2})\b/);
  if (m) return true;
  return false;
}