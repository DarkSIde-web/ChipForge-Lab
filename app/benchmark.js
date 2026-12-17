/* === КОМПЛЕКСНЫЙ И ИИ-БЕНЧМАРК (CPU / GPU / NPU) + ШУМ И КРИВАЯ КУЛЕРОВ === */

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

  // Управление зумом (кнопки и Ctrl + колесико мыши)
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
      } else if (state.level === 0 && (state.pcbTool === 'ram' || state.pcbTool === 'choke' || state.pcbTool === 'ssd' || state.pcbTool === 'wifi')) {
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

  // Сохранение / загрузка JSON
  document.getElementById('btnSaveJson').onclick = exportProjectJson;
  const fInp = document.getElementById('fileInputJson');
  document.getElementById('btnLoadJson').onclick = () => {
    fInp.value = '';
    fInp.click();
  };
  fInp.onchange = e => { if (e.target.files && e.target.files[0]) importProjectJson(e.target.files[0]); };
  const pSel = document.getElementById('presetSel');
  if (pSel) {
    pSel.onchange = () => {
      if (pSel.value) {
        loadPreset(pSel.value);
        pSel.value = '';
      }
    };
  }
    const btnAb = document.getElementById('btnAbPin');
  if (btnAb) btnAb.onclick = toggleAbBaseline;
  // === БЕНЧМАРК ===
  const modal = document.getElementById('benchModal');
  const banner = document.getElementById('benchBanner');
  const reportBox = document.getElementById('benchReport');
  const runBtn = document.getElementById('btnBenchRun');
  const canvas = document.getElementById('benchCanvas');
  let timer = null;

  const stopBench = () => {
    if (timer) { clearInterval(timer); timer = null; }
    runBtn.disabled = false;
    runBtn.textContent = 'Запустить снова';
  };

  document.getElementById('btnBenchOpen').onclick = () => { modal.style.display = 'flex'; startSuite(); };
  document.getElementById('btnBenchClose').onclick = () => { stopBench(); modal.style.display = 'none'; };
  runBtn.onclick = startSuite;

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

  function startSuite() {
    stopBench();
    runBtn.disabled = true;
    reportBox.style.display = 'none';

    const prevWorkload = state.workload;
    const mode = document.getElementById('benchModeSel').value;
    const resMult = parseFloat(document.getElementById('benchResSel').value);
    const durSec = parseInt(document.getElementById('benchDurSel').value, 10) || 12;
    const useRt = document.getElementById('benchRtChk').checked;

    const totalTicks = durSec * 5; // 5 тиков в секунду (каждые 200 мс)
    const thermalInertia = durSec === 12 ? 0.22 : durSec === 30 ? 0.11 : 0.065;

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

    const cacheGain = 1 + ((baseSim.hitRate || 60) / 210);
    const icPen = state.sockets.some(s => s.chiplets.length > 1) ? (1 - (baseSim.icLat || 6) * 0.005) : 1;
    const latPen = Math.max(0.78, 1 - Math.max(0, (baseSim.totalMemLatency || 65) - 65) * 0.003);
    const rtMult = useRt ? (1 - Math.max(0.05, 0.36 - (baseSim.totalRT || 0) * 0.004) + Math.min(0.28, rawNpuTops * 0.0012)) : 1.0;

    let tick = 0;
    let curCpuT = 40, curGpuT = 40;
    let peakCpuT = 40, peakGpuT = 40, peakVramT = 40, peakVrmT = 40;
    let peakNoiseDb = 0, noiseSum = 0;
    let cpuScoreSum = 0, gpuScoreSum = 0, combFpsSum = 0, tokSum = 0;
    let stage1Ticks = 0, stage2Ticks = 0, stage3Ticks = 0;
    let histPerf = Array.of(), histTemp = Array.of(), histNoise = Array.of();

    const mFpsLbl = document.getElementById('bmFpsLbl');
    const mFps = document.getElementById('bmFps');
    const mCpuT = document.getElementById('bmCpuT');
    const mNoise = document.getElementById('bmNoise');
    const mPwr = document.getElementById('bmPwr');

    mFpsLbl.textContent = mode === 'ai_llm' ? 'Скорость LLM (NPU)' : 'FPS / Скорость';

    timer = setInterval(() => {
      tick++;
      const prog = tick / totalTicks;

      if (mode === 'ai_llm') {
        state.workload = 'allcore';
        const modelSizeName = resMult === 1.0 ? 'Llama-8B (Q4)' : resMult === 0.65 ? 'Qwen-32B (Q4)' : 'Llama-70B (Q4)';
        banner.textContent = 'ИИ-ТЕСТ (' + Math.round(prog * 100) + '%): Генерация токенов ' + modelSizeName + ' на NPU...';
        banner.style.color = '#2dd4bf';
      } else {
        const stage = prog <= 0.33 ? 1 : prog <= 0.66 ? 2 : 3;
        if (stage === 1) {
          state.workload = 'allcore';
          banner.textContent = 'ЭТАП 1 / 3 (' + Math.round(prog * 100) + '%): Тест процессора (CPU Multi-Core)...';
          banner.style.color = '#60a5fa';
        } else if (stage === 2) {
          state.workload = 'gaming';
          banner.textContent = 'ЭТАП 2 / 3 (' + Math.round(prog * 100) + '%): Графический тест (GPU + Ray Tracing)...';
          banner.style.color = '#c084fc';
        } else {
          state.workload = 'allcore';
          banner.textContent = 'ЭТАП 3 / 3 (' + Math.round(prog * 100) + '%): Совместный стресс-тест CPU + GPU...';
          banner.style.color = '#f87171';
        }
      }

      // Передаем текущую температуру прогрева в кривую вентиляторов и пересчитываем физику!
      state.lastMaxTemp = Math.round(Math.max(curCpuT, curGpuT));
      const sim = simulate();
      const temps = getSeparateTemps(sim);

      let targetCpu = temps.cpuT, targetGpu = temps.gpuT;
      if (mode === 'suite') {
        const stage = prog <= 0.33 ? 1 : prog <= 0.66 ? 2 : 3;
        targetCpu = stage === 1 ? temps.cpuT : stage === 2 ? Math.max(44, temps.cpuT * 0.72) : Math.min(115, temps.cpuT + 5);
        targetGpu = stage === 1 ? 42 : stage === 2 ? temps.gpuT : Math.min(115, temps.gpuT + 6);
      } else {
        // В ИИ-тесте активно греются NPU, GPU-тензоры и память VRAM/ОЗУ
        targetCpu = Math.max(45, temps.cpuT * 0.78);
targetGpu = Math.min(115, temps.gpuT * 0.92 + 4);
}
// При длительном тесте (30-60с) радиаторы постепенно насыщаются теплом (+до 5°C к концу)
const heatSoak = durSec > 12 ? (prog * (durSec === 60 ? 5.5 : 3.0)) : 0;
curCpuT += ((targetCpu + heatSoak) - curCpuT) * thermalInertia + (Math.random() * 1.1 - 0.55);
curGpuT += ((targetGpu + heatSoak) - curGpuT) * thermalInertia + (Math.random() * 1.1 - 0.55);
const rCpuT = Math.round(curCpuT), rGpuT = Math.round(curGpuT);
const maxChipT = Math.max(rCpuT, rGpuT);
if (rCpuT > peakCpuT) peakCpuT = rCpuT;
if (rGpuT > peakGpuT) peakGpuT = rGpuT;
if (sim.maxRamTemp > peakVramT) peakVramT = sim.maxRamTemp;
if (sim.maxVrmTemp > peakVrmT) peakVrmT = sim.maxVrmTemp;
const curNoise = sim.totalNoiseDb || 0;
if (curNoise > peakNoiseDb) peakNoiseDb = curNoise;
noiseSum += curNoise;
// Средние обороты кулеров
const fans = state.coolFans || Array.of();
const avgFanRpm = fans.length
? Math.round(fans.reduce((acc, f) => acc + (f.liveRpmPct !== undefined ? f.liveRpmPct : f.rpmPct), 0) / fans.length)
: 0;
const cpuThrot = rCpuT > 92 ? Math.max(0.55, 1 - (rCpuT - 92) * 0.035) : 1.0;
const gpuThrot = rGpuT > 90 ? Math.max(0.55, 1 - (rGpuT - 90) * 0.035) : 1.0;
const bwFactor = Math.min(1.05, ((sim.peakBW || 100) * cacheGain) / Math.max(45, rawGpuPower * 1.35 + rawCpuPower * 0.3));
let curVal = 0;
if (mode === 'ai_llm') {
// Генерация токенов LLM упирается в пропускную способность памяти (чтение весов) и мощность NPU + GPU
const memAvailableGB = (sim.gpuMemGB || 0) + (sim.cpuMemGB || 0) * 0.65;
const reqMemGB = resMult === 1.0 ? 6 : resMult === 0.65 ? 20 : 42;
const memFitPen = memAvailableGB >= reqMemGB ? 1.0 : Math.max(0.25, memAvailableGB / reqMemGB);
const computeTok = (rawNpuTops * 0.22 + rawGpuPower * 0.14) * resMult;
const bwTok = ((sim.peakBW || 80) * 0.28) * resMult;
const rawTok = Math.min(computeTok * 1.25, (computeTok * 0.45 + bwTok * 0.55)) * memFitPen * gpuThrot * (0.97 + Math.random() * 0.06);
const tokPerSec = Math.max(2, +rawTok.toFixed(1));
tokSum += tokPerSec;
curVal = tokPerSec;
mFps.textContent = tokPerSec + ' tok/s';
} else {
const stage = prog <= 0.33 ? 1 : prog <= 0.66 ? 2 : 3;
if (stage === 1) {
stage1Ticks++;
const pts = Math.round(rawCpuPower * cacheGain * icPen * latPen * cpuThrot * 18 * (0.97 + Math.random() * 0.06));
cpuScoreSum += pts;
curVal = Math.round(pts / 110);
mFps.textContent = pts + ' pts';
} else if (stage === 2) {
stage2Ticks++;
const fps = Math.max(8, Math.round(rawGpuPower * resMult * bwFactor * rtMult * gpuThrot * 0.88 * (0.96 + Math.random() * 0.08)));
gpuScoreSum += fps * 125;
curVal = fps;
mFps.textContent = fps + ' FPS';
} else {
stage3Ticks++;
const cpuFps = Math.max(12, rawCpuPower * cacheGain * icPen * latPen * cpuThrot * 0.74);
const gpuFps = Math.max(8, rawGpuPower * resMult * bwFactor * rtMult * gpuThrot * 0.84);
const combFps = Math.round(Math.min(cpuFps * 1.12, gpuFps) * (0.96 + Math.random() * 0.08));
combFpsSum += combFps;
curVal = combFps;
mFps.textContent = combFps + ' FPS';
}
}
mCpuT.textContent = rCpuT + '° / ' + rGpuT + '°C';
mCpuT.className = maxChipT >= 92 ? 'hot' : maxChipT >= 80 ? 'warn' : 'ok';
mNoise.textContent = curNoise > 0 ? (avgFanRpm + '% • ' + curNoise + ' дБА') : '0% • 0 дБА';
mNoise.className = curNoise >= 48 ? 'hot' : curNoise >= 38 ? 'warn' : 'ok';
mPwr.textContent = sim.totalPwr + 'Вт / ' + sim.maxVrmTemp + '°';
histPerf.push(curVal);
histTemp.push(maxChipT);
histNoise.push(curNoise);
// Отрисовка живого графика (Скорость + Температура + Шум дБА)
const ctx = canvas.getContext('2d');
ctx.clearRect(0, 0, canvas.width, canvas.height);
ctx.strokeStyle = '#1f2430'; ctx.lineWidth = 1;
for (let g = 1; g < 4; g++) { ctx.beginPath(); ctx.moveTo(0, g * 44); ctx.lineTo(580, g * 44); ctx.stroke(); }
if (mode === 'suite') {
ctx.strokeStyle = '#374151'; ctx.setLineDash(Array.of(4, 4));
Array.of(193, 386).forEach(vx => { ctx.beginPath(); ctx.moveTo(vx, 0); ctx.lineTo(vx, 175); ctx.stroke(); });
ctx.setLineDash(Array.of());
}
const drawLine = (arr, maxV, col, w) => {
ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
arr.forEach((v, i) => {
const x = (i / Math.max(1, totalTicks - 1)) * 570 + 5;
const y = 165 - (Math.min(maxV, v) / maxV) * 145;
if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
});
ctx.stroke();
};
const maxPerf = Math.max(120, ...histPerf) * 1.15;
drawLine(histPerf, maxPerf, '#10b981', 2.5);
drawLine(histTemp, 115, '#f43f5e', 2);
drawLine(histNoise, 65, '#38bdf8', 1.8);
ctx.font = '11px sans-serif';
ctx.fillStyle = '#10b981'; ctx.fillText(mode === 'ai_llm' ? '— Токены/сек' : '— FPS / Скорость', 10, 15);
ctx.fillStyle = '#f43f5e'; ctx.fillText('— Пик темп. (°C)', 135, 15);
ctx.fillStyle = '#38bdf8'; ctx.fillText('— Шум СО (дБА)', 255, 15);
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
const aiScore = Math.round(avgTok * (resMult === 1.0 ? 85 : resMult === 0.65 ? 210 : 480));
banner.textContent = '✓ ИИ-тест (' + durSec + 'с) завершен! Средняя скорость: ' + avgTok + ' tok/s (' + aiScore + ' AI pts)';
banner.style.color = '#2dd4bf';
const rTitle = el('div', '', 'Отчет ИИ-бенчмарка LLM (' + durSec + ' сек • NPU: ' + Math.round(rawNpuTops) + ' TOPS)');
rTitle.style.cssText = 'font-weight:700;font-size:13px;color:#fff;border-bottom:1px solid #2c3240;padding-bottom:4px;';
addRep('Генерация токенов:', avgTok + ' tok/s', 'ok');
addRep('Пик темп. CPU / GPU:', peakCpuT + '° / ' + peakGpuT + '°C', Math.max(peakCpuT, peakGpuT) >= 90 ? 'hot' : 'ok');
addRep('Шум СО (Средн. / Пик):', avgNoiseDb + ' / ' + peakNoiseDb + ' дБА', peakNoiseDb >= 48 ? 'hot' : peakNoiseDb >= 38 ? 'warn' : 'ok');
addRep('Пик VRAM / VRM:', peakVramT + '° / ' + peakVrmT + '°C', (peakVramT >= 95 || peakVrmT >= 100) ? 'hot' : 'ok');
let verdict = 'Отличный ИИ-ускоритель: NPU и пропускная способность памяти сбалансированы.';
if (rawNpuTops < 64) verdict = 'На плате мало или нет тензорных блоков NPU — генерация идет силами шейдеров.';
else if (peakNoiseDb >= 48) verdict = 'Система охлаждения слишком шумная (' + peakNoiseDb + ' дБА) — смягчите кривую кулеров или добавьте радиатор.';
else if (Math.max(peakCpuT, peakGpuT) >= 90) verdict = 'Тепловой троттлинг при длительном прогоне (' + durSec + 'с)! Усильте отвод тепла.';
const vLine = el('div', '', 'Вердикт: ' + verdict);
vLine.style.cssText = 'font-size:11px;color:#fbbf24;margin-top:2px;';
reportBox.append(rTitle, gridRep, vLine);
} else {
const avgCpuScore = Math.round(cpuScoreSum / Math.max(1, stage1Ticks));
const avgGpuScore = Math.round(gpuScoreSum / Math.max(1, stage2Ticks));
const avgCombFps = Math.round(combFpsSum / Math.max(1, stage3Ticks));
const totalScore = Math.round((avgCpuScore * 0.35) + (avgGpuScore * 0.5) + (avgCombFps * 45));
banner.textContent = '✓ Тест (' + durSec + 'с) завершен! Рейтинг: ' + totalScore + ' баллов • Пик шума: ' + peakNoiseDb + ' дБА';
banner.style.color = '#34d399';
const rTitle = el('div', '', 'Итоговый отчет (' + durSec + ' сек • ' + (useRt ? 'RT + DLSS' : 'Raster') + ')');
rTitle.style.cssText = 'font-weight:700;font-size:13px;color:#fff;border-bottom:1px solid #2c3240;padding-bottom:4px;';
addRep('Баллы CPU (Этап 1):', avgCpuScore + ' pts', 'ok');
addRep('Пик темп. CPU / GPU:', peakCpuT + '° / ' + peakGpuT + '°C', Math.max(peakCpuT, peakGpuT) >= 90 ? 'hot' : 'ok');
addRep('Баллы GPU (Этап 2):', avgGpuScore + ' pts', 'ok');
addRep('Шум СО (Средн. / Пик):', avgNoiseDb + ' / ' + peakNoiseDb + ' дБА', peakNoiseDb >= 48 ? 'hot' : peakNoiseDb >= 38 ? 'warn' : 'ok');
addRep('Совместный FPS (Этап 3):', avgCombFps + ' FPS', 'ok');
addRep('Пик VRAM / VRM:', peakVramT + '° / ' + peakVrmT + '°C', (peakVramT >= 95 || peakVrmT >= 100) ? 'hot' : 'ok');
let verdict = 'Отличный баланс производительности, тишины и температур.';
if (peakCpuT >= 92 || peakGpuT >= 90) verdict = 'Перегрев чипов в совместной нагрузке! Поднимите кривую кулеров или усильте радиаторы.';
else if (peakNoiseDb >= 48) verdict = 'Высокий уровень шума (' + peakNoiseDb + ' дБА)! Попробуйте снизить макс. обороты кривой или FPI радиатора.';
else if (peakVrmT >= 100 || peakVramT >= 95) verdict = 'Перегрев обвязки (VRAM или VRM)! Накройте их пластинами с термопрокладками.';
else if (bwFactor < 0.82) verdict = 'Упор в пропускную способность памяти! Увеличьте ширину шины VRAM или L3-кэш.';
const vLine = el('div', '', 'Вердикт: ' + verdict);
vLine.style.cssText = 'font-size:11px;color:#fbbf24;margin-top:2px;';
reportBox.append(rTitle, gridRep, vLine);
}
       const mdBtn = el('button', '', '📋 Скопировать отчёт в Markdown');
        mdBtn.style.marginTop = '4px';
        mdBtn.onclick = () => {
          const nodesList = Array.from(new Set(state.sockets.flatMap(s => s.chiplets.map(c => c.node + 'нм')))).join(' + ');
          const mdText = '### Отчёт ChipForge Lab\n' +
            '- **Конфигурация:** ' + state.sockets.length + ' сокета (' + nodesList + '), ' + sim.totalArea + ' мм²\n' +
            '- **Память:** ОЗУ ' + sim.cpuMemGB + ' ГБ (' + sim.cpuBus + '-bit) | VRAM ' + sim.gpuMemGB + ' ГБ (' + sim.gpuBus + '-bit, ' + sim.peakBW + ' ГБ/с)\n' +
            '- **Охлаждение и шум:** отвод ' + sim.coolingPerf.effectiveCoolingW + ' Вт | пик шума ' + peakNoiseDb + ' дБА\n' +
            '- **Результат (' + durSec + 'с):** ' + banner.textContent.replace('✓ ', '') + '\n' +
            '- **Пик температур:** CPU ' + peakCpuT + '°C | GPU ' + (temps.hasGpu ? (peakGpuT + '°C') : 'N/A') + ' | VRAM ' + peakVramT + '°C | VRM ' + peakVrmT + '°C';
          if (navigator.clipboard) navigator.clipboard.writeText(mdText);
          mdBtn.textContent = '✓ Скопировано в буфер обмена!';
          setTimeout(() => { mdBtn.textContent = '📋 Скопировать отчёт в Markdown'; }, 2000);
        };
        reportBox.append(mdBtn);
      }
    }, 200);
  }

  render();
})();
