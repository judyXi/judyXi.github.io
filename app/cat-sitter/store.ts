// 只存在這台裝置的瀏覽器：字放 localStorage，照片放 IndexedDB。沒有任何一行會連網。
import { STORAGE_KEY, type Sheet } from "./sheet";

export function loadText(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
/** 存成功回傳存進去的那串字，存不了（無痕、空間滿）回 null */
export function saveSheet(s: Sheet): string | null {
  const text = JSON.stringify(s);
  try {
    window.localStorage.setItem(STORAGE_KEY, text);
    return text;
  } catch {
    return null;
  }
}

const DB = "cat-sitter";
const PHOTOS = "photos";

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(PHOTOS);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.onblocked = () => no(new Error("blocked"));
  });
}
async function run<T>(mode: IDBTransactionMode, job: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((ok, no) => {
      const tx = db.transaction(PHOTOS, mode);
      const r = job(tx.objectStore(PHOTOS));
      tx.oncomplete = () => ok(r.result);
      tx.onerror = tx.onabort = () => no(tx.error);
    });
  } finally {
    db.close();
  }
}

// 每張照片一個新編號，存進去就不再改。換照片是換編號，不會有兩隻貓指到同一張還互相蓋掉的情況。
// 存成 ArrayBuffer：有些 iPhone 的無痕模式不收 Blob。
export async function putPhoto(id: string, blob: Blob): Promise<boolean> {
  try {
    const bytes = await blob.arrayBuffer();
    await run("readwrite", (s) => s.put(bytes, id));
    return true;
  } catch {
    return false;
  }
}
export async function getPhoto(id: string): Promise<Blob | null> {
  try {
    const v = await run<unknown>("readonly", (s) => s.get(id));
    return v instanceof ArrayBuffer ? new Blob([v], { type: "image/jpeg" }) : null;
  } catch {
    return null;
  }
}
/** 沒有貓在用的照片，從裝置裡刪掉 */
export async function sweepPhotos(keep: ReadonlySet<string>): Promise<void> {
  try {
    const all = await run("readonly", (s) => s.getAllKeys());
    for (const k of all) if (!keep.has(String(k))) await run("readwrite", (s) => s.delete(k));
  } catch {
    // 沒有 IndexedDB 就沒有東西要清
  }
}
export async function wipeAll(): Promise<void> {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 本來就沒存進去
  }
  await sweepPhotos(new Set());
}
