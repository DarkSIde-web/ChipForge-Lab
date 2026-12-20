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
  document.getElementById('btnHeatmap').onclick = () => { state.heatmapMode = !state.heatmapMode; render(); };

  // Управление зумом
  const setZoom = (nz) => {
    state.zoom = Math.max(0.4, Math.min(2.5, +nz.toFixed(2)));
    render();
  };
  document.getElementById('btnZoomOut').onclick = () => setZoom((state.zoom || 1) - 0.15);
  document.getElementById('btnZoomIn').onclick = () => setZoom((state.zoom || 1) + 0.15);
  document.getElementById('zoomLabel').onclick = () => setZoom(1.0);

  const wrap = document.getElementById('boardWrap');
  if (wrap) {
    wrap.addEventListener('wheel', e => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setZoom((state.zoom || 1) + (e.deltaY < 0 ? 0.12 : -0.12));
      }
    }, { passive: false });
  }

  // Горячие клавиши
  window.addEventListener('keydown', e => {
    if (e.key === 'Tab' && state.level === 0) {
      e.preventDefault();
      state.pcbTool = state.pcbTool === 'poly' ? 'ram' : 'poly';
      render();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      duplicateSelected();
      return;
    }
    if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'SELECT')) return;
    const k = e.key.toLowerCase();

    if (k === 'r') {
      if (state.level === 2) {
        const c = getActiveChiplet();
        const b = c ? c.blocks.find(x => x.id === state.selectedBlockId) : null;
        if (c && b && b.w !== b.h) {
          const nw = b.h, nh = b.w;
          if (b.x + nw <= c.w && b.y + nh <= c.h && !c.blocks.some(o => o.id !== b.id && rectsOverlap({ x: b.x, y: b.y, w: nw, h: nh }, o))) {
            b.w = nw; b.h = nh; render();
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
  let lastGraphSnapshot = null;
  let hoverTickIdx = -1;

  const stopBench = () => {
    if (timer) { clearInterval(timer); timer = null; }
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
    bModeSel.onchange = () => { syncBenchControls(); resetBenchPreview(); }
  if (bModeSel) bModeSel.onchange = syncBenchControls;
  syncBenchControls();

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
const prevWorkload = state.workload;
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
const f = ((state.boostEnabled ? b.boost : b.base) / 1000) * totLim;
rawGpuPower += f * 62 * ((b.w * b.h) / 6) * nBonus * (1 + (b.l2 || 4096) / 16384);
} else if (b.type === 'npu') {
rawNpuTops += (b.w * b.h) * 64 * nBonus * totLim;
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
let curCpuT = 40, curGpuT = 40;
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
cpuDemand = 0.78; gpuDemand = 1.05;
banner.style.color = '#c084fc';
} else {
state.workload = 'allcore';
sceneName = 'Финальный босс (CPU+GPU Стресс)';
cpuDemand = 1.0; gpuDemand = 1.05;
banner.style.color = '#f87171';
}
banner.textContent = 'ИГРОВАЯ СЕССИЯ (' + Math.round(prog * 100) + '%): ' + sceneName;
}
state.lastMaxTemp = Math.round(Math.max(curCpuT, curGpuT));
const sim = simulate();
const temps = getSeparateTemps(sim);
const targetCpu = Math.min(115, 36 + (temps.cpuT - 36) * cpuDemand);
const targetGpu = temps.hasGpu ? Math.min(115, 36 + (temps.gpuT - 36) * gpuDemand) : 36;
const heatSoak = durSec > 15 ? (prog * (durSec === 60 ? 5.5 : 2.8)) : 0;
curCpuT += ((targetCpu + heatSoak) - curCpuT) * thermalInertia + (Math.random() * 0.9 - 0.45);
curGpuT += ((targetGpu + heatSoak) - curGpuT) * thermalInertia + (Math.random() * 0.9 - 0.45);
const rCpuT = Math.round(curCpuT), rGpuT = Math.round(curGpuT);
const maxChipT = Math.max(rCpuT, rGpuT);
if (rCpuT > peakCpuT) peakCpuT = rCpuT;
if (rGpuT > peakGpuT) peakGpuT = rGpuT;
if (sim.maxRamTemp > peakVramT) peakVramT = sim.maxRamTemp;
if (sim.maxVrmTemp > peakVrmT) peakVrmT = sim.maxVrmTemp;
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
state.workload = prevWorkload;
if (wSel) wSel.value = prevWorkload;
render();
const avgNoiseDb = +(noiseSum / totalTicks).toFixed(1);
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
addRep('Пик CPU / GPU:', peakCpuT + '° / ' + (temps.hasGpu ? (peakGpuT + '°C') : 'N/A'), maxChipT >= 90 ? 'hot' : 'ok');
addRep('Шум СО (Средн. / Пик):', avgNoiseDb + ' / ' + peakNoiseDb + ' дБА', peakNoiseDb >= 48 ? 'hot' : 'ok');
addRep('Пик VRAM / VRM:', peakVramT + '° / ' + peakVrmT + '°C', (peakVramT >= 95 || peakVrmT >= 100) ? 'hot' : 'ok');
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
reportBox.append(gridRep, tipLine);
}
}, 200);
}
render();
})();