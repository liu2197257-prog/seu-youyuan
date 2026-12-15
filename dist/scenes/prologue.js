/* Prologue scenes and shared scene utilities. */
(function (global) {
  'use strict';
  const scenes = global.PineScenes = global.PineScenes || {};
  const CAMPUS_BACKDROPS = { act1: 'campus-1', act2: 'campus-2', act3: 'campus-3', act4: 'campus-4' };
  const U = global.PineSceneUtil = {
    supportRest: { x: 900, y: 573 },
    chapter(state) {
      if (state.chapter) return state.chapter;
      return ({ prologue:'prologue', '1933':'act1', '1959':'act2', '1988':'act3', '2002':'act4', epilogue:'epilogue' })[state.era] || state.era;
    },
    adapt(state, runtime) {
      if (!state) return state;
      runtime = runtime || {};
      const chapter = U.chapter(state), act = state.act || null, prologue = state.prologue || {};
      const flags = {};
      const enable = names => names.forEach(name => { flags[name] = true; });
      Object.keys(prologue).forEach(key => { if (prologue[key]) flags[key] = true; });
      if (prologue.lensInstalled) enable(['filterInstalled']);
      if (prologue.treeBroken) enable(['pineBroken']);
      if (prologue.watered) enable(['sproutWatered']);
      if (prologue.supported) enable(['sproutSupported']);
      if (state.ringAmber && state.ringAmber.owned) enable(['amberObtained','hasAmber']);
      if (state.letter && state.letter.returned) enable(['letterReturned','returnedLetter','letterInBag']);
      if (act) {
        Object.keys(act.completed || {}).forEach(key => { if (act.completed[key]) {
          flags[key + 'Complete'] = true; flags[key + 'Solved'] = true;
          enable({library:['libraryComplete','draftSolved','draftAligned','windowGearReady'],hall:['hallComplete','notesSolved','soundGearReady'],bldg54:['bladeInstalled','act2Bldg54Complete','indicatorBladeInstalled'],power:['transmissionAdjusted','transmissionFixed','act2PowerComplete'],frontyard:['projectionAligned'],alumni:['alumniComplete']}[key] || []);
        }});
        Object.keys(act.steps || {}).forEach(key => { if (act.steps[key]) flags[key] = true; });
        if (act.steps.fragment1) enable(['bookOpened','libraryBookOpened','blueprint1Revealed','fragment1Revealed']);
        if (act.steps.drawerOpen) enable(['libraryDrawerOpen','libraryLockSolved']);
        if (act.steps.joined) enable(['blueprintComplete']);
        if (act.steps.malletInstalled) enable(['malletReturned','malletPlaced']);
        if (act.steps.leafAssembled) enable(['indicatorBladeAssembled']);
        if (act.steps.b3) enable(['convergenceComplete','bldg55Converged','act2ConvergenceComplete','b55United']);
        if (act.device && act.device.repaired) enable(['deviceRepaired','b55DeviceRepaired','deviceTransmissionFixed','corridorDeviceFixed','act2DeviceFixed','deviceFixed']);
        if (act.device && act.device.amberInserted) enable(['amberInstalled','deviceAmberInstalled']);
        if (act.engraved) enable(['act' + chapter.slice(-1) + 'Carved','ringCarved','deviceComplete']);
        if (act.grafted) enable(['act' + chapter.slice(-1) + 'Grafted']);
        const slots = act.device ? act.device.slots : {};
        Object.keys(slots || {}).forEach(slot => { const gear = slots[slot]; flags[slot + 'Filled'] = true; flags[gear + 'Installed'] = true; });
        const memories = act.device ? act.device.memories : {};
        if (memories && memories.nestedWindowSlot && memories.signatureSlot) enable(['memoriesAligned','rootMemoriesAligned']);
      }
      const inventory = new Set(state.inventory || []);
      if (inventory.has('drawingFragment1')) { inventory.add('blueprintFragment1'); inventory.add('fragment1'); }
      if (inventory.has('drawingFragment2')) { inventory.add('blueprintFragment2'); inventory.add('fragment2'); }
      if (inventory.has('drawingPattern')) inventory.add('completePattern');
      if (inventory.has('indicatorGear')) inventory.add('indicatorLeafGear');
      if (inventory.has('indicatorLeaf')) inventory.add('indicatorBlade');
      if (inventory.has('leafFrame') && inventory.has('leafFilm')) inventory.add('indicatorMaterials');
      if (inventory.has('lens')) inventory.add('specialLens');
      const device = act ? act.device : {};
      const adapted = Object.assign({}, state, {
        chapter, flags, amber: state.ringAmber || {rings:0,grafted:0}, inventory:Array.from(inventory),
        device, act1Device:device, act4:act || {}, selectedItem:runtime.selectedItem || null,
        acts: chapter && act ? {[chapter]:act} : {}
      });
      if (runtime.prologueMode && state.era === 'prologue' && state.scene === 'prologue_pine') adapted.scene = runtime.prologueMode;
      if (runtime.letterCamera && state.era === '2002' && state.scene === 'act4_ending') adapted.scene = 'act4_camera';
      return adapted;
    },
    esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); },
    flag(state, names) { return names.some(name => state.flags && state.flags[name]); },
    hotspot(id, label, x, y, w, h, action, data) {
      const attrs = Object.assign({ action: action || 'INSPECT', target: id }, data || {});
      const dataset = Object.entries(attrs).map(([key,value]) => `data-${key.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}="${U.esc(value)}"`).join(' ');
      return `<g class="hotspot" tabindex="0" role="button" aria-label="${U.esc(label)}" ${dataset}>
        <rect class="hit-area" x="${x}" y="${y}" width="${Math.max(72,w)}" height="${Math.max(72,h)}" rx="8"/>
        <rect class="focus-ring" x="${x}" y="${y}" width="${Math.max(72,w)}" height="${Math.max(72,h)}" rx="8"/>
      </g>`;
    },
    caption(text, x, y, options) {
      options = options || {};
      return `<text x="${x}" y="${y}" fill="${options.fill || '#493c2f'}" font-size="${options.size || 20}" text-anchor="${options.anchor || 'middle'}" font-family="SimSun, serif" ${options.extra || ''}>${U.esc(text)}</text>`;
    },
    backdrop(name) {
      return PineArt.sprite(name, 0, 0, 1280, 720, { 'class': 'scene-illustration', preserveAspectRatio: 'none' });
    },
    paperCutOverlay() {
      return `<g class="paper-cut-overlay" pointer-events="none"><defs>
        <linearGradient id="pcLight" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#fff0c8" stop-opacity=".30"/>
          <stop offset=".45" stop-color="#fff0c8" stop-opacity=".08"/>
          <stop offset="1" stop-color="#2f2214" stop-opacity=".14"/>
        </linearGradient>
        <radialGradient id="pcVignette" cx=".48" cy=".44" r=".76">
          <stop offset=".58" stop-color="#2c2115" stop-opacity="0"/>
          <stop offset="1" stop-color="#2c2115" stop-opacity=".28"/>
        </radialGradient>
        <filter id="pcGrain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" stitchTiles="stitch"/>
          <feColorMatrix type="saturate" values="0"/>
          <feComponentTransfer><feFuncA type="linear" slope=".10"/></feComponentTransfer>
          <feComposite operator="in" in2="SourceGraphic"/>
        </filter></defs>
        <rect width="1280" height="720" fill="url(#pcLight)"/>
        <rect width="1280" height="720" fill="url(#pcVignette)"/>
        <rect width="1280" height="720" fill="#c9b895" filter="url(#pcGrain)" opacity=".45"/></g>`;
    },
    room(id, state, content) {
      const midground = content.paperCut ? `<g class="paper-cut">${content.midground || ''}</g>` : (content.midground || '');
      return PineArt.scene(id, {
        background: content.backdrop ? U.backdrop(content.backdrop) :
          `<rect width="1280" height="720" fill="#d8ceb6"/><path d="M0 560H1280V720H0Z" fill="#b8aa8d"/><path d="M0 560H1280" stroke="#4c3e30" stroke-width="7"/>`,
        midground, interactable: content.interactable || '',
        overlay: (content.overlay || '') + (content.paperCut ? U.paperCutOverlay() : ''),
        character: content.character || ''
      }, { era: state.chapter });
    },
    cameraView(tree, lens, letter) {
      return `<rect x="135" y="65" width="1010" height="570" rx="8" fill="#b8a98d" stroke="#392f26" stroke-width="18"/>
        <svg x="165" y="95" width="950" height="480" viewBox="0 0 950 480" overflow="hidden">
          ${PineArt.sprite('courtyard', 0, 0, 950, 480, { preserveAspectRatio: 'xMidYMax slice' })}
          ${PineArt.pine(tree, { x: 490, y: 244, scale: 1.06, era: 'prologue', vivid: tree.status === 'sprout' })}
        </svg>
        <path d="M140 630L90 710M1140 630L1190 710M640 630V720" stroke="#3e362c" stroke-width="12"/>
        ${PineArt.camera({ x: 267, y: 626, scale: .76, bag: false, filterInstalled: lens })}
        ${PineArt.cameraBag({ x: 950, y: 466, scale: 1.1, open: letter, letter })}
        ${PineArt.oldPhoto({ x: 435, y: 165, scale: 1.32, rotate: -5, pinned: true })}
        ${lens ? '' :
          '<circle cx="258" cy="555" r="28" fill="none" stroke="#b2a184" stroke-width="4" stroke-dasharray="5 5"/>'}`;
    },
    viewfinder() {
      return `<g pointer-events="none"><rect x="165" y="95" width="950" height="480" fill="none" stroke="#eee3c7" stroke-width="3" opacity=".45"/>
        <path d="M640 90v22M640 558v22M160 335h22M1100 335h22" stroke="#eee3c7" stroke-width="3"/></g>`;
    },
    map(state, runtime, buildings) {
      const era = state.chapter;
      const buildingSvg = buildings.map(b => {
        const rawScene = b.scene || b.id;
        const fullScene = era === 'prologue' ? (rawScene === 'sprout' ? 'prologue_sprout' : /camera|pine|tree/.test(rawScene) ? 'prologue_pine' : null) : (rawScene === 'museum' ? 'act4_memorial' : era + '_' + rawScene);
        const available = !global.PineState || !PineState.canEnter || PineState.canEnter(state, fullScene);
        return `<g class="map-building ${available ? 'available' : 'locked'}">${PineArt.building(b.art || b.id, { x: b.x, y: b.y, scale: b.scale || .72, era }) || ''}
          ${U.caption(b.name, b.x, b.y + 75, { size: 19 })}
          <circle class="building-marker" cx="${b.x}" cy="${b.y - 83}" r="6" fill="#8b744a" opacity=".65"/>
          ${U.hotspot(b.id, b.name, b.x - 85, b.y - 90, 170, 170, 'MAP_TARGET', { target: b.id, scene: b.scene || b.id })}</g>`;
      }).join('');
      return PineArt.scene(`${era}-map`, {
        background: U.backdrop(CAMPUS_BACKDROPS[era] || 'courtyard'),
        midground: PineArt.pine(Object.assign({ status: 'restoring' }, state.amber), { x: 640, y: 340, scale: .66, era }) + buildingSvg,
        interactable: U.hotspot('pine', '六朝松', 540, 200, 200, 230, 'MAP_TARGET', { target: 'pine', scene: 'tree' }),
        overlay: `<g id="map-player" class="map-player" transform="translate(${(runtime.player||{}).x||640} ${(runtime.player||{}).y||620})"><ellipse cx="0" cy="12" rx="21" ry="8" fill="#3b3429" opacity=".2"/><circle cx="0" cy="-25" r="12" fill="#51483b"/><path d="M-16 12L-11-15Q0-23 11-15L17 12Z" fill="#665d4e" stroke="#3b3228" stroke-width="3"/></g>`,
        character: ''
      }, { era });
    }
  };

  /* 序章的当代校园：只有六朝松一处目标，相机与相机包留在树前近景里。 */
  function map(state, runtime) {
    runtime = runtime || {};
    const broken = U.flag(state, ['treeBroken', 'pineBroken']);
    const player = runtime.player || { x: 430, y: 640 };
    return PineArt.scene('prologue-campus', {
      background: U.backdrop('courtyard'),
      midground: PineArt.pine(state.amber || {}, { x: 640, y: 446, scale: 1.12, era: 'prologue', broken }) +
        `<ellipse cx="1006" cy="668" rx="96" ry="14" fill="#443931" opacity=".18"/>` +
        PineArt.camera({ x: 1000, y: 591, scale: .42, bag: true, photo: true }),
      interactable: U.hotspot('pine', '六朝松', 450, 220, 300, 470, 'MAP_TARGET', { target: 'pine', scene: 'tree', anchorX: 640, anchorY: 600 }) +
        U.hotspot('nearbyCamera', '树旁的相机', 930, 500, 190, 180, 'MAP_TARGET', { target: 'camera', scene: 'camera', anchorX: 1000, anchorY: 660 }),
      overlay: `<g pointer-events="none">${U.caption('六朝松', 640, 703, { size: 19 })}${U.caption('树旁架着一台相机', 1000, 703, { size: 16 })}</g>`,
      character: `<g id="map-player" class="map-player" transform="translate(${player.x} ${player.y})"><ellipse cx="0" cy="12" rx="21" ry="8" fill="#3b3429" opacity=".2"/><circle cx="0" cy="-25" r="12" fill="#51483b"/><path d="M-16 12L-11-15Q0-23 11-15L17 12Z" fill="#665d4e" stroke="#3b3228" stroke-width="3"/></g>`
    }, { era: 'prologue' });
  }
  function camera(state) {
    const lens = U.flag(state,['lensInstalled','filterInstalled']);
    const broken = U.flag(state,['treeBroken','pineBroken']);
    const keeper = lens ? PineArt.keeper({ x: 847, y: 481.6, scale: .442, pose: broken ? 'lowered' : 'reach', className: broken ? '' : 'quiet-pulse' }) : '';
    return U.room('prologue-camera', state, {
      midground: U.cameraView({ status: broken ? 'broken' : 'normal' }, lens, false),
      interactable: (broken ? U.hotspot('viewPine','贴近看树上的裂口',560,110,345,458,'ENTER_SCENE',{ scene:'pine', mode:'pine' }) : '') +
        U.hotspot('cameraBag','检查相机包',930,450,190,190,'OPEN_BAG') +
        U.hotspot('oldPhoto','查看旧照片',320,85,230,180,'SHOW_PHOTO') +
        U.hotspot('filterFrame','空滤镜框',210,490,150,150,'USE_ON_TARGET',{ target:'filterFrame' }) +
        U.hotspot('backCampus','返回校园',30,606,170,86,'ENTER_SCENE',{ scene:'campus' }),
      overlay: `${U.viewfinder()}
        ${broken ? '<rect class="quiet-pulse" x="560" y="110" width="345" height="458" rx="16" fill="none" stroke="#c8ab6d" stroke-width="3" opacity=".45"/>' : ''}
        ${broken ? U.caption('点树上的裂口，走近看', 730, 692, { size: 17 }) : ''}
        ${!lens && (state.inventory || []).includes('lens') ? '<rect class="quiet-pulse" x="200" y="480" width="170" height="170" rx="10" fill="none" stroke="#c8ab6d" stroke-width="4"/>' : ''}`,
      character: keeper
    });
  }
  function pine(state) {
    const hasAmber = U.flag(state,['amberObtained','hasAmber']) || (state.amber && state.amber.obtained) || (state.inventory||[]).includes('amber');
    return U.room('prologue-pine', state, {
      backdrop: 'courtyard-close',
      midground: PineArt.pine(state.amber || {}, { x: 610, y: 336, scale: 1.52, broken: true, era: 'prologue' }),
      interactable: (!hasAmber ? `<g class="resin-rise">
          <defs>
            <linearGradient id="prologueAmberFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#ffe7b2"/><stop offset=".45" stop-color="#eab76c"/><stop offset="1" stop-color="#c88a42"/>
            </linearGradient>
            <radialGradient id="prologueAmberDrop" cx="40%" cy="35%" r="70%">
              <stop offset="0" stop-color="#fff0c8"/><stop offset=".5" stop-color="#e7b66c"/><stop offset="1" stop-color="#b2763a"/>
            </radialGradient>
            <radialGradient id="prologueAmberHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0" stop-color="#ffdc96" stop-opacity=".7"/>
              <stop offset=".5" stop-color="#ffc670" stop-opacity=".22"/>
              <stop offset="1" stop-color="#ffc670" stop-opacity="0"/>
            </radialGradient>
            <filter id="prologueCrackGlow"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
            <mask id="prologueCrackMask" maskUnits="userSpaceOnUse" x="0" y="0" width="1280" height="720">
              <image href="assets/crack_mask.png" x="0" y="0" width="1280" height="720"/>
            </mask>
            <clipPath id="prologueCrackClip">
              <rect x="520" y="483" width="260" height="0">
                <animate attributeName="y" values="483;483;68;68" keyTimes="0;0.034;0.331;1" dur="14.8s" repeatCount="indefinite"/>
                <animate attributeName="height" values="0;0;415;415" keyTimes="0;0.034;0.331;1" dur="14.8s" repeatCount="indefinite"/>
              </rect>
            </clipPath>
          </defs>
          <g filter="url(#prologueCrackGlow)" opacity="0">
            <animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;0.074;0.365;0.459;1" dur="14.8s" repeatCount="indefinite"/>
            <g mask="url(#prologueCrackMask)" clip-path="url(#prologueCrackClip)">
              <rect x="520" y="60" width="260" height="430" fill="url(#prologueAmberFill)"/>
            </g>
          </g>
          <g transform="translate(598 392)" opacity="0">
            <animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;0.385;0.459;0.905;0.986;1" dur="14.8s" repeatCount="indefinite"/>
            <circle r="46" fill="url(#prologueAmberHalo)">
              <animate attributeName="r" values="46;50;46" dur="2.2s" repeatCount="indefinite"/>
            </circle>
            <circle r="16" fill="none" stroke="#ffd98e" stroke-width="1.4" opacity="0">
              <animate attributeName="r" values="16;16;38;38" keyTimes="0;0.385;0.459;1" dur="14.8s" repeatCount="indefinite"/>
              <animate attributeName="opacity" values="0;0;0.8;0;0" keyTimes="0;0.39;0.47;0.55;1" dur="14.8s" repeatCount="indefinite"/>
            </circle>
            <ellipse rx="12.5" ry="15.5" fill="url(#prologueAmberDrop)" stroke="#4b3521" stroke-width="2.2"/>
            <ellipse cx="-4" cy="-5.5" rx="3.8" ry="4.8" fill="#fff2d2" opacity=".9"/>
          </g>
        </g>` + U.hotspot('resin','触碰悬浮的树脂',555,330,125,135,'TAKE',{ item:'amber' }) : U.hotspot('crack','把年轮珀贴入裂口',530,225,150,280,'USE_ON_TARGET',{ target:'crack' })) +
        U.hotspot('backCamera','回到取景框',40,600,160,86,'ENTER_SCENE',{ scene:'camera' }) +
        U.hotspot('backCampus','返回校园',220,600,160,86,'ENTER_SCENE',{ scene:'campus' }),
      overlay: '',
      character: ''
    });
  }
  function sprout(state) {
    const watered = U.flag(state,['sproutWatered','watered']);
    const supported = U.flag(state,['sproutSupported','supported']);
    const plant = PineArt.sprout({ x: 655, y: 597, rotate: supported ? 0 : -9, seedling: true });
    const rest = U.supportRest;
    const stake = supported ? PineArt.supportWood({ x: 672, y: 531, rotate: -9, className: 'is-planted' }) :
      `<g id="support-wood" data-drag="support" class="draggable" transform="translate(${rest.x} ${rest.y})">
      <ellipse cx="8" cy="14" rx="72" ry="13" fill="#443931" opacity=".22"/>
      ${PineArt.supportWood({ rotate: 78 })}
      ${PineArt.hitArea(-88, -38, 176, 76, { hitId: 'support' })}
    </g>`;
    return U.room('prologue-sprout', state, {
      backdrop: 'courtyard-close',
      midground: `<path d="M536 602Q561 584 598 590Q624 566 676 576Q725 580 768 598Q741 617 689 609Q624 624 536 602Z" fill="#62513c" opacity="${watered ? '.7' : '.38'}"/>
        <ellipse cx="356" cy="560" rx="55" ry="9" fill="#443931" opacity=".25"/>
        ${plant}${stake}${PineArt.wateringCan({ x: 284, y: 435 })}`,
      interactable: (!watered ? U.hotspot('wateringCan','拿起水罐',260,400,190,200,'TAKE',{ item:'wateringCan' }) : '') +
        (!watered ? U.hotspot('sprout','浇灌幼苗',550,290,210,260,'USE_ON_TARGET',{ target:'sprout' }) : '') +
        (watered && supported ? U.hotspot('sproutMark','对齐幼苗脚边的印记',560,510,210,140,'OPEN_GRAFT',{ act:'prologue' }) : ''),
      overlay: supported ? '' : U.caption('拖动 Y 形支撑木，扶稳幼苗',900,610,{size:17}),
      character: ''
    });
  }
  scenes.prologue = function (state, runtime) {
    const scene = state.scene || state.phase || '';
    if (/sprout|plant|graft/.test(scene)) return sprout(state);
    if (/pine|tree|crack/.test(scene) && !/camera/.test(scene)) return pine(state);
    if (/camera/.test(scene)) return camera(state);
    return map(state, runtime);
  };
  scenes.prologue_map = map; scenes.prologue_campus = map; scenes.prologue_camera = camera; scenes.prologue_pine = pine; scenes.prologue_sprout = sprout; scenes.prologue_graft = sprout;
})(window);
