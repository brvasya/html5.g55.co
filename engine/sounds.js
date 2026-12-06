export function createSounds(assets = {}) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  try { if (AudioContextClass) ctx = new AudioContextClass({ latencyHint: "interactive" }); } catch {}
  const masterGain = ctx ? ctx.createGain() : null;
  const clips = new Map();
  const MAX_VOICES = 24;
  // Reuse gain nodes and decoded clips. Buffer sources are single-use and are
  // disconnected on completion or replacement; media elements are fallback only.
  const voices = Array.from({ length: MAX_VOICES }, () => {
    const gain = ctx ? ctx.createGain() : null;
    gain?.connect(masterGain);
    return { gain, source: null, audio: null, src: "", active: false, volume: 0, order: 0, token: 0, timer: null };
  });
  let muted = false, disposed = false, serial = 0, resuming = null;
  const JUMP_SOUND = assets.jump;
  const DEATH_SOUND = assets.death;
  const HIT_SOUND = assets.hit;
  const DEPLOY_SOUND = assets.deploy;

  if (masterGain) {
    masterGain.gain.value = 1.0;
    masterGain.connect(ctx.destination);
  }

  function resume(force = false) {
    if (!ctx || disposed || ctx.state === "running" || ctx.state === "closed" || (resuming && !force)) return;
    try {
      const pending = ctx.resume().catch(() => {});
      resuming = pending;
      pending.then(() => { if (resuming === pending) resuming = null; });
    } catch {}
  }

  function stopVoice(voice) {
    voice.token++;
    clearTimeout(voice.timer); voice.timer = null;
    if (voice.source) {
      voice.source.onended = null;
      try { voice.source.stop(); } catch {}
      voice.source.disconnect(); voice.source = null;
    }
    if (voice.audio) {
      voice.audio.onended = voice.audio.onerror = null;
      voice.audio.pause();
    }
    voice.active = false;
  }

  function stopAll() {
    voices.forEach(stopVoice);
  }

  function contextChanged() {
    if (ctx.state !== "running") stopAll();
  }
  ctx?.addEventListener("statechange", contextChanged);

  function setMuted(value) {
    muted = Boolean(value);
    if (masterGain && !disposed) {
      const time = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(time);
      masterGain.gain.setTargetAtTime(muted ? 0 : 1, time, 0.012);
    }
    if (muted) stopAll();
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function loadClip(src) {
    if (clips.has(src)) return clips.get(src);
    const clip = { buffer: null, ready: !ctx, promise: Promise.resolve(), cancel: null, retryAt: 0 };
    clips.set(src, clip);
    if (!ctx) return clip;
    const controller = new AbortController();
    let timer;
    const deadline = new Promise(resolve => {
      clip.cancel = () => { clearTimeout(timer); controller.abort(); resolve(null); };
      timer = setTimeout(clip.cancel, 5000);
    });
    const request = (async () => {
      const response = await fetch(src, { signal: controller.signal });
      if (!response.ok) throw new Error("Audio request failed");
      return ctx.decodeAudioData(await response.arrayBuffer());
    })().catch(() => null);
    // Optional audio must never leave the game waiting indefinitely to load.
    clip.promise = Promise.race([request, deadline]).then(buffer => {
      if (!disposed) { clip.buffer = buffer; clip.ready = true; }
    }).finally(() => { clearTimeout(timer); clip.cancel = null; });
    return clip;
  }

  function preload(sources = []) {
    if (disposed) return Promise.resolve();
    return Promise.all([...new Set([JUMP_SOUND, DEATH_SOUND, HIT_SOUND, DEPLOY_SOUND, ...sources].filter(Boolean))]
      .map(src => loadClip(src).promise));
  }

  function acquireVoice(volume) {
    let voice = voices.find(entry => !entry.active);
    if (!voice) {
      voice = voices.reduce((a, b) => b.volume < a.volume || (b.volume === a.volume && b.order < a.order) ? b : a);
      // Distant gunfire must not cut off louder local shots or damage feedback.
      if (voice.volume > volume) return null;
      stopVoice(voice);
    }
    voice.active = true; voice.volume = volume; voice.order = ++serial;
    return voice;
  }

  function now() {
    return ctx ? ctx.currentTime : 0;
  }

  function playShoot(asset, volume = 1.0) {
    if (asset?.fireSound) playFromAsset(asset.fireSound, volume);
  }

  function canPlayProcedural() {
    if (!ctx || disposed || muted || document.hidden) return false;
    resume();
    return ctx.state === "running";
  }

  let explosionNoise = null;

  // Shared procedural blast sound: no additional audio asset is required.
  function playExplosion(distance = 0) {
    if (!canPlayProcedural()) return;
    const t = now();
    const volume = 0.75 / (1 + Math.max(0, distance) / 18);
    if (!explosionNoise) explosionNoise = createNoiseBuffer(0.65);

    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = explosionNoise;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2200, t);
    filter.frequency.exponentialRampToValueAtTime(100, t + 0.6);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start(t);
    source.stop(t + 0.65);

    const low = ctx.createOscillator();
    const lowGain = ctx.createGain();
    low.type = "sine";
    low.frequency.setValueAtTime(100, t);
    low.frequency.exponentialRampToValueAtTime(30, t + 0.45);
    lowGain.gain.setValueAtTime(Math.max(0.001, volume * 0.85), t);
    lowGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    low.connect(lowGain);
    lowGain.connect(masterGain);
    low.onended = () => { low.disconnect(); lowGain.disconnect(); };
    low.start(t);
    low.stop(t + 0.5);
  }

  function playDeploy() {
    playFromAsset(DEPLOY_SOUND);
  }

  function playReload() {
    if (!canPlayProcedural()) return;

    const t = now();
    playClick(t, 1.0, 900, 0.08);
    playClick(t + 0.28, 1.0, 650, 0.08);
    playClick(t + 0.58, 1.0, 1200, 0.1);
  }

  function playPlayerHit() {
    playFromAsset(HIT_SOUND, 1.0);
  }

  function playFootstep(walking = false, speed01 = 1) {
    if (!canPlayProcedural()) return;

    const t = now();

    const low = ctx.createOscillator();
    const lowGain = ctx.createGain();
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    source.buffer = createNoiseBuffer(0.095);

    filter.type = "bandpass";
    filter.frequency.setValueAtTime(walking ? 150 : 230, t);
    filter.Q.setValueAtTime(0.9, t);

    const volume = 1.0;

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume * Math.max(0.65, speed01), t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start(t);
    source.stop(t + 0.12);

    low.type = "sine";
    low.frequency.setValueAtTime(walking ? 85 : 105, t);
    low.frequency.exponentialRampToValueAtTime(walking ? 55 : 70, t + 0.06);

    lowGain.gain.setValueAtTime(0.6, t);
    lowGain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);

    low.connect(lowGain);
    lowGain.connect(masterGain);

    low.onended = () => { low.disconnect(); lowGain.disconnect(); };
    low.start(t);
    low.stop(t + 0.085);
  }

  function playJump() {
    playFromAsset(JUMP_SOUND, 1.0);
  }

  function playPlayerDie() {
    playFromAsset(DEATH_SOUND, 1.0);
  }

  function playClick(startTime, volume, frequency, duration) {
    if (!canPlayProcedural()) return;

    const noise = createNoiseBuffer(duration);
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    source.buffer = noise;

    filter.type = "highpass";
    filter.frequency.setValueAtTime(frequency, startTime);

    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start(startTime);
    source.stop(startTime + duration);
  }

  function playFromAsset(src, volume = 1.0) {
    if (!src || disposed || muted || document.hidden || !Number.isFinite(volume) || volume <= 0) return;
    resume();
    const clip = loadClip(src);
    // Never queue shots behind loading or an interrupted audio context: they
    // would become a delayed burst when decoding/resume finally completes.
    if (!clip.ready || performance.now() < clip.retryAt || (clip.buffer && ctx.state !== "running")) return;
    volume = Math.min(1, volume);
    const voice = acquireVoice(volume);
    if (!voice) return;
    const token = voice.token;
    const finish = () => { if (voice.token === token) stopVoice(voice); };
    try {
      if (clip.buffer) {
        const source = ctx.createBufferSource();
        voice.source = source;
        source.buffer = clip.buffer;
        voice.gain.gain.setValueAtTime(volume, ctx.currentTime);
        source.connect(voice.gain);
        source.onended = finish;
        source.start();
      } else {
        // Browsers without Web Audio, or unsupported/failed decodes, reuse the
        // same bounded pool instead of allocating an Audio element per shot.
        const audio = voice.audio ??= new Audio();
        audio.preload = "auto";
        audio.onended = finish;
        audio.onerror = () => {
          if (voice.token !== token) return;
          clip.retryAt = performance.now() + 5000; finish();
        };
        if (voice.src !== src) { voice.src = src; audio.src = src; }
        else if (audio.error) audio.load();
        audio.currentTime = 0;
        audio.volume = volume; audio.muted = false;
        // Also reclaim a stalled load that produces neither ended nor error.
        voice.timer = setTimeout(finish, 10000);
        audio.play()?.catch(finish);
      }
    } catch { finish(); }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopAll();
    for (const clip of clips.values()) clip.cancel?.();
    clips.clear();
    for (const voice of voices) {
      voice.gain?.disconnect();
      if (voice.audio) {
        voice.audio.removeAttribute("src"); voice.audio.load(); voice.audio = null;
      }
    }
    masterGain?.disconnect();
    ctx?.removeEventListener("statechange", contextChanged);
    if (ctx && ctx.state !== "closed") ctx.close().catch(() => {});
  }

  function createNoiseBuffer(duration) {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    return buffer;
  }

  return {
    resume,
    toggleMute,
    preload,
    stopAll,
    dispose,
    playShoot,
    playExplosion,
    playDeploy,
    playReload,
    playPlayerHit,
    playFootstep,
    playJump,
    playPlayerDie
  };
}
