/* SVG puzzle views. They submit values to the pure state machine; no progression is decided here. */
(function (global) {
  'use strict';
  let ctx = null, local = {}, active = null;
  const $ = id => document.getElementById(id);
  const esc = value => PineSceneUtil.esc(value);
  function bind(selector, event, fn) {
    document.querySelectorAll('#modal-body ' + selector).forEach(element => element.addEventListener(event, () => fn(element)));
  }
  function send(action) {
    const result = ctx.dispatch(action); ctx.state = PineSceneUtil.adapt(result.state || ctx.state, ctx.runtime);
    return result;
  }
  function accepted(result) { return result && result.accepted !== false && result.changed !== false && !result.error; }
  function toast(text) { PineRenderer.toast(text); }
  function status(text, error) { const el = $('puzzle-status'); if (el) { el.textContent = text; el.style.color = error ? '#7b493d' : ''; } }
  function openView(title, html, key) { active = key; PineRenderer.openModal(title, html); }
  function tolerance() {
    const svg = document.querySelector('#modal-body svg');
    if (!svg) return 64;
    // 用 getScreenCTM 求「SVG 用户单位 → 屏幕像素」的真实缩放；
    // 旋转兜底时 getBoundingClientRect().width 是旋转后的短边，会把阈值放大很多倍。
    let scale = 0;
    if (typeof svg.getScreenCTM === 'function') {
      const m = svg.getScreenCTM();
      if (m) scale = Math.hypot(m.a, m.b);
    }
    if (!scale) { const r = svg.getBoundingClientRect(); scale = Math.max(r.width, r.height) / 1280; }
    return scale > 0 ? Math.max(56, 24 / scale) : 64;
  }
  function angleDiff(a,b) { return Math.abs(((a-b+540)%360)-180); }
  function gears() {
    const act = ctx.state.act || {};
    if (act.device && act.device.slots) return Object.values(act.device.slots);
    return act.installed || act.installedGears || ctx.state.installedGears || [];
  }
  function hasItem(ids) { return ids.some(id => (ctx.state.inventory||[]).includes(id) || (ctx.state.gears||[]).includes(id)); }
  function openLibraryLock() {
    local.dials = local.dials || [0,0,0];
    const symbols = ['○','△','□','☆'], symbolIds = ['circle','triangle','square','star'];
    openView('抽屉 · 三个图案转盘', `<p class="puzzle-instruction">借阅卡的顺序：《声学札记》《窗格集》《机械图册》。</p>
      <div class="control-row">${local.dials.map((v,i)=>`<button class="paper-button dial" data-index="${i}" style="font-size:28px;min-width:90px;min-height:80px">${symbols[v]}</button>`).join('')}</div>
      <div class="control-row"><button class="paper-button" id="unlock-drawer">打开抽屉</button></div><p id="puzzle-status" class="puzzle-status"></p>`, 'A1');
    bind('.dial','click',el => { const i=Number(el.dataset.index); local.dials[i]=(local.dials[i]+1)%symbols.length; openLibraryLock(); });
    bind('#unlock-drawer','click',() => {
      const value = local.dials.map(i=>symbolIds[i]);
      const result = send({type:'PUZZLE',id:'A1_LOCK',value});
      if (accepted(result)) { local.dials=null; PineRenderer.closeModal(true); toast('抽屉开了。里面还有一片图纸。'); }
      else {
        const reason = (result.effects || []).map(e => e.reason).find(Boolean);
        const reasons = { FRAGMENT_ONE_REQUIRED:'书页里还夹着一片图纸，先把它收起来。', ALREADY_COMPLETED:'抽屉已经开着了。', WRONG_SCENE:'这里用不上这个转盘。' };
        status(reasons[reason] || '转盘轻轻回弹，顺序还不对。', true);
      }
    });
  }
  function openBlueprint() {
    local.blueprint = {x:850,y:350,angle:0};
    openView('图纸拼合', `<p class="puzzle-instruction">拖动右侧碎片，让撕口与传动线条同时接上。接近时会吸附。</p>
      <svg class="puzzle-svg" viewBox="0 0 1280 620" aria-label="两片图纸">
        <rect width="1280" height="620" fill="#c9bfa7"/>
        <g transform="translate(280 170)"><path d="M0 0H300L275 70 310 125 270 185 300 250H0Z" fill="#e0d4b5" stroke="#574834" stroke-width="5"/>
          <path d="M40 190H240V70H40ZM140 70V190M40 130H240" fill="none" stroke="#756444" stroke-width="5"/><circle cx="140" cy="130" r="35" fill="none" stroke="#756444" stroke-width="5"/></g>
        <path d="M580 170L555 240 590 295 550 355 580 420H900V170Z" fill="none" stroke="#8a795c" stroke-width="3" stroke-dasharray="8 8" opacity=".55"/>
        <g id="blueprint-piece" data-drag="blueprint" class="draggable" transform="translate(850 170)"><path d="M0 0L-25 70 10 125-30 185 0 250H320V0Z" fill="#e0d4b5" stroke="#574834" stroke-width="5"/>
          <path d="M20 190H250V70H20ZM130 70V190M20 130H250" fill="none" stroke="#756444" stroke-width="5"/><path d="M65 180l30-80 40 65 35-95 50 110" fill="none" stroke="#756444" stroke-width="5"/></g>
      </svg><p id="puzzle-status" class="puzzle-status">撕口附近有一条跨页传动线。</p>`, 'A2');
  }
  function openDraft() {
    local.draftAngle = local.draftAngle || 0;
    const angles=[-30,0,30];
    // 目标圈 = 图样圈绕 (500,210) 旋转 +30° 后的位置：只有「右倾」时才重合
    const targets=[[375.5,45.7],[517.3,220],[613.4,373.6]];
    const marks=targets.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="18"/>`).join('');
    const guide=targets.map(([x,y])=>`${x},${y}`).join(' ');
    openView('描图架 · 三档倾斜', `<div class="puzzle-layout"><div class="puzzle-main"><p class="puzzle-instruction">切换倾斜角度，让图样上的三个圈与「窗格投影落点」重合。</p>
      <svg class="puzzle-svg" viewBox="0 0 1000 430"><rect width="1000" height="430" fill="#c7bda5"/>
        <g transform="translate(500 210) rotate(${local.draftAngle})"><rect x="-300" y="-140" width="600" height="280" fill="#ded2b2" stroke="#554633" stroke-width="7"/>
        <path d="M-240 80H190V-80H-240ZM-20-80V80M-240 0H190" fill="none" stroke="#756444" stroke-width="5"/>
        <g fill="none" stroke="#8a6f42" stroke-width="5"><circle cx="-190" cy="-80" r="14"/><circle cx="20" cy="0" r="14"/><circle cx="180" cy="85" r="14"/></g></g>
        <polygon points="${guide}" fill="none" stroke="#7d6a4b" stroke-width="2" stroke-dasharray="7 7" opacity=".5"/>
        <g fill="none" stroke="#3f3628" stroke-width="4">${marks}</g>
        <text x="500" y="406" text-anchor="middle" font-size="17" fill="#5b4c38" font-family="SimSun,serif">深色圈＝固定的窗格投影落点</text></svg></div><div class="puzzle-side"><div class="control-row">${angles.map(a=>`<button class="paper-button draft-angle ${a===local.draftAngle?'selected':''}" data-angle="${a}">${a<0?'左倾':a>0?'右倾':'水平'}</button>`).join('')}</div><p id="puzzle-status" class="puzzle-status">${local.draftAngle===30?'三处落点已经重合。':'切换倾斜角度，让三个圈同时落到固定落点上。'}</p></div></div>`, 'A3');
    bind('.draft-angle','click',el=>{
      local.draftAngle=Number(el.dataset.angle); openDraft();
      if(local.draftAngle===30){const result=send({type:'PUZZLE',id:'A3',value:30});if(accepted(result)){PineRenderer.closeModal(true);toast('三处标记重合，桌面恢复了阳光。');}}
      else status('投影偏移很大。',true);
    });
  }
  function openBlade() {
    const materials = hasItem(['indicatorMaterials','bladePartA','materialA']);
    openView('指示叶片', `<svg viewBox="0 0 800 300" width="100%" height="260"><path d="M400 250V100M400 150L260 45M400 150L540 45" stroke="#5d4932" stroke-width="15" fill="none"/><path d="M400 160Q500 70 580 120Q530 230 400 160Z" fill="${materials?'#7b8270':'none'}" stroke="#4d5144" stroke-width="6" stroke-dasharray="${materials?'0':'10 8'}"/></svg>
      <p>老师画下的指示叶片更大、更薄。薄木片提供形状，铜片卡住转轴。</p><div class="control-row"><button id="assemble-blade" class="paper-button" ${materials?'':'disabled'}>组合材料</button><button id="install-blade" class="paper-button" ${hasItem(['indicatorBlade'])?'':'disabled'}>安装到模型</button></div><p id="puzzle-status" class="puzzle-status"></p>`, 'B1');
    bind('#assemble-blade','click',()=>{const r=send({type:'COMBINE',items:['leafFrame','leafFilm'],result:'indicatorLeaf'});if(accepted(r))openBlade();else status('还缺能固定转轴的材料。',true);});
    bind('#install-blade','click',()=>{const r=send({type:'USE',item:'indicatorLeaf',target:'modelSocket'});if(accepted(r)){PineRenderer.closeModal(true);toast('叶片装上了。学生影像抬起了头。');}else status('这个位置装不上。',true);});
  }
  const TRANSMISSION_BELTS = [
    { id: 'left-mid', label: '左 → 中', home: [200, 322] },
    { id: 'mid-right', label: '中 → 右', home: [500, 322] },
    { id: 'left-right', label: '左 → 右（直连）', home: [800, 322] }
  ];
  const TRANSMISSION_SLOTS = [
    { id: 'slot-left-mid', x: 375, y: 150, want: 'left-mid', x1: 330, x2: 420 },
    { id: 'slot-mid-right', x: 625, y: 150, want: 'mid-right', x1: 580, x2: 670 }
  ];
  function beltMarkup(belt, placed) {
    const [x, y] = belt.home;
    const drag = placed ? '' : ` data-drag="belt" data-belt="${belt.id}"`;
    const cls = 'belt-art' + (placed ? ' belt-planted' : ' belt-in-rack') + (belt.id === 'left-right' ? ' belt-decoy' : '');
    return `<g class="${cls}"${drag} transform="translate(${x} ${y})">
      <path d="M-42-12H42M-42 12H42" fill="none" stroke="#8b6f45" stroke-width="9" stroke-linecap="round"/>
      <circle cx="-42" cy="0" r="10" fill="#a98d5c" stroke="#4a3b26" stroke-width="3"/>
      <circle cx="42" cy="0" r="10" fill="#a98d5c" stroke="#4a3b26" stroke-width="3"/>
      <text x="0" y="36" text-anchor="middle" font-size="14" fill="#4a3b26" font-family="SimSun,serif">${belt.label}</text></g>`;
  }
  function plantedBeltMarkup(slot) {
    const y = slot.y;
    return `<g class="belt-planted">
      <path d="M${slot.x1} ${y - 22}H${slot.x2}M${slot.x1} ${y + 22}H${slot.x2}" fill="none" stroke="#8b6f45" stroke-width="10" stroke-linecap="round"/>
      <path d="M${slot.x1} ${y - 22}V${y + 22}M${slot.x2} ${y - 22}V${y + 22}" fill="none" stroke="#a98d5c" stroke-width="8" stroke-linecap="round"/></g>`;
  }
  function openTransmission() {
    local.beltPlaced = local.beltPlaced || {};
    const installed = Object.keys(local.beltPlaced).length;
    const slotMarkup = TRANSMISSION_SLOTS.map(slot => local.beltPlaced[slot.id] ? plantedBeltMarkup(slot) :
      `<rect x="${slot.x1}" y="${slot.y - 60}" width="${slot.x2 - slot.x1}" height="120" rx="12" fill="none" stroke="#7d6a4b" stroke-width="3" stroke-dasharray="7 7" opacity=".55"/>`).join('');
    const rack = TRANSMISSION_BELTS.filter(b => !Object.values(local.beltPlaced).includes(b.id)).map(b => beltMarkup(b, false)).join('');
    const statusText = installed === 0 ? '拖动皮带，把左轮经中轮接到右轮。' : installed === 1 ? '已接上 1/2 根，还差一根。' : '动力接通了。';
    openView('传动调整', `<p class="puzzle-instruction">实验记录：低片由左轮驱动、高片由中轮驱动、中片由右轮驱动。动力要从左轮经中轮传到右轮。</p>
      <svg viewBox="0 0 1000 400" width="100%" height="360"><rect width="1000" height="400" fill="#c9bfa7"/>
        <g fill="#8b8068" stroke="#493d2e" stroke-width="7">
          <circle cx="250" cy="150" r="80"/><circle cx="500" cy="150" r="80"/><circle cx="750" cy="150" r="80"/>
          <circle cx="250" cy="150" r="22" fill="#4e4638"/><circle cx="500" cy="150" r="22" fill="#4e4638"/><circle cx="750" cy="150" r="22" fill="#4e4638"/>
        </g>
        <g fill="#3f3428" font-family="SimSun,serif" font-size="22" text-anchor="middle">
          <text x="250" y="272">低片</text><text x="500" y="272">高片</text><text x="750" y="272">中片</text>
        </g>
        ${slotMarkup}
        <path d="M120 150H170" stroke="#3f5f45" stroke-width="8" stroke-linecap="round"/><path d="M170 136V164" stroke="#3f5f45" stroke-width="8" stroke-linecap="round"/>
        <text x="120" y="122" fill="#3f5f45" font-size="15" font-family="SimSun,serif">动力</text>
        ${rack}</svg>
      <div class="control-row"><button class="paper-button" id="play-memory">重现四个音</button></div>
      <p id="puzzle-status" class="puzzle-status">${statusText}</p>`, 'B2');
    bind('#play-memory','click',()=>ctx.visualFourNotes());
  }
  function finishTransmission() {
    const r=send({type:'PUZZLE',id:'B2',value:{links:['input-middle','middle-output'],notes:['low','high','medium','low']}});
    if(accepted(r)){local.beltPlaced=null;PineRenderer.closeModal(true);ctx.visualFourNotes();toast('几次停顿后，模型第一次发出了完整的声音。');}
    else status('连接对了，但动力仍停在同一处，先听听四音记忆。',true);
  }
  function openConvergence() {
    local.views = local.views || new Set(); local.clues = local.clues || new Set();
    const items=[['leave','离校的脚步','memory-view'],['return','归来的脚步 · 多年后','memory-view'],
      ['note','离校字条','secondary clue'],['patch','修补痕迹','secondary clue']];
    const isDone=key=>local.views.has(key)||local.clues.has(key);
    const count=items.filter(([key])=>isDone(key)).length;
    const missing=items.filter(([key])=>!isDone(key)).map(([,label])=>label);
    const ready=count===items.length;
    const btn=(key,label,cls)=>`<button class="paper-button ${cls}${isDone(key)?' is-done':''}" data-id="${key}">${label}${isDone(key)?' ✓':''}</button>`;
    const memoryText = local.lastMemory==='return'
      ? '<strong>多年后</strong><br>脚步慢了下来。门前站着归来的学生，门内已经空了。'
      : local.lastMemory==='leave'
        ? '年轻学生提着行李经过，脚步很快，没有停下。'
        : '门旁留着两段脚步。第二段属于<strong>多年后</strong>。';
    openView('五五楼 · 时间片段', `<div class="control-row">${btn('leave','离校的脚步','memory-view')}${btn('return','归来的脚步 · 多年后','memory-view')}</div>
      <div class="document-paper" id="memory-description">${memoryText}</div>
      <div class="control-row">${btn('note','离校字条','secondary clue')}${btn('patch','修补痕迹','secondary clue')}<button class="paper-button" id="combine-clues" ${ready?'':'disabled'}>放在一起看</button></div>
      <p class="puzzle-status" id="converge-progress">已看 ${count}/4${missing.length?' · 还差：'+missing.join('、'):' · 可以放在一起看了'}</p>`, 'B3');
    bind('.memory-view','click',el=>{local.views.add(el.dataset.id);local.lastMemory=el.dataset.id;openConvergence();});
    bind('.clue','click',el=>{local.clues.add(el.dataset.id);openConvergence();});
    bind('#combine-clues','click',()=>{const r=send({type:'PUZZLE',id:'B3',value:{note:'departureNote',trace:'repairTrace'}});if(accepted(r)){local={};PineRenderer.closeModal(true);PineRenderer.flashCenter((global.PineContent&&PineContent.dialogues.act2.building55&&PineContent.dialogues.act2.building55.conclusion)||'他并不是没有回来。只是回来得太晚了。',3000);toast('归来者手里，一直攥着一枚准备交给老师的零件。',3600);}});
  }
  function openDevice() {
    const chapter=ctx.state.chapter, installed=gears();
    const ids=chapter==='act1'?['windowGear','soundGear']:chapter==='act2'?['indicatorGear','transmissionGear']:['nestedWindowGear','signatureGear'];
    const labels={windowGear:'窗格纹',soundGear:'声波纹',indicatorGear:'指示叶片纹',transmissionGear:'传动三轮纹',nestedWindowGear:'新旧窗格嵌套纹',signatureGear:'签名刻痕纹'};
    const slots={windowGear:'windowSlot',soundGear:'soundSlot',indicatorGear:'indicatorSlot',transmissionGear:'transmissionSlot',nestedWindowGear:'nestedWindowSlot',signatureGear:'signatureSlot'};
    const repaired=chapter!=='act2'||PineSceneUtil.flag(ctx.state,['deviceRepaired','b55DeviceRepaired']);
    const memories=chapter!=='act3'||PineSceneUtil.flag(ctx.state,['memoriesAligned','rootMemoriesAligned']);
    const gearNode=(x,i)=>{
      const id=ids[i], on=installed.includes(id);
      return `<g><rect x="${x-64}" y="112" width="128" height="128" rx="14" fill="#6c5d47" stroke="#3d3227" stroke-width="5"/>
        ${PineArt.gear(id,{x,y:176,scale:.8,installed:on})}
        <text x="${x}" y="272" text-anchor="middle" font-size="18" fill="#efe4c8" font-family="SimSun,serif">${labels[id]}</text>
        <text x="${x}" y="296" text-anchor="middle" font-size="16" fill="${on?'#cfe0c2':'#c9b997'}" font-family="SimSun,serif">${on?'已装入':'空槽'}</text></g>`;
    };
    const breakHint = chapter==='act2' && !repaired
      ? `<g class="device-break">
          <path d="M470 132L486 168L470 204M530 132L514 168L530 204" fill="none" stroke="#c14c31" stroke-width="7" stroke-linecap="round"/>
          <circle cx="500" cy="180" r="56" fill="none" stroke="#c14c31" stroke-width="4" stroke-dasharray="6 6"/>
          <text x="500" y="104" text-anchor="middle" font-size="16" fill="#f0c9bd" font-family="SimSun,serif">中间轴断开</text></g>`
      : `<g class="device-ok"><circle cx="500" cy="180" r="46" fill="none" stroke="#d8c084" stroke-width="5"/><circle cx="500" cy="180" r="12" fill="#2f281f"/></g>`;
    openView(chapter==='act3'?'树根刻轮装置':'刻轮装置', `<p class="puzzle-instruction">${chapter==='act2'?'先修复卡住的传动连接：图上的断口就是没接上的那根轴。':chapter==='act3'?'先把旧窗影与名册对入两个槽位。':'两个空位分别刻着窗格纹与声波纹。'}</p>
      <svg viewBox="0 0 1000 330" width="100%" height="220">
        <rect x="60" y="70" width="880" height="250" rx="22" fill="#817259" stroke="#3d3227" stroke-width="8"/>
        <path d="M300 176H700" stroke="#5a4a36" stroke-width="10"/>
        ${gearNode(300,0)}${gearNode(700,1)}
        <circle cx="500" cy="180" r="42" fill="#4d4233" stroke="#a58b58" stroke-width="5"/>
        ${chapter==='act2'?'':`<circle cx="500" cy="180" r="14" fill="#2f281f"/>`}
        ${breakHint}
      </svg>
      ${chapter==='act2'&&!repaired?`<p class="stage-label">① 修复传动</p><div class="control-row"><button class="paper-button repair-link" data-value="0">接左轴</button><button class="paper-button repair-link" data-value="1">接中轴</button><button class="paper-button repair-link" data-value="2">接右轴</button></div>`:''}
      ${chapter==='act3'&&!memories?`<p class="stage-label">① 对入记忆</p><div class="control-row"><button class="paper-button align-memory" data-memory="oldWindowShadow">旋转旧窗影至 30°</button><button class="paper-button align-memory" data-memory="roster1959">旋转名册至 330°</button></div>`:''}
      <p class="stage-label">② 装入齿轮</p>
      <div class="control-row">${ids.map(id=>`<button class="paper-button install-gear" data-gear="${id}" ${installed.includes(id)||!hasItem([id])||(chapter==='act2'&&!repaired)?'disabled':''}>装入${labels[id]}</button>`).join('')}</div>
      <p class="stage-label">③ 嵌入年轮珀 · 转动手柄</p>
      <div class="control-row"><button class="paper-button" id="seat-amber">嵌入年轮珀</button><button class="paper-button" id="turn-device">转动手柄</button></div>
      <p id="puzzle-status" class="puzzle-status">${chapter==='act2'&&!repaired?'传动还没接上，齿轮先装不进去。':''}</p>`, 'DEVICE');
    bind('.repair-link','click',el=>{const r=send({type:'PUZZLE',id:'B4_REPAIR',value:Number(el.dataset.value)===1?'aligned':'misaligned'});if(accepted(r))openDevice();else status('装置卡住了，这个轴仍错位。',true);});
    bind('.align-memory','click',el=>{const memory=el.dataset.memory,slot=memory==='oldWindowShadow'?'nestedWindowSlot':'signatureSlot';const r=send({type:'PUZZLE',id:'C3_MEMORY',value:{memory,slot}});if(accepted(r))openDevice();else status('记忆尚未对齐，齿轮无法咬合。',true);});
    bind('.install-gear','click',el=>{const gear=el.dataset.gear,r=send({type:'USE',item:gear,target:slots[gear]});if(accepted(r))openDevice();else status('这个槽位与齿轮纹样不对应。',true);});
    bind('#seat-amber','click',()=>{const r=send({type:'USE',item:'amber',target:'amberSocket'});if(accepted(r))openDevice();else status('还缺少能带动刻针的结构。',true);});
    bind('#turn-device','click',()=>{const r=send({type:'ENGRAVE',act:chapter});if(accepted(r)){PineRenderer.closeModal(true);PineAudio.play('engrave');toast('刻针停下后，松针光迹亮了起来。',3000);}else status('手柄空转。齿轮、连接或记忆还没有准备好。',true);});
  }
  function projectionDistance() { const p = local.projection; return p ? Math.hypot(p.x - 760, p.y - 300) : 0; }
  function projectionStatusText() {
    const p = local.projection; if (!p) return '';
    const d = projectionDistance(), a = angleDiff(p.angle, 45);
    if (d <= tolerance() && a <= 8) return '对上了。';
    if (a > 8 && d > tolerance()) return `角度还差 ${a}°，位置还差 ${Math.round(d)}。`;
    if (a > 8) return `位置对了，角度还差 ${a}°。`;
    return `角度对了，位置还差 ${Math.round(d)}。`;
  }
  function openProjection() {
    local.projection = local.projection || { x: 585, y: 470, angle: 0 };
    const p = local.projection, solved = local.projectionSolved;
    const target = `<g id="old-window-target" transform="translate(760 300) rotate(45)" opacity=".55">
        <rect x="-130" y="-86" width="260" height="172" fill="#4e5b50" opacity=".22"/>
        <path d="M-130-86H130V86H-130ZM-44-86V86M44-86V86M-130 0H130" fill="none" stroke="#3f4a42" stroke-width="9"/>
        <path d="M-130-86H130V86H-130Z" fill="none" stroke="#d8c084" stroke-width="3" stroke-dasharray="9 7"/>
      </g>`;
    const piece = `<g id="projection-piece" data-drag="projection" class="draggable" transform="translate(${p.x} ${p.y}) rotate(${p.angle})">
        <rect x="-130" y="-86" width="260" height="172" fill="#d8c084" opacity=".14"/>
        <path d="M-130-86H130V86H-130ZM-44-86V86M44-86V86M-130 0H130" fill="none" stroke="#b6995e" stroke-width="7"/>
        <g transform="translate(-150 84)"><path d="M-26 3Q-30-22-8-32Q16-36 30-14Q36 8 16 26Q-8 32-26 3Z" fill="#765b3b" stroke="#3e3328" stroke-width="4"/><ellipse cx="1" cy="-2" rx="15" ry="17" fill="none" stroke="#a88b56" stroke-width="2"/><path d="M-3 12Q-9-2 1-16Q10-2 6 12Z" fill="#342e26"/></g>
      </g>`;
    openView('投射对位', `<div class="puzzle-layout"><div class="puzzle-main"><p class="puzzle-instruction">墙左侧是重建后的新窗格，右侧是它投下的旧窗影。把年轮珀投出的图样拖到旧窗影上，再用按钮转到 45°，位置和角度同时对上就会吸附。</p>
      <svg class="puzzle-svg" viewBox="0 0 1280 620"><rect width="1280" height="620" fill="#c8bfa8"/>
        <path d="M0 520H1280" stroke="#a69b83" stroke-width="4"/>
        <g id="wall-new-window" transform="translate(255 250)">
          <rect x="-170" y="-110" width="340" height="250" fill="#8c9a8c" stroke="#453d31" stroke-width="9"/>
          <rect x="-150" y="-92" width="300" height="214" fill="#b7bda8" stroke="#5d6558" stroke-width="4"/>
          <path d="M-75 -92V122M0 -92V122M75 -92V122M-150 15H150" stroke="#5b675c" stroke-width="7"/>
          <text x="0" y="168" text-anchor="middle" font-size="17" fill="#4a4336" font-family="SimSun,serif">重建后的新窗格</text>
        </g>
        ${target}
        <text x="760" y="118" text-anchor="middle" font-size="17" fill="#6b5f4b" font-family="SimSun,serif">墙上的旧窗影（目标：45°）</text>
        ${piece}
      </svg></div><div class="puzzle-side"><div class="control-row"><button class="paper-button rotate-projection" data-delta="-10" ${solved?'disabled':''}>逆时针 10°</button><span id="projection-angle">${p.angle}°</span><button class="paper-button rotate-projection" data-delta="10" ${solved?'disabled':''}>顺时针 10°</button></div>
      <p id="puzzle-status" class="puzzle-status">${solved ? '对上了。' : projectionStatusText()}</p></div></div>`, 'C1');
    bind('.rotate-projection','click',el=>{
      if (local.projectionSolved) return;
      local.projection.angle = (local.projection.angle + Number(el.dataset.delta) + 360) % 360;
      openProjection(); checkProjection();
    });
  }
  function finishProjection() {
    if (local.projectionSent) return;
    local.projectionSent = true;
    PineRenderer.closeModal(true);
    const r = send({ type: 'PUZZLE', id: 'C1', value: { x: 220, y: 140, angle: 45 } });
    if (accepted(r)) { local.projection = null; local.projectionSolved = false; local.projectionSent = false; PineAudio.play('graft'); toast('差异显形了。教案上抄着同一个改法。', 3400); }
    else { local.projectionSent = false; PineRenderer.toast('投影还没有对上。'); }
  }
  function checkProjection() {
    const p = local.projection; if (!p || local.projectionSolved) return;
    if (projectionDistance() <= tolerance() && angleDiff(p.angle, 45) <= 8) {
      local.projectionSolved = true;
      local.projection.x = 760; local.projection.y = 300; local.projection.angle = 45;
      const el = $('projection-piece');
      if (el) el.setAttribute('transform', 'translate(760 300) rotate(45)');
      document.querySelectorAll('.rotate-projection').forEach(b => b.disabled = true);
      const st = $('puzzle-status'); if (st) st.textContent = '对上了。';
      setTimeout(finishProjection, 600);
    } else {
      const st = $('puzzle-status'); if (st) st.textContent = projectionStatusText();
    }
  }
  function openAlumniStep(data) {
    const step=data.step||'wall';
    if(step==='wall'){
      openView('返校纪念墙','<div class="document-paper">一九八六年后，历届返校者的名字刻满墙面。<br><br>你找了很久，没有找到「刘长睿」。</div><div class="control-row"><button class="paper-button" data-action="OPEN_ALUMNI_STEP" data-step="roster">查看旁边的旧名册</button></div>','C2');
      // 纪念墙可自由查看，不推进必要线索门槛。
    } else if(step==='roster'){
      openView('1959 年学生名册','<div class="document-paper">课堂／实验记录<br><br>……<br>刘长睿<br>……<br><br>名字没有被划掉。名册边角标着一份教案的编号。</div><div class="control-row"><button class="paper-button" data-action="OPEN_ALUMNI_STEP" data-step="lesson">按编号找教案</button></div>','C2');
      send({type:'PUZZLE',id:'C2_ROSTER',value:{year:1959,name:'刘长睿'}});
    } else if(step==='lesson'){
      openView('周老师的教案','<div class="document-paper">指示叶片再薄一分。<br>三片音：低、高、中。<br><br>旁边贴着前工院重建时参考的图样摘记。</div><div class="control-row"><button class="paper-button" data-action="OPEN_ALUMNI_STEP" data-step="projection">把 1959 年的记忆投上去</button></div>','C2');
      send({type:'PUZZLE',id:'C2_LESSON',value:'lessonPlan'});
    } else if(step==='projection'){
      openView('记忆投射','<div class="document-paper">当年那处改法，被一笔一笔抄进教案。<br><br>后来，它又出现在一九八七年重建的图样里。</div><div class="control-row"><button class="paper-button" data-action="OPEN_ALUMNI_STEP" data-step="letter">完全展开随身携带的信</button></div>','C2');
      send({type:'PUZZLE',id:'C2_PROJECT',value:{memory:'modelTuning1959',target:'lessonPlan'}});
    } else {
      const d=PineContent.dialogues.act3.letter;
      openView('信 · 内侧',`<div class="document-paper">${d.front.join('<br>')}<div class="fold"></div>${d.inside.join('<br>')}</div><div class="control-row"><button class="paper-button" id="fold-letter">折好，收回来</button></div>`,'C2');
      send({type:'PUZZLE',id:'C2_LETTER',value:'unfold'});
      bind('#fold-letter','click',()=>PineRenderer.closeModal());
    }
  }
  function openGraft(data) {
    const act=data.act||ctx.state.chapter; local.graftAngle=local.graftAngle||0; local.graftAct=act;
    const target={prologue:40,act1:90,act2:220,act3:320}[act];
    const diff=angleDiff(local.graftAngle,target);
    const solved=diff<=8;
    const polar=(deg,r)=>[520+Math.sin(deg*Math.PI/180)*r, 280-Math.cos(deg*Math.PI/180)*r];
    const arc=(from,to,r1,r2)=>{const [x1,y1]=polar(from,r1),[x2,y2]=polar(to,r1),[x3,y3]=polar(to,r2),[x4,y4]=polar(from,r2);
      return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${r1} ${r1} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}L${x3.toFixed(1)} ${y3.toFixed(1)}A${r2} ${r2} 0 0 0 ${x4.toFixed(1)} ${y4.toFixed(1)}Z`;};
    const statusText = solved ? '接合完成' : `还差 ${diff}°`;
    const polarLocal = (deg, r) => [Math.sin(deg * Math.PI / 180) * r, -Math.cos(deg * Math.PI / 180) * r];
    let ticks = '';
    for (let k = 0; k < 12; k += 1) {
      const a = k * 30, major = k % 3 === 0;
      const p1 = polarLocal(a, major ? 95 : 99), p2 = polarLocal(a, major ? 109 : 108);
      ticks += `<path d="M${p1[0].toFixed(1)} ${p1[1].toFixed(1)}L${p2[0].toFixed(1)} ${p2[1].toFixed(1)}" stroke-width="${major ? 3.8 : 2.2}" opacity="${major ? .6 : .34}"/>`;
    }
    let arms = '';
    for (let k = 0; k < 4; k += 1) {
      arms += `<g transform="rotate(${k * 90})"><path d="M0 -151L-7 -135H7Z" fill="#e6cb96" stroke="#2a2015" stroke-width="2.4" stroke-linejoin="round"/><path d="M0 -132V-114" fill="none" stroke="#efd08b" stroke-width="6" stroke-linecap="round"/></g>`;
    }
    const needle = 'M0 -86 L7.5 -68 L0 -50 L-7.5 -68Z';
    const dialSvg = `<svg class="puzzle-svg" viewBox="0 0 1000 540" role="img" aria-label="年轮接合转盘">
      <defs>
        <radialGradient id="gBg" cx="50%" cy="50%" r="70%">
          <stop offset="0" stop-color="#3d3526"/><stop offset=".6" stop-color="#2a251b"/><stop offset="1" stop-color="#1b1811"/>
        </radialGradient>
        <linearGradient id="gTrunk" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#3f3223"/><stop offset=".35" stop-color="#6f583d"/>
          <stop offset=".62" stop-color="#7c6243"/><stop offset="1" stop-color="#3b2e20"/>
        </linearGradient>
        <radialGradient id="gRingWood" cx="38%" cy="32%" r="75%">
          <stop offset="0" stop-color="#a17f56"/><stop offset=".45" stop-color="#6d4f2f"/>
          <stop offset="1" stop-color="#3b2a18"/>
        </radialGradient>
        <radialGradient id="gRecess" cx="42%" cy="35%" r="70%">
          <stop offset="0" stop-color="#6d5435"/><stop offset="1" stop-color="#382818"/>
        </radialGradient>
        <radialGradient id="gHub" cx="40%" cy="35%" r="70%">
          <stop offset="0" stop-color="#937046"/><stop offset="1" stop-color="#3d2c1a"/>
        </radialGradient>
        <radialGradient id="gAmber" cx="38%" cy="32%" r="70%">
          <stop offset="0" stop-color="#ffe0a8"/><stop offset=".45" stop-color="#d99c52"/>
          <stop offset="1" stop-color="#985b26"/>
        </radialGradient>
        <linearGradient id="gNeedle" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#c9a36e"/><stop offset="1" stop-color="#7d562f"/>
        </linearGradient>
        <radialGradient id="gVig" cx="50%" cy="45%" r="75%">
          <stop offset=".55" stop-color="#0b0906" stop-opacity="0"/>
          <stop offset="1" stop-color="#0b0906" stop-opacity=".55"/>
        </radialGradient>
        <filter id="gBlur"><feGaussianBlur stdDeviation="9"/></filter>
        <filter id="gGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.5" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <filter id="gGrain">
          <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="9" stitchTiles="stitch"/>
          <feColorMatrix type="matrix" values="0 0 0 0 .35  0 0 0 0 .28  0 0 0 0 .18  0 0 0 .35 0"/>
        </filter>
      </defs>
      <rect width="1000" height="540" fill="url(#gBg)"/>
      <g fill="none" stroke="#d8b77a" opacity=".07">
        <circle cx="520" cy="280" r="210"/><circle cx="520" cy="280" r="238"/>
        <circle cx="520" cy="280" r="268"/>
      </g>
      <g>
        <path d="M470 540Q420 350 480 0H580Q530 250 590 540Z" fill="url(#gTrunk)" stroke="#1f1912" stroke-width="11"/>
        <path d="M520 450Q470 300 535 90" fill="none" stroke="#1a1510" stroke-width="13" stroke-linecap="round"/>
        <path d="M488 515Q452 385 492 220" fill="none" stroke="#a5865a" stroke-width="4" opacity=".35" stroke-linecap="round"/>
        <path d="M552 470Q522 350 552 190" fill="none" stroke="#2f2519" stroke-width="4" opacity=".6" stroke-linecap="round"/>
        <g fill="none" stroke="#3a2d1e" stroke-width="3" opacity=".55" stroke-linecap="round">
          <path d="M500 420q16 30 8 66M540 330q14 24 8 52M506 290q10 18 6 38M548 200q10 20 6 38M508 160q11 16 8 30"/>
        </g>
        <g fill="#6e7a55" opacity=".5">
          <ellipse cx="494" cy="518" rx="16" ry="6"/><ellipse cx="550" cy="532" rx="20" ry="7"/><ellipse cx="470" cy="500" rx="9" ry="4"/>
        </g>
      </g>
      <g>
        <path d="${arc(target - 8, target + 8, 133, 114)}" fill="#e6c48b" opacity=".32"/>
        <path d="${arc(target - 8, target + 8, 133, 114)}" fill="none" stroke="#ecd39b" stroke-width="1.5" opacity=".42"/>
        <circle cx="520" cy="280" r="146" fill="none" stroke="#e6c486" stroke-width="1.6" stroke-dasharray="3 10" opacity=".32"/>
        <g filter="url(#gGlow)"><g transform="translate(520 280) rotate(${target})">${arms}</g></g>
        <circle cx="520" cy="280" r="153" fill="none" stroke="#f0cd88" stroke-width="1.4" opacity=".18"/>
      </g>
      <ellipse cx="523" cy="292" rx="126" ry="118" fill="#0c0906" opacity=".42" filter="url(#gBlur)"/>
      <g id="graft-ring" data-drag="graft" class="draggable${solved ? ' graft-done' : ''}" transform="translate(520 280)">
        <circle r="116" fill="url(#gRingWood)" stroke="#211a12" stroke-width="9"/>
        <circle r="110.5" fill="none" stroke="#b98a5e" stroke-width="1.8" opacity=".38"/>
        <circle r="92" fill="url(#gRecess)" stroke="#211a12" stroke-width="5"/>
        <circle r="86" fill="none" stroke="#2e2114" stroke-width="2" opacity=".45"/>
        <g fill="none" stroke="#b98a5e" stroke-linecap="round">${ticks}</g>
        <g fill="none" stroke="#3f2d1a" stroke-width="2.4" opacity=".5" stroke-linecap="round">
          <path d="M-92 38q38 22 100 14M-100 50q44 26 116 18M-80 64q34 18 86 12M-70 -50q34 -20 78 -14M-58 -66q30 -16 68 -12"/>
          <path d="M-104 16q40 12 92 8M-98 -38q36 6 72 20M-56 84q28 8 62 4" stroke="#b5905d" stroke-width="2" opacity=".22"/>
        </g>
        <g class="ring-turn" transform="rotate(${local.graftAngle})">
          <circle r="80" fill="none" stroke="#c19a68" stroke-width="3.4" stroke-dasharray="100 30" opacity=".5"/>
          <path d="${needle}" fill="url(#gNeedle)" stroke="#211a12" stroke-width="3" stroke-linejoin="round"/>
          <circle cx="0" cy="-68" r="3.2" fill="#fff2c8" opacity=".9"/>
        </g>
        <circle r="50" fill="url(#gHub)" stroke="#211a12" stroke-width="7"/>
        <circle r="40" fill="none" stroke="#b98a5e" stroke-width="2" opacity=".45"/>
        <circle r="29" fill="url(#gAmber)" stroke="#2a1c0e" stroke-width="5"/>
        <circle r="21" fill="none" stroke="#a16c35" stroke-width="3" opacity=".52"/>
        <circle r="12.5" fill="none" stroke="#a16c35" stroke-width="2.6" opacity=".52"/>
        <ellipse cx="-9" cy="-11" rx="5.0" ry="3.0" fill="#ffe8b8" opacity=".38" transform="rotate(-28 -9 -11)"/>
        <g fill="#2f2114">
          <circle cx="-95" cy="-30" r="2.8"/><circle cx="95" cy="30" r="2.8"/>
          <circle cx="-30" cy="95" r="2.8"/><circle cx="30" cy="-95" r="2.8"/>
        </g>
      </g>
      <rect width="1000" height="540" fill="url(#gVig)"/>
      <rect width="1000" height="540" filter="url(#gGrain)" opacity=".28" style="mix-blend-mode:multiply"/>
    </svg>`;
    openView('年轮接合', `<div class="puzzle-layout"><div class="puzzle-main"><p class="puzzle-instruction">只旋转新刻的那一圈。外圈的金色刻线就是目标，转到 ${target}° 附近会自动吸附。</p>
      ${dialSvg}</div><div class="puzzle-side"><div class="control-row"><button class="paper-button rotate-graft" data-delta="-90" ${solved?'disabled':''}>−90°</button><button class="paper-button rotate-graft" data-delta="-10" ${solved?'disabled':''}>−10°</button><span>${local.graftAngle}°</span><button class="paper-button rotate-graft" data-delta="10" ${solved?'disabled':''}>＋10°</button><button class="paper-button rotate-graft" data-delta="90" ${solved?'disabled':''}>＋90°</button></div><p id="puzzle-status" class="puzzle-status">${statusText}</p></div></div>`, 'GRAFT');
    bind('.rotate-graft','click',el=>{local.graftAngle=(local.graftAngle+Number(el.dataset.delta)+360)%360;openGraft({act});checkGraft(act,target);});
    if(solved && !local.graftSolved) { local.graftSolved=true; setTimeout(()=>finishGraft(act,target), 800); }
  }
  function finishGraft(act,target) {
    PineRenderer.closeModal(true);
    const r=send({type:'GRAFT',act,angle:local.graftAngle,value:local.graftAngle});
    if(accepted(r)){local.graftAngle=0;local.graftSolved=false;PineAudio.play('graft');}else{local.graftSolved=false;toast('纹路还没有吸附。');}
  }
  function checkGraft(act,target) {
    if(angleDiff(local.graftAngle,target)>8)return;
    if(local.graftSolved)return;
    local.graftSolved=true;
    const ring=document.querySelector('#graft-ring'); if(ring)ring.classList.add('graft-done');
    const st=document.querySelector('#puzzle-status'); if(st)st.textContent='接合完成';
    document.querySelectorAll('.rotate-graft').forEach(b=>b.disabled=true);
    setTimeout(()=>finishGraft(act,target), 800);
  }
  function openEvidence(data) {
    const id=data.id;
    if(id==='ceremony'){
      const books=[
        { year:1999, names:['王建国','李慧兰','周明远','陈立群','赵春生','孙文博'] },
        { year:2000, names:['张启明','刘玉珍','吴海峰','郑晓东','马文静','高志远'] },
        { year:2001, names:['何秀英','林国栋','徐子航','朱文华','胡亚楠','邓永强'] },
        { year:2002, names:['钱敏','沈立','许文轩','曹俊','严雪梅','罗建'] }
      ];
      const current=books.find(b=>b.year===local.ceremonyYear);
      openView('最后一排 · 典礼册', `<p class="puzzle-instruction">名册续页上盖着「二〇〇二」的戳。最后一排摆着四年的典礼册，逐年翻一翻，在名单里找沈立。</p>
        <div class="control-row">${books.map(b=>`<button class="paper-button ceremony-book${local.ceremonyYear===b.year?' is-current':''}" data-year="${b.year}">${b.year} 年</button>`).join('')}</div>
        ${current?`<div class="document-paper"><p><strong>${current.year} 年典礼记录 · 最后一排座席</strong></p><div class="ceremony-names">${current.names.map(n=>`<button class="name-chip" data-name="${n}">${n}</button>`).join('')}</div></div>`:'<p>先翻开某一年的典礼册。</p>'}
        <p id="puzzle-status" class="puzzle-status">${local.ceremonyStatus||''}</p>`, 'D1');
      bind('.ceremony-book','click',el=>{local.ceremonyYear=Number(el.dataset.year);local.ceremonyStatus='';openEvidence({id});});
      bind('.name-chip','click',el=>{
        const name=el.dataset.name;
        if(name!=='沈立'){local.ceremonyStatus='这一届没有沈立。';openEvidence({id});return;}
        const r=send({type:'PUZZLE',id:'D1',value:{year:2002,name:'沈立'}});
        if(accepted(r)){local={};PineRenderer.closeModal(true);toast('典礼记录上，是沈立的名字。',3200);}
      });
    } else if(id==='roster'){
      local.rosterPage=local.rosterPage||1;
      openView('名册续页',`<div class="document-paper">${local.rosterPage<3?'课堂记录与返校签名<br><br>……<br>这一页还没有沈立。':'续页<br><br>刘长睿<br>……<br>……<br><strong>沈立</strong><br><span class="evidence-stamp">二〇〇二</span>'}</div><div class="control-row"><button class="paper-button" id="roster-next">${local.rosterPage<3?'往后翻':'记录这个签名'}</button></div>`,'D2');
      bind('#roster-next','click',()=>{if(local.rosterPage<3){local.rosterPage++;openEvidence({id});}else{const r=send({type:'PUZZLE',id:'D2',value:{page:'continuation',name:'沈立'}});if(accepted(r))PineRenderer.closeModal(true);}});
    }
  }
  function open(action,data) {
    ctx=data;ctx.state=data.state;active=action;
    if(action==='OPEN_LIBRARY_LOCK')openLibraryLock();
    else if(action==='OPEN_BLUEPRINT')openBlueprint();
    else if(action==='OPEN_DRAFT')openDraft();
    else if(action==='OPEN_BLADE')openBlade();
    else if(action==='OPEN_TRANSMISSION')openTransmission();
    else if(action==='OPEN_CONVERGENCE')openConvergence();
    else if(action==='OPEN_DEVICE')openDevice();
    else if(action==='OPEN_PROJECTION')openProjection();
    else if(action==='OPEN_ALUMNI_STEP')openAlumniStep(data);
    else if(action==='OPEN_GRAFT')openGraft(data);
    else if(action==='OPEN_EVIDENCE')openEvidence(data);
  }
  function drag(data, context) {
    if(context)ctx=context;
    if(!ctx)return;
    if(data.id==='blueprint'&&active==='A2'){
      const piece=$('blueprint-piece');if(!piece)return;
      const x=850+data.dx,y=170+data.dy;
      if(data.phase!=='end'&&data.phase!=='cancel')piece.setAttribute('transform',`translate(${x} ${y})`);
      if(data.phase==='end'){
        if(Math.hypot(x-580,y-170)<=tolerance()){piece.setAttribute('transform','translate(580 170)');const r=send({type:'PUZZLE',id:'A2',value:{x:160,y:96,angle:90}});if(accepted(r)){PineRenderer.closeModal(true);toast('撕口与线条接上了。');}else toast('线条还没有接上。');}
        else{piece.setAttribute('transform','translate(850 170)');status('碎片弹回原位。',true);}
      }
    } else if(data.id==='projection'&&active==='C1'){
      if(local.projectionSolved)return;
      if(data.phase==='start'){local.projectionStart={x:local.projection.x,y:local.projection.y};return;}
      const base=local.projectionStart||{x:350,y:400};
      local.projection.x=Math.max(80,Math.min(1200,base.x+data.dx));local.projection.y=Math.max(120,Math.min(560,base.y+data.dy));
      const piece=$('projection-piece');if(piece)piece.setAttribute('transform',`translate(${local.projection.x} ${local.projection.y}) rotate(${local.projection.angle})`);
      if(data.phase==='end'){local.projectionStart=null;checkProjection();}
      else {const st=$('puzzle-status');if(st)st.textContent=projectionStatusText();}
    } else if(data.id==='graft'&&active==='GRAFT'){
      local.graftAngle=(Math.atan2(data.y-280,data.x-520)*180/Math.PI+450)%360;
      const ring=document.querySelector('#graft-ring .ring-turn');
      if(ring)ring.setAttribute('transform',`rotate(${local.graftAngle})`);
      if(data.phase==='end'){
        const targets={prologue:40,act1:90,act2:220,act3:320};
        checkGraft(local.graftAct,targets[local.graftAct]);
      }
    } else if(data.id==='belt'&&active==='B2'){
      const el=data.target;if(!el)return;
      const beltId=el.dataset.belt;const belt=TRANSMISSION_BELTS.find(b=>b.id===beltId);if(!belt)return;
      if(data.phase==='move'){el.classList.add('is-dragging');el.setAttribute('transform',`translate(${belt.home[0]+data.dx} ${belt.home[1]+data.dy})`);return;}
      if(data.phase==='cancel'){el.classList.remove('is-dragging');el.setAttribute('transform',`translate(${belt.home[0]} ${belt.home[1]})`);return;}
      const slot=TRANSMISSION_SLOTS.find(s=>Math.hypot(data.x-s.x,data.y-s.y)<120);
      if(slot&&slot.want===beltId&&!local.beltPlaced[slot.id]){
        local.beltPlaced[slot.id]=beltId;
        openTransmission();
        if(Object.keys(local.beltPlaced).length===TRANSMISSION_SLOTS.length){setTimeout(()=>finishTransmission(),420);}
      } else {
        el.classList.remove('is-dragging');
        el.setAttribute('transform',`translate(${belt.home[0]} ${belt.home[1]})`);
        if(slot&&beltId==='left-right')status('这条皮带绕过了中轮，动力必须先经过中间那枚轮。',true);
        else if(slot)status('这条皮带接的不是这个缺口。',true);
      }
    } else if(data.id==='plaque'&&active==='D3'){
      local.plaque.x=280+data.dx;local.plaque.y=390+data.dy;
      const piece=$('plaque-amber');if(piece)piece.setAttribute('transform',`translate(${local.plaque.x} ${local.plaque.y})`);
      if(data.phase==='end'){
        if(Math.hypot(local.plaque.x-770,local.plaque.y-320)<=tolerance()*1.5){const r=send({type:'PUZZLE',id:'D3',value:{target:'repairPlaque',name:'沈立'}});if(accepted(r)){PineRenderer.closeModal(true);toast('施工铭牌上，是沈立的名字。');}}
        else status('这一片还没有被照亮。',true);
      }
    } else if(data.id==='support'){
      const wood=$('support-wood');
      if (!wood) return;
      const rest = PineSceneUtil.supportRest;
      const x = rest.x + data.dx, y = rest.y + data.dy;
      if (data.phase !== 'end') {
        wood.setAttribute('transform', `translate(${x} ${y})`);
      } else if (Math.hypot(data.dx, data.dy) < 16 || Math.hypot(x - 655, y - 530) <= 150) {
        send({type:'USE',item:'supportWood',target:'seedling'});
      } else {
        wood.setAttribute('transform', `translate(${rest.x} ${rest.y})`);
        toast('把支撑木拖到幼苗旁，让它站稳。');
      }
    }
  }
  global.PinePuzzleUI={open,drag};
})(window);
