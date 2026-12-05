/* Offline procedural audio. Nothing is created before the player enables sound. */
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

  /* 《欢乐颂》主题（贝多芬，旋律属公有领域）：古琴/筝拨弦 + 低音垫，四幕变奏。 */
  const MUSIC_MELODY = [
    [66,1],[66,1],[67,1],[69,1],
    [69,1],[67,1],[66,1],[64,1],
    [62,1],[62,1],[64,1],[66,1],
    [66,1],[64,3],
    [66,1],[66,1],[67,1],[69,1],
    [69,1],[67,1],[66,1],[64,1],
    [62,1],[62,1],[64,1],[66,1],
    [64,1],[62,3]
  ];
  const MUSIC_ERAS = {
    prologue: { tempo: 58, transpose: 0, lp: 1500, q: .7, pluck: .11, pad: .028 },
    '1933':   { tempo: 66, transpose: -7, lp: 1300, q: .8, pluck: .12, pad: .030 },
    '1959':   { tempo: 76, transpose: 0, lp: 2400, q: .6, pluck: .11, pad: .026 },
    '1988':   { tempo: 84, transpose: 5, lp: 3000, q: .5, pluck: .10, pad: .024 },
    '2002':   { tempo: 60, transpose: -5, lp: 1700, q: .7, pluck: .12, pad: .030 },
    epilogue: { tempo: 54, transpose: 0, lp: 1400, q: .7, pluck: .10, pad: .030 }
  };
  const MUSIC_LEVEL = .5;
  let musicBus = null, musicTimer = null, musicStep = 0, musicNext = 0, musicEra = 'prologue', musicParams = MUSIC_ERAS.prologue;

  function midiFrequency(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
  function musicPluck(freq, when, seconds, volume) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(.0001, when);
    gain.gain.exponentialRampToValueAtTime(volume, when + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, when + seconds);
    const body = context.createOscillator(); body.type = 'triangle';
    body.frequency.setValueAtTime(freq * 1.006, when);
    body.frequency.exponentialRampToValueAtTime(freq, when + .09);
    const overtone = context.createOscillator(); overtone.type = 'sine'; overtone.frequency.value = freq * 2.004;
    const overtoneGain = context.createGain(); overtoneGain.gain.value = .2;
    const filter = context.createBiquadFilter(); filter.type = 'lowpass';
    filter.frequency.value = musicParams.lp; filter.Q.value = musicParams.q;
    body.connect(gain); overtone.connect(overtoneGain); overtoneGain.connect(gain);
    gain.connect(filter); filter.connect(musicBus);
    body.start(when); overtone.start(when);
    body.stop(when + seconds + .05); overtone.stop(when + seconds + .05);
  }
  function musicPad(when, seconds) {
    const root = midiFrequency(38 + musicParams.transpose);
    [root, root * 1.5].forEach((freq, index) => {
      const osc = context.createOscillator(); osc.type = 'sine'; osc.frequency.value = freq;
      const gain = context.createGain();
      gain.gain.setValueAtTime(.0001, when);
      gain.gain.linearRampToValueAtTime(musicParams.pad * (index ? .5 : 1), when + seconds * .3);
      gain.gain.linearRampToValueAtTime(.0001, when + seconds * 1.05);
      osc.connect(gain); gain.connect(musicBus);
      osc.start(when); osc.stop(when + seconds * 1.1);
    });
  }
  function musicTick() {
    if (!musicBus || !musicParams) return;
    const now = context.currentTime;
    while (musicNext < now + .45) {
      const entry = MUSIC_MELODY[musicStep % MUSIC_MELODY.length];
      const seconds = entry[1] * 60 / musicParams.tempo;
      if (entry[0]) musicPluck(midiFrequency(entry[0] + musicParams.transpose), musicNext, Math.min(seconds * 1.7, 2.4), musicParams.pluck);
      if (musicStep % 8 === 0) musicPad(musicNext, seconds * 8);
      musicNext += seconds;
      musicStep += 1;
    }
  }
  function startMusic() {
    if (!enabled || !ensure() || musicBus) return;
    musicBus = context.createGain();
    musicBus.gain.setValueAtTime(.0001, context.currentTime);
    musicBus.gain.linearRampToValueAtTime(MUSIC_LEVEL, context.currentTime + 1.8);
    musicBus.connect(master);
    musicParams = MUSIC_ERAS[musicEra] || MUSIC_ERAS.prologue;
    musicStep = 0; musicNext = context.currentTime + .25;
    musicTimer = setInterval(musicTick, 220);
    musicTick();
  }
  function stopMusic() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    if (!musicBus) return;
    const bus = musicBus; musicBus = null;
    try { bus.gain.cancelScheduledValues(context.currentTime); bus.gain.setTargetAtTime(.0001, context.currentTime, .12); } catch (_) {}
    setTimeout(() => { try { bus.disconnect(); } catch (_) {} }, 600);
  }
  function setMusicEra(era) {
    if (!era || era === musicEra) return;
    musicEra = era;
    if (!musicBus) { if (enabled) startMusic(); return; }
    try {
      musicBus.gain.cancelScheduledValues(context.currentTime);
      musicBus.gain.setTargetAtTime(MUSIC_LEVEL * .12, context.currentTime, .2);
    } catch (_) {}
    musicParams = MUSIC_ERAS[era] || MUSIC_ERAS.prologue;
    setTimeout(() => {
      if (!musicBus) return;
      try { musicBus.gain.setTargetAtTime(MUSIC_LEVEL, context.currentTime, .4); } catch (_) {}
    }, 500);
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
      try { await context.resume(); } catch (_) { return false; }
      enabled = true; master.gain.value = .22; startMusic();
    } else {
      enabled = false; stopAll(); stopMusic();
      if (context) { try { await context.suspend(); } catch (_) {} }
    }
    return enabled;
  }
  global.PineAudio = {
    toggle, play, stopAll, stopAmbient, stopMusic, fourNotes, setMusicEra,
    get musicEra() { return musicEra; },
    get musicPlaying() { return !!musicBus; },
    get enabled() { return enabled; },
    notes: notes.slice()
  };
})(window);
