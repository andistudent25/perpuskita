// ============================================================
// services/sounds.js — bunyi perpustakaan yang disintesis
// dengan WebAudio (tanpa file audio): halaman dibalik,
// buku ditarik dari rak, dan bunyi sukses lembut.
// Bunyi hanya dibuat setelah interaksi pengguna (klik),
// sesuai kebijakan autoplay browser.
// ============================================================

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}
export function isMuted() {
  return muted;
}

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Desis kertas: noise putih disaring bandpass yang menyapu naik.
export function pageFlipSound() {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  const dur = 0.28;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.1;
  filter.frequency.setValueAtTime(900, ac.currentTime);
  filter.frequency.exponentialRampToValueAtTime(2600, ac.currentTime + dur);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.16, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start();
}

// Bunyi buku ditarik dari rak: gesekan rendah + ketukan kayu.
export function bookPullSound() {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  const dur = 0.4;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
  }
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(700, ac.currentTime);
  filter.frequency.exponentialRampToValueAtTime(240, ac.currentTime + dur);
  const gain = ac.createGain();
  gain.gain.value = 0.22;
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start();

  const osc = ac.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150, ac.currentTime + dur * 0.75);
  osc.frequency.exponentialRampToValueAtTime(80, ac.currentTime + dur);
  const og = ac.createGain();
  og.gain.setValueAtTime(0.18, ac.currentTime + dur * 0.75);
  og.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur + 0.08);
  osc.connect(og).connect(ac.destination);
  osc.start(ac.currentTime + dur * 0.75);
  osc.stop(ac.currentTime + dur + 0.1);
}

// Bunyi sukses dua nada lembut.
export function successSound() {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  [660, 880].forEach((freq, i) => {
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = ac.createGain();
    const start = ac.currentTime + i * 0.13;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);
    osc.connect(gain).connect(ac.destination);
    osc.start(start);
    osc.stop(start + 0.36);
  });
}

// Langkah kaki pelan di lantai kayu.
export function stepSound() {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(95, ac.currentTime);
  osc.frequency.exponentialRampToValueAtTime(55, ac.currentTime + 0.09);
  gain.gain.setValueAtTime(0.05, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.1);
  osc.connect(gain).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + 0.11);
}
