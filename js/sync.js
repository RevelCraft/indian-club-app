// Google Sheets backup and restore. Uploads whatever changed since the last success, and retries.
import { db, STORES } from './db.js';
import { rowsFor } from './logic.js';

const URL_OK = /^https:\/\/script\.google\.com\/.+\/exec$/;
const listeners = new Set();
export const onSync = fn => listeners.add(fn);
let status = { on: false, error: '', pending: 0, at: 0 };
export const syncStatus = () => status;

const config = async () => ({ url: '', key: '', at: 0, ...await db.get('backup') });
export const backupConfig = config;

async function post(url, body) {
  let res;
  try {
    // text/plain avoids a preflight request, which Apps Script can't answer.
    res = await (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })).json();
  } catch {
    throw new Error(navigator.onLine ? 'Couldn’t reach your Sheet script' : 'You’re offline');
  }
  if (!res.ok) throw Object.assign(new Error(res.error === 'badkey' ? 'The secret key doesn’t match' : res.error), { code: res.error });
  return res;
}

async function dirty() {
  const synced = (await db.get('synced')) || {};
  const out = [];
  for (const store of STORES) for (const x of await db.raw(store)) if (synced[x.id] !== x.updatedAt) out.push({ store, x });
  return out;
}
// 'synced', 'error' or 'waiting' for each record.
export async function backupStates(list) {
  const synced = (await db.get('synced')) || {}, { url } = await config();
  return new Map(list.map(x => [x.id, !url ? 'waiting' : synced[x.id] === x.updatedAt ? 'synced' : status.error ? 'error' : 'waiting']));
}
async function markSynced(list) {
  const synced = (await db.get('synced')) || {};
  list.forEach(x => synced[x.id] = x.updatedAt);
  await db.set('synced', synced);
}
function report(next) {
  const before = status;
  status = next;
  listeners.forEach(fn => fn(status, before));
}

// One job at a time, so a restore never overlaps an upload.
let chain = Promise.resolve();
const queue = job => { const p = chain.then(job); chain = p.catch(() => {}); return p; };

export const syncNow = () => queue(async () => {
  const c = await config();
  if (!c.url) return report({ on: false, error: '', pending: 0, at: 0 });
  let list = await dirty();
  if (!list.length) return report({ on: true, error: '', pending: 0, at: c.at });
  try {
    while (list.length) {
      const batch = list.slice(0, 20);
      await post(c.url, { action: 'push', key: c.key, records: batch.map(({ store, x }) => ({
        store, id: x.id, updatedAt: x.updatedAt, json: JSON.stringify(x),
        rows: store === 'sessions' && !x.deleted ? rowsFor(x) : [],
      })) });
      await markSynced(batch.map(b => b.x));
      list = list.slice(20);
    }
    c.at = Date.now();
    await db.set('backup', c);
    report({ on: true, error: '', pending: 0, at: c.at });
  } catch (e) {
    report({ on: true, error: e.message, pending: list.length, at: c.at });
  }
});

export async function connect(url, key) {
  url = url.trim();
  if (!URL_OK.test(url)) throw new Error('The URL starts with https://script.google.com and ends with /exec');
  const old = await config();
  key = key?.trim() || old.key || crypto.randomUUID() + crypto.randomUUID();
  await post(url, { action: 'ping', key });
  await queue(async () => {
    await db.set('backup', { url, key, at: 0 });
    await db.set('synced', {}); // a new Sheet gets everything
  });
  await syncNow();
}
export async function disconnect() {
  await queue(async () => db.set('backup', { url: '', key: (await config()).key, at: 0 })); // keep the key for reconnecting
  await syncNow();
}

// Merge: the newer copy of each record wins. Nothing on the phone is wiped.
export const restore = () => queue(async () => {
  const c = await config();
  const { records } = await post(c.url, { action: 'pull', key: c.key });
  let count = 0;
  const same = [];
  for (const store of STORES) {
    const local = new Map((await db.raw(store)).map(x => [x.id, x]));
    for (const { data } of records.filter(r => r.store === store)) {
      const mine = local.get(data.id);
      if (!mine || data.updatedAt > mine.updatedAt) {
        await db.putRaw(store, data);
        if (!data.deleted || (mine && !mine.deleted)) count++;
        same.push(data);
      } else if (data.updatedAt === mine.updatedAt) same.push(data);
    }
  }
  await markSynced(same);
  return count;
}).then(async count => { await syncNow(); return count; });

export function startSync() {
  let timer;
  db.onChange = () => { clearTimeout(timer); timer = setTimeout(syncNow, 2000); };
  addEventListener('online', syncNow);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && syncNow());
  setInterval(syncNow, 60000);
  syncNow();
}
