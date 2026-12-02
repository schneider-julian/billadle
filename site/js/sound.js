// Soundeffekte per Web Audio – synthetisiert, keine Audiodateien.

let ctx = null;
let enabled = true;
let noise = null;

export function setSoundEnabled(on) {
  enabled = Boolean(on);
}

function audio() {
  if (!enabled) return null;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq, at, dur, { type = 'sine', gain = 0.06 } = {}) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const osc = a.createOscillator();
  const vol = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  vol.gain.setValueAtTime(0.0001, t);
  vol.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  vol.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(vol).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** Rattern eines Bondruckers: gefiltertes Rauschen in kurzen Stößen. */
function printer(duration = 0.95) {
  const a = audio();
  if (!a) return;
  if (!noise) {
    noise = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = a.currentTime;
  const src = a.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const band = a.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 2600;
  band.Q.value = 0.8;
  const vol = a.createGain();
  vol.gain.setValueAtTime(0.0001, t);
  for (let s = 0; s < duration; s += 0.034) {
    vol.gain.setValueAtTime(0.035 + Math.random() * 0.02, t + s);
    vol.gain.setValueAtTime(0.003, t + s + 0.016);
  }
  vol.gain.setValueAtTime(0.0001, t + duration);
  src.connect(band).connect(vol).connect(a.destination);
  src.start(t);
  src.stop(t + duration + 0.05);
}

export const sfx = {
  /** Scanner-Piep */
  beep: () => tone(2400, 0, 0.09, { type: 'square', gain: 0.028 }),
  error: () => {
    tone(196, 0, 0.11, { type: 'square', gain: 0.02 });
    tone(196, 0.14, 0.11, { type: 'square', gain: 0.02 });
  },
  win: () => {
    tone(1046.5, 0, 0.14);
    tone(1318.5, 0.11, 0.14);
    tone(1568, 0.22, 0.34);
  },
  lose: () => {
    tone(392, 0, 0.18, { type: 'triangle', gain: 0.08 });
    tone(294, 0.18, 0.38, { type: 'triangle', gain: 0.08 });
  },
  print: () => printer(),
};
