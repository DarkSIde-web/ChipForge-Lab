/* === КОМПЛЕКСНЫЙ СИМУЛЯТОР СЦЕНАРИЕВ НАГРУЗКИ, ТЕПЛОВОЙ ИНЕРЦИИ И ИНТЕРАКТИВНЫЙ ГРАФИК === */

(function initAppAndBenchmark() {
  // Навигация по 4 уровням
  document.querySelectorAll('.lvl-btn').forEach(btn => {
    btn.onclick = () => {
      state.level = parseInt(btn.dataset.lvl, 10);
      render();
    };
  });

  // Режим нагрузки, Boost, Тепловизор
  const wSel = document.getElementById('workloadSel');
  if (wSel) {
    wSel.value = state.workload;
    wSel.onchange = () => { state.workload = wSel.value; render(); };
  }

  document.getElementById('btnBoost').onclick = () => { state.boostEnabled = !state.boostEnabled; render(); };
  const btnPwr = document.getElementById('btnPowerMode');
if (btnPwr) {
  btnPwr.onclick = () => {
    const modes = ['mains', 'hybrid', 'battery'];
    const cur = state.powerMode || 'mains';
    state.powerMode = modes[(modes.indexOf(cur) + 1) % modes.length];
    render();
  };
}
  document.getElementById('btnHeatmap').onclick = () => { state.heatmapMode = !state.heatmapMode; render(); };

  // Управление зумом (быстрый путь без simulate() и пересборки DOM)
  const setZoom = (nz) => {
    const z = Math.max(0.4, Math.min(2.5, +nz.toFixed(2)));
    if (z === state.zoom) return;
    state.zoom = z;

    const zLbl = document.getElementById('zoomLabel');
    if (zLbl) zLbl.textContent = Math.round(z * 100) + '%';

    const wrapEl = document.getElementById('boardWrap');
    const sub = wrapEl ? wrapEl.querySelector('.substrate') : null;
    if (wrapEl && sub) {
      const prevZ = window._lastBoardZoom || z;
      const cx = (wrapEl.scrollLeft + wrapEl.clientWidth / 2) / prevZ;
      const cy = (wrapEl.scrollTop + wrapEl.clientHeight / 2) / prevZ;

      wrapEl.style.alignItems = (z > 1.05 || state.level === -1 || state.level === 0) ? 'flex-start' : 'center';
      wrapEl.style.justifyContent = (z > 1.05 || state.level === -1 || state.level === 0) ? 'flex-start' : 'center';
      sub.style.transformOrigin = 'top left';
      sub.style.transform = z === 1 ? '' : 'scale(' + z + ')';

      wrapEl.scrollLeft = Math.max(0, cx * z - wrapEl.clientWidth / 2);
      wrapEl.scrollTop = Math.max(0, cy * z - wrapEl.clientHeight / 2);
      window._lastBoardZoom = z;
    } else {
      render();
    }
  };

  document.getElementById('btnZoomOut').onclick = () => setZoom((state.zoom || 1) - 0.15);
  document.getElementById('btnZoomIn').onclick = () => setZoom((state.zoom || 1) + 0.15);
  document.getElementById('zoomLabel').onclick = () => setZoom(1.0);

  const wrap = document.getElementById('boardWrap');
  if (wrap) {
    let wheelZoomDelta = 0;
    let wheelRaf = 0;
    wrap.addEventListener('wheel', e => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        wheelZoomDelta += (e.deltaY < 0 ? 0.10 : -0.10);
        if (!wheelRaf) {
          wheelRaf = requestAnimationFrame(() => {
            wheelRaf = 0;
            const d = wheelZoomDelta;
            wheelZoomDelta = 0;
            if (Math.abs(d) > 0.001) setZoom((state.zoom || 1) + d);
          });
        }
      }
    }, { passive: false });
  }

  // Горячие клавиши
  window.addEventListener('keydown', e => {
  const editing = document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'SELECT' || document.activeElement.tagName === 'TEXTAREA');
  if (e.key === 'Tab' && state.level === 0 && !editing) {
    e.preventDefault();
    state.pcbTool = state.pcbTool === 'poly' ? 'ram' : 'poly';
    render();
    return;
  }
  if (!editing && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.code === 'KeyZ') {
    e.preventDefault();
    if (typeof undoState === 'function') undoState();
    return;
  }
  if (!editing && (e.ctrlKey || e.metaKey) && (e.code === 'KeyY' || (e.shiftKey && e.code === 'KeyZ'))) {
    e.preventDefault();
    if (typeof redoState === 'function') redoState();
    return;
  }
  if (!editing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
    e.preventDefault();
    duplicateSelected();
    return;
  }
  if (editing) return;
    if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'SELECT' || document.activeElement.tagName === 'TEXTAREA')) return;
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.code === 'BracketLeft') {
        state.leftDrawerClosed = false;
        state.leftDrawerCollapsed = !state.leftDrawerCollapsed;
        render();
        return;
      }
      if (e.code === 'BracketRight') {
        state.rightDrawerClosed = false;
        state.rightDrawerCollapsed = !state.rightDrawerCollapsed;
        render();
        return;
      }
      if (e.key === 'Escape' && (!state.activePipePts || state.activePipePts.length === 0)) {
        if (!state.leftDrawerClosed || !state.rightDrawerClosed) {
          state.leftDrawerClosed = true;
          state.rightDrawerClosed = true;
          render();
          return;
        }
      }
    }
    const k = e.key.toLowerCase();

    if (k === 'r') {
    if (state.level === 2) {
      const c = getActiveChiplet();
      const b = c ? c.blocks.find(x => x.id === state.selectedBlockId) : null;
      if (c && b && (b.w !== b.h || Array.isArray(b.shape))) {
        const oldW = b.w, oldH = b.h;
        const oldShape = b.shape ? JSON.parse(JSON.stringify(b.shape)) : null;
        b.w = oldH; b.h = oldW;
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
          b.w = oldW; b.h = oldH; b.shape = oldShape;
        }
      }
      } else if (state.level === 0 && (state.pcbTool === 'ram' || state.pcbTool === 'choke' || state.pcbTool === 'ssd' || state.pcbTool === 'wifi' || state.pcbTool === 'port')) {
        state.pcbRot = !state.pcbRot; render();
      } else if (state.level === -1) {
        if (state.coolTool === 'plate') { const t = state.plateW; state.plateW = state.plateH; state.plateH = t; render(); }
        else if (state.coolTool === 'rad') { const t = state.radW; state.radW = state.radH; state.radH = t; render(); }
        else if (state.coolTool === 'spreader') { const t = state.spreaderW; state.spreaderW = state.spreaderH; state.spreaderH = t; render(); }
        else if (state.coolTool === 'duct') { const t = state.ductW; state.ductW = state.ductH; state.ductH = t; render(); }
        else if (state.coolTool === 'fan') { state.fanDir = DIRS[(DIRS.indexOf(state.fanDir) + 1) % DIRS.length]; render(); }
      }
    } else if (e.key === 'Enter' && state.level === -1 && state.coolTool === 'pipe' && state.activePipePts.length > 0) {
      finishActivePipe();
    } else if (e.key === 'Escape' && state.level === -1 && state.coolTool === 'pipe' && state.activePipePts.length > 0) {
      state.activePipePts = Array.of();
      render();
    }
  });

  // Сохранение / загрузка JSON и пресеты
  document.getElementById('btnSaveJson').onclick = exportProjectJson;
  const fInp = document.getElementById('fileInputJson');
  document.getElementById('btnLoadJson').onclick = () => { fInp.value = ''; fInp.click(); };
  fInp.onchange = e => { if (e.target.files && e.target.files[0]) importProjectJson(e.target.files[0]); };

  const pSel = document.getElementById('presetSel');
  if (pSel) {
    pSel.onchange = () => {
      if (pSel.value) { loadPreset(pSel.value); pSel.value = ''; }
    };
  }
  const btnAb = document.getElementById('btnAbPin');
  if (btnAb) btnAb.onclick = toggleAbBaseline;

  // === СЦЕНАРНЫЙ БЕНЧМАРК ===
  const modal = document.getElementById('benchModal');
  const banner = document.getElementById('benchBanner');
  const reportBox = document.getElementById('benchReport');
  const runBtn = document.getElementById('btnBenchRun');
  const canvas = document.getElementById('benchCanvas');
  let timer = null;
  let savedBenchWorkload = null;
  let lastGraphSnapshot = null;
  let hoverTickIdx = -1;

const stopBench = () => {
  if (timer) { clearInterval(timer); timer = null; }
  if (savedBenchWorkload !== null) {
    state.workload = savedBenchWorkload;
    if (wSel) wSel.value = savedBenchWorkload;
    savedBenchWorkload = null;
    render();
  }
  runBtn.disabled = false;
  runBtn.textContent = '▶ Запустить снова';
};

  function syncBenchControls() {
    const mode = document.getElementById('benchModeSel').value;
    const resSel = document.getElementById('benchResSel');
    const preSel = document.getElementById('benchPresetSel');
    const fgSel = document.getElementById('benchFgSel');
    const rtWrap = document.getElementById('benchRtWrap');

    if (mode === 'ai_llm') {
      resSel.innerHTML =
        '<option value="1080p">Модель: Llama-8B (6 ГБ)</option>' +
        '<option value="1440p">Модель: Qwen-32B (20 ГБ)</option>' +
        '<option value="4k">Модель: Llama-70B (42 ГБ)</option>';
      preSel.innerHTML =
        '<option value="low">Контекст: 4K токенов</option>' +
        '<option value="med">Контекст: 16K токенов</option>' +
        '<option value="high" selected>Контекст: 32K токенов</option>' +
        '<option value="ultra">Контекст: 128K (Heavy)</option>';
      fgSel.style.display = 'none';
      if (rtWrap) rtWrap.style.display = 'none';
    } else if (mode === 'cpu_render') {
      resSel.innerHTML =
        '<option value="1080p">Сцена: Интерьер (1080p)</option>' +
        '<option value="1440p">Сцена: Архитектура (2K)</option>' +
        '<option value="4k">Сцена: Кино-кадр (4K)</option>';
      preSel.style.display = 'none';
      fgSel.style.display = 'none';
      if (rtWrap) rtWrap.style.display = 'none';
    } else {
      resSel.innerHTML =
        '<option value="1080p">1080p (FullHD)</option>' +
        '<option value="1440p">1440p (2K)</option>' +
        '<option value="4k">2160p (4K UHD)</option>';
      preSel.innerHTML =
        '<option value="low">Графика: Низкие</option>' +
        '<option value="med">Графика: Средние</option>' +
        '<option value="high" selected>Графика: Высокие</option>' +
        '<option value="ultra">Графика: Ультра</option>';
      preSel.style.display = '';
      fgSel.style.display = '';
      if (rtWrap) rtWrap.style.display = 'flex';
    }
  }

  const bModeSel = document.getElementById('benchModeSel');
  if (bModeSel) {
  bModeSel.onchange = () => {
    syncBenchControls();
    resetBenchPreview();
  };
}


  const resetBenchPreview = () => {
    stopBench();
    runBtn.disabled = false;
    runBtn.textContent = '▶ Запустить';
    reportBox.style.display = 'none';
    banner.textContent = 'Выберите сценарий и параметры выше, затем нажмите «▶ Запустить»';
    banner.style.color = '#38bdf8';
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  document.getElementById('btnBenchOpen').onclick = () => {
    modal.style.display = 'flex';
    resetBenchPreview();
  };
  document.getElementById('btnBenchClose').onclick = () => {
    stopBench();
    modal.style.display = 'none';
  };
  runBtn.onclick = startSuite;

  ['benchResSel', 'benchPresetSel', 'benchFgSel', 'benchDurSel', 'benchRtChk'].forEach(id => {
    const elNode = document.getElementById(id);
    if (elNode) elNode.onchange = resetBenchPreview;
  });

  // Вычисление теплоёмкости (инерции) системы охлаждения на основе площади, высоты Z и материала металла
  function calcThermalMassInertia(durSec) {
    let thermalMass = 12; // базовая теплоёмкость текстолита
    (state.coolPlates || []).forEach(pl => { thermalMass += (pl.w * pl.h) * (pl.z || 2.5) * 0.45; });
    (state.coolSpreaders || []).forEach(sp => {
      const m = sp.mat === 'copper' ? 1.35 : 0.95;
      thermalMass += (sp.w * sp.h) * (sp.z || 1.5) * 0.35 * m;
    });
    (state.coolRads || []).forEach(r => {
      const m = r.mat === 'copper' ? 1.4 : 1.0;
      thermalMass += (r.w * r.h) * ((r.z || 8) / 8) * 0.65 * m;
    });
    const massFactor = Math.max(0.35, Math.min(2.6, 55 / Math.max(15, thermalMass)));
    const tickScale = 15 / Math.max(12, durSec);
    return Math.max(0.035, Math.min(0.28, 0.16 * massFactor * tickScale));
  }

  function getSeparateTemps(sim) {
    let cpuT = 36, gpuT = 36, hasCpu = false, hasGpu = false;
    state.sockets.forEach(s => {
      const sr = sim.socketResults.get(s.id);
      if (!sr) return;
      if (s.role === 'gpu') {
        hasGpu = true;
        if (sr.maxPkgTemp > gpuT) gpuT = sr.maxPkgTemp;
      } else {
        hasCpu = true;
        if (sr.maxPkgTemp > cpuT) cpuT = sr.maxPkgTemp;
      }
      s.chiplets.forEach(c => {
        const cst = sr.chipletStats.get(c.id);
        c.blocks.forEach(b => {
          if (b.type === 'gpu') {
            hasGpu = true;
            const bt = cst && cst.blocks.get(b.id) ? cst.blocks.get(b.id).temp : sr.maxPkgTemp;
            if (bt > gpuT) gpuT = bt;
          }
        });
      });
    });
    return { cpuT: hasCpu ? cpuT : 35, gpuT: hasGpu ? gpuT : null, hasGpu };
  }

  function drawBenchmarkChart(snap, hoverIdx) {
    if (!snap) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Сетка
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    for (let g = 1; g < 4; g++) {
      ctx.beginPath(); ctx.moveTo(0, g * 46); ctx.lineTo(W, g * 46); ctx.stroke();
    }

    // Разделители сцен (20% / 45% / 75%)
    if (snap.mode === 'game_scene') {
      ctx.strokeStyle = '#334155';
      ctx.setLineDash([4, 4]);
      [0.20, 0.45, 0.75].forEach(frac => {
        const vx = Math.round(5 + frac * (W - 15));
        ctx.beginPath(); ctx.moveTo(vx, 18); ctx.lineTo(vx, H - 12); ctx.stroke();
      });
      ctx.setLineDash([]);
    }

    const drawLine = (arr, maxV, col, w) => {
      if (!arr.length) return;
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      arr.forEach((v, i) => {
        const x = (i / Math.max(1, snap.totalTicks - 1)) * (W - 15) + 5;
        const y = (H - 15) - (Math.min(maxV, v) / maxV) * (H - 36);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    };

    drawLine(snap.histPerf, snap.maxPerf, '#10b981', 2.5);
    drawLine(snap.histTemp, 115, '#f43f5e', 2);
    drawLine(snap.histNoise, 65, '#38bdf8', 1.8);

    // Легенда
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#10b981'; ctx.fillText(snap.mode === 'ai_llm' ? '— Токены/сек' : snap.mode === 'cpu_render' ? '— Скорость рендера (pts/s)' : '— FPS (с учётом FG)', 10, 14);
    ctx.fillStyle = '#f43f5e'; ctx.fillText('— Пик темп. (°C)', 215, 14);
    ctx.fillStyle = '#38bdf8'; ctx.fillText('— Шум СО (дБА)', 335, 14);

    // Вертикальный маркер при наведении мыши
    if (hoverIdx >= 0 && hoverIdx < snap.histPerf.length) {
      const hx = (hoverIdx / Math.max(1, snap.totalTicks - 1)) * (W - 15) + 5;
      ctx.save();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(hx, 18); ctx.lineTo(hx, H - 10); ctx.stroke();
      ctx.restore();

      const sec = ((hoverIdx + 1) * 0.2).toFixed(1);
      const valTxt = snap.mode === 'ai_llm' ? (snap.histPerf[hoverIdx] + ' tok/s') : snap.mode === 'cpu_render' ? (snap.histPerf[hoverIdx] + ' pts') : (snap.histPerf[hoverIdx] + ' FPS');
      const tip = sec + 'с • ' + (snap.histScene[hoverIdx] || '') + ' | ' + valTxt + ' | ' + snap.histTemp[hoverIdx] + '°C | ' + snap.histNoise[hoverIdx] + ' дБА';

      ctx.font = 'bold 11px sans-serif';
      const tw = ctx.measureText(tip).width + 14;
      const bx = Math.min(W - tw - 6, Math.max(6, hx - tw / 2));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
      ctx.fillRect(bx, 22, tw, 20);
      ctx.strokeStyle = '#fbbf24';
      ctx.strokeRect(bx, 22, tw, 20);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(tip, bx + 7, 36);
    }
  }

  canvas.onmousemove = e => {
    if (!lastGraphSnapshot || !lastGraphSnapshot.histPerf.length) return;
    const rect = canvas.getBoundingClientRect();
    const rx = (e.clientX - rect.left) * (canvas.width / rect.width);
const idx = Math.round(((rx - 5) / (canvas.width - 15)) * (lastGraphSnapshot.totalTicks - 1));
hoverTickIdx = Math.max(0, Math.min(lastGraphSnapshot.histPerf.length - 1, idx));
drawBenchmarkChart(lastGraphSnapshot, hoverTickIdx);
};
canvas.onmouseleave = () => {
hoverTickIdx = -1;
drawBenchmarkChart(lastGraphSnapshot, -1);
};
function startSuite() {
stopBench();
runBtn.disabled = true;
reportBox.style.display = 'none';
hoverTickIdx = -1;
savedBenchWorkload = state.workload;
const mode = document.getElementById('benchModeSel').value;
const resKey = document.getElementById('benchResSel').value;      // '1080p' | '1440p' | '4k'
const presetKey = document.getElementById('benchPresetSel').value;// 'low' | 'med' | 'high' | 'ultra'
const fgMult = parseInt(document.getElementById('benchFgSel').value, 10) || 1;
const durSec = parseInt(document.getElementById('benchDurSel').value, 10) || 15;
const useRt = document.getElementById('benchRtChk').checked;
const totalTicks = durSec * 5;
const thermalInertia = calcThermalMassInertia(durSec);
// Раздельная физика: разрешение бьёт по шейдерам GPU и VRAM, пресет графики — по CPU (геометрия) + GPU
const resGpuScale = resKey === '1080p' ? 1.0 : resKey === '1440p' ? 0.68 : 0.42;
const resBwReqMult = resKey === '1080p' ? 1.0 : resKey === '1440p' ? 1.45 : 2.15;
const presetCpuScale = presetKey === 'low' ? 1.25 : presetKey === 'med' ? 1.08 : presetKey === 'high' ? 0.94 : 0.80;
const presetGpuScale = presetKey === 'low' ? 1.35 : presetKey === 'med' ? 1.12 : presetKey === 'high' ? 0.95 : 0.78;
const baseSim = simulate();
let rawCpuPower = 0, rawGpuPower = 0, rawNpuTops = 0;
state.sockets.forEach(s => {
const sr = baseSim.socketResults.get(s.id);
const limitFactor = sr && sr.isPowerLimited ? (1 - sr.throttlePct / 100) : 1.0;
s.chiplets.forEach(c => {
const nBonus = c.node === 2 ? 1.18 : c.node === 3 ? 1.12 : c.node === 4 ? 1.06 : c.node === 5 ? 1.0 : 0.92;
const armMult = c.arch === 'arm' ? 0.94 : 1.0;
const chipLim = (c.plEnabled && sr && sr.chipletStats.get(c.id)?.isPowerLimited)
? (1 - (sr.chipletStats.get(c.id).throttlePct || 0) / 100)
: 1.0;
const totLim = limitFactor * chipLim;
c.blocks.forEach(b => {
if (b.type === 'pcore') {
const f = (state.boostEnabled ? b.boost : b.base) * totLim;
rawCpuPower += f * 24 * nBonus * armMult * (1 + (b.l2 || 1024) / 8192);
} else if (b.type === 'ecore') {
const f = (state.boostEnabled ? b.boost : b.base) * totLim;
rawCpuPower += f * 9.5 * nBonus * armMult;
} else if (b.type === 'gpu') {
  const bArea = typeof getBlockAreaMm2 === 'function' ? getBlockAreaMm2(b) : (b.w * b.h);
  const f = ((state.boostEnabled ? b.boost : b.base) / 1000) * totLim;
  rawGpuPower += f * 62 * (bArea / 6) * nBonus * (1 + (b.l2 || 4096) / 16384);
} else if (b.type === 'npu') {
  const bArea = typeof getBlockAreaMm2 === 'function' ? getBlockAreaMm2(b) : (b.w * b.h);
  rawNpuTops += bArea * 8 * nBonus * totLim;
}
});
});
});
const hasNpuForFg = rawNpuTops >= 32;
const activeFg = (fgMult > 1 && hasNpuForFg) ? fgMult : 1;
const cacheGain = 1 + ((baseSim.hitRate || 60) / 210);
const icPen = state.sockets.some(s => s.chiplets.length > 1) ? (1 - (baseSim.icLat || 6) * 0.005) : 1;
const latPen = Math.max(0.78, 1 - Math.max(0, (baseSim.totalMemLatency || 65) - 65) * 0.003);
const rtMult = useRt ? (1 - Math.max(0.05, 0.36 - (baseSim.totalRT || 0) * 0.004) + Math.min(0.28, rawNpuTops * 0.0012)) : 1.0;
let tick = 0;
let curCpuT = 40, curGpuT = 40, curVramT = 40, curVrmT = 40;
let peakCpuT = 40, peakGpuT = 40, peakVramT = 40, peakVrmT = 40;
let peakNoiseDb = 0, noiseSum = 0;
let fpsSum = 0, renderPtsSum = 0, tokSum = 0;
let histPerf = [], histTemp = [], histNoise = [], histScene = [];
const mFpsLbl = document.getElementById('bmFpsLbl');
const mFps = document.getElementById('bmFps');
const mCpuT = document.getElementById('bmCpuT');
const mNoise = document.getElementById('bmNoise');
const mPwr = document.getElementById('bmPwr');
mFpsLbl.textContent = mode === 'ai_llm' ? 'Скорость LLM (NPU)' : mode === 'cpu_render' ? 'Рендер (CPU Multi)' : ('Кадры (FG ' + (activeFg > 1 ? ('x' + activeFg) : 'Выкл') + ')');
timer = setInterval(() => {
tick++;
const prog = tick / totalTicks;
// Определяем фазу сценария и профили нагрузки CPU / GPU
let sceneName = '';
let cpuDemand = 1.0, gpuDemand = 1.0;
if (mode === 'ai_llm') {
state.workload = 'allcore';
const llmName = resKey === '1080p' ? 'Llama-8B' : resKey === '1440p' ? 'Qwen-32B' : 'Llama-70B';
sceneName = 'Инференс ' + llmName;
cpuDemand = 0.45; gpuDemand = 0.85;
banner.textContent = 'ИИ-СЦЕНАРИЙ (' + Math.round(prog * 100) + '%): Генерация токенов ' + llmName + '...';
banner.style.color = '#2dd4bf';
} else if (mode === 'cpu_render') {
state.workload = 'allcore';
sceneName = prog < 0.3 ? 'Построение BVH' : prog < 0.8 ? 'Трассировка лучей CPU' : 'Финальный денойзинг';
cpuDemand = 1.0; gpuDemand = 0.15;
banner.textContent = 'РЕНДЕРИНГ (' + Math.round(prog * 100) + '%): ' + sceneName + '...';
banner.style.color = '#60a5fa';
} else {
if (prog <= 0.20) {
state.workload = 'allcore';
sceneName = 'Загрузка уровня (CPU+SSD)';
cpuDemand = 0.92; gpuDemand = 0.22;
banner.style.color = '#38bdf8';
} else if (prog <= 0.45) {
state.workload = 'gaming';
sceneName = 'Меню / Открытый мир';
cpuDemand = 0.65; gpuDemand = 0.72;
banner.style.color = '#34d399';
} else if (prog <= 0.75) {
  state.workload = 'gaming';
  sceneName = 'Взрывы и частицы (GPU Пик)';
  cpuDemand = 0.78; gpuDemand = 0.98;
  banner.style.color = '#c084fc';
} else {
  state.workload = 'allcore';
  sceneName = 'Финальный босс (CPU+GPU Стресс)';
  cpuDemand = 0.98; gpuDemand = 0.98;
  banner.style.color = '#f87171';
}
banner.textContent = 'ИГРОВАЯ СЕССИЯ (' + Math.round(prog * 100) + '%): ' + sceneName;
}
const benchCurMaxT = Math.round(Math.max(curCpuT, curGpuT));
state.lastMaxTemp = benchCurMaxT;
const sim = simulate(benchCurMaxT);
const temps = getSeparateTemps(sim);
const targetCpu = Math.min(115, 36 + (temps.cpuT - 36) * cpuDemand);
const targetGpu = temps.hasGpu ? Math.min(115, 36 + (temps.gpuT - 36) * gpuDemand) : 36;
const heatSoak = durSec > 15 ? (prog * (durSec === 60 ? 3.2 : 1.5)) : 0;
curCpuT += ((targetCpu + heatSoak) - curCpuT) * thermalInertia + (Math.random() * 0.9 - 0.45);
curGpuT += ((targetGpu + heatSoak) - curGpuT) * thermalInertia + (Math.random() * 0.9 - 0.45);
const rCpuT = Math.round(curCpuT), rGpuT = Math.round(curGpuT);
const maxChipT = Math.max(rCpuT, rGpuT);
if (rCpuT > peakCpuT) peakCpuT = rCpuT;
if (rGpuT > peakGpuT) peakGpuT = rGpuT;
curVramT += ((sim.maxRamTemp + heatSoak * 0.7) - curVramT) * (thermalInertia * 0.9) + (Math.random() * 0.6 - 0.3);
curVrmT += ((sim.maxVrmTemp + heatSoak * 0.7) - curVrmT) * (thermalInertia * 0.95) + (Math.random() * 0.6 - 0.3);
if (Math.round(curVramT) > peakVramT) peakVramT = Math.round(curVramT);
if (Math.round(curVrmT) > peakVrmT) peakVrmT = Math.round(curVrmT);
const curNoise = sim.totalNoiseDb || 0;
if (curNoise > peakNoiseDb) peakNoiseDb = curNoise;
noiseSum += curNoise;
const fans = state.coolFans || [];
const avgFanRpm = fans.length ? Math.round(fans.reduce((acc, f) => acc + (f.liveRpmPct !== undefined ? f.liveRpmPct : f.rpmPct), 0) / fans.length) : 0;
const cpuThrot = rCpuT > 92 ? Math.max(0.55, 1 - (rCpuT - 92) * 0.035) : 1.0;
const gpuThrot = rGpuT > 90 ? Math.max(0.55, 1 - (rGpuT - 90) * 0.035) : 1.0;
const bwReq = Math.max(45, (rawGpuPower * 1.25 * resBwReqMult) + rawCpuPower * 0.25);
const bwFactor = Math.min(1.05, ((sim.peakBW || 100) * cacheGain) / bwReq);
let curVal = 0;
if (mode === 'ai_llm') {
const memAvailGB = (sim.gpuMemGB || 0) + (sim.cpuMemGB || 0) * 0.65;
const reqMemGB = resKey === '1080p' ? 6 : resKey === '1440p' ? 20 : 42;
const memFit = memAvailGB >= reqMemGB ? 1.0 : Math.max(0.25, memAvailGB / reqMemGB);
const resScale = resKey === '1080p' ? 1.0 : resKey === '1440p' ? 0.62 : 0.35;
const compTok = (rawNpuTops * 0.22 + rawGpuPower * 0.14) * resScale;
const bwTok = ((sim.peakBW || 80) * 0.28) * resScale;
const tok = Math.max(2, +(Math.min(compTok * 1.25, compTok * 0.45 + bwTok * 0.55) * memFit * gpuThrot * (0.97 + Math.random() * 0.06)).toFixed(1));
tokSum += tok;
curVal = tok;
mFps.textContent = tok + ' tok/s';
} else if (mode === 'cpu_render') {
const pts = Math.round(rawCpuPower * cacheGain * icPen * latPen * cpuThrot * 22 * (0.97 + Math.random() * 0.06));
renderPtsSum += pts;
curVal = pts;
mFps.textContent = pts + ' pts';
} else {
// Игровой сценарий: раздельный расчёт упора в CPU (геометрия/физика) и GPU (разрешение/шейдеры/VRAM)
const sceneFpsMult = prog <= 0.20 ? 1.45 : prog <= 0.45 ? 1.25 : prog <= 0.75 ? 0.88 : 0.82;
const cpuLimitFps = Math.max(15, rawCpuPower * cacheGain * icPen * latPen * cpuThrot * presetCpuScale * 0.85 * sceneFpsMult);
const gpuLimitFps = rawGpuPower > 0
? Math.max(8, rawGpuPower * resGpuScale * presetGpuScale * bwFactor * rtMult * gpuThrot * 0.92 * sceneFpsMult)
: 0;
const baseFps = rawGpuPower > 0 ? Math.min(cpuLimitFps, gpuLimitFps) * (0.96 + Math.random() * 0.08) : 0;
const finalFps = Math.round(baseFps * (activeFg === 1 ? 1.0 : activeFg === 2 ? 1.82 : 2.55));
fpsSum += finalFps;
curVal = finalFps;
mFps.textContent = rawGpuPower > 0 ? (finalFps + ' FPS') : '0 FPS (Нет GPU)';
}
mCpuT.textContent = rCpuT + '° / ' + (temps.hasGpu ? (rGpuT + '°C') : 'N/A');
mCpuT.className = maxChipT >= 92 ? 'hot' : maxChipT >= 80 ? 'warn' : 'ok';
mNoise.textContent = curNoise > 0 ? (avgFanRpm + '% • ' + curNoise + ' дБА') : '0% • 0 дБА';
mNoise.className = curNoise >= 48 ? 'hot' : curNoise >= 38 ? 'warn' : 'ok';
mPwr.textContent = sim.totalPwr + 'Вт / ' + sim.maxVrmTemp + '°';
histPerf.push(curVal);
histTemp.push(maxChipT);
histNoise.push(curNoise);
histScene.push(sceneName);
lastGraphSnapshot = {
mode, totalTicks,
maxPerf: Math.max(120, ...histPerf) * 1.15,
histPerf, histTemp, histNoise, histScene
};
drawBenchmarkChart(lastGraphSnapshot, hoverTickIdx);
if (tick >= totalTicks) {
stopBench();
state.benchEverRun = true;
const avgNoiseDb = +(noiseSum / totalTicks).toFixed(1);
const pm = state.powerMode || 'mains';
const pwrModeStr = pm === 'battery' ? 'От батареи (TDP ×0.65)' : pm === 'hybrid' ? 'Гибрид (TDP ×0.85)' : 'От сети (100% TDP)';
let adviceTxt = '💡 Система сбалансирована: температуры и шум в пределах нормы.';
if (Math.max(peakCpuT, peakGpuT) >= 90) {
  adviceTxt = '💡 Совет: Пик температуры ≥90°C — добавьте андервольтинг (-35 мВ), PTM7950 или увеличьте обороты кулеров.';
} else if (peakNoiseDb >= 48) {
  adviceTxt = '💡 Совет: Высокий шум (' + peakNoiseDb + ' дБА) — снизьте FPI радиаторов или замените турбину на осевой кулер.';
} else if (sim.isSingleChannel) {
  adviceTxt = '💡 Совет: ОЗУ работает в 1-канальном режиме — добавьте планку во второй канал (A + B) для прироста FPS.';
} else if (pm === 'battery') {
  adviceTxt = '💡 Режим от батареи: лимиты мощности снижены для автономности; переключите на «Сеть» для максимума FPS.';
}

reportBox.replaceChildren();
reportBox.style.display = 'flex';
const gridRep = el('div', 'bench-report-grid');
const addRep = (k, v, cls) => {
const r = el('div', 'row');
r.append(el('span', '', k), el('b', cls || '', v));
gridRep.append(r);
};
if (mode === 'ai_llm') {
const avgTok = +(tokSum / totalTicks).toFixed(1);
banner.textContent = '✓ ИИ-сценарий завершён! Средняя скорость: ' + avgTok + ' tok/s';
banner.style.color = '#2dd4bf';
        addRep('Генерация токенов:', avgTok + ' tok/s', 'ok');
        addRep('Пик темп. CPU / GPU:', peakCpuT + '°C / ' + (temps.hasGpu ? (peakGpuT + '°C') : 'N/A'), Math.max(peakCpuT, peakGpuT) >= 92 ? 'hot' : 'ok');
        addRep('Пик VRAM / VRM:', peakVramT + '°C / ' + peakVrmT + '°C', Math.max(peakVramT, peakVrmT) >= 95 ? 'hot' : 'ok');
        addRep('Шум СО (Пик / Средн.):', peakNoiseDb + ' / ' + avgNoiseDb + ' дБА', peakNoiseDb >= 48 ? 'hot' : 'ok');
        addRep('Режим питания:', pwrModeStr, pm === 'mains' ? 'ok' : 'warn');
} else if (mode === 'cpu_render') {
const avgPts = Math.round(renderPtsSum / totalTicks);
banner.textContent = '✓ Рендеринг завершён! Итоговый рейтинг: ' + avgPts + ' pts';
banner.style.color = '#60a5fa';
addRep('Средний балл рендера:', avgPts + ' pts', 'ok');
addRep('Пик CPU Package:', peakCpuT + ' °C', peakCpuT >= 92 ? 'hot' : 'ok');
addRep('Шум СО (Средн. / Пик):', avgNoiseDb + ' / ' + peakNoiseDb + ' дБА', peakNoiseDb >= 48 ? 'hot' : 'ok');
addRep('Пик нагрева VRM:', peakVrmT + ' °C', peakVrmT >= 100 ? 'hot' : 'ok');
} else {
const avgFps = Math.round(fpsSum / totalTicks);
const fgNote = fgMult > 1 && !hasNpuForFg ? ' (FG недоступен: нет NPU)' : (activeFg > 1 ? (' (FG x' + activeFg + ')') : '');
banner.textContent = '✓ Игровая сессия (' + resKey.toUpperCase() + ', ' + presetKey + ') • Средний FPS: ' + avgFps + fgNote;
banner.style.color = '#34d399';
addRep('Средний FPS' + fgNote + ':', avgFps + ' FPS', avgFps > 0 ? 'ok' : 'hot');
addRep('Пик CPU / GPU:', peakCpuT + '° / ' + (temps.hasGpu ? (peakGpuT + '°C') : 'N/A'), Math.max(peakCpuT, peakGpuT) >= 90 ? 'hot' : 'ok');
addRep('Шум СО (Средн. / Пик):', avgNoiseDb + ' / ' + peakNoiseDb + ' дБА', peakNoiseDb >= 48 ? 'hot' : 'ok');
addRep('Пик VRAM / VRM:', peakVramT + '° / ' + peakVrmT + '°C', (peakVramT >= 95 || peakVrmT >= 100) ? 'hot' : 'ok');
}
const tipLine = el('div', '', '💡 Наведите курсор мыши на график выше, чтобы посмотреть точную телеметрию по секундам.');
tipLine.style.cssText = 'font-size:11px;color:#94a3b8;margin-top:2px;';
      const runRecord = {
        ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        mode,
        res: resKey,
        preset: presetKey,
        fg: activeFg,
        rt: useRt,
        powerMode: state.powerMode || 'mains',
        wearCycles: state.wearEnabled ? Math.round(state.wearCycles || 0) : 0,
        summary: banner.textContent.replace('✓ ', ''),
        peaks: { cpuC: peakCpuT, gpuC: temps.hasGpu ? peakGpuT : null, vramC: peakVramT, vrmC: peakVrmT, noiseDb: peakNoiseDb }
      };

      let benchHistList = [];
      try {
        benchHistList = JSON.parse(localStorage.getItem('chipforge_bench_history') || '[]');
        if (!Array.isArray(benchHistList)) benchHistList = [];
      } catch (_) { benchHistList = []; }
      benchHistList.unshift(runRecord);
      if (benchHistList.length > 10) benchHistList.length = 10;
      try { localStorage.setItem('chipforge_bench_history', JSON.stringify(benchHistList)); } catch (_) {}

      const jsonBtn = el('button', '', '💾 Скачать отчёт JSON');
      jsonBtn.style.marginTop = '4px';
      jsonBtn.onclick = () => {
        const blob = new Blob([JSON.stringify({ current: runRecord, history: benchHistList }, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'benchmark_report_' + Date.now() + '.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 250);
      };

      const histBox = el('div', '');
      histBox.style.cssText = 'margin-top:6px;padding-top:6px;border-top:1px solid #1e293b;font-size:11px;color:#94a3b8;';
      histBox.append(el('b', '', '🕒 История последних прогонов (' + benchHistList.length + '/10):'));
      benchHistList.slice(0, 5).forEach(h => {
        const rowH = el('div', '', '[' + h.ts + '] ' + h.summary + ' • Пик: ' + h.peaks.cpuC + '°/' + (h.peaks.gpuC ?? '-') + '°C');
        rowH.style.marginTop = '2px';
        histBox.append(rowH);
      });
const mdBtn = el('button', '', '📋 Скопировать отчёт в Markdown');
mdBtn.style.marginTop = '4px';
mdBtn.onclick = () => {
          const mdText = '### Отчёт ChipForge Lab v4.2\n' +
            '- **Результат:** ' + banner.textContent.replace('✓ ', '') + '\n' +
            '- **Режим питания:** ' + pwrModeStr + '\n' +
            '- **Пик темп.:** CPU ' + peakCpuT + '°C | GPU ' + (temps.hasGpu ? (peakGpuT + '°C') : 'N/A') + ' | VRAM ' + peakVramT + '°C | VRM ' + peakVrmT + '°C\n' +
            '- **Шум СО:** пик ' + peakNoiseDb + ' дБА (средн. ' + avgNoiseDb + ' дБА)\n' +
            '- **Вердикт:** ' + adviceTxt.replace('💡 ', '');
  if (navigator.clipboard) navigator.clipboard.writeText(mdText);
  mdBtn.textContent = '✓ Скопировано в буфер обмена!';
  setTimeout(() => { mdBtn.textContent = '📋 Скопировать отчёт в Markdown'; }, 2000);
};
const adviceBox = el('div', '');
adviceBox.style.cssText = 'margin-top:6px;padding:6px 8px;background:#0f172a;border-left:3px solid #38bdf8;border-radius:4px;font-size:11px;color:#e0f2fe;';
adviceBox.textContent = adviceTxt;
reportBox.append(gridRep, adviceBox, tipLine, mdBtn, jsonBtn, histBox);
}
}, 200);
}
render();
})();
  /* === ОВЕРЛЕЙ ПРОИЗВОДИТЕЛЬНОСТИ ДВИЖКА (F2 + ШЕСТЕРЁНКА ЛИМИТА FPS) === */
  (function initPerfOverlay() {
    if (document.getElementById('perfHudOverlay')) return;
    state.fpsCap = state.fpsCap || 0; // 0 = Без лимита, 30, 60, 120
    let overlayVisible = false;
    let settingsOpen = false;

    const hud = document.createElement('div');
    hud.id = 'perfHudOverlay';
    hud.style.cssText = 'display:none;position:fixed;top:54px;right:16px;width:270px;background:rgba(9,13,22,0.94);border:1px solid #334155;border-radius:8px;padding:10px;z-index:9998;color:#e2e8f0;font-family:monospace;font-size:11px;box-shadow:0 10px 28px rgba(0,0,0,0.75);backdrop-filter:blur(6px);';

    const hdr = document.createElement('div');
    hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;border-bottom:1px solid #1e293b;padding-bottom:5px;';
    const title = document.createElement('b');
    title.textContent = '📊 Engine Monitor (F2)';
    title.style.color = '#38bdf8';

    const gearBtn = document.createElement('button');
    gearBtn.textContent = '⚙';
    gearBtn.title = 'Настройки лимита кадров';
    gearBtn.style.cssText = 'background:#1e293b;border:1px solid #475569;color:#f8fafc;border-radius:4px;padding:1px 6px;cursor:pointer;font-size:12px;';

    hdr.append(title, gearBtn);

    const cfgPanel = document.createElement('div');
    cfgPanel.style.cssText = 'display:none;background:#0f172a;border:1px solid #1e293b;border-radius:5px;padding:6px;margin-bottom:6px;';
    const cfgLbl = document.createElement('div');
    cfgLbl.textContent = 'Ограничение частоты кадров (FPS):';
    cfgLbl.style.cssText = 'font-size:10px;color:#94a3b8;margin-bottom:4px;';
    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:4px;';

    const capButtons = [];
    [
      { v: 30, t: '30' },
      { v: 60, t: '60' },
      { v: 120, t: '120' },
      { v: 0, t: '∞ Без лим.' }
    ].forEach(opt => {
      const b = document.createElement('button');
      b.textContent = opt.t;
      b.style.cssText = 'flex:1;font-size:10px;padding:3px 0;border-radius:4px;border:1px solid #334155;background:#1e293b;color:#cbd5e1;cursor:pointer;';
      b.onclick = () => {
        state.fpsCap = opt.v;
        updateCapButtons();
      };
      capButtons.push({ v: opt.v, el: b });
      btnRow.append(b);
    });

    const updateCapButtons = () => {
      capButtons.forEach(item => {
        const active = (state.fpsCap || 0) === item.v;
        item.el.style.background = active ? '#0284c7' : '#1e293b';
        item.el.style.color = active ? '#fff' : '#cbd5e1';
        item.el.style.borderColor = active ? '#38bdf8' : '#334155';
      });
    };
    updateCapButtons();
    cfgPanel.append(cfgLbl, btnRow);

    gearBtn.onclick = () => {
      settingsOpen = !settingsOpen;
      cfgPanel.style.display = settingsOpen ? 'block' : 'none';
    };

    const statsGrid = document.createElement('div');
    statsGrid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:4px 8px;margin-bottom:6px;line-height:1.35;';
    const sFps = document.createElement('div');
    const sPhys = document.createElement('div');
    const sCpu = document.createElement('div');
    const sMem = document.createElement('div');
    statsGrid.append(sFps, sPhys, sCpu, sMem);

    const gCanvas = document.createElement('canvas');
    gCanvas.width = 250;
    gCanvas.height = 54;
    gCanvas.style.cssText = 'width:100%;height:54px;background:#05080f;border:1px solid #1e293b;border-radius:4px;display:block;';

    hud.append(hdr, cfgPanel, statsGrid, gCanvas);
    document.body.appendChild(hud);

    window.addEventListener('keydown', e => {
      if (e.key === 'F2') {
        e.preventDefault();
        overlayVisible = !overlayVisible;
        hud.style.display = overlayVisible ? 'block' : 'none';
      }
    });

    const fpsHist = [];
    const physHist = [];
    let rafFrames = 0;
    let lastSecTs = performance.now();

    const countRaf = (now) => {
      rafFrames++;
      if (now - lastSecTs >= 500) {
        const dt = (now - lastSecTs) / 1000;
        const cap = state.fpsCap || 0;
        const rawFps = Math.round(rafFrames / dt);
        const shownFps = cap > 0 ? Math.min(cap, rawFps) : rawFps;
        const didRender = (window._renderFrameCount || 0) > 0;
        const rMs = didRender ? (window._lastRenderMs || 0.4) : 0.15;
        window._renderFrameCount = 0;

        const pMs = window._lastPhysMs || 0.8;
        const frameBudgetMs = cap > 0 ? (1000 / cap) : 16.6;
        const cpuPct = Math.min(100, Math.max(1, Math.round(((rMs + pMs) / frameBudgetMs) * 100)));

        let memTxt = 'N/A';
        if (performance && performance.memory) {
          const usedMb = (performance.memory.usedJSHeapSize / 1048576).toFixed(1);
          memTxt = usedMb + ' МБ';
        } else {
          memTxt = 'н/д';
        }
        if (overlayVisible) {
          sFps.innerHTML = 'FPS: <b style="color:#34d399">' + shownFps + (cap > 0 ? '/' + cap : '') + '</b>';
          sPhys.innerHTML = 'Физика: <b style="color:#fbbf24">' + pMs + ' мс</b>';
          sCpu.innerHTML = 'Поток CPU: <b style="color:' + (cpuPct > 75 ? '#f43f5e' : '#38bdf8') + '">' + cpuPct + '%</b>';
          sMem.innerHTML = 'Память: <b style="color:#c084fc">' + memTxt + '</b>';

          fpsHist.push(shownFps);
          physHist.push(pMs);
          if (fpsHist.length > 50) { fpsHist.shift(); physHist.shift(); }

          const ctx = gCanvas.getContext('2d');
          ctx.clearRect(0, 0, gCanvas.width, gCanvas.height);

          // Зелёная линия FPS
          ctx.strokeStyle = '#10b981';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          fpsHist.forEach((v, i) => {
            const x = (i / 49) * gCanvas.width;
            const y = gCanvas.height - 4 - (Math.min(144, v) / 144) * (gCanvas.height - 10);
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
          ctx.stroke();

          // Жёлтая линия времени кадра физики (мс)
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          physHist.forEach((v, i) => {
            const x = (i / 49) * gCanvas.width;
            const y = gCanvas.height - 4 - (Math.min(25, v) / 25) * (gCanvas.height - 10);
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
          ctx.stroke();
        }

        rafFrames = 0;
        lastSecTs = now;
      }
      requestAnimationFrame(countRaf);
    };
    requestAnimationFrame(countRaf);

  /* === КНОПКА НАСТРОЕК И МИНИ-ГАЙДА ПО ГОРЯЧИМ КЛАВИШАМ В ШАПКЕ === */
  /* === ОКНО НАСТРОЕК: ГОРЯЧИЕ КЛАВИШИ, МИНИ-ГАЙД И ПЕРСОНАЛИЗАЦИЯ ТЕМ (v3.2) === */
  (function initHelpAndSettingsModal() {
    const DEFAULT_THEME = {
      accent: '#38bdf8',
      border: '#334155',
      panelBg: '#0f172a',
      boardBg: '#070b12',
      text: '#e2e8f0',
      btnBg: '#1e293b'
    };

    const THEME_PRESETS = {
      default:   { name: 'Стандарт (Cyan Dark)',      ...DEFAULT_THEME },
      cyberpunk: { name: 'Киберпанк (Неон-Фиолет)',   accent: '#c084fc', border: '#581c87', panelBg: '#13091f', boardBg: '#090412', text: '#f3e8ff', btnBg: '#24113a' },
      emerald:   { name: 'Изумруд (Зелёная лаб.)',    accent: '#34d399', border: '#065f46', panelBg: '#071915', boardBg: '#040d0b', text: '#ecfdf5', btnBg: '#0d2e26' },
      amber:     { name: 'Янтарь / ROG (Тёплый)',     accent: '#fbbf24', border: '#78350f', panelBg: '#18100a', boardBg: '#0c0805', text: '#fef3c7', btnBg: '#291b12' }
    };

    let curTheme = Object.assign({}, DEFAULT_THEME);
    try {
      const saved = JSON.parse(localStorage.getItem('chipforge_ui_theme') || 'null');
      if (saved && typeof saved === 'object') Object.assign(curTheme, saved);
    } catch (_) {}

  function sanitizeHex(val, fallback) {
    return (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) ? val.trim() : fallback;
  }

  function applyUiTheme(th) {
    const src = (th && typeof th === 'object') ? th : {};
    curTheme = {
      accent:  sanitizeHex(src.accent,  DEFAULT_THEME.accent),
      border:  sanitizeHex(src.border,  DEFAULT_THEME.border),
      panelBg: sanitizeHex(src.panelBg, DEFAULT_THEME.panelBg),
      boardBg: sanitizeHex(src.boardBg, DEFAULT_THEME.boardBg),
      text:    sanitizeHex(src.text,    DEFAULT_THEME.text),
      btnBg:   sanitizeHex(src.btnBg,   DEFAULT_THEME.btnBg)
    };
    try { localStorage.setItem('chipforge_ui_theme', JSON.stringify(curTheme)); } catch (_) {}

      let st = document.getElementById('chipforgeCustomTheme');
      if (!st) {
        st = document.createElement('style');
        st.id = 'chipforgeCustomTheme';
        document.head.appendChild(st);
      }
      st.textContent = `
    :root {
      --bg: ${curTheme.boardBg} !important;
      --panel: ${curTheme.panelBg} !important;
      --card: ${curTheme.btnBg} !important;
      --border: ${curTheme.border} !important;
      --accent: ${curTheme.accent} !important;
      --text: ${curTheme.text} !important;
      --muted: ${curTheme.text}B3 !important;
    }
        body { background: ${curTheme.boardBg} !important; color: ${curTheme.text} !important; }
        .topbar, header, #leftPanel, #rightPanel, #bottomBar {
          background: ${curTheme.panelBg} !important;
          border-color: ${curTheme.border} !important;
          color: ${curTheme.text} !important;
        }
        .group, .stat-card, #v31LeftDrawer, #v31RightDrawer, #benchModal > div {
          background: ${curTheme.panelBg} !important;
          border-color: ${curTheme.border} !important;
          color: ${curTheme.text} !important;
        }
        .sec-title { color: ${curTheme.accent} !important; border-color: ${curTheme.border} !important; }
        button, select, input[type="text"] {
          background: ${curTheme.btnBg};
          border-color: ${curTheme.border};
          color: ${curTheme.text};
        }
        button.primary, .lvl-btn.active, .pal-btn.selected {
          border-color: ${curTheme.accent} !important;
          box-shadow: 0 0 0 1px ${curTheme.accent} !important;
        }
        #boardWrap { background: ${curTheme.boardBg} !important; }
      `;
    }

    applyUiTheme(curTheme);
  if (document.getElementById('btnMainSettings')) return;
    const topBar = document.querySelector('.topbar') || document.querySelector('header') || document.body;
    const gearMainBtn = document.createElement('button');
    gearMainBtn.id = 'btnMainSettings';
    gearMainBtn.textContent = '⚙ Настройки';
    gearMainBtn.title = 'Настройки оформления, горячие клавиши и мини-гайд (F1 / ?)';
    gearMainBtn.style.cssText = 'margin-left:6px;padding:4px 10px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;';

    const undoBtn = document.createElement('button');
    undoBtn.textContent = '↶';
    undoBtn.title = 'Отменить действие (Ctrl + Z)';
    undoBtn.style.cssText = 'margin-left:6px;padding:4px 8px;border-radius:6px;cursor:pointer;font-size:13px;font-weight:700;';
    undoBtn.onclick = () => { if (typeof undoState === 'function') undoState(); };

    const redoBtn = document.createElement('button');
    redoBtn.textContent = '↷';
    redoBtn.title = 'Повторить действие (Ctrl + Y / Ctrl + Shift + Z)';
    redoBtn.style.cssText = 'margin-left:4px;padding:4px 8px;border-radius:6px;cursor:pointer;font-size:13px;font-weight:700;';
    redoBtn.onclick = () => { if (typeof redoState === 'function') redoState(); };

    topBar.append(undoBtn, redoBtn, gearMainBtn);

    const backdrop = document.createElement('div');
    backdrop.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(2,6,23,0.78);z-index:10000;align-items:center;justify-content:center;backdrop-filter:blur(4px);';

    const box = document.createElement('div');
    box.style.cssText = 'width:560px;max-width:94vw;background:#0f172a;border:1px solid #334155;border-radius:10px;padding:16px;color:#e2e8f0;box-shadow:0 20px 50px rgba(0,0,0,0.85);font-size:12px;';

    const hdr = document.createElement('div');
    hdr.style.cssText = 'display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #1e293b;padding-bottom:8px;margin-bottom:10px;';
    const hTitle = document.createElement('b');
    hTitle.textContent = '⚙ Настройки и справочник (ChipForge Lab)';
    hTitle.style.cssText = 'font-size:14px;color:#38bdf8;';
    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = 'border-radius:5px;padding:2px 8px;cursor:pointer;';
    hdr.append(hTitle, closeBtn);

    // 3 вкладки: [Горячие клавиши] | [Мини-гайд] | [Персонализация]
    const tabsRow = document.createElement('div');
    tabsRow.style.cssText = 'display:flex;gap:6px;margin-bottom:10px;';
    const tabKeys = document.createElement('button');
    tabKeys.textContent = '⌨ Клавиши';
    const tabGuide = document.createElement('button');
    tabGuide.textContent = '📖 Мини-гайд';
    const tabTheme = document.createElement('button');
    tabTheme.textContent = '🎨 Персонализация';
    [tabKeys, tabGuide, tabTheme].forEach(b => {
      b.style.cssText = 'flex:1;padding:6px;border-radius:6px;border:1px solid #334155;cursor:pointer;font-weight:700;font-size:12px;';
    });
    tabsRow.append(tabKeys, tabGuide, tabTheme);

    const contentArea = document.createElement('div');
    contentArea.style.cssText = 'max-height:360px;overflow-y:auto;line-height:1.45;';

    const setActiveTab = (activeBtn) => {
      [tabKeys, tabGuide, tabTheme].forEach(b => {
        b.style.background = (b === activeBtn) ? '#0284c7' : '#1e293b';
        b.style.color = (b === activeBtn) ? '#fff' : '#cbd5e1';
      });
    };

    const renderKeysTab = () => {
      setActiveTab(tabKeys);
      const rows = [
        ['Tab (на Уровне 0)', 'Быстрое переключение: Редактор формы платы ↔ Расстановка деталей'],
        ['R', 'Поворот выбранного блока, слота M.2 (0/90/180/270°), планки или сопла кулера'],
        ['Ctrl + D', 'Дублировать выбранный блок, чиплет, модуль памяти или элемент СО'],
        ['Ctrl + Z / Ctrl + Y', 'Отменить действие (Undo) и вернуть шаг вперёд (Redo)'],
        ['[ / ] / Esc', 'Свернуть/развернуть левую и правую шторки параметров или закрыть их'],
        ['Ctrl + Колёсико мыши', 'Плавное масштабирование (Зум) от центра рабочей доски на любом уровне'],
        ['Shift + Колёсико мыши', 'Горизонтальная прокрутка (влево / вправо) большой платы или кристалла'],
        ['ЛКМ (зажать и тянуть)', 'Перемещение блоков, чиплетов, углов полигона платы и узлов трубок'],
        ['ПКМ по элементу / точке', 'Удалить блок, модуль, трассу, узел или сбросить элемент'],
        ['ПКМ по грани платы', 'Добавить новую точку изгиба контура платы (в режиме «Форма платы»)'],
        ['Enter / ПКМ (Уровень -1)', 'Завершить прокладку тепловой трубки (Escape — отменить)'],
        ['Shift + ЛКМ по кулеру', 'Повернуть направление выдува турбины / вентилятора на 90°'],
        ['F1 / ? / F2', 'F1 или ? — открыть Настройки • F2 — монитор FPS, физики и памяти движка']
      ];
      contentArea.innerHTML = rows.map(r =>
        '<div style="display:flex;justify-content:space-between;gap:10px;padding:5px 6px;border-bottom:1px solid #1e293b;">' +
        '<kbd style="background:#1e293b;border:1px solid #475569;padding:2px 6px;border-radius:4px;color:#fbbf24;font-family:monospace;white-space:nowrap;">' + r[0] + '</kbd>' +
        '<span style="color:#cbd5e1;text-align:right;">' + r[1] + '</span></div>'
      ).join('');
    };

    const renderGuideTab = () => {
      setActiveTab(tabGuide);
      contentArea.innerHTML =
        '<div style="display:flex;flex-direction:column;gap:8px;color:#cbd5e1;">' +
        '<div style="background:#0c4a6e;border:1px solid #0284c7;padding:8px;border-radius:6px;"><b style="color:#7dd3fc;">🚀 С чего начать за 60 секунд:</b><br>' +
        '1) Выберите готовый пресет вверху или поставьте <b>Сокет</b> на плате (Ур. 0).<br>' +
        '2) Двойным кликом зайдите внутрь кристалла (Ур. 2) и разместите <b>P/E-ядра или GPU</b>.<br>' +
        '3) На плате (Ур. 0) поставьте <b>фазы питания VRM</b>, <b>память ОЗУ/VRAM</b> и <b>порт БП</b>.<br>' +
        '4) На Уровне -1 накройте чипы <b>медной пяткой или VC</b>, протяните <b>трубки</b> к <b>радиатору</b> и поставьте <b>кулер</b>.<br>' +
        '5) Нажмите <b>«Бенчмарк»</b> в шапке или <b>«🌊 Тепловая волна»</b> для проверки охлаждения!</div>' +
        '<div style="background:#1e293b;padding:8px;border-radius:6px;"><b style="color:#38bdf8;">◈ Уровень 2 (Кристалл):</b> Размещайте P/E-ядра, GPU-кластеры, RT, NPU и кэш L3. Двойной клик по чиплету на Уровне 1 открывает его изнутри.</div>' +
        '<div style="background:#1e293b;padding:8px;border-radius:6px;"><b style="color:#34d399;">▣ Уровень 1 (Подложка):</b> Компонуйте чиплеты (EMIB / CoWoS), следите за выходом годных кристаллов (модель Мёрфи) и лимитами PL.</div>' +
         '<div style="background:#1e293b;padding:8px;border-radius:6px;"><b style="color:#fbbf24;">⊞ Уровень 0 (Плата PCB):</b> Задавайте форму платы точками Безье (Tab), ставьте слоты M.2 и ОЗУ (каналы A+B дают 2-канал), VRM, порты БП и коннектор АКБ.</div>' +
         '<div style="background:#1e293b;padding:8px;border-radius:6px;"><b style="color:#f472b6;">❄ Уровень -1 (Охлаждение):</b> Накрывайте чипы медными пятками или VC, тяните изогнутые трубки к радиаторам, ставьте кулеры и проверяйте высоту СО по оси Z.</div>' +
       '</div>';

  };
const renderThemeTab = () => {
setActiveTab(tabTheme);
contentArea.replaceChildren();
const presetsBar = document.createElement('div');
presetsBar.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;';
Object.values(THEME_PRESETS).forEach(pr => {
const pb = document.createElement('button');
pb.textContent = '🎨 ' + pr.name;
pb.style.cssText = 'padding:6px 8px;border-radius:6px;cursor:pointer;font-size:11px;font-weight:600;text-align:left;';
pb.onclick = () => {
applyUiTheme(pr);
renderThemeTab();
};
presetsBar.appendChild(pb);
});
contentArea.appendChild(presetsBar);
const fields = [
{ key: 'accent',  label: 'Акцент (кнопки, заголовки, активные рамки)' },
{ key: 'border',  label: 'Цвет рамок и контуров панелей' },
{ key: 'panelBg', label: 'Фон панелей, карточек и шторок' },
{ key: 'btnBg',   label: 'Фон кнопок и полей ввода' },
{ key: 'boardBg', label: 'Фон рабочей области' },
{ key: 'text',    label: 'Цвет основного текста' }
];
fields.forEach(f => {
const row = document.createElement('div');
row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:5px 8px;background:#1e293b;border-radius:6px;margin-bottom:5px;';
const lbl = document.createElement('span');
lbl.textContent = f.label;
const inp = document.createElement('input');
inp.type = 'color';
inp.value = curTheme[f.key] || DEFAULT_THEME[f.key];
inp.style.cssText = 'width:42px;height:24px;border:none;background:transparent;cursor:pointer;';
inp.oninput = () => {
curTheme[f.key] = inp.value;
applyUiTheme(curTheme);
};
row.append(lbl, inp);
contentArea.appendChild(row);
});
const ioRow = document.createElement('div');
ioRow.style.cssText = 'display:flex;gap:6px;margin-top:10px;';
const expBtn = document.createElement('button');
expBtn.textContent = '💾 Экспорт темы (JSON)';
expBtn.style.cssText = 'flex:1;padding:6px;border-radius:6px;cursor:pointer;font-weight:600;';
expBtn.onclick = () => {
const blob = new Blob([JSON.stringify({ app: 'ChipForgeTheme', version: '3.2', theme: curTheme }, null, 2)], { type: 'application/json;charset=utf-8' });
const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = 'chipforge_theme_' + Date.now() + '.json';
a.click();
setTimeout(() => URL.revokeObjectURL(url), 250);
};
const fileInp = document.createElement('input');
fileInp.type = 'file';
fileInp.accept = '.json,application/json';
fileInp.style.display = 'none';
fileInp.onchange = e => {
const f = e.target.files && e.target.files[0];
if (!f) return;
const r = new FileReader();
r.onload = () => {
try {
const parsed = JSON.parse(r.result);
const loadedTh = parsed.theme || parsed;
applyUiTheme(loadedTh);
renderThemeTab();
if (typeof showToast === 'function') showToast('✓ Тема оформления загружена!');
} catch (_) {
alert('Не удалось прочитать JSON-файл темы.');
}
};
r.readAsText(f);
};
const impBtn = document.createElement('button');
impBtn.textContent = '📂 Импорт темы (JSON)';
impBtn.style.cssText = 'flex:1;padding:6px;border-radius:6px;cursor:pointer;font-weight:600;';
impBtn.onclick = () => { fileInp.value = ''; fileInp.click(); };
const rstBtn = document.createElement('button');
rstBtn.textContent = '↺ Сброс';
rstBtn.style.cssText = 'padding:6px 10px;border-radius:6px;cursor:pointer;';
rstBtn.onclick = () => {
applyUiTheme(DEFAULT_THEME);
renderThemeTab();
};
ioRow.append(expBtn, impBtn, rstBtn, fileInp);
contentArea.appendChild(ioRow);
};
tabKeys.onclick = renderKeysTab;
tabGuide.onclick = renderGuideTab;
tabTheme.onclick = renderThemeTab;
renderKeysTab();
const toggleModal = (show) => { backdrop.style.display = show ? 'flex' : 'none'; };
gearMainBtn.onclick = () => toggleModal(true);
closeBtn.onclick = () => toggleModal(false);
backdrop.onclick = e => { if (e.target === backdrop) toggleModal(false); };
window.addEventListener('keydown', e => {
if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'SELECT' || document.activeElement.tagName === 'TEXTAREA')) return;
if (e.key === 'F1' || e.key === '?') {
e.preventDefault();
toggleModal(backdrop.style.display !== 'flex');
} else if (e.key === 'Escape' && backdrop.style.display === 'flex') {
toggleModal(false);
}
});
box.append(hdr, tabsRow, contentArea);
backdrop.appendChild(box);
document.body.appendChild(backdrop);
})();

})();
