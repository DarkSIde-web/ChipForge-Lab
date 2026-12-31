/* === ЕДИНЫЙ ФИЗИЧЕСКИЙ ДВИЖОК СИМУЛЯТОРА === */

const DIR_VEC = {
  up:    { dx: 0,  dy: -1 },
  right: { dx: 1,  dy: 0  },
  down:  { dx: 0,  dy: 1  },
  left:  { dx: -1, dy: 0  }
};

/* Физические константы испарительной камеры (Vapor Chamber, v3.0) */
const VC_CONST = {
  COND_MULT: 8.5,         // эффективная теплопроводность (~8.5x от цельной меди)
  DRYOUT_COND_MULT: 0.42, // падение эффективности при высыхании фитиля (dry-out)
  TILT_LOSS_PER_DEG: 0.0045, // потеря капиллярного возврата конденсата на каждый градус наклона
  PASSIVE_W_PER_CELL: 0.14,  // пассивное рассеивание с поверхности камеры (Вт/кл.)
  PIPE_ROOT_BONUS: 1.25      // усиленный отбор тепла трубками, припаянными к испарительной камере
};

/* Физические константы старения и деградации СО (v3.0 — Блок 2) */
const WEAR_CONST = {
  CYCLE_TEMP_THRESHOLD: 60,   // порог температуры (°C), переход через который засчитывается как термоцикл
  MAX_REF_CYCLES: 20000,      // масштаб старения (20 000 циклов ~ 4–5 лет активной игры)
  PASTE_MAX_LOSS: 0.36,       // обычная термопаста теряет до 36% теплопроводности (pump-out / высыхание)
  PTM_MAX_LOSS: 0.08,         // фазовый переход PTM7950 почти не деградирует (до 8%)
  LM_MAX_LOSS: 0.12,          // жидкий металл (до 12% из-за диффузии в медь)
  PIPE_MAX_LOSS: 0.18,        // деградация тепловых трубок (до 18%)
  VC_MAX_LOSS: 0.28,          // испарительная камера стареет быстрее трубок (до 28%)
  VC_DRYOUT_PERM_MULT: 0.70,  // необратимая потеря 30% лимита VC после перегрева dry-out
  DUST_AIRFLOW_LOSS: 0.48     // забитый на 100% пылью радиатор теряет 48% воздушного потока
};


/* 1. Аэродинамика воздушных потоков на Уровне -1 */
function computeAirflowField(estTotalPwr, overrideTemp) {
  const cz = getCoolZoneBounds();
  const m = cz.m;
  const gridW = cz.gridW;
  const gridH = cz.gridH;
  const fans = state.coolFans || [];
  const rads = state.coolRads || [];
  const ducts = state.coolDucts || [];
  let fanNoiseList = Array.of();
  const airGrid = Array.from({ length: gridH }, () =>
    Array.from({ length: gridW }, () => ({ speed: 0, temp: 35, isExhaust: false }))
  );

  const radAirAccum = new Map();
  rads.forEach(r => radAirAccum.set(r.id, 0));

  const inDuct = (x, y) => ducts.some(d => x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h);
  const findRadAt = (x, y) => rads.find(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);

  const estRadTemp = (rad) => {
    const loadRatio = Math.min(1.4, (estTotalPwr || 60) / Math.max(20, rad.w * rad.h * 1.4));
    return Math.min(92, Math.round(40 + 34 * loadRatio));
  };

  let flowPaths = [];

  const traceDirection = (fan, dir, velMult) => {
    const vec = DIR_VEC[dir];
    if (!vec) return;

    const isBlower = (fan.ftype || 'blower') === 'blower';
    const rpmNorm = (fan.rpmPct || 65) / 100;
    const sizeGain = Math.sqrt((fan.w * fan.h) / 64);
    const zAirGain = Math.pow((fan.z || 8) / 8, 0.45);
    const baseVelocity = rpmNorm * (isBlower ? 1.45 : 1.05) * sizeGain * velMult * zAirGain;
    const noz = isBlower ? (fan.nozzle || 0) : 0;

    let emitters = [];
    if (dir === 'up') {
      const wSpan = isBlower ? Math.max(2, Math.round(fan.w * 0.65)) : fan.w;
      const sx = fan.x + Math.floor((fan.w - wSpan) / 2);
      for (let i = 0; i < wSpan; i++) emitters.push({ x: sx + i, y: fan.y - 1 - noz });
    } else if (dir === 'down') {
      const wSpan = isBlower ? Math.max(2, Math.round(fan.w * 0.65)) : fan.w;
      const sx = fan.x + Math.floor((fan.w - wSpan) / 2);
      for (let i = 0; i < wSpan; i++) emitters.push({ x: sx + i, y: fan.y + fan.h + noz });
    } else if (dir === 'left') {
      const hSpan = isBlower ? Math.max(2, Math.round(fan.h * 0.65)) : fan.h;
      const sy = fan.y + Math.floor((fan.h - hSpan) / 2);
      for (let i = 0; i < hSpan; i++) emitters.push({ x: fan.x - 1 - noz, y: sy + i });
    } else if (dir === 'right') {
      const hSpan = isBlower ? Math.max(2, Math.round(fan.h * 0.65)) : fan.h;
      const sy = fan.y + Math.floor((fan.h - hSpan) / 2);
      for (let i = 0; i < hSpan; i++) emitters.push({ x: fan.x + fan.w + noz, y: sy + i });
    }

    emitters.forEach((em, idx) => {
      let cx = em.x, cy = em.y;
      let vel = baseVelocity;
      let airTemp = 35;
      let passedRad = false;
      let pathPts = [{ x: cx - vec.dx, y: cy - vec.dy }];

      for (let step = 0; step < 22; step++) {
        if (cx < 0 || cx >= gridW || cy < 0 || cy >= gridH || vel < 0.08) break;

        const sheltered = inDuct(cx, cy);
        const hitRad = findRadAt(cx, cy);

        if (hitRad) {
          const fpiPen = (!isBlower && hitRad.fpi > 18) ? Math.max(0.45, 1 - (hitRad.fpi - 18) * 0.045) : 1.0;
          const fpiGain = 0.8 + (hitRad.fpi / 24) * 0.45;
          const effAir = vel * fpiPen * fpiGain;

          radAirAccum.set(hitRad.id, (radAirAccum.get(hitRad.id) || 0) + (effAir / Math.max(1, emitters.length)) * 1.65);
          airTemp = Math.max(airTemp, estRadTemp(hitRad) - 5);
          vel *= (isBlower ? 0.78 : 0.62);
          passedRad = true;
        } else {
          vel *= sheltered ? 0.97 : (isBlower ? 0.91 : 0.86);
          if (passedRad) airTemp = 35 + (airTemp - 35) * 0.91;
        }

        const cell = airGrid[cy][cx];
        cell.speed += vel;
        if (airTemp > cell.temp) cell.temp = Math.round(airTemp);
        if (passedRad) cell.isExhaust = true;

        if (idx % 2 === 0) pathPts.push({ x: cx, y: cy, isExhaust: passedRad, temp: Math.round(airTemp) });
        cx += vec.dx;
        cy += vec.dy;
      }
      if (pathPts.length > 2) flowPaths.push(pathPts);
    });
  };

const wlNow = state.workload || 'gaming';
const estCurveTemp = overrideTemp !== undefined
  ? overrideTemp
  : (wlNow === 'idle' ? 40 : (wlNow === 'gaming' ? 68 : 78));

fans.forEach(fan => {
  let activeRpm = fan.rpmPct || 65;
  if (state.fanCurveEnabled) {
    const tMin = state.fanCurveMinT || 45;
    const tMax = Math.max(tMin + 5, state.fanCurveMaxT || 85);
    const pMin = state.fanCurveMinPct || 30;
    const pMax = state.fanCurveMaxPct || 100;
    const ratio = Math.max(0, Math.min(1, (estCurveTemp - tMin) / (tMax - tMin)));
    activeRpm = Math.round(pMin + (pMax - pMin) * ratio);
  }
  fan.liveRpmPct = activeRpm;
    // Расчёт шума (дБА): турбина шумнее осевого, плотные ребра FPI усиливают свист потока
    const isBlower = (fan.ftype || 'blower') === 'blower';
    const d1 = fan.dir || 'up';
    const d2 = fan.dir2 || 'none';
    const hasDual = d2 !== 'none' && d2 !== d1;

    let maxFpiInPath = 14;
    rads.forEach(r => { if ((r.fpi || 16) > maxFpiInPath) maxFpiInPath = r.fpi; });
    const fpiNoiseAdd = Math.max(0, (maxFpiInPath - 16) * 0.35);
    const sizePenalty = Math.max(0, (fan.w - 8) * 0.45);
    const baseDb = isBlower ? 24.5 : 20.5;
    const rpmDb = Math.pow(activeRpm / 100, 1.75) * (isBlower ? 28.5 : 22.0);
    const fanDb = +(baseDb + rpmDb + fpiNoiseAdd + sizePenalty - (hasDual ? 1.5 : 0)).toFixed(1);
    fanNoiseList.push(fanDb);

    // Временно подставляем activeRpm для трассировки воздуха
    const savedRpm = fan.rpmPct;
    fan.rpmPct = activeRpm;
    traceDirection(fan, d1, hasDual ? 0.85 : 1.0);
    if (hasDual) traceDirection(fan, d2, 0.72);
    fan.rpmPct = savedRpm;
  });

  // Логарифмическое сложение децибел всех работающих кулеров (если 0 кулеров -> 0 дБА)
  let totalNoiseDb = 0;
  if (fanNoiseList.length > 0) {
    const sumPower = fanNoiseList.reduce((acc, db) => acc + Math.pow(10, db / 10), 0);
    totalNoiseDb = +(10 * Math.log10(sumPower)).toFixed(1);
  }

  return { airGrid, radAirAccum, flowPaths, gridW, gridH, totalNoiseDb };
}

/* 2. Контур тепловых трубок, радиаторов и пассивных пластин */
function evaluateCoolingSystem(aero) {
  const plates = state.coolPlates || [];
  const spreaders = state.coolSpreaders || [];
  const pipes = state.coolPipes || [];
  const rads = state.coolRads || [];
  const vcRaster = (typeof getVcRasterMask === 'function') ? getVcRasterMask(aero.gridW, aero.gridH) : null;
  const hasVC = Boolean(vcRaster && vcRaster.areaCells > 0);
  const wearOn = Boolean(state.wearEnabled);
  const wearRatio = wearOn ? Math.min(1.25, (state.wearCycles || 0) / WEAR_CONST.MAX_REF_CYCLES) : 0;
  const pipeWearMult = wearOn ? Math.max(0.75, 1.0 - wearRatio * WEAR_CONST.PIPE_MAX_LOSS) : 1.0;
  const vcWearMult = wearOn ? Math.max(0.65, 1.0 - wearRatio * WEAR_CONST.VC_MAX_LOSS) : 1.0;
  const dustAirMult = wearOn ? Math.max(0.45, 1.0 - ((state.dustPct || 0) / 100) * WEAR_CONST.DUST_AIRFLOW_LOSS) : 1.0;
  const dryLockMult = (wearOn && state.vcDryOutLocked) ? WEAR_CONST.VC_DRYOUT_PERM_MULT : 1.0;

  const tiltDeg = Math.max(0, Math.min(90, state.vcTiltDeg || 0));
  const tiltFactor = Math.max(0.55, 1.0 - tiltDeg * VC_CONST.TILT_LOSS_PER_DEG);
  const effVcMaxW = Math.round((state.vcMaxW || 160) * tiltFactor * vcWearMult * dryLockMult);

  let totalConnectedW = 0;
  let activePipesCount = 0;
  let pipeStats = new Map();
  let radCoverageCells = new Map();
  rads.forEach(r => radCoverageCells.set(r.id, 0));

  pipes.forEach(hp => {
    const pts = hp.pts || [];
    if (pts.length < 2) return;

    const cellW = PIPE_CELL_W[hp.dia] || 1.6;
    const halfW = cellW / 2;
    let plateContact = 0;
    let vcContact = 0;
    let spContact = 0;
    let radContact = 0;
    let totalLen = 0;
    let touchedRads = new Set();
    let touchedSpreaders = new Set();

    for (let i = 1; i < pts.length; i++) {
      const p1 = pts[i - 1], p2 = pts[i];
      const segLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      totalLen += segLen;
      const steps = Math.max(1, Math.round(segLen * 2));
      const stepDist = segLen / steps;

      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const cx = p1.x + 0.5 + (p2.x - p1.x) * t;
        const cy = p1.y + 0.5 + (p2.y - p1.y) * t;

      if (plates.some(pl => cx + halfW >= pl.x && cx - halfW <= pl.x + pl.w && cy + halfW >= pl.y && cy - halfW <= pl.y + pl.h)) {
        plateContact += stepDist;
      }
      if (hasVC) {
        const gx = Math.floor(cx), gy = Math.floor(cy);
        if (gx >= 0 && gx < aero.gridW && gy >= 0 && gy < aero.gridH && vcRaster.mask[gy][gx] === 1) {
          vcContact += stepDist * VC_CONST.PIPE_ROOT_BONUS;
        }
      }

        spreaders.forEach(sp => {
          if (cx + halfW >= sp.x && cx - halfW <= sp.x + sp.w && cy + halfW >= sp.y && cy - halfW <= sp.y + sp.h) {
            spContact += stepDist;
            touchedSpreaders.add(sp.id);
          }
        });
        rads.forEach(rad => {
          if (cx + halfW >= rad.x && cx - halfW <= rad.x + rad.w && cy + halfW >= rad.y && cy - halfW <= rad.y + rad.h) {
            radContact += stepDist;
            touchedRads.add(rad.id);
            radCoverageCells.set(rad.id, (radCoverageCells.get(rad.id) || 0) + stepDist * cellW);
          }
        });
      }
    }

    const reqLen = hp.dia === 10 ? 9.0 : hp.dia === 8 ? 7.0 : 5.0;
    let targetRadSpan = 8;
    touchedRads.forEach(rid => {
      const rObj = rads.find(x => x.id === rid);
      if (rObj) targetRadSpan = Math.max(4, Math.max(rObj.w, rObj.h) * 0.75);
    });

const combinedSource = plateContact + vcContact + spContact * 0.85;
const sourceFactor = Math.min(1.0, combinedSource / reqLen);
const radFactor = Math.min(1.0, radContact / targetRadSpan);
const eff = +(sourceFactor * radFactor).toFixed(2);
const lenLoss = Math.max(0.68, 1 - Math.max(0, totalLen - 24) * 0.01);
const thickZ = hp.thickZ || 2.5;
const flatRatio = Math.min(1.0, thickZ / (hp.dia || 8));
// При сплющивании до 2.5 мм (ноутбук) трубка 8 мм держит ~82% от круглого профиля, при 1.5 мм — ~64%
const flatMult = +(0.45 + 0.55 * Math.pow(flatRatio, 0.45)).toFixed(2);
const effW = Math.round((PIPE_CAP[hp.dia] || 40) * flatMult * eff * lenLoss * pipeWearMult);


    if (eff > 0.12) activePipesCount++;
    totalConnectedW += effW;
    pipeStats.set(hp.id, {
      effectiveW: effW,
      efficiencyPct: Math.round(eff * 100),
      plateFactorPct: Math.round(sourceFactor * 100),
      radFactorPct: Math.round(radFactor * 100),
      combinedSource,
      radFactor,
      spContact,
      touchedSpreaders,
      pipeHotTemp: 36 // Обновится после расчета температур чипов
    });
  });

  // Прямой тепловой контакт пластин (spreaders) и пяток (plates) с радиаторами без трубок
  let directSpreaderRadW = 0;
  rads.forEach(rad => {
    let directContactArea = 0;
    spreaders.forEach(sp => {
      const ix = Math.min(rad.x + rad.w, sp.x + sp.w) - Math.max(rad.x, sp.x);
      const iy = Math.min(rad.y + rad.h, sp.y + sp.h) - Math.max(rad.y, sp.y);
      if (ix >= 0 && iy >= 0 && (ix > 0 || iy > 0)) {
        const area = Math.max(2, ix * iy);
        const matBonus = sp.mat === 'copper' ? 1.25 : 1.0;
        directContactArea += area * 0.55 * matBonus;
      }
    });
    if (directContactArea > 0) {
      radCoverageCells.set(rad.id, (radCoverageCells.get(rad.id) || 0) + directContactArea);
      directSpreaderRadW += Math.round(directContactArea * 3.8);
    }
  });
// Прямой тепловой контакт испарительной камеры (VC) с радиаторами
let directVcRadW = 0;
if (hasVC) {
  rads.forEach(rad => {
    let vcRadCells = 0;
    for (let yy = Math.max(0, rad.y - 1); yy <= Math.min(aero.gridH - 1, rad.y + rad.h); yy++) {
      for (let xx = Math.max(0, rad.x - 1); xx <= Math.min(aero.gridW - 1, rad.x + rad.w); xx++) {
        if (vcRaster.mask[yy][xx] === 1) vcRadCells++;
      }
    }
    if (vcRadCells > 0) {
      radCoverageCells.set(rad.id, (radCoverageCells.get(rad.id) || 0) + vcRadCells * 1.1);
      directVcRadW += Math.round(vcRadCells * 5.8 * tiltFactor);
    }
  });
}

// Заполнение радиаторов трубками / VC и расчет мощности каждого радиатора
let radPipeFillPct = new Map();
let totalRadWatts = 0;
let radOutputs = [];

rads.forEach(rad => {
  const radArea = Math.max(1, rad.w * rad.h);
  const covered = radCoverageCells.get(rad.id) || 0;
  const fill = Math.min(1.0, covered / (radArea * 0.35));
  radPipeFillPct.set(rad.id, Math.round(fill * 100));

const matMult = rad.mat === 'copper' ? 1.22 : 1.0;
const rawAir = (0.12 + (aero.radAirAccum.get(rad.id) || 0)) * dustAirMult;
const airNorm = Math.min(1.75, rawAir * 0.36);
const fpiMult = 0.8 + ((rad.fpi || 18) / 24) * 0.4;
const fillRatio = Math.max(0.15, fill);
const zHeight = rad.z || 8;
const zGain = Math.pow(zHeight / 8, 0.68);
const watts = Math.round(radArea * 0.42 * matMult * airNorm * fpiMult * fillRatio * zGain);

  totalRadWatts += watts;
  radOutputs.push({ id: rad.id, watts, airflow: +rawAir.toFixed(2) });
});

// Пассивный отвод гладких пяток и пластин без обдува (только для ультрабуков до ~25 Вт)
const passivePlateW = Math.min(18, plates.reduce((acc, pl) => {
  const zMult = Math.pow((pl.z || 2.5) / 2.5, 0.45);
  return acc + Math.round((pl.w * pl.h) * 0.025 * zMult);
}, 0));
const passiveSpreaderW = Math.min(24, spreaders.reduce((acc, sp) => {
  const matMult = sp.mat === 'copper' ? 1.35 : 1.0;
  const zMult = Math.pow((sp.z || 1.5) / 1.5, 0.45);
  const pDef = getProp(PAD_DEFS, sp.pad) || PAD_DEFS.pad6;
  return acc + Math.round((sp.w * sp.h) * 0.038 * matMult * zMult * pDef.passiveEff);
}, 0));
const passiveVcW = hasVC ? Math.min(22, Math.round(vcRaster.areaCells * 0.07 * tiltFactor)) : 0;
const rawTransferW = totalConnectedW + directSpreaderRadW + directVcRadW;
const effectivePipeTransferW = (rawTransferW > 0 && totalRadWatts > 0)
  ? Math.round((rawTransferW * totalRadWatts) / Math.pow(Math.pow(rawTransferW, 2.2) + Math.pow(totalRadWatts, 2.2), 1 / 2.2))
  : Math.min(rawTransferW, totalRadWatts);
const effectiveCoolingW = Math.max(
  8,
  effectivePipeTransferW + passivePlateW + passiveSpreaderW + passiveVcW
);

  let maxCoolHeightMm = 0;
const maxPipeZ = pipes.length ? Math.max(...pipes.map(p => p.thickZ || 2.5)) : 2.5;
plates.forEach(pl => {
  const h = (pl.z || 2.5) + (pipes.length ? maxPipeZ : 0);
  if (h > maxCoolHeightMm) maxCoolHeightMm = h;
});

  spreaders.forEach(sp => {
    const h = (sp.z || 1.5) + 1.0;
    if (h > maxCoolHeightMm) maxCoolHeightMm = h;
  });
  rads.forEach(r => {
    const h = r.z || 8;
    if (h > maxCoolHeightMm) maxCoolHeightMm = h;
  });
  (state.coolFans || []).forEach(f => {
    const h = f.z || 8;
    if (h > maxCoolHeightMm) maxCoolHeightMm = h;
  });
  maxCoolHeightMm = +maxCoolHeightMm.toFixed(1);
  if (hasVC) {
    const vcH = (state.vcZ || 3.0) + 2.5;
    if (vcH > maxCoolHeightMm) maxCoolHeightMm = vcH;
  }
  maxCoolHeightMm = +maxCoolHeightMm.toFixed(1);
  const zLimit = state.chassisZLimitMm || 14;
  const isZConflict = maxCoolHeightMm > zLimit;
  return {
    hasVC,
    effVcMaxW,
    tiltFactor,
    vcRaster,
    effectiveCoolingW,
    totalRadWatts,
    connectedPipeWatts: effectivePipeTransferW,
    activePipesCount,
    radOutputs,
    pipeStats,
    isZConflict,
    maxCoolHeightMm,
    wearRatio, pipeWearMult, vcWearMult, dustAirMult,
    radPipeFillPct
  };
}

/* 3. Главная функция симуляции всей системы */
function simulate(_curveTempOverride) {
  const _physT0 = performance.now();
  const cz = getCoolZoneBounds();
  const m = cz.m;
  const workload = state.workload || 'gaming';
  const isIdle = workload === 'idle';
  const pMode = state.powerMode || 'mains';
  const batConn = (state.batConnectors || [])[0] || null;
  const batDef = batConn ? (getProp(BATTERY_DEFS, batConn.batKey) || BATTERY_DEFS.bat_99) : null;
  const hasBattery = Boolean(batDef) && (state.batChargePct || 0) > 0;

  // Множитель лимитов мощности: Сеть = 100%, Гибрид = 85%, Батарея = 65% (или упор в макс. ток АКБ)
  const powerMult = pMode === 'mains' ? 1.0 : pMode === 'hybrid' ? 0.85 : 0.65;
  const pcbLinks = state.pcbLinks || [];
  const strictWire = Boolean(state.manualWiringStrict);
  const findManualSocket = (kind, fromId) => {
  const lnk = pcbLinks.find(l => l.kind === kind && l.fromId === fromId);
  if (!lnk) return null;
  return state.sockets.find(s => s.id === lnk.toSocketId) || null;
};
  const plates = state.coolPlates || [];
  const spreaders = state.coolSpreaders || [];
  const pipes = state.coolPipes || [];
  const rads = state.coolRads || [];

  // Предварительная оценка мощности для аэродинамики
  const aero = computeAirflowField(80, _curveTempOverride);
  const coolingPerf = evaluateCoolingSystem(aero);
  const effCoolW = coolingPerf.effectiveCoolingW;
    // Замер среднего обдува и максимальной температуры воздуха по всей площади компонента
const sampleBoxAir = (bx, by, bw, bh) => {
  let sumSpd = 0, maxAirT = 35, cnt = 0;
  const y0 = Math.max(0, Math.floor(by)), y1 = Math.min(aero.gridH, Math.ceil(by + Math.max(1, bh)));
  const x0 = Math.max(0, Math.floor(bx)), x1 = Math.min(aero.gridW, Math.ceil(bx + Math.max(1, bw)));
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const c = aero.airGrid[y][x];
        sumSpd += c.speed;
        if (c.temp > maxAirT) maxAirT = c.temp;
        cnt++;
      }
    }
    return { avgSpeed: cnt ? (sumSpd / cnt) : 0, temp: maxAirT };
  };

  let isPlatformLimited = false;
  let platformSplitTxt = '';
  let socketResults = new Map();
  let aggArea = 0;
  let aggPwr = 0;
  let aggL1 = 0;
  let aggL3 = 0;
  let aggALU = 0;
  let totalRT = 0;
  let totalTensor = 0;
  let totalPhyBits = 0;
  let totalPcieLanes = 0;
  let totalChipsCount = 0;
  let globalMaxTemp = 35;
  let cpuL3 = 0, gpuCacheMB = 0;
  let totalL4 = 0, hasLpEcore = false, hasImc = false, imcChannels = 0, imcMaxFreq = 0;
  let hasVideoCodec = false, hasDisplayEngine = false, displayMaxScreens = 0, onDieHbmGB = 0, onDieHbmBus = 0;

// Единый расчёт суммарной мощности под испарительной камерой (VC) для проверки dry-out
const vcLoadFactor = isIdle ? 0.08 : (workload === 'gaming' ? 0.65 : 0.95);
let totalPwrUnderVc = 0;
if (coolingPerf.hasVC && coolingPerf.vcRaster) {
  state.sockets.forEach(s => {
    let sockUnderVc = false;
  (s.chiplets || []).forEach(c => {
    const cx = (s.x - cz.ox) + (c.x / 5) + m, cy = (s.y - cz.oy) + (c.y / 5) + m;
    const cwPcb = (c.w || 4) / 5, chPcb = (c.h || 4) / 5;
    let hit = 0, tot = 0;
    for (let yy = Math.max(0, Math.floor(cy)); yy <= Math.min(aero.gridH - 1, Math.floor(cy + chPcb)); yy++) {
      for (let xx = Math.max(0, Math.floor(cx)); xx <= Math.min(aero.gridW - 1, Math.floor(cx + cwPcb)); xx++) {
        tot++;
        if (coolingPerf.vcRaster.mask[yy][xx] === 1) hit++;
      }
    }
    if (tot > 0 && (hit / tot) >= 0.4) sockUnderVc = true;
  });
    if (sockUnderVc) {
      const baseSockW = s.sockLimitEnabled ? (s.sockPowerLimit || 125) : 95;
      totalPwrUnderVc += baseSockW * vcLoadFactor * powerMult;
    }
  });
}
const unifiedVcDryOut = coolingPerf.hasVC && totalPwrUnderVc > coolingPerf.effVcMaxW;

  // --- РАСЧЕТ КАЖДОГО СОКЕТА И ЕГО ЧИПЛЕТОВ ---
  state.sockets.forEach(s => {
  const ic = getProp(INTERCONNECTS, s.interconnect) || INTERCONNECTS.emib;
  const chiplets = s.chiplets || [];
totalChipsCount += chiplets.length;
  let chipletStats = new Map();
  let sockArea = 0;
  let sockRawPwr = 0;
  let sockMaxTemp = 35;
  let anyUncovered = false;
// Шаг А: Базовые характеристики, частота и мощность каждого чиплета
chiplets.forEach(c => {
  const node = getProp(NODES, c.node) || NODES[4];
  const isArm = c.arch === 'arm';
  const monoArea = chiplets.reduce((acc, c) => acc + c.w * c.h, 0);
  const cArea = +(c.w * c.h).toFixed(1);
  sockArea += cArea;
  const blocks = (c.blocks || []).filter(Boolean);
  let blocksStat = new Map();
  let cRawPwr = 0;
let activeBlocksCount = 0;
let pCoreIdx = 0;
const chipHasLpE = blocks.some(x => x.type === 'lp_ecore');
blocks.forEach((b) => {
  const bArea = typeof getBlockAreaMm2 === 'function' ? getBlockAreaMm2(b) : Math.max(0.2, b.w * b.h);
  let p = 0;
  let freq = 0;
  let vid = 0;
  const isDeepIdle = (state.idleMode || 'background') === 'deep' || chipHasLpE;
  if (b.type === 'pcore' || b.type === 'ecore') {
    activeBlocksCount++;
    const isP = b.type === 'pcore';
    const curPIdx = isP ? pCoreIdx++ : 99;
    aggL1 += (b.l1 || (isP ? 96 : 64));
    const baseF = (b.base || (isP ? 3.8 : 2.6)) * node.freqBonus;
    const boostF = (b.boost || (isP ? 5.4 : 4.1)) * node.freqBonus;

if (isIdle) {
  freq = isDeepIdle ? 0.8 : (isP ? 3.0 : 1.8);
} else if (workload === 'gaming') {
  if (isP) {
    freq = (state.boostEnabled && curPIdx < 4) ? boostF : baseF;
  } else {
    freq = state.boostEnabled ? +(baseF + (boostF - baseF) * 0.68).toFixed(2) : baseF;
  }
} else {
  freq = state.boostEnabled ? boostF : baseF;
}

const activeRatio = isIdle
  ? (isDeepIdle ? 0.065 : 0.115)
  : (workload === 'gaming' ? (isP ? (curPIdx < 2 ? 0.98 : 0.45) : 0.78) : 0.88);

const minVid = (b.uv || 0) < 0 ? 0.85 : 0.90;
vid = +Math.max(minVid, 0.72 + Math.pow(freq / 5.2, 1.85) * 0.52 + (b.uv || 0) / 1000).toFixed(3);

const uvMult = Math.max(0.65, 1 + ((b.uv || 0) / 350));
const boostOffMult = state.boostEnabled ? 1.0 : 0.68;
const baseCoreW = isP ? 5.2 : 1.5;
p = baseCoreW * Math.pow(freq / 4.0, 1.45) * activeRatio * node.pwrMult * uvMult * boostOffMult * (isArm ? 0.72 : 1.0);

    } else if (b.type === 'lp_ecore') {
      activeBlocksCount++;
      hasLpEcore = true;
      const f = Math.min(3.0, b.base || 2.2) * node.freqBonus;
      const load = isIdle ? 0.45 : 0.20;
      freq = f;
      p = 0.45 * (f / 2.2) * load * node.pwrMult * (isArm ? 0.72 : 1.0);
    } else if (b.type === 'gpu') {
      activeBlocksCount++;
      aggL1 += (b.l1 || 128);
      const isDiscreteGpu = (s.role === 'gpu');
      const gpuDensityMult = isDiscreteGpu ? 2.30 : 1.0;
      const areaRatio = (bArea / 6) * gpuDensityMult;
      const aluCount = Math.round(128 * areaRatio);
      aggALU += aluCount;
      gpuCacheMB += Math.round((b.l2 || 4096) / 1024);
      const baseF = b.base || 1900;
      const boostF = b.boost || 2750;
      const load = isIdle ? 0.05 : (workload === 'gaming' ? 0.95 : 0.82);
      freq = state.boostEnabled ? boostF : baseF;
      const uvMult = Math.max(0.65, 1 + ((b.uv || 0) / 350));
      const baseClusterW = isDiscreteGpu ? 6.5 : 8.5;
      p = baseClusterW * (bArea / 6) * Math.pow(freq / 2400, 1.35) * load * node.pwrMult * uvMult * (isArm ? 0.76 : 1.0);
} else if (b.type === 'rt') {
  activeBlocksCount++;
  totalRT += Math.max(1, Math.round(bArea * 4.8));
  const load = isIdle ? 0.05 : (workload === 'gaming' ? 0.88 : 0.40);
  p = bArea * 1.35 * load * node.pwrMult * (isArm ? 0.78 : 1.0);
} else if (b.type === 'npu') {
  activeBlocksCount++;
  totalTensor += Math.round(bArea * 8);
  const load = isIdle ? 0.05 : (workload === 'gaming' ? 0.75 : 0.92);
  p = bArea * 1.15 * load * node.pwrMult * (isArm ? 0.75 : 1.0);

    } else if (b.type === 'l3') {
      activeBlocksCount++;
      const l3Cap = (b.cap || 32) + (b.vcache ? 64 : 0);
      aggL3 += l3Cap;
      if (s.role === 'gpu') gpuCacheMB += l3Cap; else cpuL3 += l3Cap;
      p = (bArea * 0.45 + (b.vcache ? 2.5 : 0)) * (isIdle ? 0.3 : 1.0) * node.pwrMult;
    } else if (b.type === 'l4') {
      activeBlocksCount++;
      const l4Cap = b.cap || 32;
      totalL4 += l4Cap;
      if (s.role === 'gpu') gpuCacheMB += l4Cap; else cpuL3 += l4Cap;
      p = ((l4Cap / 32) * 1.2) * (isIdle ? 0.3 : 1.0) * node.pwrMult;
    } else if (b.type === 'mem') {
      activeBlocksCount++;
      const maxBitsByArea = Math.max(64, Math.floor(bArea / 1.5) * 64);
      const phyBits = Math.min(maxBitsByArea, b.busBits || 128);
      totalPhyBits += phyBits;
      p = (phyBits / 64) * 0.85 * (isIdle ? 0.4 : 1.0) * node.pwrMult;
    } else if (b.type === 'imc') {
      activeBlocksCount++;
      hasImc = true;
      const ch = b.channels || 2;
      imcChannels += ch;
      imcMaxFreq = Math.max(imcMaxFreq, b.imcFreq || 6400);
      totalPhyBits += ch * 64;
      p = ch * 0.65 * (isIdle ? 0.4 : 1.0) * node.pwrMult;
    } else if (b.type === 'io') {
      activeBlocksCount++;
      const maxLanesByArea = Math.max(8, Math.floor(bArea / 0.4) * 4);
      const lanes = Math.min(maxLanesByArea, b.pcieLanes || 20);
      totalPcieLanes += lanes;
      p = (lanes / 8) * 0.75 * (isIdle ? 0.5 : 1.0) * node.pwrMult;
    } else if (b.type === 'codec') {
      activeBlocksCount++;
      hasVideoCodec = true;
      p = (isIdle ? 0.4 : 0.9) * node.pwrMult;
    } else if (b.type === 'display') {
      activeBlocksCount++;
      hasDisplayEngine = true;
      displayMaxScreens += (b.screens || 3);
      p = 0.65 * node.pwrMult;
    } else if (b.type === 'hbm') {
      activeBlocksCount++;
      const gb = b.capGB || 16;
      onDieHbmGB += gb;
      onDieHbmBus += 1024;
      p = gb * 0.45 * (isIdle ? 0.25 : 1.0);
    }
  cRawPwr += p;
  blocksStat.set(b.id, { p: +p.toFixed(1), freq: +freq.toFixed(2), vid, temp: 35 });
});

const isEmpty = activeBlocksCount === 0 || cRawPwr <= 0.05;
if (isEmpty) cRawPwr = 0;
// Индивидуальный лимит PL чиплета
let isChipLimited = false;
let chipThrottlePct = 0;
let rawBeforeLimit = +cRawPwr.toFixed(1);
const effChipLim = Math.max(5, Math.round(c.powerLimit || 65));
if (!isEmpty && c.plEnabled && cRawPwr > effChipLim) {
const ratio = Math.max(0.2, effChipLim / cRawPwr);
const fScale = Math.pow(ratio, 0.58);
isChipLimited = true;
chipThrottlePct = Math.round((1 - fScale) * 100);
cRawPwr = c.powerLimit;
blocksStat.forEach(br => {
br.p = +(br.p * ratio).toFixed(1);
if (br.freq) br.freq = +(br.freq * fScale).toFixed(2);
});
}
chipletStats.set(c.id, {
area: cArea,
pwr: +cRawPwr.toFixed(1),
rawPwr: rawBeforeLimit,
isPowerLimited: isChipLimited,
throttlePct: chipThrottlePct,
isEmpty,
maxTemp: 35,
coolCoverPct: 100,
blocks: blocksStat
});
sockRawPwr += cRawPwr;
});
// Мощность System Agent / Uncore по HWInfo (i5-12500H: 6.3 Вт в простое, 7.3 Вт под нагрузкой)
const pUncore = (s.role !== 'gpu' && sockRawPwr > 0.5) ? (isIdle ? 6.3 : 7.3) : 0;
sockRawPwr += pUncore;

if (chiplets.length > 1 && sockRawPwr > 1) {
  sockRawPwr += ic.pwr;
}

// Лимиты мощности PL1 / PL2 / cTDP (для CPU) или TGP (для dGPU)
let isSockLimited = false;
let sockThrottlePct = 0;
let rawSockBefore = +sockRawPwr.toFixed(1);
let activeLimitLabel = '';
let effSockLim = Math.max(10, Math.round(s.sockPowerLimit || 125));

if (s.role !== 'gpu') {
  if (isIdle) {
    effSockLim = Math.max(10, Math.round(s.ctdp || 28));
    activeLimitLabel = 'cTDP ' + effSockLim + ' Вт';
  } else if (workload === 'gaming') {
    effSockLim = Math.max(15, Math.round(s.pl1 || s.sockPowerLimit || 55));
    activeLimitLabel = 'PL1 ' + effSockLim + ' Вт';
  } else {
    effSockLim = Math.max(15, Math.round(s.pl2 || 105));
    activeLimitLabel = 'PL2 ' + effSockLim + ' Вт';
  }
} else {
  activeLimitLabel = 'TGP ' + effSockLim + ' Вт';
}

if (s.sockLimitEnabled && sockRawPwr > effSockLim && sockRawPwr > 1) {
  const ratio = Math.max(0.2, effSockLim / sockRawPwr);
const fScale = Math.pow(ratio, s.role === 'gpu' ? 0.45 : 0.22);
isSockLimited = true;
sockThrottlePct = Math.round((1 - fScale) * 100);
sockRawPwr = effSockLim;
chipletStats.forEach(cst => {
cst.pwr = +(cst.pwr * ratio).toFixed(1);
cst.blocks.forEach(br => {
br.p = +(br.p * ratio).toFixed(1);
if (br.freq) br.freq = +(br.freq * fScale).toFixed(2);
});
});
}
socketResults.set(s.id, {
  totalArea: +sockArea.toFixed(1),
  totalPwr: +sockRawPwr.toFixed(1),
  rawPwr: rawSockBefore,
  pUncore,
  effSockLim,
  activeLimitLabel,
  isPowerLimited: isSockLimited,
  throttlePct: sockThrottlePct,
  maxPkgTemp: 35,
  noColdplate: false,
  icLat: chiplets.length > 1 ? ic.lat : 0,
  icPwr: chiplets.length > 1 ? ic.pwr : 0,
  monoYield: 90,
  avgMcmYield: 90,
  chipletStats
});
aggArea += sockArea;
aggPwr += sockRawPwr;
}); // <-- закрываем первый цикл (Шаг А) для всех сокетов!

// === ЭТАП 2: ДИНАМИЧЕСКИЙ БАЛАНСИРОВЩИК ПЛАТФОРМЫ (Dynamic Boost / SmartShift) ===
isPlatformLimited = false;
platformSplitTxt = '';
if (state.platformLimitEnabled && !isIdle && state.sockets.length > 0) {
  const platCapW = Math.max(30, Math.round(state.platformPowerLimit || 150));
  const gpuBias = Math.max(0, Math.min(100, state.platformGpuBias !== undefined ? state.platformGpuBias : 50)) / 100;
  const cpuBias = 1 - gpuBias;

  const cpuSocks = state.sockets.filter(s => s.role !== 'gpu');
  const gpuSocks = state.sockets.filter(s => s.role === 'gpu');

  if (aggPwr > platCapW && cpuSocks.length > 0 && gpuSocks.length > 0) {
    isPlatformLimited = true;
    const cpuShare = Math.max(0.18, Math.min(0.82, cpuBias));
    const gpuShare = 1 - cpuShare;

    const curCpuTotal = cpuSocks.reduce((acc, s) => acc + (socketResults.get(s.id)?.totalPwr || 0), 0);
    const curGpuTotal = gpuSocks.reduce((acc, s) => acc + (socketResults.get(s.id)?.totalPwr || 0), 0);

    let targetCpuTotal = platCapW * cpuShare;
    let targetGpuTotal = platCapW * gpuShare;

    // Передаём неиспользованный остаток бюджета тому, кому не хватает ватт
    if (curGpuTotal < targetGpuTotal) {
      targetCpuTotal += (targetGpuTotal - curGpuTotal);
      targetGpuTotal = curGpuTotal;
    } else if (curCpuTotal < targetCpuTotal) {
      targetGpuTotal += (targetCpuTotal - curCpuTotal);
      targetCpuTotal = curCpuTotal;
    }

const scaleSocketGroup = (socks, curGroupW, targetGroupW) => {
  if (curGroupW <= targetGroupW || curGroupW <= 1) return;
  const ratio = Math.max(0.2, targetGroupW / curGroupW);
const fScale = Math.pow(ratio, socks[0]?.role === 'gpu' ? 0.45 : 0.08);
      const throtAdd = Math.round((1 - fScale) * 100);
      socks.forEach(s => {
        const sr = socketResults.get(s.id);
        if (!sr) return;
        const oldW = sr.totalPwr;
        const newW = +(oldW * ratio).toFixed(1);
        aggPwr = +(aggPwr - (oldW - newW)).toFixed(1);
        sr.totalPwr = newW;
        sr.isPowerLimited = true;
        sr.throttlePct = Math.max(sr.throttlePct || 0, throtAdd);
        sr.chipletStats.forEach(cst => {
          cst.pwr = +(cst.pwr * ratio).toFixed(1);
          cst.blocks.forEach(br => {
            br.p = +(br.p * ratio).toFixed(1);
            if (br.freq) br.freq = +(br.freq * fScale).toFixed(2);
          });
        });
      });
    };

    scaleSocketGroup(cpuSocks, curCpuTotal, targetCpuTotal);
    scaleSocketGroup(gpuSocks, curGpuTotal, targetGpuTotal);

    const finalCpuW = Math.round(cpuSocks.reduce((acc, s) => acc + (socketResults.get(s.id)?.totalPwr || 0), 0));
    const finalGpuW = Math.round(gpuSocks.reduce((acc, s) => acc + (socketResults.get(s.id)?.totalPwr || 0), 0));
    platformSplitTxt = 'CPU ' + finalCpuW + ' Вт / GPU ' + finalGpuW + ' Вт';
  } else if (aggPwr > platCapW) {
    isPlatformLimited = true;
    const ratio = Math.max(0.2, platCapW / aggPwr);
    const fScale = Math.pow(ratio, 0.58);
    state.sockets.forEach(s => {
      const sr = socketResults.get(s.id);
      if (!sr) return;
      sr.totalPwr = +(sr.totalPwr * ratio).toFixed(1);
      sr.isPowerLimited = true;
      sr.throttlePct = Math.max(sr.throttlePct || 0, Math.round((1 - fScale) * 100));
    });
    aggPwr = platCapW;
  }
}

// === ЭТАП 3: Тепловой баланс (Шаг Б) и Yield для всех сокетов ===
state.sockets.forEach(s => {
  const sr = socketResults.get(s.id);
  if (!sr) return;
  const ic = getProp(INTERCONNECTS, s.interconnect) || INTERCONNECTS.emib;
  const chiplets = s.chiplets || [];
  const chipletStats = sr.chipletStats;
  const sockRawPwr = sr.totalPwr;
  let sockMaxTemp = 35;
  let anyUncovered = false;

  const sockCoolShare = effCoolW * (state.sockets.length > 1 ? 0.5 : 1.0);
  const sysDeficit = Math.max(0, sockRawPwr - sockCoolShare);
  const overloadShift = sysDeficit * 0.85;

  chiplets.forEach(c => {
    const cst = chipletStats.get(c.id);
    if (!cst) return;
    if (cst.isEmpty) {
      cst.maxTemp = 35;
      cst.coolCoverPct = 100;
      return;
    }
    const cx = (s.x - cz.ox) + (c.x / 5) + m;
    const cy = (s.y - cz.oy) + (c.y / 5) + m;
    const blocks = (c.blocks || []).filter(Boolean);
    const tsvBlocks = blocks.filter(b => b.type === 'tsv');
    let rawBlockTemps = new Map();
    let coverSum = 0;

    blocks.forEach(b => {
      const br = cst.blocks.get(b.id);
      const bx = cx + (b.x / 5);
      const by = cy + (b.y / 5);
      const bwPcb = (b.w || 1) / 5;
      const bhPcb = (b.h || 1) / 5;
      const bArea = typeof getBlockAreaMm2 === 'function' ? getBlockAreaMm2(b) : Math.max(0.2, b.w * b.h);
      const bAreaPcb = Math.max(0.008, bArea / 25);
      const localParts = typeof getBlockLocalParts === 'function' ? getBlockLocalParts(b) : [{ x: 0, y: 0, w: b.w, h: b.h }];
// Покрытие основной медной пяткой по всем частям составной формы shape (в клетках СО)
let plateCov = 0;
let bestTim = TIM_DEFS.paste;
let bestPlateZ = 2.5;
plates.forEach(pl => {
  let hitArea = 0;
  localParts.forEach(pt => {
    const px = bx + (pt.x / 5), py = by + (pt.y / 5);
    const pw = pt.w / 5, ph = pt.h / 5;
    const ix = Math.max(0, Math.min(px + pw, pl.x + pl.w) - Math.max(px, pl.x));
    const iy = Math.max(0, Math.min(py + ph, pl.y + pl.h) - Math.max(py, pl.y));
    hitArea += ix * iy;
  });
  const cov = hitArea / bAreaPcb;
  if (cov > plateCov) {
    plateCov = cov;
    bestTim = getProp(TIM_DEFS, pl.tim) || TIM_DEFS.paste;
    bestPlateZ = pl.z || 2.5;
  }
});


      let spCov = 0;
      let bestSp = null;
      spreaders.forEach(sp => {
        const ix = Math.max(0, Math.min(bx + bwPcb, sp.x + sp.w) - Math.max(bx, sp.x));
        const iy = Math.max(0, Math.min(by + bhPcb, sp.y + sp.h) - Math.max(by, sp.y));
        const cov = (ix * iy) / bAreaPcb;
        if (cov > spCov) {
          spCov = cov;
          bestSp = sp;
        }
      });

      let vcCov = 0;
      if (coolingPerf.hasVC && coolingPerf.vcRaster) {
        let hitCells = 0, totalSamples = 0;
        const y0 = Math.max(0, Math.floor(by)), y1 = Math.min(aero.gridH - 1, Math.floor(by + bhPcb));
        const x0 = Math.max(0, Math.floor(bx)), x1 = Math.min(aero.gridW - 1, Math.floor(bx + bwPcb));
        for (let yy = y0; yy <= y1; yy++) {
          for (let xx = x0; xx <= x1; xx++) {
            totalSamples++;
            if (coolingPerf.vcRaster.mask[yy][xx] === 1) hitCells++;
          }
        }
        vcCov = totalSamples > 0 ? (hitCells / totalSamples) : 0;
      }
      const totalCov = Math.min(1, plateCov + spCov + vcCov);
      coverSum += totalCov;

      let tsvCool = 0;
      tsvBlocks.forEach(tsv => {
        if (tsv.id === b.id) return;
        const d = Math.hypot((b.x + b.w / 2) - (tsv.x + (tsv.w || 0.5) / 2), (b.y + b.h / 2) - (tsv.y + (tsv.h || 0.5) / 2));
        if (d < 13) tsvCool += 6.2 / Math.max(0.75, d / 5);
      });

      const pDens = (br.p || 0) / bArea;
      const isCpuCore = b.type === 'pcore' || b.type === 'ecore';
      const isGpuCompute = b.type === 'gpu' || b.type === 'rt' || b.type === 'npu';
      const isDeepChip = (state.idleMode || 'background') === 'deep' || blocks.some(x => x.type === 'lp_ecore');
      const idleBaseT = isDeepChip ? 35 : 41;
      // Единое тепловое сопротивление блока (°C на Вт/мм²) независимо от пресета нагрузки
      const cpuK = b.type === 'pcore' ? 112.0 : 82.0;
      const densMult = isCpuCore ? cpuK : (isGpuCompute ? 22.5 : 4.5);
      let t = (isIdle ? idleBaseT : 38 + overloadShift) + pDens * densMult - tsvCool;
      if (b.type === 'l3' && b.vcache) t += 6.5;

      const getTimWearMult = (timKey) => {
        if (!state.wearEnabled) return 1.0;
        const w = coolingPerf.wearRatio || 0;
        const maxLoss = timKey === 'ptm7950' ? WEAR_CONST.PTM_MAX_LOSS : timKey === 'lm' ? WEAR_CONST.LM_MAX_LOSS : WEAR_CONST.PASTE_MAX_LOSS;
        return Math.max(0.58, 1.0 - w * maxLoss);
      };

if (plateCov >= 0.5) {
  const effTimCond = bestTim.cond * getTimWearMult(bestTim === TIM_DEFS.ptm7950 ? 'ptm7950' : bestTim === TIM_DEFS.lm ? 'lm' : 'paste');
  const zSpreadDrop = Math.max(-2, Math.min(6, (bestPlateZ - 2.5) * 0.85));
  const coolReserveDrop = isIdle ? 0 : Math.max(-8, Math.min(7, ((sockCoolShare - sockRawPwr) / Math.max(20, sockRawPwr)) * 8.5));
  t = (t / effTimCond) + bestTim.hotspotDelta - zSpreadDrop - coolReserveDrop;
      } else if (vcCov >= 0.5) {
        const vcTim = getProp(TIM_DEFS, state.vcTim) || TIM_DEFS.ptm7950;
        const isDry = unifiedVcDryOut;
        const effCond = isDry ? VC_CONST.DRYOUT_COND_MULT : (vcTim.cond * (1 + (VC_CONST.COND_MULT - 1) * 0.025) * coolingPerf.tiltFactor);
        t = (t / effCond) + (isDry ? 22 : vcTim.hotspotDelta);
      } else if (spCov >= 0.4 && bestSp) {
        const pCfg = getProp(PAD_DEFS, bestSp.pad) || PAD_DEFS.pad6;
        const matBonus = bestSp.mat === 'copper' ? 1.15 : 1.0;
        const passiveSat = Math.max(0, (sockRawPwr - (bestSp.mat === 'copper' ? 32 : 22)) * 0.75);
        const baseUltra = isIdle ? 36 : (41 + passiveSat);
        t = (baseUltra + pDens * 6.5) / (pCfg.ulCond * matBonus) + pCfg.ulDelta;
      } else {
        t += (1 - totalCov) * (24 + pDens * 10.5 + cst.pwr * 0.35);
      }
      rawBlockTemps.set(b.id, t);
    });

    const K_SILICON = 150.0;
    let chipMaxT = 36;
    blocks.forEach(b => {
      const br = cst.blocks.get(b.id);
      let myT = rawBlockTemps.get(b.id) || 40;
      let neighborPush = 0;
      blocks.forEach(other => {
        if (other.id === b.id) return;
        const otherT = rawBlockTemps.get(other.id) || 40;
        if (otherT > myT) {
          const overlapX = Math.max(0, Math.min(b.x + b.w, other.x + other.w) - Math.max(b.x, other.x));
          const overlapY = Math.max(0, Math.min(b.y + b.h, other.y + other.h) - Math.max(b.y, other.y));
          const gapX = Math.max(0, Math.max(b.x - (other.x + other.w), other.x - (b.x + b.w)));
          const gapY = Math.max(0, Math.max(b.y - (other.y + other.h), other.y - (b.y + b.h)));
          const edgeGap = Math.hypot(gapX, gapY);

          if (edgeGap < 5.5) {
const contactSpan = edgeGap === 0 ? Math.min(3.0, Math.max(overlapX, overlapY, 0.6)) : Math.min(2.0, Math.max(0.5, Math.min(b.w, other.w) * 0.35));
const siConductance = (K_SILICON / 150.0) * (contactSpan / (1.0 + edgeGap * 0.55));
neighborPush += (otherT - myT) * Math.min(0.22, 0.09 * siConductance);
}
}
});
let maxHotNeighbor = myT;
blocks.forEach(o => { const ot = rawBlockTemps.get(o.id) || 35; if (ot > maxHotNeighbor) maxHotNeighbor = ot; });
const cappedNeighborPush = Math.min(neighborPush, Math.max(0, (maxHotNeighbor - myT) * 0.68));
const air = sampleBoxAir(cx + (b.x / 5), cy + (b.y / 5), (b.w || 1) / 5, (b.h || 1) / 5);
const airDrop = (air.avgSpeed > 0.1 && air.temp <= 44) ? Math.min(8, Math.round(air.avgSpeed * 6)) : 0;
const finalT = Math.max(35, Math.min(118, Math.round(myT + cappedNeighborPush - airDrop)));
br.temp = finalT;
if (finalT > chipMaxT) chipMaxT = finalT;
});
let sumBlockT = 0;
blocks.forEach(b => { sumBlockT += (cst.blocks.get(b.id)?.temp || chipMaxT); });
const avgBlockT = blocks.length ? Math.round(sumBlockT / blocks.length) : chipMaxT;
const isDeepChip = (state.idleMode || 'background') === 'deep' || blocks.some(x => x.type === 'lp_ecore');
const coreAvgT = isIdle ? (isDeepChip ? 36 : 42) : Math.round(avgBlockT * 0.45 + chipMaxT * 0.55);
const hsDelta = isIdle ? 2 : Math.min(14, Math.max(8, Math.round(8 + (cst.pwr / Math.max(1, c.w * c.h)) * 0.85)));
const hotSpotT = isIdle ? (isDeepChip ? 38 : Math.min(58, Math.max(44, chipMaxT + 2))) : Math.min(118, coreAvgT + hsDelta);
cst.avgTemp = coreAvgT;
cst.maxTemp = hotSpotT;
cst.hotSpotDelta = hotSpotT - coreAvgT;
cst.coolCoverPct = blocks.length ? Math.round((coverSum / blocks.length) * 100) : 100;
if (cst.coolCoverPct < 55 && cst.pwr > 5) anyUncovered = true;
if (hotSpotT > sockMaxTemp) sockMaxTemp = hotSpotT;
});
chiplets.forEach(c => {
const cst = chipletStats.get(c.id);
if (!cst) return;
let soak = 0;
chiplets.forEach(o => {
if (o.id === c.id) return;
const ost = chipletStats.get(o.id);
if (ost && ost.maxTemp > cst.maxTemp) {
const d = Math.hypot((c.x + c.w / 2) - (o.x + o.w / 2), (c.y + c.h / 2) - (o.y + o.h / 2));
if (d < 40) soak += (ost.maxTemp - cst.maxTemp) * (0.14 / Math.max(1, (d / 5) * 0.5));
}
});
if (soak > 0.5) {
cst.maxTemp = Math.min(118, Math.round(cst.maxTemp + soak));
if (cst.maxTemp > sockMaxTemp) sockMaxTemp = cst.maxTemp;
}
});
const calcMurphyYield = (d0, areaMm2) => {
const x = Math.max(0.0001, d0 * areaMm2);
const y = Math.pow((1 - Math.exp(-x)) / x, 2);
return Math.max(10, Math.min(99, Math.round(y * 100)));
};
const monoArea = chiplets.reduce((acc, c) => acc + c.w * c.h, 0);
const avgD0 = chiplets.length
? chiplets.reduce((acc, c) => acc + (getProp(NODES, c.node)?.defectRate || 0.0012), 0) / chiplets.length
: 0.0012;
sr.monoYield = calcMurphyYield(avgD0, monoArea);
sr.avgMcmYield = chiplets.length
? Math.round(chiplets.reduce((acc, c) => {
const d0 = getProp(NODES, c.node)?.defectRate || 0.0012;
return acc + calcMurphyYield(d0, c.w * c.h);
}, 0) / chiplets.length)
: 96;
sr.maxPkgTemp = sockMaxTemp;
sr.noColdplate = anyUncovered;
if (sockMaxTemp > globalMaxTemp) globalMaxTemp = sockMaxTemp;
});
// --- РАСЧЕТ ПАМЯТИ И ТРАССИРОВКИ НА ПЛАТЕ (УРОВЕНЬ 0) ---
const sysDef = getProp(MEM_TYPES, state.sysRamType) || MEM_TYPES.lpddr5x;
const vramDef = getProp(MEM_TYPES, state.vramType) || MEM_TYPES.gddr7;
const cpuSockets = state.sockets.filter(s => s.role === 'cpu');
const gpuSockets = state.sockets.filter(s => s.role === 'gpu');
let cpuMemGB = 0, gpuMemGB = 0, cpuBus = 0, gpuBus = 0;
let sumMm = 0, sumLat = 0, traceDetails = [];

const dimSlots = state.dimSlots || Array.of();
let dimSlotDetails = Array.of();
dimSlots.forEach(sl => {
  const sb = getDimSlotBox(sl);
  let bestSock = cpuSockets.length ? cpuSockets[0] : state.sockets[0], bestDist = 9999;
  (cpuSockets.length ? cpuSockets : state.sockets).forEach(s => {
    const dx = Math.max(0, Math.max(s.x - (sb.x + sb.w), sb.x - (s.x + s.subW)));
    const dy = Math.max(0, Math.max(s.y - (sb.y + sb.h), sb.y - (s.y + s.subH)));
    const d = Math.hypot(dx, dy);
    if (d < bestDist) { bestDist = d; bestSock = s; }
  });
  dimSlotDetails.push({
    id: sl.id, x: sb.x, y: sb.y, w: sb.w, h: sb.h,
    form: sl.form || 'sodimm', rot: sl.rot || 0, channel: sl.channel || 'A', sock: bestSock
  });
});

let hasChA = false, hasChB = false;

(state.ramChips || []).forEach(rc => {
  const fDef = getProp(RAM_FORMS, rc.form) || RAM_FORMS.lp_bga;
  const isModular = rc.form === 'sodimm' || rc.form === 'dimm';
  const slot = isModular ? dimSlots.find(sl => sl.id === rc.slotId) : null;

  if (isModular && !slot) {
    traceDetails.push({
      id: rc.id, x: rc.x, y: rc.y, w: rc.w || fDef.w, h: rc.h || fDef.h,
      mm: 0, lat: 0, rTemp: 36, capGB: rc.capGB || fDef.defGB,
      isGpu: false, memLabel: (rc.memKey || 'DDR5').toUpperCase(), sock: null, noSlot: true
    });
    return;
  }

  const sb = slot ? getDimSlotBox(slot) : { x: rc.x, y: rc.y, w: rc.w || fDef.w, h: rc.h || fDef.h };
  const mw = sb.w, mh = sb.h;
  const memKey = rc.memKey || (fDef.gpu ? state.vramType : state.sysRamType);
  const mDef = getProp(MEM_TYPES, memKey) || (fDef.gpu ? vramDef : sysDef);
const manSock = slot ? findManualSocket('dimslot', slot.id) : findManualSocket('ram', rc.id);
if (strictWire && !manSock) {
  traceDetails.push({
    id: rc.id, x: sb.x, y: sb.y, w: mw, h: mh,
    mm: 0, lat: 0, rTemp: 36, capGB: rc.capGB || fDef.defGB,
    isGpu: fDef.gpu, memLabel: memKey.toUpperCase(), sock: null, noSlot: false, noWire: true, slotId: slot ? slot.id : null
  });
  return;
}
const pool = manSock ? [manSock] : (fDef.gpu ? (gpuSockets.length ? gpuSockets : state.sockets) : (cpuSockets.length ? cpuSockets : state.sockets));
let bestSock = pool[0], bestDist = 9999;
pool.forEach(s => {
  const dx = Math.max(0, Math.max(s.x - (sb.x + mw), sb.x - (s.x + s.subW)));
  const dy = Math.max(0, Math.max(s.y - (sb.y + mh), sb.y - (s.y + s.subH)));
  const d = Math.hypot(dx, dy);
  if (d < bestDist) { bestDist = d; bestSock = s; }
});

  const mm = Math.max(4, Math.round(bestDist * 5));
  const lat = +(mDef.lat + fDef.latMod + mm * 0.022).toFixed(1);
  sumMm += mm;
  sumLat += lat;
  if (fDef.gpu) {
    gpuMemGB += (rc.capGB || fDef.defGB);
    gpuBus += fDef.bus;
  } else {
    cpuMemGB += (rc.capGB || fDef.defGB);
    cpuBus += fDef.bus;
    if (slot) {
      if ((slot.channel || 'A') === 'A') hasChA = true;
      else hasChB = true;
    } else {
      hasChA = true; hasChB = true;
    }
  }
  traceDetails.push({
    id: rc.id, x: sb.x, y: sb.y, w: mw, h: mh,
    mm, lat, rTemp: 40,
    capGB: rc.capGB || fDef.defGB,
    isGpu: fDef.gpu,
    memLabel: memKey.toUpperCase().replace('LPDDR5X', 'LP5X').replace('HBM3E', 'HBM3'),
    sock: bestSock, noSlot: false, slotId: slot ? slot.id : null
  });
});

const isSingleChannel = cpuMemGB > 0 && !(hasChA && hasChB);
if (isSingleChannel) cpuBus = Math.round(cpuBus / 2);
  // --- РАСЧЕТ VRM (DrMOS / MOSFET / Mem VRM) И СВЯЗАННОГО ТЕПЛООБМЕНА МЕТАЛЛОВ ---
  const vrms = state.vrmBlocks || Array.of();
  let vrmDetails = Array.of();
  let totalVrmLossW = 0;

  const coreVrms = vrms.filter(v => (v.vtype || 'drmos') !== 'memvrm');
  const memVrms = vrms.filter(v => v.vtype === 'memvrm');

  // 1. Распределяем силовые фазы (DrMOS / MOSFET) по ближайшим сокетам CPU и GPU
  const sockVrmMap = new Map();
  state.sockets.forEach(s => sockVrmMap.set(s.id, Array.of()));
coreVrms.forEach(v => {
  const manSock = findManualSocket('vrm', v.id);
  if (strictWire && !manSock) {
    vrmDetails.push({
      id: v.id, x: v.x, y: v.y, wPhase: 0, temp: 36,
      sockId: null, vtype: v.vtype || 'drmos', tag: 'Нет трассы', heatMult: 1, maxA: 90, noWire: true
    });
    return;
  }
  if (manSock) {
    sockVrmMap.get(manSock.id).push(v);
    return;
  }
  let bestSock = state.sockets.at(0), bestDist = 9999;
  state.sockets.forEach(s => {
    const dx = Math.max(0, Math.max(s.x - (v.x + 2), v.x - (s.x + s.subW)));
    const dy = Math.max(0, Math.max(s.y - (v.y + 2), v.y - (s.y + s.subH)));
    const d = Math.hypot(dx, dy);
    if (d < bestDist) { bestDist = d; bestSock = s; }
  });
  if (bestSock) sockVrmMap.get(bestSock.id).push(v);
});

  state.sockets.forEach(s => {
    const sr = socketResults.get(s.id);
    if (!sr) return;
    const assigned = sockVrmMap.get(s.id) || Array.of();
    const sockPwr = sr.totalPwr || 0;

    if (assigned.length === 0 && sockPwr > 15) {
      sr.isVrmThrottled = true;
      sr.vrmReason = 'Нет фаз VRM!';
      aggPwr -= (sockPwr - 15);
      sr.totalPwr = 15;
      return;
    }

    const wPerPhase = assigned.length ? (sockPwr / assigned.length) : 0;
    assigned.forEach(v => {
      const vDef = getProp(VRM_DEFS, v.vtype || 'drmos') || VRM_DEFS.drmos;
      const loss = +(wPerPhase * vDef.lossRate).toFixed(2);
      totalVrmLossW += loss;
      vrmDetails.push({
        id: v.id, x: v.x, y: v.y,
        wPhase: +wPerPhase.toFixed(1),
        temp: 40,
        sockId: s.id,
        vtype: v.vtype || 'drmos',
        tag: vDef.tag,
        heatMult: vDef.heatMult,
        maxA: vDef.maxA
      });
    });
  });

  // 2. Распределяем питание памяти (Mem VRM) по банкам VRAM и ОЗУ
const rawRamPwr = +(state.ramChips.reduce((acc, m) => {
  const mDef = getProp(MEM_TYPES, m.memKey) || MEM_TYPES.ddr5;
  const gb = m.capGB || 8;
  return acc + gb * (mDef.pwrPerGB || 0.25);
}, 0)).toFixed(1);
const memVrmLinks = pcbLinks.filter(l => l.kind === 'memvrm');
const wiredMemTargets = new Set(
  memVrmLinks.filter(l => memVrms.some(v => v.id === l.fromId)).map(l => l.toTargetId)
);
const hasMemVrm = strictWire ? (memVrms.length > 0 && wiredMemTargets.size > 0) : (memVrms.length > 0);
  if (memVrms.length > 0) {
    const activeMemVrms = strictWire ? memVrms.filter(v => memVrmLinks.some(l => l.fromId === v.id)) : memVrms;
    const wPerMemPhase = activeMemVrms.length ? (rawRamPwr / activeMemVrms.length) : 0;
    memVrms.forEach(v => {
      const vDef = VRM_DEFS.memvrm;
      const isWired = !strictWire || memVrmLinks.some(l => l.fromId === v.id);
      if (isWired) totalVrmLossW += +(wPerMemPhase * vDef.lossRate).toFixed(2);
      vrmDetails.push({
        id: v.id, x: v.x, y: v.y,
        wPhase: isWired ? +wPerMemPhase.toFixed(1) : 0,
        temp: isWired ? 40 : 36,
        sockId: null,
        vtype: 'memvrm',
        tag: isWired ? vDef.tag : 'Нет трассы',
        heatMult: vDef.heatMult,
        maxA: vDef.maxA,
        noWire: !isWired
      });
    });
  }

  const pcieLinkPwr = state.sockets.length > 1 ? +(state.sockets.length * 4.5).toFixed(1) : 0;
  // 3. Расчет дросселей (Chokes) и сглаживания пульсаций VRM
  const chokes = state.chokes || Array.of();
  const totalCorePhases = coreVrms.length;
  const chokeRatio = totalCorePhases > 0 ? Math.min(1.0, chokes.length / totalCorePhases) : 1.0;
  const vrmRipplePct = Math.round((1 - chokeRatio) * 100);
  let chokeDetails = Array.of();

  chokes.forEach(ch => {
    const chW = ch.w || 1, chH = ch.h || 2;
    const cx = (ch.x - cz.ox) + m, cy = (ch.y - cz.oy) + m;
    const loadA = totalCorePhases > 0 ? Math.round((aggPwr / Math.max(1, chokes.length)) / 1.1) : 5;
    let cTemp = isIdle ? 38 : (46 + loadA * 0.45);

    spreaders.forEach(sp => {
      const ix = Math.max(0, Math.min(cx + chW, sp.x + sp.w) - Math.max(cx, sp.x));
      const iy = Math.max(0, Math.min(cy + chH, sp.y + sp.h) - Math.max(cy, sp.y));
      if ((ix * iy) / Math.max(1, chW * chH) >= 0.35) {
        const pDef = getProp(PAD_DEFS, sp.pad) || PAD_DEFS.pad6;
        cTemp -= Math.round(pDef.drop * (sp.mat === 'copper' ? 1.15 : 1.0));
      }
    });
    const air = sampleBoxAir(cx, cy, chW, chH);
    if (air.avgSpeed > 0.08 && air.temp <= 45) cTemp -= Math.min(11, Math.round(air.avgSpeed * 8.5));
    chokeDetails.push({
      id: ch.id, x: ch.x, y: ch.y, w: chW, h: chH,
      loadA, temp: Math.max(36, Math.min(110, Math.round(cTemp)))
    });
  });

  // 4. Расчет накопителей SSD (емкость 512ГБ-4ТБ, скорость PCIe 4.0/5.0, нагрев и расход линий PCIe)
    const ssds = state.ssds || Array.of();
  let ssdDetails = Array.of();
  let totalSsdGB = 0;
  let totalSsdPwr = 0;
  let maxSsdTemp = 36;
  let usedPcieLanes = state.sockets.length > 1 ? 16 : 0;
  const m2Slots = state.m2Slots || Array.of();
  let m2SlotDetails = Array.of();

  m2Slots.forEach(sl => {
    const sb = getM2SlotBox(sl);
    const manSock = findManualSocket('m2slot', sl.id);
    const noWire = strictWire && !manSock;
    let bestSock = state.sockets.at(0), bestDist = 9999;
    state.sockets.forEach(s => {
      const dx = Math.max(0, Math.max(s.x - (sb.x + sb.w), sb.x - (s.x + s.subW)));
      const dy = Math.max(0, Math.max(s.y - (sb.y + sb.h), sb.y - (s.y + s.subH)));
      const d = Math.hypot(dx, dy);
      if (d < bestDist) { bestDist = d; bestSock = s; }
    });
    m2SlotDetails.push({
      id: sl.id, x: sb.x, y: sb.y, w: sb.w, h: sb.h,
      form: sl.form || 'm2_2280', rot: sl.rot || 0, lanes: sl.lanes || 4,
      sock: noWire ? null : (manSock || bestSock),
      noWire
    });
  });

  ssds.forEach(sd => {
    const slot = sd.slotId ? m2Slots.find(sl => sl.id === sd.slotId) : null;
    const rect = slot ? getM2SsdRect(slot, sd.form) : { x: sd.x, y: sd.y, w: sd.w || 4, h: sd.h || 16 };
    const sw = rect.w, sh = rect.h;
    const capGB = sd.capGB || 1024;
    const gen = sd.gen || 5;

    if (!slot) {
      ssdDetails.push({
        id: sd.id, x: rect.x, y: rect.y, w: sw, h: sh,
        capGB, gen, pwr: 0, temp: 36, speedMBs: 0, lanes: 0,
        isThrottled: false, noSlot: true, noWire: false
      });
      return;
    }

    const slDet = m2SlotDetails.find(x => x.id === slot.id);
    if (slDet && slDet.noWire) {
      ssdDetails.push({
        id: sd.id, x: rect.x, y: rect.y, w: sw, h: sh,
        capGB, gen, pwr: 0, temp: 36, speedMBs: 0, lanes: 0,
        isThrottled: false, noSlot: false, noWire: true
      });
      return;
    }

    totalSsdGB += capGB;
    const slotLanes = slot.lanes || 4;
    const availLanes = Math.max(0, totalPcieLanes - usedPcieLanes);
    const activeLanes = Math.min(slotLanes, availLanes);
    usedPcieLanes += slotLanes;

    const baseSpeedMBs = gen === 5 ? 14200 : 7400;
    const laneMult = totalPcieLanes > 0 ? Math.max(0.25, activeLanes / 4) : 0.5;
    const capBonus = capGB >= 2048 ? 1.04 : 1.0;

    const sx = (rect.x - cz.ox) + m, sy = (rect.y - cz.oy) + m;
    const sdPwr = isIdle ? 1.2 : +((gen === 5 ? 6.8 : 4.2) * (capGB >= 2048 ? 1.25 : 1.0)).toFixed(1);
    totalSsdPwr += sdPwr;

    let sdTemp = isIdle ? 38 : (54 + sdPwr * 3.8);
    spreaders.forEach(sp => {
      const ix = Math.max(0, Math.min(sx + sw, sp.x + sp.w) - Math.max(sx, sp.x));
      const iy = Math.max(0, Math.min(sy + sh, sp.y + sp.h) - Math.max(sy, sp.y));
      if ((ix * iy) / Math.max(1, sw * sh) >= 0.35) {
        const pDef = getProp(PAD_DEFS, sp.pad) || PAD_DEFS.pad6;
        sdTemp -= Math.round((pDef.drop + 4) * (sp.mat === 'copper' ? 1.2 : 1.0));
      }
    });

    const air = sampleBoxAir(sx, sy, sw, sh);
    if (air.avgSpeed > 0.08 && air.temp <= 45) sdTemp -= Math.min(12, Math.round(air.avgSpeed * 9));

    sdTemp = Math.max(36, Math.min(98, Math.round(sdTemp)));
    if (sdTemp > maxSsdTemp) maxSsdTemp = sdTemp;

    const throtMult = sdTemp > 82 ? Math.max(0.45, 1 - (sdTemp - 82) * 0.04) : 1.0;
    const realSpeedMBs = Math.round(baseSpeedMBs * laneMult * capBonus * throtMult);

    ssdDetails.push({
      id: sd.id, x: rect.x, y: rect.y, w: sw, h: sh,
      capGB, gen, pwr: sdPwr, temp: sdTemp,
      speedMBs: realSpeedMBs,
      lanes: activeLanes,
      isThrottled: sdTemp > 82,
      noSlot: false
    });
  });
  // 5. Расчет модулей Wi-Fi / Bluetooth
  const wifis = state.wifis || Array.of();
  let wifiDetails = Array.of();
  let totalWifiPwr = 0;
  wifis.forEach(wf => {
    const ww = wf.w || 4, wh = wf.h || 6;
    const manSock = findManualSocket('wifi', wf.id);
    if (strictWire && !manSock) {
      wifiDetails.push({
        id: wf.id, x: wf.x, y: wf.y, w: ww, h: wh,
        tag: '⚠ Нет трассы', pwr: 0, temp: 36, speedGbps: 0,
        sock: null, noWire: true
      });
      return;
    }

    let bestSock = state.sockets.at(0), bestDist = 9999;
    state.sockets.forEach(s => {
      const dx = Math.max(0, Math.max(s.x - (wf.x + ww), wf.x - (s.x + s.subW)));
      const dy = Math.max(0, Math.max(s.y - (wf.y + wh), wf.y - (s.y + s.subH)));
      const d = Math.hypot(dx, dy);
      if (d < bestDist) { bestDist = d; bestSock = s; }
    });

    const wDef = getProp(WIFI_DEFS, wf.gen || 'wifi7') || WIFI_DEFS.wifi7;
    const availLanes = Math.max(0, totalPcieLanes - usedPcieLanes);
    const activeLanes = Math.min(wDef.lanes, availLanes);
    usedPcieLanes += wDef.lanes;
    const wfPwr = isIdle ? +(wDef.pwr * 0.35).toFixed(1) : wDef.pwr;
    totalWifiPwr += wfPwr;
    const wx = (wf.x - cz.ox) + m, wy = (wf.y - cz.oy) + m;
    let wfTemp = isIdle ? 37 : (45 + wfPwr * 4.2);
    spreaders.forEach(sp => {
      const ix = Math.max(0, Math.min(wx + ww, sp.x + sp.w) - Math.max(wx, sp.x));
      const iy = Math.max(0, Math.min(wy + wh, sp.y + sp.h) - Math.max(wy, sp.y));
      if ((ix * iy) / Math.max(1, ww * wh) >= 0.35) {
        const pDef = getProp(PAD_DEFS, sp.pad) || PAD_DEFS.pad6;
        wfTemp -= Math.round(pDef.drop * 0.8);
      }
    });
    const air = sampleBoxAir(wx, wy, ww, wh);
    if (air.avgSpeed > 0.08 && air.temp <= 45) wfTemp -= Math.min(8, Math.round(air.avgSpeed * 6));

    wfTemp = Math.max(36, Math.min(92, Math.round(wfTemp)));
    const laneMult = totalPcieLanes > 0 ? Math.max(0.4, activeLanes / wDef.lanes) : 0.6;
    const throtMult = wfTemp > 78 ? 0.7 : 1.0;
    const realGbps = +(wDef.speedGbps * laneMult * throtMult).toFixed(1);

    wifiDetails.push({
      id: wf.id, x: wf.x, y: wf.y, w: ww, h: wh,
      tag: wDef.tag, pwr: wfPwr, temp: wfTemp, speedGbps: realGbps,
      sock: manSock || bestSock, noWire: false
    });
  });
let totalPwr = +(aggPwr + totalVrmLossW + rawRamPwr + pcieLinkPwr + totalSsdPwr + totalWifiPwr).toFixed(1);
let vcCovBlocks = 0, totalChipBlocks = 0, pwrUnderVc = 0;
if (coolingPerf.hasVC && coolingPerf.vcRaster) {
  state.sockets.forEach(s => {
    const sr = socketResults.get(s.id);
    (s.chiplets || []).forEach(c => {
  const cx = (s.x - cz.ox) + (c.x / 5) + m, cy = (s.y - cz.oy) + (c.y / 5) + m;
  let chipHasVc = false;
  (c.blocks || []).forEach(b => {
    totalChipBlocks++;
    let hit = 0, tot = 0;
    const bx = cx + (b.x / 5), by = cy + (b.y / 5);
    const bwP = (b.w || 1) / 5, bhP = (b.h || 1) / 5;
    for (let yy = Math.max(0, Math.floor(by)); yy <= Math.min(aero.gridH - 1, Math.floor(by + bhP)); yy++) {
      for (let xx = Math.max(0, Math.floor(bx)); xx <= Math.min(aero.gridW - 1, Math.floor(bx + bwP)); xx++) {
        tot++;
        if (coolingPerf.vcRaster.mask[yy][xx] === 1) hit++;
      }
    }
    if (tot > 0 && (hit / tot) >= 0.5) { vcCovBlocks++; chipHasVc = true; }
  });
      if (chipHasVc && sr && sr.chipletStats.get(c.id)) pwrUnderVc += sr.chipletStats.get(c.id).pwr;
    });
  });
}
const vcCoveragePct = totalChipBlocks > 0 ? Math.round((vcCovBlocks / totalChipBlocks) * 100) : 0;
const isVcDryOut = unifiedVcDryOut;
if (state.wearEnabled) {
  const nowTs = Date.now();
  const resetThresh = WEAR_CONST.CYCLE_TEMP_THRESHOLD - 5; // гистерезис 5°C (сброс при <= 55°C)
  if (globalMaxTemp <= resetThresh) {
    state._wasAbove60 = false;
  } else if (globalMaxTemp >= WEAR_CONST.CYCLE_TEMP_THRESHOLD && !state._wasAbove60) {
    if (!state._lastCycleTs || (nowTs - state._lastCycleTs) >= 2000) {
      state.wearCycles = (state.wearCycles || 0) + 1;
      state.dustPct = Math.min(100, +((state.dustPct || 0) + 0.004).toFixed(3));
      state._lastCycleTs = nowTs;
    }
    state._wasAbove60 = true;
  }
if (isVcDryOut && !isIdle) state.vcDryOutLocked = true;
}
const healthPct = state.wearEnabled
  ? Math.max(15, Math.round(100 - (coolingPerf.wearRatio || 0) * 38 - (state.dustPct || 0) * 0.28 - (state.vcDryOutLocked ? 22 : 0)))
  : 100;

// Температуры медных пяток для взаимного теплообмена с пластинами и трубками
const getPlateTemp = (pl) => {
let maxT = 36;
state.sockets.forEach(s => {
const sr = socketResults.get(s.id);
(s.chiplets || []).forEach(c => {
const cst = sr?.chipletStats?.get(c.id);
const cx = (s.x - cz.ox) + (c.x / 5) + m, cy = (s.y - cz.oy) + (c.y / 5) + m;
const cwP = (c.w || 4) / 5, chP = (c.h || 4) / 5;
if (Math.min(cx + cwP, pl.x + pl.w) > Math.max(cx, pl.x) && Math.min(cy + chP, pl.y + pl.h) > Math.max(cy, pl.y)) {
if (cst && cst.maxTemp > maxT) maxT = cst.maxTemp;
}
});
});
return maxT;
};
const getMetalCoupling = (a, b) => {
const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
if (ix > 0 && iy > 0) return 1.0;
const dx = Math.max(0, Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)));
const dy = Math.max(0, Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h)));
const gap = Math.hypot(dx, dy);
if (gap === 0) return 0.85;
if (gap <= 1.5) return 0.22;
return 0;
};
// Температура банок памяти и VRM с учетом пластин, термопрокладок, трубок и обдува
let maxRamTemp = 36;
traceDetails.forEach(td => {
const rx = (td.x - cz.ox) + m, ry = (td.y - cz.oy) + m;
const tdHasMemVrm = strictWire
  ? wiredMemTargets.has(td.slotId || td.id)
  : (memVrms.length > 0);
let baseT = isIdle
  ? 38
  : (td.isGpu ? (81 + Math.min(20, totalPwr * 0.12)) : (48 + Math.min(12, totalPwr * 0.06))) + (tdHasMemVrm ? 0 : 4);
let covered = false;
spreaders.forEach(sp => {
const ix = Math.max(0, Math.min(rx + td.w, sp.x + sp.w) - Math.max(rx, sp.x));
const iy = Math.max(0, Math.min(ry + td.h, sp.y + sp.h) - Math.max(ry, sp.y));
if ((ix * iy) / Math.max(1, td.w * td.h) >= 0.35) {
covered = true;
const pDef = getProp(PAD_DEFS, sp.pad) || PAD_DEFS.pad6;
const matBonus = sp.mat === 'copper' ? 1.15 : 1.0;
baseT -= Math.round(pDef.drop * matBonus);
// Взаимный теплообмен при стыковке пластины с медной пяткой
plates.forEach(pl => {
const coup = getMetalCoupling(sp, pl);
if (coup > 0) {
const plT = getPlateTemp(pl);
if (pipes.length > 0 && plT < baseT) baseT -= Math.round((baseT - plT) * 0.4 * coup);
else if (plT > baseT) baseT += Math.round((plT - baseT) * 0.28 * coup);
}
});
}
});
if (!covered && coolingPerf.hasVC && coolingPerf.vcRaster) {
  let vcHits = 0;
  for (let yy = Math.max(0, ry); yy < Math.min(aero.gridH, ry + td.h); yy++) {
    for (let xx = Math.max(0, rx); xx < Math.min(aero.gridW, rx + td.w); xx++) {
      if (coolingPerf.vcRaster.mask[yy][xx] === 1) vcHits++;
    }
  }
  if (vcHits / Math.max(1, td.w * td.h) >= 0.35) {
    covered = true;
    const vcPadDef = getProp(PAD_DEFS, state.vcPad || 'pad12') || PAD_DEFS.pad12;
    baseT -= Math.round((vcPadDef.drop + 2) * coolingPerf.tiltFactor);
  }
}
if (!isIdle && covered && (pipes.length > 0 || coolingPerf.hasVC)) baseT -= 5;
if (!isIdle && td.isGpu && !covered) baseT += 28 + Math.min(10, totalPwr * 0.08);
  const air = sampleBoxAir(rx, ry, td.w, td.h);
  if (air.avgSpeed > 0.08 && air.temp <= 45) baseT -= Math.min(11, Math.round(air.avgSpeed * 8.5));
td.rTemp = Math.max(36, Math.min(108, Math.round(baseT)));
if (td.rTemp > maxRamTemp) maxRamTemp = td.rTemp;
});
let maxVrmTemp = 36;
vrmDetails.forEach(vd => {
  const vx = (vd.x - cz.ox) + m, vy = (vd.y - cz.oy) + m;
  const ampNow = vd.wPhase / 1.1;
  const overCurrent = ampNow > (vd.maxA || 90) ? (ampNow - vd.maxA) * 0.45 : 0;
let vBase = isIdle ? 37 : (62 + vd.wPhase * 1.35 * (vd.heatMult || 1.0) + overCurrent);
  let coveredBySp = false;
  spreaders.forEach(sp => {
    const ix = Math.max(0, Math.min(vx + 2, sp.x + sp.w) - Math.max(vx, sp.x));
    const iy = Math.max(0, Math.min(vy + 2, sp.y + sp.h) - Math.max(vy, sp.y));
    if ((ix * iy) / 4 >= 0.35) {
      coveredBySp = true;
      const pDef = getProp(PAD_DEFS, sp.pad) || PAD_DEFS.pad6;
      const matBonus = sp.mat === 'copper' ? 1.15 : 1.0;
      vBase -= Math.round((pDef.drop + 2) * matBonus);
      plates.forEach(pl => {
        const coup = getMetalCoupling(sp, pl);
        if (coup > 0) {
          const plT = getPlateTemp(pl);
          if (pipes.length > 0 && plT < vBase) vBase -= Math.round((vBase - plT) * 0.4 * coup);
          else if (plT > vBase) vBase += Math.round((plT - vBase) * 0.28 * coup);
        }
      });
    }
  });

  if (!coveredBySp && coolingPerf.hasVC && coolingPerf.vcRaster) {
    let vcHits = 0;
    for (let yy = Math.max(0, vy); yy < Math.min(aero.gridH, vy + 2); yy++) {
      for (let xx = Math.max(0, vx); xx < Math.min(aero.gridW, vx + 2); xx++) {
        if (coolingPerf.vcRaster.mask[yy][xx] === 1) vcHits++;
      }
    }
    if (vcHits / 4 >= 0.35) {
      const vcPadDef = getProp(PAD_DEFS, state.vcPad || 'pad12') || PAD_DEFS.pad12;
      vBase -= Math.round((vcPadDef.drop + 3) * coolingPerf.tiltFactor);
    }
  }

  const air = sampleBoxAir(vx, vy, 2, 2);
  if (air.avgSpeed > 0.08 && air.temp <= 45) vBase -= Math.min(13, Math.round(air.avgSpeed * 9.5));
  vd.temp = Math.max(36, Math.min(115, Math.round(vBase)));
  if (vd.temp > maxVrmTemp) maxVrmTemp = vd.temp;
});

// Взаимный теплообмен между соприкасающимися пластинами (единый тепловой контур)
if (spreaders.length > 0) {
  const spTemps = spreaders.map(sp => {
    let maxT = 36;
    traceDetails.forEach(td => {
      const rx = (td.x - cz.ox) + m, ry = (td.y - cz.oy) + m;
      if (Math.min(rx + td.w, sp.x + sp.w) > Math.max(rx, sp.x) && Math.min(ry + td.h, sp.y + sp.h) > Math.max(ry, sp.y)) {
        if (td.rTemp > maxT) maxT = td.rTemp;
      }
    });
    vrmDetails.forEach(vd => {
      const vx = (vd.x - cz.ox) + m, vy = (vd.y - cz.oy) + m;
      if (Math.min(vx + 2, sp.x + sp.w) > Math.max(vx, sp.x) && Math.min(vy + 2, sp.y + sp.h) > Math.max(vy, sp.y)) {
        if (vd.temp > maxT) maxT = vd.temp;
      }
    });
    plates.forEach(pl => {
      if (getMetalCoupling(sp, pl) > 0) {
        const plT = getPlateTemp(pl);
        if (plT > maxT) maxT = plT;
      }
    });
    const air = sampleBoxAir(sp.x, sp.y, sp.w, sp.h);
    if (air.avgSpeed > 0.08 && air.temp <= 45) maxT -= Math.min(12, Math.round(air.avgSpeed * 8));
    return Math.max(36, maxT);
  });

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < spreaders.length; i++) {
      for (let j = i + 1; j < spreaders.length; j++) {
        const coup = getMetalCoupling(spreaders[i], spreaders[j]);
        if (coup > 0) {
          const condMult = (spreaders[i].mat === 'copper' && spreaders[j].mat === 'copper') ? 0.42 : 0.30;
          const diff = (spTemps[i] - spTemps[j]) * condMult * coup;
          spTemps[i] -= diff;
          spTemps[j] += diff;
        }
      }
    }
  }

  spreaders.forEach((sp, idx) => {
    const eqT = Math.min(84, Math.round(spTemps[idx]));
    traceDetails.forEach(td => {
      const rx = (td.x - cz.ox) + m, ry = (td.y - cz.oy) + m;
      if (Math.min(rx + td.w, sp.x + sp.w) > Math.max(rx, sp.x) && Math.min(ry + td.h, sp.y + sp.h) > Math.max(ry, sp.y)) {
        td.rTemp = Math.round(td.rTemp * 0.78 + eqT * 0.22);
      }
    });
    vrmDetails.forEach(vd => {
      const vx = (vd.x - cz.ox) + m, vy = (vd.y - cz.oy) + m;
      if (Math.min(vx + 2, sp.x + sp.w) > Math.max(vx, sp.x) && Math.min(vy + 2, sp.y + sp.h) > Math.max(vy, sp.y)) {
        vd.temp = Math.round(vd.temp * 0.78 + eqT * 0.22);
      }
    });
  });

  maxRamTemp = traceDetails.reduce((acc, td) => Math.max(acc, td.rTemp), 36);
  maxVrmTemp = vrmDetails.reduce((acc, vd) => Math.max(acc, vd.temp), 36);
}
// Обновляем реальную температуру каждой трубки строго от нагретых пяток/пластин, которых она касается
pipes.forEach(hp => {
const st = coolingPerf.pipeStats.get(hp.id);
if (!st) return;
const pts = hp.pts || [];
const halfW = (PIPE_CELL_W[hp.dia] || 1.6) / 2;
let maxSourceT = 36;
for (let i = 1; i < pts.length; i++) {
const p1 = pts[i - 1], p2 = pts[i];
const steps = Math.max(1, Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y) * 2));
for (let s = 0; s <= steps; s++) {
const cx = p1.x + 0.5 + (p2.x - p1.x) * (s / steps);
const cy = p1.y + 0.5 + (p2.y - p1.y) * (s / steps);
plates.forEach(pl => {
if (cx + halfW >= pl.x && cx - halfW <= pl.x + pl.w && cy + halfW >= pl.y && cy - halfW <= pl.y + pl.h) {
const ptT = getPlateTemp(pl);
if (ptT > maxSourceT) maxSourceT = ptT;
}
});
}
}
if (st.spContact > 0.4 && Math.max(maxVrmTemp, maxRamTemp) > maxSourceT) {
maxSourceT = Math.max(maxVrmTemp, maxRamTemp);
}
st.pipeHotTemp = st.combinedSource > 0.2
? Math.round(36 + (maxSourceT - 36) * Math.min(1, 0.45 + Math.min(1, st.combinedSource / 6) * 0.55))
: 36;
});
// Пропускная способность памяти
const cpuChWidth = (sysDef && sysDef.busPerChip) || 64;
const gpuChWidth = (vramDef && vramDef.busPerChip) || 32;
const cpuChBw = (sysDef && (sysDef.bwPerCh || sysDef.bwPer64)) || 51.2;
const gpuChBw = (vramDef && (vramDef.bwPerCh || vramDef.bwPer32)) || 112.0;
if (onDieHbmGB > 0) {
  gpuMemGB += onDieHbmGB;
}
let cpuBW = cpuBus > 0 ? Math.round(cpuChBw * (cpuBus / cpuChWidth)) : 0;
let gpuBW = gpuBus > 0 ? Math.round(gpuChBw * (gpuBus / gpuChWidth)) : 0;
if (onDieHbmBus > 0) {
  gpuBW += Math.round((onDieHbmBus / 1024) * 819);
}
if (hasImc && imcChannels === 1 && cpuBW > 0) {
  cpuBW = Math.round(cpuBW * 0.5);
}
const totalBus = cpuBus + gpuBus;
if (totalPhyBits === 0 && (cpuMemGB + gpuMemGB) > 0) {
  // Без контроллера IMC и PHY на кристалле память работает в аварийном режиме (15%)
  cpuBW = Math.round(cpuBW * 0.15);
  gpuBW = Math.round(gpuBW * 0.15);
} else if (totalPhyBits > 0 && totalBus > totalPhyBits) {
  const phyRatio = Math.max(0.35, totalPhyBits / totalBus);
  cpuBW = Math.round(cpuBW * phyRatio);
  gpuBW = Math.round(gpuBW * phyRatio);
}
if (totalL4 > 0) {
  const l4BwMult = 1 + Math.min(0.45, totalL4 / 160);
  if (cpuBW > 0) cpuBW = Math.round(cpuBW * l4BwMult);
  if (gpuBW > 0) gpuBW = Math.round(gpuBW * l4BwMult);
}
if (!hasVideoCodec && !isIdle && aggPwr > 15) {
  aggPwr = +(aggPwr + 3.2).toFixed(1);
}
const isMemThrottled = maxRamTemp > 95;
if (isMemThrottled && gpuBW > 0) {
  gpuBW = Math.round(gpuBW * Math.max(0.55, 1 - (maxRamTemp - 95) * 0.02));
}
const peakBW = gpuSockets.length > 0 ? gpuBW : cpuBW;
const l1Bonus = Math.min(8, Math.round(aggL1 / 256));
const l4Bonus = totalL4 > 0 ? Math.min(22, Math.round(totalL4 * 0.22)) : 0;
const hitRate = Math.min(99, Math.round(35 + Math.log2(Math.max(2, aggL3)) * 6.5 + l1Bonus + l4Bonus));
const noImcOnDie = Boolean(totalPhyBits === 0 && (cpuMemGB + gpuMemGB) > 0);
const avgTraceMm = traceDetails.length ? Math.round(sumMm / traceDetails.length) : 20;
  const totalMemLatency = traceDetails.length
    ? +(sumLat / traceDetails.length + (state.sockets.length > 1 ? 4.5 : 0) + (hasMemVrm ? 0 : 5.5)).toFixed(1)
    : 65.0;

  state.lastMaxTemp = globalMaxTemp;

  const activeRes = socketResults.get(state.selectedSocketId) || {
    monoYield: 90, avgMcmYield: 90, icLat: 0, icPwr: 0, chipletStats: new Map()
  };
  const gpuLanesUsed = state.sockets.length > 1 ? 16 : 0;
  const ssdLanesUsed = (state.ssds || Array.of()).length * 4;
  const wifiLanesUsed = (state.wifis || Array.of()).reduce((acc, wf) => acc + ((getProp(WIFI_DEFS, wf.gen || 'wifi7') || WIFI_DEFS.wifi7).lanes), 0);
  let pcieParts = Array.of();
  if (gpuLanesUsed > 0) pcieParts.push('x' + gpuLanesUsed + ' GPU');
  if (ssdLanesUsed > 0) pcieParts.push('x' + ssdLanesUsed + ' SSD');
  if (wifiLanesUsed > 0) pcieParts.push('x' + wifiLanesUsed + ' Wi-Fi');
  const pcieBreakdown = pcieParts.length ? (' (' + pcieParts.join(', ') + ')') : '';
  let globalAvgTemp = 35;
  socketResults.forEach(sr => {
    sr.chipletStats.forEach(cst => {
      if ((cst.avgTemp || 35) > globalAvgTemp) globalAvgTemp = cst.avgTemp;
    });
  });

  let totalInputCapW = 0;
  let hasPwrConnector = false;
  let portPcieLanes = 0;
  let hasDisplayPort = false;
  let maxPortTemp = 36;
  const portDetails = [];

  // Сначала считаем общую пропускную способность разъёмов питания
  (state.ports || []).forEach(pt => {
    const def = getProp(PORT_DEFS, pt.ptype) || PORT_DEFS.usb3;
    if (def.kind === 'pwr') {
      hasPwrConnector = true;
      totalInputCapW += def.pwrW;
    }
  });

  (state.ports || []).forEach(pt => {
    const def = getProp(PORT_DEFS, pt.ptype) || PORT_DEFS.usb3;
    const pw = pt.w || def.w, ph = pt.h || def.h;
    if (def.kind === 'display') hasDisplayPort = true;
    portPcieLanes += def.pcie || 0;

    // Расчёт нагрева порта: силовые разъёмы греются от квадрата нагрузки (I²R), I/O — от трафика
    let ptTemp = isIdle ? 36 : 41;
    if (def.kind === 'pwr') {
      const shareW = totalInputCapW > 0 ? totalPwr * (def.pwrW / totalInputCapW) : totalPwr;
      const loadRatio = shareW / Math.max(1, def.pwrW);
      ptTemp = isIdle ? 37 : (40 + Math.pow(loadRatio, 1.65) * 48);
    } else if (def.kind === 'io') {
      ptTemp = isIdle ? 36 : (42 + (def.pcie || 1) * 2.5);
    }

  const air = sampleBoxAir((pt.x - cz.ox) + m, (pt.y - cz.oy) + m, pw, ph);
    if (air.avgSpeed > 0.08 && air.temp <= 45) ptTemp -= Math.min(10, Math.round(air.avgSpeed * 8));
    ptTemp = Math.max(35, Math.min(115, Math.round(ptTemp)));
    if (ptTemp > maxPortTemp) maxPortTemp = ptTemp;

    portDetails.push({
      id: pt.id, x: pt.x, y: pt.y, w: pw, h: ph,
      ptype: pt.ptype, tag: def.tag, kind: def.kind, cls: def.cls,
      pwrW: def.pwrW, pcie: def.pcie, temp: ptTemp
    });
  });

  usedPcieLanes += portPcieLanes;
  const isPwrPlugLimited = hasPwrConnector && totalPwr > totalInputCapW;
  const noDisplayOutput = hasDisplayPort && aggALU <= 0;
  const noDisplayEngine = Boolean(hasDisplayPort && !hasDisplayEngine);
  const batMaxW = batDef ? batDef.maxW : 0;
  const isBatLimited = pMode === 'battery' && (!hasBattery || totalPwr > batMaxW);
if (isBatLimited) {
  const targetCap = hasBattery ? Math.max(10, batMaxW) : 5;
  const fixedAux = totalVrmLossW + rawRamPwr + pcieLinkPwr + totalSsdPwr + totalWifiPwr;
  const availChips = Math.max(5, targetCap - fixedAux);
  const bRatio = Math.max(0.15, Math.min(1.0, availChips / Math.max(1, aggPwr)));
  const bFreq = Math.pow(bRatio, 0.58);
  const bThrot = Math.round((1 - bFreq) * 100);
  aggPwr = +(aggPwr * bRatio).toFixed(1);
  socketResults.forEach(sr => {
    sr.totalPwr = +(sr.totalPwr * bRatio).toFixed(1);
    sr.isPowerLimited = true;
    sr.throttlePct = Math.max(sr.throttlePct || 0, bThrot);
    sr.chipletStats.forEach(cst => {
      cst.pwr = +(cst.pwr * bRatio).toFixed(1);
      cst.blocks.forEach(br => {
        br.p = +(br.p * bRatio).toFixed(1);
        if (br.freq) br.freq = +(br.freq * bFreq).toFixed(2);
      });
    });
  });
}

  if (isPwrPlugLimited && totalInputCapW > 0) {
    const fixedAuxPwr = totalVrmLossW + rawRamPwr + pcieLinkPwr + totalSsdPwr + totalWifiPwr;
    const availForChips = Math.max(15, totalInputCapW - fixedAuxPwr);
    const plugRatio = Math.max(0.25, Math.min(1.0, availForChips / Math.max(1, aggPwr)));
    const plugFreqScale = Math.pow(plugRatio, 0.58);
    const plugThrotPct = Math.round((1 - plugFreqScale) * 100);

    aggPwr = +(aggPwr * plugRatio).toFixed(1);
    socketResults.forEach(sr => {
      sr.totalPwr = +(sr.totalPwr * plugRatio).toFixed(1);
      sr.isPowerLimited = true;
      sr.throttlePct = Math.max(sr.throttlePct || 0, plugThrotPct);
      sr.chipletStats.forEach(cst => {
        cst.pwr = +(cst.pwr * plugRatio).toFixed(1);
        cst.blocks.forEach(br => {
          br.p = +(br.p * plugRatio).toFixed(1);
          if (br.freq) br.freq = +(br.freq * plugFreqScale).toFixed(2);
        });
      });
    });
  }
  window._lastPhysMs = +(performance.now() - _physT0).toFixed(2);
  window._physTickCount = (window._physTickCount || 0) + 1;
  
if (pMode !== 'mains' && !isBatLimited) {
  const modeCapScale = powerMult;
  const modeFreqScale = Math.pow(modeCapScale, 0.58);
  const modeThrot = Math.round((1 - modeFreqScale) * 100);
  aggPwr = +(aggPwr * modeCapScale).toFixed(1);
  socketResults.forEach(sr => {
    sr.totalPwr = +(sr.totalPwr * modeCapScale).toFixed(1);
    sr.isPowerLimited = true;
    sr.throttlePct = Math.max(sr.throttlePct || 0, modeThrot);
    sr.chipletStats.forEach(cst => {
      cst.pwr = +(cst.pwr * modeCapScale).toFixed(1);
      cst.blocks.forEach(br => {
        br.p = +(br.p * modeCapScale).toFixed(1);
        if (br.freq) br.freq = +(br.freq * modeFreqScale).toFixed(2);
      });
    });
  });
}

totalPwr = +(aggPwr + totalVrmLossW + rawRamPwr + pcieLinkPwr + totalSsdPwr + totalWifiPwr).toFixed(1);

const finalTotalPwr = isBatLimited
  ? (hasBattery ? Math.min(totalPwr, batMaxW) : 5)
  : (isPwrPlugLimited ? Math.min(totalPwr, totalInputCapW) : totalPwr);
const runtimeH = (batDef && finalTotalPwr > 0)
  ? +((batDef.wh * ((state.batChargePct || 100) / 100)) / finalTotalPwr).toFixed(1)
  : 0;

if (state.fanCurveEnabled && _curveTempOverride === undefined && (state.coolFans || []).length > 0) {
  const baseEst = isIdle ? 42 : (workload === 'gaming' ? 74 : 84);
  return simulate(Math.round((baseEst + globalMaxTemp) * 0.5));
}

return {
  
socketResults,
chipletStats: activeRes.chipletStats,
monoYield: activeRes.monoYield,
avgMcmYield: activeRes.avgMcmYield,
icLat: activeRes.icLat,
icPwr: activeRes.icPwr,
totalArea: +aggArea.toFixed(1),
totalPwr: finalTotalPwr,
avgPkgTemp: globalAvgTemp,
maxPkgTemp: globalMaxTemp,
totalL3: aggL3,
totalALU: aggALU,
totalRT,
totalTensor,
hitRate,
cpuMemGB,
gpuMemGB,
cpuBus,
gpuBus,
cpuBW,
gpuBW,
peakBW,
avgTraceMm,
totalMemLatency,
maxRamTemp,
isMemThrottled,
maxVrmTemp,
totalVrmLossW: +totalVrmLossW.toFixed(1),
traceDetails,
vrmDetails,
chokeDetails,
vrmRipplePct,
ssdDetails,
totalSsdGB,
maxSsdTemp,
usedPcieLanes,
totalPcieLanes,
wifiDetails,
totalNoiseDb: aero.totalNoiseDb,
coolingPerf,
aero,
cpuL3,
gpuCacheMB,
hasGpuBlocks: aggALU > 0,
pcieBreakdown,
portDetails,
totalInputCapW,
hasPwrConnector,
isPwrPlugLimited,
noDisplayOutput,
maxPortTemp,
m2SlotDetails,
evaluateCoolingSystem,
dimSlotDetails,
isSingleChannel,
powerMode: pMode, batDef, hasBattery, isBatLimited, runtimeH,
vcCoveragePct, isVcDryOut,
healthPct,
totalL4, hasLpEcore, hasImc, imcChannels, noImcOnDie,
hasVideoCodec, hasDisplayEngine, noDisplayEngine, onDieHbmGB,
isPlatformLimited,
platformSplitTxt,
  };
}
