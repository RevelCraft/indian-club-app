export const SIDES = { left: 'Left', right: 'Right', both: 'Both', alt: 'Alternating' };
const ALL = Object.keys(SIDES);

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
export function targetText({ mode, value, side }) {
  if (mode === 'time') return clock(value);
  return `${value} rep${value === 1 ? '' : 's'}${side === 'alt' || side === 'both' ? ' each arm' : ''}`;
}
export const stepText = s => `${SIDES[s.side]} · ${targetText(s)}`;

export function copyName(name, taken) {
  let n = `${name} copy`, i = 2;
  while (taken.includes(n)) n = `${name} copy ${i++}`;
  return n;
}
