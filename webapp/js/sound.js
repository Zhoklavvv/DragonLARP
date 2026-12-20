/* Синтезированные звуковые эффекты на WebAudio: без внешних файлов.
   Звук выключен по умолчанию? Нет — включён, но переключатель запоминается. */

import storage from "./storage.js?v=20261217k";

const MUTE_KEY = "dm_sound_muted";
const listeners = new Set();

let audio = null;
let master = null;
let noiseBuffer = null;
let muted = readMuted();

function readMuted() {
  try {
    return storage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

function saveMuted(value) {
  try {
    storage.setItem(MUTE_KEY, value ? "1" : "0");
  } catch {
    /* приватный режим */
  }
}

export function isMuted() {
  return muted;
}

export function onSoundChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setMuted(value) {
  muted = Boolean(value);
  saveMuted(muted);
  if (muted && audio && master) {
    try {
      master.gain.setTargetAtTime(0, audio.currentTime, 0.01);
    } catch {
      /* noop */
    }
  }
  for (const fn of listeners) {
    try {
      fn(muted);
    } catch (err) {
      console.error(err);
    }
  }
}

export function toggleSound() {
  setMuted(!muted);
  return muted;
}

function ensureAudio() {
  if (muted) return null;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audio) {
      audio = new Ctx();
      master = audio.createGain();
      master.gain.value = 0.85;
      master.connect(audio.destination);
    }
    if (audio.state === "suspended") {
      audio.resume().catch(() => {});
    }
    return audio;
  } catch {
    return null;
  }
}

function getNoise(a) {
  if (noiseBuffer) return noiseBuffer;
  const length = Math.floor(a.sampleRate * 1.2);
  const buffer = a.createBuffer(1, length, a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buffer;
  return buffer;
}

function tone(freq, dur, { type = "sine", gain = 0.07, when = 0, slideTo = null, attack = 0.006 } = {}) {
  const a = ensureAudio();
  if (!a) return;
  const t0 = a.currentTime + when;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freq), t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(attack, dur * 0.4));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

function noise(dur, { gain = 0.04, freq = 1800, q = 1, type = "bandpass", when = 0, slideTo = null } = {}) {
  const a = ensureAudio();
  if (!a) return;
  const t0 = a.currentTime + when;
  const src = a.createBufferSource();
  src.buffer = getNoise(a);
  const filter = a.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(freq, t0);
  if (slideTo) filter.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
  filter.Q.value = q;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.03);
}

function arp(freqs, step, { type = "triangle", gain = 0.07, dur = 0.22, when = 0 } = {}) {
  freqs.forEach((freq, i) => {
    tone(freq, dur, { type, gain, when: when + i * step });
  });
}

const SOUNDS = {
  click: () => tone(240, 0.05, { type: "triangle", gain: 0.05, slideTo: 190 }),
  tap: () => {
    tone(500 + Math.random() * 90, 0.05, { type: "triangle", gain: 0.045, slideTo: 760 });
    noise(0.03, { gain: 0.02, freq: 2400, q: 2 });
  },
  buy: () => arp([784, 988, 1319], 0.055, { type: "triangle", gain: 0.065, dur: 0.16 }),
  spin: () => {
    tone(130, 0.35, { type: "sawtooth", gain: 0.035, slideTo: 320 });
    noise(0.3, { gain: 0.03, freq: 1800, q: 0.8 });
  },
  reel: () => {
    tone(760, 0.035, { type: "square", gain: 0.03, slideTo: 520 });
    noise(0.035, { gain: 0.025, freq: 2600, q: 2 });
  },
  win: () => arp([523.25, 659.25, 783.99, 1046.5], 0.085, { type: "triangle", gain: 0.075, dur: 0.22 }),
  bigwin: () => {
    arp([523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093], 0.075, {
      type: "sawtooth",
      gain: 0.04,
      dur: 0.3,
    });
    arp([261.63, 392, 523.25], 0, { type: "triangle", gain: 0.07, dur: 0.9 });
    noise(0.55, { gain: 0.028, freq: 5200, when: 0.42, type: "highpass" });
  },
  lose: () => tone(300, 0.28, { type: "sawtooth", gain: 0.05, slideTo: 120 }),
  cashout: () => arp([659.25, 880, 1174.66], 0.06, { type: "triangle", gain: 0.08, dur: 0.2 }),
  crashStart: () => {
    tone(160, 1.1, { type: "sawtooth", gain: 0.032, slideTo: 640 });
    noise(1.0, { gain: 0.018, freq: 900, slideTo: 2400 });
  },
  crash: () => {
    noise(0.7, { gain: 0.11, freq: 500, q: 0.6, type: "lowpass", slideTo: 120 });
    tone(120, 0.55, { type: "sawtooth", gain: 0.085, slideTo: 38 });
  },
  coinFlip: () => {
    for (let i = 0; i < 7; i += 1) {
      tone(900 + (i % 2) * 160, 0.035, { type: "triangle", gain: 0.035, when: i * 0.11 });
    }
  },
  coin: () => {
    tone(988, 0.07, { type: "square", gain: 0.045 });
    tone(1319, 0.18, { type: "square", gain: 0.045, when: 0.07 });
  },
  wheel: () => {
    for (let i = 0; i < 18; i += 1) {
      tone(620 + (i % 3) * 45, 0.025, { type: "square", gain: 0.024, when: i * 0.06 + i * i * 0.0022 });
    }
  },
  drop: () => tone(420, 0.09, { type: "sine", gain: 0.05, slideTo: 260 }),
  peg: () => tone(1100 + Math.random() * 500, 0.025, { type: "triangle", gain: 0.018 }),
  caseOpen: () => {
    noise(0.55, { gain: 0.035, freq: 400, slideTo: 3200, q: 0.7 });
    tone(180, 0.55, { type: "sawtooth", gain: 0.028, slideTo: 720 });
  },
  upgradeSpin: () => {
    tone(160, 1.5, { type: "sawtooth", gain: 0.035, slideTo: 880 });
    for (let i = 0; i < 12; i += 1) {
      tone(300 + i * 55, 0.03, { type: "square", gain: 0.02, when: i * 0.11 });
    }
  },
  error: () => {
    tone(170, 0.09, { type: "square", gain: 0.05 });
    tone(140, 0.12, { type: "square", gain: 0.05, when: 0.1 });
  },
};

export function play(name, opts = {}) {
  if (muted) return;
  try {
    if (name === "reveal") {
      const rank = Number(opts.rank) || 0;
      if (rank >= 4) SOUNDS.bigwin();
      else if (rank >= 2) arp([392, 523.25, 659.25, 783.99], 0.08, { type: "triangle", gain: 0.07, dur: 0.24 });
      else arp([440, 554.37], 0.08, { type: "triangle", gain: 0.06, dur: 0.18 });
      return;
    }
    const fn = SOUNDS[name];
    if (fn) fn(opts);
  } catch {
    /* звук не должен ломать игру */
  }
}
