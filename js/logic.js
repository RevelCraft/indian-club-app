export const SIDES = { left: 'Left', right: 'Right', both: 'Both', alt: 'Alternating' };
const ALL = Object.keys(SIDES);
export const CLUBS = { '': 'Not set', heavy: 'Heavy Club', light: 'Light Club' };
export const clubTag = r => r.club ? `<em class="club ${r.club}">${CLUBS[r.club]}</em>` : '';

// [id, name, sides]. Fixed ids keep a restored backup from duplicating the built-ins.
export const STARTERS = [
  ['pendulum', 'Pendulum swing', ALL], ['inward', 'Inward circle', ALL], ['outward', 'Outward circle', ALL],
  ['parallel', 'Parallel swing', ['both']], ['front-wrist', 'Front wrist circle', ALL],
  ['head-wrist', 'Behind-the-head wrist circle', ALL], ['inside-mill', 'Inside mill', ALL],
  ['outside-mill', 'Outside mill', ALL], ['reverse-mill', 'Reverse mill', ALL],
  ['shield-cast', 'Shield cast', ['left', 'right', 'alt']],
].map(([id, name, sides], order) => ({ id: 'mv-' + id, name, sides, order }));

export const uid = () => crypto.randomUUID();
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const clock = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
// "1:10" or plain seconds.
export const parseTime = str => String(str).split(':').map(Number).reduce((total, n) => total * 60 + n, 0);
// Digits fill from the right as you type: 1, 1 0 shows 0:01, 0:10. Same as the sandbag app.
export function liveTime(input) {
  input.addEventListener('focus', () => setTimeout(() => input.select(), 0));
  input.addEventListener('input', () => {
    const d = input.value.replace(/\D/g, '').replace(/^0+/, '').slice(-4);
    input.value = d ? `${+d.slice(0, -2) || 0}:${d.slice(-2).padStart(2, '0')}` : '';
  });
}
export function targetText({ mode, value, side }) {
  if (mode === 'time') return clock(value);
  return `${value} rep${value === 1 ? '' : 's'}${side === 'alt' || side === 'both' ? ' each arm' : ''}`;
}
export const stepText = s => s.rest
  ? `${clock(s.value)} · ${s.auto ? 'Starts next automatically' : 'Waits for you'}`
  : `${SIDES[s.side]} · ${targetText(s)}`;

export function copyName(name, taken) {
  let n = `${name} copy`, i = 2;
  while (taken.includes(n)) n = `${name} copy ${i++}`;
  return n;
}

export const lbText = w => `${w} pound${w === 1 ? '' : 's'}`;
const spokenTime = sec => [[Math.floor(sec / 60), 'minute'], [sec % 60, 'second']]
  .filter(([n]) => n).map(([n, u]) => `${n} ${u}${n === 1 ? '' : 's'}`).join(' ');
const SPOKEN_SIDES = { left: 'Left side', right: 'Right side', both: 'Both clubs', alt: 'Alternating' };

// The whole run, one entry per movement performed. `weights` is per step and repeats every round.
export function buildQueue(routine, weights, names, cues = new Map()) {
  const rounds = routine.rounds || 1;
  const queue = Array.from({ length: rounds }, (_, r) => routine.steps.map((s, i) => ({
    name: names.get(s.movementId) || s.name, movementId: s.movementId, side: s.side, mode: s.mode, value: s.value,
    weight: weights[i], round: r + 1, rounds, first: i === 0, rest: !!s.rest, auto: !!s.auto, cues: cues.get(s.movementId) || '',
  }))).flat();
  // A rest keeps the weight you're holding, so a weight change is announced after it.
  let held = queue.find(x => !x.rest)?.weight;
  for (const x of queue) x.rest ? x.weight = held : held = x.weight;
  return queue;
}
export function announcement(it, weightChanged) {
  return [
    it.first && it.rounds > 1 ? `Round ${it.round} of ${it.rounds}` : '',
    `Your next movement is ${it.name}`,
    SPOKEN_SIDES[it.side],
    it.mode === 'time' ? spokenTime(it.value) : targetText(it),
    weightChanged ? `${lbText(it.weight)} per club` : '',
  ].filter(Boolean).join('. ') + '.';
}

// Readable rows for the Sessions tab, one per movement.
export function rowsFor(s) {
  const d = new Date(s.startedAt), two = n => String(n).padStart(2, '0');
  const head = [s.id, `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, `${two(d.getHours())}:${two(d.getMinutes())}`,
    s.routineName, s.status === 'early' ? 'Ended early' : 'Complete', clock(s.durationSec), s.weight];
  const result = { done: 'Done', skipped: 'Skipped', partial: 'Ended early' };
  const items = s.items.length ? s.items : [null];
  const cells = x => [x.round, x.name, x.rest ? '' : SIDES[x.side], x.rest ? `${targetText(x)} (rested ${clock(x.seconds)})` : targetText(x), x.rest ? '' : x.weight, result[x.status]];
  return items.map(x => [...head, ...(x ? cells(x) : ['', '', '', '', '', '']), s.notes || '']);
}
