/**
 * Tiny IndexedDB helper for audio kept on the phone (unsent recordings, and
 * in demo mode all recordings). Audio is stored as ArrayBuffer + type,
 * which works on older iPhones that could not store Blobs.
 */
const DB = "demngal";
const STORE = "audio";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => {
      db.close();
      resolve(req.result as T);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function putAudio(id: string, blob: Blob): Promise<void> {
  const data = await blob.arrayBuffer();
  await run("readwrite", (s) => s.put({ data, type: blob.type }, id));
}

export async function getAudio(id: string): Promise<Blob | null> {
  try {
    const v = await run<{ data: ArrayBuffer; type: string } | undefined>("readonly", (s) => s.get(id));
    return v ? new Blob([v.data], { type: v.type }) : null;
  } catch {
    return null;
  }
}

export async function deleteAudio(id: string): Promise<void> {
  try {
    await run("readwrite", (s) => s.delete(id));
  } catch {
    /* ignore */
  }
}

export async function clearAudio(): Promise<void> {
  try {
    await run("readwrite", (s) => s.clear());
  } catch {
    /* ignore */
  }
}
