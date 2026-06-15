// Persiste a chave AES-GCM derivada localmente neste dispositivo (IndexedDB),
// escopada por userId. A chave NUNCA sai do navegador — o servidor continua
// sem acesso ao material criptográfico (E2E preservada).

const DB_NAME = "real-backup-keys";
const STORE = "keys";
const VERSION = 1;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDB();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

export async function saveDeviceKey(userId: string, key: CryptoKey): Promise<void> {
  try {
    const raw = await crypto.subtle.exportKey("raw", key);
    await withStore("readwrite", (s) => s.put(raw, userId));
  } catch {
    // best-effort; ignore se o navegador bloquear IndexedDB
  }
}

export async function loadDeviceKey(userId: string): Promise<CryptoKey | null> {
  try {
    const raw = (await withStore<ArrayBuffer | undefined>("readonly", (s) => s.get(userId))) as
      | ArrayBuffer
      | undefined;
    if (!raw) return null;
    return await crypto.subtle.importKey("raw", raw, { name: "AES-GCM", length: 256 }, true, [
      "encrypt",
      "decrypt",
    ]);
  } catch {
    return null;
  }
}

export async function clearDeviceKey(userId: string): Promise<void> {
  try {
    await withStore("readwrite", (s) => s.delete(userId));
  } catch {
    /* ignore */
  }
}