// --- CUSTOM KEYBINDINGS ---
const DEFAULT_KEYBINDS = {
  moveUp: 'KeyW',
  moveDown: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  lookLeft: '',
  lookRight: '',
  primaryAttack: 'KeyF',
  secondarySkill: 'KeyT',
  sprint: 'Space',
  sneak: 'Tab',
  emoteCourt: 'KeyQ',
  emoteAccept: 'KeyE',
  emoteReject: 'KeyR',
  openMenu: 'KeyI',
  openGroup: 'KeyG',
  openMap: 'KeyM',
  toggle3D: 'KeyV',
  restBed: 'KeyB',
  digDen: 'KeyO',
  digEarthMover: 'KeyH'
};

const KEYBIND_LABELS = {
  moveUp: 'Move Forward',
  moveDown: 'Move Backward',
  moveLeft: 'Strafe Left',
  moveRight: 'Strafe Right',
  lookLeft: 'Look Left (Optional)',
  lookRight: 'Look Right (Optional)',
  primaryAttack: 'Primary Timed Strike',
  secondarySkill: 'Diet Active Skill',
  sprint: 'Sprint Burst',
  sneak: 'Toggle Sneak',
  emoteCourt: 'Signal Courtship (?)',
  emoteAccept: 'Accept / Breed (✔️)',
  emoteReject: 'Decline (✖️)',
  openMenu: 'Open Inventory Menu',
  openGroup: 'Open Group / Player List',
  openMap: 'Toggle World Map',
  toggle3D: 'Toggle 3D / 2D View',
  restBed: 'Rest / Create Bed',
  digDen: 'Dig / Enter Personal Den',
  digEarthMover: 'Earth Movers Dig'
};

let keybinds = { ...DEFAULT_KEYBINDS };
let listeningBindKey = null;

function formatKeyCode(code) {
  if (!code) return '-';
  return code
    .replace('Key', '')
    .replace('Digit', '')
    .replace('ShiftLeft', 'L-Shift')
    .replace('ShiftRight', 'R-Shift')
    .replace('Arrow', '');
}

// --- 12x12 PIXEL ART SPRITES (SHARED BETWEEN SKILLS TAB & BOTTOM HOTBAR) ---
const PIXEL_COLORS = {
  '.': null,
  'W': '#f4f7f5',
  'S': '#9bb0a8',
  'R': '#e0534b',
  'O': '#e89b3c',
  'Y': '#f2d06b',
  'G': '#6fd199',
  'D': '#367550',
  'B': '#5ca8e6',
  'P': '#b388eb'
};

const SKILL_PIXEL_ART = {
  strike_carnivore: [
    '............',
    '..WW....WW..',
    '.WWWW..WWWW.',
    '.WWRW..WRWW.',
    '..WW....WW..',
    '............',
    '....RRRR....',
    '..WW....WW..',
    '.WWWW..WWWW.',
    '..WW....WW..',
    '............',
    '............'
  ],
  strike_herbivore: [
    '............',
    '...SSSSSS...',
    '..SWWWWWWS..',
    '.SWWWOOOWWS.',
    '.SWWOOOOOWS.',
    '..SWWWWWWS..',
    '...SSSSSS...',
    '....YYYY....',
    '...YY..YY...',
    '............',
    '............',
    '............'
  ],
  strike_omnivore: [
    '............',
    '....WWWW....',
    '...WYYYYW...',
    '..WYRRRRRW..',
    '...WYYYYW...',
    '....WWWW....',
    '..SS....SS..',
    '.SSSS..SSSS.',
    '............',
    '............',
    '............',
    '............'
  ],
  carn_maul: [
    '............',
    '.RR..RR..RR.',
    '.RRR.RRR.RR.',
    '..RRRRRRRR..',
    '..RWWWWWRR..',
    '...RRRRRR...',
    '....RRRR....',
    '...RR..RR...',
    '..RR....RR..',
    '............',
    '............',
    '............'
  ],
  carn_bloodtrail: [
    '............',
    '.....RR.....',
    '....RRRR....',
    '...RRRRRR...',
    '..RRRRRRRR..',
    '..RRRWRRRR..',
    '..RRRRRRRR..',
    '...RRRRRR...',
    '....RRRR....',
    '..OO....OO..',
    '.OOOO..OOOO.',
    '............'
  ],
  carn_ambush: [
    '............',
    '....DDDD....',
    '...DGGGGD...',
    '..DGWWWWGD..',
    '..DGWRRWGD..',
    '...DGGGGD...',
    '....DDDD....',
    '..GG....GG..',
    '.GGGG..GGGG.',
    '............',
    '............',
    '............'
  ],
  herb_kick: [
    '............',
    '.YY......YY.',
    '..YY.WW.YY..',
    '...WWWWWW...',
    '..WWSSSSWW..',
    '.YY.SSSS.YY.',
    '....SSSS....',
    '..SS.OO.SS..',
    '.SS..OO..SS.',
    '.....OO.....',
    '............',
    '............'
  ],
  herb_surefoot: [
    '............',
    '.....GG.....',
    '....GGGG....',
    '...GGWWGG...',
    '....GGGG....',
    '..SSSSSSSS..',
    '.SSSSSSSSSS.',
    'SSSSSSSSSSSS',
    '............',
    '............',
    '............',
    '............'
  ],
  herb_thickhide: [
    '............',
    '..BBBBBBBB..',
    '.BWWWWWWWWB.',
    '.BWBBBBBBWB.',
    '.BWBYYYYBWB.',
    '.BWBYYYYBWB.',
    '..BWBBBBWB..',
    '...BWWWWB...',
    '....BBBB....',
    '.....BB.....',
    '............',
    '............'
  ],
  omni_feint: [
    '............',
    '....PPPP....',
    '...PWWWWP...',
    '..PW....WP..',
    '.PP..YY..PP.',
    '..PW.YY.WP..',
    '...PWWWWP...',
    '....PPPP....',
    '..SS....SS..',
    '............',
    '............',
    '............'
  ],
  omni_forager: [
    '............',
    '...GG..RR...',
    '..GGGG.RRR..',
    '...GG..RR...',
    '............',
    '..YYYYYYYY..',
    '.YWWWWWWWWY.',
    '..YYYYYYYY..',
    '............',
    '............',
    '............',
    '............'
  ],
  omni_instinct: [
    '............',
    '....YYYY....',
    '..YYWWWWYY..',
    '.YWBBBBBBWY.',
    '.YWBWWWWBWY.',
    '.YWBBBBBBWY.',
    '..YYWWWWYY..',
    '....YYYY....',
    '............',
    '............',
    '............',
    '............'
  ]
};

function drawSkillSprite(canvasEl, spriteKey) {
  if (!canvasEl) return;
  const c = canvasEl.getContext('2d');
  c.clearRect(0, 0, canvasEl.width, canvasEl.height);
  const rows = SKILL_PIXEL_ART[spriteKey] || SKILL_PIXEL_ART.strike_omnivore;
  const pw = canvasEl.width / 12;
  const ph = canvasEl.height / 12;
  for (let r = 0; r < 12; r++) {
    for (let col = 0; col < 12; col++) {
      const hex = PIXEL_COLORS[rows[r][col]];
      if (hex) {
        c.fillStyle = hex;
        c.fillRect(Math.floor(col * pw), Math.floor(r * ph), Math.ceil(pw), Math.ceil(ph));
      }
    }
  }
}

// --- DIET SKILL TREES (FREE-CHOICE UNLOCK VIA 100 / 300 / 600 XP) ---
const XP_MILESTONES = [100, 300, 600];

const DIET_SKILLS = {
  carnivore: [
    {
      id: 'carn_maul',
      type: 'active',
      art: 'carn_maul',
      name: 'Serrated Maul',
      desc: 'Heavy clamping strike (24 Stam, 4s CD) applying a 3s Slow/Bleed unless deflected by rear armor.'
    },
    {
      id: 'carn_bloodtrail',
      type: 'passive',
      art: 'carn_bloodtrail',
      name: 'Blood Scent Pace',
      desc: '+15% normal walk speed while close to a blood trail to conserve stamina; sprinting or leaving the trail resets it.'
    },
    {
      id: 'carn_ambush',
      type: 'passive',
      art: 'carn_ambush',
      name: 'Apex Ambush',
      desc: 'Striking from Sneak, Tall Brush, or Water deals +30% damage and refunds half the stamina cost on hit.'
    }
  ],
  herbivore: [
    {
      id: 'herb_kick',
      type: 'active',
      art: 'herb_kick',
      name: 'Rear Kick / Tail Slam',
      desc: '180° rear/flank shockwave (20 Stam, 3.5s CD) knocking chasing predators back and interrupting momentum.'
    },
    {
      id: 'herb_softstep',
      type: 'passive',
      art: 'herb_surefoot',
      name: 'Soft Step',
      desc: 'Reduces sound detection range and movement sound ripples by 50% so predators have a harder time tracking you from afar.'
    },
    {
      id: 'herb_thickhide',
      type: 'passive',
      art: 'herb_thickhide',
      name: 'Herd Rally & Thick Hide',
      desc: 'Boosts rear/flank armor deflection by +12% and grants +20% faster stamina regen while resting or near herd.'
    }
  ],
  omnivore: [
    {
      id: 'omni_feint',
      type: 'active',
      art: 'omni_feint',
      name: 'Feint & Dash',
      desc: 'Quick sidestep burst (18 Stam, 3.2s CD) that breaks predator aggro lock for 1.2s and engages Sneak in brush.'
    },
    {
      id: 'omni_forager',
      type: 'passive',
      art: 'omni_forager',
      name: "Scavenger's Yield",
      desc: 'Increases HP, water, and stamina gained from both Flora and Meat chunks by +25% without delaying diet shifts.'
    },
    {
      id: 'omni_instinct',
      type: 'passive',
      art: 'omni_instinct',
      name: "Survivor's Instinct",
      desc: 'Senses nearby open dens, water pools, and carcass meat whenever Health or Water drops below 35%.'
    }
  ]
};

// --- ANIMAL ARCHETYPES ---
const ARCHETYPES = {
  omnivore_land: {
    name: 'Omnivore (Land)', diet: 'omnivore', habitat: 'land', radius: 21,
    maxSpeed: 154, turnRate: 2.7, rearArmor: 0, aquatic: 0.15,
    efficiency: 1.0, visionRange: 410, visionAngle: Math.PI * 0.72,
    maxHp: 100, maxWater: 100, maxStamina: 100, homeBiome: 0,
    lineageMark: 'crest'
  },
  omnivore_water: {
    name: 'Omnivore (Water)', diet: 'omnivore', habitat: 'water', radius: 21,
    maxSpeed: 154, turnRate: 2.7, rearArmor: 0, aquatic: 0.85,
    efficiency: 1.0, visionRange: 410, visionAngle: Math.PI * 0.72,
    maxHp: 100, maxWater: 100, maxStamina: 100, homeBiome: 2,
    lineageMark: 'fluke'
  },
  carnivore_land: {
    name: 'Carnivore (Land)', diet: 'carnivore', habitat: 'land', radius: 21,
    maxSpeed: 154, turnRate: 2.7, rearArmor: 0, aquatic: 0.15,
    efficiency: 1.0, visionRange: 410, visionAngle: Math.PI * 0.72,
    maxHp: 100, maxWater: 100, maxStamina: 100, homeBiome: 0,
    lineageMark: 'smooth'
  },
  carnivore_water: {
    name: 'Carnivore (Water)', diet: 'carnivore', habitat: 'water', radius: 21,
    maxSpeed: 154, turnRate: 2.7, rearArmor: 0, aquatic: 0.85,
    efficiency: 1.0, visionRange: 410, visionAngle: Math.PI * 0.72,
    maxHp: 100, maxWater: 100, maxStamina: 100, homeBiome: 2,
    lineageMark: 'fluke'
  },
  herbivore_land: {
    name: 'Herbivore (Land)', diet: 'herbivore', habitat: 'land', radius: 21,
    maxSpeed: 154, turnRate: 2.7, rearArmor: 0, aquatic: 0.15,
    efficiency: 1.0, visionRange: 410, visionAngle: Math.PI * 0.72,
    maxHp: 100, maxWater: 100, maxStamina: 100, homeBiome: 0,
    lineageMark: 'horns'
  },
  herbivore_water: {
    name: 'Herbivore (Water)', diet: 'herbivore', habitat: 'water', radius: 21,
    maxSpeed: 154, turnRate: 2.7, rearArmor: 0, aquatic: 0.85,
    efficiency: 1.0, visionRange: 410, visionAngle: Math.PI * 0.72,
    maxHp: 100, maxWater: 100, maxStamina: 100, homeBiome: 2,
    lineageMark: 'fluke'
  },
  omnivore: {
    name: 'Omnivore (Land)', diet: 'omnivore', habitat: 'land', radius: 21,
    maxSpeed: 154, turnRate: 2.7, rearArmor: 0, aquatic: 0.15,
    efficiency: 1.0, visionRange: 410, visionAngle: Math.PI * 0.72,
    maxHp: 100, maxWater: 100, maxStamina: 100, homeBiome: 0,
    lineageMark: 'crest'
  }
};

// --- CUSTOM APPEARANCE DEFAULTS & TRAIT UNLOCK HELPERS ---
function createDefaultCustomLook(c) {
  const defaultFeetShape = c?.diet === 'carnivore' ? 'claws' : (c?.diet === 'herbivore' ? 'hooves' : 'paws');
  const defaultTailShape = c?.lineageMark === 'fluke' ? 'fluke' : (c?.diet === 'carnivore' ? 'tapered' : 'rounded');
  return {
    fillColor: '#1b1d21',
    patternStyle: 'none',
    patternColor: '#2c323c',
    feetEnabled: true,
    feetShape: defaultFeetShape,
    feetColor: '#252a32',
    feetScale: 0.18,
    feetReach: 0.88,
    feetForeOffset: 0.0,
    feetHindOffset: 0.0,
    tail: {
      shape: defaultTailShape,
      color: '#232830',
      width: 1.0,
      length: 1.0,
      offsetX: 0.0,
      offsetY: 0.0,
      angle: 0.0,
      animated: true
    },
    finPairs: [
      { posX: 0.12, spreadY: 0.65, angle: 0.0, width: 1.0, length: 1.0, animated: true, color: '#283645' }
    ],
    armorPieces: [],
    bars: {
      hp:      { placement: 'inside', style: 'straight', angle: 0, offsetX: -0.05, offsetY: -0.24, scale: 0.72 },
      water:   { placement: 'inside', style: 'straight', angle: 0, offsetX: -0.05, offsetY:  0.00, scale: 0.72 },
      stamina: { placement: 'inside', style: 'straight', angle: 0, offsetX: -0.05, offsetY:  0.24, scale: 0.72 }
    }
  };
}

function ensureCustomLook(c) {
  if (!c) return createDefaultCustomLook(null);
  if (!c.customLook) {
    c.customLook = createDefaultCustomLook(c);
  }
  const lk = c.customLook;
  const fallback = createDefaultCustomLook(c);
  lk.fillColor = lk.fillColor || fallback.fillColor;
  lk.patternStyle = lk.patternStyle || 'none';
  lk.patternColor = lk.patternColor || fallback.patternColor;
  if (typeof lk.feetEnabled !== 'boolean') lk.feetEnabled = true;
  lk.feetShape = lk.feetShape || fallback.feetShape;
  lk.feetColor = lk.feetColor || fallback.feetColor;
  lk.feetScale = Math.max(0.08, Math.min(0.25, lk.feetScale ?? 0.18));
  lk.feetReach = Math.max(0.55, Math.min(1.25, lk.feetReach ?? 0.88));
  lk.feetForeOffset = Math.max(-0.40, Math.min(0.40, lk.feetForeOffset ?? 0.0));
  lk.feetHindOffset = Math.max(-0.40, Math.min(0.40, lk.feetHindOffset ?? 0.0));

  if (!lk.tail) lk.tail = { ...fallback.tail };
  lk.tail.shape = lk.tail.shape || fallback.tail.shape;
  lk.tail.color = lk.tail.color || fallback.tail.color;
  lk.tail.width = Math.max(0.45, Math.min(1.85, lk.tail.width ?? 1.0));
  lk.tail.length = Math.max(0.45, Math.min(1.85, lk.tail.length ?? 1.0));
  lk.tail.offsetX = Math.max(-0.40, Math.min(0.35, lk.tail.offsetX ?? 0.0));
  lk.tail.offsetY = Math.max(-0.45, Math.min(0.45, lk.tail.offsetY ?? 0.0));
  lk.tail.angle = Math.max(-0.85, Math.min(0.85, lk.tail.angle ?? 0.0));
  if (typeof lk.tail.animated !== 'boolean') lk.tail.animated = true;

  if (!Array.isArray(lk.finPairs)) {
    lk.finPairs = [{ ...fallback.finPairs[0] }];
  }
  lk.finPairs.forEach(fp => {
    fp.color = fp.color || fallback.finPairs[0].color;
    fp.posX = Math.max(-0.75, Math.min(0.65, fp.posX ?? 0.12));
    fp.spreadY = Math.max(0.40, Math.min(1.10, fp.spreadY ?? 0.65));
    fp.angle = Math.max(-0.85, Math.min(0.85, fp.angle ?? 0.0));
    fp.width = Math.max(0.5, Math.min(1.7, fp.width ?? 1.0));
    fp.length = Math.max(0.5, Math.min(1.7, fp.length ?? 1.0));
    if (typeof fp.animated !== 'boolean') fp.animated = true;
  });

  if (!Array.isArray(lk.armorPieces)) lk.armorPieces = [];
  lk.armorPieces.forEach(ap => {
    ap.color = ap.color || '#7c8796';
    ap.radialOffset = Math.max(-0.25, Math.min(0.45, ap.radialOffset ?? 0.0));
    ap.width = Math.max(0.5, Math.min(1.7, ap.width ?? 1.0));
    ap.length = Math.max(0.5, Math.min(1.7, ap.length ?? 1.0));
  });

  if (!lk.bars) lk.bars = fallback.bars;
  for (let k of ['hp', 'water', 'stamina']) {
    if (!lk.bars[k]) lk.bars[k] = { ...fallback.bars[k] };
    const b = lk.bars[k];
    if (typeof b.offsetX !== 'number') b.offsetX = fallback.bars[k].offsetX;
    if (typeof b.offsetY !== 'number') b.offsetY = fallback.bars[k].offsetY;
    if (typeof b.scale !== 'number') b.scale = 0.72;
    if (typeof b.angle !== 'number') b.angle = 0;
  }
  syncArmorSlotsWithLevel(c);
  syncFinSlotsWithAquatic(c);
  return lk;
}

function generateRandomizedAICustomLook(c) {
  const base = createDefaultCustomLook(c);
  const hullPalettes = ['#1b1d21', '#23272e', '#2b241d', '#1c262b', '#261e26', '#222b23'];
  const accentPalettes = ['#3a4452', '#524333', '#2e473b', '#493647', '#384659', '#594a36'];
  const tailShapes = ['tapered', 'fluke', 'forked', 'rounded'];
  const footShapes = ['paws', 'hooves', 'claws'];
  const armorShapes = ['plate', 'horn', 'spike', 'stud'];

  const fillColor = hullPalettes[Math.floor(Math.random() * hullPalettes.length)];
  const accentColor = accentPalettes[Math.floor(Math.random() * accentPalettes.length)];

  base.fillColor = fillColor;
  base.feetEnabled = Math.random() < 0.88;
  base.feetShape = footShapes[Math.floor(Math.random() * footShapes.length)];
  base.feetColor = accentColor;
  base.feetScale = Number((0.12 + Math.random() * 0.12).toFixed(2));
  base.feetReach = Number((0.78 + Math.random() * 0.26).toFixed(2));

  base.tail = {
    shape: tailShapes[Math.floor(Math.random() * tailShapes.length)],
    color: accentColor,
    width: Number((0.72 + Math.random() * 0.68).toFixed(2)),
    length: Number((0.72 + Math.random() * 0.68).toFixed(2)),
    offsetX: 0,
    offsetY: 0,
    angle: 0,
    animated: true
  };

  base.finPairs = [0, 1, 2].map((idx) => ({
    posX: Number((-0.35 + idx * 0.34 + (Math.random() - 0.5) * 0.12).toFixed(2)),
    spreadY: 0.65,
    angle: 0,
    width: Number((0.75 + Math.random() * 0.55).toFixed(2)),
    length: Number((0.75 + Math.random() * 0.55).toFixed(2)),
    animated: true,
    color: accentColor
  }));

  base.armorPieces = [0, 1, 2, 3, 4, 5].map((idx) => ({
    angle: Number(((Math.PI * 0.55 + idx * 0.38) % (Math.PI * 2) - Math.PI).toFixed(2)),
    radialOffset: 0,
    shape: armorShapes[Math.floor(Math.random() * armorShapes.length)],
    width: Number((0.8 + Math.random() * 0.5).toFixed(2)),
    length: Number((0.8 + Math.random() * 0.5).toFixed(2)),
    color: '#8e99a8'
  }));

  const barYOffsets = [-0.26, 0.0, 0.26].sort(() => Math.random() - 0.5);
  base.bars = {
    hp:      { placement: 'inside', style: Math.random() < 0.25 ? 'contour' : 'straight', angle: 0, offsetX: -0.05, offsetY: barYOffsets[0], scale: 0.72 },
    water:   { placement: 'inside', style: Math.random() < 0.25 ? 'contour' : 'straight', angle: 0, offsetX: -0.05, offsetY: barYOffsets[1], scale: 0.72 },
    stamina: { placement: 'inside', style: Math.random() < 0.25 ? 'contour' : 'straight', angle: 0, offsetX: -0.05, offsetY: barYOffsets[2], scale: 0.72 }
  };

  c.customLook = base;
  ensureCustomLook(c);
  return c.customLook;
}

function getUnlockedArmorSlotCount(c) {
  return Math.max(0, Math.min(6, Math.round((c?.rearArmor || 0) / 0.12)));
}

function getUnlockedFinSlotCount(c) {
  const aq = c?.aquatic || 0;
  if (aq <= 0.15) return 0;
  if (aq < 0.55) return 1;
  if (aq < 0.85) return 2;
  return 3;
}

function syncArmorSlotsWithLevel(c) {
  if (!c || !c.customLook) return;
  const target = getUnlockedArmorSlotCount(c);
  const pieces = c.customLook.armorPieces;
  const defaultAngles = [Math.PI, Math.PI * 0.72, -Math.PI * 0.72, 0.35, -0.35, Math.PI * 0.45];
  while (pieces.length < target) {
    const idx = pieces.length;
    pieces.push({
      angle: defaultAngles[idx % defaultAngles.length],
      radialOffset: 0,
      shape: 'plate',
      width: 1.0,
      length: 1.0,
      color: '#7c8796'
    });
  }
  if (pieces.length > target) {
    pieces.length = target;
  }
}

function syncFinSlotsWithAquatic(c) {
  if (!c || !c.customLook) return;
  const target = Math.max(1, getUnlockedFinSlotCount(c));
  const fins = c.customLook.finPairs;
  const defaultPos = [0.12, -0.22, 0.38];
  while (fins.length < target) {
    const idx = fins.length;
    fins.push({
      posX: defaultPos[idx % defaultPos.length],
      spreadY: 0.65,
      angle: 0,
      width: 1.0,
      length: 1.0,
      animated: true,
      color: '#283645'
    });
  }
  if (fins.length > target) {
    fins.length = target;
  }
}

function getMassChevronLevel(c) {
  const baseR = c?.baseRadius || c?.radius || 21;
  return Math.max(0, Math.min(8, Math.round((c.radius - baseR) / 2)));
}

function getWaterChevronLevel(c) {
  const aq = c?.aquatic || 0;
  const eff = c?.efficiency || 1.0;
  const aqTier = Math.max(0, Math.round((aq - 0.15) / 0.15));
  const effTier = Math.max(0, Math.round((eff - 1.0) / 0.1));
  return Math.max(0, Math.min(8, aqTier + effTier));
}

function getStaminaChevronLevel(c) {
  const baseStam = ARCHETYPES[c?.archKey]?.maxStamina || 100;
  const extraStam = Math.max(0, (c?.maxStamina || baseStam) - baseStam);
  const spdBonus = Math.max(0, Math.round((c?.speedBoost || 0) / 12));
  return Math.max(0, Math.min(8, Math.round(extraStam / 14) + spdBonus));
}

function isLowHpWounded(c) {
  if (!c || c.hp <= 0 || !c.maxHp) return false;
  return Boolean(c.wasHitInEncounter) && (c.hp / c.maxHp) < 0.10;
}

function isFullAquatic(c) {
  return Boolean(c && (c.aquatic || 0) >= 0.99);
}

function getAquaticWaterSpeedMult(aquaticVal) {
  const aq = Math.max(0, Math.min(1, aquaticVal || 0));
  if (aq <= 0.25) {
    return 0.55 + (aq / 0.25) * 0.45;
  }
  return 1.00 + ((aq - 0.25) / 0.75) * 0.35;
}

function getAquaticLandSpeedMult(aquaticVal) {
  const aq = Math.max(0, Math.min(1, aquaticVal || 0));
  if (aq <= 0.25) return 1.0;
  return 1.0 - ((aq - 0.25) / 0.75) * 0.32;
}

function isWaterStealthed(c, sprinting = false) {
  if (!isFullAquatic(c) || sprinting) return false;
  return getEffectiveBiomeAt(c.x, c.y) === 2;
}

function computeEffectiveTurnRate(c) {
  const armorPenalty = 1 - Math.min(0.42, (c.rearArmor || 0) * 0.44);
  const sizePenalty = Math.max(0.84, 1 - Math.max(0, c.radius - 14) * 0.003);
  const baseMax = c.maxTurnRate || 2.6;
  return Number((baseMax * armorPenalty * sizePenalty).toFixed(2));
}

function computeEffectiveMaxSpeed(c) {
  const baseRef = c.baseMaxSpeed || c.maxSpeed;
  const sizeDelta = Math.max(0, c.radius - (c.baseRadius || 21));
  const sizeSlowdown = Math.max(0.56, 1 - sizeDelta * 0.014);
  const speedBonusFromUpgrades = (c.speedBoost || 0);
  const combined = baseRef * sizeSlowdown + speedBonusFromUpgrades;
  return Math.round(Math.max(64, Math.min(baseRef * 1.18, combined)));
}

function computeHearingRange(c) {
  const t = Math.max(0, Math.min(1, (c.visionRange - 240) / (620 - 240)));
  let range = Math.round(1450 - t * 1170);
  if (c && Array.isArray(c.unlockedSkills) && c.unlockedSkills.includes('herb_softstep')) {
    range = Math.round(range * 0.5);
  }
  return range;
}

function computeVisionAngleFromRange(visionRange) {
  const t = Math.max(0, Math.min(1, (visionRange - 240) / (620 - 240)));
  return Number((Math.PI * (1.12 - t * 0.72)).toFixed(2));
}

function getEffectiveVisionAngle(c) {
  const base = c?.visionAngle || Math.PI * 0.72;
  if (c && c.caveStalker && typeof getElevationAt === 'function' && Math.round(getElevationAt(c.x, c.y)) === -4) {
    return Math.min(Math.PI * 1.65, base * 1.25);
  }
  return base;
}

function getCreatureHullVertices(c, r) {
  const safeSpd = typeof c.maxSpeed === 'number' && Number.isFinite(c.maxSpeed) && c.maxSpeed > 0 ? c.maxSpeed : 154;
  const safeEff = typeof c.efficiency === 'number' && Number.isFinite(c.efficiency) && c.efficiency > 0 ? c.efficiency : 1.0;
  const speedStretch = Math.max(0.84, Math.min(1.36, 0.84 + ((safeSpd - 120) / 190) * 0.52));
  const widthFactor = (1 / Math.sqrt(speedStretch)) * (safeEff > 1.15 ? 1.06 : 1.0);

  const rx = r * speedStretch;
  const ry = r * widthFactor;
  const mark = c.lineageMark || 'smooth';

  const pts = [];
  if (c.diet === 'carnivore') {
    pts.push({ x: rx * 1.32, y: 0 });
    pts.push({ x: rx * 0.72, y: -ry * 0.36 });
    if (mark === 'horns') {
      pts.push({ x: rx * 0.52, y: -ry * 0.58 });
      pts.push({ x: rx * 0.36, y: -ry * 0.48 });
    }
    pts.push({ x: rx * 0.08, y: -ry * 0.78 });
    pts.push({ x: -rx * 0.48, y: -ry * 0.62 });
    pts.push({ x: -rx * 0.96, y: -ry * (mark === 'fluke' ? 0.92 : 0.78) });
    pts.push({ x: -rx * 0.64, y: 0 });
    pts.push({ x: -rx * 0.96, y: ry * (mark === 'fluke' ? 0.92 : 0.78) });
    pts.push({ x: -rx * 0.48, y: ry * 0.62 });
    pts.push({ x: rx * 0.08, y: ry * 0.78 });
    if (mark === 'horns') {
      pts.push({ x: rx * 0.36, y: ry * 0.48 });
      pts.push({ x: rx * 0.52, y: ry * 0.58 });
    }
    pts.push({ x: rx * 0.72, y: ry * 0.36 });
  } else if (c.diet === 'herbivore') {
    const segs = 16;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const ribSwell = 1 + 0.14 * Math.sin(a * 2) * (cos < 0 ? 1.15 : 0.85);
      let px = cos * rx * 1.06;
      let py = sin * ry * 0.94 * ribSwell;
      if (mark === 'horns' && cos > 0.45 && cos < 0.82 && Math.abs(sin) > 0.45) {
        py *= 1.24;
        px += rx * 0.08;
      }
      if (mark === 'fluke' && cos < -0.78 && Math.abs(sin) > 0.25) {
        py *= 1.28;
      }
      pts.push({ x: px, y: py });
    }
  } else {
    const segs = 14;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const contour = 1 + 0.10 * Math.cos(a * 3);
      let px = cos * rx * 1.15;
      let py = sin * ry * 0.84 * contour;
      if (mark === 'horns' && cos > 0.5 && cos < 0.85 && Math.abs(sin) > 0.4) {
        py *= 1.22;
      }
      pts.push({ x: px, y: py });
    }
  }
  return { pts, rx, ry };
}

const DEATH_LINES = {
  thirst: [
    "Bold strategy ignoring both food and water. Didn't pay off, though.",
    "Water was right there. Just saying.",
    "Turns out the river doesn't care about your feelings.",
    "Dry throat, empty hope, and an unimpressed wild.",
    "Dehydration claimed another wanderer who waited too long to drink."
  ],
  hunger: [
    "Turns out sprinting until you collapse isn't a long-term plan.",
    "Congratulations, you're officially fertilizer.",
    "At least you didn't waste any more evolution points.",
    "A brief, dramatic chapter in local wildlife history.",
    "Starved out before your bloodline could even get started."
  ],
  combat: [
    "Turns out teeth are pretty sharp when you stand right in front of them.",
    "Someone else's lunch, as it turns out.",
    "Sneaking works a lot better when you actually turn sneak on.",
    "The wild sends its regards. Mostly in bite form.",
    "Turns out you weren't the apex after all.",
    "You fought bravely right up until you didn't.",
    "That bush looked way safer in your head."
  ],
  general: [
    "Well, that happened. Moving right along.",
    "You have been promoted to local scenery.",
    "Great run. Truly inspiring.",
    "Another bloodline enters the 'what not to do' archive.",
    "Nature has spoken. It said no.",
    "Respawned—or whatever passes for hope around here."
  ]
};
let lastDeathLine = '';

function pickDeathLine(cause) {
  const bucket = DEATH_LINES[cause] || DEATH_LINES.general;
  const combined = [...bucket, ...DEATH_LINES.general];
  const candidates = combined.filter(line => line !== lastDeathLine);
  const pool = candidates.length > 0 ? candidates : combined;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  lastDeathLine = chosen;
  return chosen;
}

// --- 25-ACHIEVEMENT SYSTEM (5 TIERS x 5 ACHIEVEMENTS) ---
const ACHIEVEMENT_DEFS = [
  // Common (5)
  { id: 'food_hoarder', tier: 'common', name: 'Food Hoarder', desc: 'Eat 100 individual food items while at full HP.', target: 100 },
  { id: 'first_bloodline', tier: 'common', name: 'First Bloodline', desc: 'Successfully breed your first offspring using courtship signals.', target: 1 },
  { id: 'deep_roots', tier: 'common', name: 'Deep Roots', desc: 'Harvest 25 root plants.', target: 25 },
  { id: 'ridge_climber', tier: 'common', name: 'Ridge Climber', desc: 'Reach elevation +3 or +4 in the mountains.', target: 1 },
  { id: 'homebody', tier: 'common', name: 'Homebody', desc: 'Spend a combined 10 minutes (600s) inside a permanent den or resting bed.', target: 600 },

  // Uncommon (5)
  { id: 'survivor_1', tier: 'uncommon', name: 'Survivor', desc: 'Survive for 2 active hours on the same creature without swapping creatures.', target: 7200 },
  { id: 'oasis_survivor', tier: 'uncommon', name: 'Oasis Survivor', desc: 'Survive through an active drought cycle.', target: 1 },
  { id: 'shaper_of_earth', tier: 'uncommon', name: 'Shaper of Earth', desc: 'Use Earth Movers to lower a terrain tile down to -4 elevation.', target: 1 },
  { id: 'pack_leader', tier: 'uncommon', name: 'Pack Leader', desc: 'Fill all 4 slots in your AI Herd / Pack.', target: 4 },
  { id: 'omnivore_balance', tier: 'uncommon', name: "Omnivore's Balance", desc: "Shift an omnivore's diet meter by at least 20 points without triggering a diet swap.", target: 20 },

  // Rare (5)
  { id: 'survivor_2', tier: 'rare', name: 'Survivor II', desc: 'Survive for 7 active hours on the same creature without swapping creatures.', target: 25200 },
  { id: 'canyon_phantom', tier: 'rare', name: 'Canyon Phantom', desc: 'Spend 3 minutes (180s) on -4 tiles with Cave Stalker active while hidden from higher ground, spotting 10 creature build types.', target: 180 },
  { id: 'plate_deflector', tier: 'rare', name: 'Plate Deflector', desc: 'Deflect 10 incoming attacks using Modular Carapace Armor.', target: 10 },
  { id: 'apex_streak', tier: 'rare', name: 'Apex Streak', desc: 'Secure 20 kills in a single life without entering a den or resting bed.', target: 20 },
  { id: 'dry_river_traveler', tier: 'rare', name: 'Dry River Traveler', desc: 'Travel 100 tiles (15,000 units) during a drought without running out of water or drinking.', target: 15000 },

  // Epic (4)
  { id: 'survivor_3', tier: 'epic', name: 'Survivor III', desc: 'Survive for 12 active hours on the same creature without swapping creatures.', target: 43200 },
  { id: 'unbroken_lineage', tier: 'epic', name: 'Unbroken Lineage', desc: 'Breed 5 offspring in a row on the first courtship attempt without failing.', target: 5 },
  { id: 'unbroken_reign', tier: 'epic', name: 'Unbroken Reign', desc: 'Secure 50 kills on a single creature without dying, swapping creatures, or entering a den.', target: 50 },
  { id: 'master_of_deep', tier: 'epic', name: 'Master of the Deep', desc: 'Reach 600 XP (3 Skill Points) on a single creature without dying.', target: 600 },
  { id: 'summit_to_trench', tier: 'epic', name: 'Summit to Trench', desc: 'Travel from +4 to -4 elevation in a single life and win a fight (1+ kill) in the trench.', target: 1 },

  // Apex (3)
  { id: 'apex_legend', tier: 'apex', name: 'Apex Legend', desc: 'Survive for 24 active game hours (86,400s) on the same creature without dying or swapping.', target: 86400 },
  { id: 'master_excavator', tier: 'apex', name: 'Master Excavator', desc: 'Lower terrain to -4 across a 50x50 tile grid (2,500 tiles) on a single creature without dying or swapping.', target: 2500 },
  { id: 'total_package', tier: 'apex', name: 'Total Package', desc: 'Max all evolution traits & diet skills on one creature without dying/swapping after earning Apex Legend & Master Excavator.', target: 1 }
];

function createDefaultAchievementState() {
  const progress = {};
  const unlocked = {};
  for (let def of ACHIEVEMENT_DEFS) {
    progress[def.id] = 0;
    unlocked[def.id] = false;
  }
  return {
    progress,
    unlocked,
    totalPackageCreatureIds: [],
    apexAuraCreatureIds: [],
    canyonSpottedTypes: [],
    currentLifeKillsNoRest: 0,
    currentCreatureKills: 0,
    currentCreatureMaxXp: 0,
    consecutiveFirstTryBreeds: 0,
    reachedPlus4ThisLife: false,
    bloodTrackKillEligibleTimer: 0,
    dryTravelDist: 0,
    stormCleanActive: false,
    stormFailedThisCycle: false,
    droughtsCompletedThisLife: 0,
    dugMinus4TilesThisLife: []
  };
}

let achievementState = createDefaultAchievementState();

function loadAchievementState() {
  try {
    const raw = localStorage.getItem('evo_achievements_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      const base = createDefaultAchievementState();
      achievementState = {
        ...base,
        ...parsed,
        progress: { ...base.progress, ...(parsed.progress || {}) },
        unlocked: { ...base.unlocked, ...(parsed.unlocked || {}) }
      };
    }
  } catch {}
}

function saveAchievementState() {
  try {
    localStorage.setItem('evo_achievements_v1', JSON.stringify(achievementState));
  } catch {}
}

loadAchievementState();

function setAchievementProgress(id, val, creatureRef = null, onFirstUnlock = null) {
  const def = ACHIEVEMENT_DEFS.find(d => d.id === id);
  if (!def) return false;
  const clamped = Math.min(def.target, Math.max(achievementState.progress[id] || 0, val));
  achievementState.progress[id] = clamped;
  if (!achievementState.unlocked[id] && clamped >= def.target) {
    achievementState.unlocked[id] = true;
    saveAchievementState();
    if (typeof onFirstUnlock === 'function') {
      onFirstUnlock(def, creatureRef);
    }
    return true;
  }
  saveAchievementState();
  return false;
}

function incrementAchievementProgress(id, delta, creatureRef = null, onFirstUnlock = null) {
  if (delta <= 0) return false;
  const nextVal = (achievementState.progress[id] || 0) + delta;
  return setAchievementProgress(id, nextVal, creatureRef, onFirstUnlock);
}

function getDietAuraColor(c) {
  if (!c) return '#5ca8e6';
  if (c.diet === 'carnivore') return '#ff5c5c';
  if (c.diet === 'herbivore') return '#66d966';
  return '#5ca8e6';
}

function hasTotalPackageAura(c) {
  if (!c || !c.id) return false;
  return Boolean(achievementState.unlocked.total_package && (achievementState.totalPackageCreatureIds || []).includes(c.id));
}

function hasApexDietAura(c) {
  if (!c || !c.id) return false;
  return Boolean((achievementState.apexAuraCreatureIds || []).includes(c.id));
}

let creatures = [];
let ripples = [];
let breedPulses = [];
let bloodSpots = [];
let currentPlayerArch = 'omnivore';
let personalNursery = [];
let herdNursery = [];
let publicNursery = [];
let nurseryTab = 'personal';
let pendingOffspring = null;
let pendingSwapChild = null;
let pendingAbandonedDen = null;

let currentAccountName = null;
let stashedOfflineHerd = [];

let playerGroupId = null;
let friendBot = null;
let compassBeaconEnabled = false;

let hasSeenFirstIntro = false;
let introCrawlActive = false;
let introCrawlOffset = 0;
let gracePeriodRemaining = 0;

let playerDeathTimer = 0;
let pendingDeathCause = 'general';

let activeSurvivalHours = 0;
let nextPointIntervalHours = 1;
let earnedPointsCount = 0;
let upgradePoints = 0;
let clockSpeedMult = 1;

let selectedTarget = null;
let sneakActive = false;

let ceremonyState = {
  active: false,
  timer: 0,
  duration: 20.0,
  pinX: 6000,
  pinY: 5820,
  championId: null,
  snapshots: {}
};

function isCeremonyActive() {
  return Boolean(ceremonyState && ceremonyState.active && ceremonyState.timer > 0);
}

function startTotalPackageCeremony(player) {
  if (!player) return;
  const pin = mapData.ceremonyPin || mapData.spawn || { x: player.x, y: player.y };
  ceremonyState.active = true;
  ceremonyState.duration = 20.0;
  ceremonyState.timer = 20.0;
  ceremonyState.pinX = pin.x;
  ceremonyState.pinY = pin.y;
  ceremonyState.championId = player.id;
  ceremonyState.snapshots = {};

  if (!Array.isArray(achievementState.totalPackageCreatureIds)) {
    achievementState.totalPackageCreatureIds = [];
  }
  if (!achievementState.totalPackageCreatureIds.includes(player.id)) {
    achievementState.totalPackageCreatureIds.push(player.id);
  }
  saveAchievementState();

  const totalCount = creatures.length;
  for (let i = 0; i < totalCount; i++) {
    const c = creatures[i];
    if (!c || c.hp <= 0) continue;

    ceremonyState.snapshots[c.id] = {
      x: c.x,
      y: c.y,
      angle: c.angle,
      inDen: Boolean(c.inDen),
      activeDen: c.activeDen || null,
      isSleeping: Boolean(c.isSleeping),
      hp: c.hp,
      water: c.water ?? (c.maxWater || 100),
      stamina: c.stamina
    };

    c.inDen = false;
    c.activeDen = null;
    c.isSleeping = false;
    c.vx = 0;
    c.vy = 0;
    c.aggroTarget = null;
    c.pursuedByIds = [];
    c.attackWindup = 0;
    c.attackActive = 0;

    if (c.isPlayer) {
      c.x = pin.x;
      c.y = pin.y;
      c.angle = -Math.PI / 2;
    } else {
      const ang = (Math.PI * 2 * i) / Math.max(1, totalCount - 1);
      const ringR = 135 + (i % 3) * 48;
      c.x = Math.max(90, Math.min(WORLD_W - 90, pin.x + Math.cos(ang) * ringR));
      c.y = Math.max(90, Math.min(WORLD_H - 90, pin.y + Math.sin(ang) * ringR));
      c.angle = Math.atan2(pin.y - c.y, pin.x - c.x);
    }
  }

  if (typeof clearMovementInputs === 'function') clearMovementInputs();
  const cBanner = document.getElementById('ceremonyCenterBanner');
  if (cBanner) {
    cBanner.style.display = 'block';
    const sub = document.getElementById('ceremonyCenterSub');
    if (sub) sub.textContent = '20.0s remaining';
  }
}

function finishTotalPackageCeremony() {
  const snaps = ceremonyState.snapshots || {};
  for (let i = 0; i < creatures.length; i++) {
    const c = creatures[i];
    if (!c || c.hp <= 0) continue;
    const saved = snaps[c.id];
    if (saved) {
      c.x = saved.x;
      c.y = saved.y;
      c.angle = saved.angle;
      c.inDen = saved.inDen;
      c.activeDen = saved.activeDen;
      c.isSleeping = saved.isSleeping;
      c.hp = Math.max(c.hp, saved.hp);
      c.water = Math.max(c.water ?? 0, saved.water);
      c.stamina = Math.max(c.stamina ?? 0, saved.stamina);
    }
    c.vx = 0;
    c.vy = 0;
    c.aggroTarget = null;
    c.pursuedByIds = [];
    c.attackWindup = 0;
    c.attackActive = 0;
    c.attackCooldown = Math.max(c.attackCooldown || 0, 2.5);
    c.secondaryCooldown = Math.max(c.secondaryCooldown || 0, 3.0);
    c.spawnProtectTimer = Math.max(c.spawnProtectTimer || 0, 6.0);
    c.aiTimer = 1.2 + Math.random() * 1.2;
    c.aiTargetAngle = c.angle;
  }

  ceremonyState.active = false;
  ceremonyState.timer = 0;
  ceremonyState.snapshots = {};

  if (typeof clearMovementInputs === 'function') clearMovementInputs();
  const cBanner = document.getElementById('ceremonyCenterBanner');
  if (cBanner) cBanner.style.display = 'none';
  if (typeof showBanner === 'function') {
    showBanner('Total Package Ceremony complete! Returned to original positions with 6s calm protection.', '#ffd74d', 10000);
  }
}

function evaluateAchievementMilestones(player, simDt, dt) {
  if (!player || player.hp <= 0) return;

  const sheltered = Boolean(player.inDen || player.isSleeping);
  if (sheltered) {
    incrementAchievementProgress('homebody', dt, player);
    achievementState.currentLifeKillsNoRest = 0;
  } else {
    setAchievementProgress('survivor_1', activeSurvivalHours * 3600, player);
    setAchievementProgress('survivor_2', activeSurvivalHours * 3600, player);
    setAchievementProgress('survivor_3', activeSurvivalHours * 3600, player);
    setAchievementProgress('apex_legend', activeSurvivalHours * 3600, player);
  }

  const elev = Math.round(getElevationAt(player.x, player.y));
  if (elev >= 3) {
    setAchievementProgress('ridge_climber', 1, player);
  }
  if (elev >= 4) {
    achievementState.reachedPlus4ThisLife = true;
  }

  if (!sheltered && player.caveStalker && elev === -4) {
    let hiddenFromHigher = false;
    for (let i = 1; i < creatures.length; i++) {
      const obsC = creatures[i];
      if (!obsC || obsC.hp <= 0 || obsC.inDen) continue;
      const d = Math.hypot(obsC.x - player.x, obsC.y - player.y);
      if (d <= (obsC.visionRange || 410)) {
        if (isHiddenByCaveStalker(obsC, player)) hiddenFromHigher = true;
        const typeKey = `${obsC.diet}_${obsC.lineageMark || 'smooth'}`;
        if (!achievementState.canyonSpottedTypes.includes(typeKey)) {
          achievementState.canyonSpottedTypes.push(typeKey);
        }
      }
    }
    if (hiddenFromHigher && (achievementState.canyonSpottedTypes || []).length >= 10) {
      incrementAchievementProgress('canyon_phantom', dt, player);
    }
  }

  if (player.diet === 'omnivore') {
    const absShift = Math.abs(player.omniShift || 0);
    if (absShift >= 20) {
      setAchievementProgress('omnivore_balance', absShift, player);
    }
  }

  if (herdNursery.length >= MAX_HERD_CAP) {
    setAchievementProgress('pack_leader', MAX_HERD_CAP, player);
  }

  if (climatePhase === 'drought' && !sheltered) {
    const spd = Math.hypot(player.vx || 0, player.vy || 0);
    if (spd > 6 && (player.water || 0) > 0) {
      achievementState.dryTravelDist = (achievementState.dryTravelDist || 0) + spd * dt;
      setAchievementProgress('dry_river_traveler', achievementState.dryTravelDist, player);
    }
  }

  if (achievementState.stormCleanActive && climatePhase !== 'normal') {
    if (player.inDen || (player.water || 0) < (player.maxWater || 100) * 0.5) {
      achievementState.stormFailedThisCycle = true;
    }
  }

  const curXp = player.xp || 0;
  achievementState.currentCreatureMaxXp = Math.max(achievementState.currentCreatureMaxXp || 0, curXp);
  setAchievementProgress('master_of_deep', achievementState.currentCreatureMaxXp, player);

  const allDietSkills = (DIET_SKILLS[player.diet] || DIET_SKILLS.omnivore).map(s => s.id);
  const hasAllSkills = allDietSkills.every(id => (player.unlockedSkills || []).includes(id));
  const maxMass = player.radius >= 56;
  const maxSpeed = (player.speedBoost || 0) >= 45;
  const maxSure = (player.sureFootedLevel || 0) >= 5;
  const maxStam = player.maxStamina >= 220;
  const maxAqua = (player.aquatic || 0) >= 1.0;
  const maxArmor = (player.rearArmor || 0) >= 0.72;
  const maxVis = player.visionRange >= 620;
  const maxDig = (player.earthMoversLevel || 0) >= 3;
  const maxEff = (player.efficiency || 1.0) >= 1.6;
  const hasCave = Boolean(player.caveStalker);

  if (
    !isCeremonyActive() &&
    !achievementState.unlocked.total_package &&
    achievementState.unlocked.apex_legend &&
    achievementState.unlocked.master_excavator &&
    hasAllSkills &&
    maxMass && maxSpeed && maxSure && maxStam && maxAqua &&
    maxArmor && maxVis && maxDig && maxEff && hasCave
  ) {
    setAchievementProgress('total_package', 1, player, () => {
      startTotalPackageCeremony(player);
    });
  }
}

function getPreferredBiomeForBuild(c) {
  if (!c) return 0;
  if ((c.aquatic || 0) >= 0.65) return 2;
  const arch = ARCHETYPES[c.archKey] || {};
  if (typeof arch.homeBiome === 'number' && arch.homeBiome !== 0) {
    return arch.homeBiome;
  }
  if ((c.radius || 21) >= 27 || (c.rearArmor || 0) >= 0.24) return 3;
  if ((c.visionRange || 410) <= 350 && c.diet !== 'carnivore') return 1;
  return 0;
}

function applyAIEvolutionUpgrade(ai) {
  if (!ai) return;
  const roll = Math.random();
  if (roll < 0.20 && ai.radius < 48) {
    ai.radius = Math.min(48, ai.radius + 2);
    ai.maxHp += 18;
    ai.hp = Math.min(ai.maxHp, ai.hp + 18);
  } else if (roll < 0.38 && (ai.speedBoost || 0) < 48) {
    ai.speedBoost = (ai.speedBoost || 0) + 12;
    ai.maxTurnRate = Math.max(2.0, Number(((ai.maxTurnRate || 2.6) - 0.05).toFixed(2)));
  } else if (roll < 0.56 && ai.maxStamina < 200) {
    ai.maxStamina += 14;
    ai.stamina = Math.min(ai.maxStamina, ai.stamina + 14);
    ai.maxWater = (ai.maxWater || 100) + 10;
    ai.water = Math.min(ai.maxWater, (ai.water || 100) + 10);
  } else if (roll < 0.72 && (ai.rearArmor || 0) < 0.60) {
    ai.rearArmor = Number(Math.min(0.60, (ai.rearArmor || 0) + 0.12).toFixed(2));
    syncArmorSlotsWithLevel(ai);
  } else if (roll < 0.86 && (ai.aquatic || 0) < 1.0 && (ARCHETYPES[ai.archKey]?.habitat === 'water' || (ai.aquatic || 0) >= 0.45)) {
    ai.aquatic = Number(Math.min(1.0, (ai.aquatic || 0) + 0.15).toFixed(2));
    syncFinSlotsWithAquatic(ai);
  } else if ((ai.efficiency || 1.0) < 1.5) {
    ai.efficiency = Number(Math.min(1.5, (ai.efficiency || 1.0) + 0.1).toFixed(2));
  } else if (!ai.caveStalker && Math.random() < 0.35) {
    ai.caveStalker = true;
  } else if (ai.visionRange < 580) {
    ai.visionRange = Math.min(580, ai.visionRange + 35);
    ai.visionAngle = computeVisionAngleFromRange(ai.visionRange);
    ai.hearingRange = computeHearingRange(ai);
  }
  ai.maxSpeed = computeEffectiveMaxSpeed(ai);
  ai.turnRate = computeEffectiveTurnRate(ai);
}

function unlockRandomAISkillIfAvailable(ai) {
  if (!ai) return;
  const availSp = Math.max(0, (ai.skillPoints || 0) - (ai.unlockedSkills?.length || 0));
  if (availSp <= 0) return;
  const pool = DIET_SKILLS[ai.diet] || DIET_SKILLS.omnivore;
  const locked = pool.filter(s => !(ai.unlockedSkills || []).includes(s.id));
  if (locked.length > 0) {
    if (!Array.isArray(ai.unlockedSkills)) ai.unlockedSkills = [];
    ai.unlockedSkills.push(locked[Math.floor(Math.random() * locked.length)].id);
  }
}

function createCreatureFromArch(archKey, x, y, isPlayer = false) {
  const a = ARCHETYPES[archKey];
  const marks = ['smooth', 'crest', 'horns', 'fluke'];
  const c = {
    id: Math.random().toString(36).slice(2),
    ownerAccount: isPlayer ? currentAccountName : null,
    name: a.name,
    archKey,
    x, y, vx: 0, vy: 0,
    angle: Math.random() * Math.PI * 2,
    diet: a.diet,
    radius: a.radius,
    baseRadius: a.radius,
    baseMaxSpeed: a.maxSpeed,
    speedBoost: 0,
    maxSpeed: a.maxSpeed,
    maxTurnRate: a.turnRate,
    turnRate: a.turnRate,
    rearArmor: 0,
    aquatic: a.aquatic,
    efficiency: a.efficiency || 1.0,
    omniShift: 0,
    earthMoversLevel: 0,
    earthMoversStaminaSpent: 0,
    sureFootedLevel: 0,
    caveStalker: false,
    lineageMark: isPlayer ? a.lineageMark : (Math.random() < 0.7 ? a.lineageMark : marks[Math.floor(Math.random() * marks.length)]),
    visionRange: a.visionRange,
    visionAngle: a.visionAngle,
    hearingRange: 950,
    hp: a.maxHp, maxHp: a.maxHp,
    water: a.maxWater || 100, maxWater: a.maxWater || 100,
    stamina: a.maxStamina, maxStamina: a.maxStamina,
    isPlayer,
    isFriend: false,
    isHerdMember: false,
    lastDamageCause: 'general',
    isSneaking: false,
    isHidden: false,
    isSubmerged: false,
    isSleeping: false,
    inDen: false,
    activeDen: null,

    xp: 0,
    skillPoints: 0,
    unlockedSkills: [],
    attackWindup: 0,
    attackActive: 0,
    attackCooldown: 0,
    secondaryCooldown: 0,
    pendingStrikeType: null,
    hitTargetsThisSwing: [],
    bleedTimer: 0,
    stunTimer: 0,
    wetLungeTimer: 0,
    denBootProtectTimer: 0,
    spawnProtectTimer: 60.0,
    pursuedByIds: [],
    wasHitInEncounter: false,
    escapeTimer: 0,
    bloodTrailTimer: 0,
    bloodDropAccum: 0,

    walkPhase: Math.random() * Math.PI * 2,
    customLook: null,

    emote: null,
    emoteTimer: 0,
    courtingPlayer: false,
    courtingTimer: 0,
    breedAttemptsByPlayer: 0,
    aggroTarget: null,
    breedCooldown: 0,
    hitFlash: 0,
    armorFlash: 0,
    rippleTimer: Math.random() * 0.5,
    aiTimer: Math.random() * 1.5,
    aiTargetAngle: Math.random() * Math.PI * 2,
    aiMoving: true
  };
  c.turnRate = computeEffectiveTurnRate(c);
  c.hearingRange = computeHearingRange(c);
  c.isDormant = false;
  c.bgSimTimer = 0;
  c.aiIntent = 'roam';
  c.aiBreedTimer = 18 + Math.random() * 24;
  if (!isPlayer) {
    generateRandomizedAICustomLook(c);
  } else {
    ensureCustomLook(c);
  }
  return c;
}

function createCreatureFromHybrid(hybrid, x, y, isPlayer = false) {
  const c = {
    id: hybrid.id || Math.random().toString(36).slice(2),
    ownerAccount: isPlayer ? currentAccountName : (hybrid.ownerAccount || null),
    name: hybrid.name,
    archKey: hybrid.archKey || 'omnivore',
    x, y, vx: 0, vy: 0,
    angle: Math.random() * Math.PI * 2,
    diet: hybrid.diet,
    radius: hybrid.radius,
    baseRadius: hybrid.radius,
    baseMaxSpeed: hybrid.maxSpeed,
    speedBoost: 0,
    maxSpeed: hybrid.maxSpeed,
    maxTurnRate: hybrid.maxTurnRate || 2.6,
    turnRate: 2.0,
    rearArmor: hybrid.rearArmor || 0,
    aquatic: hybrid.aquatic,
    efficiency: hybrid.efficiency || 1.0,
    omniShift: 0,
    earthMoversLevel: hybrid.earthMoversLevel || 0,
    earthMoversStaminaSpent: 0,
    sureFootedLevel: hybrid.sureFootedLevel || 0,
    caveStalker: Boolean(hybrid.caveStalker),
    lineageMark: hybrid.lineageMark || 'crest',
    visionRange: hybrid.visionRange,
    visionAngle: hybrid.visionAngle || computeVisionAngleFromRange(hybrid.visionRange),
    hearingRange: computeHearingRange(hybrid),
    hp: hybrid.hp ?? hybrid.maxHp, maxHp: hybrid.maxHp,
    water: hybrid.water ?? (hybrid.maxWater || 100), maxWater: hybrid.maxWater || 100,
    stamina: hybrid.stamina ?? hybrid.maxStamina, maxStamina: hybrid.maxStamina,
    isPlayer,
    isFriend: false,
    isHerdMember: false,
    lastDamageCause: 'general',
    isSneaking: false,
    isHidden: false,
    isSubmerged: false,
    isSleeping: false,
    inDen: false,
    activeDen: null,

    xp: hybrid.xp || 0,
    skillPoints: hybrid.skillPoints || 0,
    unlockedSkills: Array.isArray(hybrid.unlockedSkills) ? [...hybrid.unlockedSkills] : [],
    attackWindup: 0,
    attackActive: 0,
    attackCooldown: 0,
    secondaryCooldown: 0,
    pendingStrikeType: null,
    hitTargetsThisSwing: [],
    bleedTimer: 0,
    stunTimer: 0,
    wetLungeTimer: 0,
    denBootProtectTimer: 0,
    spawnProtectTimer: 60.0,
    pursuedByIds: [],
    wasHitInEncounter: false,
    escapeTimer: 0,
    bloodTrailTimer: 0,
    bloodDropAccum: 0,

    walkPhase: Math.random() * Math.PI * 2,
    customLook: hybrid.customLook ? JSON.parse(JSON.stringify(hybrid.customLook)) : null,

    emote: null,
    emoteTimer: 0,
    courtingPlayer: false,
    courtingTimer: 0,
    breedAttemptsByPlayer: 0,
    aggroTarget: null,
    breedCooldown: 10,
    hitFlash: 0,
    armorFlash: 0,
    rippleTimer: Math.random() * 0.5,
    aiTimer: Math.random() * 1.5,
    aiTargetAngle: Math.random() * Math.PI * 2,
    aiMoving: true
  };
  c.turnRate = computeEffectiveTurnRate(c);
  c.hearingRange = computeHearingRange(c);
  ensureCustomLook(c);
  return c;
}

function serializeCreature(c) {
  ensureCustomLook(c);
  return {
    id: c.id,
    ownerAccount: c.ownerAccount,
    name: c.name,
    archKey: c.archKey,
    diet: c.diet,
    radius: c.radius,
    maxSpeed: c.maxSpeed,
    maxTurnRate: c.maxTurnRate,
    rearArmor: c.rearArmor,
    aquatic: c.aquatic,
    efficiency: c.efficiency,
    earthMoversLevel: c.earthMoversLevel || 0,
    sureFootedLevel: c.sureFootedLevel || 0,
    caveStalker: Boolean(c.caveStalker),
    lineageMark: c.lineageMark,
    visionRange: c.visionRange,
    visionAngle: c.visionAngle,
    hp: c.hp,
    maxHp: c.maxHp,
    water: c.water,
    maxWater: c.maxWater,
    stamina: c.stamina,
    maxStamina: c.maxStamina,
    xp: c.xp || 0,
    skillPoints: c.skillPoints || 0,
    unlockedSkills: Array.isArray(c.unlockedSkills) ? [...c.unlockedSkills] : [],
    customLook: JSON.parse(JSON.stringify(c.customLook))
  };
}

function breedOffspring(p1, p2) {
  let childDiet = p1.diet;
  if (p1.diet !== p2.diet) {
    const pair = new Set([p1.diet, p2.diet]);
    if (pair.has('omnivore') && pair.has('carnivore')) {
      childDiet = Math.random() < 0.65 ? 'carnivore' : 'omnivore';
    } else if (pair.has('omnivore') && pair.has('herbivore')) {
      childDiet = Math.random() < 0.65 ? 'herbivore' : 'omnivore';
    } else {
      const r = Math.random();
      if (r < 0.35) childDiet = 'carnivore';
      else if (r < 0.70) childDiet = 'herbivore';
      else childDiet = 'omnivore';
    }
  }

  function inheritStat(v1, v2, minVal, maxVal, isInt = false) {
    const weight = 0.25 + Math.random() * 0.50;
    const mutation = 0.94 + Math.random() * 0.14;
    const raw = (v1 * weight + v2 * (1 - weight)) * mutation;
    const clamped = Math.max(minVal, Math.min(maxVal, raw));
    return isInt ? Math.round(clamped) : Number(clamped.toFixed(2));
  }

  const avgRadius = inheritStat(p1.radius, p2.radius, 12, 54, true);
  const avgSpeed = inheritStat(p1.maxSpeed, p2.maxSpeed, 98, 221, true);
  const avgMaxTurn = inheritStat(p1.maxTurnRate || p1.turnRate, p2.maxTurnRate || p2.turnRate, 2.2, 2.9, false);
  const avgArmor = inheritStat(p1.rearArmor * 0.5, p2.rearArmor * 0.5, 0, 0.5, false);
  const avgAqua = inheritStat(p1.aquatic, p2.aquatic, 0.05, 1.0, false);
  const avgEff = inheritStat(p1.efficiency || 1.0, p2.efficiency || 1.0, 0.60, 1.55, false);
  const avgVisR = inheritStat(p1.visionRange, p2.visionRange, 240, 620, true);
  const avgVisA = computeVisionAngleFromRange(avgVisR);
  const avgHp = inheritStat(p1.maxHp, p2.maxHp, 55, 280, true);
  const avgWater = inheritStat(p1.maxWater || 100, p2.maxWater || 100, 75, 165, true);
  const avgStam = inheritStat(p1.maxStamina, p2.maxStamina, 85, 185, true);
  const inheritedMark = Math.random() < 0.5 ? (p1.lineageMark || 'smooth') : (p2.lineageMark || 'crest');
  const dietTag = childDiet === 'carnivore' ? 'Hunter' : (childDiet === 'herbivore' ? 'Grazer' : 'Hybrid');

  const inheritedSkills = [];
  if (p1.unlockedSkills && p1.unlockedSkills.length > 0) inheritedSkills.push(p1.unlockedSkills[0]);
  else if (p2.unlockedSkills && p2.unlockedSkills.length > 0) inheritedSkills.push(p2.unlockedSkills[0]);

  const baseLook = ensureCustomLook(p1);
  const inheritedLook = JSON.parse(JSON.stringify(baseLook));

  return {
    id: 'off_' + Date.now() + Math.random().toString(36).slice(2, 6),
    name: `${p1.name}-${p2.name} ${dietTag}`,
    archKey: p1.archKey,
    diet: childDiet,
    radius: avgRadius,
    maxSpeed: avgSpeed,
    maxTurnRate: avgMaxTurn,
    rearArmor: avgArmor,
    aquatic: avgAqua,
    efficiency: avgEff,
    lineageMark: inheritedMark,
    visionRange: avgVisR,
    visionAngle: avgVisA,
    maxHp: avgHp,
    maxWater: avgWater,
    maxStamina: avgStam,
    xp: inheritedSkills.length > 0 ? 100 : 0,
    skillPoints: inheritedSkills.length,
    unlockedSkills: inheritedSkills,
    customLook: inheritedLook
  };
}

function registerFoodForDietShift(creature, foodKind) {
  if (!creature.isPlayer || creature.diet !== 'omnivore') return;
  if (foodKind === 'meat') {
    creature.omniShift = Math.min(30, (creature.omniShift || 0) + 1);
  } else {
    creature.omniShift = Math.max(-30, (creature.omniShift || 0) - 1);
  }

  if (creature.omniShift >= 30) {
    creature.diet = 'carnivore';
    creature.omniShift = 0;
    rebuildBottomHotbar();
    showBanner('Ate 30 meat! Your omnivore has shifted into a CARNIVORE.', '#ff4d4d');
  } else if (creature.omniShift <= -30) {
    creature.diet = 'herbivore';
    creature.omniShift = 0;
    rebuildBottomHotbar();
    showBanner('Ate 30 plants! Your omnivore has shifted into an HERBIVORE.', '#5cd65c');
  } else if (Math.abs(creature.omniShift) === 20) {
    const dirLabel = creature.omniShift > 0 ? 'Carnivore' : 'Herbivore';
    showBanner(`Diet warning: ${Math.abs(creature.omniShift)}/30 toward ${dirLabel}!`, '#e6a23c');
  }
}

function awardCombatXp(c, amount, reasonMsg) {
  if (!c) return;
  c.xp = (c.xp || 0) + amount;
  c.skillPoints = c.skillPoints || 0;
  let unlockedNew = false;
  while (c.skillPoints < XP_MILESTONES.length && c.xp >= XP_MILESTONES[c.skillPoints]) {
    c.skillPoints++;
    unlockedNew = true;
  }
  if (c.isPlayer) {
    updateBadges();
    rebuildBottomHotbar();
    showBanner(
      unlockedNew
        ? `${reasonMsg} New Skill Point unlocked! Open Inventory (${formatKeyCode(keybinds.openMenu)}) → Skills.`
        : reasonMsg,
      '#6fd199',
      4000
    );
  } else if (unlockedNew) {
    unlockRandomAISkillIfAvailable(c);
  }
}

function triggerPrimaryStrike(c) {
  if (!c || c.hp <= 0 || c.inDen || c.isSleeping || c.stunTimer > 0 || (c.spawnProtectTimer || 0) > 0 || playerDeathTimer > 0) return;
  if (c.attackCooldown > 0 || c.attackWindup > 0 || c.attackActive > 0) return;
  const stamCost = 14;
  if (c.stamina < stamCost) {
    if (c.isPlayer) showBanner('Not enough stamina to strike!', '#ff8573', 2500);
    return;
  }
  c.stamina -= stamCost;
  c.pendingStrikeType = 'primary';
  c.attackWindup = 0.14;
  c.attackCooldown = 0.95;
  c.hitTargetsThisSwing = [];

  const lungeSpeed = c.diet === 'carnivore' ? 143 : 90;
  c.vx += Math.cos(c.angle) * lungeSpeed;
  c.vy += Math.sin(c.angle) * lungeSpeed;
}

function triggerSecondarySkill(c) {
  if (!c || c.hp <= 0 || c.inDen || c.isSleeping || c.stunTimer > 0 || (c.spawnProtectTimer || 0) > 0 || c.secondaryCooldown > 0 || playerDeathTimer > 0) return;
  const activeId = c.diet === 'carnivore' ? 'carn_maul'
    : c.diet === 'herbivore' ? 'herb_kick'
    : 'omni_feint';

  if (!(c.unlockedSkills || []).includes(activeId)) {
    if (c.isPlayer) showBanner(`Unlock your diet active skill in Inventory (${formatKeyCode(keybinds.openMenu)}) → Skills first!`, '#e6c24d', 3000);
    return;
  }

  if (activeId === 'carn_maul') {
    if (c.stamina < 24) return;
    c.stamina -= 24;
    c.pendingStrikeType = 'secondary';
    c.attackWindup = 0.16;
    c.secondaryCooldown = 4.0;
    c.hitTargetsThisSwing = [];
    c.vx += Math.cos(c.angle) * 173;
    c.vy += Math.sin(c.angle) * 173;
  } else if (activeId === 'herb_kick') {
    if (c.stamina < 20) return;
    c.stamina -= 20;
    c.pendingStrikeType = 'secondary';
    c.attackWindup = 0.12;
    c.secondaryCooldown = 3.5;
    c.hitTargetsThisSwing = [];
  } else if (activeId === 'omni_feint') {
    if (c.stamina < 18) return;
    c.stamina -= 18;
    c.secondaryCooldown = 3.2;
    const sidestep = c.angle + Math.PI * 0.75;
    c.vx += Math.cos(sidestep) * 218;
    c.vy += Math.sin(sidestep) * 218;
    for (let i = 0; i < creatures.length; i++) {
      const other = creatures[i];
      if (other && other.aggroTarget === c) {
        other.aggroTarget = null;
        other.stunTimer = Math.max(other.stunTimer || 0, 1.2);
      }
    }
    if (c.isPlayer && isHiddenInBrush(c)) {
      sneakActive = true;
      updateSneakBtn();
    }
    ripples.push({ x: c.x, y: c.y, r: c.radius, color: '#b388eb', alpha: 0.85 });
  }
}

function isHitProtectedByModularArmor(defender, hitAngleOnDefender, effectiveArmor) {
  if (effectiveArmor <= 0.04) return false;
  const lk = ensureCustomLook(defender);
  const pieces = lk.armorPieces;
  if (!pieces || pieces.length === 0) {
    const rearAngle = normalizeAngle(defender.angle + Math.PI);
    const angularDiff = Math.abs(normalizeAngle(hitAngleOnDefender - rearAngle));
    const armorArcHalfAngle = 1.05 + effectiveArmor * 0.85;
    return angularDiff < armorArcHalfAngle;
  }

  const pieceHalfArc = 0.48 + (effectiveArmor / Math.max(1, pieces.length)) * 0.45;
  for (let p of pieces) {
    const worldPieceAngle = normalizeAngle(defender.angle + (p.angle || 0));
    const diff = Math.abs(normalizeAngle(hitAngleOnDefender - worldPieceAngle));
    if (diff <= pieceHalfArc) return true;
  }
  return false;
}

function emitBloodSpotForCreature(c) {
  if (!c || c.hp <= 0) return;
  const hpRatio = Math.max(0, Math.min(1, c.hp / Math.max(1, c.maxHp)));
  const lowHpFactor = 1 - hpRatio;
  const spotRadius = 2.2 + lowHpFactor * 5.4;
  const backX = c.x - Math.cos(c.angle) * (c.radius * 0.55) + (Math.random() - 0.5) * 8;
  const backY = c.y - Math.sin(c.angle) * (c.radius * 0.55) + (Math.random() - 0.5) * 8;
  bloodSpots.push({
    x: backX,
    y: backY,
    r: spotRadius,
    life: 20.0,
    maxLife: 20.0
  });
  if (bloodSpots.length > 450) {
    bloodSpots.splice(0, bloodSpots.length - 450);
  }
}

function executeTimedStrikeHitbox(attacker) {
  if (typeof isCeremonyActive === 'function' && isCeremonyActive()) return;
  if (!attacker || attacker.hp <= 0 || attacker.inDen || attacker.isSleeping) return;
  if (!Array.isArray(attacker.hitTargetsThisSwing)) attacker.hitTargetsThisSwing = [];

  const isMaul = attacker.pendingStrikeType === 'secondary' && attacker.diet === 'carnivore';
  const isRearKick = attacker.pendingStrikeType === 'secondary' && attacker.diet === 'herbivore';
  const reach = attacker.radius + (isRearKick ? 38 : 28);

  const snapshot = creatures.slice();
  for (let i = 0; i < snapshot.length; i++) {
    const defender = snapshot[i];
    if (!defender || defender === attacker || defender.hp <= 0 || defender.inDen || defender.isSleeping) continue;
    if (attacker.hitTargetsThisSwing.includes(defender.id)) continue;
    if (defender.courtingPlayer || attacker.courtingPlayer) continue;
    if ((attacker.spawnProtectTimer || 0) > 0 || (defender.spawnProtectTimer || 0) > 0) {
      if (attacker.isPlayer && defender && !defender.isPlayer && (defender.spawnProtectTimer || 0) > 0 && typeof showBanner === 'function') {
        showBanner(`${defender.name} has ${Math.ceil(defender.spawnProtectTimer)}s of spawn protection remaining.`, '#e6c24d', 2000);
      }
      continue;
    }
    if (defender.isPlayer && (gracePeriodRemaining > 0 || defender.denBootProtectTimer > 0 || playerDeathTimer > 0)) continue;
    if (attacker.isPlayer && (defender.isHerdMember || defender.isFriend)) continue;
    if ((attacker.isHerdMember || attacker.isFriend) && defender.isPlayer) continue;

    const attackerElev = typeof getElevationAt === 'function' ? Math.round(getElevationAt(attacker.x, attacker.y)) : 0;
    const defenderElev = typeof getElevationAt === 'function' ? Math.round(getElevationAt(defender.x, defender.y)) : 0;
    if (attackerElev !== defenderElev) continue;

    const dx = defender.x - attacker.x;
    const dy = defender.y - attacker.y;
    const dist = Math.hypot(dx, dy);
    if (dist > reach + defender.radius) continue;

    const attackDir = Math.atan2(dy, dx);
    const relAngle = Math.abs(normalizeAngle(attacker.angle - attackDir));
    if (isRearKick) {
      if (relAngle < 1.05) continue;
    } else {
      if (relAngle > 1.25) continue;
    }

    attacker.hitTargetsThisSwing.push(defender.id);

    const hitAngleOnDefender = Math.atan2(-dy, -dx);
    const thickHideBonus = (defender.unlockedSkills || []).includes('herb_thickhide') ? 0.12 : 0;
    const effectiveArmor = Math.min(0.98, (defender.rearArmor || 0) + thickHideBonus);

    let baseDmg = (14 + attacker.radius * 0.45) * (isMaul ? 1.45 : isRearKick ? 0.85 : 1.0);
    if (attacker.diet === 'herbivore' && !isRearKick) baseDmg *= 0.72;
    if ((attacker.unlockedSkills || []).includes('carn_ambush') && (attacker.isSneaking || attacker.isHidden || attacker.isSubmerged)) {
      baseDmg *= 1.3;
      attacker.stamina = Math.min(attacker.maxStamina, attacker.stamina + 7);
    }

    const nx = dist > 0 ? dx / dist : Math.cos(attacker.angle);
    const ny = dist > 0 ? dy / dist : Math.sin(attacker.angle);

    let appliedDmg = baseDmg;
    if (!isRearKick && isHitProtectedByModularArmor(defender, hitAngleOnDefender, effectiveArmor)) {
      appliedDmg = baseDmg * (1 - effectiveArmor);
      defender.armorFlash = 0.22;
      attacker.vx = -nx * 240;
      attacker.vy = -ny * 240;
      if (defender.isPlayer && !isCeremonyActive()) {
        incrementAchievementProgress('plate_deflector', 1, defender);
      }
      if (attacker.isPlayer) showBanner('Strike deflected off armor plate!', '#e6c24d', 3000);
    } else {
      defender.hitFlash = 0.18;
      if (isMaul) defender.bleedTimer = 3.0;
      if (isRearKick) {
        defender.stunTimer = 0.9;
        defender.vx += nx * 280;
        defender.vy += ny * 280;
      } else {
        defender.vx += nx * 190;
        defender.vy += ny * 190;
      }
    }

    defender.hp = Math.max(0, defender.hp - appliedDmg);
    defender.wasHitInEncounter = true;
    defender.escapeTimer = 0;
    
    if (appliedDmg > 0 && defender.hp > 0) {
      defender.bloodTrailTimer = 20.0;
      defender.bloodDropAccum = 0.15;
      emitBloodSpotForCreature(defender);
    }

    if (!Array.isArray(defender.pursuedByIds)) defender.pursuedByIds = [];
    if (!defender.pursuedByIds.includes(attacker.id)) defender.pursuedByIds.push(attacker.id);
    if (!defender.isPlayer) defender.aggroTarget = attacker;

    if (attacker.diet === 'herbivore' && (defender.aggroTarget === attacker || (Array.isArray(attacker.pursuedByIds) && attacker.pursuedByIds.includes(defender.id)))) {
      awardCombatXp(attacker, 20, 'Defensive strike earned +20 XP!');
    }

    if (defender.hp <= 0) {
      defender.lastDamageCause = 'combat';
      dropMeatFromPrey(defender);
      awardCombatXp(attacker, 20, `Kill secured! +20 XP (${(attacker.xp || 0) + 20} XP)`);
      if (attacker.isPlayer && !isCeremonyActive()) {
        if (!attacker.inDen && !attacker.isSleeping) {
          achievementState.currentLifeKillsNoRest = (achievementState.currentLifeKillsNoRest || 0) + 1;
          setAchievementProgress('apex_streak', achievementState.currentLifeKillsNoRest, attacker);
        }
        if (!attacker.inDen) {
          achievementState.currentCreatureKills = (achievementState.currentCreatureKills || 0) + 1;
          setAchievementProgress('unbroken_reign', achievementState.currentCreatureKills, attacker);
        }
        if (achievementState.reachedPlus4ThisLife && Math.round(getElevationAt(attacker.x, attacker.y)) === -4) {
          setAchievementProgress('summit_to_trench', 1, attacker);
        }
      }
      if (defender.isPlayer) {
        beginPlayerDeathSequence(defender, 'combat');
      }
    }
  }
}

function beginPlayerDeathSequence(player, cause) {
  if (!player || playerDeathTimer > 0) return;
  achievementState.currentLifeKillsNoRest = 0;
  achievementState.currentCreatureKills = 0;
  achievementState.currentCreatureMaxXp = 0;
  achievementState.reachedPlus4ThisLife = false;
  achievementState.droughtsCompletedThisLife = 0;
  achievementState.dugMinus4TilesThisLife = [];
  saveAchievementState();

  const line = pickDeathLine(cause || player.lastDamageCause || 'general');
  pendingDeathCause = cause || player.lastDamageCause || 'general';
  playerDeathTimer = 10.0;
  player.hp = 0;
  player.vx = 0;
  player.vy = 0;
  clearMovementInputs();

  player.xp = 0;
  player.skillPoints = 0;
  player.unlockedSkills = [];
  upgradePoints = 0;
  resetProgressionClock();
  updateBadges();
  rebuildBottomHotbar();

  const overlay = document.getElementById('deathOverlayBanner');
  document.getElementById('deathQuoteText').textContent = line;
  document.getElementById('deathTimerText').textContent = `Respawning in ${playerDeathTimer.toFixed(1)}s...`;
  overlay.style.display = 'block';
}

function completePlayerDeathRespawn(player) {
  playerDeathTimer = 0;
  document.getElementById('deathOverlayBanner').style.display = 'none';

  const respawnDen = dens.find(d => !isDenOccupied(d, player)) || null;
  const fresh = createCreatureFromArch(currentPlayerArch, mapData.spawn.x, mapData.spawn.y, true);
  fresh.ownerAccount = player.ownerAccount;
  fresh.xp = 0;
  fresh.skillPoints = 0;
  fresh.unlockedSkills = [];
  upgradePoints = 0;
  resetProgressionClock();

  if (respawnDen) {
    fresh.inDen = true;
    fresh.activeDen = respawnDen;
    fresh.x = respawnDen.x;
    fresh.y = respawnDen.y;
    creatures[0] = fresh;
    clearAllPredatorAggro(fresh);
  } else {
    if (typeof getMatchedSpawnPoint === 'function') {
      const fIsAqua = fresh.habitat === 'water' || (fresh.aquatic || 0) >= 0.65;
      const sp = getMatchedSpawnPoint(fIsAqua);
      if (sp) { fresh.x = sp.x; fresh.y = sp.y; }
    }
    creatures[0] = fresh;
  }

  updateBadges();
  rebuildBottomHotbar();
  showBanner('Respawned. All previous XP and points for that creature were lost.', '#ff8573', 4000);
}

// --- 2D TAIL, FEET, WATER WAKE RIPPLES, FINS, MODULAR ARMOR & CUSTOM STAT BARS ---
function isCreatureOnWaterTile(c, isPreview = false) {
  if (isPreview || !c || typeof getEffectiveBiomeAt !== 'function') return false;
  return getEffectiveBiomeAt(c.x, c.y) === 2;
}

function drawCreatureTail2D(c, rx, ry, strokeCol, isPreview = false) {
  const lk = ensureCustomLook(c);
  const tailCfg = lk.tail;
  const wScale = tailCfg.width || 1.0;
  const lScale = tailCfg.length || 1.0;
  const speedMag = Math.hypot(c.vx || 0, c.vy || 0);
  const sway = tailCfg.animated
    ? Math.sin(performance.now() * 0.008) * ((speedMag > 15 || isPreview) ? 3.5 : 0.9)
    : 0;

  const shiftX = (tailCfg.offsetX || 0) * rx;
  const shiftY = (tailCfg.offsetY || 0) * ry;
  const baseAng = tailCfg.angle || 0;

  const rootX = -rx * 0.78;
  const tipX = -rx * (1.28 * lScale);
  const halfW = ry * 0.34 * wScale;

  ctx.save();
  ctx.translate(rootX + shiftX, shiftY);
  ctx.rotate(baseAng);
  ctx.translate(-rootX, 0);

  ctx.fillStyle = tailCfg.color || darkenHex(lk.fillColor || strokeCol, 0.75);
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 2;

  if (tailCfg.shape === 'fluke') {
    ctx.beginPath();
    ctx.moveTo(rootX, -halfW * 0.35);
    ctx.lineTo(tipX, -halfW * 1.35 + sway);
    ctx.lineTo(tipX + rx * 0.14 * lScale, sway);
    ctx.lineTo(tipX, halfW * 1.35 + sway);
    ctx.lineTo(rootX, halfW * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (tailCfg.shape === 'forked') {
    ctx.beginPath();
    ctx.moveTo(rootX, -halfW * 0.45);
    ctx.lineTo(tipX, -halfW * 1.15 + sway);
    ctx.lineTo(tipX + rx * 0.22 * lScale, sway);
    ctx.lineTo(tipX, halfW * 1.15 + sway);
    ctx.lineTo(rootX, halfW * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (tailCfg.shape === 'rounded') {
    ctx.beginPath();
    ctx.moveTo(rootX, -halfW * 0.65);
    ctx.quadraticCurveTo(tipX, -halfW * 0.85 + sway, tipX, sway);
    ctx.quadraticCurveTo(tipX, halfW * 0.85 + sway, rootX, halfW * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(rootX, -halfW * 0.7);
    ctx.lineTo(tipX, sway);
    ctx.lineTo(rootX, halfW * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawWaterDirectionalRipples2D(c, rx, ry) {
  const speedMag = Math.hypot(c.vx || 0, c.vy || 0);
  const pulse = (performance.now() * 0.0045) % 1;
  const wakeScale = speedMag > 10 ? Math.min(1.85, 0.75 + speedMag / 220) : 0.55;

  ctx.save();
  ctx.strokeStyle = 'rgba(138, 214, 255, 0.58)';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';

  for (let side of [-1, 1]) {
    const spread = (0.35 + pulse * 0.45) * wakeScale;
    const trailDist = rx * (0.95 + pulse * 0.85 * wakeScale);
    const sideReach = ry * (1.05 + pulse * 0.65 * wakeScale);

    ctx.beginPath();
    ctx.moveTo(rx * 0.15, side * ry * 0.85);
    ctx.quadraticCurveTo(
      -rx * 0.35,
      side * sideReach,
      -trailDist,
      side * (ry * 0.45 + pulse * 8 * wakeScale)
    );
    ctx.stroke();

    if (speedMag > 15) {
      ctx.globalAlpha = Math.max(0.15, 0.65 * (1 - pulse));
      ctx.beginPath();
      ctx.moveTo(-rx * 0.45 - pulse * 8, side * (ry * 0.5 + spread * 6));
      ctx.lineTo(-trailDist - 8, side * (ry * 0.25 + spread * 10));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

function drawCreatureFeet2D(c, rx, ry, strokeCol, isPreview = false) {
  const lk = ensureCustomLook(c);
  if (!lk.feetEnabled) return;

  if (isCreatureOnWaterTile(c, isPreview)) {
    drawWaterDirectionalRipples2D(c, rx, ry);
    return;
  }

  const footSize = Math.min(c.radius * 0.25, c.radius * (lk.feetScale || 0.18));
  if (footSize < 1.5) return;

  const phase = c.walkPhase || 0;
  const speedMag = Math.hypot(c.vx || 0, c.vy || 0);
  const activeMove = speedMag > 8 ? 1 : 0;
  const strideAmp = footSize * 0.85 * activeMove;
  const reachY = ry * (lk.feetReach || 0.88);
  const foreShift = rx * (lk.feetForeOffset || 0);
  const hindShift = rx * (lk.feetHindOffset || 0);

  const pairs = [
    { baseX: rx * 0.44 + foreShift, swing: Math.sin(phase) * strideAmp },
    { baseX: -rx * 0.42 + hindShift, swing: Math.sin(phase + Math.PI) * strideAmp }
  ];

  ctx.save();
  ctx.fillStyle = lk.feetColor || darkenHex(lk.fillColor || '#1b1d21', 0.78);
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 1.6;

  for (let p of pairs) {
    for (let side of [-1, 1]) {
      const stepOffset = side === 1 ? p.swing : -p.swing;
      const fx = p.baseX + stepOffset;
      const fy = side * reachY;

      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(side * 0.22);

      if (lk.feetShape === 'hooves') {
        ctx.beginPath();
        ctx.roundRect(-footSize * 0.7, -footSize * 0.55, footSize * 1.4, footSize * 1.1, 2);
        ctx.fill();
        ctx.stroke();
      } else if (lk.feetShape === 'claws') {
        ctx.beginPath();
        ctx.moveTo(footSize * 1.15, 0);
        ctx.lineTo(-footSize * 0.65, -footSize * 0.65);
        ctx.lineTo(-footSize * 0.35, 0);
        ctx.lineTo(-footSize * 0.65, footSize * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(0, 0, footSize * 0.9, footSize * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawBarChevrons2D(cfg, level, rx, ry, isOutside, halfLen, cx, cy, axisX, axisY) {
  if (!level || level <= 0) return;
  const count = Math.min(6, level);
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const wingSpan = 4.2;
  const wingSweep = 3.2;

  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    let bx, by, fwdX, fwdY;
    if (cfg.style === 'contour') {
      const ang = cfg.angle ?? 0;
      const radScale = cfg.scale ?? (isOutside ? 1.18 : 0.72);
      const spanAngle = 0.72;
      const a = ang - spanAngle * 0.5 + spanAngle * t;
      bx = Math.cos(a) * rx * radScale;
      by = Math.sin(a) * ry * radScale;
      fwdX = -Math.sin(a);
      fwdY = Math.cos(a);
    } else {
      const distAlong = -halfLen + halfLen * 2 * t;
      bx = cx + axisX * distAlong;
      by = cy + axisY * distAlong;
      fwdX = axisX;
      fwdY = axisY;
    }

    const perpX = -fwdY;
    const perpY = fwdX;
    const tipX = bx + fwdX * (wingSweep * 0.55);
    const tipY = by + fwdY * (wingSweep * 0.55);
    const leftWingX = bx - fwdX * (wingSweep * 0.55) + perpX * wingSpan;
    const leftWingY = by - fwdY * (wingSweep * 0.55) + perpY * wingSpan;
    const rightWingX = bx - fwdX * (wingSweep * 0.55) - perpX * wingSpan;
    const rightWingY = by - fwdY * (wingSweep * 0.55) - perpY * wingSpan;

    ctx.beginPath();
    ctx.moveTo(leftWingX, leftWingY);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(rightWingX, rightWingY);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSingleStatBar2D(c, cfg, ratio, color, rx, ry, chevronLevel = 0, isPreview = false) {
  if (!cfg) return;
  const clamped = Math.max(0, Math.min(1, ratio || 0));
  const ang = cfg.angle ?? 0;
  const isOutside = cfg.placement === 'outside';

  const halfLen = rx * 0.58;
  const cx = (cfg.offsetX ?? 0) * rx;
  const cy = (cfg.offsetY ?? 0) * ry;
  const axisX = Math.cos(ang);
  const axisY = Math.sin(ang);

  ctx.save();
  if (isPreview) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 4.0;
    ctx.lineCap = 'round';
    if (cfg.style === 'contour') {
      const spanAngle = 0.72;
      const radScale = cfg.scale ?? (isOutside ? 1.18 : 0.72);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * radScale, ry * radScale, 0, ang - spanAngle * 0.5, ang + spanAngle * 0.5);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(cx - axisX * halfLen, cy - axisY * halfLen);
      ctx.lineTo(cx + axisX * halfLen, cy + axisY * halfLen);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';

  if (cfg.style === 'contour') {
    const spanAngle = 0.72;
    const radScale = cfg.scale ?? (isOutside ? 1.18 : 0.72);
    const startA = ang - spanAngle * 0.5;
    const endA = startA + spanAngle * clamped;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * radScale, ry * radScale, 0, startA, endA);
    ctx.stroke();
  } else {
    const x0 = cx - axisX * halfLen;
    const y0 = cy - axisY * halfLen;
    const x1 = x0 + axisX * (halfLen * 2 * clamped);
    const y1 = y0 + axisY * (halfLen * 2 * clamped);

    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  drawBarChevrons2D(cfg, chevronLevel, rx, ry, isOutside, halfLen, cx, cy, axisX, axisY);
  ctx.restore();
}

function drawModularArmor2D(c, rx, ry) {
  const lk = ensureCustomLook(c);
  const thickHideBonus = (c.unlockedSkills || []).includes('herb_thickhide') ? 0.12 : 0;
  const effectiveArmor = Math.min(0.98, (c.rearArmor || 0) + thickHideBonus);
  if (effectiveArmor <= 0.04) return;

  const pieces = lk.armorPieces;
  const armorCol = c.armorFlash > 0 ? '#ffdd44' : '#aeb7c4';

  if (!pieces || pieces.length === 0) {
    const spread = 0.55 + effectiveArmor * 1.15;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx + 3, ry + 3, 0, Math.PI - spread, Math.PI + spread);
    ctx.strokeStyle = armorCol;
    ctx.lineWidth = 2.5 + effectiveArmor * 3.5;
    ctx.lineCap = 'round';
    ctx.stroke();
    return;
  }

  for (let p of pieces) {
    const ang = p.angle || 0;
    const radShift = (p.radialOffset || 0) * Math.max(rx, ry);
    const wScale = p.width || 1.0;
    const lScale = p.length || 1.0;
    const px = Math.cos(ang) * (rx + 2 + radShift);
    const py = Math.sin(ang) * (ry + 2 + radShift);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.fillStyle = p.color || darkenHex('#aeb7c4', 0.55);
    ctx.strokeStyle = armorCol;
    ctx.lineWidth = 2;

    if (p.shape === 'horn') {
      const len = (10 + c.radius * 0.28) * lScale;
      const wid = (3.2 + c.radius * 0.08) * wScale;
      ctx.beginPath();
      ctx.moveTo(len, 0);
      ctx.lineTo(-2, -wid);
      ctx.lineTo(-2, wid);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.shape === 'spike') {
      const len = (7 + c.radius * 0.2) * lScale;
      const wid = (5.5 + c.radius * 0.14) * wScale;
      ctx.beginPath();
      ctx.moveTo(len, 0);
      ctx.lineTo(-2, -wid);
      ctx.lineTo(0, 0);
      ctx.lineTo(-2, wid);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.shape === 'stud') {
      const rad = (4 + c.radius * 0.1) * Math.max(wScale, lScale);
      ctx.beginPath();
      ctx.arc(1, 0, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      const span = 0.34 * wScale;
      ctx.beginPath();
      ctx.arc(-rx * 0.4, 0, rx * 0.48 * lScale, -span, span);
      ctx.lineWidth = 3.2 * lScale;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawCreature2D(c, isPreview = false) {
  const isGroupFriend = !isPreview && Boolean(playerGroupId && c.isFriend);
  if (!isPreview && !c.isPlayer && c.isHidden && !isGroupFriend) return;

  const lk = ensureCustomLook(c);
  const massLv = getMassChevronLevel(c);
  const waterLv = getWaterChevronLevel(c);
  const stamLv = getStaminaChevronLevel(c);

  if (!isPreview && selectedTarget === c) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius + 11, 0, Math.PI * 2);
    ctx.strokeStyle = '#e6c24d';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }

  if (!isPreview && (isGroupFriend || c.isHerdMember)) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius + 12, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(111, 209, 153, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(111, 209, 153, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  if (!isPreview && c.isPlayer && (c.isHidden || c.isSleeping || c.isSneaking || playerDeathTimer > 0)) {
    ctx.globalAlpha = playerDeathTimer > 0 ? 0.3 : (c.isSneaking && !c.isHidden ? 0.72 : 0.5);
  } else if (!isPreview && isGroupFriend && c.isHidden) {
    ctx.globalAlpha = 0.65;
  }

  if (!isPreview && (c.attackWindup > 0 || c.attackActive > 0)) {
    const isRear = c.pendingStrikeType === 'secondary' && c.diet === 'herbivore';
    const arcCenter = isRear ? c.angle + Math.PI : c.angle;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius + 24, arcCenter - 0.95, arcCenter + 0.95);
    ctx.strokeStyle = c.attackActive > 0 ? '#ff5c5c' : '#f5d142';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  ctx.translate(c.x, c.y);
  ctx.rotate(c.angle);

  const { pts, rx, ry } = getCreatureHullVertices(c, c.radius);
  const strokeCol = c.hitFlash > 0 ? '#ffffff' : dietColor(c.diet);
  const bodyStrokeW = 2.4 + massLv * 0.45;

  drawCreatureFeet2D(c, rx, ry, strokeCol, isPreview);
  drawCreatureTail2D(c, rx, ry, strokeCol, isPreview);

  if (c.aquatic > 0.15) {
    const unlockedFins = getUnlockedFinSlotCount(c);
    const activeFins = lk.finPairs.slice(0, Math.max(1, unlockedFins));
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2;

    for (let idx = 0; idx < activeFins.length; idx++) {
      const fp = activeFins[idx];
      const baseX = rx * (fp.posX ?? 0.12);
      const rootSpread = ry * (fp.spreadY ?? 0.65);
      const tiltAng = fp.angle || 0;
      const finReach = ry * (0.92 + c.aquatic * 0.45) * (fp.length || 1.0);
      const finSpanX = rx * 0.36 * (fp.width || 1.0);
      const finWave = fp.animated
        ? Math.sin(performance.now() * 0.007 + idx * 1.3) * (Math.hypot(c.vx || 0, c.vy || 0) > 15 || isPreview ? 3.2 : 1.0)
        : 0;

      ctx.fillStyle = fp.color || darkenHex(lk.fillColor || strokeCol, 0.7);
      for (let side of [-1, 1]) {
        ctx.save();
        ctx.translate(baseX, side * rootSpread);
        ctx.rotate(side * tiltAng);
        ctx.beginPath();
        ctx.moveTo(finSpanX * 0.5, 0);
        ctx.lineTo(-finSpanX * 0.5 + finWave, side * (finReach - rootSpread * 0.45));
        ctx.lineTo(-finSpanX, -side * ry * 0.08);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  if (hasTotalPackageAura(c)) {
    const pulse = 0.78 + 0.22 * Math.sin(performance.now() * 0.006);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 1.42, ry * 1.42, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 215, 77, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 215, 77, 0.16)';
    ctx.fill();
    ctx.restore();
  } else if (hasApexDietAura(c)) {
    const auraHex = getDietAuraColor(c);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 1.32, ry * 1.32, 0, 0, Math.PI * 2);
    ctx.strokeStyle = auraHex;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = auraHex;
    ctx.fill();
    ctx.restore();
  }

  ctx.beginPath();
  pts.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  const elevFactor = (!isPreview && typeof getCreatureElevationLightFactor === 'function')
    ? getCreatureElevationLightFactor(c)
    : 1.0;
  const rawHull = lk.fillColor || '#1b1d21';
  ctx.fillStyle = elevFactor < 1.0 ? darkenHex(rawHull, elevFactor) : rawHull;
  ctx.fill();

  if (lk.patternStyle && lk.patternStyle !== 'none') {
    ctx.save();
    ctx.clip();
    const patCol = elevFactor < 1.0 ? darkenHex(lk.patternColor || '#2c323c', elevFactor) : (lk.patternColor || '#2c323c');
    ctx.fillStyle = patCol;
    ctx.strokeStyle = patCol;
    if (lk.patternStyle === 'spine') {
      ctx.lineWidth = Math.max(2, ry * 0.22);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rx * 0.62, 0);
      ctx.lineTo(-rx * 0.68, 0);
      ctx.stroke();
    } else if (lk.patternStyle === 'stripes') {
      ctx.lineWidth = Math.max(1.8, rx * 0.11);
      for (let sx of [-rx * 0.36, 0, rx * 0.34]) {
        ctx.beginPath();
        ctx.moveTo(sx, -ry * 0.78);
        ctx.lineTo(sx - rx * 0.08, ry * 0.78);
        ctx.stroke();
      }
    } else if (lk.patternStyle === 'spots') {
      const spotOffsets = [
        { x: rx * 0.25, y: -ry * 0.32, r: ry * 0.16 },
        { x: rx * 0.25, y: ry * 0.32, r: ry * 0.16 },
        { x: -rx * 0.18, y: -ry * 0.36, r: ry * 0.18 },
        { x: -rx * 0.18, y: ry * 0.36, r: ry * 0.18 },
        { x: -rx * 0.48, y: 0, r: ry * 0.15 }
      ];
      for (let sp of spotOffsets) {
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, Math.max(1.5, sp.r), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  ctx.lineWidth = bodyStrokeW;
  ctx.strokeStyle = elevFactor < 1.0 ? darkenHex(strokeCol, Math.max(0.45, elevFactor)) : strokeCol;
  ctx.stroke();

  if (c.lineageMark === 'crest') {
    ctx.beginPath();
    ctx.moveTo(rx * 0.55, 0);
    ctx.lineTo(-rx * 0.65, 0);
    ctx.strokeStyle = darkenHex(strokeCol, 0.65);
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  drawModularArmor2D(c, rx, ry);

  drawSingleStatBar2D(c, lk.bars.hp, c.hp / c.maxHp, '#ff5c5c', rx, ry, massLv, isPreview);
  drawSingleStatBar2D(c, lk.bars.water, (c.water || 0) / (c.maxWater || 100), '#4dd2ff', rx, ry, waterLv, isPreview);
  drawSingleStatBar2D(c, lk.bars.stamina, c.stamina / c.maxStamina, '#f5d142', rx, ry, stamLv, isPreview);

  ctx.restore();

  if (!isPreview && c.emote && c.emoteTimer > 0) {
    drawEmoteBubble(c.x, c.y - c.radius - 18, c.emote);
  }
}

function drawCreature25D(c, sx, sy, s, relAngle) {
  const isGroupFriend = Boolean(playerGroupId && c.isFriend);
  if (!c.isPlayer && c.isHidden && !isGroupFriend) return;

  const lk = ensureCustomLook(c);

  ctx.save();
  if (c.isPlayer && (c.isHidden || c.isSleeping || c.isSneaking || playerDeathTimer > 0)) {
    ctx.globalAlpha = playerDeathTimer > 0 ? 0.3 : (c.isSneaking && !c.isHidden ? 0.72 : 0.5);
  } else if (isGroupFriend) {
    ctx.globalAlpha = c.isHidden ? 0.65 : 0.92;
  }

  const denScale = c.inDen ? 0.72 : 1.0;
  const baseR = c.radius * s * 1.18 * denScale;
  const { pts, rx, ry } = getCreatureHullVertices(c, baseR);
  const tilt = 0.48;
  const bodyH = c.inDen ? Math.max(3, baseR * 0.35) : Math.max(6, baseR * 0.68);
  const strokeCol = isGroupFriend ? '#6fd199' : (c.hitFlash > 0 ? '#ffffff' : dietColor(c.diet));
  const flankCol = darkenHex(strokeCol, 0.52);

  if (isGroupFriend) {
    ctx.strokeStyle = 'rgba(111, 209, 153, 0.75)';
    ctx.lineWidth = Math.max(1.5, 2.5 * s);
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx * 1.28, ry * 1.28 * tilt, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (selectedTarget === c) {
    ctx.strokeStyle = '#e6c24d';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx * 1.32, ry * 1.32 * tilt, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const cosA = Math.cos(relAngle);
  const sinA = Math.sin(relAngle);

  function projVertex(lx, ly, liftY = 0) {
    const rotX = lx * cosA - ly * sinA;
    const rotY = lx * sinA + ly * cosA;
    return {
      x: sx + rotX,
      y: sy + rotY * tilt - liftY
    };
  }

  const baseVerts = pts.map(p => projVertex(p.x, p.y, 0));
  const topVerts = pts.map(p => projVertex(p.x, p.y, bodyH));

  if (!c.inDen) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    baseVerts.forEach((v, idx) => {
      if (idx === 0) ctx.moveTo(v.x, v.y + 3 * s);
      else ctx.lineTo(v.x, v.y + 3 * s);
    });
    ctx.closePath();
    ctx.fill();
  }

  if (c.aquatic > 0.15) {
    const finSpan = ry * (0.95 + c.aquatic * 0.55);
    const fL1 = projVertex(rx * 0.2, -ry * 0.65, bodyH * 0.35);
    const fL2 = projVertex(-rx * 0.35, -finSpan, bodyH * 0.15);
    const fL3 = projVertex(-rx * 0.45, -ry * 0.6, bodyH * 0.35);

    const fR1 = projVertex(rx * 0.2, ry * 0.65, bodyH * 0.35);
    const fR2 = projVertex(-rx * 0.35, finSpan, bodyH * 0.15);
    const fR3 = projVertex(-rx * 0.45, ry * 0.6, bodyH * 0.35);

    ctx.fillStyle = flankCol;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = Math.max(1.2, 1.8 * s);
    for (let tri of [[fL1, fL2, fL3], [fR1, fR2, fR3]]) {
      ctx.beginPath();
      ctx.moveTo(tri[0].x, tri[0].y);
      ctx.lineTo(tri[1].x, tri[1].y);
      ctx.lineTo(tri[2].x, tri[2].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  for (let i = 0; i < pts.length; i++) {
    const next = (i + 1) % pts.length;
    const b1 = baseVerts[i];
    const b2 = baseVerts[next];
    const t1 = topVerts[i];
    const t2 = topVerts[next];

    ctx.beginPath();
    ctx.moveTo(b1.x, b1.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.lineTo(t2.x, t2.y);
    ctx.lineTo(t1.x, t1.y);
    ctx.closePath();
    ctx.fillStyle = darkenHex(lk.fillColor || '#15181c', 0.8);
    ctx.fill();
    ctx.strokeStyle = flankCol;
    ctx.lineWidth = Math.max(1, 1.3 * s);
    ctx.stroke();
  }

  ctx.beginPath();
  topVerts.forEach((v, idx) => {
    if (idx === 0) ctx.moveTo(v.x, v.y);
    else ctx.lineTo(v.x, v.y);
  });
  ctx.closePath();
  ctx.fillStyle = lk.fillColor || '#21252b';
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, 2.4 * s);
  ctx.strokeStyle = strokeCol;
  ctx.stroke();

  if (c.rearArmor > 0.04) {
    const armorSegs = 8;
    const spread = 0.55 + c.rearArmor * 1.15;
    const startA = Math.PI - spread;
    const endA = Math.PI + spread;
    const arRx = rx + 3 * s;
    const arRy = ry + 3 * s;
    const armorH = bodyH * 1.12;
    const armorCol = c.armorFlash > 0 ? '#ffdd44' : '#a8b2bf';

    ctx.beginPath();
    for (let i = 0; i <= armorSegs; i++) {
      const a = startA + (i / armorSegs) * (endA - startA);
      const p = projVertex(Math.cos(a) * arRx, Math.sin(a) * arRy, armorH);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    for (let i = armorSegs; i >= 0; i--) {
      const a = startA + (i / armorSegs) * (endA - startA);
      const p = projVertex(Math.cos(a) * arRx, Math.sin(a) * arRy, bodyH * 0.25);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.fillStyle = armorCol;
    ctx.fill();
  }

  const tailX = -rx * 0.56;
  const span = rx * 1.32;
  const hpRatio = c.hp / c.maxHp;
  const waterRatio = (c.water || 0) / (c.maxWater || 100);
  const stamRatio = c.stamina / c.maxStamina;

  const hpStart = projVertex(tailX, -ry * 0.28, bodyH + 1);
  const hpEnd = projVertex(tailX + span * hpRatio, -ry * 0.16, bodyH + 1);
  ctx.beginPath();
  ctx.moveTo(hpStart.x, hpStart.y);
  ctx.lineTo(hpEnd.x, hpEnd.y);
  ctx.strokeStyle = '#ff5c5c';
  ctx.lineWidth = Math.max(1.5, 2.2 * s);
  ctx.lineCap = 'round';
  ctx.stroke();

  if (c.isPlayer) {
    const waStart = projVertex(tailX, 0, bodyH + 1);
    const waEnd = projVertex(tailX + span * waterRatio, 0, bodyH + 1);
    ctx.beginPath();
    ctx.moveTo(waStart.x, waStart.y);
    ctx.lineTo(waEnd.x, waEnd.y);
    ctx.strokeStyle = '#4dd2ff';
    ctx.lineWidth = Math.max(1.5, 2.2 * s);
    ctx.lineCap = 'round';
    ctx.stroke();

    const stStart = projVertex(tailX, ry * 0.28, bodyH + 1);
    const stEnd = projVertex(tailX + span * stamRatio, ry * 0.16, bodyH + 1);
    ctx.beginPath();
    ctx.moveTo(stStart.x, stStart.y);
    ctx.lineTo(stEnd.x, stEnd.y);
    ctx.strokeStyle = '#f5d142';
    ctx.lineWidth = Math.max(1.5, 2.2 * s);
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  ctx.restore();

  if (c.emote && c.emoteTimer > 0) {
    drawEmoteBubble(sx, sy - bodyH - 18 * s, c.emote);
  }
}

function drawEmoteBubble(bx, by, sym) {
  ctx.save();
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(20, 23, 28, 0.88)';
  ctx.beginPath();
  ctx.arc(bx, by, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = sym === '✔️' ? '#6fd199' : (sym === '✖️' ? '#ff6b6b' : '#e6c24d');
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.fillText(sym, bx, by + 1);
  ctx.restore();
}
