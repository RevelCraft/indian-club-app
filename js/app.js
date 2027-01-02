import { db } from './db.js';
import { show, sheet, closeSheet, confirmSheet, initUI, icon, toast } from './ui.js';
import { historyScreen } from './history.js';
import { settingsScreen, backupBanner } from './settings.js';
import { onSync, syncNow, startSync } from './sync.js';
import { startUpdates, onUpdate, updateBanner, applyUpdate } from './update.js';
import { askStart } from './start.js';
import { dragSort } from './drag.js';
import { SIDES, CLUBS, STARTERS, clubTag, clock, parseTime, liveTime, uid, esc, stepText, copyName } from './logic.js';

const byName = (a, b) => a.name.localeCompare(b.name);
const movements = async () => (await db.all('movements')).sort(byName);
const moves = r => r.steps.filter(s => !s.rest);
const topbar = (title, back) => `<div class="topbar">${back ? `<button class="icon-btn" data-a="back" aria-label="Back">${icon.back}</button>` : ''}<span class="brand">${title}</span>${back ? '' : `<button class="icon-btn" data-a="history" aria-label="History">${icon.history}</button><button class="icon-btn" data-a="library" aria-label="Movements">${icon.list}</button><button class="icon-btn" data-a="settings" aria-label="Settings">${icon.gear}</button>`}</div>`;
const $ = id => document.getElementById(id);

// ---------- home ----------
async function home() {
  const routines = (await db.all('routines')).sort(byName);
  const names = new Map((await db.all('movements')).map(m => [m.id, m.name]));
  const find = id => routines.find(r => r.id === id);
  show(`<div class="page">
    ${topbar('Clubs')}
    <div id="update">${updateBanner()}</div>
    <div id="backup">${backupBanner()}</div>
    ${routines.length ? `<div class="list">${routines.map(r => `<div class="routine">
        <div class="routine-top"><button class="item-main" data-a="edit" data-v="${r.id}"><b>${esc(r.name)}</b>${clubTag(r)}<small>${moves(r).length} movement${moves(r).length === 1 ? '' : 's'}${r.rounds > 1 ? ` · ${r.rounds} rounds` : ''} · ${esc([...new Set(moves(r).map(s => names.get(s.movementId) || s.name))].slice(0, 3).join(', '))}</small>${r.desc ? `<small class="desc">${esc(r.desc)}</small>` : ''}</button>
          <button class="icon-btn" data-a="copy" data-v="${r.id}" aria-label="Copy ${esc(r.name)}">${icon.repeat}</button>
          <button class="icon-btn stop" data-a="del" data-v="${r.id}" aria-label="Delete ${esc(r.name)}">${icon.trash}</button></div>
        <button class="btn primary" data-a="start" data-v="${r.id}">Start</button></div>`).join('')}</div>`
      : `<div class="empty"><p class="eyebrow">Indian clubs</p><h1 class="hero">Build your first routine</h1><p class="muted">Chain movements in any order, each with a time or rep target.</p></div>`}
    <div class="foot-space"></div>
    <div class="sticky-foot"><button class="btn primary xl" data-a="create">New routine</button></div>
  </div>`, {
    history: () => historyScreen(home),
    library: () => library(),
    update: () => applyUpdate(),
    retry: () => { toast('Trying again'); syncNow(); },
    settings: () => settingsScreen(home),
    start: id => askStart(find(id), home),
    create: () => editor({ id: uid(), name: '', steps: [] }),
    edit: id => editor(structuredClone(find(id))),
    copy: async id => {
      const r = find(id);
      await db.put('routines', { ...r, id: uid(), name: copyName(r.name, routines.map(x => x.name)) });
      toast('Routine copied'); home();
    },
    del: async id => {
      const r = find(id);
      if (!await confirmSheet({ title: 'Delete routine?', body: `"${esc(r.name)}" will be removed.`, yes: 'Delete', danger: true })) return;
      await db.remove('routines', r); home();
    },
  });
}

// ---------- routine editor ----------
function editor(r) {
  r.rounds ||= 1;
  r.desc ||= '';
  r.club ||= '';
  const original = JSON.stringify(r);
  let lib = [];
  const nameOf = s => lib.find(m => m.id === s.movementId)?.name || s.name;
  const dirty = () => JSON.stringify(r) !== original;

  const leave = async () => {
    if (dirty() && !await confirmSheet({ title: 'Discard changes?', yes: 'Discard', no: 'Keep editing', danger: true })) return;
    home();
  };
  const draw = (instant = true) => show(`<div class="page">
    ${topbar(JSON.parse(original).steps.length ? 'Edit routine' : 'New routine', true)}
    <label class="field name-field"><span>Name</span><input id="rname" type="text" maxlength="60" placeholder="Morning flow" value="${esc(r.name)}"></label>
    <label class="field desc-field"><span>Description (optional)</span><textarea id="rdesc" rows="3" maxlength="1000" placeholder="Goal, focus, form cues">${esc(r.desc)}</textarea></label>
    <p class="muted small">Club (optional)</p>
    <div class="seg club-seg">${Object.entries(CLUBS).map(([k, label]) => `<button class="${k === r.club ? 'on' : ''}" data-a="club" data-v="${k}">${label}</button>`).join('')}</div>
    <div class="list" id="steps">${r.steps.map((s, i) => `<div class="step-card">
      <button class="grip" data-i="${i}" aria-label="Drag to reorder ${esc(nameOf(s))}">${icon.grip}</button>
      <button class="item-main" data-a="change" data-v="${i}"><b>${i + 1}. ${esc(nameOf(s))}</b><small>${stepText(s)}</small></button>
      <button class="icon-btn" data-a="dup" data-v="${i}" aria-label="Repeat">${icon.repeat}</button>
      <button class="icon-btn stop" data-a="rm" data-v="${i}" aria-label="Remove">${icon.close}</button>
    </div>`).join('')}</div>
    <button class="btn secondary" data-a="add">Add movement</button>
    <div class="rounds"><span><b>Rounds</b><small>Times through the whole list</small></span>
      <button class="step" data-a="rounds" data-v="-1" aria-label="Fewer rounds">−</button>
      <b id="rcount" class="tnum">${r.rounds || 1}</b>
      <button class="step" data-a="rounds" data-v="1" aria-label="More rounds">+</button></div>
    <div class="foot-space"></div>
    <div class="sticky-foot"><button class="btn primary xl" data-a="save">Save routine</button></div>
  </div>`, actions, { back: leave, instant });

  const move = (i, to) => { r.steps.splice(to, 0, ...r.steps.splice(i, 1)); redraw(); };
  const redraw = () => {
    const y = scrollY; draw(); scrollTo(0, y);
    dragSort($('steps'), move);
  };
  const actions = {
    back: leave,
    club: (k, button) => { r.club = k; [...button.parentElement.children].forEach(b => b.classList.toggle('on', b === button)); },
    rounds: d => { r.rounds = Math.max(1, Math.min(20, (r.rounds || 1) + +d)); $('rcount').textContent = r.rounds; },
    dup: i => { r.steps.splice(+i + 1, 0, { ...r.steps[+i], id: uid() }); redraw(); },
    rm: i => { r.steps.splice(+i, 1); redraw(); },
    add: () => sheet(`<h3>Add movement</h3><div class="pick"><button class="btn secondary rest-pick" data-a="rest">Rest</button>${lib.map(m => `<button class="btn secondary" data-a="m" data-v="${m.id}">${esc(m.name)}</button>`).join('') || '<p class="muted">Your library is empty. Add a movement from the home screen.</p>'}</div>`,
      { rest: () => restSheet({ id: uid(), movementId: 'rest', name: 'Rest', rest: true, auto: false, mode: 'time', value: r.steps.findLast(s => s.rest)?.value || 60 }, s => { r.steps.push(s); redraw(); }),
        m: id => {
        const m = lib.find(x => x.id === id), prev = moves(r).at(-1);
        stepSheet(m.name, m.sides, { id: uid(), movementId: m.id, name: m.name, side: m.sides.includes('both') ? 'both' : m.sides[0], mode: prev?.mode || 'time', value: prev?.value || 30 }, s => { r.steps.push(s); redraw(); });
      } }),
    change: i => {
      const s = r.steps[+i], m = lib.find(x => x.id === s.movementId);
      if (s.rest) return restSheet({ ...s }, out => { r.steps[+i] = out; redraw(); });
      stepSheet(nameOf(s), m?.sides || [s.side], { ...s }, out => { r.steps[+i] = out; redraw(); }, m?.cues);
    },
    save: async () => {
      r.name = r.name.trim();
      r.desc = r.desc.trim();
      if (!r.name) { toast('Name your routine'); return $('rname').focus(); }
      if (!moves(r).length) return toast('Add at least one movement');
      r.steps.forEach(s => s.name = nameOf(s));
      await db.put('routines', r); toast('Saved'); home();
    },
  };
  movements().then(m => {
    lib = m; redraw();
  });
  $('app').oninput = e => { if (e.target.id === 'rname') r.name = e.target.value;
    if (e.target.id === 'rdesc') r.desc = e.target.value; };
}

// Length of a rest, and what happens when it runs out.
function restSheet(s, done) {
  const read = () => { const v = Math.round(parseTime($('val').value)); if (v > 0) s.value = Math.min(v, 3600); };
  const draw = () => sheet(`<h3>Rest</h3>
    <div class="stepper big"><button class="step" data-a="adj" data-v="-5">−5</button><input id="val" class="num tnum" type="text" inputmode="numeric" autocomplete="off" value="${clock(s.value)}"><button class="step" data-a="adj" data-v="5">+5</button></div>
    <p class="muted center">minutes : seconds</p>
    <p class="muted small">When time is up</p>
    <div class="seg"><button class="${s.auto ? '' : 'on'}" data-a="auto" data-v="">Wait for me</button><button class="${s.auto ? 'on' : ''}" data-a="auto" data-v="1">Start automatically</button></div>
    <button class="btn primary" data-a="ok">Done</button>`, {
    adj: d => { read(); s.value = Math.max(1, Math.min(3600, s.value + +d)); $('val').value = clock(s.value); },
    auto: v => { read(); s.auto = !!v; draw(); },
    ok: () => { read(); closeSheet(); done(s); },
  }, () => {
    liveTime($('val'));
    $('val').onchange = () => { read(); $('val').value = clock(s.value); };
  });
  draw();
}

// Side and target for one step.
function stepSheet(title, sides, s, done, cues) {
  if (!sides.includes(s.side)) s.side = sides[0];
  const remembered = { time: 30, reps: 10, [s.mode]: s.value };
  const step = () => s.mode === 'time' ? 5 : 1;
  const read = () => { const el = $('val'); const v = el && Math.round(parseTime(el.value)); if (v > 0) s.value = Math.min(v, 3600); };
  const shown = () => s.mode === 'time' ? clock(s.value) : s.value;
  const draw = () => sheet(`<h3>${esc(title)}</h3>${cues ? `<p class="desc-full">${esc(cues)}</p>` : ''}
    ${sides.length > 1 ? `<div class="seg">${sides.map(k => `<button class="${k === s.side ? 'on' : ''}" data-a="side" data-v="${k}">${SIDES[k]}</button>`).join('')}</div>` : `<p class="muted">${SIDES[s.side]}</p>`}
    <div class="seg"><button class="${s.mode === 'time' ? 'on' : ''}" data-a="mode" data-v="time">Time</button><button class="${s.mode === 'reps' ? 'on' : ''}" data-a="mode" data-v="reps">Reps</button></div>
    <div class="stepper big"><button class="step" data-a="adj" data-v="-1">−${step()}</button><input id="val" class="num tnum" type="text" inputmode="numeric" autocomplete="off" value="${shown()}"><button class="step" data-a="adj" data-v="1">+${step()}</button></div>
    <p class="muted center">${s.mode === 'time' ? 'minutes : seconds' : s.side === 'alt' || s.side === 'both' ? 'reps each arm' : 'reps'}</p>
    <button class="btn primary" data-a="ok">Done</button>`, {
    side: k => { read(); s.side = k; draw(); },
    mode: k => { read(); remembered[s.mode] = s.value; s.mode = k; s.value = remembered[k]; draw(); },
    adj: d => { read(); s.value = Math.max(1, Math.min(3600, s.value + d * step())); $('val').value = shown(); },
    ok: () => { read(); closeSheet(); done(s); },
  }, () => {
    if (s.mode !== 'time') return;
    liveTime($('val'));
    $('val').onchange = () => { read(); $('val').value = shown(); }; // 0:70 becomes 1:10
  });
  draw();
}

// ---------- movement library ----------
async function library() {
  const lib = await movements();
  show(`<div class="page">
    ${topbar('Movements', true)}
    <div class="list">${lib.map(m => `<div class="item">
      <button class="item-main" data-a="edit" data-v="${m.id}"><b>${esc(m.name)}</b><small>${m.sides.map(k => SIDES[k]).join(' · ')}</small>${m.cues ? `<small class="desc">${esc(m.cues)}</small>` : ''}</button>
      <button class="icon-btn stop" data-a="del" data-v="${m.id}" aria-label="Remove ${esc(m.name)}">${icon.trash}</button></div>`).join('')}</div>
    <div class="foot-space"></div>
    <div class="sticky-foot"><button class="btn primary xl" data-a="add">Add movement</button></div>
  </div>`, {
    back: () => home(),
    add: () => movementSheet({ id: uid(), name: '', sides: Object.keys(SIDES), order: Date.now() }, lib),
    edit: id => movementSheet(lib.find(m => m.id === id), lib),
    del: async id => {
      const m = lib.find(x => x.id === id);
      const used = (await db.all('routines')).filter(r => r.steps.some(s => s.movementId === id)).length;
      if (!await confirmSheet({ title: 'Remove movement?', body: used ? `"${esc(m.name)}" stays in the ${used} routine${used === 1 ? '' : 's'} that already use${used === 1 ? 's' : ''} it.` : `"${esc(m.name)}" will be removed.`, yes: 'Remove', danger: true })) return;
      await db.remove('movements', m); library();
    },
  }, { back: home });
}
function movementSheet(m, lib) {
  const isNew = !lib.includes(m);
  sheet(`<h3>${isNew ? 'Add movement' : 'Edit movement'}</h3>
    <label class="field"><span>Name</span><input id="mname" type="text" maxlength="60" value="${esc(m.name)}"></label>
    <div>${Object.entries(SIDES).map(([k, label]) => `<label class="check"><input type="checkbox" value="${k}" ${m.sides.includes(k) ? 'checked' : ''}>${label}</label>`).join('')}</div>
    <label class="field desc-field"><span>Description/Cues (optional)</span><textarea id="mcues" rows="4" maxlength="500" placeholder="Technique, setup, things to watch">${esc(m.cues || '')}</textarea></label>
    <button class="btn primary" data-a="ok">Save</button>`, {
    ok: async () => {
      const name = $('mname').value.trim();
      const sides = [...document.querySelectorAll('#sheet .check input:checked')].map(x => x.value);
      if (!name) return toast('Name the movement');
      if (!sides.length) return toast('Pick at least one side option');
      if (lib.some(x => x.id !== m.id && x.name.toLowerCase() === name.toLowerCase())) return toast('That name already exists');
      await db.put('movements', { ...m, name, sides, cues: $('mcues').value.trim() });
      closeSheet(); library();
    },
  });
}

async function seed() {
  if (await db.get('seeded')) return;
  // updatedAt 0: a fresh install never overrides renamed or removed movements in a backup.
  for (const m of STARTERS) await db.putRaw('movements', { ...m, updatedAt: 0 });
  await db.set('seeded', true);
}

initUI();
onSync((now, before) => {
  const el = $('backup');
  if (el) el.innerHTML = backupBanner();
  if (now.error && !before.error) toast('Backup failed. It will retry.');
});
seed().then(home).then(startSync);
navigator.storage?.persist?.();
onUpdate(() => { const el = $('update'); if (el) el.innerHTML = updateBanner(); });
startUpdates();
