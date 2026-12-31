/* === МОДУЛЬ «ТЕПЛОВАЯ ВОЛНА» (КЛЕТОЧНАЯ ДИНАМИЧЕСКАЯ ТЕРМОГРАММА СО, v3.2-beta) === */
(function () {
  'use strict';

  const AMBIENT = () => 35;
  const STEP = 16;
  const PAD = 6;

  const TW = {
    on: false, paused: false, t: 0, speed: 1, last: 0, acc: 0,
    nodes: new Map(), chain: [], worst: null,
    gridW: 0, gridH: 0, cellMap: null,
    cv: null, ctx: null, panel: null, raf: 0,
    prevHeatmap: false
  };

  function tauOf(kind, o) {
    const area = (o.w || 2) * (o.h || 2);
    if (kind === 'die')   return 1.6;
    if (kind === 'plate') return 3.0 + area * (o.z || 2.5) * 0.075;
    if (kind === 'vc')    return 2.4 + area * (o.z || 3.0) * 0.055;
    if (kind === 'pipe') {
      let L = 0;
      const p = o.pts || [];
      for (let i = 1; i < p.length; i++) L += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
      return 2.2 + L * 0.13;
    }
    if (kind === 'rad')   return 9.0 + area * ((o.z || 8) / 8) * 0.55 * (o.mat === 'copper' ? 1.25 : 1.0);
    if (kind === 'spr')   return 5.0 + area * (o.z || 1.5) * 0.12;
    return 4.0;
  }

  function overlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // Строим привязку каждой клетки доски к самому горячему элементу СО в этой клетке
  function rebuildCellMapping(gridW, gridH) {
    TW.gridW = gridW;
    TW.gridH = gridH;
    const map = Array.from({ length: gridH }, () => new Array(gridW).fill(null));

    const markRect = (rect, key, prio) => {
      const x0 = Math.max(0, Math.floor(rect.x));
      const y0 = Math.max(0, Math.floor(rect.y));
      const x1 = Math.min(gridW - 1, Math.ceil(rect.x + rect.w) - 1);
      const y1 = Math.min(gridH - 1, Math.ceil(rect.y + rect.h) - 1);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (!map[y][x] || map[y][x].prio < prio) {
            map[y][x] = { key, prio };
          }
        }
      }
    };

    // Приоритеты клеток: 1 = VC / пластины, 2 = радиаторы, 3 = медные пятки, 4 = трубки, 5 = кристаллы
    TW.nodes.forEach((n, key) => {
      if (n.kind === 'spr') markRect(n.rect, key, 1);
      else if (n.kind === 'vc') {
        if (n.pts && n.pts.length >= 3 && typeof samplePolygonPoints === 'function' && typeof pointInPoly === 'function') {
          const sm = samplePolygonPoints(n.pts);
          for (let y = 0; y < gridH; y++) {
            for (let x = 0; x < gridW; x++) {
              if (pointInPoly(x + 0.5, y + 0.5, sm) && (!map[y][x] || map[y][x].prio < 1)) {
                map[y][x] = { key, prio: 1 };
              }
            }
          }
        } else {
          markRect(n.rect, key, 1);
        }
      } else if (n.kind === 'rad') markRect(n.rect, key, 2);
      else if (n.kind === 'plate') markRect(n.rect, key, 3);
      else if (n.kind === 'pipe' && n.pts && n.pts.length >= 2) {
        const halfR = n.obj.dia === 10 ? 0.85 : n.obj.dia === 8 ? 0.65 : 0.45;
        for (let i = 1; i < n.pts.length; i++) {
          const a = n.pts[i - 1], b = n.pts[i];
          const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2));
          for (let s = 0; s <= steps; s++) {
            const px = a.x + (b.x - a.x) * (s / steps);
            const py = a.y + (b.y - a.y) * (s / steps);
            const gx = Math.floor(px), gy = Math.floor(py);
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                const xx = gx + dx, yy = gy + dy;
                if (xx >= 0 && xx < gridW && yy >= 0 && yy < gridH) {
                  if (Math.hypot(xx + 0.5 - px, yy + 0.5 - py) <= halfR + 0.55) {
                    if (!map[yy][xx] || map[yy][xx].prio < 4) map[yy][xx] = { key, prio: 4 };
                  }
                }
              }
            }
          }
        }
      } else if (n.kind === 'die') markRect(n.rect, key, 5);
    });

    TW.cellMap = map;
  }

  function sync() {
    const seen = new Set();
    const add = (key, kind, obj, target, rect, pts) => {
      seen.add(key);
      let n = TW.nodes.get(key);
      if (!n) {
        n = { T: AMBIENT(), tau: tauOf(kind, obj), t63: null, born: TW.t };
        TW.nodes.set(key, n);
      }
      n.kind = kind;
      n.obj = obj;
      n.target = target;
      n.rect = rect;
      n.pts = pts || null;
      n.tau = tauOf(kind, obj);
    };

    let sim;
    try { sim = simulate(); } catch (_) { return null; }
    const cz = getCoolZoneBounds();
    const m = cz.m, ox = cz.ox, oy = cz.oy;

    (state.sockets || []).forEach(s => {
      const sr = sim.socketResults.get(s.id);
      if (!sr) return;
      (s.chiplets || []).forEach(c => {
        const cs = sr.chipletStats.get(c.id);
        if (!cs || cs.isEmpty) return;
add('die:' + c.id, 'die', { w: c.w / 5, h: c.h / 5 },
  cs.maxTemp || AMBIENT(),
  { x: s.x + (c.x / 5) - ox + m, y: s.y + (c.y / 5) - oy + m, w: c.w / 5, h: c.h / 5 });

      });
    });

    (state.coolPlates || []).forEach(p => {
      let hot = AMBIENT();
      TW.nodes.forEach(n => { if (n.kind === 'die' && overlap(n.rect, p)) hot = Math.max(hot, n.target); });
      const timDef = getProp(TIM_DEFS, p.tim) || TIM_DEFS.paste;
      const dropTim = 2 + (timDef.hotspotDelta || 4) * 1.4;
      add('plate:' + p.id, 'plate', p, hot > AMBIENT() ? Math.max(AMBIENT() + 2, hot - dropTim) : AMBIENT(), p);
    });

    if (state.vcPolygon && state.vcPolygon.length >= 3) {
      let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
      state.vcPolygon.forEach(pt => {
        minX = Math.min(minX, pt.x); minY = Math.min(minY, pt.y);
        maxX = Math.max(maxX, pt.x); maxY = Math.max(maxY, pt.y);
      });
      const vcRect = { x: minX, y: minY, w: Math.max(2, maxX - minX), h: Math.max(2, maxY - minY) };
      let hotVc = AMBIENT();
      TW.nodes.forEach(n => { if (n.kind === 'die' && overlap(n.rect, vcRect)) hotVc = Math.max(hotVc, n.target); });
      const vcTim = getProp(TIM_DEFS, state.vcTim) || TIM_DEFS.ptm7950;
      const dropVc = 2 + (vcTim.hotspotDelta || 2) * 1.2;
      add('vc:main', 'vc', { w: vcRect.w, h: vcRect.h, z: state.vcZ || 3.0 },
        hotVc > AMBIENT() ? Math.max(AMBIENT() + 2, hotVc - dropVc) : AMBIENT(),
        vcRect, state.vcPolygon);
    }

    (state.coolSpreaders || []).forEach(p => {
      const hotSp = Math.max(sim.maxRamTemp || AMBIENT(), sim.maxVrmTemp || AMBIENT());
      add('spr:' + p.id, 'spr', p, hotSp > AMBIENT() ? hotSp - 6 : AMBIENT(), p);
    });

    (state.coolPipes || []).forEach(hp => {
      const st = sim.coolingPerf.pipeStats.get(hp.id);
      const p = hp.pts || [];
      if (!p.length) return;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      p.forEach(q => {
        x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y);
        x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y);
      });
let touchedBaseT = AMBIENT();
TW.nodes.forEach(n => {
  if ((n.kind === 'plate' || n.kind === 'vc' || n.kind === 'spr') && overlap(n.rect, { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) })) {
    if (n.target > touchedBaseT) touchedBaseT = n.target;
  }
});
const contactRatio = st ? Math.max(0.25, (st.plateFactorPct || 50) / 100) : 0.5;
const thickFactor = Math.min(1.0, (hp.thickZ || 2.5) / (hp.dia || 8));
const diaDrop = (hp.dia === 10 ? 4.0 : hp.dia === 8 ? 6.0 : 8.5) / (contactRatio * (0.65 + 0.35 * thickFactor));
const pipeMidT = touchedBaseT > AMBIENT()
  ? Math.max(AMBIENT() + 2, touchedBaseT - diaDrop)
  : AMBIENT();
add('pipe:' + hp.id, 'pipe', hp, pipeMidT,
        { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }, p);
    });

    (state.coolRads || []).forEach(r => {
      const o = sim.coolingPerf.radOutputs.find(z => z.id === r.id);
      const air = o ? o.airflow : 0.25;
      let feed = AMBIENT();
      TW.nodes.forEach(n => {
        if ((n.kind === 'pipe' || n.kind === 'vc' || n.kind === 'spr') && overlap(n.rect, { x: r.x - 1, y: r.y - 1, w: r.w + 2, h: r.h + 2 })) {
          feed = Math.max(feed, n.target);
        }
      });
      const tgt = AMBIENT() + (feed - AMBIENT()) / Math.sqrt(Math.max(0.35, air) * 1.35);
      add('rad:' + r.id, 'rad', r, Math.min(94, tgt), r);
    });

    TW.nodes.forEach((_, k) => { if (!seen.has(k)) TW.nodes.delete(k); });
    rebuildCellMapping(cz.gridW, cz.gridH);
    return sim;
  }

  function buildChain(sim) {
    const peakOf = kind => {
      let m = null;
      TW.nodes.forEach(v => { if (v.kind === kind && (m === null || v.T > m)) m = v.T; });
      return m;
    };
    const P = Math.max(8, sim.totalPwr || 0);
    const die = peakOf('die') ?? AMBIENT();
    const base = peakOf('vc') ?? peakOf('plate') ?? AMBIENT();
    const pipe = peakOf('pipe') ?? base;
    const rad = peakOf('rad') ?? AMBIENT();
    const air = AMBIENT();

    const links = [
      { n: 'Кристалл → пятка / VC (TIM)', fromT: die, toT: base, d: Math.max(0, die - base) },
      { n: 'Пятка / VC → трубка (контакт)', fromT: base, toT: pipe, d: Math.max(0, base - pipe) },
      { n: 'Трубка → радиатор', fromT: pipe, toT: rad, d: Math.max(0, pipe - rad) },
      { n: 'Радиатор → воздух', fromT: rad, toT: air, d: Math.max(0, rad - air) }
    ];
    links.forEach(l => { l.r = l.d / P; });
    TW.chain = links;
    TW.worst = links.reduce((a, b) => (b.r > a.r ? b : a), links[0]);
  }

  function step(dt) {
    TW.t += dt;
    TW.nodes.forEach(n => {
      const k = Math.min(1, dt / Math.max(0.2, n.tau));
      const before = n.T;
      n.T += (n.target - n.T) * k;
      n.flow = n.T - before;
    });
  }

  function detach() {
    if (TW.cv && TW.cv.parentNode) TW.cv.parentNode.removeChild(TW.cv);
    TW.cv = null;
    TW.ctx = null;
  }

  function attach() {
    if (!TW.on || state.level !== -1) { detach(); return; }
    const board = document.querySelector('#boardWrap .substrate');
    if (!board) return;
    const cz = getCoolZoneBounds();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const logW = cz.gridW * STEP;
    const logH = cz.gridH * STEP;
    if (!TW.cv || TW.cv.parentNode !== board) {
      detach();
      TW.cv = document.createElement('canvas');
      TW.cv.width = Math.round(logW * dpr);
      TW.cv.height = Math.round(logH * dpr);
      TW.cv.style.cssText = 'position:absolute;left:' + PAD + 'px;top:' + PAD + 'px;width:' + logW + 'px;height:' + logH + 'px;pointer-events:none;z-index:40;';
      board.appendChild(TW.cv);
      TW.ctx = TW.cv.getContext('2d');
      TW.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    draw();
  }

  function col(T, a) {
    const r = Math.max(0, Math.min(1, (T - AMBIENT()) / 62));
    return 'hsla(' + Math.round((1 - r) * 225) + ',90%,52%,' + a + ')';
  }

  // Рисуем дискретную клеточную термограмму с чёткими неперекрывающимися плашками
  function draw() {
    if (!TW.ctx || !TW.cellMap) return;
    const c = TW.ctx;
    const logW = TW.gridW * STEP;
    const logH = TW.gridH * STEP;
    c.clearRect(0, 0, logW, logH);

    for (let y = 0; y < TW.gridH; y++) {
      const row = TW.cellMap[y];
      for (let x = 0; x < TW.gridW; x++) {
        const cell = row[x];
        if (!cell) continue;
        const n = TW.nodes.get(cell.key);
        if (!n) continue;
        const dT = n.T - AMBIENT();
        if (dT < 0.8) continue;

        c.fillStyle = col(n.T, Math.min(0.68, 0.24 + dT / 110));
        c.fillRect(x * STEP + 1.5, y * STEP + 1.5, STEP - 3, STEP - 3);
      }
    }

    // Бейджи температур с защитой от наложения друг на друга
    const placedBadges = [];
    const order = ['die', 'rad', 'vc', 'plate'];
    order.forEach(kind => {
      TW.nodes.forEach(n => {
        if (n.kind !== kind) return;
        const r = n.rect;
        if (!r || (n.T - AMBIENT()) < 1) return;
        let cx = Math.round((r.x + r.w / 2) * STEP);
        let cy = Math.round((r.y + r.h / 2) * STEP);
        if (kind === 'plate') cy += 12; // сдвигаем пятку чуть ниже центра кристалла

        // Если рядом уже есть плашка — сдвигаем вниз, чтобы никогда не двоились
        const label = (kind === 'die' ? 'CPU/GPU ' : kind === 'plate' ? 'Пятка ' : '') + Math.round(n.T) + '°';
        c.font = 'bold 10px monospace';
        const tw = Math.ceil(c.measureText(label).width) + 10;

        cy = Math.max(10, Math.min(logH - 10, cy));
        let guard = 0;
        while (placedBadges.some(b => Math.abs(b.x - cx) < 38 && Math.abs(b.y - cy) < 16) && guard < 12) {
          cy = (cy + 16 <= logH - 10) ? (cy + 16) : Math.max(10, cy - 16);
          guard++;
        }
        cx = Math.max(Math.round(tw / 2) + 2, Math.min(logW - Math.round(tw / 2) - 2, cx));
        placedBadges.push({ x: cx, y: cy });

        const bx = cx - Math.round(tw / 2);
        const by = cy - 8;

        c.fillStyle = 'rgba(9,13,22,0.9)';
        c.fillRect(bx, by, tw, 15);
        c.strokeStyle = col(n.T, 0.85);
        c.lineWidth = 1;
        c.strokeRect(bx + 0.5, by + 0.5, tw - 1, 14);

        c.fillStyle = '#f8fafc';
        c.textAlign = 'center';
        c.fillText(label, cx, cy + 3);
      });
    });
  }

  function getPanel() {
    if (TW.panel) return TW.panel;
    const p = document.createElement('div');
    p.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:96px;z-index:9990;' +
      'background:rgba(9,13,22,0.96);border:1px solid #334155;border-radius:10px;padding:8px 14px;' +
      'color:#e2e8f0;font:12px/1.35 system-ui;box-shadow:0 12px 34px rgba(0,0,0,0.85);width:680px;max-width:94vw;';
    document.body.appendChild(p);
    TW.panel = p;
    return p;
  }

  function renderPanel() {
    const p = getPanel();
    const btn = (t, act) => '<button data-a="' + act + '" style="padding:2px 8px;font-size:11px;' +
      'background:#1e293b;border:1px solid #475569;color:#f8fafc;border-radius:5px;cursor:pointer;font-weight:600;">' + t + '</button>';

    const colsHtml = TW.chain.map(l => {
      const bad = TW.worst && l.n === TW.worst.n && l.r > 0.05;
      return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:3px 6px;background:#0f172a;border-radius:5px;border:1px solid ' +
        (bad ? '#ef4444' : '#1e293b') + ';' + (bad ? 'color:#fca5a5;font-weight:700;' : 'color:#cbd5e1;') + '">' +
        '<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + (bad ? '⚠ ' : '') + l.n + '</span>' +
        '<span style="font-family:monospace;font-size:11px;white-space:nowrap;">' + Math.round(l.fromT) + '°→' + Math.round(l.toT) + '° (Δ' + l.d.toFixed(1) + '°)</span></div>';
    }).join('');

    p.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">' +
      '<b style="color:#38bdf8;">🌊 Тепловая волна (Матрица СО)</b>' +
      '<span style="font-family:monospace;color:#fbbf24;">t = ' + TW.t.toFixed(1) + ' с</span>' +
      '<span style="font-size:10px;color:#64748b;">• Красным подсвечено главное узкое место</span>' +
      '<span style="flex:1;"></span>' +
      btn('×' + TW.speed, 'speed') +
      btn(TW.paused ? '▶' : '⏸', 'pause') +
      btn('⟲', 'reset') +
      btn('✕', 'close') + '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:5px 10px;">' + colsHtml + '</div>';

    p.querySelectorAll('button').forEach(b => { b.onclick = () => act(b.dataset.a); });
  }
function act(a) {
if (a === 'close') { stop(); return; }
if (a === 'pause') { TW.paused = !TW.paused; }
if (a === 'speed') { TW.speed = TW.speed === 1 ? 2 : TW.speed === 2 ? 4 : 1; }
if (a === 'reset') { TW.t = 0; TW.nodes.clear(); TW.paused = false; }
const s = sync();
if (s) { buildChain(s); renderPanel(); attach(); }
}
function loop(now) {
if (!TW.on) return;
if (TW.paused) {
TW.last = now;
TW.raf = requestAnimationFrame(loop);
return;
}
const dt = Math.min(0.1, (now - TW.last) / 1000);
TW.last = now;
TW.acc += dt * TW.speed;
let stepped = false;
while (TW.acc >= 0.1) { step(0.1); TW.acc -= 0.1; stepped = true; }
if (!TW._pt || now - TW._pt > 400) {
TW._pt = now;
const s = sync();
if (s) { buildChain(s); renderPanel(); }
}
if (stepped) attach();
TW.raf = requestAnimationFrame(loop);
}
function start() {
if (TW.on) return;
TW.on = true;
TW.paused = false;
TW.t = 0;
TW.nodes.clear();
TW.last = performance.now();
TW.acc = 0;
TW.prevHeatmap = Boolean(state.heatmapMode);
if (state.heatmapMode) state.heatmapMode = false; // временно убираем статичный тепловизор, чтобы не мешал
if (state.level !== -1) state.level = -1;
if (typeof render === 'function') render();
const s0 = sync();
if (s0) { buildChain(s0); renderPanel(); attach(); }
if (typeof showToast === 'function') showToast('🌊 Тепловая волна: клеточная термограмма прогрева');
TW.raf = requestAnimationFrame(loop);
}
function stop() {
TW.on = false;
cancelAnimationFrame(TW.raf);
detach();
if (TW.panel && TW.panel.parentNode) TW.panel.parentNode.removeChild(TW.panel);
TW.panel = null;
if (TW.prevHeatmap) state.heatmapMode = true;
if (typeof render === 'function') render();
}
function hook() {
if (typeof window.renderNow === 'function' && !window.renderNow._tw) {
const orig = window.renderNow;
const wrapped = function () { orig.apply(this, arguments); if (TW.on) attach(); };
wrapped._tw = true;
window.renderNow = wrapped;
}
const bar = document.querySelector('.topbar') || document.querySelector('header') || document.body;
if (bar && !document.getElementById('twBtn')) {
const b = document.createElement('button');
b.id = 'twBtn';
b.textContent = '🌊 Тепловая волна';
b.title = 'Показать динамику прогрева по клеткам СО во времени и найти узкое место';
b.style.cssText = 'margin-left:6px;background:#0f172a;border:1px solid #38bdf8;color:#7dd3fc;' +
'padding:4px 10px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600';
b.onclick = () => (TW.on ? stop() : start());
bar.appendChild(b);
}
}
setTimeout(hook, 120);
window.ThermalWave = { start, stop };
})()
