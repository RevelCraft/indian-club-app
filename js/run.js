// Running a routine: countdown, movement, weight changes, pause, skip, end, and the session log.
import { db } from './db.js';
import { show, confirmSheet, closeSheet, icon } from './ui.js';
import { SIDES, uid, esc, clock, targetText, lbText, announcement } from './logic.js';
import { itemList, notesField, keepNotes } from './history.js';
import { cue, say, hush, unlockAudio, setMuted, isMuted } from './audio.js';

let R = null; // the run in progress

export async function startRun(routine, queue, baseWeight, onExit) {
  unlockAudio();
  const prefs = { countdown: 5, muted: false, ...await db.get('prefs') };
  setMuted(prefs.muted);
  R = {
    queue, i: 0, held: queue[0].weight, prefs, onExit, phase: '', paused: false, ending: false,
    log: { id: uid(), routineId: routine.id, routineName: routine.name, weight: baseWeight, startedAt: Date.now(), status: 'early', items: [], notes: '', durationSec: 0 },
  };
  R.timer = setInterval(tick, 100);
  document.addEventListener('visibilitychange', visibility);
  wake(true);
  begin(queue[0].weight !== baseWeight);
}

// ---------- phases ----------
// `flow` is true when a timed movement ran out: the next one was already announced, so it starts at once.
function next(flow = false) {
  R.i++;
  if (R.i >= R.queue.length) return finish('done');
  R.paused = false;
  if (R.queue[R.i].weight !== R.held) return weightChange();
  if (flow) return work();
  begin(false);
}
// A movement gets the countdown. A rest starts straight away.
function begin(changed) {
  const it = R.queue[R.i];
  if (!it.rest) return countdown(changed);
  R.held = it.weight; R.paused = false;
  work(); say(announcement(it, false));
}
const waiting = it => it.rest && !it.auto; // a rest that ends only when you tap
function weightChange() {
  R.phase = 'weight'; R.paused = true;
  draw();
  say(`Weight change. ${lbText(R.queue[R.i].weight)} per club.`);
}
function countdown(changed) {
  const it = R.queue[R.i];
  R.phase = 'count'; R.paused = false; R.changed = changed; R.held = it.weight;
  R.left = R.prefs.countdown * 1000; R.last = Date.now(); R.spoken = false; R.shown = null; R.worked = 0;
  draw();
  const token = R.token = uid();
  say(announcement(it, changed), () => { if (R?.token === token) R.spoken = true; });
}
// The next movement, if it can be announced early: this one is timed and the clubs stay the same.
function upNext() {
  const it = R.queue[R.i], after = R.queue[R.i + 1];
  return it.mode === 'time' && !waiting(it) && after && after.weight === it.weight ? after : null;
}
function announceNext() {
  say(announcement(upNext(), false));
}
function work() {
  R.phase = 'work'; R.worked = 0; R.last = Date.now(); R.shown = null; R.announced = false; R.over = false;
  cue.go(); draw();
}
function tick() {
  if (!R || R.paused) return;
  const now = Date.now(), delta = now - R.last, it = R.queue[R.i];
  R.last = now;
  if (R.phase === 'count') {
    R.left = Math.max(0, R.left - delta);
    const n = Math.ceil(R.left / 1000);
    if (n !== R.shown && n > 0 && n <= 3) cue.count();
    R.shown = n;
    const el = document.getElementById('big');
    if (el) el.textContent = Math.max(1, n); // holds at 1 until the voice finishes
    if (!R.left && R.spoken) work();
  } else if (R.phase === 'work') {
    R.worked += delta;
    if (it.mode !== 'time') return;
    const left = Math.max(0, it.value - Math.floor(R.worked / 1000));
    if (left !== R.shown && left > 0 && left <= 3 && R.shown !== null) cue.count();
    R.shown = left;
    const el = document.getElementById('big');
    if (el) el.textContent = R.over ? `+${clock(Math.floor(R.worked / 1000) - it.value)}` : clock(left);
    if (!left && waiting(it)) return restOver();
    if (!left) { record('done'); return next(true); }
    const after = upNext();
    // Long cues start a little earlier so they finish before the 3, 2, 1 beeps.
    if (after && !R.announced && left <= (announcement(after, false).length > 85 ? 12 : 10)) {
      R.announced = true; draw(); announceNext();
    }
  }
}

function restOver() {
  if (R.over) return;
  R.over = true; cue.go(); draw();
  const after = R.queue[R.i + 1];
  say(after ? `Rest over. Next: ${after.name}. ${after.rest ? '' : SIDES[after.side]}` : 'Rest over.');
}

// ---------- logging ----------
function record(status) {
  const { name, movementId, side, mode, value, weight, round, rest } = R.queue[R.i];
  const seconds = R.phase === 'work' ? Math.round(R.worked / 1000) : 0;
  R.log.items.push({ name, movementId, side, mode, value, weight, round, status, seconds, ...(rest && { rest }) });
  save();
}
function save() {
  R.log.durationSec = Math.round((Date.now() - R.log.startedAt) / 1000);
  if (R.log.items.length) db.put('sessions', R.log); // saved as it happens, so a closed app loses nothing
}

// ---------- controls ----------
function pause() {
  if (R.paused) return;
  tick(); if (!R || R.paused) return;
  R.paused = true; hush(); draw();
}
function resume() {
  // A paused or weight-change countdown starts over, with its cue.
  if (R.phase === 'weight') return countdown(true);
  if (R.phase === 'count') return countdown(R.changed);
  R.paused = false; R.last = Date.now(); draw();
  if (R.announced) announceNext(); // pausing cut the cue off
}
function skip() { hush(); record('skipped'); next(); }
async function end() {
  if (R.ending) return closeSheet();
  R.ending = true;
  const wasRunning = !R.paused;
  pause();
  const yes = await confirmSheet({ title: 'End routine?', body: 'What you’ve done is saved.', yes: 'End routine', no: 'Keep going', danger: true });
  if (!R) return;
  R.ending = false;
  if (yes) {
    if (R.phase === 'work') record('partial');
    return finish('early');
  }
  if (wasRunning && document.visibilityState === 'visible') resume();
}
function finish(status) {
  const { log, onExit } = R;
  R.log.status = status; save();
  clearInterval(R.timer);
  document.removeEventListener('visibilitychange', visibility);
  hush(); wake(false); closeSheet();
  R = null;
  if (status === 'done') say('Routine complete.');
  summary(log, onExit);
}

// ---------- screen ----------
const cueBox = it => it.cues ? `<p class="run-cues">${esc(it.cues)}</p>` : '';
function draw() {
  const it = R.queue[R.i], count = R.phase === 'count', reps = it.mode === 'reps';
  const where = `${R.i + 1} of ${R.queue.length}${it.rounds > 1 ? ` · Round ${it.round} of ${it.rounds}` : ''}`;
  let body, foot;
  if (R.phase === 'weight') {
    body = `<p class="run-lead">Weight change</p><div class="run-weight tnum">${it.weight}</div><p class="run-unit">${it.weight === 1 ? 'pound' : 'pounds'} per club</p><p class="run-next">Next: ${esc(it.name)}</p>`;
    foot = `<button class="run-btn huge go" data-a="resume">Resume</button>`;
  } else if (it.rest) {
    const after = R.queue[R.i + 1], wait = waiting(it), secs = Math.floor(R.worked / 1000);
    body = `<h1 class="run-name">${R.over ? 'Rest over' : 'Rest'}</h1>
      <div id="big" class="run-big tnum ${R.over ? 'over' : ''}">${R.over ? `+${clock(secs - it.value)}` : clock(Math.max(0, it.value - secs))}</div>
      ${after && (wait || R.announced) ? `<div class="run-upnext"><small>Your next movement is</small><b>${esc(after.name)}</b>${after.rest ? '' : `<span>${SIDES[after.side]} · ${targetText(after)}</span>`}</div>${cueBox(after)}` : ''}
      ${R.paused ? '<p class="run-flag">Paused</p>' : ''}`;
    foot = `${wait && !R.paused ? `<button class="run-btn huge go" data-a="done">${after ? 'Next movement' : 'Finish'}</button>` : ''}
      <button class="run-btn ${wait && !R.paused ? '' : 'huge'} ${R.paused ? 'go' : ''}" data-a="${R.paused ? 'resume' : 'pause'}">${R.paused ? 'Resume' : 'Pause'}</button>`;
  } else {
    const big = count ? Math.max(1, Math.ceil(R.left / 1000))
      : reps ? it.value : clock(Math.max(0, it.value - Math.floor(R.worked / 1000)));
    body = `${count ? '<p class="run-lead">Your next movement is</p>' : ''}
      <h1 class="run-name">${esc(it.name)}</h1>
      <p class="run-meta">${SIDES[it.side]} · ${lbText(it.weight)}${count ? ` · ${targetText(it)}` : ''}</p>
      ${count && R.changed ? `<p class="run-flag">New weight: ${lbText(it.weight)} per club</p>` : ''}
      ${cueBox(it)}
      <div id="big" class="run-big tnum ${it.cues ? 'with-cues' : ''} ${count ? 'count' : ''} ${!count && reps ? 'reps' : ''}">${big}</div>
      ${!count && reps ? `<p class="run-unit">${it.side === 'alt' || it.side === 'both' ? 'reps each arm' : 'reps'}</p>` : ''}
      ${!count && R.announced ? `<div class="run-upnext"><small>Your next movement is</small><b>${esc(upNext().name)}</b><span>${upNext().rest ? '' : `${SIDES[upNext().side]} · `}${targetText(upNext())}</span></div>` : ''}
      ${R.paused ? '<p class="run-flag">Paused</p>' : ''}`;
    foot = `${!count && reps && !R.paused ? '<button class="run-btn huge go" data-a="done">Done</button>' : ''}
      <button class="run-btn ${reps && !count && !R.paused ? '' : 'huge'} ${R.paused ? 'go' : ''}" data-a="${R.paused ? 'resume' : 'pause'}">${R.paused ? 'Resume' : 'Pause'}</button>`;
  }
  show(`<div class="run">
    <div class="run-top"><button class="run-small stop" data-a="end">End</button><span>${where}</span><button class="run-small" data-a="mute">${isMuted() ? 'Unmute' : 'Mute'}</button></div>
    <div class="run-body">${body}</div>
    <div class="run-foot">${foot}${R.phase === 'work' && waiting(it) && !R.paused ? '' : `<button class="run-small wide" data-a="skip">Skip ${it.rest ? 'rest' : 'this movement'}</button>`}</div>
  </div>`, {
    pause, resume, skip, end,
    done: () => { tick(); record('done'); next(); },
    mute: () => {
      setMuted(!isMuted()); R.prefs.muted = isMuted(); db.set('prefs', R.prefs);
      if (isMuted()) { hush(); R.spoken = true; }
      draw();
    },
  }, { back: end, instant: true });
}

function summary(log, onExit) {
  const done = log.items.filter(x => x.status === 'done' && !x.rest).length;
  show(`<div class="page">
    <div class="sum-head"><p class="eyebrow">${log.status === 'done' ? 'Routine complete' : 'Ended early'}</p>
      <div class="sum-time tnum">${clock(log.durationSec)}</div><p class="muted">${esc(log.routineName)} · ${done} movement${done === 1 ? '' : 's'} done</p></div>
    ${notesField(log)}
    <div class="mt">${itemList(log)}</div>
    <div class="foot-space"></div>
    <div class="sticky-foot"><button class="btn primary xl" data-a="ok">Save</button></div>
  </div>`, { ok: onExit }, { back: onExit, instant: true });
  keepNotes(log);
}

// ---------- phone ----------
let lock = null;
async function wake(on) {
  try {
    if (on && navigator.wakeLock && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    if (!on && lock) { await lock.release(); lock = null; }
  } catch { /* denied or unsupported */ }
}
function visibility() {
  if (!R) return;
  if (document.visibilityState === 'hidden') pause();
  else wake(true);
}
