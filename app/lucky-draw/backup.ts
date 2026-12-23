// 第二份備份，專門防當機和跳電。
// localStorage 寫了之後，瀏覽器會先放在記憶體裡，過好幾秒才寫到硬碟。實測抽完七秒就斷電，得主還是會不見。
// 所以同一份再寫進 IndexedDB，並要求真的寫到硬碟才算數。打開頁面時兩份都看，用比較新的那份。
// 一樣只存在這台裝置。瀏覽器不給用就安靜略過，抽獎照常。
export type Saved = { at: number; text: string | null };
const NAME = "lucky-draw";
const BOX = "saved";
let opening: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  opening ??= new Promise((done) => {
    const fail = () => {
      opening = null;
      done(null);
    };
    try {
      const r = window.indexedDB.open(NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(BOX);
      r.onerror = fail;
      r.onblocked = fail;
      r.onsuccess = () => {
        const db = r.result;
        db.onclose = () => (opening = null);
        db.onversionchange = () => {
          db.close();
          opening = null;
        };
        done(db);
      };
    } catch {
      fail();
    }
  });
  return opening;
}
const put = (db: IDBDatabase, key: string, next: Saved) =>
  new Promise<void>((done) => {
    try {
      const t = db.transaction(BOX, "readwrite", { durability: "strict" });
      t.oncomplete = t.onerror = t.onabort = () => done();
      const box = t.objectStore(BOX);
      const old = box.get(key) as IDBRequest<Saved | undefined>;
      // 兩個分頁先後寫，晚到的舊資料不能蓋掉新的
      old.onsuccess = () => {
        if (!old.result || old.result.at < next.at) box.put(next, key);
      };
    } catch {
      done();
    }
  });

const waiting = new Map<string, Saved>();
const busy = new Set<string>();
/** 一次寫一份。寫的時候又有新的，就只留最新的那份排隊 */
export async function backup(key: string, next: Saved) {
  waiting.set(key, next);
  if (busy.has(key)) return;
  busy.add(key);
  const db = await open();
  for (let one = waiting.get(key); one; one = waiting.get(key)) {
    waiting.delete(key);
    if (db) await put(db, key, one);
  }
  busy.delete(key);
}
export async function lastBackup(key: string): Promise<Saved | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((done) => {
    try {
      const r = db.transaction(BOX, "readonly").objectStore(BOX).get(key) as IDBRequest<Saved | undefined>;
      r.onsuccess = () => {
        const d = r.result;
        done(d && Number.isFinite(d.at) && (d.text === null || typeof d.text === "string") ? d : null);
      };
      r.onerror = () => done(null);
    } catch {
      done(null);
    }
  });
}
