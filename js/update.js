// Update checking. A new version downloads in the background and waits until you tap Update.
let reg, ready = false, requested = false;
const listeners = new Set();
export const onUpdate = fn => listeners.add(fn);
export const updateReady = () => ready;

function found() {
  // With no controller this is the first install, not an update.
  if (!navigator.serviceWorker.controller || ready) return;
  ready = true;
  listeners.forEach(fn => fn());
}
const settled = worker => new Promise(res => {
  if (worker.state !== 'installing') return res();
  worker.addEventListener('statechange', () => worker.state !== 'installing' && res());
});

export async function startUpdates() {
  if (!navigator.serviceWorker) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => requested && location.reload());
  reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => null)
    || await navigator.serviceWorker.getRegistration(); // offline: use the one already installed
  if (!reg) return;
  const watch = worker => worker && settled(worker).then(() => reg.waiting && found());
  reg.addEventListener('updatefound', () => watch(reg.installing));
  watch(reg.installing);
  if (reg.waiting) found();
  navigator.serviceWorker.ready.then(r => r.active.postMessage('fill'));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reg.update().catch(() => {}));
}

export async function checkForUpdate() {
  if (!reg) throw new Error('Updates aren’t available in this browser');
  try { await reg.update(); } catch { throw new Error('Couldn’t check. Are you online?'); }
  const worker = reg.installing;
  if (worker) {
    await settled(worker);
    if (worker.state === 'redundant') throw new Error('The download failed. Try again.');
  }
  if (reg.waiting) found();
  return ready;
}
export function applyUpdate() {
  requested = true;
  if (reg.waiting) reg.waiting.postMessage('skip');
  else location.reload(); // already switched over
}

export const updateBanner = () => ready
  ? `<div class="notice"><span><b>Update available</b><small>Your routines and history stay.</small></span><button class="btn small primary" data-a="update">Update</button></div>`
  : '';
