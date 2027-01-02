// Past sessions, and the pieces the end-of-routine screen shares with them.
import { db } from './db.js';
import { show, confirmSheet, icon } from './ui.js';
import { backupStates, onSync } from './sync.js';
import { SIDES, esc, clock, targetText, lbText } from './logic.js';

const when = t => new Date(t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const time = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

export function itemList(log) {
  const rounds = new Set(log.items.map(x => x.round)).size;
  return `<div class="list">${log.items.map((x, i) => {
    const mark = x.status === 'skipped' ? 'Skipped' : x.status === 'partial' ? `Ended early${x.seconds ? ` at ${clock(x.seconds)}` : ''}` : '';
    const head = (rounds > 1 || x.round > 1) && x.round !== log.items[i - 1]?.round ? `<p class="eyebrow round-head">Round ${x.round}</p>` : '';
    return `${head}<div class="sum-row"><span><b>${esc(x.name)}</b><small>${x.rest ? `Rested ${clock(x.seconds)} · set to ${targetText(x)}` : `${SIDES[x.side]} · ${targetText(x)} · ${x.weight} lb`}</small></span><em>${mark}</em></div>`;
  }).join('')}</div>`;
}

export const notesField = log => `<label class="field notes"><span>Notes (optional)</span><textarea id="notes" rows="3" maxlength="2000" placeholder="How did it feel?">${esc(log.notes || '')}</textarea></label>`;
// Saves as you type, so leaving the screen or closing the app keeps the note.
export function keepNotes(log) {
  document.getElementById('app').oninput = e => {
    if (e.target.id !== 'notes') return;
    log.notes = e.target.value;
    db.put('sessions', log);
  };
}

const LABELS = { synced: 'Backed up', error: 'Backup failed, retrying', waiting: 'Not backed up yet' };
async function paintDots() {
  if (!document.querySelector('.sync[data-id]')) return;
  const states = await backupStates(await db.all('sessions'));
  document.querySelectorAll('.sync[data-id]').forEach(el => {
    const state = states.get(el.dataset.id);
    el.className = `sync ${state}`; el.title = LABELS[state]; el.setAttribute('aria-label', LABELS[state]);
  });
}
onSync(paintDots);

export async function historyScreen(onExit) {
  const all = (await db.all('sessions')).sort((a, b) => b.startedAt - a.startedAt);
  show(`<div class="page">
    <div class="topbar"><button class="icon-btn" data-a="back" aria-label="Back">${icon.back}</button><span class="brand">History</span></div>
    ${all.length ? `<div class="list">${all.map(s => `<button class="hist-row" data-a="open" data-v="${s.id}">
        <span><b>${esc(s.routineName)}</b><small>${when(s.startedAt)} · ${time(s.startedAt)}</small>
          <small>${clock(s.durationSec)} · ${s.weight} lb${s.status === 'early' ? ' · <i>Ended early</i>' : ''}</small>
          ${s.notes?.trim() ? `<small class="note-line">${esc(s.notes.trim())}</small>` : ''}</span><i class="sync" role="img" data-id="${s.id}"></i></button>`).join('')}</div>`
      : '<div class="empty"><p class="eyebrow">History</p><h1 class="hero">No sessions yet</h1><p class="muted">Finish a routine and it shows up here.</p></div>'}
  </div>`, {
    back: onExit,
    open: id => detail(all.find(s => s.id === id), () => historyScreen(onExit)),
  }, { back: onExit });
  setTimeout(paintDots, 200); // after the screen transition
}

function detail(log, back) {
  show(`<div class="page">
    <div class="topbar"><button class="icon-btn" data-a="back" aria-label="Back">${icon.back}</button><span class="brand">Session</span></div>
    <h1 class="hero sm">${esc(log.routineName)}</h1>
    <p class="muted">${when(log.startedAt)} · ${time(log.startedAt)}</p>
    <p class="muted">Total ${clock(log.durationSec)} · Club weight ${lbText(log.weight)}${log.status === 'early' ? ' · Ended early' : ''}</p>
    ${notesField(log)}
    <p class="eyebrow mt">Movements</p>
    ${log.items.length ? itemList(log) : '<p class="muted">No movements logged.</p>'}
    <button class="btn danger-ghost mt" data-a="del">Delete session</button>
  </div>`, {
    back,
    del: async () => {
      if (!await confirmSheet({ title: 'Delete session?', body: `${esc(log.routineName)}, ${when(log.startedAt)} at ${time(log.startedAt)}. Its notes go with it.`, yes: 'Delete', danger: true })) return;
      await db.remove('sessions', log); back();
    },
  }, { back });
  keepNotes(log);
}
