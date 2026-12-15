/* DOM renderer and animation lifetime manager. All narrative decisions stay in state.js. */
(function (global) {
  'use strict';
  const $ = id => document.getElementById(id);
  let state = null, runtime = null;
  let generation = 1, toastTimer = 0, dialogueResolve = null, dialogueLines = [], dialogueIndex = 0;
  let busy = false, modalOnClose = null, lastFocus = null;
  const timers = new Set();
  const eraNames = { prologue: '当代', act1: '一九三三年末', act2: '一九五九年', act3: '一九八八年', act4: '二〇〇二年', epilogue: '当代' };

  function wait(ms) {
    const token = generation;
    // 仅供自动化回归：把演出等待压缩到极短，不改变任何状态与判定。
    if (global.__PINE_TEST_TIMING__) ms = Math.min(ms, 30);
    return new Promise(resolve => {
      const id = setTimeout(() => { timers.delete(id); resolve(token === generation); }, ms);
      timers.add(id);
    });
  }
  function cancelAsync() {
    generation++;
    timers.forEach(clearTimeout); timers.clear();
    clearTimeout(toastTimer);
    clearTimeout(flashTimer);
    if (flashEl) { flashEl.remove(); flashEl = null; }
    if (dialogueResolve) { const resolve = dialogueResolve; dialogueResolve = null; resolve(false); }
    dialogueLines = []; $('dialogue').hidden = true;
    busy = false;
    if (global.PineInput) PineInput.reset();
    if (global.PineAudio) PineAudio.stopAll();
  }
  function setBusy(value) {
    busy = !!value;
    $('modal-close').disabled = busy;
    $('restart-button').disabled = false;
    if (busy && global.PineInput) PineInput.reset();
    updateMovement();
  }
  function updateMovement() {
    if (!global.PineInput || !state) return;
    const map = /^(map|campus|prologue_campus|act[1-4]_map)$/.test(state.scene || '');
    PineInput.setMovementEnabled(map && !busy && $('modal-backdrop').hidden && $('dialogue').hidden && $('cinematic').hidden);
  }
  function itemName(id) {
    const aliases = { lens:'specialLens', drawingFragment1:'blueprintFragment1', drawingFragment2:'blueprintFragment2', drawingPattern:'completePattern', indicatorGear:'indicatorLeafGear', indicatorLeaf:'indicatorBlade', leafFrame:'indicatorMaterials', leafFilm:'indicatorMaterials', amber:'ringAmber' };
    const key = PineContent.items && PineContent.items[id] ? id : aliases[id];
    const names = { leafFrame:'叶片木框', leafFilm:'叶片薄片' };
    return names[id] || (key && PineContent.items && PineContent.items[key] ? (PineContent.items[key].name || PineContent.items[key]) : id.replace(/_/g, ' '));
  }
  function objectiveText(s) {
    const chapter = PineSceneUtil.chapter(s), act = s.act, p = s.prologue || {};
    if (chapter === 'prologue') {
      const hasLens = (s.inventory || []).includes('lens');
      if (!p.lensInstalled) return hasLens ? '把特殊镜片装进相机的滤镜框。' : '树旁架着一台相机。';
      if (!s.ringAmber.owned) return '裂口里有一滴逆着重力上升的树脂。';
      if (!p.enteredMemory) return '把年轮珀贴入树干的不完整纹路。';
      if (!p.watered) return '浇灌幼苗，再用支撑木把它扶稳。';
      if (!p.supported) return '再用支撑木把幼苗扶稳。';
      return '旋转对齐幼苗脚边的印记。';
    }
    if (chapter === 'act4') {
      const count = act ? act.evidence.length : 0;
      if (count < 3) return `寻找三件成果物证（${count}/3）。纪念馆可自由参观。`;
      if (!act.ending) return '回到六朝松，逐件投射三件物证。';
      return '走到相机旁，把信放回原处。';
    }
    if (act) {
      const complete = Object.values(act.completed).filter(Boolean).length;
      if (complete < 2) return chapter === 'act3' ? '走进前工院与校友会堂。' : '找回两栋核心建筑里的记忆。';
      if (chapter === 'act2' && !act.steps.b3) return '到五五楼对照两段时间与线索。';
      if (!act.engraved) return chapter === 'act3' ? '回到树下，先对入记忆，再刻第三圈。' : '到刻轮装置处，刻入这一时代的年轮。';
      if (!act.grafted) return '回到六朝松，完成这一圈的接合。';
    }
    return '';
  }
  function render(nextState, nextRuntime) {
    state = nextState; runtime = nextRuntime || runtime || {};
    const viewState = PineSceneUtil.adapt(state, runtime);
    const renderer = global.PineScenes && (PineScenes[viewState.scene] || PineScenes[viewState.chapter]);
    if (!renderer) throw new Error(`没有场景渲染器：${viewState.chapter}/${viewState.scene}`);
    const html = typeof renderer === 'function' ? renderer(viewState, runtime) : renderer.render(viewState, runtime);
    if ($('scene').innerHTML !== html) $('scene').innerHTML = html;
    $('era-label').textContent = eraNames[viewState.chapter] || state.era || '';
    $('objective').textContent = objectiveText(state);
    $('objective').hidden = !$('objective').textContent || viewState.chapter === 'epilogue';
    renderInventory();
    updatePlayer(runtime);
    updateMovement();
  }
  function renderInventory() {
    const inventory = Array.isArray(state.inventory) ? state.inventory : [];
    const viewScene = state ? PineSceneUtil.adapt(state, runtime).scene : '';
    $('inventory').innerHTML = inventory.filter(id => id !== 'amber').map(id => {
      const selected = runtime.selectedItem === id ? ' selected' : '';
      // 提示当前场景该用哪件东西，避免在镜片/水罐之间选错。
      const suggested = viewScene === 'prologue_sprout' && id === 'waterCan' ? ' suggested' : '';
      return `<button type="button" class="item-button${selected}${suggested}" data-action="SELECT_ITEM" data-item="${id}" aria-pressed="${runtime.selectedItem === id}">${itemName(id)}</button>`;
    }).join('');
    const hasAmber = !!(state.ringAmber && state.ringAmber.owned);
    $('amber-button').hidden = !hasAmber;
    const rings = state.ringAmber ? (state.ringAmber.rings || 0) : 0;
    $('amber-button').setAttribute('aria-label', `查看年轮珀与提示，已刻入${rings}圈`);
  }
  function updatePlayer(nextRuntime) {
    runtime = nextRuntime || runtime || {};
    const player = $('map-player');
    if (player && runtime.player) player.setAttribute('transform', `translate(${runtime.player.x} ${runtime.player.y})`);
    const nearby = runtime.nearby;
    $('nearby').hidden = !nearby;
    $('interact-button').hidden = !nearby;
    if (nearby) {
      const name = typeof nearby === 'string' ? nearby : nearby.name;
      $('nearby').textContent = name;
      $('interact-button').textContent = (typeof nearby === 'object' && nearby.verb) || '查看';
      $('interact-button').setAttribute('aria-label', name);
    }
  }
  let flashEl = null, flashTimer = null;
  function flashCenter(text, duration) {
    if (!text) return;
    if (flashEl) { flashEl.remove(); flashEl = null; }
    clearTimeout(flashTimer);
    const stage = $('stage');
    if (!stage) return;
    flashEl = document.createElement('div');
    flashEl.className = 'center-flash';
    flashEl.textContent = text;
    stage.appendChild(flashEl);
    const el = flashEl;
    flashTimer = setTimeout(() => { if (el.parentNode) el.remove(); if (flashEl === el) flashEl = null; }, duration || 3000);
  }
  function toast(message, duration) {
    clearTimeout(toastTimer);
    if (!message) { $('toast').hidden = true; return; }
    $('toast').textContent = message; $('toast').hidden = false;
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, duration || 2200);
  }
  function showDialogue(lines, speaker) {
    if (!Array.isArray(lines)) lines = [lines];
    lines = lines.filter(Boolean);
    if (!lines.length) return Promise.resolve(true);
    if (dialogueResolve) dialogueResolve(false);
    dialogueLines = lines.slice(); dialogueIndex = 0;
    $('dialogue-speaker').textContent = speaker || '';
    $('dialogue-text').textContent = dialogueLines[0];
    $('dialogue-next').textContent = lines.length > 1 ? '继续' : '知道了';
    $('dialogue').hidden = false;
    updateMovement();
    const token = generation;
    return new Promise(resolve => {
      dialogueResolve = result => { if (token === generation) { $('dialogue').hidden = true; updateMovement(); } resolve(result); };
    });
  }
  function nextDialogue() {
    if ($('dialogue').hidden) return;
    dialogueIndex++;
    if (dialogueIndex < dialogueLines.length) {
      $('dialogue-text').textContent = dialogueLines[dialogueIndex];
      $('dialogue-next').textContent = dialogueIndex === dialogueLines.length - 1 ? '知道了' : '继续';
    } else if (dialogueResolve) {
      const resolve = dialogueResolve; dialogueResolve = null; dialogueLines = []; resolve(true);
    }
  }
  function openModal(title, html, options) {
    options = options || {};
    lastFocus = document.activeElement;
    $('modal-title').textContent = title || '';
    $('modal-body').innerHTML = html || '';
    $('modal-close').hidden = !!options.locked;
    $('modal-backdrop').hidden = false;
    modalOnClose = options.onClose || null;
    updateMovement();
    $('modal-close').focus({ preventScroll: true });
    return $('modal-body');
  }
  function closeModal(force) {
    if (busy && !force) return false;
    if ($('modal-backdrop').hidden) return true;
    $('modal-backdrop').hidden = true; $('modal-body').innerHTML = '';
    const callback = modalOnClose; modalOnClose = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    updateMovement();
    if (callback) callback();
    return true;
  }
  function beginScene() {
    closeModal(true); cancelAsync(); $('cinematic').hidden = true; $('cinematic').innerHTML = ''; $('toast').hidden = true;
  }
  async function cinematic(html, duration, options) {
    options = options || {};
    const token = generation;
    setBusy(true); $('cinematic').innerHTML = html; $('cinematic').hidden = false;
    if (options.sound && global.PineAudio) PineAudio.play(options.sound);
    const valid = await wait(duration);
    if (!valid || token !== generation) return false;
    if (!options.keep) { $('cinematic').hidden = true; $('cinematic').innerHTML = ''; }
    setBusy(false); return true;
  }
  async function transition(era, chapter) {
    const sets = {
      act1: [['building-library', 34, 452], ['building-hall', 470, 322], ['building-gym', 838, 356]],
      act2: [['building-bldg54', 120, 380], ['building-power', 490, 360], ['building-bldg55', 830, 340]],
      act3: [['building-frontyard', 250, 400], ['building-alumni', 640, 400]],
      act4: [['building-hall', 70, 260], ['building-alumni', 350, 280], ['building-frontyard', 640, 280], ['building-memorial', 930, 260]]
    };
    const buildings = (sets[chapter] || sets.act1).map((b, i) =>
      `<image class="era-bld b${i + 1}" href="assets/${b[0]}.webp" x="${b[1]}" y="240" width="${b[2]}" height="360" preserveAspectRatio="xMidYMax meet"/>`).join('');
    let seed = 20261210;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    let motes = '';
    for (let i = 0; i < 26; i += 1) {
      motes += `<circle class="era-mote" cx="${(60 + rnd() * 1160).toFixed(0)}" cy="${(300 + rnd() * 300).toFixed(0)}" r="${(1.2 + rnd() * 2.6).toFixed(1)}" fill="#ffe6ae" style="--dx:${((rnd() - .5) * 90).toFixed(0)}px;--dur:${(5 + rnd() * 4).toFixed(1)}s;--delay:${(0.8 + rnd() * 3.5).toFixed(1)}s;--peak:${(0.35 + rnd() * 0.5).toFixed(2)}"/>`;
    }
    const html = `<div class="era-transition">
      <svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="eraSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#0d0f0c"/><stop offset=".26" stop-color="#191a14"/>
            <stop offset=".5" stop-color="#2b281d"/><stop offset=".74" stop-color="#473d29"/><stop offset="1" stop-color="#5b4a2f"/>
          </linearGradient>
          <radialGradient id="eraSunG" cx=".42" cy=".38" r=".7">
            <stop offset="0" stop-color="#fdf3d8"/><stop offset=".32" stop-color="#f4d9a2"/>
            <stop offset=".6" stop-color="#e4b978"/><stop offset=".82" stop-color="#c8965a"/><stop offset="1" stop-color="#ad7d43"/>
          </radialGradient>
          <radialGradient id="eraGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0" stop-color="#f0ce92" stop-opacity=".46"/>
            <stop offset=".26" stop-color="#daac6c" stop-opacity=".26"/>
            <stop offset=".5" stop-color="#b2844c" stop-opacity=".10"/>
            <stop offset=".68" stop-color="#8c6437" stop-opacity=".03"/>
            <stop offset=".78" stop-color="#8c6437" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="eraVig" cx="50%" cy="46%" r="75%">
            <stop offset=".48" stop-color="#050504" stop-opacity="0"/>
            <stop offset="1" stop-color="#050504" stop-opacity=".5"/>
          </radialGradient>
          <filter id="eraBlur"><feGaussianBlur stdDeviation="10"/></filter>
          <filter id="eraGrain">
            <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="7" stitchTiles="stitch"/>
            <feColorMatrix type="matrix" values="0 0 0 0 .3  0 0 0 0 .24  0 0 0 0 .15  0 0 0 .55 0"/>
          </filter>
        </defs>
        <rect width="1280" height="720" fill="url(#eraSky)"/>
        <ellipse class="era-sun-glow" cx="640" cy="403" rx="500" ry="320" fill="url(#eraGlow)" filter="url(#eraBlur)"/>
        <circle class="era-ring r2" cx="640" cy="440" r="210" fill="none" stroke="#eecdb0" stroke-opacity=".09"/>
        <circle class="era-ring r1" cx="640" cy="440" r="150" fill="none" stroke="#eecdb0" stroke-opacity=".14"/>
        <circle class="era-sun" cx="640" cy="440" r="110" fill="url(#eraSunG)"/>
        <g transform="translate(0 342)">
          <path d="M0 196 C150 156 262 190 420 162 S690 118 900 168 1120 150 1280 192 V270 H0Z" fill="#231f15"/>
          <path d="M0 228 C210 190 372 228 560 200 S860 172 1080 212 1200 200 1280 224 V270 H0Z" fill="#17150f"/>
        </g>
        ${buildings}
        <rect class="era-ground" x="0" y="592" width="1280" height="128" fill="#0e0d09"/>
        <path d="M0 592H1280" stroke="#ceb07e" stroke-opacity=".22" stroke-width="2"/>
        ${motes}
        <rect width="1280" height="720" fill="url(#eraVig)"/>
        <rect width="1280" height="720" filter="url(#eraGrain)" opacity=".2" style="mix-blend-mode:multiply"/>
      </svg>
      <div class="era-title">${era}</div>
      <div class="era-rule"></div>
      <div class="era-sub">六朝松 · 那年校园</div>
    </div>`;
    return cinematic(html, 6100, { sound: 'graft' });
  }
  async function graft(act) {
    const number = { act1: 1, act2: 2, act3: 3 }[act] || 1;
    const NS = 'http://www.w3.org/2000/svg';
    const probe = document.createElementNS(NS, 'svg');
    probe.style.cssText = 'position:absolute;left:-9999px;top:0;width:1px;height:1px;visibility:hidden';
    document.body.appendChild(probe);
    const measure = (d) => {
      const el = document.createElementNS(NS, 'path');
      el.setAttribute('d', d); probe.appendChild(el);
      const len = el.getTotalLength(); probe.removeChild(el);
      return len;
    };
    const ringPath = (rx, ry, seed) => {
      const n = 16, pts = [];
      for (let i = 0; i < n; i += 1) {
        const a = i / n * Math.PI * 2;
        const w = 1 + 0.030 * Math.sin(3 * a + seed) + 0.016 * Math.sin(5 * a + seed * 2.1) + 0.010 * Math.sin(8 * a + seed * 3.7);
        pts.push([636 + Math.cos(a) * rx * w, 398 + Math.sin(a) * ry * w]);
      }
      let d = '';
      for (let j = 0; j < n; j += 1) {
        const p0 = pts[(j - 1 + n) % n], p1 = pts[j], p2 = pts[(j + 1) % n], p3 = pts[(j + 2) % n];
        const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
        const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
        if (j === 0) d += 'M' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1);
        d += 'C' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ' ' + c2y.toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
      }
      return d + 'Z';
    };
    const specs = [
      { rx: 42, ry: 31, start: 0.7, seed: 0.4 },
      { rx: 68, ry: 51, start: 2.7, seed: 1.9 },
      { rx: 96, ry: 73, start: 4.7, seed: 3.3 }
    ].slice(0, number);
    const ringHtml = specs.map((sp, i) => {
      const d = ringPath(sp.rx, sp.ry, sp.seed);
      const len = measure(d).toFixed(1);
      const begin = sp.start + 's';
      return `<g>
        <path class="graft-ring-glow" d="${d}" stroke-dasharray="${len}" stroke-dashoffset="${len}">
          <animate attributeName="stroke-dashoffset" from="${len}" to="0" begin="${begin}" dur="4.6s" fill="freeze"/>
        </path>
        <path class="graft-ring" d="${d}" stroke-dasharray="${len}" stroke-dashoffset="${len}">
          <animate attributeName="stroke-dashoffset" from="${len}" to="0" begin="${begin}" dur="4.6s" fill="freeze"/>
        </path>
        <circle class="graft-head" r="5.4" fill="#fff1c6">
          <animateMotion path="${d}" dur="4.6s" begin="${begin}" fill="freeze"/>
          <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.02;0.98;1" dur="4.6s" begin="${begin}" fill="freeze"/>
        </circle>
      </g>`;
    }).join('');
    probe.remove();
    let seed = 20261215;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    let motes = '';
    for (let i = 0; i < 30; i += 1) {
      const x = (330 + rnd() * 620).toFixed(0), y = (250 + rnd() * 360).toFixed(0);
      const r = (1.2 + rnd() * 2.0).toFixed(1), dur = (5 + rnd() * 4).toFixed(1), delay = (0.8 + rnd() * 3.5).toFixed(1);
      const peak = (0.25 + rnd() * 0.5).toFixed(2), up = (120 + rnd() * 160).toFixed(0);
      motes += `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffe6ae" opacity="0">
        <animate attributeName="cy" values="${y};${Number(y) - Number(up)}" dur="${dur}s" begin="${delay}s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values="0;${peak};0" dur="${dur}s" begin="${delay}s" repeatCount="indefinite"/>
      </circle>`;
    }
    const cn = ['一', '二', '三'][number - 1] || '一';
    const html = `<svg viewBox="0 0 1280 720" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id="graftBgGlow" cx="50%" cy="56%" r="52%">
          <stop offset="0" stop-color="#5a4a2c" stop-opacity=".72"/>
          <stop offset=".45" stop-color="#332b1c" stop-opacity=".55"/>
          <stop offset="1" stop-color="#0f0e0a" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="graftVig" cx="50%" cy="48%" r="72%">
          <stop offset=".55" stop-color="#080706" stop-opacity="0"/>
          <stop offset="1" stop-color="#060605" stop-opacity=".75"/>
        </radialGradient>
        <filter id="graftBlur6"><feGaussianBlur stdDeviation="6"/></filter>
        <filter id="graftGrain">
          <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="5" stitchTiles="stitch"/>
          <feColorMatrix type="matrix" values="0 0 0 0 .30  0 0 0 0 .24  0 0 0 0 .15  0 0 0 .55 0"/>
        </filter>
      </defs>
      <rect width="1280" height="720" fill="#17160f"/>
      <rect width="1280" height="720" fill="url(#graftBgGlow)"/>
      <image class="graft-tree" href="assets/pine-trunk.webp" x="289" y="18" width="702" height="690" preserveAspectRatio="xMidYMid meet"/>
      ${ringHtml}
      ${motes}
      <rect width="1280" height="720" fill="url(#graftVig)"/>
      <rect width="1280" height="720" filter="url(#graftGrain)" opacity=".2" style="mix-blend-mode:multiply"/>
    </svg>
    <div class="graft-tag">接 合 · 第 ${cn} 圈</div>
    <div class="graft-caption">纹路正在与树干对齐</div>`;
    return cinematic(html, 15000, { sound: 'graft' });
  }
  function closeCinematic() { $('cinematic').hidden = true; $('cinematic').innerHTML = ''; setBusy(false); }
  function escape() {
    if (!$('dialogue').hidden) { nextDialogue(); return true; }
    if (!$('modal-backdrop').hidden) return closeModal(false);
    return false;
  }
  function init() {
    $('dialogue-next').addEventListener('click', nextDialogue);
    $('modal-close').addEventListener('click', () => closeModal(false));
    $('modal-backdrop').addEventListener('click', event => { if (event.target === $('modal-backdrop')) closeModal(false); });
  }
  global.PineRenderer = {
    init, render, updatePlayer, renderInventory, toast, flashCenter, showDialogue, nextDialogue,
    openModal, closeModal, beginScene, cancelAsync, setBusy, wait, cinematic,
    transition, graft, closeCinematic, escape,
    get busy() { return busy; },
    get modalOpen() { return !$('modal-backdrop').hidden; },
    get dialogueOpen() { return !$('dialogue').hidden; },
    get generation() { return generation; }
  };
})(window);
