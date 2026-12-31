/* === ЕДИНЫЙ ДВИЖОК ОТРИСОВКИ, ТЕПЛОВИЗОРА И DRAG & DROP === */

const DIRS = Array.of('up', 'right', 'down', 'left');
const DIR_LABELS = { up: '↑ Вверх', right: '→ Вправо', down: '↓ Вниз', left: '← Влево' };
const DIR2_LABELS = { none: 'Нет (1 поток)', up: '↑ Вверх', right: '→ Вправо', down: '↓ Вниз', left: '← Влево' };

function heatCol(t, a) {
  const r = Math.max(0, Math.min(1, (t - 35) / 62));
  const h = Math.round((1 - r) * 235);
  return 'hsla(' + h + ', 88%, 48%, ' + (a || 0.85) + ')';
}

function finishActivePipe() {
  if (state.activePipePts && state.activePipePts.length >= 2) {
state.coolPipes.push({ id: 'hp' + Date.now(), dia: state.pipeDia, thickZ: Math.min(state.pipeDia || 8, state.pipeThickZ || 2.5), pts: state.activePipePts.slice() });
  }
  state.activePipePts = Array.of();
  render();
}

let _rafPending = false;
let _lastRenderTs = 0;
window._lastRenderMs = 0;
window._renderFrameCount = 0;

function render() {
  if (_rafPending) return;
  _rafPending = true;
  const stepTick = (now) => {
    const cap = state.fpsCap || 0;
    const minInterval = cap > 0 ? (1000 / cap) : 0;
    if (minInterval > 0 && (now - _lastRenderTs) < minInterval - 1) {
      requestAnimationFrame(stepTick);
      return;
    }
    _lastRenderTs = now;
    _rafPending = false;
    const t0 = performance.now();
    renderNow();
    window._lastRenderMs = +(performance.now() - t0).toFixed(2);
    window._renderFrameCount++;
  };
  requestAnimationFrame(stepTick);
}
function renderNow() {
if (typeof captureHistorySnapshot === 'function') captureHistorySnapshot();
const sim = simulate();
  if (!window._v31TipReady) {
    window._v31TipReady = true;
    const tipBox = document.createElement('div');
    tipBox.style.cssText = 'display:none;position:fixed;max-width:290px;background:rgba(9,13,22,0.97);color:#e0f2fe;border:1px solid #38bdf8;padding:6px 10px;border-radius:6px;font-size:11px;line-height:1.35;z-index:10005;pointer-events:none;box-shadow:0 8px 24px rgba(0,0,0,0.85);';
    document.body.appendChild(tipBox);
    document.addEventListener('mousemove', e => {
      const elWithTip = e.target && e.target.closest ? e.target.closest('[data-tip]') : null;
      if (elWithTip && elWithTip.dataset.tip) {
        tipBox.textContent = elWithTip.dataset.tip;
        tipBox.style.display = 'block';
        tipBox.style.left = Math.min(window.innerWidth - 310, e.clientX + 14) + 'px';
        tipBox.style.top = Math.min(window.innerHeight - 75, e.clientY + 14) + 'px';
      } else {
        tipBox.style.display = 'none';
      }
    });
  }

  document.querySelectorAll('.lvl-btn').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.lvl, 10) === state.level);
  });

  const btnBoost = document.getElementById('btnBoost');
  if (btnBoost) {
    btnBoost.textContent = 'Turbo / Boost: ' + (state.boostEnabled ? 'ВКЛ' : 'ВЫКЛ');
    btnBoost.classList.toggle('primary', state.boostEnabled);
  }

  const btnHeat = document.getElementById('btnHeatmap');
  if (btnHeat) {
    btnHeat.textContent = 'Тепловизор: ' + (state.heatmapMode ? 'ВКЛ' : 'ВЫКЛ');
    btnHeat.classList.toggle('primary', state.heatmapMode);
  }
const btnPwr = document.getElementById('btnPowerMode');
if (btnPwr) {
  const pm = state.powerMode || 'mains';
  const mapLbl = {
    mains: '🔌 Питание: Сеть (100%)',
    hybrid: '⚡ Питание: Гибрид (85%)',
    battery: '🔋 Питание: Батарея (65%)'
  };
  btnPwr.textContent = mapLbl[pm] || mapLbl.mains;
  btnPwr.classList.toggle('primary', pm === 'mains');
}

  const zLbl = document.getElementById('zoomLabel');
  if (zLbl) zLbl.textContent = Math.round((state.zoom || 1) * 100) + '%';

  const topCool = document.getElementById('topCoolBadge');
  if (topCool && sim.coolingPerf) {
    const dbTxt = sim.totalNoiseDb > 0 ? (' • ' + sim.totalNoiseDb + ' дБА') : ' • 0 дБА (Пассив)';
    topCool.textContent = 'Отвод СО: ' + sim.coolingPerf.effectiveCoolingW + ' Вт' + dbTxt;
  }
    const btnAb = document.getElementById('btnAbPin');
  if (btnAb) {
    btnAb.textContent = state.abBaseline ? '⚖ База A зафиксирована (Сбросить)' : '⚖ Сравнить A/B';
    btnAb.classList.toggle('primary', Boolean(state.abBaseline));
  }
if (!window._draggingSlider) renderLeftPanel(sim);
renderCenterBoard(sim);
renderRightPanel(sim);
renderBottomBar(sim);

if (!window._v31FirstTipShown) {
  window._v31FirstTipShown = true;
  let tipStrip = document.createElement('div');
  tipStrip.style.cssText = 'position:fixed;top:98px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,0.96);border:1px solid #0284c7;color:#e0f2fe;padding:6px 14px;border-radius:20px;font-size:11px;z-index:9990;display:flex;align-items:center;gap:10px;box-shadow:0 6px 20px rgba(0,0,0,0.6);';
  tipStrip.innerHTML = '<span>💡 <b>Совет:</b> Начните с пресета <b>Игровой ноутбук</b> (вверху) и нажмите <b>«Бенчмарк»</b>, или включите <b>Мастер сборки</b> в левой панели.</span>';
  const xBtn = document.createElement('button');
  xBtn.textContent = '✕';
  xBtn.style.cssText = 'background:transparent;border:none;color:#94a3b8;cursor:pointer;font-weight:700;';
  xBtn.onclick = () => tipStrip.remove();
  tipStrip.appendChild(xBtn);
  document.body.appendChild(tipStrip);
  setTimeout(() => { if (tipStrip.parentNode) tipStrip.remove(); }, 12000);
}
}
/* === ВЫДВИЖНЫЕ ШТОРКИ ПАРАМЕТРОВ И ИНСПЕКТОРА (v3.1 — БЛОК 9) === */
function renderFloatingDrawer(side, titleText, contentNodes, isCollapsed, isClosed, onToggleCollapse, onClose) {
  const id = side === 'left' ? 'v31LeftDrawer' : 'v31RightDrawer';
  let box = document.getElementById(id);
  if (window._draggingSlider && box) return;
  if (!contentNodes || contentNodes.length === 0 || isClosed) {
    if (box) box.remove();
    return;
  }
  if (!box) {
    box = document.createElement('div');
    box.id = id;
    document.body.appendChild(box);
  }
const wrapEl = document.getElementById('boardWrap');
const wr = wrapEl ? wrapEl.getBoundingClientRect() : { top: 108, left: 260, right: window.innerWidth - 300, height: window.innerHeight - 160 };
const topPx = Math.round(wr.top + 8);
const posCss = side === 'left'
  ? ('left:' + Math.round(wr.left + 8) + 'px;')
  : ('right:' + Math.round(window.innerWidth - wr.right + 8) + 'px;');
box.style.cssText = 'position:fixed;top:' + topPx + 'px;' + posCss + 'width:255px;max-height:' + Math.max(180, Math.round(wr.height - 16)) + 'px;overflow-y:auto;background:rgba(9,13,22,0.97);border:1px solid #334155;border-radius:10px;padding:10px;z-index:9980;color:#e2e8f0;box-shadow:0 10px 26px rgba(0,0,0,0.75);contain:content;font-size:12px;';
box.replaceChildren();

  const hdr = el('div', '');
  hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #1e293b;padding-bottom:6px;margin-bottom:' + (isCollapsed ? '0' : '8px') + ';cursor:pointer;';
  const tEl = el('b', '', titleText);
  tEl.style.cssText = 'font-size:12px;color:#38bdf8;';

  const btns = el('div', '');
  btns.style.cssText = 'display:flex;gap:4px;';
  const minBtn = el('button', '', isCollapsed ? '+' : '−');
  minBtn.title = isCollapsed ? 'Развернуть шторку' : 'Свернуть шторку';
  minBtn.style.cssText = 'padding:1px 7px;font-size:12px;background:#1e293b;border:1px solid #475569;color:#fff;border-radius:4px;cursor:pointer;';
  minBtn.onclick = e => { e.stopPropagation(); onToggleCollapse(); };

  const clsBtn = el('button', '', '×');
  clsBtn.title = 'Закрыть шторку (Esc)';
  clsBtn.style.cssText = 'padding:1px 7px;font-size:12px;background:#1e293b;border:1px solid #475569;color:#fca5a5;border-radius:4px;cursor:pointer;';
  clsBtn.onclick = e => { e.stopPropagation(); onClose(); };

  hdr.onclick = e => { if (e.target === hdr || e.target === tEl) onToggleCollapse(); };
  btns.append(minBtn, clsBtn);
  hdr.append(tEl, btns);
  box.append(hdr);

  if (!isCollapsed) {
    contentNodes.forEach(n => box.append(n));
  }
}
/* === ЛЕВАЯ ПАНЕЛЬ ИНСТРУМЕНТОВ === */
function renderLeftPanel(sim) {
  const p = document.getElementById('leftPanel');
  p.replaceChildren();
    delete p.append;
    const toolDrawerNodes = [];
  let _routeToLeftDrawer = false;
  const origPAppend = p.append.bind(p);
  p.append = (...nodes) => {
    nodes.forEach(n => {
      if (_routeToLeftDrawer && n && n.tagName === 'BUTTON' && n.classList.contains('danger') && n.textContent.includes('Очистить')) {
        origPAppend(n);
      } else if (_routeToLeftDrawer) {
        toolDrawerNodes.push(n);
      } else {
        origPAppend(n);
      }
    });
  };
const gMode = el('div', 'group');
gMode.style.padding = '6px';
const rNov = el('div', 'row');
const chkNov = el('input');
chkNov.type = 'checkbox';
chkNov.checked = !!state.noviceMode;
chkNov.onchange = () => {
  state.noviceMode = chkNov.checked;
  if (state.noviceMode) {
    state.manualWiringStrict = false;
    if (state.pcbTool === 'wire') state.pcbTool = 'ram';
  }
  render();
};
rNov.append(el('span', '', '🌱 Режим новичка (упрощённый UI):'), chkNov);
const wizBtn = el('button', state.wizardActive ? 'primary' : '', state.wizardActive ? '🧭 Мастер сборки: ВКЛ (Скрыть)' : '🧭 Мастер сборки с нуля');
wizBtn.style.fontSize = '11px';
wizBtn.onclick = () => { state.wizardActive = !state.wizardActive; render(); };
gMode.append(rNov, wizBtn);

if (state.wizardActive) {
  const hasSock = (state.sockets || []).length > 0;
  const hasCore = (state.sockets || []).some(s => (s.chiplets || []).some(c => (c.blocks || []).some(b => b.type === 'pcore' || b.type === 'ecore' || b.type === 'gpu')));
  const hasVrm = (state.vrmBlocks || []).length > 0;
  const hasRam = (state.ramChips || []).length > 0;
  const hasCool = (state.coolPlates || []).length > 0 || (state.vcPolygon && state.vcPolygon.length >= 3);

  const steps = [
    { done: hasSock, text: '1. Поставьте сокет на плате (Ур. 0)', lvl: 0, tool: 'socket' },
    { done: hasCore, text: '2. Добавьте ядра P/E или GPU на кристалл (Ур. 2)', lvl: 2, tool: null },
    { done: hasVrm,  text: '3. Поставьте фазы питания VRM рядом с сокетом (Ур. 0)', lvl: 0, tool: 'vrm' },
    { done: hasRam,  text: '4. Установите память ОЗУ / VRAM (Ур. 0)', lvl: 0, tool: 'ram' },
    { done: hasCool, text: '5. Накройте чипы медной пяткой или VC (Ур. -1)', lvl: -1, tool: 'plate' },
    { done: Boolean(state.benchEverRun), text: '6. Запустите игровой Бенчмарк (кнопка вверху)', lvl: null, tool: null }
  ];
  const nextStep = steps.find(st => !st.done) || steps[steps.length - 1];
  const wBox = el('div', '');
  wBox.style.cssText = 'margin-top:6px;padding:6px;background:#0f172a;border:1px solid #0284c7;border-radius:6px;font-size:11px;';
  wBox.append(el('b', 'ok', 'Следующий шаг: ' + nextStep.text));
  if (nextStep.lvl !== null) {
    const goBtn = el('button', 'primary', 'Перейти к шагу →');
    goBtn.style.marginTop = '4px';
goBtn.onclick = () => {
  state.level = nextStep.lvl;
  state.leftDrawerClosed = false;
  state.rightDrawerClosed = false;
  if (nextStep.tool && nextStep.lvl === 0) state.pcbTool = nextStep.tool;
  if (nextStep.tool && nextStep.lvl === -1) state.coolTool = nextStep.tool;
  render();
};

    wBox.append(goBtn);
  }
  gMode.append(wBox);
}
p.append(gMode);

  if (state.level === 2) {
    const c = getActiveChiplet();
    p.append(el('div', 'sec-title', 'Блоки кристалла (' + (c ? c.name : '') + ')'));
    const g = el('div', 'group');

    Object.entries(BLOCK_DEFS).forEach(entry => {
      const key = entry.at(0), def = entry.at(1);
      const b = el('button', 'pal-btn' + (state.activePaletteType === key ? ' selected' : ''));
      b.dataset.tip = TERM_TOOLTIPS[key] || def.desc;
      b.append(el('b', '', def.name + ' (' + def.w + '×' + def.h + ')'), el('small', '', def.desc));
      b.onclick = () => { state.activePaletteType = key; render(); };
      g.append(b);
    });
    p.append(g);

    const backBtn = el('button', '', '← Вернуться на подложку (Ур. 1)');
    backBtn.onclick = () => { state.level = 1; render(); };
    p.append(backBtn);
    const toolLabel = state.level === 0 ? ('Параметры: ' + (state.pcbTool || '').toUpperCase())
  : state.level === -1 ? ('Параметры СО: ' + (state.coolTool || '').toUpperCase()) : '';
renderFloatingDrawer('left', toolLabel, toolDrawerNodes, state.leftDrawerCollapsed, state.leftDrawerClosed,
  () => { state.leftDrawerCollapsed = !state.leftDrawerCollapsed; render(); },
  () => { state.leftDrawerClosed = true; render(); }
);
    return;
  }

  if (state.level === 1) {
    const s = getActiveSocket();
    p.append(el('div', 'sec-title', 'Подложка сокета ' + (s ? s.name : '')));
    const g1 = el('div', 'group');

addSlider(g1, 'Ширина подложки (×5 мм)', 3, 20, 1, s ? s.subW : 10, v => { if (s) { s.subW = v; render(); } },
  v => 'Ширина подложки: ' + (v * 5) + ' мм');
addSlider(g1, 'Высота подложки (×5 мм)', 3, 20, 1, s ? s.subH : 10, v => { if (s) { s.subH = v; render(); } },
  v => 'Высота подложки: ' + (v * 5) + ' мм');
    addSelect(g1, 'Тип упаковки (Interconnect):', Object.entries(INTERCONNECTS).map(x => ({ v: x.at(0), t: x.at(1).name })), s ? s.interconnect : 'emib', v => { if (s) { s.interconnect = v; render(); } });

    const addChipBtn = el('button', 'primary', '+ Добавить новый чиплет');
    addChipBtn.onclick = () => {
      if (!s) return;
      for (let y = 0; y <= s.subH - 3; y++) {
        for (let x = 0; x <= s.subW - 4; x++) {
          const cand = { x, y, w: 4, h: 3 };
          if (!s.chiplets.some(o => rectsOverlap(cand, o))) {
            const nc = { id: 'c' + Date.now(), name: 'DIE-' + s.chiplets.length, x, y, w: 4, h: 3, node: 3, arch: 'x86', plEnabled: false, powerLimit: 65, blocks: Array.of() };
            s.chiplets.push(nc);
            state.selectedChipletId = nc.id;
        render();
          return;
          }
        }
      }
      alert('На подложке нет свободного места 4×3.');
    };
    g1.append(addChipBtn);
    p.append(g1);

const toPcbBtn = el('button', '', '← На материнскую плату (Ур. 0)');
toPcbBtn.onclick = () => { state.level = 0; render(); };
p.append(toPcbBtn);
renderFloatingDrawer('left', '', [], false, true, () => {}, () => {});
return;
  }

if (state.level === 0) {
p.append(el('div', 'sec-title', 'Материнская плата (CAD • 1 кл. = 5 мм)'));
const gTools = el('div', 'group');
const addPcbTool = (key, title, sub) => {
  const b = el('button', 'pal-btn' + (state.pcbTool === key ? ' selected' : ''));
  b.dataset.tip = key === 'vrm' ? TERM_TOOLTIPS.drmos : key === 'choke' ? TERM_TOOLTIPS.ripple : sub;
  b.append(el('b', '', title), el('small', '', sub));
  b.onclick = () => { state.pcbTool = key; state.leftDrawerClosed = false; render(); };
  gTools.append(b);
};
    addPcbTool('ram',    '1. Память (ОЗУ / VRAM)', 'ЛКМ по плате: установить чип/планку');
    addPcbTool('vrm',    '2. Фаза питания VRM (2×2)', 'Питает ближайший сокет CPU / GPU');
    addPcbTool('socket', '3. Новый сокет (CPU / dGPU)', 'Многопроцессорная или гибридная плата');
    addPcbTool('poly',   '4. Форма платы', 'ЛКМ: тянуть углы • ПКМ по линии: добавить точку');
    addPcbTool('choke',  '5. Дроссель VRM (1×2)', 'Сглаживает пульсации тока (1 на фазу)');
    addPcbTool('m2slot', '6. Слот M.2 (2×4)', 'Поставьте слот → кликните по нему, чтобы выбрать SSD');
    addPcbTool('wifi',   '7. Модуль Wi-Fi / BT', 'M.2 2230 или BGA (Wi-Fi 6E / Wi-Fi 7)');
    addPcbTool('port',   '8. Порты I/O и Питание', 'DC-in, ATX, 12V-2x6, USB4, HDMI, LAN');
    addPcbTool('bat',  '9. Коннектор АКБ (3×2)', 'Разъём батареи ноутбука (45 / 73 / 99 Вт·ч)');
  if (!state.noviceMode) {
    addPcbTool('wire', '10. Разводка связей (Трассы)', '1-й ЛКМ: элемент → 2-й ЛКМ: сокет • ПКМ: удалить');
  }

    p.append(gTools);
    _routeToLeftDrawer = true;
    if (state.pcbTool === 'poly') {
      ensurePcbPolygon();
      p.append(el('div', 'sec-title', 'Редактор векторного контура'));
      const gPoly = el('div', 'group');
      const rMir = el('div', 'row');
      const chkMir = el('input');
      chkMir.type = 'checkbox';
      chkMir.checked = !!state.polyMirrorX;
      chkMir.onchange = () => { state.polyMirrorX = chkMir.checked; render(); };
      rMir.append(el('span', '', 'Живое зеркало по оси X:'), chkMir);
      gPoly.append(rMir);

      const mirBtns = el('div', 'row');
      const bL2R = el('button', '', 'Лево → Право');
      bL2R.style.flex = '1';
      bL2R.onclick = () => { mirrorPolygonHalf('leftToRight'); render(); };
      const bR2L = el('button', '', 'Право → Лево');
      bR2L.style.flex = '1';
      bR2L.onclick = () => { mirrorPolygonHalf('rightToLeft'); render(); };
      mirBtns.append(bL2R, bR2L);
      gPoly.append(mirBtns);
      const vIdx = state.selectedVertIdx;
      if (vIdx >= 0 && vIdx < state.pcbPolygon.length) {
        const v = state.pcbPolygon[vIdx];
        addSlider(gPoly, 'Плавность угла #' + (vIdx + 1) + ' (Безье)', 0, 1, 0.05, v.curve || 0, val => {
          v.curve = val;
          if (state.polyMirrorX) {
            const mIdx = findMirrorVertIdx(vIdx, getPolyCenterX());
            if (mIdx !== -1) state.pcbPolygon[mIdx].curve = val;
          }
          syncPolygonToMask();
          render();
        });

        const delPtBtn = el('button', 'danger', 'Удалить выбранную точку');
        delPtBtn.onclick = () => {
          if (state.pcbPolygon.length > 3) {
            state.pcbPolygon.splice(vIdx, 1);
            state.selectedVertIdx = -1;
            syncPolygonToMask();
            render();
          }
        };
        gPoly.append(delPtBtn);
      } else {
        const tip = el('div', '', 'Кликните ЛКМ по любой синей точке на плате, чтобы скруглить её угол кривой Безье.');
        tip.style.cssText = 'font-size:11px;color:#94a3b8;line-height:1.35;';
        gPoly.append(tip);
      }

      const roundAllBtn = el('button', '', 'Скруглить все углы (0.6)');
      roundAllBtn.onclick = () => {
        state.pcbPolygon.forEach(pt => { pt.curve = 0.6; });
        syncPolygonToMask();
        render();
      };

    const resetPolyBtn = el('button', '', 'Сбросить контур в прямоугольник');
    resetPolyBtn.onclick = () => {
      state.pcbPolygon = null;
      state.selectedVertIdx = -1;
      ensurePcbPolygon(true);
      syncPolygonToMask();
      render();
    };
const addHoleBtn = el('button', state.placingPcbHole ? 'primary' : '', state.placingPcbHole ? '🎯 Кликните по плате для выреза...' : '⭕ Добавить круглый вырез');
addHoleBtn.onclick = () => {
  state.placingPcbHole = !state.placingPcbHole;
  render();
};
gPoly.append(addHoleBtn);

if (state.pcbHoles && state.pcbHoles.length > 0) {
  const lastH = state.pcbHoles[state.pcbHoles.length - 1];
  addSlider(gPoly, 'Радиус последнего выреза (кл.)', 1, 15, 0.5, lastH.r, val => {
    lastH.r = val;
    syncPolygonToMask();
    render();
  });
  const delHoleBtn = el('button', 'danger', 'Удалить последний вырез');
  delHoleBtn.onclick = () => {
    state.pcbHoles.pop();
    syncPolygonToMask();
    render();
  };
  gPoly.append(delHoleBtn);
}
      gPoly.append(roundAllBtn, resetPolyBtn);
      p.append(gPoly);
    }
    if (state.pcbTool === 'ram') {
      p.append(el('div', 'sec-title', 'Настройка модуля памяти'));
      const gRam = el('div', 'group');
      const ramFormsList = Object.entries(RAM_FORMS || {}).map(x => ({ v: x[0], t: x[1].name }));
      addSelect(gRam, 'Форм-фактор модуля:', ramFormsList, state.ramForm || 'lp_bga', v => { state.ramForm = v; render(); });
      if (state.ramForm === 'sodimm' || state.ramForm === 'dimm') {
        addSelect(gRam, 'Канал слота ОЗУ:', [
          { v: 'A', t: 'Канал A (Channel A)' },
          { v: 'B', t: 'Канал B (Channel B)' }
        ], state.dimSlotChannel || 'A', v => { state.dimSlotChannel = v; render(); });
      }

      const rRot = el('div', 'row');
      const bRot = el('button', '', 'Повернуть модуль (R)');
      bRot.onclick = () => { state.pcbRot = !state.pcbRot; render(); };
      rRot.append(el('span', '', 'Ориентация:'), bRot);
      gRam.append(rRot);

      const sysMemList = Object.entries(MEM_TYPES || {}).filter(x => !x[1].gpuOnly).map(x => ({ v: x[0], t: x[1].name }));
      addSelect(gRam, 'Стандарт системной ОЗУ:', sysMemList, state.sysRamType || 'lpddr5x', v => { state.sysRamType = v; render(); });
      addSelect(gRam, 'Объём модуля ОЗУ (ГБ):', Array.of(
        { v: 4, t: '4 ГБ' }, { v: 8, t: '8 ГБ' }, { v: 16, t: '16 ГБ' },
        { v: 24, t: '24 ГБ' }, { v: 32, t: '32 ГБ' }, { v: 64, t: '64 ГБ' }
      ), state.sysRamCapGB || 16, v => { state.sysRamCapGB = +v; render(); });

      const vramMemList = Object.entries(MEM_TYPES || {}).filter(x => x[1].gpuOnly).map(x => ({ v: x[0], t: x[1].name }));
      addSelect(gRam, 'Стандарт видеопамяти VRAM:', vramMemList, state.vramType || 'gddr7', v => { state.vramType = v; render(); });
      addSelect(gRam, 'Объём чипа VRAM (ГБ):', Array.of(
        { v: 1, t: '1 ГБ' }, { v: 2, t: '2 ГБ' }, { v: 4, t: '4 ГБ' },
        { v: 8, t: '8 ГБ' }, { v: 16, t: '16 ГБ' }, { v: 32, t: '32 ГБ (HBM)' }
      ), state.vramCapGB || 4, v => { state.vramCapGB = +v; render(); });
      p.append(gRam);
    }
        if (state.pcbTool === 'vrm') {
      p.append(el('div', 'sec-title', 'Тип силового каскада VRM'));
      const gVrm = el('div', 'group');
      addSelect(gVrm, 'Элемент питания:', Object.entries(VRM_DEFS).map(x => ({ v: x.at(0), t: x.at(1).name })), state.vrmType || 'drmos', v => { state.vrmType = v; render(); });
      gVrm.append(el('small', 'muted', 'DrMOS (90A) и MOSFET (50A) питают ближайший сокет CPU/GPU. Mem VRM стабилизирует питание банок VRAM и ОЗУ.'));
      p.append(gVrm);
    }
    if (state.pcbTool === 'choke') {
      p.append(el('div', 'sec-title', 'Настройка дросселей VRM'));
      const gCh = el('div', 'group');
      const rotCh = el('button', '', 'Повернуть дроссель (R): ' + (state.pcbRot ? 'Горизонтально (2×1)' : 'Вертикально (1×2)'));
      rotCh.onclick = () => { state.pcbRot = !state.pcbRot; render(); };
      gCh.append(rotCh, el('small', 'muted', 'Ставьте по 1 дросселю рядом с каждым DrMOS/MOSFET для сглаживания пульсаций тока (Ripple 0%).'));
      p.append(gCh);
    }

    if (state.pcbTool === 'ssd') {
      p.append(el('div', 'sec-title', 'Конфигурация SSD накопителя'));
      const gSsd = el('div', 'group');
      addSelect(gSsd, 'Форм-фактор SSD:', Object.entries(SSD_FORMS).map(x => ({ v: x.at(0), t: x.at(1).name })), state.ssdForm || 'm2_2280', v => { state.ssdForm = v; render(); });
      const rotSsd = el('button', '', 'Повернуть SSD (R): ' + (state.pcbRot ? 'Горизонтально' : 'Вертикально'));
      rotSsd.onclick = () => { state.pcbRot = !state.pcbRot; render(); };
      gSsd.append(rotSsd);
      addSelect(gSsd, 'Объем накопителя:', Array.of(
        { v: 512,  t: '512 ГБ' },
        { v: 1024, t: '1 ТБ (1024 ГБ)' },
        { v: 2048, t: '2 ТБ (2048 ГБ)' },
        { v: 4096, t: '4 ТБ (4096 ГБ)' }
      ), state.ssdCapGB || 1024, v => { state.ssdCapGB = +v; render(); });
      addSelect(gSsd, 'Поколение шины:', Array.of(
        { v: 4, t: 'PCIe 4.0 x4 (~7 400 МБ/с)' },
        { v: 5, t: 'PCIe 5.0 x4 (~14 200 МБ/с)' }
      ), state.ssdGen || 5, v => { state.ssdGen = +v; render(); });
      p.append(gSsd);
    }

    if (state.pcbTool === 'wifi') {
      p.append(el('div', 'sec-title', 'Настройка беспроводного модуля'));
      const gWf = el('div', 'group');
      addSelect(gWf, 'Форм-фактор:', Object.entries(WIFI_FORMS).map(x => ({ v: x.at(0), t: x.at(1).name })), state.wifiForm || 'm2_2230', v => { state.wifiForm = v; render(); });
      const rotWf = el('button', '', 'Повернуть модуль (R): ' + (state.pcbRot ? 'Горизонтально' : 'Вертикально'));
      rotWf.onclick = () => { state.pcbRot = !state.pcbRot; render(); };
      gWf.append(rotWf);
      addSelect(gWf, 'Стандарт связи:', Object.entries(WIFI_DEFS).map(x => ({ v: x.at(0), t: x.at(1).name })), state.wifiGen || 'wifi7', v => { state.wifiGen = v; render(); });
      p.append(gWf);
    }
if (state.pcbTool === 'port') {
  p.append(el('div', 'sec-title', 'Порты I/O и Разъёмы питания'));
  const gPt = el('div', 'group');
  addSelect(gPt, 'Тип разъёма / порта:', Object.entries(PORT_DEFS).map(x => ({ v: x[0], t: x[1].name })), state.portType || 'dc_240', v => { state.portType = v; render(); });
  const rotPt = el('button', '', 'Повернуть разъём (R): ' + (state.pcbRot ? 'Повёрнут' : 'Стандарт'));
  rotPt.onclick = () => { state.pcbRot = !state.pcbRot; render(); };
  gPt.append(rotPt, el('small', 'muted', 'Разъёмы питания задают потолок мощности (Вт), а порты I/O расходуют линии PCIe.'));
  p.append(gPt);
}
if (state.pcbTool === 'm2slot') {
  p.append(el('div', 'sec-title', 'Коннектор M.2 (2×4)'));
  const gM2 = el('div', 'group');
  const dirMap = { 0: '→ Вправо (0°)', 90: '↓ Вниз (90°)', 180: '← Влево (180°)', 270: '↑ Вверх (270°)' };
  const rotM2 = el('button', '', 'Направление вылета SSD (R): ' + dirMap[state.m2SlotRot || 0]);
  rotM2.onclick = () => { state.m2SlotRot = ((state.m2SlotRot || 0) + 90) % 360; render(); };
  addSelect(gM2, 'Линии PCIe слота:', [{ v: 4, t: 'PCIe x4 (Полная скорость)' }, { v: 2, t: 'PCIe x2 (Урезанный слот)' }], state.m2SlotLanes || 4, v => { state.m2SlotLanes = +v; render(); });
  gM2.append(rotM2, el('small', 'muted', 'Поставьте слот M.2 на плату, затем кликните по нему — справа откроется выбор накопителя SSD!'));
  p.append(gM2);
}
if (state.pcbTool === 'wire') {
  p.append(el('div', 'sec-title', 'Логическая трассировка платы'));
  const gW = el('div', 'group');

  const rStr = el('div', 'row');
  const chkStr = el('input');
  chkStr.type = 'checkbox';
  chkStr.checked = !!state.manualWiringStrict;
  chkStr.onchange = () => { state.manualWiringStrict = chkStr.checked; render(); };
  rStr.append(el('span', '', 'Строгий режим (без авто-связей):'), chkStr);
  gW.append(rStr);

  const linksCnt = (state.pcbLinks || []).length;
  const rCnt = el('div', 'row');
  rCnt.append(el('span', '', 'Проложено ручных трасс:'), el('b', 'ok', linksCnt + ' шт.'));
  gW.append(rCnt);

  if (state.wiringStartItem) {
    const wBanner = el('div', 'warn', '⚡ Выбран старт (' + state.wiringStartItem.kind.toUpperCase() + ') — кликните по сокету CPU или dGPU!');
    wBanner.style.fontSize = '11px';
    gW.append(wBanner);
  }

  const clrW = el('button', 'danger', 'Очистить все ручные трассы');
  clrW.onclick = () => {
    state.pcbLinks = [];
    state.wiringStartItem = null;
    render();
  };
  gW.append(clrW, el('small', 'muted', 'Оранжевый: VRM → Сокет • Зелёный/Фиолет: ОЗУ/VRAM → Сокет • Жёлтый: M.2/Wi-Fi → Сокет. ПКМ по линии удаляет её.'));
  p.append(gW);
}
const toolLabel = state.level === 0 ? ('Параметры: ' + (state.pcbTool || '').toUpperCase())
  : state.level === -1 ? ('Параметры СО: ' + (state.coolTool || '').toUpperCase()) : '';
renderFloatingDrawer('left', toolLabel, toolDrawerNodes, state.leftDrawerCollapsed, state.leftDrawerClosed,
  () => { state.leftDrawerCollapsed = !state.leftDrawerCollapsed; render(); },
  () => { state.leftDrawerClosed = true; render(); }
);
    return;
  }
  

  if (state.level === -1) {
    p.append(el('div', 'sec-title', 'Зона корпуса вокруг платы'));
    const gZone = el('div', 'group');
    addSlider(gZone, 'Лимит высоты отсека Z (мм)', 5, 160, 1, state.chassisZLimitMm || 14, v => { state.chassisZLimitMm = v; render(); });
    addSlider(gZone, 'Вылет за края платы (кл.)', 4, 20, 2, state.coolMargin, v => { state.coolMargin = v; render(); });
    p.append(gZone, el('div', 'sec-title', 'Инструменты системы охлаждения'));

const gTools = el('div', 'group');
const addCoolTool = (key, title, sub) => {
  const b = el('button', 'pal-btn' + (state.coolTool === key ? ' selected' : ''));
  b.dataset.tip = key === 'vc' ? TERM_TOOLTIPS.vc : sub;
  b.append(el('b', '', title), el('small', '', sub));
  b.onclick = () => { state.activePipePts = Array.of(); state.coolTool = key; state.leftDrawerClosed = false; render(); };
  gTools.append(b);
};
    addCoolTool('plate',    '1. Медная пятка (Coldplate)', 'Накрывает кристаллы чипов');
    addCoolTool('pipe',     '2. Тепловая трубка (Объемная)', 'ЛКМ: точки • ПКМ / Enter: завершить');
    addCoolTool('rad',      '3. Радиатор (Fin Stack)', 'Ставится на выхлопе (можно за платой)');
    addCoolTool('fan',      '4. Турбина / Вентилятор', '1 или 2 направления потока воздуха');
    addCoolTool('spreader', '5. Пластина (Ультрабук/VRAM/VRM)', 'Пассивный отвод + термопрокладки');
    addCoolTool('duct',     '6. Кожух / Воздуховод', 'Удерживает поток воздуха без потерь');
    addCoolTool('vc',       '7. Испарительная камера (VC)', 'Векторная форма • ~8.5× меди • корень для трубок');
    p.append(gTools, el('div', 'sec-title', 'Параметры элемента СО'));
    _routeToLeftDrawer = true;
    const gCfg = el('div', 'group');
    if (state.coolTool === 'plate') {
      const rot = el('button', '', 'Повернуть на 90° (R): ' + state.plateW + '×' + state.plateH);
      rot.onclick = () => { const t = state.plateW; state.plateW = state.plateH; state.plateH = t; render(); };
      gCfg.append(rot);
      addSlider(gCfg, 'Ширина меди (X)', 4, 36, 1, state.plateW, v => { state.plateW = v; render(); });
      addSlider(gCfg, 'Высота меди (Y)', 4, 36, 1, state.plateH, v => { state.plateH = v; render(); });
      addSlider(gCfg, 'Толщина пятки Z (мм)', 1, 10, 0.5, state.plateZ || 2.5, v => { state.plateZ = v; render(); });
      addSelect(gCfg, 'Термоинтерфейс:', Object.entries(TIM_DEFS).map(x => ({ v: x.at(0), t: x.at(1).name })), state.plateTim, v => { state.plateTim = v; render(); });
} else if (state.coolTool === 'pipe') {
  addSelect(gCfg, 'Диаметр трубки (кругл.):', Array.of(
    { v: 6,  t: '6 мм (1.2 кл. • до 26 Вт)' },
    { v: 8,  t: '8 мм (1.6 кл. • до 40 Вт)' },
    { v: 10, t: '10 мм (2.0 кл. • до 58 Вт)' }
  ), state.pipeDia, v => { state.pipeDia = +v; render(); });
  addSlider(gCfg, 'Толщина профиля Z (мм)', 1.2, state.pipeDia || 8, 0.2, Math.min(state.pipeDia || 8, state.pipeThickZ || 2.5), v => {
    state.pipeThickZ = v; render();
  }, v => 'Сплющивание трубки под высоту корпуса (ноутбук: 2.0–3.0 мм, десктоп: полные ' + (state.pipeDia || 8) + ' мм)');
      if (state.activePipePts.length > 0) {
        const fin = el('button', 'primary', '✓ Завершить трубку (' + state.activePipePts.length + ' точ.)');
        fin.onclick = finishActivePipe;
        const can = el('button', 'danger', 'Отменить текущую');
        can.onclick = () => { state.activePipePts = Array.of(); render(); };
        gCfg.append(fin, can);
      } else {
        gCfg.append(el('small', 'muted', 'Протяните трубку через медную пятку (или пластину) на всю длину радиатора, затем нажмите ПКМ или Enter.'));
      }
    } else if (state.coolTool === 'rad') {
      const rot = el('button', '', 'Повернуть радиатор (R): ' + state.radW + '×' + state.radH);
      rot.onclick = () => { const t = state.radW; state.radW = state.radH; state.radH = t; render(); };
      gCfg.append(rot);
      addSlider(gCfg, 'Ширина радиатора (X)', 3, 40, 1, state.radW, v => { state.radW = v; render(); });
      addSlider(gCfg, 'Толщина / Высота (Y)', 2, 16, 1, state.radH, v => { state.radH = v; render(); });
      addSlider(gCfg, 'Высота рёбер Z (мм)', 4, 65, 1, state.radZ || 8, v => { state.radZ = v; render(); });
      addSelect(gCfg, 'Материал ребер:', Array.of({ v: 'alu', t: 'Алюминий' }, { v: 'copper', t: 'Медь (+22% отвод)' }), state.radMat, v => { state.radMat = v; render(); });
      if (!state.noviceMode) {
      addSlider(gCfg, 'Плотность ребер (FPI)', 12, 28, 2, state.radFpi, v => { state.radFpi = v; render(); },
    v => 'Что если: ' + v + ' FPI → ' + (v > 18 ? ('+' + Math.round((v - 18) * 3) + '% отвод, +' + ((v - 18) * 0.35).toFixed(1) + ' дБА шум') : 'тихий продув, ниже сопротивление'));

}
} else if (state.coolTool === 'fan') {
      const rCurve = el('div', 'row');
      const chkC = el('input'); chkC.type = 'checkbox'; chkC.checked = !!state.fanCurveEnabled;
      chkC.onchange = () => { state.fanCurveEnabled = chkC.checked; render(); };
      rCurve.append(el('span', '', 'Авто-кривая по температуре:'), chkC);
      gCfg.append(rCurve);

      if (state.fanCurveEnabled) {
        addSlider(gCfg, 'Старт разгона (°C)', 35, 65, 5, state.fanCurveMinT || 45, v => { state.fanCurveMinT = v; render(); });
        addSlider(gCfg, 'Мин. обороты (%)', 20, 60, 5, state.fanCurveMinPct || 30, v => { state.fanCurveMinPct = v; render(); });
        addSlider(gCfg, 'Пик разгона (°C)', 65, 95, 5, state.fanCurveMaxT || 85, v => { state.fanCurveMaxT = v; render(); });
        addSlider(gCfg, 'Макс. обороты (%)', 60, 100, 5, state.fanCurveMaxPct || 100, v => { state.fanCurveMaxPct = v; render(); });
      } else {
        addSlider(gCfg, 'Фикс. обороты (%)', 30, 100, 5, state.fanRpm, v => { state.fanRpm = v; render(); });
      }
  addSelect(gCfg, 'Конструкция кулера:', Array.of(
{ v: 'blower', t: 'Турбина-улитка (Высокое давление)' },
{ v: 'axial',  t: 'Осевой кулер (Широкий обдув)' }
), state.fanType, v => { state.fanType = v; render(); });
const rotDir = el('button', 'primary', 'Выход №1 (R): ' + DIR_LABELS[state.fanDir]);
rotDir.onclick = () => { state.fanDir = DIRS[(DIRS.indexOf(state.fanDir) + 1) % DIRS.length]; render(); };
gCfg.append(rotDir);
addSelect(gCfg, 'Выход №2 (2-е сопло):', Object.entries(DIR2_LABELS).map(x => ({ v: x.at(0), t: x.at(1) })), state.fanDir2, v => { state.fanDir2 = v; render(); });
if (state.fanType === 'blower') {
addSlider(gCfg, 'Длина сопла улитки (кл.)', 0, 10, 1, state.fanNozzle, v => { state.fanNozzle = v; render(); });
}
addSlider(gCfg, 'Размер кулера (X×Y)', 4, 22, 1, state.fanSize, v => { state.fanSize = v; render(); });
addSlider(gCfg, 'Толщина кулера Z (мм)', 4, 30, 1, state.fanZ || 8, v => { state.fanZ = v; render(); });
} else if (state.coolTool === 'spreader') {
const rot = el('button', '', 'Повернуть пластину (R): ' + state.spreaderW + '×' + state.spreaderH);
rot.onclick = () => { const t = state.spreaderW; state.spreaderW = state.spreaderH; state.spreaderH = t; render(); };
gCfg.append(rot);
addSlider(gCfg, 'Ширина пластины (X)', 2, 36, 1, state.spreaderW, v => { state.spreaderW = v; render(); });
addSlider(gCfg, 'Высота пластины (Y)', 2, 36, 1, state.spreaderH, v => { state.spreaderH = v; render(); });
addSlider(gCfg, 'Толщина пластины Z (мм)', 0.8, 6, 0.2, state.spreaderZ || 1.5, v => { state.spreaderZ = v; render(); });
addSelect(gCfg, 'Материал пластины:', Array.of({ v: 'alu', t: 'Алюминий' }, { v: 'copper', t: 'Медь (+15% отвод)' }), state.spreaderMat, v => { state.spreaderMat = v; render(); });
addSelect(gCfg, 'Термоинтерфейс:', Object.entries(PAD_DEFS).map(x => ({ v: x.at(0), t: x.at(1).name })), state.spreaderPad, v => { state.spreaderPad = v; render(); });
} else if (state.coolTool === 'duct') {
const rot = el('button', '', 'Повернуть кожух (R): ' + state.ductW + '×' + state.ductH);
rot.onclick = () => { const t = state.ductW; state.ductW = state.ductH; state.ductH = t; render(); };
gCfg.append(rot);
addSlider(gCfg, 'Ширина кожуха (X)', 2, 30, 1, state.ductW, v => { state.ductW = v; render(); });
addSlider(gCfg, 'Высота кожуха (Y)', 2, 30, 1, state.ductH, v => { state.ductH = v; render(); });
} else if (state.coolTool === 'vc') {
  if (!state.vcPolygon || state.vcPolygon.length < 3) {
    const mkBtn = el('button', 'primary', '+ Создать контур испарительной камеры');
    mkBtn.onclick = () => { createDefaultVcPolygon(); render(); };
    gCfg.append(mkBtn, el('small', 'muted', 'Камера ~8.5× эффективнее меди, может быть корнем для трубок, но подвержена dry-out при перегрузе.'));
  } else {
    addSlider(gCfg, 'Толщина камеры Z (мм)', 1.5, 8.0, 0.5, state.vcZ || 3.0, v => { state.vcZ = v; render(); });
    addSelect(gCfg, 'Термоинтерфейс под VC:', Object.entries(TIM_DEFS).map(x => ({ v: x[0], t: x[1].name })), state.vcTim || 'ptm7950', v => { state.vcTim = v; render(); });
    addSelect(gCfg, 'Термопрокладка (VRAM / VRM):', Object.entries(PAD_DEFS).map(x => ({ v: x[0], t: x[1].name })), state.vcPad || 'pad12', v => { state.vcPad = v; render(); });
    addSlider(gCfg, 'Порог dry-out фитиля (Вт)', 60, 350, 10, state.vcMaxW || 160, v => { state.vcMaxW = v; render(); });
    if (!state.noviceMode) {
    addSlider(gCfg, 'Угол наклона корпуса (°)', 0, 90, 5, state.vcTiltDeg || 0, v => { state.vcTiltDeg = v; render(); },
      v => 'Что если: ' + v + '° → предел VC ' + Math.round((state.vcMaxW || 160) * Math.max(0.55, 1 - v * 0.0045)) + ' Вт');

}
    const vIdx = state.selectedVcVertIdx;
    if (vIdx >= 0 && vIdx < state.vcPolygon.length) {
      const vv = state.vcPolygon[vIdx];
      addSlider(gCfg, 'Скругление угла VC #' + (vIdx + 1) + ' (Безье)', 0, 1, 0.05, vv.curve || 0, val => {
        vv.curve = val;
        render();
      });
    }

    const rstVc = el('button', '', 'Сбросить контур VC в прямоугольник');
    rstVc.onclick = () => { createDefaultVcPolygon(); render(); };
    const delVc = el('button', 'danger', 'Удалить испарительную камеру');
    delVc.onclick = () => { state.vcPolygon = null; state.selectedVcVertIdx = -1; render(); };
    gCfg.append(rstVc, delVc, el('small', 'muted', 'Тяните точки углами ЛКМ • ПКМ по грани: добавить точку • ПКМ по точке: удалить.'));
  }
}
p.append(gCfg);
const clrBtn = el('button', 'danger', 'Очистить всю СО');
clrBtn.onclick = () => {
state.coolPlates = Array.of(); state.coolSpreaders = Array.of();
state.coolPipes = Array.of(); state.coolRads = Array.of();
state.coolFans = Array.of(); state.coolDucts = Array.of();
state.activePipePts = Array.of(); render();
};
p.append(clrBtn);
}
const toolLabel = state.level === 0 ? ('Параметры: ' + (state.pcbTool || '').toUpperCase())
  : state.level === -1 ? ('Параметры СО: ' + (state.coolTool || '').toUpperCase()) : '';
renderFloatingDrawer('left', toolLabel, toolDrawerNodes, state.leftDrawerCollapsed, state.leftDrawerClosed,
  () => { state.leftDrawerCollapsed = !state.leftDrawerCollapsed; render(); },
  () => { state.leftDrawerClosed = true; render(); }
);

}
/* === ЦЕНТРАЛЬНАЯ РАБОЧАЯ ДОСКА (ВСЕ 4 УРОВНЯ) === */
function renderCenterBoard(sim) {
  const wrap = document.getElementById('boardWrap');
  const savedScrollX = wrap.scrollLeft;
  const savedScrollY = wrap.scrollTop;
  const wrapW = wrap.clientWidth;
  const wrapH = wrap.clientHeight;

  wrap.replaceChildren();
  wrap.style.alignItems = (state.zoom > 1.05 || state.level === -1 || state.level === 0) ? 'flex-start' : 'center';
  wrap.style.justifyContent = (state.zoom > 1.05 || state.level === -1 || state.level === 0) ? 'flex-start' : 'center';
  if (state.level === 2) renderDieLevel(sim, wrap);
  else if (state.level === 1) renderSubstrateLevel(sim, wrap);
  else if (state.level === 0) renderPcbLevel(sim, wrap);
  else renderCoolingLevel(sim, wrap);

const sub = wrap.querySelector('.substrate');
if (sub) {
  sub.style.contain = 'layout style';
    const z = state.zoom || 1;
    const prevZ = window._lastBoardZoom || z;
    const cx = (savedScrollX + wrapW / 2) / prevZ;
    const cy = (savedScrollY + wrapH / 2) / prevZ;

    sub.style.transformOrigin = 'top left';
    sub.style.transform = z === 1 ? '' : 'scale(' + z + ')';

    if (Math.abs(z - prevZ) > 0.001) {
      wrap.scrollLeft = Math.max(0, cx * z - wrapW / 2);
      wrap.scrollTop = Math.max(0, cy * z - wrapH / 2);
    } else {
      wrap.scrollLeft = savedScrollX;
      wrap.scrollTop = savedScrollY;
    }
    window._lastBoardZoom = z;
  }
}

/* === УРОВЕНЬ 2: ВНУТРИ КРИСТАЛЛА (ЯДРА, КЭШ, GPU, RT, NPU, TSV) === */
function renderDieLevel(sim, wrap) {
  const s = getActiveSocket();
  const c = getActiveChiplet();
  if (!c) return;
  const cst = sim.chipletStats ? sim.chipletStats.get(c.id) : null;

  document.getElementById('levelInfo').textContent = 'Уровень 2 • Кристалл ' + c.name + ' (' + c.w + '×' + c.h + ' мм = ' + (cst ? cst.area : 0) + ' мм², ' + c.node + ' нм, ' + (c.arch === 'arm' ? 'ARM64' : 'x86_64') + ')';
  document.getElementById('hintInfo').textContent = 'ЛКМ по сетке: поставить блок • Зажать ЛКМ на блоке: двигать (шаг 0.1 мм) • ПКМ по блоку: удалить';

  const step = 30; // 30 px = 1.0 мм (1 деление 0.5 мм = 15 px)
  const wPx = Math.round(c.w * step);
  const hPx = Math.round(c.h * step);

  const board = el('div', 'substrate');
  board.style.cssText = 'display:block;flex-shrink:0;position:relative;width:' + (wPx + 12) + 'px;height:' + (hPx + 12) + 'px;max-width:none;max-height:none;background:#09111a;border:1px solid #0284c7;';

// Кэшируем отрисовку миллиметровой сетки по размеру кристалла c.w x c.h
const gridKey = wPx + 'x' + hPx;
const gridCv = el('div');
gridCv.style.cssText = 'position:absolute;left:6px;top:6px;width:' + wPx + 'px;height:' + hPx + 'px;display:block;cursor:crosshair;';
if (!window._dieGridCache || window._dieGridCache.key !== gridKey) {
  const tmpCv = document.createElement('canvas');
  tmpCv.width = wPx;
  tmpCv.height = hPx;
  const gctx = tmpCv.getContext('2d');
  gctx.strokeStyle = 'rgba(255,255,255,0.05)';
  gctx.lineWidth = 1;
  for (let x = 0.5; x < c.w; x += 0.5) {
    const px = Math.round(x * step) + 0.5;
    gctx.beginPath(); gctx.moveTo(px, 0); gctx.lineTo(px, hPx); gctx.stroke();
  }
  for (let y = 0.5; y < c.h; y += 0.5) {
    const py = Math.round(y * step) + 0.5;
    gctx.beginPath(); gctx.moveTo(0, py); gctx.lineTo(wPx, py); gctx.stroke();
  }
  gctx.strokeStyle = 'rgba(56,189,248,0.22)';
  for (let x = 0; x <= c.w; x += 1) {
    const px = Math.round(x * step) + 0.5;
    gctx.beginPath(); gctx.moveTo(px, 0); gctx.lineTo(px, hPx); gctx.stroke();
  }
  for (let y = 0; y <= c.h; y += 1) {
    const py = Math.round(y * step) + 0.5;
    gctx.beginPath(); gctx.moveTo(0, py); gctx.lineTo(wPx, py); gctx.stroke();
  }
  window._dieGridCache = { key: gridKey, url: tmpCv.toDataURL() };
}
gridCv.style.backgroundImage = 'url(' + window._dieGridCache.url + ')';

gridCv.onclick = e => {
  const rect = gridCv.getBoundingClientRect();
  const z = state.zoom || 1;
  const def = getProp(BLOCK_DEFS, state.activePaletteType);
  if (!def) return;
  const nScale = def.scalable ? 1.0 : (typeof getNodeSizeScale === 'function' ? getNodeSizeScale(c.node) : 1.0);
  const bw = Math.max(0.4, roundMm(def.w * nScale));
  const bh = Math.max(0, Math.max(0.4, roundMm(def.h * nScale)));

  let x = roundMm(((e.clientX - rect.left) / z) / step);
  let y = roundMm(((e.clientY - rect.top) / z) / step);
  x = roundMm(Math.max(0, Math.min(c.w - bw, x)));
  y = roundMm(Math.max(0, Math.min(c.h - bh, y)));

  const cand = { x, y, w: bw, h: bh, type: state.activePaletteType };
  if (!isBlockInsideChiplet(cand, c)) return;
  if (c.blocks.some(o => blocksOverlapShape(cand, o))) return;

  const nb = { id: 'b' + Date.now(), type: state.activePaletteType, x, y, w: bw, h: bh, ports: [] };
    if (nb.type === 'pcore') { nb.base = 3.8; nb.boost = 5.4; nb.uv = -30; nb.l1 = 96; nb.l2 = 2048; }
    else if (nb.type === 'ecore') { nb.base = 2.6; nb.boost = 4.1; nb.uv = -25; nb.l1 = 64; nb.l2 = 1024; }
    else if (nb.type === 'lp_ecore') { nb.base = 2.2; }
    else if (nb.type === 'gpu') { nb.base = 1900; nb.boost = 2750; nb.uv = -30; nb.l1 = 128; nb.l2 = 4096; }
    else if (nb.type === 'l3') { nb.cap = 32; nb.vcache = false; }
    else if (nb.type === 'l4') { nb.cap = 32; }
    else if (nb.type === 'imc') { nb.channels = 2; nb.imcFreq = 6400; }
    else if (nb.type === 'display') { nb.screens = 3; }
    else if (nb.type === 'hbm') { nb.capGB = 16; }

    c.blocks.push(nb);
    state.selectedBlockId = nb.id;
    render();
  };
  board.append(gridCv);

c.blocks.forEach(b => {
  const def = getProp(BLOCK_DEFS, b.type) || BLOCK_DEFS.pcore;
  const br = cst && cst.blocks ? cst.blocks.get(b.id) : { p: 0, freq: 0, temp: 35 };
  const bAreaMm2 = typeof getBlockAreaMm2 === 'function' ? getBlockAreaMm2(b) : (b.w * b.h);
  const hasCustomShape = Array.isArray(b.shape) && b.shape.length > 0;

  const box = el('div', 'block-item ' + (hasCustomShape ? '' : def.cls) + (state.selectedBlockId === b.id ? ' selected' : ''));
  box.style.cssText = 'left:' + (6 + b.x * step) + 'px;top:' + (6 + b.y * step) + 'px;width:' + (b.w * step - 2) + 'px;height:' + (b.h * step - 2) + 'px;' +
    (hasCustomShape ? 'background:transparent;border:none;box-shadow:none;' : '');

  if (hasCustomShape) {
    const localParts = getBlockLocalParts(b);
    localParts.forEach(pt => {
      const subPart = el('div', def.cls);
      subPart.style.cssText = 'position:absolute;left:' + (pt.x * step) + 'px;top:' + (pt.y * step) + 'px;width:' + (pt.w * step - 2) + 'px;height:' + (pt.h * step - 2) + 'px;border-radius:5px;pointer-events:none;z-index:0;' +
        (state.selectedBlockId === b.id ? 'outline:2px solid #fff;' : '') +
        (state.heatmapMode ? ('background:' + heatCol(br.temp, 0.88) + ';') : '');
      box.append(subPart);
    });
  } else if (state.heatmapMode) {
    box.style.background = heatCol(br.temp, 0.88);
    box.style.boxShadow = '0 0 14px ' + heatCol(br.temp, 0.75);
    box.style.borderColor = '#fff';
  }

  let subTxt = br.temp + '°C';
  if (b.type === 'pcore' || b.type === 'ecore' || b.type === 'lp_ecore') subTxt = br.freq + 'ГГц • ' + br.p + 'Вт • ' + br.temp + '°';
else if (b.type === 'gpu') {
  const dMult = (s && s.role === 'gpu') ? 2.3 : 1.0;
  subTxt = Math.round(128 * (bAreaMm2 / 6) * dMult) + ' ALU • ' + Math.round(br.freq) + 'МГц • ' + br.temp + '°';
}
  else if (b.type === 'rt') subTxt = Math.max(1, Math.round(bAreaMm2 * 4.8)) + ' RT • ' + br.temp + '°';
  else if (b.type === 'npu') subTxt = Math.round(bAreaMm2 * 8) + ' TOPS • ' + br.temp + '°';
  else if (b.type === 'l3') subTxt = ((b.cap || 32) + (b.vcache ? 64 : 0)) + 'МБ' + (b.vcache ? ' 3D' : '') + ' • ' + br.temp + '°';
  else if (b.type === 'l4') subTxt = (b.cap || 32) + 'МБ L4 • ' + br.temp + '°';
else if (b.type === 'mem') {
  const maxB = Math.max(64, Math.floor(bAreaMm2 / 1.5) * 64);
  subTxt = Math.min(maxB, b.busBits || 128) + '-bit • ' + br.temp + '°';
}
else if (b.type === 'imc') subTxt = (b.channels || 2) + 'ch ' + (b.imcFreq || 6400) + ' • ' + br.temp + '°';
else if (b.type === 'io') {
  const maxL = Math.max(8, Math.floor(bAreaMm2 / 0.4) * 4);
  subTxt = 'PCIe x' + Math.min(maxL, b.pcieLanes || 20) + ' • ' + br.temp + '°';
}
else if (b.type === 'codec') subTxt = (b.engines || 1) + '× Media • ' + br.temp + '°';
  else if (b.type === 'display') subTxt = (b.screens || 3) + ' экр. • ' + br.temp + '°';
  else if (b.type === 'hbm') subTxt = (b.capGB || 16) + 'ГБ HBM • ' + br.temp + '°';
  else if (b.type === 'tsv') subTxt = 'TSV • ' + br.temp + '°';

  const titleLbl = el('b', '', def.name); titleLbl.style.cssText = 'position:relative;z-index:2;';
  const subLbl = el('span', '', subTxt); subLbl.style.cssText = 'position:relative;z-index:2;';
  box.append(titleLbl, subLbl);
  box.dataset.tip = (b.type === 'l3' && b.vcache) ? TERM_TOOLTIPS.vcache : (TERM_TOOLTIPS[b.type] || (def.name + ': ' + def.desc));

  box.onclick = e => { e.stopPropagation(); state.selectedBlockId = b.id; render(); };
  box.oncontextmenu = e => {
    e.preventDefault();
    c.blocks = c.blocks.filter(x => x.id !== b.id);
    if (state.selectedBlockId === b.id) state.selectedBlockId = null;
    render();
  };

  makeDraggable(box, b, b.w, b.h, c.w, c.h, step,
    (nx, ny) => isBlockInsideChiplet(b, c, nx, ny) && !c.blocks.some(o => o.id !== b.id && blocksOverlapShape(b, o, nx, ny)),
    (nx, ny) => { b.x = roundMm(nx); b.y = roundMm(ny); state.selectedBlockId = b.id; },
    0.1 // шаг сетки 0.1 мм для Уровня 2!
  );
  board.append(box);
});
  if (state.heatmapMode) appendHeatLegend(board);
  wrap.append(board);
}

/* === УРОВЕНЬ 1: ПОДЛОЖКА СОКЕТА (ЧИПЛЕТЫ) === */

function renderSubstrateLevel(sim, wrap) {
  const s = getActiveSocket();
  if (!s) return;
  const sr = sim.socketResults.get(s.id);

  document.getElementById('levelInfo').textContent = 'Уровень 1 • Сокет ' + s.name + ' (' + s.subW + '×' + s.subH + ') • Мощность: ' + (sr ? sr.totalPwr : 0) + ' Вт';
  document.getElementById('hintInfo').textContent = 'ЛКМ: выбрать чиплет • Двойной клик: внутрь кристалла (Ур. 2) • Зажать ЛКМ: перетащить';

  const px = 38;
  const step = px + 2;
  const board = el('div', 'substrate');
  board.style.gridTemplateColumns = 'repeat(' + s.subW + ', ' + px + 'px)';

  for (let y = 0; y < s.subH; y++) {
    for (let x = 0; x < s.subW; x++) {
      const cell = el('div', 'cell');
      cell.style.width = px + 'px';
      cell.style.height = px + 'px';
      board.append(cell);
    }
  }

  s.chiplets.forEach(c => {
    const cst = sr && sr.chipletStats ? sr.chipletStats.get(c.id) : null;
    const cwSub = c.w / 5;
    const chSub = c.h / 5;
    const cxSub = c.x / 5;
    const cySub = c.y / 5;

    const box = el('div', 'chiplet-box' + (state.selectedChipletId === c.id ? ' selected' : ''));
box.style.cssText = 'left:' + (6 + cxSub * step) + 'px;top:' + (6 + cySub * step) + 'px;width:' + Math.max(18, cwSub * step - 2) + 'px;height:' + Math.max(18, chSub * step - 2) + 'px;overflow:hidden;';

    if (state.heatmapMode && cst) {
      box.style.background = 'rgba(15, 23, 42, 0.88)';
      c.blocks.forEach(b => {
        const br = cst.blocks.get(b.id);
        if (!br || br.temp < 45) return;
        const spot = el('div');
        spot.style.cssText = 'position:absolute;left:' + ((b.x / 5) * step) + 'px;top:' + ((b.y / 5) * step) + 'px;width:' + ((b.w / 5) * step) + 'px;height:' + ((b.h / 5) * step) + 'px;background:' + heatCol(br.temp, 0.78) + ';box-shadow:0 0 12px ' + heatCol(br.temp, 0.85) + ';border-radius:3px;pointer-events:none;z-index:0;';
        box.append(spot);
      });
    }

    const archTag = c.arch === 'arm' ? ' [ARM]' : '';
    const hdr = el('b', '', c.name + archTag);
    hdr.style.cssText = 'position:relative;z-index:2;text-shadow:0 1px 2px #000;';

    const sub = el('small', '', c.w + '×' + c.h + ' мм (' + c.node + 'нм) • ' + (cst ? cst.pwr : 0) + 'Вт • ' + (cst ? cst.maxTemp : 35) + '°C');
    sub.style.cssText = 'position:relative;z-index:2;text-shadow:0 1px 2px #000;';
    box.append(hdr, sub);

    if (cst && cst.coolCoverPct < 85 && !cst.isEmpty) {
      const warn = el('div', 'hot', '⚠ Накрыт СО: ' + cst.coolCoverPct + '%');
      warn.style.cssText = 'position:relative;z-index:2;font-size:9px;font-weight:700;';
      box.append(warn);
    }
    if (cst && cst.isPowerLimited) {
      const lim = el('div', 'warn', '⚡ PL ' + c.powerLimit + 'Вт (-' + cst.throttlePct + '%)');
      lim.style.cssText = 'position:relative;z-index:2;font-size:9px;font-weight:700;';
      box.append(lim);
    }

    box.onclick = e => { e.stopPropagation(); state.selectedChipletId = c.id; render(); };
    box.ondblclick = e => { e.stopPropagation(); state.selectedChipletId = c.id; state.level = 2; render(); };
    box.oncontextmenu = e => {
      e.preventDefault();
      if (s.chiplets.length <= 1) return;
      s.chiplets = s.chiplets.filter(x => x.id !== c.id);
      if (state.selectedChipletId === c.id) state.selectedChipletId = s.chiplets[0].id;
      render();
    };

    // Перетаскивание в координатах клеток подложки (1 кл. = 5 мм, шаг 0.1 кл. = 0.5 мм)
    makeDraggable(box, { x: cxSub, y: cySub }, cwSub, chSub, s.subW, s.subH, step,
      (nx, ny) => {
        const candMm = { x: roundMm(nx * 5), y: roundMm(ny * 5), w: c.w, h: c.h };
        return !s.chiplets.some(o => o.id !== c.id && rectsOverlap(candMm, o));
      },
      (nx, ny) => {
        c.x = roundMm(nx * 5);
        c.y = roundMm(ny * 5);
        state.selectedChipletId = c.id;
      },
      0.1
    );
    board.append(box);
  });

  if (state.heatmapMode) appendHeatLegend(board);
  wrap.append(board);
}

/* === УРОВЕНЬ 0: МАТЕРИНСКАЯ ПЛАТА PCB === */

function renderPcbLevel(sim, wrap) {
ensurePcbMask();
const pb = getPolyBounds();
document.getElementById('levelInfo').textContent = 'Уровень 0 • Габариты платы: ' + pb.wMm + '×' + pb.hMm + ' мм (' + pb.wCells + '×' + pb.hCells + ' кл.) • Лист: ' + (state.pcbW * 5) + '×' + (state.pcbH * 5) + ' мм';
document.getElementById('hintInfo').textContent = state.pcbTool === 'shape'
    ? 'Зажмите ЛКМ и ведите мышью: добавить текстолит • Зажмите ПКМ и ведите мышью: вырезать плату'
    : 'ЛКМ: поставить элемент • Двойной клик по сокету: внутрь (Ур. 1) • Зажать ЛКМ: двигать • ПКМ: удалить';
  const px = 14;
  const step = px + 2;

const board = el('div', 'substrate');
  board.style.cssText = 'display:block;flex-shrink:0;position:relative;width:' + (state.pcbW * step + 12) + 'px;height:' + (state.pcbH * step + 12) + 'px;border:1px solid #1e293b;background-color:#070b12;' +
  'background-image:linear-gradient(to right, rgba(255,255,255,0.045) 1px, transparent 1px),linear-gradient(to bottom, rgba(255,255,255,0.045) 1px, transparent 1px);' +
  'background-size:' + step + 'px ' + step + 'px;background-position:6px 6px;';

  board.onclick = e => {
    if (state.pcbTool === 'poly' || state.pcbTool === 'shape') return;
    const rect = board.getBoundingClientRect();
    const x = Math.floor((((e.clientX - rect.left) / (state.zoom || 1)) - 6) / step);
    const y = Math.floor((((e.clientY - rect.top) / (state.zoom || 1)) - 6) / step);
    if (x < 0 || x >= state.pcbW || y < 0 || y >= state.pcbH) return;

    if (state.pcbTool === 'ram') {
      const fDef = getProp(RAM_FORMS, state.ramForm) || RAM_FORMS.lp_bga;
      const w = state.pcbRot ? fDef.h : fDef.w;
      const h = state.pcbRot ? fDef.w : fDef.h;     
      if (state.ramForm === 'sodimm' || state.ramForm === 'dimm') {
        if (!isPcbRectValid(x, y, w, h)) return;
        const cand = { x, y, w, h };
        if (state.sockets.some(s => rectsOverlap(cand, { x: s.x, y: s.y, w: s.subW, h: s.subH }))) return;
        if ((state.dimSlots || []).some(sl => rectsOverlap(cand, getDimSlotBox(sl)))) return;
        const nSlot = {
          id: 'ds' + Date.now(), x, y,
          form: state.ramForm, rot: state.pcbRot ? 90 : 0,
          channel: state.dimSlotChannel || 'A'
        };
        state.dimSlots = state.dimSlots || [];
        state.dimSlots.push(nSlot);
        state.selectedPcbItem = { kind: 'dimslot', id: nSlot.id };
        render();
        return;
      }
      if (!isPcbRectValid(x, y, w, h)) return;
      const cand = { x, y, w, h };
      if (state.sockets.some(s => rectsOverlap(cand, { x: s.x, y: s.y, w: s.subW, h: s.subH }))) return;
      if (state.ramChips.some(m => rectsOverlap(cand, { x: m.x, y: m.y, w: m.w || 2, h: m.h || 2 }))) return;
      if (state.vrmBlocks.some(v => rectsOverlap(cand, { x: v.x, y: v.y, w: 2, h: 2 }))) return;
      if ((state.chokes || Array.of()).some(c => rectsOverlap(cand, { x: c.x, y: c.y, w: c.w || 1, h: c.h || 2 }))) return;
      if ((state.ssds || Array.of()).some(sd => rectsOverlap(cand, { x: sd.x, y: sd.y, w: sd.w || 2, h: sd.h || 6 }))) return;

      state.ramChips.push({
        id: 'm' + Date.now(), x, y, w, h,
        form: state.ramForm || 'lp_bga',
        capGB: fDef.gpu ? (state.vramCapGB || fDef.defGB) : (state.sysRamCapGB || fDef.defGB),
        memKey: fDef.gpu ? (state.vramType || 'gddr7') : (state.sysRamType || 'lpddr5x')
      });
      render();
    } else if (state.pcbTool === 'vrm') {
      if (!isPcbRectValid(x, y, 2, 2)) return;
      const cand = { x, y, w: 2, h: 2 };
      if (state.sockets.some(s => rectsOverlap(cand, { x: s.x, y: s.y, w: s.subW, h: s.subH }))) return;
      if (state.ramChips.some(m => rectsOverlap(cand, { x: m.x, y: m.y, w: m.w || 2, h: m.h || 2 }))) return;
      if (state.vrmBlocks.some(v => rectsOverlap(cand, { x: v.x, y: v.y, w: 2, h: 2 }))) return;
      state.vrmBlocks.push({ id: 'v' + Date.now(), x, y, vtype: state.vrmType || 'drmos' });
      render();
    } else if (state.pcbTool === 'socket') {
      if (!isPcbRectValid(x, y, 8, 8)) return;
      const cand = { x, y, w: 8, h: 8 };
      if (state.sockets.some(s => rectsOverlap(cand, { x: s.x, y: s.y, w: s.subW, h: s.subH }))) return;
      if (state.ramChips.some(m => rectsOverlap(cand, { x: m.x, y: m.y, w: m.w || 2, h: m.h || 2 }))) return;
      if (state.vrmBlocks.some(v => rectsOverlap(cand, { x: v.x, y: v.y, w: 2, h: 2 }))) return;

      const ns = {
        id: 's' + Date.now(), name: 'SOCK-' + state.sockets.length, role: 'cpu',
        x, y, subW: 8, subH: 8, interconnect: 'mono',
        sockLimitEnabled: false, sockPowerLimit: 125,
        chiplets: Array.of({ id: 'c' + Date.now(), name: 'DIE-0', x: 1, y: 1, w: 6, h: 6, node: 3, arch: 'x86', plEnabled: false, powerLimit: 65, blocks: Array.of() })
      };
      state.sockets.push(ns);
      state.selectedSocketId = ns.id;
      state.selectedChipletId = ns.chiplets[0].id;
      render();
    } else if (state.pcbTool === 'choke') {
      const cw = state.pcbRot ? 2 : 1;
      const ch = state.pcbRot ? 1 : 2;
      if (!isPcbRectValid(x, y, cw, ch)) return;
      const cand = { x, y, w: cw, h: ch };
      if (state.sockets.some(s => rectsOverlap(cand, { x: s.x, y: s.y, w: s.subW, h: s.subH }))) return;
      if (state.ramChips.some(m => rectsOverlap(cand, { x: m.x, y: m.y, w: m.w || 2, h: m.h || 2 }))) return;
      if (state.vrmBlocks.some(v => rectsOverlap(cand, { x: v.x, y: v.y, w: 2, h: 2 }))) return;
      if ((state.chokes || Array.of()).some(c => rectsOverlap(cand, { x: c.x, y: c.y, w: c.w || 1, h: c.h || 2 }))) return;
      if ((state.ssds || Array.of()).some(sd => rectsOverlap(cand, { x: sd.x, y: sd.y, w: sd.w || 2, h: sd.h || 6 }))) return;
      state.chokes = state.chokes || Array.of();
      state.chokes.push({ id: 'ch' + Date.now(), x, y, w: cw, h: ch });
      render();
      } else if (state.pcbTool === 'm2slot') {
      const sb = getM2SlotBox({ x, y, rot: state.m2SlotRot || 0 });
      if (!isPcbRectValid(sb.x, sb.y, sb.w, sb.h)) return;
      const cand = { x: sb.x, y: sb.y, w: sb.w, h: sb.h };
      if (state.sockets.some(s => rectsOverlap(cand, { x: s.x, y: s.y, w: s.subW, h: s.subH }))) return;
      if ((state.m2Slots || []).some(sl => rectsOverlap(cand, getM2SlotBox(sl)))) return;
      const ns = { id: 'm2s' + Date.now(), x, y, form: 'm2_2280', rot: state.m2SlotRot || 0, lanes: state.m2SlotLanes || 4 };
      state.m2Slots = state.m2Slots || [];
      state.m2Slots.push(ns);
      state.selectedPcbItem = { kind: 'm2slot', id: ns.id };
      render();
    } else if (state.pcbTool === 'ssd') {
      const fDef = getProp(SSD_FORMS, state.ssdForm || 'm2_2280') || SSD_FORMS.m2_2280;
      const sw = state.pcbRot ? fDef.h : fDef.w;
      const sh = state.pcbRot ? fDef.w : fDef.h;
      if (!isPcbRectValid(x, y, sw, sh)) return;
      const cand = { x, y, w: sw, h: sh };
      if (state.sockets.some(s => rectsOverlap(cand, { x: s.x, y: s.y, w: s.subW, h: s.subH }))) return;
      if (state.ramChips.some(m => rectsOverlap(cand, { x: m.x, y: m.y, w: m.w || 2, h: m.h || 2 }))) return;
      if (state.vrmBlocks.some(v => rectsOverlap(cand, { x: v.x, y: v.y, w: 2, h: 2 }))) return;
      if ((state.chokes || Array.of()).some(c => rectsOverlap(cand, { x: c.x, y: c.y, w: c.w || 1, h: c.h || 2 }))) return;
      if ((state.ssds || Array.of()).some(sd => rectsOverlap(cand, { x: sd.x, y: sd.y, w: sd.w || 2, h: sd.h || 6 }))) return;
      state.ssds = state.ssds || Array.of();
      state.ssds.push({ id: 'ssd' + Date.now(), x, y, w: sw, h: sh, form: state.ssdForm || 'm2_2280', capGB: state.ssdCapGB || 1024, gen: state.ssdGen || 5 });
      render();
    } else if (state.pcbTool === 'wifi') {
      const fDef = getProp(WIFI_FORMS, state.wifiForm || 'm2_2230') || WIFI_FORMS.m2_2230;
      const ww = state.pcbRot ? fDef.h : fDef.w;
      const wh = state.pcbRot ? fDef.w : fDef.h;
      if (!isPcbRectValid(x, y, ww, wh)) return;
      const cand = { x, y, w: ww, h: wh };
      if (state.sockets.some(s => rectsOverlap(cand, { x: s.x, y: s.y, w: s.subW, h: s.subH }))) return;
      if (state.ramChips.some(m => rectsOverlap(cand, { x: m.x, y: m.y, w: m.w || 2, h: m.h || 2 }))) return;
      if (state.vrmBlocks.some(v => rectsOverlap(cand, { x: v.x, y: v.y, w: 2, h: 2 }))) return;
      if ((state.chokes || Array.of()).some(c => rectsOverlap(cand, { x: c.x, y: c.y, w: c.w || 1, h: c.h || 2 }))) return;
      if ((state.ssds || Array.of()).some(sd => rectsOverlap(cand, { x: sd.x, y: sd.y, w: sd.w || 4, h: sd.h || 16 }))) return;
      if ((state.wifis || Array.of()).some(wf => rectsOverlap(cand, { x: wf.x, y: wf.y, w: wf.w || 4, h: wf.h || 6 }))) return;
      state.wifis = state.wifis || Array.of();
      state.wifis.push({ id: 'wf' + Date.now(), x, y, w: ww, h: wh, form: state.wifiForm || 'm2_2230', gen: state.wifiGen || 'wifi7' });
      render();
        } else if (state.pcbTool === 'port') {
      const def = getProp(PORT_DEFS, state.portType || 'dc_240') || PORT_DEFS.dc_240;
      const pw = state.pcbRot ? def.h : def.w;
      const ph = state.pcbRot ? def.w : def.h;
      if (!isPcbRectValid(x, y, pw, ph)) return;
      const cand = { x, y, w: pw, h: ph };
      if (state.sockets.some(s => rectsOverlap(cand, { x: s.x, y: s.y, w: s.subW, h: s.subH }))) return;
      if ((state.ports || []).some(pt => rectsOverlap(cand, { x: pt.x, y: pt.y, w: pt.w, h: pt.h }))) return;
      state.ports = state.ports || [];
      state.ports.push({ id: 'pt' + Date.now(), x, y, w: pw, h: ph, ptype: state.portType || 'dc_240' });
    render();
   } else if (state.pcbTool === 'bat') {
  const bw = state.pcbRot ? 2 : 3, bh = state.pcbRot ? 3 : 2;
  if (!isPcbRectValid(x, y, bw, bh)) return;
  const cand = { x, y, w: bw, h: bh };
  if (state.sockets.some(s => rectsOverlap(cand, { x: s.x, y: s.y, w: s.subW, h: s.subH }))) return;
  const nb = { id: 'bat' + Date.now(), x, y, w: bw, h: bh, batKey: 'bat_99' };
  state.batConnectors = [nb];
  state.selectedPcbItem = { kind: 'bat', id: nb.id };
  render();
    }
  };

const isWireMode = state.pcbTool === 'wire';
const handleWiringClick = (kind, id) => {
  if (!isWireMode) return false;
  // Если старт был выбран от Mem VRM, а второй клик — по банке VRAM/ОЗУ или слоту памяти
  if (state.wiringStartItem && state.wiringStartItem.kind === 'memvrm' && (kind === 'ram' || kind === 'dimslot')) {
    state.pcbLinks = (state.pcbLinks || []).filter(l => !(l.kind === 'memvrm' && l.fromId === state.wiringStartItem.id && l.toTargetId === id));
    state.pcbLinks.push({
      id: 'lnk' + Date.now(),
      kind: 'memvrm',
      fromId: state.wiringStartItem.id,
      toTargetId: id
    });
    state.wiringStartItem = null;
    if (typeof showToast === 'function') showToast('✓ Питание Mem VRM подключено к памяти');
    render();
    return true;
  }
  if (kind === 'socket') {
    if (state.wiringStartItem && state.wiringStartItem.kind !== 'memvrm') {
      state.pcbLinks = (state.pcbLinks || []).filter(l => !(l.kind === state.wiringStartItem.kind && l.fromId === state.wiringStartItem.id));
      state.pcbLinks.push({
        id: 'lnk' + Date.now(),
        kind: state.wiringStartItem.kind,
        fromId: state.wiringStartItem.id,
        toSocketId: id
      });
      state.wiringStartItem = null;
      if (typeof showToast === 'function') showToast('✓ Трасса подключена к сокету');
      render();
    }
    return true;
  }
  state.wiringStartItem = { kind, id };
  render();
  return true;
};

  const drawBoardTrace = (x1, y1, x2, y2, color, manualLinkId) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
    const line = el('div');
    line.style.cssText = 'position:absolute;left:' + x1 + 'px;top:' + y1 + 'px;width:' + len + 'px;height:' + (manualLinkId ? '2.5px' : '1.5px') + ';background:' + color + ';transform-origin:0 50%;transform:rotate(' + ang + 'deg);z-index:' + (manualLinkId ? '3' : '1') + ';pointer-events:' + (manualLinkId ? 'auto' : 'none') + ';' + (manualLinkId ? 'cursor:pointer;' : '');
    if (manualLinkId) {
      line.title = 'Ручная трасса (ПКМ — удалить связь)';
      line.oncontextmenu = e => {
        e.preventDefault();
        e.stopPropagation();
        state.pcbLinks = (state.pcbLinks || []).filter(l => l.id !== manualLinkId);
        render();
      };
    }
    board.append(line);
  };

  // Линии дорожек памяти до сокетов
  sim.traceDetails.forEach(td => {
    if (!td.sock) return;
    const linkKind = td.slotId ? 'dimslot' : 'ram';
    const linkFrom = td.slotId || td.id;
    const man = (state.pcbLinks || []).find(l => l.kind === linkKind && l.fromId === linkFrom);
    drawBoardTrace(
      6 + (td.x + td.w / 2) * step, 6 + (td.y + td.h / 2) * step,
      6 + (td.sock.x + td.sock.subW / 2) * step, 6 + (td.sock.y + td.sock.subH / 2) * step,
      td.isGpu ? (man ? 'rgba(168,85,247,0.9)' : 'rgba(168,85,247,0.45)') : (man ? 'rgba(16,185,129,0.9)' : 'rgba(16,185,129,0.45)'),
      man ? man.id : null
    );
  });

  // Силовые линии VRM -> Сокет
  (sim.vrmDetails || []).forEach(vd => {
    if (!vd.sockId) return;
    const s = state.sockets.find(x => x.id === vd.sockId);
    if (!s) return;
    const man = (state.pcbLinks || []).find(l => l.kind === 'vrm' && l.fromId === vd.id);
    drawBoardTrace(
      6 + (vd.x + 1) * step, 6 + (vd.y + 1) * step,
      6 + (s.x + s.subW / 2) * step, 6 + (s.y + s.subH / 2) * step,
      man ? 'rgba(249, 115, 22, 0.85)' : 'rgba(245, 158, 11, 0.25)',
      man ? man.id : null
    );
  });
// Линии питания Mem VRM -> Модули ОЗУ / Банки VRAM
(state.pcbLinks || []).filter(l => l.kind === 'memvrm').forEach(lnk => {
  const mv = (sim.vrmDetails || []).find(v => v.id === lnk.fromId);
  const td = (sim.traceDetails || []).find(t => (t.slotId || t.id) === lnk.toTargetId);
  if (!mv || !td) return;
  drawBoardTrace(
    6 + (mv.x + 1) * step, 6 + (mv.y + 1) * step,
    6 + (td.x + td.w / 2) * step, 6 + (td.y + td.h / 2) * step,
    'rgba(45, 212, 191, 0.9)',
    lnk.id
  );
});

  // Линии Wi-Fi -> Сокет
  (sim.wifiDetails || []).forEach(wf => {
    if (!wf.sock) return;
    const man = (state.pcbLinks || []).find(l => l.kind === 'wifi' && l.fromId === wf.id);
    drawBoardTrace(
      6 + (wf.x + wf.w / 2) * step, 6 + (wf.y + wf.h / 2) * step,
      6 + (wf.sock.x + wf.sock.subW / 2) * step, 6 + (wf.sock.y + wf.sock.subH / 2) * step,
      man ? 'rgba(244, 114, 182, 0.85)' : 'rgba(244, 114, 182, 0.35)',
      man ? man.id : null
    );
  });
  // Сокеты CPU / GPU на плате
  state.sockets.forEach(s => {
    const sr = sim.socketResults.get(s.id);
    const box = el('div', 'chiplet-box' + (state.selectedSocketId === s.id ? ' selected' : ''));
    box.style.cssText = 'left:' + (6 + s.x * step) + 'px;top:' + (6 + s.y * step) + 'px;width:' + (s.subW * step - 2) + 'px;height:' + (s.subH * step - 2) + 'px;z-index:7;';

    if (state.heatmapMode && sr) {
      box.style.background = 'rgba(15, 23, 42, 0.88)';
      s.chiplets.forEach(c => {
        const cst = sr.chipletStats.get(c.id);
        if (!cst) return;
        const cDiv = el('div');
        cDiv.style.cssText = 'position:absolute;left:' + ((c.x / 5) * step) + 'px;top:' + ((c.y / 5) * step) + 'px;width:' + ((c.w / 5) * step - 2) + 'px;height:' + ((c.h / 5) * step - 2) + 'px;background:' + heatCol(cst.maxTemp, 0.45) + ';box-shadow:0 0 12px ' + heatCol(cst.maxTemp, 0.75) + ';border-radius:3px;pointer-events:none;z-index:0;overflow:hidden;';

        c.blocks.forEach(b => {
          const br = cst.blocks.get(b.id);
          if (!br) return;
          const bSpot = el('div');
          bSpot.style.cssText = 'position:absolute;left:' + ((b.x / 5) * step) + 'px;top:' + ((b.y / 5) * step) + 'px;width:' + ((b.w / 5) * step) + 'px;height:' + ((b.h / 5) * step) + 'px;background:' + heatCol(br.temp, 0.75) + ';border-radius:2px;';
         cDiv.append(bSpot);
        });
        box.append(cDiv);
      });
    }

    const title = el('b', '', s.name + ' [' + (s.role === 'gpu' ? 'dGPU' : 'CPU') + ']');
    title.style.cssText = 'position:relative;z-index:2;text-shadow:0 1px 3px #000;';
    const sub = el('small', '', (sr ? sr.totalPwr : 0) + ' Вт • ' + (sr ? sr.maxPkgTemp : 35) + '°C');
    sub.style.cssText = 'position:relative;z-index:2;text-shadow:0 1px 3px #000;';
    box.append(title, sub);

    if (sr && sr.isVrmThrottled) {
      const vw = el('div', 'hot', '⚠ ' + sr.vrmReason);
      vw.style.cssText = 'position:relative;z-index:2;font-size:9px;font-weight:700;';
      box.append(vw);
    }
    if (sr && sr.isPowerLimited) {
      const pw = el('div', 'warn', '⚡ ' + (s.role === 'gpu' ? 'TGP' : 'PL') + ' ' + s.sockPowerLimit + 'Вт (-' + sr.throttlePct + '%)');
      pw.style.cssText = 'position:relative;z-index:2;font-size:9px;font-weight:700;';
      box.append(pw);
    }

    box.onclick = e => {
     e.stopPropagation();
     if (handleWiringClick('socket', s.id)) return;
       state.selectedPcbItem = null;
      state.selectedSocketId = s.id;
      state.rightDrawerClosed = false;
      if (s.chiplets.length) state.selectedChipletId = s.chiplets[0].id;
      render();
    };
    box.ondblclick = e => {
      e.stopPropagation();
      state.selectedSocketId = s.id;
      state.rightDrawerClosed = false;
      if (s.chiplets.length) state.selectedChipletId = s.chiplets[0].id;
      state.level = 1;
      render();
    };
    box.oncontextmenu = e => {
      e.preventDefault();
      if (state.sockets.length <= 1) return;
      state.sockets = state.sockets.filter(x => x.id !== s.id);
      if (state.selectedSocketId === s.id) state.selectedSocketId = state.sockets[0].id;
      render();
    };

    makeDraggable(box, s, s.subW, s.subH, state.pcbW, state.pcbH, step,
      (nx, ny) => {
        if (!isPcbRectValid(nx, ny, s.subW, s.subH)) return false;
        const cand = { x: nx, y: ny, w: s.subW, h: s.subH };
        return !state.sockets.some(o => o.id !== s.id && rectsOverlap(cand, { x: o.x, y: o.y, w: o.subW, h: o.subH })) &&
               !state.ramChips.some(m => rectsOverlap(cand, { x: m.x, y: m.y, w: m.w || 2, h: m.h || 2 })) &&
               !state.vrmBlocks.some(v => rectsOverlap(cand, { x: v.x, y: v.y, w: 2, h: 2 }));
      },
      (nx, ny) => { s.x = nx; s.y = ny; state.selectedSocketId = s.id; }
    );
    board.append(box);
  });

  // Модули памяти и банки VRAM
  sim.traceDetails.forEach(td => {
    const rawChip = state.ramChips.find(m => m.id === td.id);
    const box = el('div', 'block-item ' + (td.isGpu ? 'b-gpu' : 'b-mem'));
    box.style.cssText = 'left:' + (6 + td.x * step) + 'px;top:' + (6 + td.y * step) + 'px;width:' + (td.w * step - 2) + 'px;height:' + (td.h * step - 2) + 'px;z-index:5;';

    if (state.heatmapMode) {
      box.style.background = heatCol(td.rTemp, 0.85);
      box.style.borderColor = '#fff';
    }
    const tCls = td.rTemp >= 95 ? 'hot' : td.rTemp >= 80 ? 'warn' : '';
    const bLbl = el('b', '', td.memLabel + ' ' + td.capGB + 'ГБ'); bLbl.style.fontSize = '8px';
    const sLbl = el('span', tCls, td.mm + 'мм • ' + td.rTemp + '°'); sLbl.style.fontSize = '8px';
    box.append(bLbl, sLbl);

if (state.selectedPcbItem && state.selectedPcbItem.kind === 'ram' && state.selectedPcbItem.id === td.id) box.style.outline = '2px solid #fff';
box.onclick = e => {
  e.stopPropagation();
  if (handleWiringClick(rawChip && rawChip.slotId ? 'dimslot' : 'ram', rawChip && rawChip.slotId ? rawChip.slotId : td.id)) return;
  if (rawChip && rawChip.slotId) state.selectedPcbItem = { kind: 'dimslot', id: rawChip.slotId };
   else state.selectedPcbItem = { kind: 'ram', id: td.id };
   state.rightDrawerClosed = false;
   render();
 };

    makeDraggable(box, rawChip, td.w, td.h, state.pcbW, state.pcbH, step,
      (nx, ny) => {
        if (!isPcbRectValid(nx, ny, td.w, td.h)) return false;
        const cand = { x: nx, y: ny, w: td.w, h: td.h };
return !state.sockets.some(s => rectsOverlap(cand, { x: s.x, y: s.y, w: s.subW, h: s.subH })) &&
!state.ramChips.some(m => m.id !== td.id && rectsOverlap(cand, { x: m.x, y: m.y, w: m.w || 2, h: m.h || 2 })) &&
!state.vrmBlocks.some(v => rectsOverlap(cand, { x: v.x, y: v.y, w: 2, h: 2 }));
},
(nx, ny) => { rawChip.x = nx; rawChip.y = ny; }
);
board.append(box);
});
  // Слоты оперативной памяти (SO-DIMM / DIMM)
  (sim.dimSlotDetails || Array.of()).forEach(sl => {
    const rawSl = (state.dimSlots || Array.of()).find(x => x.id === sl.id);
    if (sl.sock) {
      const x1 = 6 + (sl.x + sl.w / 2) * step, y1 = 6 + (sl.y + sl.h / 2) * step;
      const x2 = 6 + (sl.sock.x + sl.sock.subW / 2) * step, y2 = 6 + (sl.sock.y + sl.sock.subH / 2) * step;
      const len = Math.hypot(x2 - x1, y2 - y1), ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
      const line = el('div');
      line.style.cssText = 'position:absolute;left:' + x1 + 'px;top:' + y1 + 'px;width:' + len + 'px;height:1.5px;background:' + (sl.channel === 'A' ? 'rgba(45,212,191,0.45)' : 'rgba(96,165,250,0.45)') + ';transform-origin:0 50%;transform:rotate(' + ang + 'deg);pointer-events:none;z-index:1;';
      board.append(line);
    }

    const box = el('div', 'block-item b-tsv');
    const chCol = sl.channel === 'A' ? '#2dd4bf' : '#60a5fa';
    box.style.cssText = 'left:' + (6 + sl.x * step) + 'px;top:' + (6 + sl.y * step) + 'px;width:' + (sl.w * step - 2) + 'px;height:' + (sl.h * step - 2) + 'px;z-index:4;border:2px dashed ' + chCol + ';background:rgba(15,23,42,0.55);';
    const bLbl = el('b', '', 'Слот ' + sl.form.toUpperCase() + ' [Канал ' + sl.channel + ']'); bLbl.style.fontSize = '8px';
    const sLbl = el('span', '', 'Клик: поставить планку'); sLbl.style.fontSize = '7px';
    box.append(bLbl, sLbl);

    if (state.selectedPcbItem && state.selectedPcbItem.kind === 'dimslot' && state.selectedPcbItem.id === sl.id) box.style.outline = '2px solid #fff';
    box.onclick = e => { e.stopPropagation(); if (handleWiringClick('dimslot', sl.id)) return; state.selectedPcbItem = { kind: 'dimslot', id: sl.id }; state.rightDrawerClosed = false; render(); };
    box.oncontextmenu = e => {
      e.preventDefault();
      state.dimSlots = (state.dimSlots || Array.of()).filter(x => x.id !== sl.id);
      state.ramChips = (state.ramChips || Array.of()).filter(m => m.slotId !== sl.id);
      if (state.selectedPcbItem && state.selectedPcbItem.id === sl.id) state.selectedPcbItem = null;
      state.rightDrawerClosed = false;
      render();
    };

    makeDraggable(box, rawSl, sl.w, sl.h, state.pcbW, state.pcbH, step,
      (nx, ny) => isPcbRectValid(nx, ny, sl.w, sl.h),
      (nx, ny) => { if (rawSl) { rawSl.x = nx; rawSl.y = ny; } }
    );
    board.append(box);
  });
  // Блоки питания VRM (2x2)
  sim.vrmDetails.forEach(vd => {
    const rawVrm = state.vrmBlocks.find(v => v.id === vd.id);
    const isMemVrm = vd.vtype === 'memvrm';
    const box = el('div', 'block-item ' + (isMemVrm ? 'b-npu' : 'b-l3'));
    box.style.cssText = 'left:' + (6 + vd.x * step) + 'px;top:' + (6 + vd.y * step) + 'px;width:' + (2 * step - 2) + 'px;height:' + (2 * step - 2) + 'px;z-index:5;border-color:' + (isMemVrm ? '#2dd4bf' : '#f59e0b') + ';';
if (state.heatmapMode) {
box.style.background = heatCol(vd.temp, 0.88);
box.style.borderColor = '#fff';
}
const tCls = vd.temp >= 100 ? 'hot' : vd.temp >= 82 ? 'warn' : '';
const bLbl = el('b', '', vd.tag || 'VRM'); bLbl.style.fontSize = '8px';
const sLbl = el('span', tCls, vd.wPhase + 'Вт • ' + vd.temp + '°'); sLbl.style.fontSize = '8px';
box.append(bLbl, sLbl);
box.dataset.tip = (vd.vtype === 'mosfet' ? TERM_TOOLTIPS.mosfet : TERM_TOOLTIPS.drmos) + ' (Нагрузка: ' + vd.wPhase + ' Вт • Темп: ' + vd.temp + '°C)';
if (state.selectedPcbItem && state.selectedPcbItem.kind === 'vrm' && state.selectedPcbItem.id === vd.id) box.style.outline = '2px solid #fff';
box.onclick = e => { e.stopPropagation(); if (handleWiringClick(vd.vtype === 'memvrm' ? 'memvrm' : 'vrm', vd.id)) return; state.selectedPcbItem = { kind: 'vrm', id: vd.id }; state.rightDrawerClosed = false; render(); };
box.oncontextmenu = e => {
  e.preventDefault();
  state.vrmBlocks = state.vrmBlocks.filter(v => v.id !== vd.id);
  render();
};

makeDraggable(box, rawVrm, 2, 2, state.pcbW, state.pcbH, step,
(nx, ny) => {
if (!isPcbRectValid(nx, ny, 2, 2)) return false;
const cand = { x: nx, y: ny, w: 2, h: 2 };
return !state.sockets.some(s => rectsOverlap(cand, { x: s.x, y: s.y, w: s.subW, h: s.subH })) &&
!state.ramChips.some(m => rectsOverlap(cand, { x: m.x, y: m.y, w: m.w || 2, h: m.h || 2 })) &&
!state.vrmBlocks.some(v => v.id !== vd.id && rectsOverlap(cand, { x: v.x, y: v.y, w: 2, h: 2 }));
},
(nx, ny) => { rawVrm.x = nx; rawVrm.y = ny; }
);
board.append(box);
});
if (state.heatmapMode) appendHeatLegend(board);
wrap.append(board);

  // Дроссели VRM (Chokes)
  (sim.chokeDetails || Array.of()).forEach(cd => {
    const rawCh = (state.chokes || Array.of()).find(c => c.id === cd.id);
    const box = el('div', 'block-item b-tsv');
    box.style.cssText = 'left:' + (6 + cd.x * step) + 'px;top:' + (6 + cd.y * step) + 'px;width:' + (cd.w * step - 2) + 'px;height:' + (cd.h * step - 2) + 'px;z-index:5;border-color:#94a3b8;';
    if (state.heatmapMode) {
      box.style.background = heatCol(cd.temp, 0.85);
      box.style.borderColor = '#fff';
    }
    const bLbl = el('b', '', 'L'); bLbl.style.fontSize = '8px';
    const sLbl = el('span', '', cd.temp + '°'); sLbl.style.fontSize = '7px';
    box.dataset.tip = TERM_TOOLTIPS.ripple + ' (Ток: ' + cd.loadA + 'А • ' + cd.temp + '°C)';
    box.append(bLbl, sLbl);

if (state.selectedPcbItem && state.selectedPcbItem.kind === 'choke' && state.selectedPcbItem.id === cd.id) box.style.outline = '2px solid #fff';
box.onclick = e => { e.stopPropagation(); state.selectedPcbItem = { kind: 'choke', id: cd.id }; render(); };
box.oncontextmenu = e => {
  e.preventDefault();
  state.chokes = (state.chokes || Array.of()).filter(c => c.id !== cd.id);
  render();
};

    makeDraggable(box, rawCh, cd.w, cd.h, state.pcbW, state.pcbH, step,
      (nx, ny) => isPcbRectValid(nx, ny, cd.w, cd.h),
      (nx, ny) => { if (rawCh) { rawCh.x = nx; rawCh.y = ny; } }
    );
    board.append(box);
  });
  // Коннекторы M.2 (2x4) и линии PCIe к сокету
  (sim.m2SlotDetails || Array.of()).forEach(sl => {
    const rawSl = (state.m2Slots || Array.of()).find(x => x.id === sl.id);
    if (sl.sock) {
      const x1 = 6 + (sl.x + sl.w / 2) * step, y1 = 6 + (sl.y + sl.h / 2) * step;
      const x2 = 6 + (sl.sock.x + sl.sock.subW / 2) * step, y2 = 6 + (sl.sock.y + sl.sock.subH / 2) * step;
      const len = Math.hypot(x2 - x1, y2 - y1), ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
      const line = el('div');
      line.style.cssText = 'position:absolute;left:' + x1 + 'px;top:' + y1 + 'px;width:' + len + 'px;height:1.5px;background:rgba(250,204,21,0.45);transform-origin:0 50%;transform:rotate(' + ang + 'deg);pointer-events:none;z-index:1;';
      board.append(line);
    }

    const box = el('div', 'block-item b-l3');
    box.style.cssText = 'left:' + (6 + sl.x * step) + 'px;top:' + (6 + sl.y * step) + 'px;width:' + (sl.w * step - 2) + 'px;height:' + (sl.h * step - 2) + 'px;z-index:6;border:2px solid #facc15;background:rgba(161,98,7,0.35);';
    const bLbl = el('b', '', 'M.2'); bLbl.style.fontSize = '8px';
    const sLbl = el('span', '', 'x' + sl.lanes + ' • ' + sl.rot + '°'); sLbl.style.fontSize = '7px';
    box.append(bLbl, sLbl);

    if (state.selectedPcbItem && state.selectedPcbItem.kind === 'm2slot' && state.selectedPcbItem.id === sl.id) box.style.outline = '2px solid #fff';
    box.onclick = e => { e.stopPropagation(); if (handleWiringClick('m2slot', sl.id)) return; state.selectedPcbItem = { kind: 'm2slot', id: sl.id }; state.rightDrawerClosed = false; render(); };
    box.oncontextmenu = e => {
      e.preventDefault();
      state.m2Slots = (state.m2Slots || Array.of()).filter(x => x.id !== sl.id);
      state.ssds = (state.ssds || Array.of()).filter(sd => sd.slotId !== sl.id);
      if (state.selectedPcbItem && state.selectedPcbItem.id === sl.id) state.selectedPcbItem = null;
      state.rightDrawerClosed = false;
      render();
    };

    makeDraggable(box, rawSl, sl.w, sl.h, state.pcbW, state.pcbH, step,
      (nx, ny) => isPcbRectValid(nx, ny, sl.w, sl.h),
      (nx, ny) => { if (rawSl) { rawSl.x = nx; rawSl.y = ny; } }
    );
    board.append(box);
  });
    // Накопители SSD NVMe (вырастают из слота M.2)
  (sim.ssdDetails || Array.of()).forEach(sd => {
    const rawSsd = (state.ssds || Array.of()).find(s => s.id === sd.id);
    const box = el('div', 'block-item b-io');
    box.style.cssText = 'left:' + (6 + sd.x * step) + 'px;top:' + (6 + sd.y * step) + 'px;width:' + (sd.w * step - 2) + 'px;height:' + (sd.h * step - 2) + 'px;z-index:5;border-color:#818cf8;';
    if (state.heatmapMode) {
      box.style.background = heatCol(sd.temp, 0.85);
      box.style.borderColor = '#fff';
    }
    const capTxt = sd.capGB >= 1024 ? ((sd.capGB / 1024) + 'ТБ') : (sd.capGB + 'ГБ');
    const tCls = sd.isThrottled ? 'hot' : sd.temp >= 72 ? 'warn' : '';
    const bLbl = el('b', '', 'SSD ' + capTxt + ' Gen' + sd.gen); bLbl.style.fontSize = '8px';
    const sLbl = el('span', tCls, sd.noSlot ? '⚠ Нет слота' : (sd.speedMBs + ' МБ/с • ' + sd.temp + '°')); sLbl.style.fontSize = '8px';
    box.append(bLbl, sLbl);

box.onclick = e => {
  e.stopPropagation();
  if (rawSsd && rawSsd.slotId) state.selectedPcbItem = { kind: 'm2slot', id: rawSsd.slotId };
  else state.selectedPcbItem = { kind: 'ssd', id: sd.id };
  state.rightDrawerClosed = false;
  render();
};
    box.oncontextmenu = e => {
      e.preventDefault();
      state.ssds = (state.ssds || Array.of()).filter(s => s.id !== sd.id);
      render();
    };

    if (!rawSsd || !rawSsd.slotId) {
      makeDraggable(box, rawSsd, sd.w, sd.h, state.pcbW, state.pcbH, step,
        (nx, ny) => isPcbRectValid(nx, ny, sd.w, sd.h),
        (nx, ny) => { if (rawSsd) { rawSsd.x = nx; rawSsd.y = ny; } }
      );
    }
    board.append(box);
  });
  // Модули Wi-Fi / Bluetooth
  (sim.wifiDetails || Array.of()).forEach(wf => {
    const rawWf = (state.wifis || Array.of()).find(w => w.id === wf.id);
    const box = el('div', 'block-item b-rt');
    box.style.cssText = 'left:' + (6 + wf.x * step) + 'px;top:' + (6 + wf.y * step) + 'px;width:' + (wf.w * step - 2) + 'px;height:' + (wf.h * step - 2) + 'px;z-index:5;border-color:#f472b6;';
    if (state.heatmapMode) {
      box.style.background = heatCol(wf.temp, 0.85);
      box.style.borderColor = '#fff';
    }
    const bLbl = el('b', '', wf.tag); bLbl.style.fontSize = '8px';
    const sLbl = el('span', '', wf.speedGbps + ' Гбит/с • ' + wf.temp + '°'); sLbl.style.fontSize = '8px';
    box.append(bLbl, sLbl);

if (state.selectedPcbItem && state.selectedPcbItem.kind === 'wifi' && state.selectedPcbItem.id === wf.id) box.style.outline = '2px solid #fff';
box.onclick = e => { e.stopPropagation(); if (handleWiringClick('wifi', wf.id)) return; state.selectedPcbItem = { kind: 'wifi', id: wf.id }; render(); };
box.oncontextmenu = e => {
  e.preventDefault();
  state.wifis = (state.wifis || Array.of()).filter(w => w.id !== wf.id);
  render();
};

    makeDraggable(box, rawWf, wf.w, wf.h, state.pcbW, state.pcbH, step,
      (nx, ny) => isPcbRectValid(nx, ny, wf.w, wf.h),
      (nx, ny) => { if (rawWf) { rawWf.x = nx; rawWf.y = ny; } }
    );
    board.append(box);
  });
    // Разъёмы питания и порты ввода-вывода I/O
  (sim.portDetails || []).forEach(pd => {
    const rawPt = (state.ports || []).find(p => p.id === pd.id);
    const box = el('div', 'block-item ' + (pd.cls || 'b-io'));
    box.style.cssText = 'left:' + (6 + pd.x * step) + 'px;top:' + (6 + pd.y * step) + 'px;width:' + (pd.w * step - 2) + 'px;height:' + (pd.h * step - 2) + 'px;z-index:6;';
    const bLbl = el('b', '', pd.tag); bLbl.style.fontSize = '8px';
    const subTxt = (pd.kind === 'pwr' ? (pd.pwrW + 'Вт') : (pd.pcie > 0 ? ('x' + pd.pcie) : 'DP/HDMI')) + ' • ' + pd.temp + '°';
    const sLbl = el('span', pd.temp >= 85 ? 'hot' : '', subTxt); sLbl.style.fontSize = '7px';
    if (state.heatmapMode) { box.style.background = heatCol(pd.temp, 0.85); box.style.borderColor = '#fff'; }
    box.append(bLbl, sLbl);

    box.oncontextmenu = e => {
      e.preventDefault();
      state.ports = (state.ports || []).filter(p => p.id !== pd.id);
      render();
    };

    makeDraggable(box, rawPt, pd.w, pd.h, state.pcbW, state.pcbH, step,
      (nx, ny) => isPcbRectValid(nx, ny, pd.w, pd.h),
      (nx, ny) => { if (rawPt) { rawPt.x = nx; rawPt.y = ny; } }
    );
    board.append(box);
  });
(state.batConnectors || []).forEach(bc => {
  const bDef = getProp(BATTERY_DEFS, bc.batKey) || BATTERY_DEFS.bat_99;
  const box = el('div', 'block-item b-npu');
  box.style.cssText = 'left:' + (6 + bc.x * step) + 'px;top:' + (6 + bc.y * step) + 'px;width:' + (bc.w * step - 2) + 'px;height:' + (bc.h * step - 2) + 'px;z-index:6;border:2px solid #2dd4bf;';
  const bLbl = el('b', '', 'BAT ' + bDef.wh + 'Wh'); bLbl.style.fontSize = '8px';
  const sLbl = el('span', '', (state.batChargePct || 100) + '%'); sLbl.style.fontSize = '7px';
  box.append(bLbl, sLbl);
  if (state.selectedPcbItem && state.selectedPcbItem.kind === 'bat' && state.selectedPcbItem.id === bc.id) box.style.outline = '2px solid #fff';
  box.onclick = e => { e.stopPropagation(); state.selectedPcbItem = { kind: 'bat', id: bc.id }; state.rightDrawerClosed = false; render(); };
  box.oncontextmenu = e => { e.preventDefault(); state.batConnectors = []; state.selectedPcbItem = null; render(); };
  makeDraggable(box, bc, bc.w, bc.h, state.pcbW, state.pcbH, step,
    (nx, ny) => isPcbRectValid(nx, ny, bc.w, bc.h),
    (nx, ny) => { bc.x = nx; bc.y = ny; }
  );
  board.append(box);
});

  // Векторная форма платы и перетаскиваемые точки по углам
  ensurePcbPolygon();
  if (state.pcbPolygon) {
    const isEdit = state.pcbTool === 'poly';
    const polyCanvas = el('canvas');
    polyCanvas.width = state.pcbW * step;
    polyCanvas.height = state.pcbH * step;
    polyCanvas.style.cssText = 'position:absolute;left:6px;top:6px;display:block;pointer-events:' + (isEdit ? 'auto' : 'none') + ';z-index:' + (isEdit ? '30' : '1') + ';';
    const pctx = polyCanvas.getContext('2d');

    const redrawPolyCanvas = () => {
      pctx.clearRect(0, 0, polyCanvas.width, polyCanvas.height);
      const curPb = getPolyBounds();
      const smooth = samplePolygonPoints(state.pcbPolygon);

      if (smooth.length >= 3) {
        pctx.beginPath();
        pctx.moveTo(smooth[0].x * step, smooth[0].y * step);
        for (let i = 1; i < smooth.length; i++) pctx.lineTo(smooth[i].x * step, smooth[i].y * step);
        pctx.closePath();

        pctx.fillStyle = isEdit ? 'rgba(56, 189, 248, 0.16)' : 'rgba(16, 185, 129, 0.15)';
        pctx.fill();

        pctx.strokeStyle = isEdit ? '#38bdf8' : '#10b981';
        pctx.lineWidth = isEdit ? 2.5 : 2;
        pctx.stroke();
      }

      (state.pcbHoles || []).forEach(h => {
        pctx.beginPath();
        pctx.arc(h.x * step, h.y * step, h.r * step, 0, Math.PI * 2);
        pctx.fillStyle = '#070b12';
        pctx.fill();
        pctx.strokeStyle = isEdit ? '#f43f5e' : '#10b981';
        pctx.lineWidth = 2;
        pctx.stroke();
        if (isEdit) {
      pctx.beginPath();
      pctx.arc(h.x * step, h.y * step, 5, 0, Math.PI * 2);
      pctx.fillStyle = '#f43f5e';
      pctx.fill();
      pctx.strokeStyle = '#ffffff';
      pctx.lineWidth = 1.5;
      pctx.stroke();
      }
      });

      if (isEdit) {
        pctx.save();
        pctx.setLineDash([4, 4]);
        pctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        pctx.lineWidth = 1;
        pctx.strokeRect(curPb.minX * step, curPb.minY * step, (curPb.maxX - curPb.minX) * step, (curPb.maxY - curPb.minY) * step);
        pctx.setLineDash([]);
        pctx.fillStyle = '#94a3b8';
        pctx.font = 'bold 11px sans-serif';
        pctx.fillText(curPb.wMm + ' × ' + curPb.hMm + ' мм', curPb.minX * step + 4, Math.max(12, curPb.minY * step - 5));
        pctx.restore();

        if (state.polyMirrorX) {
          const cx = getPolyCenterX() * step;
          pctx.save();
          pctx.setLineDash([6, 4]);
          pctx.beginPath();
          pctx.moveTo(cx, 0);
          pctx.lineTo(cx, state.pcbH * step);
          pctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
          pctx.lineWidth = 1.5;
          pctx.stroke();
          pctx.restore();
        }

        state.pcbPolygon.forEach((pt, idx) => {
          const cx = pt.x * step, cy = pt.y * step;
          const isSel = idx === state.selectedVertIdx;
          pctx.beginPath();
          pctx.arc(cx, cy, isSel ? 8 : 6.5, 0, Math.PI * 2);
          pctx.fillStyle = isSel ? '#fbbf24' : '#38bdf8';
          pctx.fill();
          pctx.lineWidth = 2;
          pctx.strokeStyle = '#ffffff';
          pctx.stroke();
        });
      }
    };

    redrawPolyCanvas();

    if (isEdit) {
      polyCanvas.onmousedown = e => {
        if (e.button !== 0) return;
        e.stopPropagation();
        const rect = polyCanvas.getBoundingClientRect();
        const zoom = state.zoom || 1;
        const gx = ((e.clientX - rect.left) / zoom) / step;
        const gy = ((e.clientY - rect.top) / zoom) / step;
if (state.placingPcbHole) {
  state.pcbHoles = state.pcbHoles || [];
  state.pcbHoles.push({
    id: 'h' + Date.now(),
    x: Math.round(gx * 2) / 2,
    y: Math.round(gy * 2) / 2,
    r: 3
  });
  state.placingPcbHole = false;
  syncPolygonToMask();
  render();
  return;
}

const hitHole = (state.pcbHoles || []).findIndex(h => Math.hypot(h.x - gx, h.y - gy) < Math.max(1.5, h.r * 0.6));
if (hitHole !== -1) {
  const holeObj = state.pcbHoles[hitHole];
  const onMoveH = mv => {
    holeObj.x = Math.max(0, Math.min(state.pcbW, Math.round((((mv.clientX - rect.left) / zoom) / step) * 2) / 2));
    holeObj.y = Math.max(0, Math.min(state.pcbH, Math.round((((mv.clientY - rect.top) / zoom) / step) * 2) / 2));
    redrawPolyCanvas();
  };
  const onUpH = () => {
    window.removeEventListener('mousemove', onMoveH);
    window.removeEventListener('mouseup', onUpH);
    syncPolygonToMask();
    render();
  };
  window.addEventListener('mousemove', onMoveH);
  window.addEventListener('mouseup', onUpH);
  return;
}

const hit = state.pcbPolygon.findIndex(pt => Math.hypot(pt.x - gx, pt.y - gy) < 1.3);
if (hit === -1) return;


        state.selectedVertIdx = hit;
        const cxMirror = getPolyCenterX();
        const mirrorHit = state.polyMirrorX ? findMirrorVertIdx(hit, cxMirror) : -1;
        redrawPolyCanvas();

        const onMove = mv => {
          const nx = Math.max(0, Math.min(state.pcbW, Math.round((((mv.clientX - rect.left) / zoom) / step) * 2) / 2));
          const ny = Math.max(0, Math.min(state.pcbH, Math.round((((mv.clientY - rect.top) / zoom) / step) * 2) / 2));
          state.pcbPolygon[hit].x = nx;
          state.pcbPolygon[hit].y = ny;
          if (mirrorHit !== -1) {
            state.pcbPolygon[mirrorHit].x = Math.max(0, Math.min(state.pcbW, cxMirror * 2 - nx));
            state.pcbPolygon[mirrorHit].y = ny;
          }
          // Рисуем ТОЛЬКО контур на canvas без тяжелого пересчета всей физики!
          redrawPolyCanvas();
        };

        const onUp = () => {
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
          syncPolygonToMask();
          render();
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      };

      polyCanvas.oncontextmenu = e => {
        e.preventDefault();
        const rect = polyCanvas.getBoundingClientRect();
        const zoom = state.zoom || 1;
        const gx = ((e.clientX - rect.left) / zoom) / step;
        const gy = ((e.clientY - rect.top) / zoom) / step;

        const hitV = state.pcbPolygon.findIndex(pt => Math.hypot(pt.x - gx, pt.y - gy) < 1.3);
        if (hitV !== -1) {
          if (state.pcbPolygon.length > 3) {
            state.pcbPolygon.splice(hitV, 1);
            state.selectedVertIdx = -1;
            syncPolygonToMask();
            render();
          }
          return;
        }
      const hitHoleR = (state.pcbHoles || []).findIndex(h => Math.hypot(h.x - gx, h.y - gy) < Math.max(1.5, h.r));
        if (hitHoleR !== -1) {
          state.pcbHoles.splice(hitHoleR, 1);
          syncPolygonToMask();
        render();
        return;
      }

        const n = state.pcbPolygon.length;
        let bestEdge = -1, bestDist = 1.4;
        for (let i = 0; i < n; i++) {
          const a = state.pcbPolygon[i], b = state.pcbPolygon[(i + 1) % n];
          const d = distToSegment(gx, gy, a.x, a.y, b.x, b.y);
          if (d < bestDist) { bestDist = d; bestEdge = i; }
        }
        if (bestEdge !== -1) {
          const nx = Math.round(gx * 2) / 2, ny = Math.round(gy * 2) / 2;
          state.pcbPolygon.splice(bestEdge + 1, 0, { x: nx, y: ny, curve: 0 });
          state.selectedVertIdx = bestEdge + 1;
          syncPolygonToMask();
          render();
        }
      };
    }

    board.append(polyCanvas);
  }
}
/* === УРОВЕНЬ -1: КОНСТРУКТОР СИСТЕМЫ ОХЛАЖДЕНИЯ (СО) === */
function renderCoolingLevel(sim, wrap) {
  ensurePcbMask();
const cz = getCoolZoneBounds();
const m = cz.m;
const ox = cz.ox;
const oy = cz.oy;
const gridW = cz.gridW;
const gridH = cz.gridH;
const perf = sim.coolingPerf;
document.getElementById('levelInfo').textContent = 'Уровень -1 • Корпус ' + gridW + '×' + gridH + ' • Отвод СО: ' + perf.effectiveCoolingW + ' Вт (Радиаторы: ' + perf.totalRadWatts + ' Вт | Трубки: ' + perf.connectedPipeWatts + ' Вт)';
document.getElementById('hintInfo').textContent = state.coolTool === 'pipe'
? 'ЛКМ: узел изгиба трубки • ПКМ или Enter: завершить трубку • Тяните белые точки или любые элементы СО мышью'
: 'Зажмите ЛКМ на элементе чтобы перетащить • Клик по кулеру: +15% оборотов • ПКМ: удалить';
const maxDim = Math.max(gridW, gridH);
const px = 14;
const step = px + 2;
const board = el('div', 'substrate');
board.style.background = state.heatmapMode ? '#0d1117' : '#09111a';
board.style.borderColor = '#0284c7';
board.style.gridTemplateColumns = 'repeat(' + gridW + ', ' + px + 'px)';
const hotPipes = (state.coolPipes || Array.of()).filter(hp => {
const st = perf.pipeStats.get(hp.id);
return st && st.pipeHotTemp > 42;
});
const radList = (state.coolRads || Array.of()).map(rad => {
const fillRatio = (perf.radPipeFillPct.get(rad.id) || 0) / 100;
let maxPipeT = 35;
(state.coolSpreaders || Array.of()).forEach(sp => {
  if (sp.pad === 'none') return;
  if (Math.min(rad.x + rad.w, sp.x + sp.w) >= Math.max(rad.x, sp.x) &&
      Math.min(rad.y + rad.h, sp.y + sp.h) >= Math.max(rad.y, sp.y)) {
    let realSpT = 35;
    state.sockets.forEach(s => {
      const sr = sim.socketResults.get(s.id);
      (s.chiplets || []).forEach(c => {
        const cx = (s.x - ox) + (c.x / 5) + m, cy = (s.y - oy) + (c.y / 5) + m;
        if (Math.min(cx + c.w / 5, sp.x + sp.w) > Math.max(cx, sp.x) && Math.min(cy + c.h / 5, sp.y + sp.h) > Math.max(cy, sp.y)) {
          realSpT = Math.max(realSpT, sr?.chipletStats?.get(c.id)?.maxTemp || 35);
        }
      });
    });
    (sim.traceDetails || []).forEach(td => {
      const rx = (td.x - ox) + m, ry = (td.y - oy) + m;
      if (Math.min(rx + td.w, sp.x + sp.w) > Math.max(rx, sp.x) && Math.min(ry + td.h, sp.y + sp.h) > Math.max(ry, sp.y)) realSpT = Math.max(realSpT, td.rTemp || 35);
    });
    (sim.vrmDetails || []).forEach(vd => {
      const vx = (vd.x - ox) + m, vy = (vd.y - oy) + m;
      if (Math.min(vx + 2, sp.x + sp.w) > Math.max(vx, sp.x) && Math.min(vy + 2, sp.y + sp.h) > Math.max(vy, sp.y)) realSpT = Math.max(realSpT, vd.temp || 35);
    });
    if (realSpT > maxPipeT) maxPipeT = realSpT;
  }
});
(state.coolPlates || Array.of()).forEach(pl => {
  if (Math.min(rad.x + rad.w, pl.x + pl.w) >= Math.max(rad.x, pl.x) &&
      Math.min(rad.y + rad.h, pl.y + pl.h) >= Math.max(rad.y, pl.y)) {
    let realPlT = 35;
    state.sockets.forEach(s => {
      const sr = sim.socketResults.get(s.id);
      (s.chiplets || []).forEach(c => {
        const cx = (s.x - ox) + (c.x / 5) + m, cy = (s.y - oy) + (c.y / 5) + m;
        if (Math.min(cx + c.w / 5, pl.x + pl.w) > Math.max(cx, pl.x) && Math.min(cy + c.h / 5, pl.y + pl.h) > Math.max(cy, pl.y)) {
          realPlT = Math.max(realPlT, sr?.chipletStats?.get(c.id)?.maxTemp || 35);
        }
      });
    });
    if (realPlT > maxPipeT) maxPipeT = realPlT;
  }
});
if (perf.hasVC && perf.vcRaster) {
  let hitVc = false;
  for (let yy = Math.max(0, rad.y - 1); yy <= Math.min(gridH - 1, rad.y + rad.h); yy++) {
    for (let xx = Math.max(0, rad.x - 1); xx <= Math.min(gridW - 1, rad.x + rad.w); xx++) {
      if (perf.vcRaster.mask[yy][xx] === 1) { hitVc = true; break; }
    }
    if (hitVc) break;
  }
  if (hitVc && (sim.maxPkgTemp || 35) > maxPipeT) maxPipeT = sim.maxPkgTemp;
}
hotPipes.forEach(hp => {
const st = perf.pipeStats.get(hp.id);
const pts = hp.pts || Array.of();
for (let i = 1; i < pts.length; i++) {
const p1 = pts[i - 1], p2 = pts[i];
const steps = Math.max(1, Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y) * 2));
for (let s = 0; s <= steps; s++) {
const cx = p1.x + (p2.x - p1.x) * (s / steps);
const cy = p1.y + (p2.y - p1.y) * (s / steps);
if (cx >= rad.x - 1 && cx <= rad.x + rad.w && cy >= rad.y - 1 && cy <= rad.y + rad.h) {
if (st.pipeHotTemp > maxPipeT) maxPipeT = st.pipeHotTemp;
}
}
}
});
if (fillRatio <= 0.02 || maxPipeT <= 40) return { id: rad.id, x: rad.x, y: rad.y, w: rad.w, h: rad.h, t: 35 };
const rOut = perf.radOutputs.find(o => o.id === rad.id);
const airFactor = rOut ? Math.max(0.35, rOut.airflow) : 0.35;
const heatIn = (maxPipeT - 35) * Math.min(1.0, fillRatio * 1.1);
return { id: rad.id, x: rad.x, y: rad.y, w: rad.w, h: rad.h, t: Math.min(94, Math.round(35 + heatIn / Math.sqrt(airFactor * 1.35))) };
});
const maxActiveRadT = radList.reduce((acc, r) => Math.max(acc, r.t), 35);
// Быстрая отрисовка сетки, формы платы и тепловизора на одном <canvas>
  const bgCanvas = el('canvas');
  bgCanvas.width = gridW * step;
  bgCanvas.height = gridH * step;
  bgCanvas.style.cssText = 'grid-column: 1 / -1; grid-row: 1 / -1; display: block; cursor: crosshair;';

  const ctx = bgCanvas.getContext('2d');

  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      const pxIdx = x - m + ox, pyIdx = y - m + oy;
      const onPcb = pxIdx >= 0 && pxIdx < state.pcbW && pyIdx >= 0 && pyIdx < state.pcbH && state.pcbMask[pyIdx][pxIdx] === 1;
      const rx = x * step, ry = y * step, rw = px, rh = px;

      if (!state.heatmapMode) {
        ctx.fillStyle = onPcb ? 'rgba(16, 185, 129, 0.08)' : 'rgba(255, 255, 255, 0.018)';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = onPcb ? 'rgba(16, 185, 129, 0.22)' : 'rgba(255, 255, 255, 0.04)';
        ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
      } else {
        let tCell = 35;

        state.sockets.forEach(s => {
          const sr = sim.socketResults.get(s.id);
          s.chiplets.forEach(c => {
            const cst = sr && sr.chipletStats ? sr.chipletStats.get(c.id) : null;
            c.blocks.forEach(b => {
              const br = cst && cst.blocks ? cst.blocks.get(b.id) : null;
              if (!br || br.temp < 45) return;
              const bx = s.x + (c.x + b.x) / 5 - ox + m;
              const by = s.y + (c.y + b.y) / 5 - oy + m;
              const bwPcb = (b.w || 1) / 5;
              const bhPcb = (b.h || 1) / 5;
              const dx = Math.max(0, Math.max(bx - (x + 0.5), (x + 0.5) - (bx + bwPcb)));
              const dy = Math.max(0, Math.max(by - (y + 0.5), (y + 0.5) - (by + bhPcb)));
              const sp = br.temp - Math.hypot(dx, dy) * 6.5;
              if (sp > tCell) tCell = sp;
            });
          });
        });


        sim.vrmDetails.forEach(vd => {
          const vx = vd.x - ox + m, vy = vd.y - oy + m;
          const dx = Math.max(0, Math.max(vx - (x + 0.5), (x + 0.5) - (vx + 2)));
          const dy = Math.max(0, Math.max(vy - (y + 0.5), (y + 0.5) - (vy + 2)));
          const sp = vd.temp - Math.hypot(dx, dy) * 7.0;
          if (sp > tCell) tCell = sp;
        });

        sim.traceDetails.forEach(td => {
          const tx = td.x - ox + m, ty = td.y - oy + m;
          const dx = Math.max(0, Math.max(tx - (x + 0.5), (x + 0.5) - (tx + td.w)));
          const dy = Math.max(0, Math.max(ty - (y + 0.5), (y + 0.5) - (ty + td.h)));
          const sp = td.rTemp - Math.hypot(dx, dy) * 7.5;
          if (sp > tCell) tCell = sp;
        });

        (sim.ssdDetails || Array.of()).forEach(sd => {
          const sx = sd.x - ox + m, sy = sd.y - oy + m;
          const dx = Math.max(0, Math.max(sx - (x + 0.5), (x + 0.5) - (sx + sd.w)));
          const dy = Math.max(0, Math.max(sy - (y + 0.5), (y + 0.5) - (sy + sd.h)));
          const sp = sd.temp - Math.hypot(dx, dy) * 7.5;
          if (sp > tCell) tCell = sp;
        });

        (sim.wifiDetails || Array.of()).forEach(wf => {
          const wx = wf.x - ox + m, wy = wf.y - oy + m;
          const dx = Math.max(0, Math.max(wx - (x + 0.5), (x + 0.5) - (wx + wf.w)));
          const dy = Math.max(0, Math.max(wy - (y + 0.5), (y + 0.5) - (wy + wf.h)));
          const sp = wf.temp - Math.hypot(dx, dy) * 8.0;
          if (sp > tCell) tCell = sp;
        });

        (sim.chokeDetails || Array.of()).forEach(cd => {
          const cx = cd.x - ox + m, cy = cd.y - oy + m;
          const dx = Math.max(0, Math.max(cx - (x + 0.5), (x + 0.5) - (cx + cd.w)));
          const dy = Math.max(0, Math.max(cy - (y + 0.5), (y + 0.5) - (cy + cd.h)));
          const sp = cd.temp - Math.hypot(dx, dy) * 7.5;
          if (sp > tCell) tCell = sp;
        });

        radList.forEach(r => {
          if (r.t <= 38) return;
          const dx = Math.max(0, Math.max(r.x - (x + 0.5), (x + 0.5) - (r.x + r.w)));
          const dy = Math.max(0, Math.max(r.y - (y + 0.5), (y + 0.5) - (r.y + r.h)));
          const sp = r.t - Math.hypot(dx, dy) * 5.2;
          if (sp > tCell) tCell = sp;
        });

        hotPipes.forEach(hp => {
          const st = perf.pipeStats.get(hp.id);
          const hotT = st.pipeHotTemp;
          const coldT = Math.max(38, hotT - 20);
          const pts = hp.pts || Array.of();
          for (let i = 1; i < pts.length; i++) {
            const x1 = pts[i - 1].x + 0.5, y1 = pts[i - 1].y + 0.5;
            const x2 = pts[i].x + 0.5, y2 = pts[i].y + 0.5;
            const l2 = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1) || 1;
            const proj = Math.max(0, Math.min(1, ((x + 0.5 - x1) * (x2 - x1) + (y + 0.5 - y1) * (y2 - y1)) / l2));
            const dist = Math.hypot((x + 0.5) - (x1 + proj * (x2 - x1)), (y + 0.5) - (y1 + proj * (y2 - y1)));
            if (dist < 3.2) {
              const pipeT = hotT - (hotT - coldT) * ((i - 1 + proj) / Math.max(1, pts.length - 1));
              const sp = pipeT - dist * 7.5;
              if (sp > tCell) tCell = sp;
            }
          }
        });

        const ac = sim.aero && sim.aero.airGrid && sim.aero.airGrid[y] ? sim.aero.airGrid[y][x] : null;
        if (ac && ac.speed > 0.08 && ac.isExhaust && maxActiveRadT > 40) {
          const realExTemp = Math.round(35 + (maxActiveRadT - 35) * Math.min(1, ac.speed * 0.95));
          const finalT = Math.max(tCell, realExTemp);
          ctx.fillStyle = heatCol(finalT, Math.min(0.68, 0.28 + ac.speed * 0.35));
        } else if (ac && ac.speed > 0.1 && !ac.isExhaust && tCell < 42) {
          ctx.fillStyle = 'rgba(56, 189, 248, ' + Math.min(0.42, 0.14 + ac.speed * 0.22) + ')';
        } else {
          ctx.fillStyle = heatCol(tCell, 0.38);
        }
        ctx.fillRect(rx, ry, rw, rh);
      }
    }
  }

  bgCanvas.oncontextmenu = e => {
    if (state.coolTool === 'pipe' && state.activePipePts.length > 0) {
      e.preventDefault();
      finishActivePipe();
    }
  };

  bgCanvas.onclick = e => {
    const rect = bgCanvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / (state.zoom || 1)) / step);
    const y = Math.floor(((e.clientY - rect.top) / (state.zoom || 1)) / step);
    if (x < 0 || x >= gridW || y < 0 || y >= gridH) return;

 if (state.coolTool === 'plate' && x + state.plateW <= gridW && y + state.plateH <= gridH) {
   state.coolPlates.push({ id: 'cp' + Date.now(), x, y, w: state.plateW, h: state.plateH, tim: state.plateTim, z: state.plateZ || 2.5 });
   render();
 } else if (state.coolTool === 'spreader' && x + state.spreaderW <= gridW && y + state.spreaderH <= gridH) {
   state.coolSpreaders.push({ id: 'sp' + Date.now(), x, y, w: state.spreaderW, h: state.spreaderH, mat: state.spreaderMat, pad: state.spreaderPad, z: state.spreaderZ || 1.5 });
   render();
 } else if (state.coolTool === 'pipe') {
   state.activePipePts.push({ x, y });
   render();
 } else if (state.coolTool === 'rad' && x + state.radW <= gridW && y + state.radH <= gridH) {
   state.coolRads.push({ id: 'rad' + Date.now(), x, y, w: state.radW, h: state.radH, mat: state.radMat, fpi: state.radFpi, z: state.radZ || 8 });
   render();
 } else if (state.coolTool === 'fan' && x + state.fanSize <= gridW && y + state.fanSize <= gridH) {
   state.coolFans.push({
     id: 'fan' + Date.now(), x, y, w: state.fanSize, h: state.fanSize,
     rpmPct: state.fanRpm, ftype: state.fanType, dir: state.fanDir,
     dir2: state.fanDir2, nozzle: state.fanNozzle, z: state.fanZ || 8
   });
   render();
 } else if (state.coolTool === 'duct' && x + state.ductW <= gridW && y + state.ductH <= gridH) {
   state.coolDucts.push({ id: 'dct' + Date.now(), x, y, w: state.ductW, h: state.ductH });
   render();
 }
};
  board.append(bgCanvas);
  if (state.pcbPolygon) {
    const cPoly = el('canvas');
    cPoly.width = gridW * step;
    cPoly.height = gridH * step;
    cPoly.style.cssText = 'grid-column: 1 / -1; grid-row: 1 / -1; display: block; pointer-events: none; z-index: 3;';
    const cpCtx = cPoly.getContext('2d');
    const smooth = samplePolygonPoints(state.pcbPolygon);
    if (smooth.length >= 3) {
      cpCtx.beginPath();
      cpCtx.moveTo((smooth[0].x - ox + m) * step, (smooth[0].y - oy + m) * step);
      for (let i = 1; i < smooth.length; i++) cpCtx.lineTo((smooth[i].x - ox + m) * step, (smooth[i].y - oy + m) * step);
      cpCtx.closePath();
      cpCtx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
      cpCtx.lineWidth = 1.8;
      cpCtx.stroke();
    }
    (state.pcbHoles || []).forEach(h => {
      cpCtx.beginPath();
      cpCtx.arc((h.x - ox + m) * step, (h.y - oy + m) * step, h.r * step, 0, Math.PI * 2);
      cpCtx.strokeStyle = 'rgba(244, 63, 94, 0.7)';
      cpCtx.lineWidth = 1.5;
      cpCtx.stroke();
    });
    board.append(cPoly);
  }

// Полупрозрачные сокеты и чиплеты с рентгеном тепловизора
state.sockets.forEach(s => {
const sr = sim.socketResults.get(s.id);
const sg = el('div');
sg.style.cssText = 'position:absolute;left:' + (6 + (s.x - ox + m) * step) + 'px;top:' + (6 + (s.y - oy + m) * step) + 'px;width:' + (s.subW * step - 2) + 'px;height:' + (s.subH * step - 2) + 'px;border:1.5px dashed #60a5fa;background:rgba(15,23,42,0.45);border-radius:6px;pointer-events:none;z-index:1;';
board.append(sg);
s.chiplets.forEach(c => {
const cst = sr && sr.chipletStats ? sr.chipletStats.get(c.id) : null;
if (!cst) return;
const cg = el('div');
const uncov = (cst.coolCoverPct || 0) < 85;
const bg = state.heatmapMode ? heatCol(cst.maxTemp, 0.42) : (uncov ? 'rgba(239,68,68,0.22)' : 'rgba(16,185,129,0.12)');
const brd = state.heatmapMode ? heatCol(cst.maxTemp, 0.95) : (uncov ? '#ef4444' : '#34d399');
const shd = state.heatmapMode ? ('0 0 14px ' + heatCol(cst.maxTemp, 0.75)) : 'none';
cg.style.cssText = 'position:absolute;left:' + (6 + (s.x + c.x / 5 - ox + m) * step) + 'px;top:' + (6 + (s.y + c.y / 5 - oy + m) * step) + 'px;width:' + Math.max(8, (c.w / 5) * step - 2) + 'px;height:' + Math.max(8, (c.h / 5) * step - 2) + 'px;border:1.5px solid ' + brd + ';background:' + bg + ';box-shadow:' + shd + ';border-radius:4px;pointer-events:none;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:8px;color:#fff;text-align:center;overflow:hidden;';
c.blocks.forEach(b => {
  const br = cst.blocks.get(b.id);
  if (!br) return;
  const bSpot = el('div');
  bSpot.style.cssText = 'position:absolute;left:' + ((b.x / 5) * step) + 'px;top:' + ((b.y / 5) * step) + 'px;width:' + ((b.w / 5) * step) + 'px;height:' + ((b.h / 5) * step) + 'px;background:' + heatCol(br.temp, state.heatmapMode ? 0.55 : 0.25) + ';border-radius:2px;pointer-events:none;z-index:0;';
  cg.append(bSpot);
});
const lbl = el('div', '', c.name + ' ' + cst.maxTemp + '°');
lbl.style.cssText = 'position:relative;z-index:1;font-weight:700;text-shadow:0 1px 2px #000;';
cg.append(lbl);
board.append(cg);
});
});
// Контуры VRAM и VRM с температурами
sim.traceDetails.forEach(td => {
const mg = el('div');
const isHot = td.rTemp >= 85;
mg.style.cssText = 'position:absolute;left:' + (6 + (td.x - ox + m) * step) + 'px;top:' + (6 + (td.y - oy + m) * step) + 'px;width:' + (td.w * step - 2) + 'px;height:' + (td.h * step - 2) + 'px;border:1.5px dashed ' + (isHot ? '#ef4444' : '#a855f7') + ';background:' + (state.heatmapMode ? heatCol(td.rTemp, 0.55) : 'rgba(168,85,247,0.16)') + ';border-radius:4px;pointer-events:none;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:8px;color:#fff;line-height:1.1;';
mg.append(el('b', '', td.isGpu ? 'VRAM' : 'ОЗУ'), el('span', isHot ? 'hot' : '', td.rTemp + '°'));
board.append(mg);
});
sim.vrmDetails.forEach(vd => {
const vg = el('div');
const isHot = vd.temp >= 85;
vg.style.cssText = 'position:absolute;left:' + (6 + (vd.x - ox + m) * step) + 'px;top:' + (6 + (vd.y - oy + m) * step) + 'px;width:' + (2 * step - 2) + 'px;height:' + (2 * step - 2) + 'px;border:1.5px dashed ' + (isHot ? '#ef4444' : '#f59e0b') + ';background:' + (state.heatmapMode ? heatCol(vd.temp, 0.55) : 'rgba(245,158,11,0.16)') + ';border-radius:4px;pointer-events:none;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:8px;color:#fff;line-height:1.1;';
vg.append(el('b', '', 'VRM'), el('span', isHot ? 'hot' : '', vd.temp + '°'));
board.append(vg);
});
(sim.ssdDetails || Array.of()).forEach(sd => {
const sg = el('div');
const isHot = sd.temp >= 80;
sg.style.cssText = 'position:absolute;left:' + (6 + (sd.x - ox + m) * step) + 'px;top:' + (6 + (sd.y - oy + m) * step) + 'px;width:' + (sd.w * step - 2) + 'px;height:' + (sd.h * step - 2) + 'px;border:1.5px dashed ' + (isHot ? '#ef4444' : '#818cf8') + ';background:' + (state.heatmapMode ? heatCol(sd.temp, 0.55) : 'rgba(129,140,248,0.16)') + ';border-radius:4px;pointer-events:none;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:8px;color:#fff;line-height:1.1;';
sg.append(el('b', '', 'SSD Gen' + sd.gen), el('span', isHot ? 'hot' : '', sd.temp + '°'));
board.append(sg);
});
(sim.wifiDetails || Array.of()).forEach(wf => {
const wg = el('div');
const isHot = wf.temp >= 78;
wg.style.cssText = 'position:absolute;left:' + (6 + (wf.x - ox + m) * step) + 'px;top:' + (6 + (wf.y - oy + m) * step) + 'px;width:' + (wf.w * step - 2) + 'px;height:' + (wf.h * step - 2) + 'px;border:1.5px dashed ' + (isHot ? '#ef4444' : '#f472b6') + ';background:' + (state.heatmapMode ? heatCol(wf.temp, 0.55) : 'rgba(244,114,182,0.16)') + ';border-radius:4px;pointer-events:none;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:8px;color:#fff;line-height:1.1;';
wg.append(el('b', '', wf.tag), el('span', isHot ? 'hot' : '', wf.temp + '°'));
board.append(wg);
});
(sim.chokeDetails || Array.of()).forEach(cd => {
const cg = el('div');
const isHot = cd.temp >= 85;
cg.style.cssText = 'position:absolute;left:' + (6 + (cd.x - ox + m) * step) + 'px;top:' + (6 + (cd.y - oy + m) * step) + 'px;width:' + (cd.w * step - 2) + 'px;height:' + (cd.h * step - 2) + 'px;border:1.5px dashed ' + (isHot ? '#ef4444' : '#94a3b8') + ';background:' + (state.heatmapMode ? heatCol(cd.temp, 0.55) : 'rgba(148,163,184,0.18)') + ';border-radius:3px;pointer-events:none;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:7px;color:#fff;line-height:1.05;';
cg.append(el('b', '', 'L'), el('span', isHot ? 'hot' : '', cd.temp + '°'));
board.append(cg);
});
(sim.portDetails || Array.of()).forEach(pd => {
  const pg = el('div');
  const isHot = pd.temp >= 85;
  pg.style.cssText = 'position:absolute;left:' + (6 + (pd.x - ox + m) * step) + 'px;top:' + (6 + (pd.y - oy + m) * step) + 'px;width:' + (pd.w * step - 2) + 'px;height:' + (pd.h * step - 2) + 'px;border:1.5px dashed ' + (isHot ? '#ef4444' : '#38bdf8') + ';background:' + (state.heatmapMode ? heatCol(pd.temp, 0.58) : 'rgba(56,189,248,0.14)') + ';border-radius:3px;pointer-events:none;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:7px;color:#fff;line-height:1.05;text-align:center;';
  pg.append(el('b', '', pd.tag), el('span', isHot ? 'hot' : '', pd.temp + '°'));
  board.append(pg);
});
const blockInPipe = () => state.coolTool === 'pipe';
// 1. Воздуховоды
(state.coolDucts || Array.of()).forEach(dct => {
const box = el('div');
box.style.cssText = 'position:absolute;left:' + (6 + dct.x * step) + 'px;top:' + (6 + dct.y * step) + 'px;width:' + (dct.w * step - 2) + 'px;height:' + (dct.h * step - 2) + 'px;background:rgba(56,189,248,0.08);border:2px dashed #38bdf8;border-radius:6px;z-index:8;display:flex;align-items:flex-start;justify-content:flex-end;padding:2px 4px;font-size:8px;color:#7dd3fc;';
if (blockInPipe()) box.style.pointerEvents = 'none';
box.textContent = 'Воздуховод ' + dct.w + '×' + dct.h;
if (state.selectedCoolItem && state.selectedCoolItem.kind === 'duct' && state.selectedCoolItem.id === dct.id) box.style.outline = '2px solid #fff';
box.onclick = e => { e.stopPropagation(); state.selectedCoolItem = { kind: 'duct', id: dct.id }; render(); };
box.oncontextmenu = e => { e.preventDefault(); state.coolDucts = state.coolDucts.filter(i => i.id !== dct.id); render(); };
makeDraggable(box, dct, dct.w, dct.h, gridW, gridH, step, () => true, (nx, ny) => { dct.x = nx; dct.y = ny; });
board.append(box);
});
// 2. Пластины (Ультрабук / VRAM / VRM)
(state.coolSpreaders || Array.of()).forEach(sp => {
const box = el('div');
const isCu = sp.mat === 'copper';
const padShort = sp.pad === 'none' ? 'БЕЗ ПРОКЛ.' : sp.pad === 'pad6' ? 'Прокл. 6W' : sp.pad === 'pad12' ? 'Прокл. 12W' : 'Жидк. прокл.';
box.style.cssText = 'position:absolute;left:' + (6 + sp.x * step) + 'px;top:' + (6 + sp.y * step) + 'px;width:' + (sp.w * step - 2) + 'px;height:' + (sp.h * step - 2) + 'px;background:' + (isCu ? 'rgba(194,65,12,0.34)' : 'rgba(148,163,184,0.28)') + ';border:2px solid ' + (sp.pad === 'none' ? '#ef4444' : '#94a3b8') + ';border-radius:5px;z-index:10;display:flex;align-items:flex-end;padding:2px 4px;font-size:8px;color:#fff;';
if (blockInPipe()) box.style.pointerEvents = 'none';
box.textContent = (isCu ? 'Медь ' : 'Алюм. ') + sp.w + '×' + sp.h + ' • ' + padShort;
if (state.selectedCoolItem && state.selectedCoolItem.kind === 'spreader' && state.selectedCoolItem.id === sp.id) box.style.outline = '2px solid #fff';
box.onclick = e => { e.stopPropagation(); state.selectedCoolItem = { kind: 'spreader', id: sp.id }; state.rightDrawerClosed = false; render(); };
box.oncontextmenu = e => { e.preventDefault(); state.coolSpreaders = state.coolSpreaders.filter(i => i.id !== sp.id); render(); };
makeDraggable(box, sp, sp.w, sp.h, gridW, gridH, step, () => true, (nx, ny) => { sp.x = nx; sp.y = ny; });
board.append(box);
});
// 2.5. Векторная испарительная камера (Vapor Chamber)
if (state.vcPolygon && state.vcPolygon.length >= 3) {
  const isVcEdit = state.coolTool === 'vc';
  const vcCanvas = el('canvas');
  vcCanvas.width = gridW * step;
  vcCanvas.height = gridH * step;
  vcCanvas.style.cssText = 'position:absolute;left:6px;top:6px;display:block;pointer-events:' + (isVcEdit ? 'auto' : 'none') + ';z-index:' + (isVcEdit ? '29' : '11') + ';';
  const vctx = vcCanvas.getContext('2d');

  const drawVcPoly = () => {
    vctx.clearRect(0, 0, vcCanvas.width, vcCanvas.height);
    const smooth = samplePolygonPoints(state.vcPolygon);
    if (smooth.length >= 3) {
      vctx.beginPath();
      vctx.moveTo(smooth[0].x * step, smooth[0].y * step);
      for (let i = 1; i < smooth.length; i++) vctx.lineTo(smooth[i].x * step, smooth[i].y * step);
      vctx.closePath();

      vctx.fillStyle = sim.isVcDryOut
        ? 'rgba(239, 68, 68, 0.34)'
        : (state.heatmapMode ? heatCol(sim.maxPkgTemp || 50, 0.42) : 'rgba(20, 184, 166, 0.28)');
      vctx.fill();

      vctx.strokeStyle = sim.isVcDryOut ? '#ef4444' : (isVcEdit ? '#2dd4bf' : '#14b8a6');
      vctx.lineWidth = isVcEdit ? 2.5 : 2;
      vctx.stroke();

      vctx.fillStyle = '#ccfbf1';
      vctx.font = 'bold 10px sans-serif';
      vctx.fillText('VC ' + (state.vcZ || 3.0) + 'мм' + (sim.isVcDryOut ? ' [DRY-OUT!]' : ''), smooth[0].x * step + 6, smooth[0].y * step + 14);
    }

    if (isVcEdit) {
      state.vcPolygon.forEach((pt, idx) => {
        const cx = pt.x * step, cy = pt.y * step;
        const isSel = idx === state.selectedVcVertIdx;
        vctx.beginPath();
        vctx.arc(cx, cy, isSel ? 7.5 : 6, 0, Math.PI * 2);
        vctx.fillStyle = isSel ? '#fbbf24' : '#2dd4bf';
        vctx.fill();
        vctx.lineWidth = 2;
        vctx.strokeStyle = '#ffffff';
        vctx.stroke();
      });
    }
  };

  drawVcPoly();

  if (isVcEdit) {
    vcCanvas.onmousedown = e => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const rect = vcCanvas.getBoundingClientRect();
      const zoom = state.zoom || 1;
      const gx = ((e.clientX - rect.left) / zoom) / step;
      const gy = ((e.clientY - rect.top) / zoom) / step;
      const hit = state.vcPolygon.findIndex(pt => Math.hypot(pt.x - gx, pt.y - gy) < 1.3);
      if (hit === -1) return;

      state.selectedVcVertIdx = hit;
      drawVcPoly();

      const onMove = mv => {
        state.vcPolygon[hit].x = Math.max(0, Math.min(gridW, Math.round((((mv.clientX - rect.left) / zoom) / step) * 2) / 2));
        state.vcPolygon[hit].y = Math.max(0, Math.min(gridH, Math.round((((mv.clientY - rect.top) / zoom) / step) * 2) / 2));
        drawVcPoly();
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        render();
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    };

    vcCanvas.oncontextmenu = e => {
      e.preventDefault();
      const rect = vcCanvas.getBoundingClientRect();
      const zoom = state.zoom || 1;
      const gx = ((e.clientX - rect.left) / zoom) / step;
      const gy = ((e.clientY - rect.top) / zoom) / step;

      const hitV = state.vcPolygon.findIndex(pt => Math.hypot(pt.x - gx, pt.y - gy) < 1.3);
      if (hitV !== -1 && state.vcPolygon.length > 3) {
        state.vcPolygon.splice(hitV, 1);
        state.selectedVcVertIdx = -1;
        render();
        return;
      }

      const n = state.vcPolygon.length;
      let bestEdge = -1, bestDist = 1.4;
      for (let i = 0; i < n; i++) {
        const a = state.vcPolygon[i], b = state.vcPolygon[(i + 1) % n];
        const d = distToSegment(gx, gy, a.x, a.y, b.x, b.y);
        if (d < bestDist) { bestDist = d; bestEdge = i; }
      }
      if (bestEdge !== -1) {
        state.vcPolygon.splice(bestEdge + 1, 0, { x: Math.round(gx * 2) / 2, y: Math.round(gy * 2) / 2, curve: 0 });
        state.selectedVcVertIdx = bestEdge + 1;
        render();
      }
    };
  }

  board.append(vcCanvas);
}
// 3. Медные пятки (Coldplates)
(state.coolPlates || Array.of()).forEach(pl => {
const box = el('div');
box.style.cssText = 'position:absolute;left:' + (6 + pl.x * step) + 'px;top:' + (6 + pl.y * step) + 'px;width:' + (pl.w * step - 2) + 'px;height:' + (pl.h * step - 2) + 'px;background:rgba(217,119,6,0.36);border:2px solid #f59e0b;border-radius:6px;z-index:12;display:flex;align-items:flex-end;padding:3px;font-size:9px;color:#fde68a;font-weight:700;text-shadow:0 1px 2px #000;';
if (blockInPipe()) box.style.pointerEvents = 'none';
box.textContent = 'Медь ' + pl.w + '×' + pl.h + ' (' + pl.tim.toUpperCase() + ')';
if (state.selectedCoolItem && state.selectedCoolItem.kind === 'plate' && state.selectedCoolItem.id === pl.id) box.style.outline = '2px solid #fff';
box.onclick = e => { e.stopPropagation(); state.selectedCoolItem = { kind: 'plate', id: pl.id }; state.rightDrawerClosed = false; render(); };
box.oncontextmenu = e => { e.preventDefault(); state.coolPlates = state.coolPlates.filter(i => i.id !== pl.id); render(); };
makeDraggable(box, pl, pl.w, pl.h, gridW, gridH, step, () => true, (nx, ny) => { pl.x = nx; pl.y = ny; });
board.append(box);
});
// 4. Радиаторы (Fin Stacks)
(state.coolRads || Array.of()).forEach((rad, idx) => {
const rData = radList[idx] || { t: 35 };
const rOut = perf.radOutputs.find(o => o.id === rad.id);
const fillPct = perf.radPipeFillPct.get(rad.id) || 0;
const box = el('div');
const deg = rad.h > rad.w ? '0deg' : '90deg';
const stdBg = rad.mat === 'copper'
? 'repeating-linear-gradient(' + deg + ', rgba(180,83,9,0.75) 0px, rgba(180,83,9,0.75) 3px, rgba(120,53,15,0.4) 3px, rgba(120,53,15,0.4) 6px)'
: 'repeating-linear-gradient(' + deg + ', rgba(148,163,184,0.65) 0px, rgba(148,163,184,0.65) 3px, rgba(71,85,105,0.4) 3px, rgba(71,85,105,0.4) 6px)';
box.style.cssText = 'position:absolute;left:' + (6 + rad.x * step) + 'px;top:' + (6 + rad.y * step) + 'px;width:' + (rad.w * step - 2) + 'px;height:' + (rad.h * step - 2) + 'px;background:' + (state.heatmapMode ? heatCol(rData.t, 0.78) : stdBg) + ';border:2px solid #cbd5e1;border-radius:5px;z-index:14;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:#fff;text-shadow:0 1px 3px #000;';
if (blockInPipe()) box.style.pointerEvents = 'none';
const sm = el('small', '', state.heatmapMode ? (rData.t + '°C') : ('~' + (rOut ? rOut.watts : 0) + ' Вт (Контакт: ' + fillPct + '%)'));
if (!state.heatmapMode) sm.style.color = fillPct < 60 ? '#fca5a5' : '#86efac';
box.append(el('span', '', (rad.mat === 'copper' ? 'Медь' : 'Алюм.') + ' ' + rad.fpi + ' FPI'), sm);
if (state.selectedCoolItem && state.selectedCoolItem.kind === 'rad' && state.selectedCoolItem.id === rad.id) box.style.outline = '2px solid #fff';
box.onclick = e => { e.stopPropagation(); state.selectedCoolItem = { kind: 'rad', id: rad.id }; state.rightDrawerClosed = false; render(); };
box.oncontextmenu = e => { e.preventDefault(); state.coolRads = state.coolRads.filter(i => i.id !== rad.id); render(); };
makeDraggable(box, rad, rad.w, rad.h, gridW, gridH, step, () => true, (nx, ny) => { rad.x = nx; rad.y = ny; });
board.append(box);
});
const SVG_NS = 'http://www.' + 'w3.org/2000/svg';
const pipesSvg = document.createElementNS(SVG_NS, 'svg');
pipesSvg.setAttribute('width', String(gridW * step + 12));
pipesSvg.setAttribute('height', String(gridH * step + 12));
pipesSvg.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:16;overflow:visible;';
board.append(pipesSvg);

const drawPipe = (pts, dia, isDraft, pipeId) => {
  if (!pts || pts.length === 0) return;
  const cellW = PIPE_CELL_W[dia] || 1.6;
  const thickPx = Math.round(cellW * step);
  const st = pipeId ? perf.pipeStats.get(pipeId) : null;
  const hotT = st ? st.pipeHotTemp : 36;
  const isSel = !isDraft && pipeId && state.selectedCoolItem && state.selectedCoolItem.kind === 'pipe' && state.selectedCoolItem.id === pipeId;

  if (pts.length >= 2) {
    const cPts = pts.map(p => ({ x: 6 + (p.x + 0.5) * step, y: 6 + (p.y + 0.5) * step }));
    let d = 'M ' + cPts[0].x + ' ' + cPts[0].y;
    if (cPts.length === 2) {
      d += ' L ' + cPts[1].x + ' ' + cPts[1].y;
    } else {
      for (let i = 1; i < cPts.length - 1; i++) {
        const mx = (cPts[i].x + cPts[i + 1].x) / 2;
        const my = (cPts[i].y + cPts[i + 1].y) / 2;
        d += ' Q ' + cPts[i].x + ' ' + cPts[i].y + ' ' + mx + ' ' + my;
      }
      const last = cPts[cPts.length - 1];
      d += ' L ' + last.x + ' ' + last.y;
    }

    const strokeCol = isDraft ? 'rgba(56,189,248,0.75)' : (state.heatmapMode ? heatCol(hotT, 0.94) : '#ea580c');
    const borderPath = document.createElementNS(SVG_NS, 'path');
    borderPath.setAttribute('d', d);
    borderPath.setAttribute('fill', 'none');
    borderPath.setAttribute('stroke', isSel ? '#ffffff' : 'rgba(255,255,255,0.35)');
    borderPath.setAttribute('stroke-width', String(thickPx + 2));
    borderPath.setAttribute('stroke-linecap', 'round');
    borderPath.setAttribute('stroke-linejoin', 'round');

    const mainPath = document.createElementNS(SVG_NS, 'path');
    mainPath.setAttribute('d', d);
    mainPath.setAttribute('fill', 'none');
    mainPath.setAttribute('stroke', strokeCol);
    mainPath.setAttribute('stroke-width', String(thickPx));
    mainPath.setAttribute('stroke-linecap', 'round');
    mainPath.setAttribute('stroke-linejoin', 'round');

    if (!isDraft && pipeId && st) {
      mainPath.style.pointerEvents = 'stroke';
      mainPath.style.cursor = 'pointer';
      mainPath.onclick = e => { e.stopPropagation(); state.selectedCoolItem = { kind: 'pipe', id: pipeId }; state.rightDrawerClosed = false; render(); };
      mainPath.oncontextmenu = e => { e.preventDefault(); state.coolPipes = state.coolPipes.filter(p => p.id !== pipeId); render(); };
    }

    pipesSvg.append(borderPath, mainPath);
  }

  pts.forEach(pt => {
    const cx = 6 + (pt.x + 0.5) * step, cy = 6 + (pt.y + 0.5) * step;
    if (!isDraft) {
      const handle = el('div');
      handle.style.cssText = 'position:absolute;left:' + (cx - 6) + 'px;top:' + (cy - 6) + 'px;width:12px;height:12px;border-radius:50%;background:#fff;border:2px solid #ea580c;z-index:28;box-shadow:0 1px 4px #000;';
      handle.title = 'Потяните узел изгиба трубки мышью';
      makeDraggable(handle, pt, 1, 1, gridW, gridH, step, () => true, (nx, ny) => { pt.x = nx; pt.y = ny; });
      board.append(handle);
    }
  });
};

(state.coolPipes || Array.of()).forEach(hp => drawPipe(hp.pts, hp.dia, false, hp.id));
if (state.activePipePts.length > 0) drawPipe(state.activePipePts, state.pipeDia, true, null);
// 6. Одно- и двухвыхлопные турбины / вентиляторы
const drawNozzle = (fan, dir) => {
const noz = fan.nozzle ?? 2;
if ((fan.ftype || 'blower') !== 'blower' || noz <= 0) return;
let sx = fan.x, sy = fan.y, sw = Math.max(2, Math.round(fan.w * 0.65)), sh = Math.max(2, Math.round(fan.h * 0.65));
if (dir === 'up') { sx = fan.x + Math.floor((fan.w - sw) / 2); sy = Math.max(0, fan.y - noz); sh = fan.y - sy; }
else if (dir === 'down') { sx = fan.x + Math.floor((fan.w - sw) / 2); sy = fan.y + fan.h; sh = Math.min(gridH - sy, noz); }
else if (dir === 'left') { sy = fan.y + Math.floor((fan.h - sh) / 2); sx = Math.max(0, fan.x - noz); sw = fan.x - sx; }
else if (dir === 'right') { sy = fan.y + Math.floor((fan.h - sh) / 2); sx = fan.x + fan.w; sw = Math.min(gridW - sx, noz); }
if (sw > 0 && sh > 0) {
const shroud = el('div');
shroud.style.cssText = 'position:absolute;left:' + (6 + sx * step) + 'px;top:' + (6 + sy * step) + 'px;width:' + (sw * step - 2) + 'px;height:' + (sh * step - 2) + 'px;background:rgba(14,165,233,0.22);border:1.5px solid #38bdf8;border-radius:4px;pointer-events:none;z-index:19;';
board.append(shroud);
}
};
(state.coolFans || Array.of()).forEach(fan => {
const isBlower = (fan.ftype || 'blower') === 'blower';
const d1 = fan.dir || 'up';
const d2 = fan.dir2 || 'none';
drawNozzle(fan, d1);
if (d2 !== 'none' && d2 !== d1) drawNozzle(fan, d2);
const fBox = el('div');
fBox.style.cssText = 'position:absolute;left:' + (6 + fan.x * step) + 'px;top:' + (6 + fan.y * step) + 'px;width:' + (fan.w * step - 2) + 'px;height:' + (fan.h * step - 2) + 'px;border-radius:' + (isBlower ? '28%' : '50%') + ';background:radial-gradient(circle, #1e293b 22%, rgba(15,23,42,0.85) 25%, rgba(56,189,248,0.25) 95%);border:2px solid #38bdf8;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:#e0f2fe;text-align:center;';
if (blockInPipe()) fBox.style.pointerEvents = 'none';
  const dirLbl = d2 !== 'none' && d2 !== d1 ? (DIR_LABELS[d1].split(' ').at(0) + '+' + DIR_LABELS[d2].split(' ').at(0)) : DIR_LABELS[d1];
  const shownRpm = fan.liveRpmPct !== undefined ? fan.liveRpmPct : fan.rpmPct;
  fBox.append(el('span', '', (isBlower ? 'Улитка ' : 'Кулер ') + dirLbl), el('small', '', shownRpm + '% об.' + (state.fanCurveEnabled ? ' (Авто)' : '')));
if (state.selectedCoolItem && state.selectedCoolItem.kind === 'fan' && state.selectedCoolItem.id === fan.id) fBox.style.outline = '2px solid #fff';
fBox.onclick = e => {
  e.stopPropagation();
  state.selectedCoolItem = { kind: 'fan', id: fan.id };
  state.rightDrawerClosed = false;
  if (e.shiftKey) {
    const idx = DIRS.indexOf(fan.dir || 'up');
    fan.dir = DIRS[(idx + 1) % DIRS.length];
  } else {
    fan.rpmPct = fan.rpmPct >= 100 ? 40 : fan.rpmPct + 15;
  }
  render();
};
fBox.oncontextmenu = e => { e.preventDefault(); state.coolFans = state.coolFans.filter(i => i.id !== fan.id); render(); };
makeDraggable(fBox, fan, fan.w, fan.h, gridW, gridH, step, () => true, (nx, ny) => { fan.x = nx; fan.y = ny; });
board.append(fBox);
});
// Линии воздушных потоков
(sim.aero && sim.aero.flowPaths ? sim.aero.flowPaths : Array.of()).forEach(pts => {
for (let i = 1; i < pts.length; i++) {
const x1 = 6 + (pts[i - 1].x + 0.5) * step, y1 = 6 + (pts[i - 1].y + 0.5) * step;
const x2 = 6 + (pts[i].x + 0.5) * step, y2 = 6 + (pts[i].y + 0.5) * step;
const len = Math.hypot(x2 - x1, y2 - y1);
const ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
const col = pts[i].isExhaust ? heatCol(pts[i].temp, 0.8) : 'rgba(56, 189, 248, 0.55)';
const streak = el('div');
streak.style.cssText = 'position:absolute;left:' + x1 + 'px;top:' + y1 + 'px;width:' + len + 'px;height:2px;background:' + col + ';transform-origin:0 50%;transform:rotate(' + ang + 'deg);pointer-events:none;z-index:22;';
board.append(streak);
}
});
if (state.heatmapMode) appendHeatLegend(board);
wrap.append(board);
}
/* === УНИВЕРСАЛЬНЫЙ DRAG & DROP И ШКАЛА ТЕПЛОВИЗОРА === */
function makeDraggable(domEl, obj, w, h, maxW, maxH, step, canDropFn, onCommitFn, snapStep) {
if (!domEl || !obj) return;
domEl.style.cursor = 'grab';
domEl.onmousedown = e => {
if (e.button !== 0) return;
e.stopPropagation();
const sx = e.clientX, sy = e.clientY;
const ox = obj.x, oy = obj.y;
let moved = false, nx = ox, ny = oy;
domEl.style.cursor = 'grabbing';
domEl.style.zIndex = '95';
domEl.style.opacity = '0.88';
const onMove = mv => {
const dx = (mv.clientX - sx) / (state.zoom || 1);
const dy = (mv.clientY - sy) / (state.zoom || 1);
if (!moved && Math.hypot(dx, dy) < 7) return;
moved = true;
const snap = snapStep || 1;
nx = roundMm(Math.max(0, Math.min(maxW - w, Math.round((ox + dx / step) / snap) * snap)));
ny = roundMm(Math.max(0, Math.min(maxH - h, Math.round((oy + dy / step) / snap) * snap)));
domEl.style.left = (6 + nx * step) + 'px';
domEl.style.top = (6 + ny * step) + 'px';
domEl.style.outline = canDropFn(nx, ny) ? '2px solid #10b981' : '2px solid #ef4444';
};
const onUp = () => {
window.removeEventListener('mousemove', onMove);
window.removeEventListener('mouseup', onUp);
domEl.style.cursor = 'grab';
domEl.style.opacity = '1';
domEl.style.outline = '';
if (moved) {
domEl.addEventListener('click', ev => ev.stopPropagation(), { capture: true, once: true });
if (canDropFn(nx, ny)) onCommitFn(nx, ny);
render();
}
};
window.addEventListener('mousemove', onMove);
window.addEventListener('mouseup', onUp);
};
}
function appendHeatLegend(board) {
const legend = el('div');
legend.style.cssText = 'position:absolute;bottom:-24px;left:0;right:0;display:flex;align-items:center;justify-content:center;gap:8px;font-size:11px;color:var(--muted);pointer-events:none;';
const bar = el('div');
bar.style.cssText = 'width:160px;height:8px;border-radius:4px;background:linear-gradient(90deg, hsl(235,88%,48%), hsl(160,88%,48%), hsl(50,88%,48%), hsl(0,88%,48%));';
legend.append(document.createTextNode('35°C'), bar, document.createTextNode('95°C+'));
board.append(legend);
}
/* === ПРАВАЯ ПАНЕЛЬ ИНСПЕКТОРА И НИЖНЯЯ СВОДКА === */

function renderRightPanel(sim) {
  const p = document.getElementById('rightPanel');
  p.replaceChildren();
    if (state.level === 1 || state.level === 2) {
    renderFloatingDrawer('right', '', [], false, true, () => {}, () => {});
  }
    delete p.append;
  const inspDrawerNodes = [];
  let _routeToRightDrawer = (state.level === 0 || state.level === -1);
  const origRAppend = p.append.bind(p);
    p.append = (...nodes) => {
    nodes.forEach(n => {
      const txt = n && n.textContent ? n.textContent : '';
      if (n && n.classList && n.classList.contains('sec-title') && (
        txt.includes('Сводка платы') || txt.includes('Экономика кремния') ||
        txt.includes('Телеметрия системы') || txt.includes('Состояние и износ') ||
        txt.includes('Диагностика сборки') || txt.includes('Теплопакет чиплета')
      )) {
        _routeToRightDrawer = false;
      }
      if (_routeToRightDrawer) inspDrawerNodes.push(n);
      else origRAppend(n);
    });
  };
  if (state.level === 2) {
    const c = getActiveChiplet();
    const cst = c && sim.chipletStats ? sim.chipletStats.get(c.id) : null;
    const b = c ? c.blocks.find(x => x.id === state.selectedBlockId) : null;

if (b && c) {
  const def = getProp(BLOCK_DEFS, b.type) || BLOCK_DEFS.pcore;
  const bAreaMm2 = typeof getBlockAreaMm2 === 'function' ? getBlockAreaMm2(b) : (b.w * b.h);
  p.append(el('div', 'sec-title', 'Свойства: ' + def.name + ' (' + bAreaMm2 + ' мм²)'));

  const sActive = getActiveSocket();
  const srActive = sActive ? sim.socketResults.get(sActive.id) : null;
  const cstActive = srActive && srActive.chipletStats ? srActive.chipletStats.get(c.id) : null;
  const brNow = cstActive && cstActive.blocks ? cstActive.blocks.get(b.id) : null;
  if (brNow) {
    const hwBox = el('div', 'group');
    hwBox.style.cssText = 'background:#09111a;border-color:#0284c7;padding:6px 8px;';
    const addHw = (k, v, cls) => { const r = el('div', 'row'); r.append(el('span', '', k), el('b', cls || '', v)); hwBox.append(r); };
    if (brNow.freq) addHw('Частота (Clock):', brNow.freq + (b.type === 'gpu' ? ' МГц' : ' ГГц'), 'ok');
    if (brNow.vid)  addHw('Напряжение (VID):', brNow.vid + ' В', 'ok');
    addHw('Мощность (Power):', (brNow.p || 0) + ' Вт');
    addHw('Температура:', (brNow.temp || 35) + ' °C', (brNow.temp || 35) >= 90 ? 'hot' : (brNow.temp || 35) >= 80 ? 'warn' : 'ok');
    p.append(hwBox);
  }

  const g = el('div', 'group');

    // Точные координаты X / Y в мм (шаг 0.1 мм)
    addSlider(g, 'Позиция X (мм)', 0, Math.max(0, roundMm(c.w - b.w)), 0.1, b.x, v => {
      const nv = roundMm(v);
      if (isBlockInsideChiplet(b, c, nv, b.y) && !c.blocks.some(o => o.id !== b.id && blocksOverlapShape(b, o, nv, b.y))) {
        b.x = nv; render();
      }
    });
    addSlider(g, 'Позиция Y (мм)', 0, Math.max(0, roundMm(c.h - b.h)), 0.1, b.y, v => {
      const nv = roundMm(v);
      if (isBlockInsideChiplet(b, c, b.x, nv) && !c.blocks.some(o => o.id !== b.id && blocksOverlapShape(b, o, b.x, nv))) {
        b.y = nv; render();
      }
    });

    // Для растягиваемых блоков (def.scalable) — габариты в мм (шаг 0.1 мм) и пресеты форм L / Г / Вырез
    if (def.scalable) {
      const resizeScalable = (dim, val) => {
        const oldVal = b[dim];
        const oldShape = b.shape ? JSON.parse(JSON.stringify(b.shape)) : null;
        b[dim] = roundMm(val);
        if (b.shapePreset && b.shapePreset !== 'rect') {
          b.shape = buildBlockShapePreset(b.shapePreset, b.w, b.h);
        }
        if (!isBlockInsideChiplet(b, c) || c.blocks.some(o => o.id !== b.id && blocksOverlapShape(b, o))) {
          b[dim] = oldVal;
          b.shape = oldShape;
          return;
        }
        render();
      };
      addSlider(g, 'Ширина габарита W (мм)', 0.5, c.w, 0.1, b.w, v => resizeScalable('w', v));
      addSlider(g, 'Высота габарита H (мм)', 0.5, c.h, 0.1, b.h, v => resizeScalable('h', v));

      const shapeRow = el('div', 'row');
      shapeRow.style.gap = '4px';
      [
        { k: 'rect', t: '▭ Прям.' },
        { k: 'l_shape', t: '┗ L-форма' },
        { k: 'g_shape', t: '┏ Г-форма' },
        { k: 'notch', t: '⊔ Вырез' }
      ].forEach(sp => {
        const sb = el('button', (b.shapePreset || 'rect') === sp.k ? 'primary' : '', sp.t);
        sb.style.cssText = 'flex:1;padding:3px 4px;font-size:10px;';
        sb.onclick = () => {
          const oldShape = b.shape;
          const oldPreset = b.shapePreset;
          b.shapePreset = sp.k;
          b.shape = buildBlockShapePreset(sp.k, b.w, b.h);
          if (!isBlockInsideChiplet(b, c) || c.blocks.some(o => o.id !== b.id && blocksOverlapShape(b, o))) {
            b.shape = oldShape;
            b.shapePreset = oldPreset;
            if (typeof showToast === 'function') showToast('⚠ Эта форма пересекается с соседним блоком');
            return;
          }
          render();
        };
        shapeRow.append(sb);
      });
      g.append(shapeRow);
    }

    if (b.type === 'pcore' || b.type === 'ecore') {
      addSlider(g, 'Базовая частота (ГГц)', 1.5, 5.0, 0.1, b.base, v => { b.base = v; render(); });
      addSlider(g, 'Boost частота (ГГц)', 2.5, 6.8, 0.1, b.boost, v => { b.boost = v; render(); });
      addSlider(g, 'Андервольтинг (мВ)', -120, 50, 5, b.uv || 0, v => { b.uv = v; render(); });
      if (!state.noviceMode) {
        addSlider(g, 'Кэш L1 ядра (КБ)', 32, 256, 16, b.l1 || (b.type === 'pcore' ? 96 : 64), v => { b.l1 = v; render(); });
        addSlider(g, 'Кэш L2 ядра (КБ)', 256, 4096, 256, b.l2 || 1024, v => { b.l2 = v; render(); });
      }
    } else if (b.type === 'lp_ecore') {
      addSlider(g, 'Частота фонового LP-E (ГГц)', 1.2, 3.0, 0.1, b.base || 2.2, v => { b.base = v; render(); });
      g.append(el('small', 'muted', 'LP-E ядро берёт на себя фон в Idle и усыпляет P/E-ядра для экономии батареи.'));
} else if (b.type === 'gpu') {
  const dMult = (getActiveSocket()?.role === 'gpu') ? 2.30 : 1.0;
  const aluNow = Math.round(128 * (bAreaMm2 / 6) * dMult);
      const rAlu = el('div', 'row');
      rAlu.append(el('span', '', 'Шейдерных ядер в блоке:'), el('b', 'ok', aluNow + ' ALU'));
      g.append(rAlu);
      addSlider(g, 'Базовая частота (МГц)', 800, 2600, 15, b.base, v => { b.base = v; render(); });
      addSlider(g, 'Boost частота (МГц)', 1200, 3500, 15, b.boost, v => { b.boost = v; render(); });
      addSlider(g, 'Андервольтинг (мВ)', -120, 50, 5, b.uv || 0, v => { b.uv = v; render(); });
      if (!state.noviceMode) {
        addSlider(g, 'Кэш L1 кластера (КБ)', 32, 512, 32, b.l1 || 128, v => { b.l1 = v; render(); });
        addSlider(g, 'Кэш L2 кластера (КБ)', 1024, 16384, 1024, b.l2 || 4096, v => { b.l2 = v; render(); });
      }
} else if (b.type === 'rt' || b.type === 'npu') {
  const rStat = el('div', 'row');
  if (b.type === 'rt') rStat.append(el('span', '', 'Блоков трассировки:'), el('b', 'ok', Math.max(1, Math.round(bAreaMm2 * 4.8)) + ' RT'));
  else rStat.append(el('span', '', 'ИИ-производительность:'), el('b', 'ok', Math.round(bAreaMm2 * 8) + ' TOPS'));
  g.append(rStat);
} else if (b.type === 'mem') {
  const maxB = Math.max(64, Math.floor(bAreaMm2 / 1.5) * 64);
  addSlider(g, 'Ширина шины PHY (bit)', 64, Math.min(1024, maxB), 64, Math.min(maxB, b.busBits || 128), v => { b.busBits = v; render(); });
  g.append(el('small', 'muted', 'Макс. ширина шины для площади ' + bAreaMm2 + ' мм²: ' + Math.min(1024, maxB) + '-bit.'));
} else if (b.type === 'io') {
  const maxL = Math.max(8, Math.floor(bAreaMm2 / 0.4) * 4);
  addSlider(g, 'Линий PCIe 5.0 (x)', 4, Math.min(128, maxL), 4, Math.min(maxL, b.pcieLanes || 20), v => { b.pcieLanes = v; render(); });
  g.append(el('small', 'muted', 'Макс. линий PCIe для площади ' + bAreaMm2 + ' мм²: x' + Math.min(128, maxL) + '.'));

    } else if (b.type === 'l3') {
      addSlider(g, 'Базовый объем L3 (МБ)', 4, 128, 2, b.cap || 32, v => { b.cap = v; render(); });
      const rVc = el('div', 'row');
      const chk = el('input'); chk.type = 'checkbox'; chk.checked = !!b.vcache;
      chk.onchange = () => { b.vcache = chk.checked; render(); };
      rVc.append(el('span', '', '3D V-Cache стек (+64 МБ):'), chk);
      g.append(rVc);
    } else if (b.type === 'l4') {
      addSlider(g, 'Объём Infinity Cache (МБ)', 16, 128, 16, b.cap || 32, v => { b.cap = v; render(); });
g.append(el('small', 'muted', 'Буфер L4 повышает Hit Rate и виртуальную пропускную способность памяти.'));
} else if (b.type === 'imc') {
addSelect(g, 'Число каналов памяти:', [
{ v: 1, t: '1 канал (Single Channel)' },
{ v: 2, t: '2 канала (Dual Channel)' },
{ v: 4, t: '4 канала (Quad Channel)' }
], b.channels || 2, v => { b.channels = +v; render(); });
addSlider(g, 'Макс. частота контроллера (МТ/с)', 3200, 9600, 400, b.imcFreq || 6400, v => { b.imcFreq = v; render(); });
} else if (b.type === 'codec') {
  addSelect(g, 'Медиа-движки (Xe Media):', [
    { v: 1, t: '1× Media Engine (AV1 / HEVC)' },
    { v: 2, t: '2× Dual Media Engine (Стриминг + Рендер)' }
  ], b.engines || 1, v => { b.engines = +v; render(); });
g.append(el('small', 'muted', 'Аппаратный декодер AV1 / HEVC / H.264 — разгружает GPU при видео и стриминге.'));
} else if (b.type === 'display') {
addSelect(g, 'Поддержка мониторов:', [
{ v: 2, t: 'До 2 экранов (4K 120Hz)' },
{ v: 3, t: 'До 3 экранов (4K 144Hz)' },
{ v: 4, t: 'До 4 экранов (8K / 4K 240Hz)' }
], b.screens || 3, v => { b.screens = +v; render(); });
} else if (b.type === 'hbm') {
addSelect(g, 'Объём 3D-стека HBM3e:', [
{ v: 8, t: '8 ГБ HBM3e (1024-bit)' },
{ v: 16, t: '16 ГБ HBM3e (1024-bit)' },
{ v: 24, t: '24 ГБ HBM3e (1024-bit)' },
{ v: 32, t: '32 ГБ HBM3e (1024-bit)' }
], b.capGB || 16, v => { b.capGB = +v; render(); });
} else {
g.append(el('small', 'muted', 'Мост TSV вертикально отводит тепло от соседних ядер к медной крышке.'));
}
            const rotBtn = el('button', '', '↻ Повернуть блок (R)');
rotBtn.onclick = () => {
  const oldW = b.w, oldH = b.h;
  const oldShape = b.shape ? JSON.parse(JSON.stringify(b.shape)) : null;
  b.w = oldH;
  b.h = oldW;
  if (Array.isArray(b.shape)) {
    b.shape = b.shape.map(pt => ({
      x: roundMm(oldH - (pt.y + pt.h)),
      y: roundMm(pt.x),
      w: roundMm(pt.h),
      h: roundMm(pt.w)
    }));
  }
  if (isBlockInsideChiplet(b, c) && !c.blocks.some(o => o.id !== b.id && blocksOverlapShape(b, o))) {
    render();
  } else {
    b.w = oldW;
    b.h = oldH;
    b.shape = oldShape;
    alert('Недостаточно свободного места для поворота блока на 90°.');
  }
};
      g.append(rotBtn);
      const dupBtn = el('button', 'primary', '⧉ Копировать блок (Ctrl + D)');
      dupBtn.onclick = duplicateSelected;
      g.append(dupBtn);
      const delBtn = el('button', 'danger', 'Удалить блок');
      delBtn.onclick = () => { c.blocks = c.blocks.filter(x => x.id !== b.id); state.selectedBlockId = null; render(); };
      g.append(delBtn);
      p.append(g);
    } else {
      p.append(el('div', 'sec-title', 'Инспектор блока'), el('div', 'group', 'Кликните на любой блок на кристалле для тонкой настройки частот, размеров и вольтажа.'));
    }

    if (c) {
      p.append(el('div', 'sec-title', 'Теплопакет чиплета ' + c.name));
      const g2 = el('div', 'group');
      const rChk = el('div', 'row');
      const chk = el('input'); chk.type = 'checkbox'; chk.checked = !!c.plEnabled;
      chk.onchange = () => { c.plEnabled = chk.checked; render(); };
      rChk.append(el('span', '', 'Ограничить PL чиплета:'), chk);
      g2.append(rChk);

      if (c.plEnabled) {
        addSlider(g2, 'Лимит PL чиплета (Вт)', 5, 350, 5, c.powerLimit, v => { c.powerLimit = v; render(); });
        if (cst && cst.isPowerLimited) {
          g2.append(el('small', 'warn', 'Упор в PL: -' + cst.throttlePct + '% частоты (' + cst.rawPwr + ' → ' + cst.pwr + ' Вт)'));
        }
      }
      p.append(g2);
    }
    return;
  }

  if (state.level === 1) {
    const s = getActiveSocket();
    const c = getActiveChiplet();
    const cst = c && sim.chipletStats ? sim.chipletStats.get(c.id) : null;
    if (!c || !s) return;

    p.append(el('div', 'sec-title', 'Инспектор чиплета: ' + c.name));
    const g = el('div', 'group');

    const rName = el('div', 'row');
    const inp = el('input'); inp.type = 'text'; inp.value = c.name; inp.style.width = '130px';
    inp.onchange = () => { c.name = inp.value || 'DIE'; render(); };
    rName.append(el('span', '', 'Имя кристалла:'), inp);
    g.append(rName);

const maxChipW = (s.subW || 6) * 5;
const maxChipH = (s.subH || 6) * 5;
const minNeededW = Math.max(2, ...(c.blocks || []).map(b => roundMm((b.x || 0) + (b.w || 1))));
const minNeededH = Math.max(2, ...(c.blocks || []).map(b => roundMm((b.y || 0) + (b.h || 1))));
const resizeChip = (dim, val) => {
  const old = c[dim];
  c[dim] = Math.max(dim === 'w' ? minNeededW : minNeededH, val);
  const cRectMm = { x: c.x, y: c.y, w: c.w, h: c.h };
  if (c.x + c.w > maxChipW || c.y + c.h > maxChipH || s.chiplets.some(o => o.id !== c.id && rectsOverlap(cRectMm, o))) {
    c[dim] = old;
    return;
  }
  render();
};

addSlider(g, 'Ширина кристалла (мм)', 2, maxChipW, 0.5, c.w, v => resizeChip('w', roundMm(v)));
addSlider(g, 'Высота кристалла (мм)', 2, maxChipH, 0.5, c.h, v => resizeChip('h', roundMm(v)));
addSelect(g, 'Техпроцесс (нм):', Object.entries(NODES).map(x => ({ v: x.at(0), t: x.at(1).name })), c.node, v => {
  const newNode = +v;
  const ratio = getNodeSizeScale(newNode) / getNodeSizeScale(c.node);
  c.node = newNode;
  (c.blocks || []).forEach(b => {
    b.x = roundMm(b.x * ratio);
    b.y = roundMm(b.y * ratio);
    b.w = Math.max(0.4, roundMm(b.w * ratio));
    b.h = Math.max(0.4, roundMm(b.h * ratio));
    if (Array.isArray(b.shape)) {
      b.shape = b.shape.map(pt => ({
        x: roundMm(pt.x * ratio),
        y: roundMm(pt.y * ratio),
        w: Math.max(0.2, roundMm(pt.w * ratio)),
        h: Math.max(0.2, roundMm(pt.h * ratio))
      }));
    }
  });
  // Безопасное авторасширение кристалла с проверкой границ и соседей на подложке
  const maxW = (s.subW || 10) * 5, maxH = (s.subH || 10) * 5;
  const needW = Math.min(maxW, Math.max(c.w, ...(c.blocks || []).map(b => roundMm(b.x + b.w))));
  const needH = Math.min(maxH, Math.max(c.h, ...(c.blocks || []).map(b => roundMm(b.y + b.h))));
  const candChip = { x: c.x, y: c.y, w: needW, h: needH };
  if (c.x + needW <= maxW && c.y + needH <= maxH && !s.chiplets.some(o => o.id !== c.id && rectsOverlap(candChip, o))) {
    c.w = needW; c.h = needH;
  }
  render();
});
    addSelect(g, 'Архитектура кристалла:', Array.of(
      { v: 'x86', t: 'x86_64 (Макс. совместимость)' },
      { v: 'arm', t: 'ARM64 (-28% TDP / Энергоэффект.)' }
    ), c.arch || 'x86', v => { c.arch = v; render(); });

    const rPl = el('div', 'row');
    const chk = el('input'); chk.type = 'checkbox'; chk.checked = !!c.plEnabled;
    chk.onchange = () => { c.plEnabled = chk.checked; render(); };
    rPl.append(el('span', '', 'Лимит PL чиплета:'), chk);
    g.append(rPl);

    if (c.plEnabled) {
      addSlider(g, 'Потолок TDP чиплета (Вт)', 5, 350, 5, c.powerLimit, v => { c.powerLimit = v; render(); });
      if (cst && cst.isPowerLimited) {
        g.append(el('small', 'warn', '⚡ Упор в PL ' + c.powerLimit + 'Вт (-' + cst.throttlePct + '% частоты)'));
      }
    }
    const dupChipBtn = el('button', '', '⧉ Копировать чиплет (Ctrl + D)');
    dupChipBtn.onclick = duplicateSelected;
    g.append(dupChipBtn);
    const openBtn = el('button', 'primary', 'Открыть топологию ядра (Ур. 2) →');
    openBtn.onclick = () => { state.level = 2; render(); };
    g.append(openBtn);
    p.append(g);

    p.append(el('div', 'sec-title', 'Экономика кремния (Yield)'));
    const gY = el('div', 'group');
    const rowY = (k, v, cls) => { const r = el('div', 'row'); r.append(el('span', '', k), el('b', cls || '', v)); gY.append(r); };
    rowY('Годность чиплетов (MCM):', sim.avgMcmYield + '%', sim.avgMcmYield >= 80 ? 'ok' : 'warn');
    rowY('Если бы монолит:', sim.monoYield + '%', sim.monoYield >= 70 ? 'ok' : 'hot');
    rowY('Задержка Interconnect:', sim.icLat + ' нс');
    p.append(gY);
    return;
  }

  if (state.level === 0) {
    const s = getActiveSocket();
    const sr = s ? sim.socketResults.get(s.id) : null;
    if (!s) return;

    p.append(el('div', 'sec-title', 'Инспектор сокета: ' + s.name));
    const g = el('div', 'group');

    const rName = el('div', 'row');
    const inp = el('input'); inp.type = 'text'; inp.value = s.name; inp.style.width = '125px';
    inp.onchange = () => { s.name = inp.value || 'SOCK'; render(); };
    rName.append(el('span', '', 'Название сокета:'), inp);
    g.append(rName);

    addSelect(g, 'Роль чипа на плате:', Array.of(
      { v: 'cpu', t: 'Процессор / APU (ОЗУ)' },
      { v: 'gpu', t: 'Дискретная видеокарта (VRAM)' }
    ), s.role, v => { s.role = v; render(); });

    const rLim = el('div', 'row');
    const chk = el('input'); chk.type = 'checkbox'; chk.checked = !!s.sockLimitEnabled;
    chk.onchange = () => { s.sockLimitEnabled = chk.checked; render(); };
    rLim.append(el('span', '', s.role === 'gpu' ? 'Ограничить TGP видеокарты:' : 'Ограничить PL процессора:'), chk);
    g.append(rLim);

if (s.role !== 'gpu') {
  addSelect(g, 'Режим простоя (Idle):', [
    { v: 'background', t: 'Фоновая нагрузка ОС (~3.0 ГГц, 44°C)' },
    { v: 'deep', t: 'Глубокий сон ядер (~0.8 ГГц, 36°C)' }
  ], state.idleMode || 'background', v => { state.idleMode = v; render(); });
}

if (s.sockLimitEnabled) {
  if (s.role === 'gpu') {
    addSlider(g, 'Теплопакет TGP (Вт)', 15, 600, 5, s.sockPowerLimit, v => { s.sockPowerLimit = v; render(); },
      v => 'Что если: лимит ' + v + ' Вт → ~' + Math.round(v / 16) + ' Вт на фазу VRM');
  } else {
    addSlider(g, 'PL1 Длительный (Игры, Вт)', 15, 350, 5, s.pl1 || 55, v => { s.pl1 = v; s.sockPowerLimit = v; render(); });
    addSlider(g, 'PL2 Турбо-буст (Рендер, Вт)', 25, 450, 5, s.pl2 || 105, v => { s.pl2 = v; render(); });
    addSlider(g, 'cTDP Тихий / Idle (Вт)', 10, 120, 2, s.ctdp || 28, v => { s.ctdp = v; render(); });
    g.append(el('small', 'muted', 'Профиль лимитов как у Intel i5-12500H (PL1 55 / PL2 105 / cTDP 28 Вт).'));
  }
  if (sr && sr.activeLimitLabel) {
    g.append(el('small', 'ok', 'Активный лимит: ' + sr.activeLimitLabel + (sr.pUncore ? (' • Uncore / SA: ' + sr.pUncore + ' Вт') : '')));
  }
  if (sr && sr.isPowerLimited) {
    g.append(el('small', 'warn', '⚡ Упор в лимит: -' + sr.throttlePct + '% частоты (было ' + sr.rawPwr + ' Вт)'));
  }
}

    const dupPcbBtn = el('button', '', '⧉ Копировать выбранное на плате (Ctrl + D)');
    dupPcbBtn.onclick = duplicateSelected;
    g.append(dupPcbBtn);
    const inBtn = el('button', 'primary', 'Перейти на подложку чиплетов (Ур. 1) →');
    inBtn.onclick = () => { state.level = 1; render(); };
    g.append(inBtn);
    p.append(g);

    if (state.selectedPcbItem && state.selectedPcbItem.kind === 'ram') {
      const rc = state.ramChips.find(m => m.id === state.selectedPcbItem.id);
      if (rc) {
        const fDef = getProp(RAM_FORMS, rc.form) || RAM_FORMS.lp_bga;
        p.append(el('div', 'sec-title', 'Настройка выбранной памяти'));
        const gSelR = el('div', 'group');

        const capOpts = fDef.gpu
          ? Array.of({ v: 1, t: '1 ГБ' }, { v: 2, t: '2 ГБ' }, { v: 4, t: '4 ГБ' }, { v: 8, t: '8 ГБ' }, { v: 16, t: '16 ГБ' }, { v: 32, t: '32 ГБ' })
          : Array.of({ v: 4, t: '4 ГБ' }, { v: 8, t: '8 ГБ' }, { v: 16, t: '16 ГБ' }, { v: 24, t: '24 ГБ' }, { v: 32, t: '32 ГБ' }, { v: 64, t: '64 ГБ' });

        addSelect(gSelR, 'Объём модуля (ГБ):', capOpts, rc.capGB || fDef.defGB, v => { rc.capGB = +v; render(); });

        const memOpts = Object.entries(MEM_TYPES)
          .filter(x => Boolean(x.at(1).gpuOnly) === Boolean(fDef.gpu))
          .map(x => ({ v: x.at(0), t: x.at(1).name }));
        addSelect(gSelR, 'Тип чипов памяти:', memOpts, rc.memKey, v => { rc.memKey = v; render(); });

        const delR = el('button', 'danger', 'Удалить модуль памяти');
        delR.onclick = () => {
          state.ramChips = state.ramChips.filter(m => m.id !== rc.id);
          state.selectedPcbItem = null;
          render();
        };
        gSelR.append(delR);
        p.append(gSelR);
      }
    }

    if (state.selectedPcbItem && state.selectedPcbItem.kind === 'm2slot') {
      const sl = (state.m2Slots || []).find(x => x.id === state.selectedPcbItem.id);
      if (sl) {
        const installedSsd = (state.ssds || []).find(sd => sd.slotId === sl.id);
        p.append(el('div', 'sec-title', 'Слот M.2 (x' + (sl.lanes || 4) + ')'));
        const gSl = el('div', 'group');

        const dirMap = { 0: '→ Вправо (0°)', 90: '↓ Вниз (90°)', 180: '← Влево (180°)', 270: '↑ Вверх (270°)' };
        const rotBtn = el('button', '', '↻ Повернуть слот: ' + dirMap[sl.rot || 0]);
        rotBtn.onclick = () => {
          const nextRot = ((sl.rot || 0) + 90) % 360;
          const sb = getM2SlotBox({ x: sl.x, y: sl.y, rot: nextRot });
          if (!isPcbRectValid(sb.x, sb.y, sb.w, sb.h)) { alert('Слот не помещается на плату при повороте!'); return; }
          if (installedSsd) {
            const sr = getM2SsdRect({ x: sl.x, y: sl.y, rot: nextRot }, installedSsd.form);
            if (!isPcbRectValid(sr.x, sr.y, sr.w, sr.h)) { alert('Установленный SSD выходит за пределы платы при повороте!'); return; }
          }
          sl.rot = nextRot;
          render();
        };
        gSl.append(rotBtn);

        if (!installedSsd) {
          addSelect(gSl, 'Форм-фактор SSD:', Object.entries(SSD_FORMS).map(x => ({ v: x[0], t: x[1].name })), state.ssdForm || 'm2_2280', v => { state.ssdForm = v; render(); });
          addSelect(gSl, 'Объём накопителя:', [
            { v: 512, t: '512 ГБ' }, { v: 1024, t: '1 ТБ' }, { v: 2048, t: '2 ТБ' }, { v: 4096, t: '4 ТБ' }
          ], state.ssdCapGB || 1024, v => { state.ssdCapGB = +v; render(); });
          addSelect(gSl, 'Поколение PCIe:', [
            { v: 4, t: 'PCIe 4.0 x4' }, { v: 5, t: 'PCIe 5.0 x4' }
          ], state.ssdGen || 5, v => { state.ssdGen = +v; render(); });

          const insBtn = el('button', 'primary', '+ Установить SSD в этот слот');
          insBtn.onclick = () => {
            const formK = state.ssdForm || 'm2_2280';
            const sr = getM2SsdRect(sl, formK);
            if (!isPcbRectValid(sr.x, sr.y, sr.w, sr.h)) {
              alert('Накопитель ' + formK + ' выходит за границы платы! Поверните слот или выберите более короткий SSD (2230 / 2242).');
              return;
            }
            state.ssds = state.ssds || [];
            state.ssds.push({
              id: 'ssd' + Date.now(), slotId: sl.id, form: formK,
              x: sr.x, y: sr.y, w: sr.w, h: sr.h,
              capGB: state.ssdCapGB || 1024, gen: state.ssdGen || 5
            });
            render();
          };
          gSl.append(insBtn);
        } else {
          addSelect(gSl, 'Изменить объём SSD:', [
            { v: 512, t: '512 ГБ' }, { v: 1024, t: '1 ТБ' }, { v: 2048, t: '2 ТБ' }, { v: 4096, t: '4 ТБ' }
          ], installedSsd.capGB || 1024, v => { installedSsd.capGB = +v; render(); });
          addSelect(gSl, 'Поколение шины:', [
            { v: 4, t: 'PCIe 4.0 x4' }, { v: 5, t: 'PCIe 5.0 x4' }
          ], installedSsd.gen || 5, v => { installedSsd.gen = +v; render(); });

          const ejBtn = el('button', 'danger', '⏏ Извлечь SSD из слота');
          ejBtn.onclick = () => {
            state.ssds = (state.ssds || []).filter(sd => sd.id !== installedSsd.id);
            render();
          };
          gSl.append(ejBtn);
        }
        p.append(gSl);
      }
    }
    if (state.selectedPcbItem && state.selectedPcbItem.kind === 'dimslot') {
      const sl = (state.dimSlots || []).find(x => x.id === state.selectedPcbItem.id);
      if (sl) {
        const installedRam = (state.ramChips || []).find(m => m.slotId === sl.id);
        p.append(el('div', 'sec-title', 'Слот ' + sl.form.toUpperCase() + ' (Канал ' + (sl.channel || 'A') + ')'));
        const gDs = el('div', 'group');

        addSelect(gDs, 'Канал памяти:', [
          { v: 'A', t: 'Канал A' }, { v: 'B', t: 'Канал B' }
        ], sl.channel || 'A', v => { sl.channel = v; render(); });

        if (!installedRam) {
          const sysMemList = Object.entries(MEM_TYPES || {}).filter(x => !x[1].gpuOnly).map(x => ({ v: x[0], t: x[1].name }));
          addSelect(gDs, 'Стандарт ОЗУ:', sysMemList, state.sysRamType || 'ddr5', v => { state.sysRamType = v; render(); });
          addSelect(gDs, 'Объём планки (ГБ):', [
            { v: 8, t: '8 ГБ' }, { v: 16, t: '16 ГБ' }, { v: 24, t: '24 ГБ' }, { v: 32, t: '32 ГБ' }, { v: 64, t: '64 ГБ' }
          ], state.sysRamCapGB || 16, v => { state.sysRamCapGB = +v; render(); });

          const insR = el('button', 'primary', '+ Установить планку в слот');
          insR.onclick = () => {
            const sb = getDimSlotBox(sl);
            state.ramChips = state.ramChips || [];
            state.ramChips.push({
              id: 'm' + Date.now(), slotId: sl.id,
              x: sb.x, y: sb.y, w: sb.w, h: sb.h,
              form: sl.form, capGB: state.sysRamCapGB || 16,
              memKey: state.sysRamType || 'ddr5'
            });
            render();
          };
          gDs.append(insR);
        } else {
          addSelect(gDs, 'Объём планки (ГБ):', [
            { v: 8, t: '8 ГБ' }, { v: 16, t: '16 ГБ' }, { v: 24, t: '24 ГБ' }, { v: 32, t: '32 ГБ' }, { v: 64, t: '64 ГБ' }
          ], installedRam.capGB || 16, v => { installedRam.capGB = +v; render(); });

          const ejR = el('button', 'danger', '⏏ Извлечь планку из слота');
          ejR.onclick = () => {
            state.ramChips = (state.ramChips || []).filter(m => m.id !== installedRam.id);
            render();
          };
          gDs.append(ejR);
        }
        p.append(gDs);
      }
    }
    if (state.selectedPcbItem && state.selectedPcbItem.kind === 'bat') {
      const bc = (state.batConnectors || []).find(x => x.id === state.selectedPcbItem.id);
      if (bc) {
        p.append(el('div', 'sec-title', 'Аккумуляторная батарея (АКБ)'));
        const gBat = el('div', 'group');
        addSelect(gBat, 'Модель АКБ:', Object.entries(BATTERY_DEFS).map(x => ({ v: x[0], t: x[1].name })), bc.batKey || 'bat_99', v => { bc.batKey = v; render(); });
        addSlider(gBat, 'Текущий заряд АКБ (%)', 5, 100, 5, state.batChargePct || 100, v => { state.batChargePct = v; render(); });
        p.append(gBat);
      }
    }
    p.append(el('div', 'sec-title', 'Бюджет платформы (Dynamic Boost)'));
const gPlat = el('div', 'group');
const rPChk = el('div', 'row');
const chkPlat = el('input');
chkPlat.type = 'checkbox';
chkPlat.checked = !!state.platformLimitEnabled;
chkPlat.onchange = () => { state.platformLimitEnabled = chkPlat.checked; render(); };
rPChk.append(el('span', '', 'Общий лимит CPU + GPU:'), chkPlat);
gPlat.append(rPChk);

if (state.platformLimitEnabled) {
  addSlider(gPlat, 'Общий теплопакет платы (Вт)', 45, 500, 5, state.platformPowerLimit || 150, v => {
    state.platformPowerLimit = v; render();
  });
  const biasVal = state.platformGpuBias !== undefined ? state.platformGpuBias : 50;
  addSlider(gPlat, 'Баланс: CPU ◀━━▶ GPU (%)', 15, 85, 5, biasVal, v => {
    state.platformGpuBias = v; render();
  }, v => 'Распределение бюджета: CPU ' + (100 - v) + '% / GPU ' + v + '%');

  const rBiasLbl = el('div', 'row');
  rBiasLbl.style.fontSize = '11px';
  rBiasLbl.append(
    el('span', biasVal < 45 ? 'ok' : 'muted', '◀ CPU: ' + (100 - biasVal) + '%'),
    el('span', biasVal > 55 ? 'ok' : 'muted', 'GPU: ' + biasVal + '% ▶')
  );
  gPlat.append(rBiasLbl);

  if (sim.platformSplitTxt) {
    gPlat.append(el('small', 'warn', '⚡ Активное деление: ' + sim.platformSplitTxt));
  }
} else {
  gPlat.append(el('small', 'muted', 'Включите, чтобы задать общий лимит Вт ноутбука и перетягивать мощность между CPU и GPU.'));
}
p.append(gPlat);

    p.append(el('div', 'sec-title', 'Сводка платы и шины памяти'));
    const gM = el('div', 'group');
    const addR = (k, v, cls) => { const r = el('div', 'row'); r.append(el('span', '', k), el('b', cls || '', v)); gM.append(r); };
    const noWireRam = state.manualWiringStrict && (sim.traceDetails || []).some(t => t.noWire);
    addR('Системная ОЗУ:', sim.cpuMemGB + ' ГБ (' + sim.cpuBus + '-bit)' + (noWireRam ? ' ⚠ Нет трассы' : ''), noWireRam ? 'warn' : 'ok');
    addR('Видеопамять VRAM:', sim.gpuMemGB + ' ГБ (' + sim.gpuBus + '-bit)');
    addR('Скорость ОЗУ / VRAM:', sim.cpuBW + ' / ' + sim.gpuBW + ' ГБ/с', 'ok');
    addR('Задержка доступа:', sim.totalMemLatency + ' нс');
    addR('Пик памяти / VRM:', sim.maxRamTemp + '° / ' + sim.maxVrmTemp + '°C', (sim.maxRamTemp >= 95 || sim.maxVrmTemp >= 100) ? 'hot' : 'ok');
    const ssdTxt = (sim.totalSsdGB || 0) >= 1024 ? ((sim.totalSsdGB / 1024).toFixed(1) + ' ТБ') : ((sim.totalSsdGB || 0) + ' ГБ');
    addR('Накопители SSD:', ssdTxt + ' (Пик ' + (sim.maxSsdTemp || 36) + '°C)', (sim.maxSsdTemp || 36) > 82 ? 'hot' : 'ok');
    addR('Пульсации VRM (Ripple):', (sim.vrmRipplePct || 0) + '%', (sim.vrmRipplePct || 0) > 25 ? 'warn' : 'ok');
    if (sim.batDef) {
  const batTxt = sim.batDef.wh + ' Вт·ч (' + (state.batChargePct || 100) + '%) • ~' + sim.runtimeH + ' ч';
  addR('Батарея / Автономность:', batTxt, sim.isBatLimited ? 'hot' : 'ok');
} else if (sim.powerMode === 'battery') {
  addR('Питание от батареи:', '⚠ АКБ не подключена!', 'hot');
}
    p.append(gM);
    renderFloatingDrawer('right', 'Инспектор элемента', inspDrawerNodes, state.rightDrawerCollapsed, state.rightDrawerClosed,
  () => { state.rightDrawerCollapsed = !state.rightDrawerCollapsed; render(); },
  () => { state.rightDrawerClosed = true; render(); }
);
    return;
  }

  if (state.level === -1) {
    const perf = sim.coolingPerf;
    if (state.selectedCoolItem) {
      const { kind, id } = state.selectedCoolItem;
      if (kind === 'plate') {
        const pl = (state.coolPlates || []).find(x => x.id === id);
        if (pl) {
          p.append(el('div', 'sec-title', 'Инспектор медной пятки'));
          const gP = el('div', 'group');
          addSlider(gP, 'Толщина пятки Z (мм)', 1, 10, 0.5, pl.z || 2.5, v => { pl.z = v; render(); });
          addSelect(gP, 'Термоинтерфейс:', Object.entries(TIM_DEFS).map(x => ({ v: x[0], t: x[1].name })), pl.tim || 'ptm7950', v => { pl.tim = v; render(); });
          const delP = el('button', 'danger', 'Удалить медную пятку');
          delP.onclick = () => { state.coolPlates = state.coolPlates.filter(x => x.id !== id); state.selectedCoolItem = null; render(); };
          gP.append(delP);
          p.append(gP);
        }
      } else if (kind === 'spreader') {
        const sp = (state.coolSpreaders || []).find(x => x.id === id);
        if (sp) {
          p.append(el('div', 'sec-title', 'Инспектор пластины'));
          const gS = el('div', 'group');
          addSlider(gS, 'Толщина Z (мм)', 0.8, 6, 0.2, sp.z || 1.5, v => { sp.z = v; render(); });
          addSelect(gS, 'Материал:', [{ v: 'alu', t: 'Алюминий' }, { v: 'copper', t: 'Медь (+15%)' }], sp.mat || 'alu', v => { sp.mat = v; render(); });
          addSelect(gS, 'Прокладка:', Object.entries(PAD_DEFS).map(x => ({ v: x[0], t: x[1].name })), sp.pad || 'pad12', v => { sp.pad = v; render(); });
          const delS = el('button', 'danger', 'Удалить пластину');
          delS.onclick = () => { state.coolSpreaders = state.coolSpreaders.filter(x => x.id !== id); state.selectedCoolItem = null; render(); };
          gS.append(delS);
          p.append(gS);
        }
      } else if (kind === 'rad') {
        const rad = (state.coolRads || []).find(x => x.id === id);
        if (rad) {
          p.append(el('div', 'sec-title', 'Инспектор радиатора'));
          const gR = el('div', 'group');
          addSlider(gR, 'Высота рёбер Z (мм)', 4, 65, 1, rad.z || 8, v => { rad.z = v; render(); });
          addSlider(gR, 'Плотность рёбер (FPI)', 12, 28, 2, rad.fpi || 18, v => { rad.fpi = v; render(); });
          addSelect(gR, 'Материал рёбер:', [{ v: 'alu', t: 'Алюминий' }, { v: 'copper', t: 'Медь (+22%)' }], rad.mat || 'alu', v => { rad.mat = v; render(); });
          const delR = el('button', 'danger', 'Удалить радиатор');
          delR.onclick = () => { state.coolRads = state.coolRads.filter(x => x.id !== id); state.selectedCoolItem = null; render(); };
          gR.append(delR);
          p.append(gR);
        }
} else if (kind === 'fan') {
  const fan = (state.coolFans || []).find(x => x.id === id);
  if (fan) {
    p.append(el('div', 'sec-title', 'Инспектор кулера'));
    const gF = el('div', 'group');

    const rCurve = el('div', 'row');
    const chkC = el('input');
    chkC.type = 'checkbox';
    chkC.checked = !!state.fanCurveEnabled;
    chkC.onchange = () => { state.fanCurveEnabled = chkC.checked; render(); };
    rCurve.append(el('span', '', 'Авто-кривая по температуре:'), chkC);
    gF.append(rCurve);

    if (state.fanCurveEnabled) {
      addSlider(gF, 'Старт разгона (°C)', 35, 65, 5, state.fanCurveMinT || 45, v => { state.fanCurveMinT = v; render(); });
      addSlider(gF, 'Мин. обороты (%)', 20, 60, 5, state.fanCurveMinPct || 30, v => { state.fanCurveMinPct = v; render(); });
      addSlider(gF, 'Пик разгона (°C)', 65, 95, 5, state.fanCurveMaxT || 85, v => { state.fanCurveMaxT = v; render(); });
      addSlider(gF, 'Макс. обороты (%)', 60, 100, 5, state.fanCurveMaxPct || 100, v => { state.fanCurveMaxPct = v; render(); });
    } else {
      addSlider(gF, 'Фикс. обороты кулера (%)', 30, 100, 5, fan.rpmPct || 75, v => {
        fan.rpmPct = v;
        fan.liveRpmPct = v;
        render();
      });
    }

    addSlider(gF, 'Толщина Z (мм)', 4, 30, 1, fan.z || 8, v => { fan.z = v; render(); });
    const delF = el('button', 'danger', 'Удалить кулер');
    delF.onclick = () => { state.coolFans = state.coolFans.filter(x => x.id !== id); state.selectedCoolItem = null; render(); };
    gF.append(delF);
    p.append(gF);
  }
} else if (kind === 'pipe') {
  const hp = (state.coolPipes || []).find(x => x.id === id);
  if (hp) {
    p.append(el('div', 'sec-title', 'Инспектор тепловой трубки'));
    const gHp = el('div', 'group');
    addSelect(gHp, 'Диаметр трубки:', [{ v: 6, t: '6 мм (до 26 Вт)' }, { v: 8, t: '8 мм (до 40 Вт)' }, { v: 10, t: '10 мм (до 58 Вт)' }], hp.dia || 8, v => {
      hp.dia = +v;
      if ((hp.thickZ || 2.5) > hp.dia) hp.thickZ = hp.dia;
      render();
    });
    addSlider(gHp, 'Толщина профиля Z (мм)', 1.2, hp.dia || 8, 0.2, Math.min(hp.dia || 8, hp.thickZ || 2.5), v => {
      hp.thickZ = v; render();
    });

          const delHp = el('button', 'danger', 'Удалить трубку');
          delHp.onclick = () => { state.coolPipes = state.coolPipes.filter(x => x.id !== id); state.selectedCoolItem = null; render(); };
          gHp.append(delHp);
          p.append(gHp);
        }
      }
    }
    p.append(el('div', 'sec-title', 'Телеметрия системы охлаждения'));

    const g = el('div', 'group');
    const addR = (k, v, cls) => { const r = el('div', 'row'); r.append(el('span', '', k), el('b', cls || '', v)); g.append(r); };
    const zLimit = state.chassisZLimitMm || 14;
    addR('Высота СО / Лимит корпуса Z:', perf.maxCoolHeightMm + ' / ' + zLimit + ' мм', perf.isZConflict ? 'hot' : 'ok');
    if (perf.hasVC) {
    addR('Покрытие VC:', (sim.vcCoveragePct || 0) + '%', (sim.vcCoveragePct || 0) >= 80 ? 'ok' : 'warn');
    addR('Испарительная камера (VC):', sim.isVcDryOut ? '⚠ DRY-OUT (Перегруз фитиля!)' : ('Норма (лимит ' + perf.effVcMaxW + ' Вт)'), sim.isVcDryOut ? 'hot' : 'ok');
  }
    addR('Тепловыделение платы:', sim.totalPwr + ' Вт');
    addR('Мощность радиаторов:', perf.totalRadWatts + ' Вт', perf.totalRadWatts >= sim.totalPwr ? 'ok' : 'warn');
    addR('Пропускная способность труб:', perf.connectedPipeWatts + ' Вт');
    addR('Итоговый отвод СО:', perf.effectiveCoolingW + ' Вт', perf.effectiveCoolingW >= sim.totalPwr ? 'ok' : 'hot');

    const noiseCls = (sim.totalNoiseDb || 0) >= 48 ? 'hot' : (sim.totalNoiseDb || 0) >= 38 ? 'warn' : 'ok';
    addR('Уровень шума СО:', (sim.totalNoiseDb || 0) > 0 ? (sim.totalNoiseDb + ' дБА') : '0 дБА (Бесшумно)', noiseCls);

    state.sockets.forEach(s => {
      const sr = sim.socketResults.get(s.id);
      if (!sr) return;
      let sAvg = 35;
      sr.chipletStats.forEach(cst => { if ((cst.avgTemp || 35) > sAvg) sAvg = cst.avgTemp; });
      const sHot = sr.maxPkgTemp || 35;
      const isGpuSock = s.role === 'gpu';
      const roleTag = isGpuSock ? 'dGPU' : 'CPU';
      const tempTxt = isGpuSock ? (sAvg + '° / ' + sHot + ' °C') : (sHot + ' °C (Pkg)');
      const sCls = sHot >= 95 ? 'hot' : sHot >= 85 ? 'warn' : 'ok';
      addR(s.name + ' [' + roleTag + '] (' + sr.totalPwr + ' Вт):', tempTxt, sCls);
    });

    addR('Пик нагрева VRAM / ОЗУ:', sim.maxRamTemp + ' °C', sim.maxRamTemp >= 95 ? 'hot' : sim.maxRamTemp >= 82 ? 'warn' : 'ok');
    addR('Пик нагрева VRM:', sim.maxVrmTemp + ' °C', sim.maxVrmTemp >= 100 ? 'hot' : sim.maxVrmTemp >= 82 ? 'warn' : 'ok');
     if ((sim.portDetails || []).length > 0) {
   addR('Пик нагрева портов / БП:', (sim.maxPortTemp || 36) + ' °C', (sim.maxPortTemp || 36) >= 85 ? 'hot' : 'ok');
 }
    p.append(g);

    const dupCoolBtn = el('button', 'primary', '⧉ Копировать выбранный элемент СО (Ctrl + D)');
    dupCoolBtn.onclick = duplicateSelected;
    p.append(dupCoolBtn);
  }
    p.append(el('div', 'sec-title', 'Состояние и износ СО (v3.0)'));
    const gWear = el('div', 'group');

    const rWChk = el('div', 'row');
    const chkW = el('input');
    chkW.type = 'checkbox';
    chkW.checked = !!state.wearEnabled;
    chkW.onchange = () => { state.wearEnabled = chkW.checked; render(); };
    rWChk.append(el('span', '', 'Включить старение СО (циклы >60°C):'), chkW);
    gWear.append(rWChk);

    if (state.wearEnabled) {
      const hp = sim.healthPct ?? 100;
      const hpCls = hp < 60 ? 'hot' : hp < 85 ? 'warn' : 'ok';
      const addWRow = (k, v, cls) => { const r = el('div', 'row'); r.append(el('span', '', k), el('b', cls || '', v)); gWear.append(r); };
      addWRow('Индекс годности СО:', hp + '%', hpCls);
      addWRow('Термоциклы (>60°C):', Math.round(state.wearCycles || 0) + ' цикл.');
      addWRow('Запылённость радиаторов:', Math.round(state.dustPct || 0) + '%', (state.dustPct || 0) >= 40 ? 'warn' : 'ok');
      if (state.vcDryOutLocked) {
        addWRow('Фитиль VC:', '⚠ Необратимый dry-out!', 'hot');
      }

      addSlider(gWear, 'Термоциклы (>60°C)', 0, 20000, 500, Math.round(state.wearCycles || 0), v => {
        state.wearCycles = v;
        render();
      });
      addSlider(gWear, 'Пыль в радиаторах (%)', 0, 100, 5, Math.round(state.dustPct || 0), v => {
        state.dustPct = v;
        render();
      });

      const btn1k = el('button', '', '⏩ Добавить +1 000 термоциклов');
      btn1k.onclick = () => {
        state.wearCycles = Math.min(25000, (state.wearCycles || 0) + 1000);
        state.dustPct = Math.min(100, Math.round((state.dustPct || 0) + 4));
        render();
      };

    const btnService = el('button', 'primary', '🔧 Обслужить СО (Чистка + Свежий PTM7950)');
btnService.textContent = '🔧 Обслужить СО (Чистка + Свежий PTM7950 / VC)';
btnService.onclick = () => {
  state.wearCycles = 0;
  state.dustPct = 0;
  state.vcDryOutLocked = false;
  state.plateTim = 'ptm7950';
  (state.coolPlates || []).forEach(pl => { pl.tim = 'ptm7950'; });
  if (typeof showToast === 'function') showToast('✓ СО очищена, нанесён свежий PTM7950, фитиль VC восстановлен!');
  render();
};

      const btn2022 = el('button', '', '📦 Пресет: Ноутбук из 2022-го');
      btn2022.onclick = () => {
        state.wearEnabled = true;
        state.wearCycles = 14000;
        state.dustPct = 55;
        state.plateTim = 'paste';
        (state.coolPlates || []).forEach(pl => { pl.tim = 'paste'; });
        if (typeof showToast === 'function') showToast('⚠ Загружено состояние изношенного ноутбука 2022 года');
        render();
      };

      gWear.append(btn1k, btnService, btn2022);
    } else {
      gWear.append(el('small', 'muted', 'Включите износ, чтобы симулировать высыхание термопасты, накопление пыли и старение испарительной камеры.'));
    }
    p.append(gWear);
    renderFloatingDrawer('right', 'Инспектор элемента', inspDrawerNodes, state.rightDrawerCollapsed, state.rightDrawerClosed,
  () => { state.rightDrawerCollapsed = !state.rightDrawerCollapsed; render(); },
  () => { state.rightDrawerClosed = true; render(); }
);
  renderDiagnosticsCard(p, sim);
}

function renderDiagnosticsCard(p, sim) {
  const issues = [];
  const addIssue = (prio, title, detail, target) => {
    issues.push({ prio, title, detail, target }); // prio: 1=Критично, 2=Внимание, 3=Совет
  };

  // 1. Критичные проверки
  state.sockets.forEach(s => {
    const sr = sim.socketResults.get(s.id);
    if (!sr) return;
    if (sr.isVrmThrottled) {
      addIssue(1, 'Нет фаз VRM у ' + s.name, 'Сокет ограничен 15 Вт! Поставьте DrMOS/MOSFET рядом.', { lvl: 0, tool: 'vrm', sockId: s.id });
    }
    if (sr.noColdplate) {
      addIssue(1, 'Чиплет ' + s.name + ' не накрыт СО', 'Кристалл перегревается! Накройте его медной пяткой или VC.', { lvl: -1, tool: 'plate', sockId: s.id });
    }
    if ((sr.maxPkgTemp || 35) >= 92) {
      addIssue(1, 'Перегрев ' + s.name + ' (' + sr.maxPkgTemp + '°C)', 'Высокий нагрев! Увеличьте площадь радиатора, обороты или добавьте андервольтинг.', { lvl: -1, sockId: s.id });
    }
  });

  if (sim.coolingPerf && sim.coolingPerf.isZConflict) {
    addIssue(1, 'Конфликт высоты СО по оси Z', 'Высота ' + sim.coolingPerf.maxCoolHeightMm + ' мм > лимита ' + (state.chassisZLimitMm || 14) + ' мм.', { lvl: -1 });
  }
  if ((sim.ssdDetails || []).some(sd => sd.noSlot)) {
    addIssue(1, 'SSD установлен без слота M.2', 'Накопитель обесточен (0 МБ/с). Установите через слот M.2.', { lvl: 0, tool: 'm2slot' });
  }
  if (state.manualWiringStrict && (sim.traceDetails || []).some(t => t.noWire)) {
    addIssue(1, 'Память не подключена (строгий режим)', 'Проведите трассу от ОЗУ/VRAM к сокету в режиме «Разводка связей».', { lvl: 0, tool: 'wire' });
  }
  if (sim.isBatLimited) {
        addIssue(1, 'Упор в мощность АКБ / Нет батареи', 'БМС батареи режет частоты под нагрузкой.', { lvl: 0, tool: 'bat' });
  }
  if (sim.noImcOnDie) {
        addIssue(1, 'На кристалле нет контроллера памяти (IMC / PHY)', 'Добавьте блок IMC или Память PHY на кристалл (Ур. 2).', { lvl: 2 });
  }
  if (sim.noDisplayEngine) {
        addIssue(2, 'Нет Display Engine на кристалле', 'Видеопорты HDMI / DP на плате неактивны — добавьте блок Display Engine (Ур. 2).', { lvl: 2 });
  }

  // 2. Предупреждения
  if (sim.isVcDryOut) {
    addIssue(2, 'Dry-out испарительной камеры (VC)', 'Мощность под VC выше предела ' + sim.coolingPerf.effVcMaxW + ' Вт — фитиль высох!', { lvl: -1, tool: 'vc' });
  }
  if ((sim.vrmRipplePct || 0) > 25) {
    addIssue(2, 'Высокие пульсации VRM (' + sim.vrmRipplePct + '%)', 'Добавьте дроссели (1 дроссель на 1 фазу VRM).', { lvl: 0, tool: 'choke' });
  }
  if (sim.isSingleChannel) {
    addIssue(2, 'Одноканальный режим ОЗУ', 'Ширина шины урезана вдвое! Добавьте планку во второй канал (A + B).', { lvl: 0, tool: 'ram' });
  }
  if ((sim.totalNoiseDb || 0) >= 48) {
    addIssue(2, 'Высокий шум СО (' + sim.totalNoiseDb + ' дБА)', 'Снизьте FPI радиаторов, замените турбину на осевой кулер или настройте кривую.', { lvl: -1 });
  }
  if ((sim.maxRamTemp || 35) >= 92 || (sim.maxVrmTemp || 35) >= 95) {
    addIssue(2, 'Перегрев обвязки VRAM / VRM', 'Накройте зоны питания и памяти пластиной или VC с прокладкой 12 Вт/мК.', { lvl: -1, tool: 'spreader' });
  }

  // 3. Инфо-советы (показываем если критичных проблем нет)
  if (issues.length === 0) {
    addIssue(3, 'Баланс системы в норме ✓', 'Перегревов и конфликтов не найдено. Можно запускать Бенчмарк!', null);
  }

  issues.sort((a, b) => a.prio - b.prio);

  p.append(el('div', 'sec-title', 'Диагностика сборки (' + issues.filter(i => i.prio < 3).length + ' пробл.)'));
  const gDiag = el('div', 'group');

  issues.slice(0, 5).forEach(iss => {
    const item = el('div', '');
    const brd = iss.prio === 1 ? '#ef4444' : iss.prio === 2 ? '#f59e0b' : '#10b981';
    const badge = iss.prio === 1 ? '🔴 Критично' : iss.prio === 2 ? '🟡 Внимание' : '🟢 Инфо';
    item.style.cssText = 'padding:6px;margin-bottom:5px;background:#0f172a;border-left:3px solid ' + brd + ';border-radius:5px;font-size:11px;';

    const topRow = el('div', 'row');
    topRow.append(el('b', '', badge + ': ' + iss.title));
    item.append(topRow);

    const det = el('div', '', iss.detail);
    det.style.cssText = 'color:#94a3b8;font-size:10px;margin-top:2px;line-height:1.3;';
    item.append(det);

    if (iss.target) {
      const goBtn = el('button', '', '🔍 Показать где');
      goBtn.style.cssText = 'margin-top:4px;padding:2px 8px;font-size:10px;background:#1e293b;border:1px solid ' + brd + ';color:#f8fafc;border-radius:4px;cursor:pointer;';
goBtn.onclick = () => {
  state.level = iss.target.lvl;
  state.leftDrawerClosed = false;
  state.rightDrawerClosed = false;
  if (iss.target.sockId) state.selectedSocketId = iss.target.sockId;
  if (iss.target.tool && iss.target.lvl === 0) state.pcbTool = iss.target.tool;
  if (iss.target.tool && iss.target.lvl === -1) state.coolTool = iss.target.tool;
  render();
};
      item.append(goBtn);
    }
    gDiag.append(item);
  });

  p.append(gDiag);
}

/* === НИЖНЯЯ СТРОКА ТЕЛЕМЕТРИИ === */

function renderBottomBar(sim) {
  const b = document.getElementById('bottomBar');
  b.replaceChildren();

  const card = (lbl, val, sub, cls) => {
    const c = el('div', 'stat-card');
    c.append(el('small', '', lbl), el('b', cls || '', val), el('span', '', sub));
    b.append(c);
  };
const base = state.abBaseline;
const dPwr = base ? fmtDelta(sim.totalPwr, base.totalPwr, ' Вт') : '';
const dTemp = base ? fmtDelta(sim.maxPkgTemp, base.maxPkgTemp, '°') : '';
const dNoise = base ? (' | Шум: ' + (sim.totalNoiseDb || 0) + ' дБА' + fmtDelta(sim.totalNoiseDb || 0, base.totalNoiseDb, ' дБА')) : '';
const dBw = base ? fmtDelta(sim.peakBW, base.peakBW, ' ГБ/с') : '';
const abDiffTxt = base && typeof getAbDiffSummary === 'function' ? (' • ' + getAbDiffSummary()) : '';

  const avgT = sim.avgPkgTemp || Math.max(35, sim.maxPkgTemp - 9);
  let tCls = sim.maxPkgTemp >= 95 ? 'hot' : sim.maxPkgTemp >= 84 ? 'warn' : 'ok';
  if (base) {
    const tDiff = sim.maxPkgTemp - base.maxPkgTemp;
    if (tDiff <= -2) tCls = 'ok';
    else if (tDiff >= 2) tCls = 'hot';
  }
  card('Потребление / Отвод', sim.totalPwr + ' / ' + sim.coolingPerf.effectiveCoolingW + ' Вт' + dPwr, 'Потери VRM: ' + sim.totalVrmLossW + ' Вт' + dNoise, sim.totalPwr > sim.coolingPerf.effectiveCoolingW ? 'warn' : 'ok');
  card('Темп. (Core / Hot Spot)', avgT + '° / ' + sim.maxPkgTemp + ' °C' + dTemp, 'VRAM: ' + sim.maxRamTemp + '° | VRM: ' + sim.maxVrmTemp + '°', tCls);
  card('Графика и ИИ-ядра', sim.totalALU + ' ALU • ' + sim.totalRT + ' RT', 'NPU: ' + sim.totalTensor + ' TOPS' + abDiffTxt, 'ok');
  const cacheSub = sim.gpuCacheMB > 0
    ? ('CPU L3: ' + (sim.cpuL3 || 0) + 'МБ | GPU L2/L3: ' + sim.gpuCacheMB + 'МБ • Hit: ' + sim.hitRate + '%')
    : ('CPU L3: ' + (sim.cpuL3 || 0) + ' МБ • Попаданий в кэш: ' + sim.hitRate + '%');
  card('Кэш и Hit Rate', sim.totalL3 + ' МБ L3', cacheSub);
  card('Пропускная способность', sim.peakBW + ' ГБ/с' + dBw, 'ОЗУ: ' + sim.cpuMemGB + 'ГБ | VRAM: ' + sim.gpuMemGB + 'ГБ', sim.isMemThrottled ? 'hot' : 'ok');
  const ssdFoot = (sim.totalSsdGB || 0) >= 1024 ? ((sim.totalSsdGB / 1024).toFixed(1) + 'ТБ') : ((sim.totalSsdGB || 0) + 'ГБ');
  card('Кремний и линии', sim.totalArea + ' мм² • SSD ' + ssdFoot, 'PCIe: ' + (sim.usedPcieLanes || 0) + '/' + (sim.totalPcieLanes || 0) + 'x' + (sim.pcieBreakdown || ''));
}
