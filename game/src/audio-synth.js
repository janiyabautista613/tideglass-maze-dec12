// Procedural WebAudio sounds for Tideglass: pearl chimes, the brass key, the sluice gate
// clanking open, a sentry bite, the win fanfare and soft ambient bubbles. No audio files,
// everything is synthesized, and M or the speaker button mutes it.

let audioContext = null;
let muted = false;

/** Lazily create the AudioContext on the first user gesture (browser autoplay rules). */
export function ensureAudioStarted() {
  if (audioContext === null) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (Ctor) audioContext = new Ctor();
  }
  if (audioContext && audioContext.state === 'suspended') audioContext.resume();
  return audioContext !== null;
}

export function isAudioMuted() { return muted; }
export function toggleAudioMuted() { muted = !muted; return muted; }

/** One enveloped oscillator note; the building block of every Tideglass sound. */
function playTone({ frequency, endFrequency = null, type = 'sine', seconds = 0.18, volume = 0.16, delay = 0 }) {
  if (muted || !ensureAudioStarted()) return;
  const start = audioContext.currentTime + delay;
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  if (endFrequency !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), start + seconds);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(gain).connect(audioContext.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

/** Filtered noise burst for splashes and the gate clank. */
function playNoiseBurst({ seconds = 0.25, volume = 0.12, delay = 0, lowpassHz = 900 }) {
  if (muted || !ensureAudioStarted()) return;
  const start = audioContext.currentTime + delay;
  const frames = Math.floor(audioContext.sampleRate * seconds);
  const buffer = audioContext.createBuffer(1, frames, audioContext.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const source = audioContext.createBufferSource();
  source.buffer = buffer;
  const filter = audioContext.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = lowpassHz;
  const gain = audioContext.createGain();
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(audioContext.destination);
  source.start(start);
}

export function playPearlChime(combo = 0) {
  const base = 880 * Math.pow(1.059, Math.min(combo, 8));
  playTone({ frequency: base, type: 'sine', seconds: 0.22, volume: 0.15 });
  playTone({ frequency: base * 1.5, type: 'sine', seconds: 0.3, volume: 0.1, delay: 0.06 });
}

export function playKeyPickupSound() {
  playTone({ frequency: 1320, type: 'triangle', seconds: 0.14, volume: 0.16 });
  playTone({ frequency: 1760, type: 'triangle', seconds: 0.24, volume: 0.16, delay: 0.09 });
}

export function playGateOpenSound() {
  playNoiseBurst({ seconds: 0.4, volume: 0.16, lowpassHz: 500 });
  playTone({ frequency: 140, endFrequency: 70, type: 'square', seconds: 0.35, volume: 0.07 });
  playTone({ frequency: 523, type: 'triangle', seconds: 0.3, volume: 0.12, delay: 0.18 });
}

export function playSentryBiteSound() {
  playTone({ frequency: 320, endFrequency: 90, type: 'sawtooth', seconds: 0.28, volume: 0.14 });
  playNoiseBurst({ seconds: 0.18, volume: 0.1, lowpassHz: 1400 });
}

export function playAirWarningSound() {
  playTone({ frequency: 660, type: 'sine', seconds: 0.12, volume: 0.1 });
  playTone({ frequency: 660, type: 'sine', seconds: 0.12, volume: 0.1, delay: 0.18 });
}

export function playWinFanfare() {
  const notes = [523, 659, 784, 1047, 784, 1047];
  notes.forEach((frequency, i) => {
    playTone({ frequency, type: 'triangle', seconds: 0.34, volume: 0.16, delay: i * 0.13 });
  });
  playNoiseBurst({ seconds: 0.7, volume: 0.05, delay: 0.2, lowpassHz: 2400 });
}

export function playLoseSound() {
  playTone({ frequency: 392, endFrequency: 196, type: 'triangle', seconds: 0.8, volume: 0.15 });
  playNoiseBurst({ seconds: 0.9, volume: 0.08, lowpassHz: 600 });
}

export function playBubbleSound() {
  playTone({ frequency: 400 + Math.random() * 500, endFrequency: 900, type: 'sine', seconds: 0.09, volume: 0.025 });
}

export function playButtonClickSound() {
  playTone({ frequency: 740, type: 'triangle', seconds: 0.08, volume: 0.1 });
}
