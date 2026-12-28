// IndexedDB storage. The name is unique to this app: it shares a web address with the sandbag app.
// Records are never erased. Deleting sets `deleted`, so a later backup merge can't bring them back.
let dbp;
function open() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('clubs', 1);
    r.onupgradeneeded = () => {
      for (const n of ['movements', 'routines', 'sessions']) r.result.createObjectStore(n, { keyPath: 'id' });
      r.result.createObjectStore('kv');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req && req.result);
    t.onerror = t.onabort = () => rej(t.error);
  });
}
export const STORES = ['movements', 'routines', 'sessions'];

export const db = {
  onChange: null, // set by sync.js; fires on every save or delete
  raw: store => tx(store, 'readonly', s => s.getAll()), // includes deleted records, for backup
  putRaw: (store, x) => tx(store, 'readwrite', s => s.put(x)), // keeps updatedAt as given
  all: async store => (await tx(store, 'readonly', s => s.getAll())).filter(x => !x.deleted),
  put: async (store, x) => { await db.putRaw(store, { ...x, updatedAt: Date.now() }); db.onChange?.(); },
  remove: (store, x) => db.put(store, { ...x, deleted: true }),
  get: k => tx('kv', 'readonly', s => s.get(k)),
  set: (k, v) => tx('kv', 'readwrite', s => s.put(v, k)),
};
