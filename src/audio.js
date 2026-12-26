/**
 * Gentle procedural Web Audio ambience & SFX for Sunmeadow Haven.
 * Zero external audio files required; unlocks cleanly on first user gesture.
 */

export function createAudio() {
  let ctx = null;
  let masterGain = null;
  let ambienceGain = null;
  let sfxGain = null;
  let noiseBuffer = null;
  let pinkBuffer = null;
  let unlocked = false;
  let muted = false;
  let ambienceStarted = false;
  let lastFootstepAt = 0;

  const MASTER_LEVEL = 0.52;

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    ctx = new AudioCtx();

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : MASTER_LEVEL;
    masterGain.connect(ctx.destination);

    ambienceGain = ctx.createGain();
    ambienceGain.gain.value = 0.32;
    ambienceGain.connect(masterGain);

    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.72;
    sfxGain.connect(masterGain);

    noiseBuffer = createWhiteNoiseBuffer(ctx, 2.0);
    pinkBuffer = createPinkNoiseBuffer(ctx, 4.0);

    return ctx;
  }

  function createWhiteNoiseBuffer(audioCtx, seconds) {
    const length = Math.floor(audioCtx.sampleRate * seconds);
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function createPinkNoiseBuffer(audioCtx, seconds) {
    const length = Math.floor(audioCtx.sampleRate * seconds);
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
      data[i] = Math.max(-1, Math.min(1, sample));
    }
    return buffer;
  }

  function startAmbience() {
    if (!ctx || ambienceStarted || !pinkBuffer) return;
    ambienceStarted = true;

    // 1. Soft rolling ocean surf (filtered pink noise with slow LFO tide swell)
    const surfSrc = ctx.createBufferSource();
    surfSrc.buffer = pinkBuffer;
    surfSrc.loop = true;

    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = 'lowpass';
    surfFilter.frequency.value = 340;
    surfFilter.Q.value = 0.7;

    const surfGain = ctx.createGain();
    surfGain.gain.value = 0.48;

    const tideLfo = ctx.createOscillator();
    tideLfo.type = 'sine';
    tideLfo.frequency.value = 0.11; // ~9s rolling tide cycle
    const tideFilterDepth = ctx.createGain();
    tideFilterDepth.gain.value = 210;
    const tideGainDepth = ctx.createGain();
    tideGainDepth.gain.value = 0.24;

    tideLfo.connect(tideFilterDepth);
    tideFilterDepth.connect(surfFilter.frequency);
    tideLfo.connect(tideGainDepth);
    tideGainDepth.connect(surfGain.gain);

    surfSrc.connect(surfFilter);
    surfFilter.connect(surfGain);
    surfGain.connect(ambienceGain);

    surfSrc.start();
    tideLfo.start();

    // 2. Gentle warm coastal breeze shimmer
    const breezeSrc = ctx.createBufferSource();
    breezeSrc.buffer = pinkBuffer;
    breezeSrc.loop = true;

    const breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'bandpass';
    breezeFilter.frequency.value = 1050;
    breezeFilter.Q.value = 1.4;

    const breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.08;

    const breezeLfo = ctx.createOscillator();
    breezeLfo.type = 'sine';
    breezeLfo.frequency.value = 0.075;
    const breezeFreqDepth = ctx.createGain();
    breezeFreqDepth.gain.value = 340;
    const breezeGainDepth = ctx.createGain();
    breezeGainDepth.gain.value = 0.045;

    breezeLfo.connect(breezeFreqDepth);
    breezeFreqDepth.connect(breezeFilter.frequency);
    breezeLfo.connect(breezeGainDepth);
    breezeGainDepth.connect(breezeGain.gain);

    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(ambienceGain);

    breezeSrc.start(ctx.currentTime + 0.1);
    breezeLfo.start();
  }

  function unlock() {
    const audioCtx = ensureContext();
    if (!audioCtx) return false;

    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    if (!ambienceStarted) {
      startAmbience();
    }

    unlocked = true;
    applyMuteRamp();
    return true;
  }

  function applyMuteRamp() {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const target = muted ? 0 : MASTER_LEVEL;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(target, now, 0.045);
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    applyMuteRamp();
    return muted;
  }

  function toggleMute() {
    unlock();
    muted = !muted;
    applyMuteRamp();
    if (!muted) {
      playSoftTick();
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function canPlaySfx() {
    if (muted || !unlocked || !ctx || ctx.state !== 'running') return false;
    return true;
  }

  function playSoftTick() {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.045);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  function playNoiseBurst(freq, q, duration, peakGain, filterType = 'bandpass', freqEnd = null) {
    if (!noiseBuffer || !ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const offset = Math.random() * Math.max(0.1, noiseBuffer.duration - duration - 0.05);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      filter.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
    }
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.012, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(sfxGain);
    src.start(now, offset, duration + 0.02);
  }

  function playFootstep(surface = 'grass') {
    if (!canPlaySfx()) return;
    const nowMs = performance.now();
    if (nowMs - lastFootstepAt < 90) return;
    lastFootstepAt = nowMs;

    const jitter = 0.92 + Math.random() * 0.16;
    const now = ctx.currentTime;

    switch (surface) {
      case 'shallow_water':
      case 'mid_water':
      case 'deep_water': {
        playNoiseBurst(1250 * jitter, 1.4, 0.13, 0.16, 'bandpass', 2200 * jitter);
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(280 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(520 * jitter, now + 0.065);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.045, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
        osc.connect(g);
        g.connect(sfxGain);
        osc.start(now);
        osc.stop(now + 0.09);
        break;
      }
      case 'wet_sand': {
        playNoiseBurst(900 * jitter, 0.9, 0.095, 0.12, 'bandpass', 1350 * jitter);
        break;
      }
      case 'sand': {
        playNoiseBurst(1450 * jitter, 0.75, 0.085, 0.1, 'highpass');
        break;
      }
      case 'wood': {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(165 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(82 * jitter, now + 0.075);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.18, now + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
        osc.connect(g);
        g.connect(sfxGain);
        osc.start(now);
        osc.stop(now + 0.095);
        playNoiseBurst(520 * jitter, 1.5, 0.045, 0.06, 'bandpass');
        break;
      }
      case 'stone':
      case 'cliff': {
        playNoiseBurst(1900 * jitter, 2.4, 0.045, 0.11, 'bandpass');
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(240 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(135 * jitter, now + 0.04);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.08, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
        osc.connect(g);
        g.connect(sfxGain);
        osc.start(now);
        osc.stop(now + 0.055);
        break;
      }
      case 'dirt': {
        playNoiseBurst(640 * jitter, 0.9, 0.07, 0.12, 'lowpass');
        break;
      }
      case 'grass':
      default: {
        playNoiseBurst(860 * jitter, 1.1, 0.065, 0.085, 'bandpass');
        break;
      }
    }
  }

  function playRoll() {
    if (!canPlaySfx()) return;
    const now = ctx.currentTime;
    if (noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.6;
      filter.frequency.setValueAtTime(340, now);
      filter.frequency.exponentialRampToValueAtTime(1180, now + 0.09);
      filter.frequency.exponentialRampToValueAtTime(280, now + 0.25);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(sfxGain);
      src.start(now, Math.random() * 0.8, 0.28);
    }
  }

  function playInteract() {
    if (!canPlaySfx()) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 -> E5 -> G5 warm cozy triad
    notes.forEach((freq, i) => {
      const start = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.14 - i * 0.02, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  return {
    unlock,
    toggleMute,
    setMuted,
    isMuted,
    playFootstep,
    playRoll,
    playInteract,
  };
}
