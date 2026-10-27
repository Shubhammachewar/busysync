/**
 * Web Audio API POS Chime Synthesizer
 * Provides crystal-clear, zero-dependency audio feedback for counter operators
 * when Busy ERP vouchers sync in real time.
 */

export function playPosChime() {
  try {
    const isSoundEnabled = localStorage.getItem('busysync_sound_enabled') !== 'false';
    if (!isSoundEnabled) return;

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;

    // First note: 880Hz (A5) gliding to 1320Hz (E6)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, now);
    osc1.frequency.exponentialRampToValueAtTime(1320, now + 0.08);

    gain1.gain.setValueAtTime(0, now);
    gain1.gain.linearRampToValueAtTime(0.18, now + 0.02);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.32);

    // Second chime note: 1760Hz (A6) crisp bell tone
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1760, now + 0.09);

    gain2.gain.setValueAtTime(0, now + 0.09);
    gain2.gain.linearRampToValueAtTime(0.22, now + 0.11);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.09);
    osc2.stop(now + 0.42);
  } catch (_) {
    // Autoplay restrictions or audio device issues handled gracefully
  }
}

export function isAudioEnabled() {
  return localStorage.getItem('busysync_sound_enabled') !== 'false';
}

export function setAudioEnabled(enabled) {
  localStorage.setItem('busysync_sound_enabled', enabled ? 'true' : 'false');
  if (enabled) {
    playPosChime();
  }
}
