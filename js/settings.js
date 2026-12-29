// Countdown length and Google Sheets backup.
import { db } from './db.js';
import { show, confirmSheet, toast, icon } from './ui.js';
import { checkForUpdate, applyUpdate, updateReady } from './update.js';
import { esc } from './logic.js';
import { syncStatus, syncNow, connect, disconnect, restore, backupConfig, onSync } from './sync.js';

const $ = id => document.getElementById(id);
const when = t => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function backupBanner() {
  const s = syncStatus();
  if (!s.on || !s.error) return '';
  return `<div class="alert"><div><b>Backup failed</b><p>${esc(s.error)}. Your data is safe on this phone. Retrying automatically.</p></div>
    <button class="btn small secondary" data-a="retry">Retry now</button></div>`;
}
function statusLine() {
  const s = syncStatus();
  if (s.error) return `<span class="warn-txt">Failed: ${esc(s.error)}. ${s.pending} item${s.pending === 1 ? '' : 's'} waiting.</span>`;
  return s.at ? `Last backup ${when(s.at)}` : 'Connected';
}
onSync(() => { const el = $('bstatus'); if (el) el.innerHTML = statusLine(); });

export async function settingsScreen(onExit, needKey = false) {
  const prefs = { countdown: 5, muted: false, ...await db.get('prefs') };
  const c = await backupConfig();
  const again = () => settingsScreen(onExit);

  show(`<div class="page">
    <div class="topbar"><button class="icon-btn" data-a="back" aria-label="Back">${icon.back}</button><span class="brand">Settings</span></div>
    <p class="eyebrow">Countdown</p>
    <p class="muted">Used before the first movement, after rep movements, skips and weight changes. After a timed movement, the next one is announced early and starts right away.</p>
    <div class="stepper big"><button class="step" data-a="adj" data-v="-1">−</button><b id="cd" class="num tnum">${prefs.countdown}</b><button class="step" data-a="adj" data-v="1">+</button></div>

    <p class="eyebrow mt">Google Sheets backup</p>
    ${c.url ? `<p class="muted" id="bstatus">${statusLine()}</p>
      <button class="btn secondary mt" data-a="now">Back up now</button>
      <button class="btn secondary gap" data-a="restore">Restore from backup</button>
      <button class="btn ghost gap" data-a="off">Disconnect</button>`
    : `<p class="muted">Paste the web app URL from your Sheet’s script.</p>
      <label class="field"><span>Apps Script URL</span><input id="url" type="url" autocomplete="off" placeholder="https://script.google.com/macros/s/…/exec"></label>
      <div id="keyrow" ${needKey ? '' : 'hidden'}><label class="field"><span>Secret key from your Sheet</span><input id="key" type="text" autocomplete="off"></label></div>
      <button class="btn primary mt" data-a="connect">Connect</button>`}

    <p class="eyebrow mt">App</p>
    <button class="btn ${updateReady() ? 'primary' : 'secondary'}" data-a="${updateReady() ? 'update' : 'check'}">${updateReady() ? 'Update now' : 'Check for updates'}</button>
    <p class="version">Version ${self.APP_VERSION}</p>
  </div>`, {
    back: onExit,
    update: () => applyUpdate(),
    check: async (_, button) => {
      button.disabled = true;
      try {
        if (await checkForUpdate()) { button.textContent = 'Update now'; button.dataset.a = 'update'; button.className = 'btn primary'; toast('Update available'); }
        else toast('You’re up to date');
      } catch (e) { toast(e.message); }
      button.disabled = false;
    },
    adj: d => { prefs.countdown = Math.max(3, Math.min(60, prefs.countdown + +d)); $('cd').textContent = prefs.countdown; db.set('prefs', prefs); },
    connect: async () => {
      toast('Connecting…');
      try { await connect($('url').value, $('key').value); toast('Connected'); again(); }
      catch (e) {
        if (e.code !== 'badkey') return toast(e.message);
        $('keyrow').hidden = false;
        toast('This Sheet already has a key. Paste it below.');
      }
    },
    now: async () => { await syncNow(); toast(syncStatus().error ? 'Backup failed' : 'Backed up'); },
    restore: async () => {
      if (!await confirmSheet({ title: 'Restore from backup?', body: 'Merges the Sheet with this phone. The newer copy of each item wins.', yes: 'Restore' })) return;
      try { const n = await restore(); toast(n ? `Restored ${n} item${n === 1 ? '' : 's'}` : 'Already up to date'); }
      catch (e) { toast(`Restore failed: ${e.message}`); }
    },
    off: async () => {
      if (!await confirmSheet({ title: 'Disconnect backup?', body: 'Your Sheet and the data on this phone stay as they are.', yes: 'Disconnect', danger: true })) return;
      await disconnect(); again();
    },
  }, { back: onExit });
}
