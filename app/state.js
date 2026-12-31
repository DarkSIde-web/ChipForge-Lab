/* === СПРАВОЧНИКИ И ИНЖЕНЕРНЫЕ КОНСТАНТЫ === */

const NODES = {
  2:  { name: '2 нм (GAAFET)', density: 1.55, pwrMult: 0.68, freqBonus: 1.12, defectRate: 0.0022 },
  3:  { name: '3 нм (FinFET)', density: 1.35, pwrMult: 0.78, freqBonus: 1.07, defectRate: 0.0016 },
  4:  { name: '4 нм (Enhanced)', density: 1.18, pwrMult: 0.88, freqBonus: 1.03, defectRate: 0.0012 },
  5:  { name: '5 нм (Standard)', density: 1.00, pwrMult: 1.00, freqBonus: 1.00, defectRate: 0.0009 },
  6:  { name: '6 нм (Value)',    density: 0.88, pwrMult: 1.12, freqBonus: 0.96, defectRate: 0.0007 },
  10: { name: '10 нм / Intel 7', density: 0.65, pwrMult: 1.32, freqBonus: 0.90, defectRate: 0.0005 },
  14: { name: '14 нм (Legacy)',  density: 0.48, pwrMult: 1.55, freqBonus: 0.82, defectRate: 0.0004 }
};
function getNodeSizeScale(nodeNm) {
  const nDef = getProp(NODES, nodeNm) || NODES[4];
  return Math.round(Math.sqrt(1.18 / (nDef.density || 1.0)) * 100) / 100;
}

const BLOCK_DEFS = {
  pcore:    { name: 'P-ядро',           w: 1.8, h: 1.8, cls: 'b-pcore', scalable: false, desc: 'Производительное ядро (3.24 мм² на 4нм)' },
  ecore:    { name: 'E-ядро',           w: 0.8, h: 0.8, cls: 'b-ecore', scalable: false, desc: 'Энергоэффективное ядро (0.64 мм²)' },
  lp_ecore: { name: 'LP-E ядро',        w: 0.6, h: 0.6, cls: 'b-ecore', scalable: false, desc: 'Фоновое ядро SoC (0.36 мм², без Boost)' },
  gpu:      { name: 'GPU-блок',         w: 1.0, h: 1.0, cls: 'b-gpu',   scalable: true,  desc: 'Шейдерный кластер (растягиваемый от 1×1 мм)' },
  rt:       { name: 'RT-ядра',          w: 1.0, h: 1.0, cls: 'b-rt',    scalable: true,  desc: 'Аппаратная трассировка лучей (растягиваемая)' },
  npu:      { name: 'Тензор / NPU',     w: 1.0, h: 1.0, cls: 'b-npu',   scalable: true,  desc: 'DLSS / ИИ-ускорение (растягиваемый)' },
  l3:       { name: 'Кэш L3',           w: 1.0, h: 1.0, cls: 'b-l3',    scalable: true,  desc: 'Общий кэш L3 (растягиваемый, 3D V-Cache)' },
  l4:       { name: 'Infinity Cache',   w: 1.0, h: 1.0, cls: 'b-l3',    scalable: true,  desc: 'Крупный буфер L4 (растягиваемый, +hitRate)' },
  mem:      { name: 'Память PHY',       w: 1.0, h: 1.0, cls: 'b-mem',   scalable: true,  desc: 'Физический интерфейс памяти (растягиваемый)' },
  imc:      { name: 'Контроллер IMC',   w: 1.0, h: 1.0, cls: 'b-mem',   scalable: true,  desc: 'Memory Subsystem — контроллер каналов и частоты ОЗУ' },
  io:       { name: 'I/O PCIe',         w: 1.0, h: 1.0, cls: 'b-io',    scalable: true,  desc: 'Линии PCIe / Interconnect (растягиваемый)' },
  codec:    { name: 'Видеокодек',       w: 1.0, h: 1.0, cls: 'b-rt',    scalable: true,  desc: 'Аппаратный медиа-движок AV1 / HEVC (Xe Media)' },
  display:  { name: 'Display Engine',   w: 1.0, h: 1.0, cls: 'b-io',    scalable: true,  desc: 'Контроллер вывода изображения на HDMI / DP (растягиваемый)' },
  hbm:      { name: 'Стек HBM3e',       w: 1.0, h: 1.0, cls: 'b-gpu',   scalable: true,  desc: '3D-стек памяти HBM3e на подложке/кристалле' },
  tsv:      { name: 'Мост TSV',         w: 0.5, h: 0.5, cls: 'b-tsv',   scalable: false, desc: 'Вертикальный теплоотвод сквозь кремний' }
};

const INTERCONNECTS = {
  mono:  { name: 'Монолит (Единый кристалл)', lat: 2,  pwr: 0.5, bw: 800 },
  emib:  { name: 'Кремниевые мосты (EMIB)',   lat: 6,  pwr: 3.5, bw: 520 },
  cowos: { name: 'Интерпозер (CoWoS / 2.5D)', lat: 5,  pwr: 5.0, bw: 950 },
  org:   { name: 'Органика (MCM / Infinity)', lat: 14, pwr: 8.5, bw: 260 }
};

const MEM_TYPES = {
  ddr4:    { name: 'DDR4-3200 (DIMM/SO-DIMM)',   bwPerCh: 25.6,  lat: 62, pwrPerGB: 0.30, busPerChip: 64, gpuOnly: false },
  ddr5:    { name: 'DDR5-6400 (DIMM/SO-DIMM)',   bwPerCh: 51.2,  lat: 68, pwrPerGB: 0.25, busPerChip: 64, gpuOnly: false },
  lpddr4x: { name: 'LPDDR4X-4266 (Распаяно)',    bwPerCh: 17.1,  lat: 70, pwrPerGB: 0.18, busPerChip: 32, gpuOnly: false },
  lpddr5x: { name: 'LPDDR5X-8533 (Распаяно)',    bwPerCh: 34.1,  lat: 74, pwrPerGB: 0.14, busPerChip: 32, gpuOnly: false },
  gddr6:   { name: 'GDDR6 (20 Гбит/с, VRAM)',    bwPerCh: 80.0,  lat: 85, pwrPerGB: 1.85, busPerChip: 32, gpuOnly: true },
  gddr6x:  { name: 'GDDR6X (23 Гбит/с, VRAM)',   bwPerCh: 92.0,  lat: 88, pwrPerGB: 2.25, busPerChip: 32, gpuOnly: true },
  gddr7:   { name: 'GDDR7 (32 Гбит/с, VRAM)',    bwPerCh: 128.0, lat: 82, pwrPerGB: 1.65, busPerChip: 32, gpuOnly: true },
  hbm3e:   { name: 'HBM3e (Стек 1024-bit, VRAM)', bwPerCh: 64.0,  lat: 76, pwrPerGB: 1.15, busPerChip: 64, gpuOnly: true }
};

const RAM_FORMS = {
  sodimm: { name: 'Планка SO-DIMM (Ноутбук • 70×30 мм)', w: 14, h: 6, bus: 64, defGB: 16, latMod: 2.5, gpu: false },
  dimm:   { name: 'Планка DIMM (Десктоп • 133×10 мм)',  w: 2, h: 26, bus: 64, defGB: 16, latMod: 4.0, gpu: false },
  lp_bga: { name: 'BGA Распайка LPDDR (10×15мм)',w: 2, h: 3,  latMod: -2.0, bus: 64,   defGB: 16, gpu: false },
  g_bga:  { name: 'VRAM Банка GDDR (15×15мм)',   w: 3, h: 3,  latMod: 0,    bus: 32,   defGB: 4,  gpu: true },
};

const TIM_DEFS = {
  paste:   { name: 'Термопаста (8.5 Вт/мК)',   cond: 0.78, hotspotDelta: 6 },
  ptm7950: { name: 'PTM7950 Фазовый переход',  cond: 0.96, hotspotDelta: 1 },
  lm:      { name: 'Жидкий металл (73 Вт/мК)', cond: 1.08, hotspotDelta: 0 }
};

const PAD_DEFS = {
  none:  { name: 'Нет (Воздушный зазор)',    drop: 1,  passiveEff: 0.10, ulCond: 0.45, ulDelta: 22 },
  pad6:  { name: 'Термопрокладка (6 Вт/мК)', drop: 7,  passiveEff: 0.85, ulCond: 0.72, ulDelta: 9 },
  pad12: { name: 'Термопрокладка (12 Вт/мК)',drop: 11, passiveEff: 1.10, ulCond: 0.85, ulDelta: 5 },
  putty: { name: 'Жидкая прокладка (Laird)', drop: 14, passiveEff: 1.25, ulCond: 0.92, ulDelta: 3 }
};
const VRM_DEFS = {
  drmos:  { name: 'DrMOS 90A (КПД 94%)',    maxA: 90, lossRate: 0.06, heatMult: 0.72, role: 'core', tag: 'DrMOS' },
  mosfet: { name: 'MOSFET 50A (КПД 86%)',   maxA: 50, lossRate: 0.14, heatMult: 1.25, role: 'core', tag: 'MOSFET' },
  memvrm: { name: 'Mem VRM (ОЗУ / VRAM)',   maxA: 40, lossRate: 0.08, heatMult: 0.85, role: 'mem',  tag: 'MemVRM' }
};
const SSD_FORMS = {
  m2_2280: { name: 'M.2 NVMe 2280 (22×80 мм)', w: 4, h: 16 },
  m2_2242: { name: 'M.2 NVMe 2242 (22×42 мм)', w: 4, h: 8 },
  bga_ssd: { name: 'BGA SSD (15×15 мм)',       w: 3, h: 3 }
};
const WIFI_DEFS = {
  wifi6e: { name: 'Wi-Fi 6E + BT 5.3 (2.4 Гбит/с)', pwr: 1.8, lanes: 1, speedGbps: 2.4, tag: 'Wi-Fi 6E' },
  wifi7:  { name: 'Wi-Fi 7 + BT 5.4 (5.8 Гбит/с)',  pwr: 3.2, lanes: 1, speedGbps: 5.8, tag: 'Wi-Fi 7' },
  wifi5g: { name: 'Wi-Fi 7 + 5G Модем (10 Гбит/с)',  pwr: 5.4, lanes: 2, speedGbps: 10.0, tag: 'WiFi7+5G' }
};

const WIFI_FORMS = {
  m2_2230: { name: 'M.2 2230 Key-E (22×30 мм)', w: 4, h: 6 },
  bga_rf:  { name: 'BGA Распайка RF (10×10 мм)', w: 2, h: 2 }
};
const PORT_DEFS = {
  // Разъёмы питания (pwrLimitW — сколько Вт безопасно пропускает разъём)
  dc_180:   { name: 'БП Ноутбука DC-in (180 Вт)', kind: 'pwr', pwrW: 180, pcie: 0, w: 3, h: 2, tag: 'DC 180W', cls: 'b-l3' },
  dc_240:   { name: 'БП Ноутбука DC-in (240 Вт)', kind: 'pwr', pwrW: 240, pcie: 0, w: 3, h: 2, tag: 'DC 240W', cls: 'b-l3' },
  dc_330:   { name: 'БП Ноутбука DC-in (330 Вт)', kind: 'pwr', pwrW: 330, pcie: 0, w: 3, h: 2, tag: 'DC 330W', cls: 'b-l3' },
  atx_24:   { name: 'Питание платы 24-pin ATX (150 Вт)', kind: 'pwr', pwrW: 150, pcie: 0, w: 2, h: 8, tag: 'ATX 24p', cls: 'b-l3' },
  eps_8:    { name: 'Питание CPU 8-pin EPS (235 Вт)', kind: 'pwr', pwrW: 235, pcie: 0, w: 3, h: 2, tag: 'EPS 8p', cls: 'b-l3' },
  pcie_8:   { name: 'Питание GPU 8-pin PCIe (150 Вт)', kind: 'pwr', pwrW: 150, pcie: 0, w: 3, h: 2, tag: 'PCIe 8p', cls: 'b-l3' },
  hpwr_600: { name: 'Питание GPU 12V-2x6 (600 Вт)', kind: 'pwr', pwrW: 600, pcie: 0, w: 3, h: 2, tag: '12V-2x6', cls: 'b-l3' },

  // Порты ввода-вывода I/O
  usb4:     { name: 'Порт USB4 / Thunderbolt (40 Гбит/с)', kind: 'io', pwrW: 0, pcie: 4, w: 2, h: 2, tag: 'USB4 x4', cls: 'b-io' },
  usb3:     { name: 'Порт USB 3.2 Type-A (10 Гбит/с)', kind: 'io', pwrW: 0, pcie: 1, w: 2, h: 2, tag: 'USB 3.2', cls: 'b-io' },
  hdmi21:   { name: 'Видеовыход HDMI 2.1 (4K 144Hz)', kind: 'display', pwrW: 0, pcie: 0, w: 3, h: 2, tag: 'HDMI 2.1', cls: 'b-gpu' },
  dp21:     { name: 'Видеовыход DisplayPort 2.1 (8K)', kind: 'display', pwrW: 0, pcie: 0, w: 3, h: 2, tag: 'DP 2.1', cls: 'b-gpu' },
  lan_25:   { name: 'Сеть 2.5G Ethernet (RJ45)', kind: 'io', pwrW: 0, pcie: 1, w: 3, h: 3, tag: 'LAN 2.5G', cls: 'b-rt' },
  lan_10:   { name: 'Сеть 10G Ethernet (RJ45)', kind: 'io', pwrW: 0, pcie: 2, w: 3, h: 3, tag: 'LAN 10G', cls: 'b-rt' }
};
const BATTERY_DEFS = {
  bat_45: { name: 'АКБ 45 Вт·ч (Ультрабук • до 55 Вт)', wh: 45, maxW: 55 },
  bat_73: { name: 'АКБ 73 Вт·ч (Средний • до 90 Вт)',   wh: 73, maxW: 90 },
  bat_99: { name: 'АКБ 99 Вт·ч (Флагман • до 125 Вт)', wh: 99, maxW: 125 }
};

const PIPE_CAP = { 6: 26, 8: 40, 10: 58 };
const PIPE_CELL_W = { 6: 1.2, 8: 1.6, 10: 2.0 };
const TERM_TOOLTIPS = {
  drmos:   'DrMOS — интегральный силовой каскад VRM (драйвер + верхний/нижний ключи) с высоким КПД (~94%).',
  mosfet:  'MOSFET — дискретный силовой транзистор VRM; дешевле DrMOS, но греется сильнее (КПД ~86%).',
  tsv:     'TSV (Through-Silicon Via) — вертикальные медные микроканалы сквозь кремний для отвода тепла к крышке.',
  vc:      'Vapor Chamber (VC) — плоская испарительная камера с двухфазным контуром (~8.5× теплопроводнее меди).',
  dryout:  'Dry-out — высыхание капиллярного фитиля VC при превышении критической мощности, резко роняет теплоотвод.',
  ripple:  'Ripple — пульсации напряжения питания; сглаживаются установкой дросселей (1 дроссель на 1 фазу VRM).',
  vcache:  '3D V-Cache — дополнительный кристалл кэша L3 (+64 МБ), напаянный вертикально поверх ядра.',
  fpi:     'FPI (Fins Per Inch) — плотность рёбер радиатора на дюйм; выше FPI = больше площадь, но выше шум и сопротивление потоку.',
  emib:    'EMIB / CoWoS — кремниевые мосты или интерпозер для высокоскоростного соединения чиплетов на одной подложке.',
  lp_ecore: 'LP-E ядро — сверхэкономичное фоновое ядро; в простое P/E-ядра засыпают, продлевая автономность АКБ.',
  imc:      'IMC (Integrated Memory Controller) — контроллер памяти кристалла; задаёт число каналов (1/2/4) и потолок ПСП.',
  l4:       'Infinity Cache / L4 — массивный кэш последнего уровня на кристалле; резко снижает обращения в ОЗУ/VRAM.',
  codec:    'Media / Video Codec — аппаратный блок AV1/HEVC; без него видеопоток грузит и греет GPU/CPU.',
  display:  'Display Engine — контроллер вывода на мониторы; без него видеопорты HDMI / DP на плате неактивны.',
  hbm:      'HBM3e Stack — вертикальный стек памяти прямо на подложке/кристалле с широчайшей шиной 1024-bit.'

};

/* === НАЧАЛЬНОЕ СОСТОЯНИЕ СИМУЛЯТОРА === */

const state = {
  pipeDia: 8,
  pipeThickZ: 2.5,
  level: 1, // -1: СО, 0: Плата PCB, 1: Подложка сокета, 2: Внутри чиплета
  workload: 'gaming',
  idleMode: 'background',
  platformLimitEnabled: false,
  platformPowerLimit: 150,
  platformGpuBias: 50,
  boostEnabled: true,
  heatmapMode: false,
  zoom: 1.0,
  vrmType: 'drmos',
  ssdForm: 'm2_2280',
  ssdCapGB: 1024,
  ssdGen: 5,
  wifiGen: 'wifi7',
  wifiForm: 'm2_2230',
  portType: 'dc_240',
  ports: [
    { id: 'pt1', x: 2, y: 12, w: 3, h: 2, ptype: 'dc_240' },
    { id: 'pt2', x: 2, y: 16, w: 2, h: 2, ptype: 'usb4' },
    { id: 'pt3', x: 2, y: 20, w: 3, h: 2, ptype: 'hdmi21' }
  ],
  powerMode: 'mains', // 'mains' (Сеть) | 'hybrid' (Гибрид) | 'battery' (Батарея)
  batChargePct: 100,
  batConnectors: [
    { id: 'bat1', x: 18, y: 27, w: 3, h: 2, batKey: 'bat_99' }
  ],

  // Габариты платы PCB (1 клетка = 5 мм)
  pcbW: 36,
  pcbH: 28,
  pcbTool: 'ram', // 'ram' | 'vrm' | 'socket' | 'shape'
  pcbBrush: 2,
  pcbMask: null,
  pcbPolygon: null, // [{ x, y, curve: 0..1 }] — вершины контура платы (1 клетка = 1 мм)
  editMode: 'grid', // 'grid' | 'free' — режим размещения и правки геометрии
  selectedVertIdx: -1,
  polyMirrorX: false, // живая зеркальная симметрия контура платы по оси X
  pcbHoles: [],      // [{ id, x, y, r }] — круглые вырезы внутри платы
  mmPerCell: 5,      // 5 мм (стандарт) или 1 мм (точный CAD-масштаб)
  ramForm: 'lp_bga',
  pcbRot: false,
  sysRamType: 'lpddr5x',
  vramType: 'gddr7',
  sysRamCapGB: 16,
  vramCapGB: 4,

  // Сокеты на плате (CPU + dGPU)
  selectedSocketId: 's_cpu',
  selectedChipletId: 'c_ccd0',
  selectedBlockId: null,
  selectedPcbItem: null,  // { kind: 'ram'|'vrm'|'choke'|'ssd'|'wifi', id: '...' }
  selectedCoolItem: null, // { kind: 'plate'|'spreader'|'pipe'|'rad'|'fan'|'duct', id: '...' }
  abBaseline: null,
  activePaletteType: 'pcore',

  sockets: [
    {
      id: 's_cpu',
      name: 'CPU-SoC',
      role: 'cpu',
      x: 6,
      y: 7,
      subW: 10,
      subH: 10,
      interconnect: 'emib',
      sockLimitEnabled: true,
      sockPowerLimit: 65,
      chiplets: [
        {
          id: 'c_ccd0',
          name: 'CCD-0',
          x: 1,
          y: 1,
          w: 8,
          h: 5,
          node: 3,
          arch: 'x86',
          plEnabled: false,
          powerLimit: 65,
          blocks: [
            { id: 'b1', type: 'pcore', x: 0, y: 0, w: 2, h: 2, base: 3.8, boost: 5.4, uv: -40, l1: 96, l2: 2048 },
            { id: 'b2', type: 'pcore', x: 2, y: 0, w: 2, h: 2, base: 3.8, boost: 5.4, uv: -40, l1: 96, l2: 2048 },
            { id: 'b3', type: 'l3',    x: 4, y: 0, w: 2, h: 1, cap: 32, vcache: true },
            { id: 'b4', type: 'tsv',   x: 6, y: 0, w: 1, h: 1 },
            { id: 'b5', type: 'ecore', x: 7, y: 0, w: 1, h: 1, base: 2.6, boost: 4.1, uv: -30, l1: 64, l2: 1024 },
            { id: 'b6', type: 'ecore', x: 7, y: 1, w: 1, h: 1, base: 2.6, boost: 4.1, uv: -30, l1: 64, l2: 1024 },
            { id: 'b7', type: 'npu',   x: 4, y: 2, w: 2, h: 2 },
            { id: 'b8', type: 'tsv',   x: 1, y: 2, w: 1, h: 1 }
          ]
        },
        {
          id: 'c_iod0',
          name: 'IOD-0',
          x: 1,
          y: 7,
          w: 8,
          h: 2,
          node: 4,
          arch: 'x86',
          plEnabled: false,
          powerLimit: 35,
          blocks: [
            { id: 'bi1', type: 'mem', x: 0, y: 0, w: 2, h: 2 },
            { id: 'bi2', type: 'io',  x: 6, y: 0, w: 2, h: 2 }
          ]
        }
      ]
    },
    {
      id: 's_gpu',
      name: 'dGPU-AD',
      role: 'gpu',
      x: 20,
      y: 8,
      subW: 8,
      subH: 8,
      interconnect: 'mono',
      sockLimitEnabled: true,
      sockPowerLimit: 85,
      chiplets: [
        {
          id: 'c_gpu0',
          name: 'GPU-Die',
          x: 1,
          y: 1,
          w: 6,
          h: 6,
          node: 3,
          arch: 'x86',
          plEnabled: false,
          powerLimit: 85,
          blocks: [
            { id: 'bg1', type: 'gpu', x: 1, y: 1, w: 4, h: 3, base: 1900, boost: 2750, uv: -35, l1: 128, l2: 4096 },
            { id: 'bg2', type: 'l3',  x: 0, y: 1, w: 1, h: 3, cap: 32, vcache: false },
            { id: 'bg3', type: 'l3',  x: 5, y: 1, w: 1, h: 3, cap: 32, vcache: false },
            { id: 'bg4', type: 'rt',  x: 1, y: 4, w: 2, h: 2 },
            { id: 'bg5', type: 'npu', x: 3, y: 4, w: 2, h: 2 },
            { id: 'bg6', type: 'tsv', x: 0, y: 0, w: 1, h: 1 },
            { id: 'bg7', type: 'tsv', x: 5, y: 0, w: 1, h: 1 }
          ]
        }
      ]
    }
  ],

  // Модули ОЗУ и банки VRAM на плате
  ramChips: [
    { id: 'm1', x: 7,  y: 3,  w: 2, h: 3, form: 'lp_bga', capGB: 16, memKey: 'lpddr5x' },
    { id: 'm2', x: 11, y: 3,  w: 2, h: 3, form: 'lp_bga', capGB: 16, memKey: 'lpddr5x' },
    { id: 'm3', x: 20, y: 4,  w: 3, h: 3, form: 'g_bga',  capGB: 4,  memKey: 'gddr7' },
    { id: 'm4', x: 25, y: 4,  w: 3, h: 3, form: 'g_bga',  capGB: 4,  memKey: 'gddr7' },
    { id: 'm5', x: 29, y: 8,  w: 3, h: 3, form: 'g_bga',  capGB: 4,  memKey: 'gddr7' },
    { id: 'm6', x: 29, y: 13, w: 3, h: 3, form: 'g_bga',  capGB: 4,  memKey: 'gddr7' }
  ],

  // Цепи питания VRM (2x2 клетки)
  vrmBlocks: [
    { id: 'v1', x: 3,  y: 7 },
    { id: 'v2', x: 3,  y: 10 },
    { id: 'v3', x: 3,  y: 13 },
    { id: 'v4', x: 17, y: 8 },
    { id: 'v5', x: 17, y: 11 },
    { id: 'v6', x: 17, y: 14 }
  ],
  // Дроссели VRM (1x2 клетки)
  chokes: [
    { id: 'ch1', x: 5, y: 7 },
    { id: 'ch2', x: 5, y: 10 },
    { id: 'ch3', x: 5, y: 13 },
    { id: 'ch4', x: 16, y: 8 },
    { id: 'ch5', x: 16, y: 11 }
  ],

  // Накопители SSD NVMe
  ssds: [
    { id: 'ssd1', x: 14, y: 21, w: 16, h: 4, form: 'm2_2280', capGB: 2048, gen: 5 }
  ],

  m2SlotForm: 'm2_2280',
  m2SlotRot: 90,     // 0: вправо, 90: вниз, 180: влево, 270: вверх
  m2SlotLanes: 4,
  m2Slots: [
    { id: 'm2s1', x: 6, y: 16, form: 'm2_2280', rot: 90, lanes: 4 }
  ],
  dimSlotForm: 'sodimm',
  dimSlotRot: 0,      // 0: горизонтально (14×3), 90: вертикально (3×14)
  dimSlotChannel: 'A',
  dimSlots: [],
  // Беспроводные модули Wi-Fi / BT
  wifis: [
    { id: 'wf1', x: 3, y: 19, w: 4, h: 6, form: 'm2_2230', gen: 'wifi7' }
  ],
  // Слой системы охлаждения (Уровень -1, смещение относительно платы = coolMargin)
  coolMargin: 6,
  coolTool: 'plate', // 'plate' | 'pipe' | 'rad' | 'fan' | 'spreader' | 'duct'
  coolRot: false,
  chassisZLimitMm: 14, // лимит высоты отсека СО в корпусе (мм)
  plateZ: 2.5,         // толщина медной пятки (мм)
  spreaderZ: 1.5,      // толщина пассивной пластины (мм)
  radZ: 8,             // высота рёбер радиатора (мм)
  fanZ: 8,             // толщина кулера/турбины (мм)
  // Параметры векторной испарительной камеры (Vapor Chamber, v3.0)
  vcPolygon: null,     // [{ x, y, curve: 0..1 }] — вершины контура испарительной камеры на Уровне -1
  vcZ: 3.0,            // толщина камеры по оси Z (мм)
  vcTim: 'ptm7950',    // термоинтерфейс под чипами
  vcPad: 'pad12',      // термопрокладка для обвязки VRAM/VRM
  vcMaxW: 160,         // порог высыхания фитиля dry-out (Вт)
  vcTiltDeg: 0,        // угол наклона корпуса (0..90 градусов)
selectedVcVertIdx: -1,
// Деградация и износ СО (v3.0 — Блок 2)
wearEnabled: false,      // по умолчанию выключено для обратной совместимости
wearCycles: 0,           // накопленные термоциклы (>60°C)
dustPct: 0,              // запылённость радиаторов (0..100%)
vcDryOutLocked: false,   // необратимое повреждение фитиля VC после dry-out
_wasAbove60: false,      // внутренний триггер перехода через 60°C
// Онбординг и навигация (v3.1 — Блоки 1 и 5)
noviceMode: false,       // true = скрывать продвинутые параметры (FPI, наклон VC, L1/L2)
wizardActive: false,     // пошаговый мастер сборки с нуля
lastActionHint: '',      // подсказка в sub-bar («Что мешает действию»)
benchEverRun: false,     // пройден ли хоть один бенчмарк (для 6-го шага Мастера сборки)
// Состояние выдвижных шторок параметров и инспектора (v3.1 — Блок 9)
leftDrawerCollapsed: false,
leftDrawerClosed: false,
rightDrawerCollapsed: false,
rightDrawerClosed: false,
// Ручная логическая проводка на Уровне 0 (v3.0 — Блок 4)
manualWiringStrict: false, // false = авто-fallback до ближайшего сокета; true = без линии элемент обесточен
wiringStartItem: null,     // { kind: 'vrm'|'ram'|'dimslot'|'m2slot'|'wifi'|'port', id }
pcbLinks: [],              // [{ id, kind, fromId, toSocketId }]

  plateW: 10, plateH: 10, plateTim: 'ptm7950',
  pipeDia: 8, activePipePts: [],
  radW: 14, radH: 3, radMat: 'copper', radFpi: 18,
  fanSize: 8, fanRpm: 65, fanType: 'blower', fanDir: 'up', fanDir2: 'none', fanNozzle: 2,
  fanCurveEnabled: true,
  fanCurveMinT: 45,
  fanCurveMaxT: 85,
  fanCurveMinPct: 30,
  fanCurveMaxPct: 100,
  spreaderW: 6, spreaderH: 8, spreaderMat: 'copper', spreaderPad: 'pad12',
  ductW: 6, ductH: 4,

  coolPlates: [
    { id: 'cp_cpu', x: 12, y: 13, w: 10, h: 10, tim: 'ptm7950' },
    { id: 'cp_gpu', x: 26, y: 14, w: 8,  h: 8,  tim: 'ptm7950' }
  ],
  coolSpreaders: [
    { id: 'sp_vrm1', x: 9,  y: 13, w: 3, h: 9,  mat: 'copper', pad: 'pad12' },
    { id: 'sp_vrm2', x: 22, y: 14, w: 4, h: 8,  mat: 'copper', pad: 'pad12' },
    { id: 'sp_vram', x: 34, y: 14, w: 4, h: 9,  mat: 'copper', pad: 'pad12' }
  ],
  coolPipes: [
    { id: 'hp1', dia: 8,  pts: [{ x: 16, y: 17 }, { x: 16, y: 3 }, { x: 26, y: 3 }] },
    { id: 'hp2', dia: 10, pts: [{ x: 30, y: 18 }, { x: 23, y: 18 }, { x: 18, y: 18 }, { x: 18, y: 4 }, { x: 28, y: 4 }] }
  ],
  coolRads: [
    { id: 'rad1', x: 15, y: 2, w: 16, h: 3, mat: 'copper', fpi: 18 }
  ],
  coolFans: [
    { id: 'fan1', x: 19, y: 7, w: 8, h: 8, rpmPct: 65, ftype: 'blower', dir: 'up', dir2: 'none', nozzle: 2 }
  ],
  coolDucts: []
  
};
/* === ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ === */

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function getProp(obj, key) {
  return obj && Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
/* === ГЕОМЕТРИЯ КРИСТАЛЛА В ММ (FLOAT 0.1 ММ) И СОСТАВНЫЕ ФОРМЫ SHAPE (v4.0) === */

function roundMm(v) {
  return Math.round((Number(v) || 0) * 10) / 10;
}

// Возвращает массив прямоугольников блока в локальных координатах блока (в мм)
function getBlockLocalParts(b) {
  if (Array.isArray(b.shape) && b.shape.length > 0) {
    return b.shape.map(p => ({
      x: roundMm(p.x),
      y: roundMm(p.y),
      w: Math.max(0.1, roundMm(p.w)),
      h: Math.max(0.1, roundMm(p.h))
    }));
  }
  return [{ x: 0, y: 0, w: Math.max(0.1, roundMm(b.w || 1)), h: Math.max(0.1, roundMm(b.h || 1)) }];
}

// Возвращает массив прямоугольников блока в координатах кристалла (в мм)
function getBlockWorldParts(b, overrideX, overrideY) {
  const bx = overrideX !== undefined ? overrideX : b.x;
  const by = overrideY !== undefined ? overrideY : b.y;
  return getBlockLocalParts(b).map(p => ({
    x: roundMm(bx + p.x),
    y: roundMm(by + p.y),
    w: p.w,
    h: p.h
  }));
}

// Точная площадь блока в мм² по его составной форме shape
function getBlockAreaMm2(b) {
  const parts = getBlockLocalParts(b);
  const sum = parts.reduce((acc, p) => acc + p.w * p.h, 0);
  return Math.max(0.1, +(sum.toFixed(2)));
}

// Проверка пересечения двух блоков с учётом их составных форм shape (с допуском 0.01 мм)
function blocksOverlapShape(b1, b2, b1OverrideX, b1OverrideY) {
  const eps = 0.01;
  const p1List = getBlockWorldParts(b1, b1OverrideX, b1OverrideY);
  const p2List = getBlockWorldParts(b2);
  for (let i = 0; i < p1List.length; i++) {
    const a = p1List[i];
    for (let j = 0; j < p2List.length; j++) {
      const b = p2List[j];
      if (a.x + eps < b.x + b.w && a.x + a.w - eps > b.x &&
          a.y + eps < b.y + b.h && a.y + a.h - eps > b.y) {
        return true;
      }
    }
  }
  return false;
}

// Проверка, что все части составного блока помещаются внутри кристалла (0..c.w, 0..c.h)
function isBlockInsideChiplet(b, c, overrideX, overrideY) {
  const eps = 0.01;
  const parts = getBlockWorldParts(b, overrideX, overrideY);
  return parts.every(p => p.x >= -eps && p.y >= -eps && p.x + p.w <= c.w + eps && p.y + p.h <= c.h + eps);
}

// Генератор пресетов составных форм (rect | l_shape | g_shape | notch)
function buildBlockShapePreset(preset, w, h) {
  const W = Math.max(0.4, roundMm(w));
  const H = Math.max(0.4, roundMm(h));
  if (preset === 'l_shape') {
    const legW = Math.max(0.2, roundMm(W * 0.45));
    const baseH = Math.max(0.2, roundMm(H * 0.45));
    return [
      { x: 0, y: 0, w: legW, h: roundMm(H - baseH) },
      { x: 0, y: roundMm(H - baseH), w: W, h: baseH }
    ];
  }
  if (preset === 'g_shape') {
    const topH = Math.max(0.2, roundMm(H * 0.45));
    const legW = Math.max(0.2, roundMm(W * 0.45));
    return [
      { x: 0, y: 0, w: W, h: topH },
      { x: 0, y: topH, w: legW, h: roundMm(H - topH) }
    ];
  }
if (preset === 'notch') {
  const Wsafe = Math.max(0.8, W);
  const sideW = Math.max(0.2, roundMm(Wsafe * 0.3));
  const midH = Math.max(0.2, roundMm(H * 0.55));
  return [
    { x: 0, y: 0, w: sideW, h: H },
    { x: sideW, y: 0, w: Math.max(0.2, roundMm(Wsafe - sideW * 2)), h: midH },
    { x: roundMm(Wsafe - sideW), y: 0, w: sideW, h: H }
  ];
  }
  return null; // обычный прямоугольник (использует w и h напрямую)
}

// Миграция старых сохранений и пресетов в стандарт v4.0 (1 клетка = 1.0 мм float)
function migrateProjectToV4(st) {
  if (!st || !Array.isArray(st.sockets)) return;
  const isLegacy = !st.dieFormatVersion || st.dieFormatVersion < 4;
  if (!st.idleMode) st.idleMode = 'background';
  st.sockets.forEach(s => {
    if (s.pl1 === undefined) s.pl1 = s.sockPowerLimit || 55;
    if (s.pl2 === undefined) s.pl2 = s.role === 'gpu' ? (s.sockPowerLimit || 105) : 105;
    if (s.ctdp === undefined) s.ctdp = s.role === 'gpu' ? 35 : 28;
    (s.chiplets || []).forEach(c => {
      c.w = roundMm(c.w || 4);
      c.h = roundMm(c.h || 4);
      (c.blocks || []).forEach(b => {
        b.x = roundMm(b.x || 0);
        b.y = roundMm(b.y || 0);
        b.w = roundMm(b.w || 1);
        b.h = roundMm(b.h || 1);
        if (!Array.isArray(b.ports)) b.ports = [];
  if (st.platformLimitEnabled === undefined) st.platformLimitEnabled = false;
  if (st.platformPowerLimit === undefined) st.platformPowerLimit = 150;
  if (st.platformGpuBias === undefined) st.platformGpuBias = 50;
      });
    });
  });

  // Перенос HBM3e с платы (Уровень 0) в виде блока на кристалле
  if (Array.isArray(st.ramChips) && st.ramChips.some(m => m.form === 'hbm_st')) {
    const hbmOnPcb = st.ramChips.filter(m => m.form === 'hbm_st' || m.memKey === 'hbm3e');
    st.ramChips = st.ramChips.filter(m => m.form !== 'hbm_st' && m.memKey !== 'hbm3e');
    const targetSock = st.sockets.find(s => s.role === 'gpu') || st.sockets[0];
    const targetChip = targetSock && targetSock.chiplets && targetSock.chiplets[0];
    if (targetChip) {
hbmOnPcb.forEach((hm, idx) => {
  const nb = { id: 'b_hbm_' + Date.now() + '_' + idx, type: 'hbm', x: 0, y: 0, w: 3.0, h: 4.0, capGB: hm.capGB || 16, ports: [] };
  let placed = false;
  for (let yy = 0; yy <= Math.max(0, targetChip.h - nb.h) && !placed; yy = roundMm(yy + 0.5)) {
    for (let xx = 0; xx <= Math.max(0, targetChip.w - nb.w) && !placed; xx = roundMm(xx + 0.5)) {
      if (!targetChip.blocks.some(o => blocksOverlapShape(nb, o, xx, yy))) {
        nb.x = xx; nb.y = yy;
        targetChip.blocks.push(nb);
        placed = true;
      }
    }
  }
});

    }
  }

  st.dieFormatVersion = 4;
if (isLegacy && typeof showToast === 'function') {
  setTimeout(() => showToast('⚠ Файл сделан в старой версии (v3.x) — расчёты размеров и температур могут отличаться от v4.1'), 250);
}
}

function getActiveSocket() {
let s = state.sockets.find(x => x.id === state.selectedSocketId);
if (!s && state.sockets.length > 0) {
s = state.sockets[0];
state.selectedSocketId = s.id;
}
return s;
}
function getActiveChiplet() {
const s = getActiveSocket();
if (!s) return null;
let c = s.chiplets.find(x => x.id === state.selectedChipletId);
if (!c && s.chiplets.length > 0) {
c = s.chiplets[0];
state.selectedChipletId = c.id;
}
return c;
}
function addSlider(parent, label, min, max, step, val, onChange, tipFn) {
  const wrap = el('div', '');
  const lbl = el('div', '');
  lbl.style.cssText = 'display:flex;justify-content:space-between;font-size:11px;color:#cbd5e1;margin-bottom:2px;';
  const titleSpan = el('span', '', label + ':');
  const valB = el('b', '', String(val));
  lbl.append(titleSpan, valB);

  const inp = el('input');
  inp.type = 'range';
  inp.min = min;
  inp.max = max;
  inp.step = step;
  inp.value = val;
  if (tipFn) inp.dataset.tip = tipFn(val);

  let lastVal = parseFloat(val);
  let pendingVal = null;
  let rafSlider = 0;

  inp.oninput = () => {
    const nv = parseFloat(inp.value);
    if (nv === lastVal) return;
    lastVal = nv;
    valB.textContent = inp.value;
    if (tipFn) inp.dataset.tip = tipFn(nv);
    pendingVal = nv;
    if (!rafSlider) {
      rafSlider = requestAnimationFrame(() => {
        rafSlider = 0;
        if (pendingVal === null) return;
        const vToApply = pendingVal;
        pendingVal = null;
        window._draggingSlider = true;
        window._skipHistoryCapture = true;
        onChange(vToApply);
      });
    }
  };
  const commitSlider = () => {
    if (rafSlider) { cancelAnimationFrame(rafSlider); rafSlider = 0; }
    if (pendingVal !== null) {
      onChange(pendingVal);
      pendingVal = null;
    }
    if (window._draggingSlider) {
      window._draggingSlider = false;
      window._skipHistoryCapture = false;
      if (typeof render === 'function') render();
    }
  };
  inp.onchange = commitSlider;
  inp.onpointerup = commitSlider;
  inp.onpointercancel = commitSlider;
  wrap.append(lbl, inp);
  parent.append(wrap);
}
let _fieldUid = 0;
function addSelect(parent, label, options, currentVal, onChange) {
const wrap = el('div', 'slider-wrap');
if (label) wrap.append(el('div', 'slider-hdr', label));
const sel = el('select');
sel.id = sel.name = 'ui_fld_' + (++_fieldUid);
options.forEach(o => {
const opt = el('option', '', o.t);
opt.value = o.v;
if (String(o.v) === String(currentVal)) opt.selected = true;
sel.append(opt);
});
sel.onchange = () => onChange(sel.value);
wrap.append(sel);
parent.append(wrap);
}
/* === СОХРАНЕНИЕ И ЗАГРУЗКА JSON === */
function showToast(msg) {
  let toast = document.getElementById('appToastMsg');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'appToastMsg';
    toast.style.cssText = 'position:fixed;right:20px;bottom:56px;background:rgba(15,23,42,0.96);color:#34d399;border:1px solid #10b981;padding:10px 16px;border-radius:8px;font-size:12px;font-weight:700;z-index:9999;box-shadow:0 8px 24px rgba(0,0,0,0.65);pointer-events:none;transition:opacity 0.25s ease;';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.opacity = '1';
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => { toast.style.opacity = '0'; }, 2800);
}
function exportProjectJson() {
  try {
    const cleanState = Object.assign({}, state);
    delete cleanState.activePipePts;
    const data = JSON.stringify(cleanState, null, 2);
    const blob = new Blob([data], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = 'silicon_project_' + Date.now() + '.json';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    showToast('✓ Проект сохранён в папку «Загрузки»');

    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 250);

    // Дополнительно сохраняем в резервный слот браузера/приложения
    try { localStorage.setItem('silicon_autosave_slot', data); } catch (_) {}
  } catch (err) {
    alert('Не удалось сохранить файл: ' + err.message);
  }
}
function applyLoadedState(loaded) {
  if (!loaded || typeof loaded !== 'object') return;
  Object.assign(state, loaded);
  state.chassisZLimitMm = loaded.chassisZLimitMm || 14;
  if (!state.coolDucts) state.coolDucts = Array.of();
  if (!state.coolSpreaders) state.coolSpreaders = Array.of();
  if (!state.coolPlates) state.coolPlates = Array.of();
  if (!state.coolPipes) state.coolPipes = Array.of();
  if (!state.coolRads) state.coolRads = Array.of();
  if (!state.coolFans) state.coolFans = Array.of();
  if (!state.chokes) state.chokes = Array.of();
  if (!state.ssds) state.ssds = Array.of();
  if (!state.wifis) state.wifis = Array.of();
  state.activePipePts = Array.of();
  if (!loaded.pcbPolygon) state.pcbPolygon = null;
  state.selectedVertIdx = -1;
  if (!state.pcbHoles) state.pcbHoles = [];
  if (typeof ensurePcbMask === 'function') ensurePcbMask();
  state.ports = Array.isArray(loaded.ports) ? loaded.ports : Array.of();
  state.m2Slots = Array.isArray(loaded.m2Slots) ? loaded.m2Slots : Array.of();
  state.dimSlots = Array.isArray(loaded.dimSlots) ? loaded.dimSlots : Array.of();
  state.powerMode = loaded.powerMode || 'mains'; state.batConnectors = Array.isArray(loaded.batConnectors) ? loaded.batConnectors : [];
  state.vcPolygon = Array.isArray(loaded.vcPolygon) ? loaded.vcPolygon : null;
  state.selectedVcVertIdx = -1;
  state.wearEnabled = Boolean(loaded.wearEnabled);
  state.wearCycles = loaded.wearCycles || 0;
  state.dustPct = loaded.dustPct || 0;
  state.vcDryOutLocked = Boolean(loaded.vcDryOutLocked);
  state._wasAbove60 = false;
  state.manualWiringStrict = Boolean(loaded.manualWiringStrict);
  state.wiringStartItem = null;
  state.pcbLinks = Array.isArray(loaded.pcbLinks) ? loaded.pcbLinks : [];
  migrateProjectToV4(state);
  if (typeof render === 'function') render();
}

function importProjectJson(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const loaded = JSON.parse(e.target.result);
      applyLoadedState(loaded);
    } catch (err) {
      alert('Ошибка чтения JSON-файла проекта: ' + err.message);
    }
  };
  reader.readAsText(file);
}

/* === ПРОИЗВОЛЬНАЯ ФОРМА ПЛАТЫ (МАСКА ТЕКСТОЛИТА) === */

function ensurePcbMask() {
  if (!state.pcbMask || state.pcbMask.length !== state.pcbH || state.pcbMask[0].length !== state.pcbW) {
    state.pcbMask = Array.from({ length: state.pcbH }, () => Array(state.pcbW).fill(0));
    if (typeof syncPolygonToMask === 'function') syncPolygonToMask();
  }
}
function isPcbRectValid(x, y, w, h) {
  ensurePcbMask();
  if (x < 0 || y < 0 || x + w > state.pcbW || y + h > state.pcbH) return false;
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      if (state.pcbMask[yy][xx] !== 1) return false;
    }
  }
  return true;
}
/* === УНИВЕРСАЛЬНОЕ ДУБЛИРОВАНИЕ ВЫБРАННОГО ЭЛЕМЕНТА (CTRL + D) === */

function findFreeSpot(w, h, maxW, maxH, startX, startY, isBlockedFn) {
  const tryOrder = Array.of({ x: startX + w, y: startY }, { x: startX, y: startY + h }, { x: startX + 2, y: startY + 2 });
  for (let i = 0; i < tryOrder.length; i++) {
    const p = tryOrder[i];
    if (p.x >= 0 && p.y >= 0 && p.x + w <= maxW && p.y + h <= maxH && !isBlockedFn(p.x, p.y)) return p;
  }
  for (let y = 0; y <= maxH - h; y++) {
    for (let x = 0; x <= maxW - w; x++) {
      if (!isBlockedFn(x, y)) return { x, y };
    }
  }
  return null;
}

function duplicateSelected() {
  if (state.level === 2) {
    const c = getActiveChiplet();
    const b = c ? c.blocks.find(x => x.id === state.selectedBlockId) : null;
    if (!c || !b) return;
const copy = JSON.parse(JSON.stringify(b));
copy.id = 'b' + Date.now();
const spot = findFreeSpot(b.w, b.h, c.w, c.h, b.x, b.y, (nx, ny) =>
  c.blocks.some(o => blocksOverlapShape(copy, o, nx, ny))
);
if (!spot) { showToast('Нет свободного места на кристалле'); return; }
copy.x = roundMm(spot.x);
copy.y = roundMm(spot.y);
    c.blocks.push(copy);
    state.selectedBlockId = copy.id;
    render();
    return;
  }

  if (state.level === 1) {
    const s = getActiveSocket();
    const c = getActiveChiplet();
    if (!s || !c) return;
const spot = findFreeSpot(c.w, c.h, s.subW * 5, s.subH * 5, c.x, c.y, (nx, ny) =>
  s.chiplets.some(o => rectsOverlap({ x: nx, y: ny, w: c.w, h: c.h }, o))
);
    if (!spot) { alert('На подложке нет свободного места для копии чиплета.'); return; }
    const copy = JSON.parse(JSON.stringify(c));
    copy.id = 'c' + Date.now();
    copy.name = c.name + '-2';
    copy.x = spot.x;
    copy.y = spot.y;
    copy.blocks.forEach((b, i) => { b.id = 'b' + Date.now() + '_' + i; });
    s.chiplets.push(copy);
    state.selectedChipletId = copy.id;
    render();
    return;
  }

  if (state.level === 0) {
    const sel = state.selectedPcbItem;
    const isPcbBlocked = (nx, ny, w, h) =>
      !isPcbRectValid(nx, ny, w, h) ||
      state.sockets.some(s => rectsOverlap({ x: nx, y: ny, w, h }, { x: s.x, y: s.y, w: s.subW, h: s.subH })) ||
      state.ramChips.some(m => rectsOverlap({ x: nx, y: ny, w, h }, { x: m.x, y: m.y, w: m.w || 2, h: m.h || 2 })) ||
      state.vrmBlocks.some(v => rectsOverlap({ x: nx, y: ny, w, h }, { x: v.x, y: v.y, w: 2, h: 2 })) ||
      (state.chokes || Array.of()).some(c => rectsOverlap({ x: nx, y: ny, w, h }, { x: c.x, y: c.y, w: c.w || 1, h: c.h || 2 })) ||
      (state.ssds || Array.of()).some(sd => rectsOverlap({ x: nx, y: ny, w, h }, { x: sd.x, y: sd.y, w: sd.w || 4, h: sd.h || 16 })) ||
      (state.wifis || Array.of()).some(wf => rectsOverlap({ x: nx, y: ny, w, h }, { x: wf.x, y: wf.y, w: wf.w || 4, h: wf.h || 6 }));

    if (sel && sel.kind === 'ram') {
      const item = state.ramChips.find(x => x.id === sel.id);
      if (!item) return;
      const spot = findFreeSpot(item.w, item.h, state.pcbW, state.pcbH, item.x, item.y, (nx, ny) => isPcbBlocked(nx, ny, item.w, item.h));
      if (!spot) return;
      const copy = Object.assign({}, item, { id: 'm' + Date.now(), x: spot.x, y: spot.y });
      state.ramChips.push(copy);
      state.selectedPcbItem = { kind: 'ram', id: copy.id };
    } else if (sel && sel.kind === 'vrm') {
      const item = state.vrmBlocks.find(x => x.id === sel.id);
      if (!item) return;
      const spot = findFreeSpot(2, 2, state.pcbW, state.pcbH, item.x, item.y, (nx, ny) => isPcbBlocked(nx, ny, 2, 2));
      if (!spot) return;
      const copy = Object.assign({}, item, { id: 'v' + Date.now(), x: spot.x, y: spot.y });
      state.vrmBlocks.push(copy);
      state.selectedPcbItem = { kind: 'vrm', id: copy.id };
    } else if (sel && sel.kind === 'choke') {
      const item = (state.chokes || Array.of()).find(x => x.id === sel.id);
      if (!item) return;
      const w = item.w || 1, h = item.h || 2;
      const spot = findFreeSpot(w, h, state.pcbW, state.pcbH, item.x, item.y, (nx, ny) => isPcbBlocked(nx, ny, w, h));
      if (!spot) return;
      const copy = Object.assign({}, item, { id: 'ch' + Date.now(), x: spot.x, y: spot.y });
      state.chokes.push(copy);
      state.selectedPcbItem = { kind: 'choke', id: copy.id };
    } else if (sel && sel.kind === 'ssd') {
      const item = (state.ssds || Array.of()).find(x => x.id === sel.id);
      if (!item) return;
      const spot = findFreeSpot(item.w, item.h, state.pcbW, state.pcbH, item.x, item.y, (nx, ny) => isPcbBlocked(nx, ny, item.w, item.h));
      if (!spot) return;
      const copy = Object.assign({}, item, { id: 'ssd' + Date.now(), x: spot.x, y: spot.y });
      state.ssds.push(copy);
      state.selectedPcbItem = { kind: 'ssd', id: copy.id };
    } else if (sel && sel.kind === 'wifi') {
      const item = (state.wifis || Array.of()).find(x => x.id === sel.id);
      if (!item) return;
      const spot = findFreeSpot(item.w, item.h, state.pcbW, state.pcbH, item.x, item.y, (nx, ny) => isPcbBlocked(nx, ny, item.w, item.h));
      if (!spot) return;
      const copy = Object.assign({}, item, { id: 'wf' + Date.now(), x: spot.x, y: spot.y });
      state.wifis.push(copy);
      state.selectedPcbItem = { kind: 'wifi', id: copy.id };
    } else {
      const s = getActiveSocket();
      if (!s) return;
      const spot = findFreeSpot(s.subW, s.subH, state.pcbW, state.pcbH, s.x, s.y, (nx, ny) => isPcbBlocked(nx, ny, s.subW, s.subH));
      if (!spot) { alert('На плате нет места для копии сокета.'); return; }
      const copy = JSON.parse(JSON.stringify(s));
      copy.id = 's' + Date.now();
      copy.name = s.name + '-2';
      copy.x = spot.x;
      copy.y = spot.y;
      state.sockets.push(copy);
      state.selectedSocketId = copy.id;
    }
    render();
    return;
  }

  if (state.level === -1) {
    const sel = state.selectedCoolItem;
    if (!sel) return;
    const m = state.coolMargin || 6;
    const gridW = state.pcbW + m * 2, gridH = state.pcbH + m * 2;
    const mapList = { plate: state.coolPlates, spreader: state.coolSpreaders, rad: state.coolRads, fan: state.coolFans, duct: state.coolDucts };

    if (sel.kind === 'pipe') {
      const hp = (state.coolPipes || Array.of()).find(x => x.id === sel.id);
      if (!hp) return;
      const newPts = hp.pts.map(pt => ({
        x: Math.min(gridW - 1, pt.x + 2),
        y: Math.min(gridH - 1, pt.y + 2)
      }));
      const copy = { id: 'hp' + Date.now(), dia: hp.dia, pts: newPts };
      state.coolPipes.push(copy);
      state.selectedCoolItem = { kind: 'pipe', id: copy.id };
      render();
      return;
    }

    const list = mapList[sel.kind];
    const item = list ? list.find(x => x.id === sel.id) : null;
    if (!item) return;
    const copy = Object.assign({}, item, {
      id: sel.kind + Date.now(),
      x: Math.min(gridW - item.w, item.x + 2),
      y: Math.min(gridH - item.h, item.y + 2)
    });
    list.push(copy);
    state.selectedCoolItem = { kind: sel.kind, id: copy.id };
    render();
  }
}
/* === ВСТРОЕННЫЕ ПРЕСЕТЫ ЭТАЛОННЫХ СБОРОК === */
function loadPreset(key) {
  if (!key) return;
  if (key === 'laptop_gaming') {
    const gamingLap = {
      pcbW: 78, pcbH: 38,
      pcbMask: state.pcbMask, // используется вырезанная форма трапеции из твоего проекта
      sysRamType: 'ddr5', vramType: 'gddr7',
      sockets: [
        {
          id: 's_cpu', name: 'CPU', role: 'cpu', x: 23, y: 11, subW: 12, subH: 6,
          interconnect: 'emib', sockLimitEnabled: true, sockPowerLimit: 55,
          chiplets: [
            {
              id: 'c_ccd0', name: 'CPU', x: 1, y: 1, w: 8, h: 4, node: 3, arch: 'x86', plEnabled: false, powerLimit: 65,
              blocks: [
                { id: 'b1', type: 'pcore', x: 0, y: 0, w: 2, h: 2, base: 2.6, boost: 4.2, uv: -30, l1: 96, l2: 2048 },
                { id: 'b2', type: 'pcore', x: 2, y: 0, w: 2, h: 2, base: 2.6, boost: 4.2, uv: -30, l1: 96, l2: 2048 },
                { id: 'b3', type: 'pcore', x: 0, y: 2, w: 2, h: 2, base: 2.6, boost: 4.2, uv: -30, l1: 96, l2: 2048 },
                { id: 'b4', type: 'pcore', x: 2, y: 2, w: 2, h: 2, base: 2.6, boost: 4.2, uv: -30, l1: 96, l2: 2048 },
                { id: 'b5', type: 'ecore', x: 4, y: 0, w: 1, h: 1, base: 2.1, boost: 3.6, uv: -25, l1: 64, l2: 1024 },
                { id: 'b6', type: 'ecore', x: 4, y: 1, w: 1, h: 1, base: 2.1, boost: 3.6, uv: -25, l1: 64, l2: 1024 },
                { id: 'b7', type: 'ecore', x: 4, y: 2, w: 1, h: 1, base: 2.1, boost: 3.6, uv: -25, l1: 64, l2: 1024 },
                { id: 'b8', type: 'ecore', x: 4, y: 3, w: 1, h: 1, base: 2.1, boost: 3.6, uv: -25, l1: 64, l2: 1024 },
                { id: 'b9', type: 'ecore', x: 5, y: 0, w: 1, h: 1, base: 2.1, boost: 3.6, uv: -25, l1: 64, l2: 1024 },
                { id: 'b10', type: 'ecore', x: 5, y: 1, w: 1, h: 1, base: 2.1, boost: 3.6, uv: -25, l1: 64, l2: 1024 },
                { id: 'b11', type: 'ecore', x: 5, y: 2, w: 1, h: 1, base: 2.1, boost: 3.6, uv: -25, l1: 64, l2: 1024 },
                { id: 'b12', type: 'ecore', x: 5, y: 3, w: 1, h: 1, base: 2.1, boost: 3.6, uv: -25, l1: 64, l2: 1024 },
                { id: 'b13', type: 'l3', x: 6, y: 0, w: 1, h: 2, cap: 32, vcache: false },
                { id: 'b14', type: 'gpu', x: 6, y: 2, w: 1, h: 2, base: 1000, boost: 2100, uv: -30, l1: 128, l2: 4096 },
                { id: 'b15', type: 'mem', x: 7, y: 0, w: 1, h: 4 }
              ]
            },
            {
              id: 'c_hab', name: 'HAB', x: 9, y: 1, w: 2, h: 4, node: 3, arch: 'x86', plEnabled: false, powerLimit: 65,
              blocks: [{ id: 'b16', type: 'io', x: 0, y: 0, w: 2, h: 4 }]
            }
          ]
        },
        {
          id: 's_gpu', name: 'GPU', role: 'gpu', x: 46, y: 10, subW: 8, subH: 8,
          interconnect: 'mono', sockLimitEnabled: true, sockPowerLimit: 105,
          chiplets: [
            {
              id: 'c_gpu', name: 'DIE-0', x: 2, y: 2, w: 4, h: 4, node: 3, arch: 'x86', plEnabled: true, powerLimit: 105,
              blocks: [
                { id: 'bg1', type: 'npu', x: 0, y: 1, w: 1, h: 2 },
                { id: 'bg2', type: 'gpu', x: 1, y: 0, w: 2, h: 3, base: 1650, boost: 2750, uv: 50, l1: 128, l2: 4096 },
                { id: 'bg3', type: 'rt', x: 3, y: 1, w: 1, h: 2 },
                { id: 'bg4', type: 'l3', x: 1, y: 3, w: 2, h: 1, cap: 32, vcache: false }
              ]
            }
          ]
        }
      ],
      ramChips: [
        { id: 'm1', x: 57, y: 15, w: 3, h: 3, form: 'g_bga', capGB: 2, memKey: 'gddr7' },
        { id: 'm2', x: 57, y: 10, w: 3, h: 3, form: 'g_bga', capGB: 2, memKey: 'gddr7' },
        { id: 'm3', x: 46, y: 5, w: 3, h: 3, form: 'g_bga', capGB: 2, memKey: 'gddr7' },
        { id: 'm4', x: 51, y: 5, w: 3, h: 3, form: 'g_bga', capGB: 2, memKey: 'gddr7' },
        { id: 'm5', x: 23, y: 20, w: 14, h: 3, form: 'sodimm', capGB: 16, memKey: 'ddr5' },
        { id: 'm6', x: 23, y: 24, w: 14, h: 3, form: 'sodimm', capGB: 16, memKey: 'ddr5' }
      ],
      vrmBlocks: [
        { id: 'v1', x: 23, y: 5, vtype: 'drmos' }, { id: 'v2', x: 26, y: 5, vtype: 'drmos' },
        { id: 'v3', x: 29, y: 5, vtype: 'drmos' }, { id: 'v4', x: 32, y: 5, vtype: 'drmos' },
        { id: 'v5', x: 35, y: 5, vtype: 'drmos' },
        { id: 'v6', x: 45, y: 23, vtype: 'drmos' }, { id: 'v7', x: 48, y: 23, vtype: 'drmos' },
        { id: 'v8', x: 51, y: 23, vtype: 'drmos' }, { id: 'v9', x: 54, y: 23, vtype: 'drmos' },
        { id: 'v10', x: 58, y: 22, vtype: 'memvrm' }
      ],
      dimSlots: [
  { id: 'ds1', x: 24, y: 12, form: 'sodimm', rot: 90, channel: 'A' },
  { id: 'ds2', x: 24, y: 16, form: 'sodimm', rot: 90, channel: 'B' }
],
m2Slots: [
  { id: 'm2s1', x: 6, y: 22, form: 'm2_2280', rot: 0, lanes: 4 }
],

      chokes: [
        { id: 'ch1', x: 23, y: 7, w: 2, h: 1 }, { id: 'ch2', x: 26, y: 7, w: 2, h: 1 },
        { id: 'ch3', x: 29, y: 7, w: 2, h: 1 }, { id: 'ch4', x: 32, y: 7, w: 2, h: 1 },
        { id: 'ch5', x: 35, y: 7, w: 2, h: 1 },
        { id: 'ch6', x: 45, y: 22, w: 2, h: 1 }, { id: 'ch7', x: 48, y: 22, w: 2, h: 1 },
        { id: 'ch8', x: 51, y: 22, w: 2, h: 1 }, { id: 'ch9', x: 54, y: 22, w: 2, h: 1 },
        { id: 'ch10', x: 58, y: 21, w: 2, h: 1 }
      ],
      ssds: [{ id: 'ssd1', x: 6, y: 18, w: 4, h: 16, form: 'm2_2280', capGB: 1024, gen: 5 }],
      wifis: [{ id: 'wf1', x: 13, y: 18, w: 4, h: 6, form: 'm2_2230', gen: 'wifi7' }],
      coolMargin: 6,
      coolPlates: [
        { id: 'cp1', x: 52, y: 16, w: 8, h: 8, tim: 'ptm7950' },
        { id: 'cp2', x: 29, y: 17, w: 12, h: 6, tim: 'ptm7950' }
      ],
      coolSpreaders: [
        { id: 'sp1', x: 28, y: 10, w: 16, h: 7, mat: 'alu', pad: 'pad12' },
        { id: 'sp2', x: 50, y: 24, w: 16, h: 9, mat: 'alu', pad: 'pad12' },
        { id: 'sp3', x: 60, y: 16, w: 8, h: 8, mat: 'alu', pad: 'pad12' },
        { id: 'sp4', x: 50, y: 10, w: 15, h: 6, mat: 'alu', pad: 'pad12' },
        { id: 'sp5', x: 41, y: 16, w: 11, h: 8, mat: 'alu', pad: 'none' },
        { id: 'sp6', x: 26, y: 23, w: 15, h: 2, mat: 'alu', pad: 'none' },
        { id: 'sp7', x: 25, y: 17, w: 4, h: 6, mat: 'alu', pad: 'none' }
      ],
      coolPipes: [
        { id: 'hp1', dia: 10, pts: [{ x: 82, y: 2 }, { x: 70, y: 2 }, { x: 68, y: 3 }, { x: 67, y: 5 }, { x: 66, y: 10 }, { x: 65, y: 15 }, { x: 60, y: 18 }, { x: 53, y: 18 }, { x: 45, y: 18 }, { x: 32, y: 18 }, { x: 27, y: 17 }, { x: 23, y: 10 }, { x: 21, y: 5 }, { x: 20, y: 3 }, { x: 18, y: 2 }, { x: 6, y: 2 }] },
        { id: 'hp2', dia: 6, pts: [{ x: 52, y: 22 }, { x: 58, y: 22 }, { x: 67, y: 22 }, { x: 74, y: 22 }, { x: 81, y: 21 }, { x: 84, y: 19 }, { x: 85, y: 18 }, { x: 85, y: 7 }] },
        { id: 'hp3', dia: 8, pts: [{ x: 52, y: 20 }, { x: 60, y: 20 }, { x: 66, y: 17 }, { x: 68, y: 11 }, { x: 69, y: 6 }, { x: 70, y: 4 }, { x: 82, y: 4 }] },
        { id: 'hp4', dia: 8, pts: [{ x: 39, y: 20 }, { x: 30, y: 20 }, { x: 25, y: 18 }, { x: 21, y: 11 }, { x: 19, y: 6 }, { x: 18, y: 4 }, { x: 6, y: 4 }] },
        { id: 'hp5', dia: 6, pts: [{ x: 39, y: 22 }, { x: 30, y: 22 }, { x: 21, y: 21 }, { x: 10, y: 21 }, { x: 5, y: 20 }, { x: 3, y: 18 }, { x: 3, y: 7 }] }
      ],
      coolRads: [
        { id: 'rad1', x: 6, y: 1, w: 14, h: 5, mat: 'copper', fpi: 18 },
        { id: 'rad2', x: 70, y: 1, w: 14, h: 5, mat: 'copper', fpi: 18 },
        { id: 'rad3', x: 2, y: 6, w: 3, h: 12, mat: 'copper', fpi: 18 },
        { id: 'rad4', x: 85, y: 6, w: 3, h: 12, mat: 'copper', fpi: 18 }
      ],
      coolFans: [
        { id: 'fan1', x: 7, y: 7, w: 10, h: 10, rpmPct: 80, ftype: 'axial', dir: 'up', dir2: 'left', nozzle: 2 },
        { id: 'fan2', x: 73, y: 7, w: 10, h: 10, rpmPct: 65, ftype: 'axial', dir: 'up', dir2: 'right', nozzle: 2 }
      ],
      coolDucts: []
    };
  // Формируем точную вырезанную форму трапеции платы 78x38 и её векторный полигон
  gamingLap.pcbMask = Array.from({ length: 38 }, (_, y) => {
    const inset = y >= 14 ? 0 : Math.max(0, 14 - y);
    return Array.from({ length: 78 }, (_, x) => (x >= inset && x < 78 - inset) ? 1 : 0);
  });
  gamingLap.pcbPolygon = [
    { x: 14, y: 0, curve: 0 },
    { x: 64, y: 0, curve: 0 },
    { x: 78, y: 14, curve: 0 },
    { x: 78, y: 38, curve: 0 },
    { x: 0, y: 38, curve: 0 },
    { x: 0, y: 14, curve: 0 }
  ];
  applyLoadedState(gamingLap);
    return;
  }

  if (key === 'gpu_fe') {
    const mask = Array.from({ length: 24 }, (_, y) =>
      Array.from({ length: 44 }, (_, x) => {
        const cut = Math.max(0, Math.round(12 - Math.abs(y - 12) * 0.65));
        return x >= (44 - cut) ? 0 : 1;
      })
    );
  const fe = {
    pcbW: 44, pcbH: 24, pcbMask: mask,
    pcbPolygon: [
      { x: 0, y: 0, curve: 0 },
      { x: 32, y: 0, curve: 0 },
      { x: 40, y: 12, curve: 0 },
      { x: 32, y: 24, curve: 0 },
      { x: 0, y: 24, curve: 0 }
    ],
      sysRamType: 'ddr5', vramType: 'gddr7',
      sockets: Array.of({
        id: 's_fe', name: 'GB202-FE', role: 'gpu', x: 14, y: 6, subW: 12, subH: 12,
        interconnect: 'mono',sockLimitEnabled: true, sockPowerLimit: 55,pl1: 55, pl2: 105, ctdp: 28,
        chiplets: Array.of({
          id: 'c_fe', name: 'GPU-Main', x: 1, y: 1, w: 10, h: 10, node: 3, arch: 'x86',
          plEnabled: false, powerLimit: 240,
          blocks: Array.of(
            { id: 'fg1', type: 'gpu', x: 1, y: 1, w: 4, h: 4, base: 2100, boost: 2850, uv: -30, l1: 256, l2: 8192 },
            { id: 'fg2', type: 'gpu', x: 5, y: 1, w: 4, h: 4, base: 2100, boost: 2850, uv: -30, l1: 256, l2: 8192 },
            { id: 'fg3', type: 'rt',  x: 1, y: 5, w: 4, h: 2 },
            { id: 'fg4', type: 'npu', x: 5, y: 5, w: 4, h: 2 },
            { id: 'fg5', type: 'l3',  x: 1, y: 7, w: 8, h: 1, cap: 64, vcache: false },
            { id: 'fg6', type: 'mem', x: 0, y: 1, w: 1, h: 8 },
            { id: 'fg7', type: 'io',  x: 9, y: 1, w: 1, h: 4 },
            { id: 'fg8', type: 'tsv', x: 4, y: 0, w: 1, h: 1 },
            { id: 'fg9', type: 'tsv', x: 5, y: 0, w: 1, h: 1 }
          )
        })
      }),
      ramChips: Array.of(
        { id: 'fm1', x: 14, y: 2, w: 3, h: 3, form: 'g_bga', capGB: 4, memKey: 'gddr7' },
        { id: 'fm2', x: 18, y: 2, w: 3, h: 3, form: 'g_bga', capGB: 4, memKey: 'gddr7' },
        { id: 'fm3', x: 22, y: 2, w: 3, h: 3, form: 'g_bga', capGB: 4, memKey: 'gddr7' },
        { id: 'fm4', x: 14, y: 19, w: 3, h: 3, form: 'g_bga', capGB: 4, memKey: 'gddr7' },
        { id: 'fm5', x: 18, y: 19, w: 3, h: 3, form: 'g_bga', capGB: 4, memKey: 'gddr7' },
        { id: 'fm6', x: 22, y: 19, w: 3, h: 3, form: 'g_bga', capGB: 4, memKey: 'gddr7' }
      ),
      vrmBlocks: Array.of(
        { id: 'fv1', x: 8, y: 5, vtype: 'drmos' }, { id: 'fv2', x: 8, y: 8, vtype: 'drmos' },
        { id: 'fv3', x: 8, y: 11, vtype: 'drmos' }, { id: 'fv4', x: 8, y: 14, vtype: 'drmos' },
        { id: 'fv5', x: 8, y: 17, vtype: 'memvrm' }
      ),
      chokes: Array.of(
        { id: 'fch1', x: 11, y: 5, w: 1, h: 2 }, { id: 'fch2', x: 11, y: 8, w: 1, h: 2 },
        { id: 'fch3', x: 11, y: 11, w: 1, h: 2 }, { id: 'fch4', x: 11, y: 14, w: 1, h: 2 }
      ),
      ssds: Array.of(), wifis: Array.of(),
      coolMargin: 6,
      coolPlates: Array.of({ id: 'fcp1', x: 20, y: 12, w: 12, h: 12, tim: 'lm' }),
      coolSpreaders: Array.of(
        { id: 'fsp1', x: 14, y: 11, w: 5, h: 14, mat: 'copper', pad: 'pad12' },
        { id: 'fsp2', x: 20, y: 8, w: 12, h: 4, mat: 'copper', pad: 'pad12' },
        { id: 'fsp3', x: 20, y: 24, w: 12, h: 4, mat: 'copper', pad: 'pad12' }
      ),
      coolPipes: Array.of(
        { id: 'fhp1', dia: 10, pts: Array.of({ x: 24, y: 15 }, { x: 40, y: 15 }, { x: 40, y: 7 }) },
        { id: 'fhp2', dia: 10, pts: Array.of({ x: 26, y: 20 }, { x: 42, y: 20 }, { x: 42, y: 27 }) }
      ),
      coolRads: Array.of({ id: 'frad1', x: 38, y: 7, w: 6, h: 22, mat: 'copper', fpi: 18 }),
      coolFans: Array.of({ id: 'ffan1', x: 36, y: 12, w: 10, h: 10, rpmPct: 75, ftype: 'axial', dir: 'up', dir2: 'none', nozzle: 0 }),
      coolDucts: Array.of()
    };
    applyLoadedState(fe);
  }
}
/* === СРАВНЕНИЕ A/B (ФИКСАЦИЯ ЭТАЛОНА, ЦВЕТНЫЕ ДЕЛЬТЫ И СПИСОК ИЗМЕНЕНИЙ, v3.1) === */
function fmtDelta(cur, base, unit) {
  if (base === undefined || base === null) return '';
  const diff = +(cur - base).toFixed(1);
  if (Math.abs(diff) < 0.1) return '';
  const sign = diff > 0 ? '+' : '';
  return ' (' + sign + diff + unit + ')';
}

function toggleAbBaseline() {
  if (state.abBaseline) {
    state.abBaseline = null;
  } else {
    const sim = simulate();
    const s0 = getActiveSocket();
    state.abBaseline = {
      totalPwr: sim.totalPwr,
      effCoolW: sim.coolingPerf.effectiveCoolingW,
      maxPkgTemp: sim.maxPkgTemp,
      maxRamTemp: sim.maxRamTemp,
      maxVrmTemp: sim.maxVrmTemp,
      totalNoiseDb: sim.totalNoiseDb || 0,
      peakBW: sim.peakBW,
      hitRate: sim.hitRate,
      totalArea: sim.totalArea,
      // Снимок конфигурации для списка «Что изменилось между A и B»
      radsCnt: (state.coolRads || []).length,
      pipesCnt: (state.coolPipes || []).length,
      fansCnt: (state.coolFans || []).length,
      hasVC: Boolean(sim.coolingPerf && sim.coolingPerf.hasVC),
      sockPL: s0 ? s0.sockPowerLimit : 0,
      powerMode: state.powerMode || 'mains'
    };
  }
  render();
}

function getAbDiffSummary() {
  const b = state.abBaseline;
  if (!b) return '';
  const changes = [];
  const rDiff = (state.coolRads || []).length - (b.radsCnt || 0);
  if (rDiff !== 0) changes.push((rDiff > 0 ? '+' : '') + rDiff + ' рад.');
  const pDiff = (state.coolPipes || []).length - (b.pipesCnt || 0);
  if (pDiff !== 0) changes.push((pDiff > 0 ? '+' : '') + pDiff + ' труб.');
  const fDiff = (state.coolFans || []).length - (b.fansCnt || 0);
  if (fDiff !== 0) changes.push((fDiff > 0 ? '+' : '') + fDiff + ' кул.');
  const hasVcNow = Boolean(state.vcPolygon && state.vcPolygon.length >= 3);
  if (hasVcNow !== b.hasVC) changes.push(hasVcNow ? '+VC камера' : '−VC камера');
  const s0 = getActiveSocket();
  if (s0 && b.sockPL && s0.sockPowerLimit !== b.sockPL) {
    changes.push('PL ' + b.sockPL + '→' + s0.sockPowerLimit + 'Вт');
  }
  if ((state.powerMode || 'mains') !== b.powerMode) {
    changes.push('Питание: ' + (state.powerMode === 'battery' ? 'Батарея' : state.powerMode === 'hybrid' ? 'Гибрид' : 'Сеть'));
  }
  return changes.length ? ('Изменено: ' + changes.join(', ')) : 'Конфигурация без изменений';
}


/* === ВЕКТОРНЫЙ КОНТУР ПЛАТЫ (POLYGON + КРИВЫЕ БЕЗЬЕ) === */
function ensurePcbPolygon(skipSync) {
  if (!state.pcbPolygon || state.pcbPolygon.length < 3) {
    const maxX = Math.max(10, (state.pcbW || 36) - 2);
    const maxY = Math.max(10, (state.pcbH || 28) - 2);
    state.pcbPolygon = [
      { x: 2, y: 2, curve: 0 },
      { x: maxX, y: 2, curve: 0 },
      { x: maxX, y: maxY, curve: 0 },
      { x: 2, y: maxY, curve: 0 }
    ];
    const hasExistingMask = Array.isArray(state.pcbMask) && state.pcbMask.length === state.pcbH;
    if (!skipSync && !hasExistingMask) syncPolygonToMask();
  }
}

function samplePolygonPoints(poly) {
  const n = poly.length;
  if (n < 3) return poly;
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n];
    const curr = poly[i];
    const next = poly[(i + 1) % n];
    const c = Math.max(0, Math.min(1, curr.curve || 0));

    if (c <= 0.02) {
      out.push({ x: curr.x, y: curr.y });
    } else {
      const k = c * 0.45;
      const p1 = { x: curr.x + (prev.x - curr.x) * k, y: curr.y + (prev.y - curr.y) * k };
      const p2 = { x: curr.x + (next.x - curr.x) * k, y: curr.y + (next.y - curr.y) * k };
      const steps = 8;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        out.push({
          x: mt * mt * p1.x + 2 * mt * t * curr.x + t * t * p2.x,
          y: mt * mt * p1.y + 2 * mt * t * curr.y + t * t * p2.y
        });
      }
    }
  }
  return out;
}

function pointInPoly(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y;
    const xj = pts[j].x, yj = pts[j].y;
    const intersect = ((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function syncPolygonToMask() {
  ensurePcbPolygon(true);
  const smoothPts = samplePolygonPoints(state.pcbPolygon);
  state.pcbMask = Array.from({ length: state.pcbH }, () => Array(state.pcbW).fill(0));
  const holes = state.pcbHoles || [];
  for (let y = 0; y < state.pcbH; y++) {
    for (let x = 0; x < state.pcbW; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      let solid = pointInPoly(cx, cy, smoothPts) ? 1 : 0;
      if (solid && holes.some(h => Math.hypot(cx - h.x, cy - h.y) <= h.r)) solid = 0;
      state.pcbMask[y][x] = solid;
    }
  }
}
function distToSegment(px, py, x1, y1, x2, y2) {
  const l2 = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1);
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2));
  return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}
/* === ЗЕРКАЛЬНАЯ СИММЕТРИЯ КОНТУРА ПЛАТЫ (MIRROR X) === */

function getPolyCenterX() {
  ensurePcbPolygon();
  let minX = Infinity, maxX = -Infinity;
  state.pcbPolygon.forEach(p => { if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x; });
  return Math.round(((minX + maxX) / 2) * 2) / 2;
}

// Находит парную вершину по горизонтали относительно центра платы
function findMirrorVertIdx(idx, cx) {
  const pt = state.pcbPolygon[idx];
  if (!pt) return -1;
  const targetX = cx * 2 - pt.x;
  let best = -1, bestDist = 2.5;
  state.pcbPolygon.forEach((other, i) => {
    if (i === idx) return;
    const d = Math.hypot(other.x - targetX, other.y - pt.y);
    if (d < bestDist) { bestDist = d; best = i; }
  });
  return best;
}

// Отражает одну половину платы на другую (side: 'leftToRight' или 'rightToLeft')
function mirrorPolygonHalf(side) {
  ensurePcbPolygon();
  const cx = getPolyCenterX();
  const kept = state.pcbPolygon.filter(p => side === 'leftToRight' ? p.x <= cx : p.x >= cx);
  if (kept.length < 2) return;

  // Сортируем по углу вокруг центра, чтобы контур не перекручивался
  const cy = kept.reduce((s, p) => s + p.y, 0) / kept.length;
  kept.sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));

  const mirrored = kept
    .filter(p => Math.abs(p.x - cx) > 0.25)
    .reverse()
    .map(p => ({ x: Math.max(0, Math.min(state.pcbW, cx * 2 - p.x)), y: p.y, curve: p.curve || 0 }));

  state.pcbPolygon = kept.concat(mirrored);
  state.selectedVertIdx = -1;
  syncPolygonToMask();
}
/* === РАСЧЁТ ГАБАРИТОВ САМОДЕЛЬНОЙ ПЛАТЫ (BOUNDING BOX) === */

function getPolyBounds() {
  ensurePcbPolygon();
  const pts = samplePolygonPoints(state.pcbPolygon);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  pts.forEach(p => {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  });
  const wCells = Math.max(1, +(maxX - minX).toFixed(1));
  const hCells = Math.max(1, +(maxY - minY).toFixed(1));
  return {
    minX, maxX, minY, maxY,
    wCells, hCells,
    wMm: Math.round(wCells * 5),
    hMm: Math.round(hCells * 5)
  };
}
/* === ГРАНИЦЫ РАБОЧЕЙ ЗОНЫ СО ВОКРУГ САМОДЕЛЬНОЙ ПЛАТЫ === */

function getCoolZoneBounds() {
  const pb = getPolyBounds();
  const m = state.coolMargin || 6;
  const ox = Math.max(0, Math.floor(pb.minX));
  const oy = Math.max(0, Math.floor(pb.minY));
  const bw = Math.max(10, Math.ceil(pb.maxX - ox));
  const bh = Math.max(10, Math.ceil(pb.maxY - oy));
  return {
    ox, oy,
    gridW: bw + m * 2,
    gridH: bh + m * 2,
    m
  };
}
/* === ГЕОМЕТРИЯ СЛОТОВ M.2 (2×4) И ВЫРАСТАЮЩИХ SSD === */

function getM2SlotBox(slot) {
  const rot = slot.rot || 0;
  // При rot 0 или 180 (накопитель идёт влево/вправо) слот вертикальный 2×4; при 90 или 270 — горизонтальный 4×2
  const w = (rot === 0 || rot === 180) ? 2 : 4;
  const h = (rot === 0 || rot === 180) ? 4 : 2;
  return { x: slot.x, y: slot.y, w, h };
}

function getM2SsdRect(slot, formKey) {
  const fDef = getProp(SSD_FORMS, formKey || slot.form || 'm2_2280') || SSD_FORMS.m2_2280;
  const len = Math.max(fDef.w, fDef.h); // длина плашки SSD (6, 8 или 16 кл.)
  const wid = 4;                        // ширина M.2 = 4 клетки (22 мм)
  const rot = slot.rot || 0;

  if (rot === 0)   return { x: slot.x + 2, y: slot.y, w: len, h: wid };   // вправо от слота 2×4
  if (rot === 90)  return { x: slot.x, y: slot.y + 2, w: wid, h: len };   // вниз от слота 4×2
  if (rot === 180) return { x: slot.x - len, y: slot.y, w: len, h: wid }; // влево от слота 2×4
  return { x: slot.x, y: slot.y - len, w: wid, h: len };                  // 270: вверх от слота 4×2
}
/* === ГЕОМЕТРИЯ СЛОТОВ ПАМЯТИ (SO-DIMM / DIMM) === */

function getDimSlotBox(slot) {
  const fDef = getProp(RAM_FORMS, slot.form || 'sodimm') || RAM_FORMS.sodimm;
  const w = (slot.rot || 0) === 90 ? fDef.h : fDef.w;
  const h = (slot.rot || 0) === 90 ? fDef.w : fDef.h;
  return { x: slot.x, y: slot.y, w, h };
}
/* === СТЕК ОТМЕНЫ И ВОЗВРАТА ДЕЙСТВИЙ (UNDO / REDO, 20 ШАГОВ, v3.0) === */

const _undoStack = [];
const _redoStack = [];
const MAX_HISTORY_STEPS = 20;
let _lastSnapJson = '';
let _isRestoringHistory = false;

function captureHistorySnapshot() {
  if (window._skipHistoryCapture) return;
  if (_isRestoringHistory) return;
  try {
  const clean = Object.assign({}, state);
  delete clean.activePipePts;
  delete clean.abBaseline;
  delete clean._wasAbove60;
  delete clean._lastCycleTs;
  delete clean.lastMaxTemp;
  delete clean.wiringStartItem;
  delete clean.placingPcbHole;
  clean.coolFans = (state.coolFans || []).map(f => {
    const c = Object.assign({}, f);
    delete c.liveRpmPct;
    return c;
  });
  const snap = JSON.stringify(clean);
    if (snap === _lastSnapJson) return;
    if (_lastSnapJson) {
      _undoStack.push(_lastSnapJson);
      if (_undoStack.length > MAX_HISTORY_STEPS) _undoStack.shift();
      _redoStack.length = 0;
    }
    _lastSnapJson = snap;
  } catch (_) {}
}

function undoState() {
  if (_undoStack.length === 0) {
    if (typeof showToast === 'function') showToast('Нечего отменять');
    return;
  }
  _isRestoringHistory = true;
  try {
    const prev = _undoStack.pop();
    if (_lastSnapJson) _redoStack.push(_lastSnapJson);
    _lastSnapJson = prev;
    applyLoadedState(JSON.parse(prev));
    if (typeof showToast === 'function') showToast('↶ Отменено (осталось шагов: ' + _undoStack.length + ')');
  } finally {
    requestAnimationFrame(() => { _isRestoringHistory = false; });
  }
}

function redoState() {
  if (_redoStack.length === 0) {
    if (typeof showToast === 'function') showToast('Нечего повторять');
    return;
  }
  _isRestoringHistory = true;
  try {
    const next = _redoStack.pop();
    if (_lastSnapJson) _undoStack.push(_lastSnapJson);
    _lastSnapJson = next;
    applyLoadedState(JSON.parse(next));
    if (typeof showToast === 'function') showToast('↷ Возвращено вперёд');
  } finally {
    requestAnimationFrame(() => { _isRestoringHistory = false; });
  }
}

/* === ВЕКТОРНАЯ ИСПАРИТЕЛЬНАЯ КАМЕРА (VAPOR CHAMBER POLYGON, v3.0) === */

function createDefaultVcPolygon() {
  const cz = getCoolZoneBounds();
  const cx = Math.round(cz.gridW / 2);
  const cy = Math.round(cz.gridH / 2);
  state.vcPolygon = [
    { x: Math.max(2, cx - 10), y: Math.max(2, cy - 6), curve: 0 },
    { x: Math.min(cz.gridW - 2, cx + 10), y: Math.max(2, cy - 6), curve: 0 },
    { x: Math.min(cz.gridW - 2, cx + 10), y: Math.min(cz.gridH - 2, cy + 6), curve: 0 },
    { x: Math.max(2, cx - 10), y: Math.min(cz.gridH - 2, cy + 6), curve: 0 }
  ];
  state.selectedVcVertIdx = -1;
}

function getVcRasterMask(gridW, gridH) {
  if (!state.vcPolygon || state.vcPolygon.length < 3) return null;
  const smoothPts = samplePolygonPoints(state.vcPolygon);
  let areaCells = 0;
  const mask = Array.from({ length: gridH }, (_, y) =>
    Array.from({ length: gridW }, (_, x) => {
      const inside = pointInPoly(x + 0.5, y + 0.5, smoothPts) ? 1 : 0;
      if (inside) areaCells++;
      return inside;
    })
  );
  return { mask, areaCells };
}