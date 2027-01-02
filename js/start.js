// Questions asked between tapping Start and the first countdown: club weight, then per-movement changes.
import { db } from './db.js';
import { sheet, closeSheet, toast } from './ui.js';
import { esc, stepText, buildQueue, clubTag } from './logic.js';
import { startRun } from './run.js';

const $ = id => document.getElementById(id);
const clean = v => { const n = Math.round(+v); return n > 0 && n <= 100 ? n : null; };
const stepper = (id, value) => `<div class="stepper"><button class="step" data-a="adj" data-v="${id}:-1" aria-label="Lighter">−</button>
  <input id="${id}" class="num tnum" type="number" inputmode="numeric" step="1" value="${value}">
  <button class="step" data-a="adj" data-v="${id}:1" aria-label="Heavier">+</button></div>`;
const adj = v => { const [id, d] = v.split(':'); $(id).value = Math.max(1, Math.min(100, Math.round(+$(id).value) + +d)); };

export async function askStart(routine, onExit) {
  const moves = await db.all('movements');
  const names = new Map(moves.map(m => [m.id, m.name])), cues = new Map(moves.map(m => [m.id, m.cues]));
  // This routine's weight from history. A routine you haven't done gets the last weight used anywhere.
  const before = (await db.all('sessions')).filter(s => s.routineId === routine.id).sort((a, b) => b.startedAt - a.startedAt)[0];
  const mine = clean(before?.weight);
  const last = mine || clean(await db.get('weight')) || 2;
  let base = last;
  const go = async weights => {
    closeSheet();
    await db.set('weight', base);
    startRun(routine, buildQueue(routine, weights, names, cues), base, onExit);
  };

  sheet(`<h3>Weight per club</h3><p class="muted">${esc(routine.name)} ${clubTag(routine)}</p>${routine.desc ? `<p class="desc-full">${esc(routine.desc)}</p>` : ''}${stepper('w', last)}<p class="muted center">pounds · ${mine ? 'your last time on this routine' : 'first time on this routine'}</p>
    <button class="btn primary xl" data-a="ok">Continue</button>`, {
    adj,
    ok: () => {
      const w = clean($('w').value);
      if (!w) return toast('Enter the weight in pounds');
      base = w; ask();
    },
  });
  const ask = () => sheet(`<h3>Adjust weight for individual movements?</h3><p class="muted">Every movement is set to ${base} lb.</p>
    <button class="btn primary xl" data-a="no">No, start</button>
    <button class="btn secondary xl" data-a="yes">Yes, adjust</button>`, { no: () => go(routine.steps.map(() => base)), yes: list });
  const list = () => sheet(`<h3>Weight by movement</h3>${routine.rounds > 1 ? '<p class="muted">Applies to every round.</p>' : ''}
    <div class="wlist">${routine.steps.map((s, i) => s.rest ? '' : `<div class="wrow"><span><b>${i + 1}. ${esc(names.get(s.movementId) || s.name)}</b><small>${stepText(s)}</small></span>${stepper('w' + i, base)}</div>`).join('')}</div>
    <button class="btn primary xl" data-a="start">Start</button>`, {
    adj,
    start: () => {
      const weights = routine.steps.map((s, i) => s.rest ? base : clean($('w' + i).value));
      if (weights.includes(null)) return toast('Enter every weight in pounds');
      go(weights);
    },
  });
}
