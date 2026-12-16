/* Offline audio: procedural sound effects + per-act looping music tracks (local m4a).
 * Nothing is created before the player enables sound. */
(function (global) {
  'use strict';
  let context = null, master = null, ambient = null;
  let enabled = false;
  const timers = new Set();

  function ensure() {
    if (context) return true;
    const AudioContext = global.AudioContext || global.webkitAudioContext;
    if (!AudioContext) return false;
    context = new AudioContext();
    master = context.createGain(); master.gain.value = .22; master.connect(context.destination);
    return true;
  }
  function later(fn, ms) {
    const id = setTimeout(() => { timers.delete(id); if (enabled) fn(); }, ms);
    timers.add(id); return id;
  }
  function tone(freq, duration, options) {
    if (!enabled || !ensure()) return;
    options = options || {};
    const now = context.currentTime + (options.delay || 0);
    const osc = context.createOscillator(), gain = context.createGain();
    osc.type = options.type || 'sine'; osc.frequency.setValueAtTime(freq, now);
    if (options.endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.endFreq), now + duration);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(options.volume || .28, now + .025);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    osc.connect(gain); gain.connect(master); osc.start(now); osc.stop(now + duration + .04);
  }
  function noise(duration, volume, lowpass) {
    if (!enabled || !ensure()) return;
    const length = Math.ceil(context.sampleRate * duration);
    const buffer = context.createBuffer(1, length, context.sampleRate), data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) { last = last * .84 + (Math.random() * 2 - 1) * .16; data[i] = last; }
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
    source.buffer = buffer; filter.type = 'lowpass'; filter.frequency.value = lowpass || 900;
    gain.gain.setValueAtTime(.0001, context.currentTime);
    gain.gain.linearRampToValueAtTime(volume || .14, context.currentTime + .05);
    gain.gain.exponentialRampToValueAtTime(.0001, context.currentTime + duration);
    source.connect(filter); filter.connect(gain); gain.connect(master); source.start(); source.stop(context.currentTime + duration + .02);
  }
  function strike(freq) {
    // 木质敲击：极短噪声瞬态 + 快速衰减的基音 + 一层金属余韵
    noise(.11, .22, 2400);
    tone(freq, .22, { type: 'triangle', volume: .55, endFreq: freq * .92 });
    tone(freq * 2.7, .16, { type: 'sine', volume: .12, endFreq: freq * 2.4 });
  }
  const notes = [196, 392, 293.65, 196];
  function fourNotes(onVisual) {
    notes.forEach((frequency, index) => {
      later(() => { tone(frequency, .48, { type: 'triangle', volume: .32 }); if (onVisual) onVisual(index); }, index * 560);
    });
  }
  function play(id, options) {
    if (!enabled) return;
    switch (id) {
      case 'pickup': tone(330, .16, { type: 'triangle', volume: .15, endFreq: 390 }); break;
      case 'paper': noise(.25, .12, 1400); break;
      case 'click': tone(140, .09, { type: 'square', volume: .08 }); break;
      case 'error': tone(105, .24, { type: 'sawtooth', volume: .11, endFreq: 80 }); break;
      case 'gear': noise(.6, .13, 500); tone(88, .55, { type: 'triangle', volume: .14 }); break;
      case 'engrave': noise(2.5, .16, 1100); tone(72, 2.6, { type: 'sine', volume: .12, endFreq: 108 }); break;
      case 'graft': tone(110, 2.8, { volume: .18, endFreq: 165 }); later(() => tone(220, 2.3, { volume: .1 }), 650); break;
      case 'break': noise(.85, .5, 260); tone(67, .9, { type: 'sawtooth', volume: .3, endFreq: 28 }); break;
      case 'step': noise(.09, .05, 380); break;
      case 'sprout': tone(262, 1.5, { volume: .10 }); later(() => tone(330, 1.4, { volume: .09 }), 260); later(() => tone(392, 1.7, { volume: .08 }), 520); break;
      case 'strike-low': strike(196); break;
      case 'strike-high': strike(392); break;
      case 'strike-mid': strike(293.65); break;
      case 'low': tone(notes[0], .5, { type: 'triangle', volume: .3 }); break;
      case 'high': tone(notes[1], .5, { type: 'triangle', volume: .3 }); break;
      case 'mid': tone(notes[2], .5, { type: 'triangle', volume: .3 }); break;
      case 'four': fourNotes(options && options.onVisual); break;
      case 'wind': startAmbient(); break;
      default: tone(180, .15, { volume: .08 });
    }
  }

  /* 全章节循环背景乐：《月光奏鸣曲第一乐章》（m4a/AAC）。
   * 序章与四幕、尾声都使用同一首；同一幕内切场景不重启，循环首尾与换幕做淡入淡出。
   * 音频已在导出时 +5.1 dB 对齐此前音乐的响度（约 -26 LUFS，真峰值 -7.5 dBFS）。 */
  const MUSIC_TRACKS = {
    prologue: 'moonlight', '1933': 'moonlight',
    '1959': 'moonlight', '1988': 'moonlight',
    '2002': 'moonlight', epilogue: 'moonlight'
  };
  const MUSIC_LEVEL = .35;       // 总体音量（用户选定）
  const MUSIC_TRACK_GAIN = {     // 新曲已做响度匹配，不再需要分幕增益
    moonlight: 1
  };
  const MUSIC_LOOP_EDGE = 1.2;   // 循环首尾淡入/淡出（秒）
  const MUSIC_FADE_IN = 1.8;     // 开启声音/进入新幕的淡入（秒）
  const MUSIC_FADE_OUT = .6;     // 换幕淡出（秒）
  const MUSIC_TICK = 60;         // 音量包络刷新间隔（毫秒）
  let musicEra = 'prologue';
  let musicEl = null, musicTrack = '', musicGain = 0, musicRamp = null, musicTimer = null;

  function musicTrackFor(era) { return MUSIC_TRACKS[era] || MUSIC_TRACKS.prologue; }
  function musicEdgeGain() {
    if (!musicEl) return 0;
    const duration = musicEl.duration;
    if (!isFinite(duration) || duration <= 0) return 1;
    const time = musicEl.currentTime;
    const edge = Math.min(MUSIC_LOOP_EDGE, duration / 3);
    const fadeIn = time < edge ? time / edge : 1;
    const fadeOut = duration - time < edge ? (duration - time) / edge : 1;
    return Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut)));
  }
  function applyMusicVolume() {
    if (!musicEl) return;
    const trackGain = MUSIC_TRACK_GAIN[musicTrack] || 1;
    const volume = MUSIC_LEVEL * trackGain * musicGain * musicEdgeGain();
    try { musicEl.volume = Math.max(0, Math.min(1, volume)); } catch (_) {}
  }
  function ensureMusicTimer() {
    if (!musicTimer) musicTimer = setInterval(musicTick, MUSIC_TICK);
  }
  function stopMusicTimer() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }
  function musicTick() {
    if (musicRamp) {
      const progress = musicRamp.duration <= 0 ? 1 : Math.min(1, (Date.now() - musicRamp.start) / musicRamp.duration);
      musicGain = musicRamp.from + (musicRamp.to - musicRamp.from) * progress;
      if (progress >= 1) {
        const done = musicRamp.done;
        musicRamp = null;
        if (done) done();
      }
    }
    applyMusicVolume();
  }
  function rampMusicGain(target, duration, done) {
    musicRamp = { from: musicGain, to: target, start: Date.now(), duration, done };
    ensureMusicTimer();
  }
  function startMusic() {
    if (!enabled) return;
    const track = musicTrackFor(musicEra);
    if (!musicEl) {
      musicEl = new global.Audio();
      musicEl.preload = 'auto';
      musicEl.loop = true;
    }
    if (musicTrack !== track) {
      musicTrack = track;
      try { musicEl.pause(); } catch (_) {}
      musicEl.src = 'assets/audio/' + track + '.m4a';
      musicGain = 0; musicRamp = null;
    }
    try { const promise = musicEl.play(); if (promise && promise.catch) promise.catch(() => {}); } catch (_) {}
    ensureMusicTimer();
    rampMusicGain(1, MUSIC_FADE_IN);
  }
  function stopMusic() {
    musicRamp = null; musicGain = 0;
    if (musicEl) {
      try { musicEl.pause(); musicEl.currentTime = 0; } catch (_) {}
      applyMusicVolume();
    }
    stopMusicTimer();
  }
  function setMusicEra(era) {
    if (!era) return;
    if (era === musicEra) {
      if (enabled && (!musicEl || musicEl.paused)) startMusic();
      return;
    }
    musicEra = era;
    if (!enabled) {
      musicRamp = null; musicGain = 0;
      if (musicEl) { try { musicEl.pause(); } catch (_) {} }
      return;
    }
    if (!musicEl) { startMusic(); return; }
    rampMusicGain(0, MUSIC_FADE_OUT, () => {
      if (!enabled) return;
      try { musicEl.pause(); } catch (_) {}
      startMusic();
    });
  }
  function startAmbient() {
    if (!enabled || ambient || !ensure()) return;
    const seconds = 3, length = context.sampleRate * seconds;
    const buffer = context.createBuffer(1, length, context.sampleRate), data = buffer.getChannelData(0);
    let value = 0;
    for (let i = 0; i < length; i++) { value = .96 * value + .04 * (Math.random() * 2 - 1); data[i] = value; }
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
    source.buffer = buffer; source.loop = true; filter.type = 'lowpass'; filter.frequency.value = 520;
    gain.gain.value = .065; source.connect(filter); filter.connect(gain); gain.connect(master); source.start();
    ambient = { source, gain };
  }
  function stopAmbient() { if (!ambient) return; try { ambient.source.stop(); } catch (_) {} ambient = null; }
  function stopAll() { timers.forEach(clearTimeout); timers.clear(); stopAmbient(); }
  async function toggle() {
    if (!enabled) {
      if (!ensure()) return false;
      enabled = true; master.gain.value = .22;
      startMusic();
      try { await context.resume(); } catch (_) { enabled = false; stopMusic(); return false; }
    } else {
      enabled = false; stopAll(); stopMusic();
      if (context) { try { await context.suspend(); } catch (_) {} }
    }
    return enabled;
  }
  global.PineAudio = {
    toggle, play, stopAll, stopAmbient, stopMusic, fourNotes, setMusicEra,
    get musicEra() { return musicEra; },
    get musicPlaying() { return !!musicEl && !musicEl.paused; },
    get enabled() { return enabled; },
    notes: notes.slice()
  };
})(window);
