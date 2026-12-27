// Beeps (Web Audio, from the sandbag app), spoken cues, and lowering other apps' music while speaking.
let ctx, out, muted = false;
export function unlockAudio() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
}
function bus() {
  if (!out) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 0; comp.ratio.value = 12; comp.attack.value = 0.001; comp.release.value = 0.05;
    out = ctx.createGain(); out.gain.value = 2.2;
    out.connect(comp).connect(ctx.destination);
  }
  return out;
}
function beep(freq, dur, vol = 0.9) {
  if (!ctx || muted) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.type = 'square'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus());
  o.start(t); o.stop(t + dur + 0.02);
}
export const cue = {
  count: () => beep(1800, 0.15),
  go: () => { beep(2500, 0.4); beep(3150, 0.4, 0.5); },
};

// A looping 3 second tone makes Android lower other audio. Confirmed on the Pixel 10 phone test.
function duckFile() {
  const rate = 8000, n = rate * 3, v = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (at, t) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  text(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin(2 * Math.PI * 100 * i / rate) * 60, true);
  return URL.createObjectURL(new Blob([v], { type: 'audio/wav' }));
}
let duckUrl, player;
function unduck() {
  if (!player) return;
  // Removing the source, not only pausing, lets the music come back up.
  player.pause(); player.removeAttribute('src'); player.load(); player = null;
}
function duck() {
  unduck();
  player = new Audio(duckUrl ||= duckFile());
  player.loop = true;
  player.play().catch(() => {});
}

let current = 0, timer, utterance;
export function hush() {
  current++; clearTimeout(timer); unduck();
  window.speechSynthesis?.cancel();
}
// Calls done() once when the voice finishes, fails, or never reports back.
export function say(text, done = () => {}) {
  hush();
  if (muted || !window.speechSynthesis) return done();
  const id = current;
  const finish = () => { if (id !== current) return; current++; clearTimeout(timer); unduck(); done(); };
  duck();
  utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.onend = utterance.onerror = finish;
  speechSynthesis.speak(utterance);
  timer = setTimeout(finish, 3000 + text.length * 90);
}
export function setMuted(m) { muted = m; }
export const isMuted = () => muted;
