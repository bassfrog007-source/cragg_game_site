const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let W, H;
function resize() {
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// --- POINTY-TOP HEXAGONAL CONTINENTAL WORLD DATA ---
const HEX_R = 92;
const HEX_W = Math.sqrt(3) * HEX_R;
const HEX_H = 2 * HEX_R;
const HEX_ROW_STEP = 1.5 * HEX_R;
const TILE_SIZE = Math.round(HEX_W);
const GRID_COLS = 76;
const GRID_ROWS = 80;
const HEX_COUNT = GRID_COLS * GRID_ROWS;
const WORLD_W = Math.round((GRID_COLS + 0.5) * HEX_W);
const WORLD_H = Math.round((GRID_ROWS - 1) * HEX_ROW_STEP + HEX_H);
const TILE_ENERGY_CAP = 100;

// Biomes: 0 = Grassland, 1 = Jungle, 2 = River/Water, 3 = Mountain, 4 = Dried Riverbed
const BIOME_COLORS = ['#2d4739', '#1c3627', '#224b6e', '#4b4f56', '#59422b'];
const BIOME_RGB_CACHE = BIOME_COLORS.map((hex) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
});
const DROUGHT_RGB = [0x9e, 0x83, 0x56];
const RIVERBED_RGB = [0x59, 0x42, 0x2b];

const ASSET_BASE_PATH = './asset_tiles';

// Matches uploaded terrain assets (grass.gif and jungle.gif alongside png tiles)
const CUSTOM_TERRAIN_URLS = {
  grass: `${ASSET_BASE_PATH}/grass.gif`,
  jungle: `${ASSET_BASE_PATH}/jungle.gif`,
  mountain: `${ASSET_BASE_PATH}/mountain.png`,
  dirt: `${ASSET_BASE_PATH}/dirt.png`,
  water: `${ASSET_BASE_PATH}/water.png`
};

const CUSTOM_TREE_URLS = {
  grass_tree: `${ASSET_BASE_PATH}/grass_tree.png`,
  jungle_tree: `${ASSET_BASE_PATH}/jungle_tree.png`
};

const terrainSprites = {};
const treeSprites = {};

const TALLGRASS_SPRITE_URL = `${ASSET_BASE_PATH}/tallgrass.png`;
const tallgrassSprite = new Image();
tallgrassSprite.addEventListener('load', () => stripSolidBlackBackground(tallgrassSprite));
tallgrassSprite.src = TALLGRASS_SPRITE_URL;

const BOULDER_SPRITE_URL = `${ASSET_BASE_PATH}/boulder.png`;
const boulderSprite = new Image();
boulderSprite.addEventListener('load', () => stripSolidBlackBackground(boulderSprite));
boulderSprite.src = BOULDER_SPRITE_URL;

const MAP_FOG_URL = `${ASSET_BASE_PATH}/map_fog.png`;
const mapFogSprite = new Image();
mapFogSprite.src = MAP_FOG_URL;

function stripSolidBlackBackground(img) {
  if (!img || !img.complete || !img.naturalWidth || !img.naturalHeight) return img;
  if (img._blackStrippedCanvas) return img._blackStrippedCanvas;
  try {
    const off = document.createElement('canvas');
    off.width = img.naturalWidth;
    off.height = img.naturalHeight;
    const octx = off.getContext('2d');
    if (!octx) return img;
    octx.drawImage(img, 0, 0);
    const imgData = octx.getImageData(0, 0, off.width, off.height);
    const data = imgData.data;
    const w = off.width;
    const h = off.height;
    const visited = new Uint8Array(w * h);
    const queue = [];

    const pixelLuminance = (pIdx) => {
      const i = pIdx * 4;
      const a = data[i + 3];
      if (a === 0) return -1;
      return Math.max(data[i], data[i + 1], data[i + 2]);
    };

    const isBgCandidate = (pIdx) => {
      const lum = pixelLuminance(pIdx);
      return lum < 0 || lum <= 48;
    };

    for (let x = 0; x < w; x++) {
      queue.push(x);
      queue.push((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      queue.push(y * w);
      queue.push(y * w + (w - 1));
    }

    let head = 0;
    while (head < queue.length) {
      const pIdx = queue[head++];
      if (pIdx < 0 || pIdx >= w * h || visited[pIdx]) continue;
      visited[pIdx] = 1;
      if (!isBgCandidate(pIdx)) continue;
      const di = pIdx * 4;
      const lum = Math.max(data[di], data[di + 1], data[di + 2]);
      if (lum <= 28) {
        data[di + 3] = 0;
      } else {
        const t = (lum - 28) / 20;
        data[di + 3] = Math.round(data[di + 3] * Math.max(0, Math.min(1, t)));
      }
      const px = pIdx % w;
      const py = (pIdx - px) / w;
      if (px > 0) queue.push(pIdx - 1);
      if (px < w - 1) queue.push(pIdx + 1);
      if (py > 0) queue.push(pIdx - w);
      if (py < h - 1) queue.push(pIdx + w);
    }

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const pIdx = y * w + x;
        const di = pIdx * 4;
        if (data[di + 3] === 0) continue;
        const lum = Math.max(data[di], data[di + 1], data[di + 2]);
        if (lum > 42) continue;
        let touchesTransparent = false;
        if (x > 0 && data[di - 4 + 3] === 0) touchesTransparent = true;
        else if (x < w - 1 && data[di + 4 + 3] === 0) touchesTransparent = true;
        else if (y > 0 && data[di - w * 4 + 3] === 0) touchesTransparent = true;
        else if (y < h - 1 && data[di + w * 4 + 3] === 0) touchesTransparent = true;
        if (touchesTransparent) {
          data[di + 3] = 0;
        }
      }
    }

    octx.putImageData(imgData, 0, 0);
    img._blackStrippedCanvas = off;
    return off;
  } catch {
    return img;
  }
}

function getCleanAssetDrawable(img) {
  if (!img || !img.complete || !img.naturalWidth || !img.naturalHeight) return null;
  if (img._blackStrippedCanvas) return img._blackStrippedCanvas;
  return stripSolidBlackBackground(img);
}

for (const [k, url] of Object.entries(CUSTOM_TERRAIN_URLS)) {
  const img = new Image();
  img.src = url;
  terrainSprites[k] = img;
}
for (const [k, url] of Object.entries(CUSTOM_TREE_URLS)) {
  const img = new Image();
  img.addEventListener('load', () => stripSolidBlackBackground(img));
  img.src = url;
  treeSprites[k] = img;
}

const BIOME_NAMES = ['grassland', 'jungle', 'river', 'mountain'];
const FOG_COLOR = '#7a828c';

function hash2D(x, y) {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function getHexCenter(c, r) {
  const cc = Math.max(0, Math.min(GRID_COLS - 1, Math.round(c)));
  const rr = Math.max(0, Math.min(GRID_ROWS - 1, Math.round(r)));
  const xOff = (rr & 1) ? HEX_W * 0.5 : 0;
  return {
    x: cc * HEX_W + HEX_W * 0.5 + xOff,
    y: rr * HEX_ROW_STEP + HEX_R
  };
}

function worldToHex(x, y) {
  const sx = Number.isFinite(x) ? x : WORLD_W * 0.5;
  const sy = Number.isFinite(y) ? y : WORLD_H * 0.5;
  const rApprox = (sy - HEX_R) / HEX_ROW_STEP;
  const rMin = Math.max(0, Math.floor(rApprox) - 1);
  const rMax = Math.min(GRID_ROWS - 1, Math.ceil(rApprox) + 1);

  let bestC = Math.max(0, Math.min(GRID_COLS - 1, Math.round((sx - HEX_W * 0.5) / HEX_W)));
  let bestR = Math.max(0, Math.min(GRID_ROWS - 1, Math.round(rApprox)));
  let bestD2 = Infinity;

  for (let r = rMin; r <= rMax; r++) {
    const xOff = (r & 1) ? HEX_W * 0.5 : 0;
    const cApprox = (sx - HEX_W * 0.5 - xOff) / HEX_W;
    const cMin = Math.max(0, Math.floor(cApprox) - 1);
    const cMax = Math.min(GRID_COLS - 1, Math.ceil(cApprox) + 1);
    for (let c = cMin; c <= cMax; c++) {
      const center = getHexCenter(c, r);
      const dx = sx - center.x;
      const dy = sy - center.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestC = c;
        bestR = r;
      }
    }
  }
  return { c: bestC, r: bestR };
}

function getHexIndexAt(x, y) {
  const { c, r } = worldToHex(x, y);
  return r * GRID_COLS + c;
}

const EVEN_R_HEX_DIRS = [
  { dc: +1, dr: 0, v0: 1, v1: 2 },
  { dc: 0, dr: -1, v0: 0, v1: 1 },
  { dc: -1, dr: -1, v0: 5, v1: 0 },
  { dc: -1, dr: 0, v0: 4, v1: 5 },
  { dc: -1, dr: +1, v0: 3, v1: 4 },
  { dc: 0, dr: +1, v0: 2, v1: 3 }
];

const ODD_R_HEX_DIRS = [
  { dc: +1, dr: 0, v0: 1, v1: 2 },
  { dc: +1, dr: -1, v0: 0, v1: 1 },
  { dc: 0, dr: -1, v0: 5, v1: 0 },
  { dc: -1, dr: 0, v0: 4, v1: 5 },
  { dc: 0, dr: +1, v0: 3, v1: 4 },
  { dc: +1, dr: +1, v0: 2, v1: 3 }
];

function getHexNeighborEdges(c, r) {
  const dirs = (r & 1) ? ODD_R_HEX_DIRS : EVEN_R_HEX_DIRS;
  const edges = [];
  for (let i = 0; i < dirs.length; i++) {
    const d = dirs[i];
    const nc = c + d.dc;
    const nr = r + d.dr;
    if (nc >= 0 && nc < GRID_COLS && nr >= 0 && nr < GRID_ROWS) {
      edges.push({ c: nc, r: nr, v0: d.v0, v1: d.v1 });
    }
  }
  return edges;
}

function tracePointyHexPath(cx, cy, radius = HEX_R) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const ang = ((-90 + 60 * i) * Math.PI) / 180;
    const vx = cx + radius * Math.cos(ang);
    const vy = cy + radius * Math.sin(ang);
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
}

function getPointyHexVertices(cx, cy, radius = HEX_R) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const ang = ((-90 + 60 * i) * Math.PI) / 180;
    pts.push({
      x: cx + radius * Math.cos(ang),
      y: cy + radius * Math.sin(ang)
    });
  }
  return pts;
}

function ensureTileRotationsArray() {
  const expectedCount = GRID_COLS * GRID_ROWS;
  if (!Array.isArray(mapData.tileRotations) || mapData.tileRotations.length !== expectedCount) {
    const prev = Array.isArray(mapData.tileRotations) ? mapData.tileRotations : [];
    mapData.tileRotations = new Array(expectedCount);
    for (let i = 0; i < expectedCount; i++) {
      const val = Number(prev[i]);
      mapData.tileRotations[i] = Number.isFinite(val) ? val : 0;
    }
  }
}

const DEFAULT_CUSTOM_MAP_DATA = {"cols": 76, "rows": 80, "tileSize": 159, "gridType": "hex_pointy", "tiles": new Array(76 * 80).fill(0), "tileRotations": [], "elevation": new Array(76 * 80).fill(0), "obstacles": [], "spawn": {"x": 6000, "y": 6000}, "spawnPoints": [{"x": 6000, "y": 6000}], "ceremonyPin": {"x": 6000, "y": 5820}};

let mapData = JSON.parse(JSON.stringify(DEFAULT_CUSTOM_MAP_DATA));

function initStarterTerrain() {
  mapData = JSON.parse(JSON.stringify(DEFAULT_CUSTOM_MAP_DATA));
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const idx = r * GRID_COLS + c;
      const distEdge = Math.min(c, r, GRID_COLS - 1 - c, GRID_ROWS - 1 - r);
      const riverDist = Math.abs(c - (38 + Math.sin(r * 0.14) * 6));
      if (distEdge <= 2) mapData.tiles[idx] = 3;
      else if (riverDist < 2.1) mapData.tiles[idx] = 2;
      else if (c > 48 && r > 32) mapData.tiles[idx] = 1;
      else mapData.tiles[idx] = 0;
    }
  }
  ensureTileRotationsArray();
  ensureElevationArray();
  ensureSpawnPointsArray();
}
initStarterTerrain();

const PLANT_DEFS = {
  grass: { color: '#8ce673', radius: 13, energy: 12, stamina: 16, hp: 36, water: 3 },
  fruit: { color: '#f5a623', radius: 14, energy: 18, stamina: 22, hp: 44, water: 7 },
  weed:  { color: '#4deeea', radius: 13, energy: 14, stamina: 18, hp: 38, water: 6 },
  root:  { color: '#c49a6c', radius: 14, energy: 22, stamina: 22, hp: 46, water: 10 }
};

const BIOME_FLORA_WEIGHTS = {
  0: { grass: 0.96, fruit: 0.00, weed: 0.00, root: 0.04 },
  1: { grass: 0.00, fruit: 1.00, weed: 0.00, root: 0.00 },
  2: { grass: 0.00, fruit: 0.00, weed: 1.00, root: 0.00 },
  3: { grass: 0.02, fruit: 0.00, weed: 0.00, root: 0.98 },
  4: { grass: 0.02, fruit: 0.00, weed: 0.00, root: 0.98 }
};

const FOOD_SPRITE_URLS = {
  root: `${ASSET_BASE_PATH}/root.png`,
  weed: `${ASSET_BASE_PATH}/weed.png`,
  grass: `${ASSET_BASE_PATH}/food_grass.png`,
  fruit: `${ASSET_BASE_PATH}/fruit.png`
};

const foodSprites = {};
for (const [k, src] of Object.entries(FOOD_SPRITE_URLS)) {
  const img = new Image();
  img.addEventListener('load', () => stripSolidBlackBackground(img));
  img.src = src;
  foodSprites[k] = img;
}

const MEAT_SPRITE_URL = `${ASSET_BASE_PATH}/meat.png`;
const meatSprite = new Image();
meatSprite.addEventListener('load', () => stripSolidBlackBackground(meatSprite));
meatSprite.src = MEAT_SPRITE_URL;

let climatePhase = 'normal';
let climateTimer = 900;
let lastCycleHadDrought = false;
let oases = [];
let waterPools = [];
let droughtSafeWaterTiles = new Set();
let droughtDryTiles = new Set();

let tileEnergy = new Float32Array(HEX_COUNT).fill(TILE_ENERGY_CAP);
let exploredTiles = new Uint8Array(HEX_COUNT).fill(0);
let plants = [];
let meats = [];
let dens = [];
let digSites = [];
let playerBed = null;
let waypoint = null;
const MAX_PLANTS = 950;
const MAX_MEAT_CHUNKS = 220;

function getTileIndexAt(x, y) {
  return getHexIndexAt(x, y);
}

function drainTileEnergy(x, y, amount) {
  if (amount <= 0) return;
  const idx = getHexIndexAt(x, y);
  tileEnergy[idx] = Math.max(0, Math.min(TILE_ENERGY_CAP, tileEnergy[idx] - amount));
}

function recoverTileEnergy(simDt) {
  const baseRate = climatePhase === 'drought' ? 0.6 : 1.4;
  for (let i = 0; i < tileEnergy.length; i++) {
    if (tileEnergy[i] < TILE_ENERGY_CAP) {
      tileEnergy[i] = Math.min(TILE_ENERGY_CAP, tileEnergy[i] + baseRate * simDt);
    }
  }
}

function isInOasis(x, y) {
  for (let o of oases) {
    if (Math.hypot(x - o.x, y - o.y) <= o.r) return true;
  }
  return false;
}

function isInWaterPool(x, y) {
  for (let wp of waterPools) {
    if (Math.hypot(x - wp.x, y - wp.y) <= wp.r) return true;
  }
  return false;
}

function clearDroughtState() {
  climatePhase = 'normal';
  oases = [];
  waterPools = [];
  droughtSafeWaterTiles.clear();
  droughtDryTiles.clear();
}

function prepareOasisAndWaterLayout() {
  droughtSafeWaterTiles.clear();
  droughtDryTiles.clear();
  oases = [];
  waterPools = [];

  for (let c of creatures) {
    if (!c || c.hp <= 0 || c.inDen) continue;
    if (typeof isFullAquatic === 'function' && isFullAquatic(c)) {
      const { c: col, r: row } = worldToHex(c.x, c.y);
      const idx = row * GRID_COLS + col;
      if (mapData.tiles[idx] === 2) {
        droughtSafeWaterTiles.add(idx);
        const hc = getHexCenter(col, row);
        oases.push({ x: hc.x, y: hc.y, r: 320 });
      }
    }
  }

  for (let r = 2; r < GRID_ROWS - 2; r += 3) {
    const riverCenter = 38 + Math.sin(r * 0.14) * 6;
    const c = Math.max(1, Math.min(GRID_COLS - 2, Math.round(riverCenter)));
    const idx = r * GRID_COLS + c;
    if (mapData.tiles[idx] === 2 && !droughtSafeWaterTiles.has(idx) && hash2D(c, r + 99) < 0.65) {
      const hc = getHexCenter(c, r);
      waterPools.push({
        x: hc.x + (Math.random() - 0.5) * 70,
        y: hc.y + (Math.random() - 0.5) * 70,
        r: 130 + Math.random() * 65
      });
    }
  }

  const dryableTiles = [];
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const idx = r * GRID_COLS + c;
      if (mapData.tiles[idx] !== 2 || droughtSafeWaterTiles.has(idx)) continue;
      const hc = getHexCenter(c, r);
      if (isInWaterPool(hc.x, hc.y)) continue;
      dryableTiles.push(idx);
    }
  }

  for (let i = dryableTiles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [dryableTiles[i], dryableTiles[j]] = [dryableTiles[j], dryableTiles[i]];
  }
  const targetDryCount = Math.floor(dryableTiles.length * 0.5);
  for (let i = 0; i < targetDryCount; i++) {
    droughtDryTiles.add(dryableTiles[i]);
  }

  const oasisCandidates = [];
  for (let r = 2; r < GRID_ROWS - 2; r++) {
    for (let c = 2; c < GRID_COLS - 2; c++) {
      const hc = getHexCenter(c, r);
      const b = mapData.tiles[r * GRID_COLS + c];
      if (b !== 2 && b !== 3 && tileTouchesRawOrSafeWater(c, r) && !isInsideSolidBoulder(hc.x, hc.y, 90)) {
        oasisCandidates.push({ x: hc.x, y: hc.y });
      }
    }
  }

  for (let i = oasisCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [oasisCandidates[i], oasisCandidates[j]] = [oasisCandidates[j], oasisCandidates[i]];
  }

  for (let cand of oasisCandidates) {
    if (oases.length >= 6) break;
    const tooClose = oases.some(o => Math.hypot(o.x - cand.x, o.y - cand.y) < 1500);
    if (!tooClose) {
      oases.push({ x: cand.x, y: cand.y, r: 340 });
    }
  }
}

function tileTouchesRawOrSafeWater(c, r) {
  const neighbors = getHexNeighborEdges(c, r);
  for (let nb of neighbors) {
    const idx = nb.r * GRID_COLS + nb.c;
    if (mapData.tiles[idx] === 2 && !droughtDryTiles.has(idx)) return true;
  }
  return false;
}

function activateDroughtSnapshot() {
  for (let c of creatures) {
    if (!c || c.hp <= 0 || c.inDen) continue;
    if (typeof isFullAquatic === 'function' && isFullAquatic(c)) {
      const { c: col, r: row } = worldToHex(c.x, c.y);
      const idx = row * GRID_COLS + col;
      if (mapData.tiles[idx] === 2) {
        droughtDryTiles.delete(idx);
        droughtSafeWaterTiles.add(idx);
        const alreadyNear = oases.some(o => Math.hypot(o.x - c.x, o.y - c.y) < 400);
        if (!alreadyNear && oases.length < 8) {
          oases.push({ x: c.x, y: c.y, r: 320 });
        }
      }
    }
  }
}

function getEffectiveBiomeAt(x, y) {
  const { c, r } = worldToHex(x, y);
  const idx = r * GRID_COLS + c;
  const rawBiome = mapData.tiles[idx];
  if (rawBiome !== 2) return rawBiome;

  if (climatePhase !== 'drought') return 2;
  if (droughtSafeWaterTiles.has(idx)) return 2;
  if (isInWaterPool(x, y)) return 2;
  if (droughtDryTiles.has(idx)) return 4;
  return 2;
}

function getTargetPlantCap() {
  if (climatePhase === 'drought') {
    return oases.length * 42;
  }
  return MAX_PLANTS;
}

function pickFloraForBiome(biome) {
  if (biome === 2) return 'weed';
  if (biome === 1) return 'fruit';
  if (biome === 3 || biome === 4) {
    return Math.random() < 0.02 ? 'grass' : 'root';
  }
  const weights = BIOME_FLORA_WEIGHTS[0];
  const roll = Math.random();
  let acc = 0;
  for (let type in weights) {
    acc += weights[type];
    if (roll <= acc) return type;
  }
  return 'grass';
}

function isInsideSolidBoulder(x, y, pad = 12) {
  for (let obs of mapData.obstacles) {
    if (obs.type === 'rock' && !isObstacleSubmergedPassable(obs) && Math.hypot(x - obs.x, y - obs.y) < obs.r + pad) return true;
  }
  return false;
}

function isCoverObstacleType(t) {
  return t === 'bush' || t === 'grass_tree' || t === 'jungle_tree';
}

function isHiddenInBrush(c) {
  const bushes = [];
  for (let i = 0; i < mapData.obstacles.length; i++) {
    if (isCoverObstacleType(mapData.obstacles[i].type)) bushes.push(mapData.obstacles[i]);
  }
  if (bushes.length === 0) return false;

  let seedIdx = -1;
  for (let i = 0; i < bushes.length; i++) {
    if (Math.hypot(c.x - bushes[i].x, c.y - bushes[i].y) <= bushes[i].r) {
      seedIdx = i;
      break;
    }
  }
  if (seedIdx === -1) return false;

  const visited = new Set([seedIdx]);
  const queue = [seedIdx];
  let areaSum = 0;

  while (queue.length > 0) {
    const idx = queue.shift();
    const cur = bushes[idx];
    areaSum += cur.r * cur.r;

    for (let j = 0; j < bushes.length; j++) {
      if (visited.has(j)) continue;
      const other = bushes[j];
      if (Math.hypot(cur.x - other.x, cur.y - other.y) <= cur.r + other.r + 4) {
        visited.add(j);
        queue.push(j);
      }
    }
  }

  const effectiveCoverRadius = Math.sqrt(areaSum);
  return c.radius <= effectiveCoverRadius + 4;
}

function dropMeatFromPrey(prey) {
  const baseRadius = 14;
  const extraSizeSteps = Math.max(0, Math.floor(((prey.radius || baseRadius) - baseRadius) / 6));
  const chunks = Math.max(2, Math.min(10, 2 + extraSizeSteps));
  const hpPerChunk = Math.round((prey.maxHp * 0.85) / chunks);
  const stamPerChunk = Math.round(52 / chunks);

  for (let i = 0; i < chunks; i++) {
    const ang = (Math.PI * 2 * i) / chunks + Math.random() * 0.6;
    const dist = 10 + Math.random() * (prey.radius * 0.72);
    meats.push({
      x: Math.max(60, Math.min(WORLD_W - 60, prey.x + Math.cos(ang) * dist)),
      y: Math.max(60, Math.min(WORLD_H - 60, prey.y + Math.sin(ang) * dist)),
      radius: Math.max(11, Math.min(16, prey.radius * 0.42)),
      hp: Math.max(42, hpPerChunk),
      stamina: Math.max(18, stamPerChunk),
      water: 6,
      life: 300
    });
  }
  if (meats.length > MAX_MEAT_CHUNKS) {
    meats.splice(0, meats.length - MAX_MEAT_CHUNKS);
  }
}

function getTargetEffectiveVisionRange(c) {
  const baseVis = c?.visionRange || 410;
  if (!c || c.inDen) return baseVis;
  if (typeof getEffectiveBiomeAt === 'function' && getEffectiveBiomeAt(c.x, c.y) === 2) {
    return baseVis;
  }
  const elev = Math.max(-4, Math.min(4, getElevationAt(c.x, c.y)));
  if (elev < 0) {
    const mult = Math.max(0.25, 1 - Math.abs(elev) * 0.1875);
    return baseVis * mult;
  }
  if (elev > 0) {
    return baseVis * (1 + elev * 0.25);
  }
  return baseVis;
}

function getEffectiveVisionRange(c) {
  const targetVis = getTargetEffectiveVisionRange(c);
  if (!c) return Math.round(targetVis);
  if (typeof c.smoothedVisionRange !== 'number' || Number.isNaN(c.smoothedVisionRange)) {
    c.smoothedVisionRange = targetVis;
  }
  return c.smoothedVisionRange;
}

function isWaterHexCell(c, r) {
  if (!mapData || !Array.isArray(mapData.tiles)) return false;
  if (c < 0 || c >= GRID_COLS || r < 0 || r >= GRID_ROWS) return false;
  return mapData.tiles[r * GRID_COLS + c] === 2;
}

function isElevationWallEdge(c, r, nb) {
  if (isWaterHexCell(c, r) || isWaterHexCell(nb.c, nb.r)) return false;
  ensureElevationArray();
  const eHere = Math.max(-4, Math.min(4, Number(mapData.elevation[r * GRID_COLS + c] || 0)));
  const eThere = Math.max(-4, Math.min(4, Number(mapData.elevation[nb.r * GRID_COLS + nb.c] || 0)));
  return Math.abs(eThere - eHere) > 2;
}

function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 1e-6) return wx * wx + wy * wy;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const cx = ax + t * vx;
  const cy = ay + t * vy;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

function isNearElevationWall(x, y, bufferDist = 14) {
  ensureElevationArray();
  const { c: c0, r: r0 } = worldToHex(x, y);
  const checkRadius = 2;
  const rMin = Math.max(0, r0 - checkRadius);
  const rMax = Math.min(GRID_ROWS - 1, r0 + checkRadius);
  const cMin = Math.max(0, c0 - checkRadius);
  const cMax = Math.min(GRID_COLS - 1, c0 + checkRadius);
  const bufSq = bufferDist * bufferDist;

  for (let r = rMin; r <= rMax; r++) {
    for (let c = cMin; c <= cMax; c++) {
      const center = getHexCenter(c, r);
      const verts = getPointyHexVertices(center.x, center.y, HEX_R);
      const edges = getHexNeighborEdges(c, r);
      for (let ed of edges) {
        if (isElevationWallEdge(c, r, ed)) {
          const pA = verts[ed.v0];
          const pB = verts[ed.v1];
          if (pointToSegmentDistSq(x, y, pA.x, pA.y, pB.x, pB.y) < bufSq) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

function getMinWallDistSqAt(x, y) {
  ensureElevationArray();
  const { c: c0, r: r0 } = worldToHex(x, y);
  let bestSq = Infinity;
  for (let r = Math.max(0, r0 - 2); r <= Math.min(GRID_ROWS - 1, r0 + 2); r++) {
    for (let c = Math.max(0, c0 - 2); c <= Math.min(GRID_COLS - 1, c0 + 2); c++) {
      const center = getHexCenter(c, r);
      const verts = getPointyHexVertices(center.x, center.y, HEX_R);
      for (let ed of getHexNeighborEdges(c, r)) {
        if (isElevationWallEdge(c, r, ed)) {
          const pA = verts[ed.v0];
          const pB = verts[ed.v1];
          const dSq = pointToSegmentDistSq(x, y, pA.x, pA.y, pB.x, pB.y);
          if (dSq < bestSq) bestSq = dSq;
        }
      }
    }
  }
  return bestSq;
}

function isCliffWallBlocked(fromX, fromY, toX, toY, bodyRadius = 0) {
  if (getEffectiveBiomeAt(fromX, fromY) === 2 || getEffectiveBiomeAt(toX, toY) === 2) return false;
  const eFrom = Math.max(-4, Math.min(4, getElevationAt(fromX, fromY)));
  const eTo = Math.max(-4, Math.min(4, getElevationAt(toX, toY)));
  if (Math.abs(eTo - eFrom) > 2) return true;
  const wallBuffer = Math.max(12, (Number(bodyRadius) || 0) * 0.45 + 10);
  if (isNearElevationWall(toX, toY, wallBuffer)) {
    const prevNear = isNearElevationWall(fromX, fromY, wallBuffer);
    const prevDistSq = getMinWallDistSqAt(fromX, fromY);
    const nextBestSq = getMinWallDistSqAt(toX, toY);
    if (!prevNear || nextBestSq < prevDistSq) {
      return true;
    }
  }
  return false;
}

function drawCliffWallLinesInView(minX, minY, maxX, maxY) {
  ensureElevationArray();
  const margin = HEX_R * 2.2;
  const startCol = Math.max(0, Math.floor((minX - margin) / HEX_W));
  const endCol = Math.min(GRID_COLS - 1, Math.ceil((maxX + margin) / HEX_W));
  const startRow = Math.max(0, Math.floor((minY - margin) / HEX_ROW_STEP));
  const endRow = Math.min(GRID_ROWS - 1, Math.ceil((maxY + margin) / HEX_ROW_STEP));

  ctx.save();
  ctx.strokeStyle = '#07080a';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';

  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const e = Math.max(-4, Math.min(4, Number(mapData.elevation[r * GRID_COLS + c] || 0)));
      const center = getHexCenter(c, r);
      const verts = getPointyHexVertices(center.x, center.y, HEX_R);
      const edges = getHexNeighborEdges(c, r);

      if (isWaterHexCell(c, r)) continue;
      for (let ed of edges) {
        if (isWaterHexCell(ed.c, ed.r)) continue;
        const eN = Math.max(-4, Math.min(4, Number(mapData.elevation[ed.r * GRID_COLS + ed.c] || 0)));
        if (Math.abs(eN - e) > 2) {
          const pA = verts[ed.v0];
          const pB = verts[ed.v1];
          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y);
          ctx.lineTo(pB.x, pB.y);
          ctx.stroke();
        }
      }
    }
  }
  ctx.restore();
}

function isPlantBuriedAndUnexposed(p) {
  if (!p || p.type !== 'root' || typeof p.buriedDepth !== 'number') return false;
  const curE = getElevationAt(p.x, p.y);
  return curE > p.buriedDepth;
}

function findNearestBuriedRootCluster(x, y, maxTilesRadius = 15) {
  const maxDist = maxTilesRadius * TILE_SIZE;
  let best = null;
  let bestDist = maxDist;
  for (let p of plants) {
    if (!isPlantBuriedAndUnexposed(p)) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = { x: p.x, y: p.y, dist: d, depth: p.buriedDepth };
    }
  }
  return best;
}

function drawBuriedRootDepthIndicators(minX, minY, maxX, maxY) {
  const player = typeof creatures !== 'undefined' ? creatures?.[0] : null;
  if (!player || (player.earthMoversLevel || 0) <= 0) return;
  const drawnHexKeys = new Set();
  ctx.save();
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let p of plants) {
    if (!isPlantBuriedAndUnexposed(p)) continue;
    if (p.x < minX - 110 || p.x > maxX + 110 || p.y < minY - 110 || p.y > maxY + 110) continue;
    const { c: tc, r: tr } = worldToHex(p.x, p.y);
    const key = `${tc},${tr}`;
    if (drawnHexKeys.has(key)) continue;
    drawnHexKeys.add(key);

    const hc = getHexCenter(tc, tr);
    const label = `${p.buriedDepth}`;
    ctx.fillStyle = 'rgba(14, 17, 22, 0.88)';
    ctx.beginPath();
    ctx.arc(hc.x, hc.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.buriedDepth === -3 ? '#f5a623' : '#8ce673';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = p.buriedDepth === -3 ? '#ffd27d' : '#e6f7ed';
    ctx.fillText(label, hc.x, hc.y + 0.5);
  }
  ctx.restore();
}

function spawnSinglePlant(forceOasis = false) {
  if (climatePhase === 'drought' || forceOasis) {
    if (oases.length === 0) return false;
    const oasis = oases[Math.floor(Math.random() * oases.length)];
    const ang = Math.random() * Math.PI * 2;
    const dist = Math.random() * (oasis.r - 20);
    const x = Math.max(60, Math.min(WORLD_W - 60, oasis.x + Math.cos(ang) * dist));
    const y = Math.max(60, Math.min(WORLD_H - 60, oasis.y + Math.sin(ang) * dist));
    if (isInsideSolidBoulder(x, y)) return false;
    const idx = getHexIndexAt(x, y);
    if (tileEnergy[idx] < 15) return false;
    const biome = getEffectiveBiomeAt(x, y);
    const type = pickFloraForBiome(biome);
    if ((type === 'weed' && biome !== 2) || (type === 'fruit' && biome !== 1)) return false;
    tileEnergy[idx] = Math.max(0, tileEnergy[idx] - PLANT_DEFS[type].energy * 0.5);
    plants.push({ x, y, type, tileIdx: idx });
    return true;
  }

  for (let attempt = 0; attempt < 8; attempt++) {
    const c = Math.floor(Math.random() * GRID_COLS);
    const r = Math.floor(Math.random() * GRID_ROWS);
    const idx = r * GRID_COLS + c;
    if (tileEnergy[idx] < 25) continue;

    const hc = getHexCenter(c, r);
    const jitterR = Math.random() * (HEX_R * 0.52);
    const jitterA = Math.random() * Math.PI * 2;
    const x = Math.max(30, Math.min(WORLD_W - 30, hc.x + Math.cos(jitterA) * jitterR));
    const y = Math.max(30, Math.min(WORLD_H - 30, hc.y + Math.sin(jitterA) * jitterR));
    if (isInsideSolidBoulder(x, y)) continue;

    const biome = getEffectiveBiomeAt(x, y);
    const type = pickFloraForBiome(biome);

    if (type === 'root') {
      const burialDepth = -(1 + Math.floor(Math.random() * 3));
      const baseCount = 3 + Math.floor(Math.random() * 3);
      const doubleChance = burialDepth === -3 && Math.random() < 0.35 ? 2 : 1;
      const count = baseCount * doubleChance;

      tileEnergy[idx] = Math.max(0, tileEnergy[idx] - PLANT_DEFS.root.energy);
      for (let k = 0; k < count; k++) {
        if (plants.length >= MAX_PLANTS) break;
        const ka = Math.random() * Math.PI * 2;
        const kd = k === 0 ? 0 : (6 + Math.random() * 18);
        const rx = Math.max(60, Math.min(WORLD_W - 60, x + Math.cos(ka) * kd));
        const ry = Math.max(60, Math.min(WORLD_H - 60, y + Math.sin(ka) * kd));
        plants.push({ x: rx, y: ry, type: 'root', tileIdx: idx, buriedDepth: burialDepth });
      }
      return true;
    }

    tileEnergy[idx] = Math.max(0, tileEnergy[idx] - PLANT_DEFS[type].energy);
    plants.push({ x, y, type, tileIdx: idx });
    return true;
  }
  return false;
}

function applyDroughtFoodCull() {
  if (climatePhase !== 'drought') return;
  plants = plants.filter(p => isInOasis(p.x, p.y));
  for (let i = 0; i < oases.length * 16; i++) {
    spawnSinglePlant(true);
  }
}

function findNearestOasis(x, y, maxRange = Infinity) {
  let best = null;
  let bestDist = maxRange;
  for (let o of oases) {
    const d = Math.hypot(o.x - x, o.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = { x: o.x, y: o.y, dist: d, kind: 'oasis' };
    }
  }
  return best;
}

function findNearestOasisOrWater(x, y, maxTilesRadius = 15) {
  const maxRange = maxTilesRadius * TILE_SIZE;
  let best = null;
  let bestDist = maxRange;

  for (let o of oases) {
    const d = Math.hypot(o.x - x, o.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = { x: o.x, y: o.y, dist: d, kind: 'oasis' };
    }
  }

  for (let wp of waterPools) {
    const d = Math.hypot(wp.x - x, wp.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = { x: wp.x, y: wp.y, dist: d, kind: 'water' };
    }
  }

  const { c: c0, r: r0 } = worldToHex(x, y);
  const searchSpan = maxTilesRadius + 2;
  for (let dr = -searchSpan; dr <= searchSpan; dr++) {
    for (let dc = -searchSpan; dc <= searchSpan; dc++) {
      const nr = r0 + dr;
      const nc = c0 + dc;
      if (nr < 0 || nr >= GRID_ROWS || nc < 0 || nc >= GRID_COLS) continue;
      const hc = getHexCenter(nc, nr);
      if (getEffectiveBiomeAt(hc.x, hc.y) === 2) {
        const d = Math.hypot(hc.x - x, hc.y - y);
        if (d < bestDist) {
          bestDist = d;
          best = { x: hc.x, y: hc.y, dist: d, kind: 'water' };
        }
      }
    }
  }
  return best;
}

function findNearestFoodForCreature(c, maxRange = Infinity) {
  let best = null;
  let bestDist = maxRange;

  if (c.diet !== 'carnivore') {
    for (let p of plants) {
      if (isPlantBuriedAndUnexposed(p)) continue;
      if (climatePhase === 'drought' && !isInOasis(p.x, p.y)) continue;
      const d = Math.hypot(p.x - c.x, p.y - c.y);
      if (d < bestDist) {
        bestDist = d;
        best = { x: p.x, y: p.y, dist: d, kind: 'plant' };
      }
    }
  }

  if (c.diet !== 'herbivore') {
    for (let m of meats) {
      const d = Math.hypot(m.x - c.x, m.y - c.y);
      if (d < bestDist) {
        bestDist = d;
        best = { x: m.x, y: m.y, dist: d, kind: 'meat' };
      }
    }
  }

  return best;
}

function drawEatingIndicator(c, bx, by, scale = 1) {
  if (!c || (c.eatingTimer || 0) <= 0 || (c.eatingDuration || 0) <= 0) return;
  const pct = Math.max(0, Math.min(1, 1 - c.eatingTimer / c.eatingDuration));
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.014);
  const barW = Math.max(28, 38 * scale);
  const barH = Math.max(4, 6 * scale);
  const barX = bx - barW / 2;
  const barY = by - Math.max(18, 22 * scale);

  ctx.save();
  ctx.beginPath();
  ctx.arc(bx, by, Math.max(10, c.radius * scale + 6 + pulse * 3 * scale), 0, Math.PI * 2);
  ctx.strokeStyle = c.eatingKind === 'meat' ? 'rgba(255, 110, 110, 0.55)' : 'rgba(140, 230, 115, 0.55)';
  ctx.lineWidth = Math.max(1.5, 2.5 * scale);
  ctx.stroke();

  ctx.fillStyle = 'rgba(15, 18, 22, 0.88)';
  ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
  ctx.fillStyle = c.eatingKind === 'meat' ? '#ff6b6b' : '#8ce673';
  ctx.fillRect(barX, barY, barW * pct, barH);
  ctx.restore();
}

function ensureElevationArray() {
  if (!Array.isArray(mapData.elevation) || mapData.elevation.length !== HEX_COUNT) {
    mapData.elevation = new Array(HEX_COUNT).fill(0);
  }
}

function getElevationAt(x, y) {
  ensureElevationArray();
  const idx = getHexIndexAt(x, y);
  return Number(mapData.elevation[idx] || 0);
}

function getRelativeDepthScale(viewerElev, targetElev) {
  const delta = (targetElev || 0) - (viewerElev || 0);
  if (delta < 0) return Math.max(0.45, 1 + delta * 0.14);
  return Math.min(1.30, 1 + delta * 0.08);
}

function getCreatureElevationLightFactor(c) {
  if (!c || typeof getElevationAt !== 'function') return 1.0;
  const elev = Math.max(-4, Math.min(4, getElevationAt(c.x, c.y)));
  if (elev < 0) return Math.max(0.22, 1 + elev * 0.195);
  if (elev > 0) return Math.min(1.18, 1 + elev * 0.045);
  return 1.0;
}

function drawCreatureSunShadow2D(c, viewerElev = 0) {
  if (!c || c.hp <= 0 || c.inDen) return;
  const cElev = Math.max(-4, Math.min(4, getElevationAt(c.x, c.y)));
  const relScale = getRelativeDepthScale(viewerElev, cElev);
  const dayPhase = ((typeof activeSurvivalHours !== 'undefined' ? activeSurvivalHours * 6 : 0) + (performance.now() * 0.000015)) % 1;
  const sunAzimuthX = Math.cos(dayPhase * Math.PI);
  const noonFactor = Math.abs(dayPhase - 0.5) * 2;
  const elevSizeFactor = cElev > 0 ? (1 + cElev * 0.14) : Math.max(0.52, 1 + cElev * 0.12);
  const lengthScale = (0.35 + noonFactor * 0.85) * Math.max(0.65, 1 + cElev * 0.06);
  const dx = -sunAzimuthX * lengthScale;
  const dy = -0.30 * (0.45 + noonFactor * 0.65);

  const { rx, ry } = typeof getCreatureHullVertices === 'function'
    ? getCreatureHullVertices(c, c.radius * relScale * elevSizeFactor)
    : { rx: c.radius * relScale * elevSizeFactor, ry: c.radius * relScale * elevSizeFactor * 0.75 };
  const ox = dx * (c.radius * 0.68);
  const oy = dy * (c.radius * 0.68);

  ctx.save();
  ctx.translate(c.x + ox, c.y + oy);
  ctx.rotate(c.angle || 0);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 1.04, ry * 0.94, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8, 10, 14, 0.36)';
  ctx.fill();
  ctx.restore();
}

function drawPlayerSlopeIndicator2D(player) {
  if (!player || player.hp <= 0 || player.inDen || player.isSleeping) return;
  const spd = Math.hypot(player.vx || 0, player.vy || 0);
  if (spd < 8) return;
  const curElev = getElevationAt(player.x, player.y);
  const moveAngle = Math.atan2(player.vy, player.vx);
  const lookDist = Math.max(28, (player.radius || 21) + 18);
  const nextElev = getElevationAt(player.x + Math.cos(moveAngle) * lookDist, player.y + Math.sin(moveAngle) * lookDist);
  const elevDelta = nextElev - curElev;
  if (Math.abs(elevDelta) <= 0.01) return;

  const isUphill = elevDelta > 0.01;
  const noseDist = (player.radius || 21) + 15;
  const ix = player.x + Math.cos(moveAngle) * noseDist;
  const iy = player.y + Math.sin(moveAngle) * noseDist;
  const fillCol = isUphill ? 'rgba(245, 185, 66, 0.95)' : 'rgba(92, 200, 255, 0.95)';
  const tipSign = isUphill ? 1 : -1;

  ctx.save();
  ctx.translate(ix, iy);
  ctx.rotate(moveAngle);
  for (let offset of [-tipSign * 2.5, tipSign * 3.5]) {
    ctx.beginPath();
    ctx.moveTo(offset + tipSign * 4.5, 0);
    ctx.lineTo(offset - tipSign * 3.0, -4.5);
    ctx.lineTo(offset - tipSign * 1.0, 0);
    ctx.lineTo(offset - tipSign * 3.0, 4.5);
    ctx.closePath();
    ctx.fillStyle = fillCol;
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 18, 22, 0.85)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  ctx.restore();
}

function drawTilesInView(minX, minY, maxX, maxY) {
  const margin = HEX_R * 2.2;
  const startCol = Math.max(0, Math.floor((minX - margin) / HEX_W));
  const endCol = Math.min(GRID_COLS - 1, Math.ceil((maxX + margin) / HEX_W));
  const startRow = Math.max(0, Math.floor((minY - margin) / HEX_ROW_STEP));
  const endRow = Math.min(GRID_ROWS - 1, Math.ceil((maxY + margin) / HEX_ROW_STEP));
  const timeSec = performance.now() * 0.001;

  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const center = getHexCenter(c, r);
      const tx = center.x;
      const ty = center.y;
      const biome = getEffectiveBiomeAt(tx, ty);
      const n1 = hash2D(c, r);

      const elevVal = Math.max(-4, Math.min(4, getElevationAt(tx, ty)));
      const isDroughtDry = climatePhase === 'drought' && biome !== 2 && !isInOasis(tx, ty);
      const rgbBase = biome === 4 ? RIVERBED_RGB : (isDroughtDry ? DROUGHT_RGB : (BIOME_RGB_CACHE[biome] || BIOME_RGB_CACHE[0]));
      const stepDelta = elevVal * 0.075 + (n1 - 0.5) * 0.05;
      let rOut, gOut, bOut;
      if (stepDelta >= 0) {
        const lt = Math.min(0.42, stepDelta);
        rOut = Math.min(255, Math.round(rgbBase[0] + (255 - rgbBase[0]) * lt));
        gOut = Math.min(255, Math.round(rgbBase[1] + (255 - rgbBase[1]) * lt));
        bOut = Math.min(255, Math.round(rgbBase[2] + (255 - rgbBase[2]) * lt));
      } else {
        const dm = Math.max(0.24, 1 + stepDelta);
        rOut = Math.max(8, Math.round(rgbBase[0] * dm));
        gOut = Math.max(8, Math.round(rgbBase[1] * dm));
        bOut = Math.max(8, Math.round(rgbBase[2] * dm));
      }
      const baseFill = `rgb(${rOut}, ${gOut}, ${bOut})`;
      const tileIdx = r * GRID_COLS + c;
      ensureTileRotationsArray();
      const tileRot = Number(mapData.tileRotations[tileIdx] || 0);
      const spriteKey = biome === 0 ? 'grass' : (biome === 1 ? 'jungle' : (biome === 2 ? 'water' : (biome === 3 ? 'mountain' : (biome === 4 ? 'dirt' : null))));
      const tSprite = spriteKey ? terrainSprites[spriteKey] : null;

      ctx.save();
      tracePointyHexPath(tx, ty, HEX_R + 0.6);
      if (tSprite && tSprite.complete && tSprite.naturalWidth > 0) {
        ctx.clip();
        ctx.translate(tx, ty);
        if (tileRot !== 0) ctx.rotate(tileRot);
        if (biome === 0 || biome === 1) {
          const waveSpeed = biome === 0 ? 0.24 : 0.18;
          const phase = timeSec * waveSpeed + c * 0.42 + r * 0.28;
          const breezeX = Math.sin(phase) * 1.4;
          const breezeY = Math.cos(phase * 0.8) * 0.7;
          const drawSpan = Math.ceil(HEX_H * 1.48);
          ctx.drawImage(tSprite, -drawSpan * 0.5 + breezeX, -drawSpan * 0.5 + breezeY, drawSpan, drawSpan);
        } else {
          const drawSpan = Math.ceil(HEX_H * 1.46);
          ctx.drawImage(tSprite, -drawSpan * 0.5, -drawSpan * 0.5, drawSpan, drawSpan);
        }
        if (tileRot !== 0) ctx.rotate(-tileRot);
        ctx.translate(-tx, -ty);

        if (elevVal !== 0) {
          ctx.fillStyle = elevVal > 0
            ? `rgba(255, 245, 200, ${Math.min(0.24, elevVal * 0.055).toFixed(3)})`
            : `rgba(8, 12, 18, ${Math.min(0.45, Math.abs(elevVal) * 0.10).toFixed(3)})`;
          ctx.fillRect(tx - HEX_R, ty - HEX_R, HEX_R * 2, HEX_R * 2);
        }
        if (climatePhase === 'drought' && biome !== 2 && !isInOasis(tx, ty)) {
          ctx.fillStyle = 'rgba(168, 134, 82, 0.28)';
          ctx.fillRect(tx - HEX_R, ty - HEX_R, HEX_R * 2, HEX_R * 2);
        }
      } else {
        ctx.fillStyle = baseFill;
        ctx.fill();
      }
      ctx.restore();

      tracePointyHexPath(tx, ty, HEX_R);
      ctx.strokeStyle = biome === 2 ? 'rgba(138, 214, 255, 0.14)' : 'rgba(12, 16, 20, 0.24)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      if (biome === 2) {
        const drift = ((timeSec * 4.5 + n1 * 90) % (HEX_R * 1.1)) - HEX_R * 0.55;
        ctx.strokeStyle = 'rgba(138, 214, 255, 0.18)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tx - 34, ty + drift);
        ctx.quadraticCurveTo(tx, ty + drift + 7, tx + 34, ty + drift);
        ctx.stroke();
      }
    }
  }

  for (let wp of waterPools) {
    if (wp.x + wp.r < minX || wp.x - wp.r > maxX || wp.y + wp.r < minY || wp.y - wp.r > maxY) continue;
    ctx.beginPath();
    ctx.arc(wp.x, wp.y, wp.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(34, 92, 138, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(115, 205, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  for (let o of oases) {
    if (o.x + o.r < minX || o.x - o.r > maxX || o.y + o.r < minY || o.y - o.r > maxY) continue;
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(92, 214, 92, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(111, 209, 153, 0.45)';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function getObstacleTileElev(obs) {
  if (!obs || typeof getElevationAt !== 'function') return 0;
  return Math.max(-4, Math.min(4, Number(getElevationAt(obs.x, obs.y) || 0)));
}

function isObstacleInWater(obs) {
  if (!obs || typeof getEffectiveBiomeAt !== 'function') return false;
  return getEffectiveBiomeAt(obs.x, obs.y) === 2;
}

function isObstacleSubmergedPassable(obs) {
  if (!obs) return false;
  return getObstacleTileElev(obs) < 0;
}

function drawObstacleElevationShade(obs) {
  const elev = getObstacleTileElev(obs);
  const inWater = isObstacleInWater(obs);
  const isSubmerged = elev < 0;

  if (inWater) {
    const depthFactor = elev < 0 ? Math.min(1, Math.abs(elev) / 4) : 0;
    const alpha = Math.min(0.76, 0.34 + depthFactor * 0.42);
    ctx.beginPath();
    ctx.arc(obs.x, obs.y, obs.r * 1.15, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(12, 34, 54, ${alpha.toFixed(3)})`;
    ctx.fill();
  } else if (elev < 0) {
    const darkRatio = Math.min(1, Math.abs(elev) / 4);
    const alpha = Math.min(0.72, darkRatio * 0.65);
    ctx.beginPath();
    ctx.arc(obs.x, obs.y, obs.r * 1.15, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(8, 10, 14, ${alpha.toFixed(3)})`;
    ctx.fill();
  } else if (elev > 0) {
    const highRatio = Math.min(1, elev / 4);
    const alpha = highRatio * 0.16;
    ctx.beginPath();
    ctx.arc(obs.x, obs.y, obs.r * 1.15, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 232, 145, ${alpha.toFixed(3)})`;
    ctx.fill();
  }

  if (isSubmerged) {
    ctx.beginPath();
    ctx.arc(obs.x, obs.y, obs.r * 0.96, 0, Math.PI * 2);
    ctx.strokeStyle = inWater ? 'rgba(110, 195, 245, 0.28)' : 'rgba(140, 155, 175, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawObstacle2D(obs) {
  const sway = Math.sin(performance.now() * 0.0025 + obs.x * 0.01) * 2.5;
  ctx.save();
  if (obs.type === 'rock') {
    const drawR = obs.r * 1.18;
    ctx.beginPath();
    ctx.arc(obs.x, obs.y, obs.r * 0.92, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(12, 14, 18, 0.35)';
    ctx.fill();
    if (boulderSprite.complete && boulderSprite.naturalWidth > 0) {
      if (obs.rot) {
        ctx.save();
        ctx.translate(obs.x, obs.y);
        ctx.rotate(obs.rot);
        ctx.drawImage(getCleanAssetDrawable(boulderSprite) || boulderSprite, -drawR, -drawR, drawR * 2, drawR * 2);
        ctx.restore();
      } else {
        ctx.drawImage(getCleanAssetDrawable(boulderSprite) || boulderSprite, obs.x - drawR, obs.y - drawR, drawR * 2, drawR * 2);
      }
    }
    drawObstacleElevationShade(obs);
  } else if (obs.type === 'grass_tree' || obs.type === 'jungle_tree') {
    const tImg = treeSprites[obs.type];
    const treeSway = Math.sin(performance.now() * 0.0018 + obs.x * 0.008 + obs.y * 0.006) * 2.2;
    const drawR = obs.r * 1.24;
    ctx.beginPath();
    ctx.arc(obs.x, obs.y, obs.r, 0, Math.PI * 2);
    ctx.fillStyle = obs.type === 'jungle_tree' ? 'rgba(24, 68, 42, 0.52)' : 'rgba(46, 92, 58, 0.48)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(115, 189, 132, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (tImg && tImg.complete && tImg.naturalWidth > 0) {
      if (obs.rot) {
        ctx.save();
        ctx.translate(obs.x + treeSway, obs.y + treeSway * 0.4);
        ctx.rotate(obs.rot);
        ctx.drawImage(getCleanAssetDrawable(tImg) || tImg, -drawR, -drawR, drawR * 2, drawR * 2);
        ctx.restore();
      } else {
        ctx.drawImage(getCleanAssetDrawable(tImg) || tImg, obs.x - drawR + treeSway, obs.y - drawR + treeSway * 0.4, drawR * 2, drawR * 2);
      }
    }
    drawObstacleElevationShade(obs);
  } else {
    const grassWave = Math.sin(performance.now() * 0.0025 + obs.x * 0.01 + obs.y * 0.008);
    const grassSwayX = grassWave * 3.2;
    const grassSwayY = Math.cos(performance.now() * 0.0019 + obs.x * 0.007) * 1.4;
    const drawR = obs.r * 1.18;

    ctx.beginPath();
    ctx.arc(obs.x, obs.y, obs.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(54, 102, 66, 0.45)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(115, 189, 132, 0.50)';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (tallgrassSprite.complete && tallgrassSprite.naturalWidth > 0) {
      ctx.drawImage(
        getCleanAssetDrawable(tallgrassSprite) || tallgrassSprite,
        obs.x - drawR + grassSwayX,
        obs.y - drawR + grassSwayY,
        drawR * 2,
        drawR * 2
      );
    }

    const blades = 7;
    for (let i = 0; i < blades; i++) {
      const a = (i / blades) * Math.PI * 2;
      const dist = obs.r * (0.28 + hash2D(obs.x + i, obs.y) * 0.52);
      const bx = obs.x + Math.cos(a) * dist;
      const by = obs.y + Math.sin(a) * dist;
      ctx.beginPath();
      ctx.moveTo(bx - 2, by + 3);
      ctx.quadraticCurveTo(bx + sway, by - 6, bx + 3 + sway, by - 11);
      ctx.strokeStyle = 'rgba(133, 214, 151, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    drawObstacleElevationShade(obs);
  }
  ctx.restore();
}

function drawPlant(p, viewerElev = 0) {
  const def = PLANT_DEFS[p.type];
  if (!def) return;
  const dScale = getRelativeDepthScale(viewerElev, getElevationAt(p.x, p.y));
  const r = def.radius * dScale;
  const spr = foodSprites[p.type];
  ctx.save();
  if (spr && spr.complete && spr.naturalWidth > 0) {
    ctx.drawImage(getCleanAssetDrawable(spr) || spr, p.x - r, p.y - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMeat(m, viewerElev = 0) {
  ctx.save();
  if (m.life < 12) ctx.globalAlpha = Math.max(0.2, m.life / 12);
  const dScale = getRelativeDepthScale(viewerElev, getElevationAt(m.x, m.y));
  const r = m.radius * dScale;
  if (typeof meatSprite !== 'undefined' && meatSprite.complete && meatSprite.naturalWidth > 0) {
    ctx.drawImage(getCleanAssetDrawable(meatSprite) || meatSprite, m.x - r, m.y - r, r * 2, r * 2);
  } else {
    ctx.beginPath();
    ctx.arc(m.x, m.y, r * 0.65, 0, Math.PI * 2);
    ctx.fillStyle = '#d93838';
    ctx.fill();
  }
  ctx.restore();
}

function drawBloodSpots() {
  if (typeof bloodSpots === 'undefined' || !Array.isArray(bloodSpots) || bloodSpots.length === 0) return;
  for (let b of bloodSpots) {
    const alpha = Math.max(0.08, Math.min(0.88, (b.life / (b.maxLife || 20)) * 0.88));
    ctx.save();
    ctx.fillStyle = `rgba(185, 22, 22, ${alpha.toFixed(3)})`;
    const s = Math.max(2, Math.round(b.r));
    ctx.fillRect(Math.round(b.x - s * 0.5), Math.round(b.y - s * 0.5), s, s);
    ctx.restore();
  }
}

function ensureSpawnPointsArray() {
  if (!Array.isArray(mapData.spawnPoints) || mapData.spawnPoints.length === 0) {
    const baseSp = mapData.spawn && typeof mapData.spawn.x === 'number' && typeof mapData.spawn.y === 'number'
      ? { x: mapData.spawn.x, y: mapData.spawn.y }
      : { x: 6000, y: 6000 };
    mapData.spawnPoints = [baseSp];
    mapData.spawn = { ...baseSp };
  }
}

function isSpawnPointAquatic(pt) {
  if (!pt) return false;
  const { c: c0, r: r0 } = worldToHex(pt.x, pt.y);
  if (mapData.tiles[r0 * GRID_COLS + c0] === 2) return true;
  const neighbors = getHexNeighborEdges(c0, r0);
  for (let nb of neighbors) {
    if (mapData.tiles[nb.r * GRID_COLS + nb.c] === 2) return true;
  }
  return false;
}

let spawnRoundRobinIndex = 0;

function getMatchedSpawnPoint(wantsAquatic, slotIndex = null) {
  ensureSpawnPointsArray();
  const matching = mapData.spawnPoints.filter(pt => isSpawnPointAquatic(pt) === Boolean(wantsAquatic));
  const pool = matching.length > 0 ? matching : mapData.spawnPoints;
  const pickIdx = typeof slotIndex === 'number'
    ? ((slotIndex % pool.length) + pool.length) % pool.length
    : (spawnRoundRobinIndex++) % pool.length;
  const chosen = pool[pickIdx];
  const spreadRadius = 45 + Math.random() * 95;
  const spreadAngle = Math.random() * Math.PI * 2;
  return {
    x: Math.max(90, Math.min(WORLD_W - 90, chosen.x + Math.cos(spreadAngle) * spreadRadius)),
    y: Math.max(90, Math.min(WORLD_H - 90, chosen.y + Math.sin(spreadAngle) * spreadRadius))
  };
}

function drawCeremonyPinMarker(pin, isEditor = false) {
  if (!pin || typeof pin.x !== 'number' || typeof pin.y !== 'number') return;
  const active = typeof isCeremonyActive === 'function' && isCeremonyActive();
  if (!isEditor && !active) return;

  ctx.save();
  const pulse = 0.65 + 0.35 * Math.sin(performance.now() * 0.008);
  ctx.beginPath();
  ctx.arc(pin.x, pin.y, active ? 34 + pulse * 10 : 26, 0, Math.PI * 2);
  ctx.fillStyle = active ? 'rgba(255, 215, 77, 0.22)' : 'rgba(255, 215, 77, 0.14)';
  ctx.fill();
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = '#ffd74d';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.moveTo(pin.x, pin.y - 18);
  ctx.lineTo(pin.x + 10, pin.y);
  ctx.lineTo(pin.x, pin.y + 18);
  ctx.lineTo(pin.x - 10, pin.y);
  ctx.closePath();
  ctx.fillStyle = '#ffd74d';
  ctx.fill();
  ctx.strokeStyle = '#181408';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3b0';
  ctx.fillText(active ? 'ASCENDANCE PIN' : 'CEREMONY PIN', pin.x, pin.y - 25);
  ctx.restore();
}

function drawDigSitesAndDens2D(player) {
  ctx.save();
  for (let ds of digSites) {
    ctx.beginPath();
    ctx.arc(ds.x, ds.y, ds.r * (0.55 + ds.progress * 0.15), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(24, 20, 16, 0.65)';
    ctx.fill();
    ctx.strokeStyle = '#e6a23c';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  for (let d of dens) {
    const denR = d.r || Math.max(42, (player?.radius || 21) + 16);
    ctx.beginPath();
    ctx.arc(d.x, d.y, denR, 0, Math.PI * 2);
    ctx.fillStyle = '#181410';
    ctx.fill();
    ctx.strokeStyle = d.ownerAccount && player && d.ownerAccount === player.ownerAccount ? '#6fd199' : '#c49a6c';
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }

  if (playerBed && player) {
    ctx.beginPath();
    ctx.arc(playerBed.x, playerBed.y, (player.radius || 21) + 8, 0, Math.PI * 2);
    ctx.strokeStyle = '#8ce673';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function getPlayerElevationLayer(player) {
  if (!player) return 0;
  if (typeof getEffectiveBiomeAt === 'function' && getEffectiveBiomeAt(player.x, player.y) === 2) {
    return 0;
  }
  if (typeof player.smoothedElev === 'number' && !Number.isNaN(player.smoothedElev)) {
    return player.smoothedElev;
  }
  if (typeof getElevationAt === 'function') {
    return getElevationAt(player.x, player.y);
  }
  return 0;
}

function drawElevationFogTint(elev) {
  const clampedElev = Math.max(-4, Math.min(4, Number(elev) || 0));
  if (clampedElev < 0) {
    const depthRatio = Math.min(1, Math.abs(clampedElev) / 4);
    const darkAlpha = Math.pow(depthRatio, 0.85) * 0.90;
    ctx.fillStyle = `rgba(8, 10, 14, ${darkAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  } else if (clampedElev > 0) {
    const highRatio = Math.min(1, clampedElev / 4);
    const sunAlpha = highRatio * 0.14;
    ctx.fillStyle = `rgba(255, 224, 115, ${sunAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function drawSwirlingFogScreen(nowMs, elev) {
  ctx.save();
  ctx.globalAlpha = 1;
  if (mapFogSprite.complete && mapFogSprite.naturalWidth > 0) {
    ctx.drawImage(mapFogSprite, 0, 0, W, H);
  } else {
    ctx.fillStyle = FOG_COLOR;
    ctx.fillRect(0, 0, W, H);
  }
  if (typeof elev === 'number' && !Number.isNaN(elev)) {
    drawElevationFogTint(elev);
  }
  ctx.restore();
}

function drawPlay2D(player) {
  ctx.globalAlpha = 1;
  const effVision = getEffectiveVisionRange(player);
  const sizePullback = 1 - Math.min(0.28, (player.radius - 14) * 0.008);
  const visionPullback = Math.min(1.05, Math.max(0.75, 380 / Math.max(90, effVision)));
  const targetZoom = Math.max(0.62, visionPullback * sizePullback);
  if (typeof player.smoothedPlayZoom !== 'number' || Number.isNaN(player.smoothedPlayZoom)) {
    player.smoothedPlayZoom = targetZoom;
  }
  const zoom = player.smoothedPlayZoom;
  const playerElev = getPlayerElevationLayer(player);

  drawSwirlingFogScreen(performance.now(), playerElev);

  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-player.x, -player.y);

  for (let rp of ripples) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
    ctx.strokeStyle = rp.color;
    ctx.globalAlpha = Math.max(0, rp.alpha);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  const ceremonyActive = typeof isCeremonyActive === 'function' && isCeremonyActive();
  const renderRadius = effVision + HEX_W;
  const r = renderRadius + 80;

  let clippedCone = false;
  if (!ceremonyActive) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.arc(
      player.x, player.y,
      effVision,
      player.angle - getEffectiveVisionAngle(player) / 2,
      player.angle + getEffectiveVisionAngle(player) / 2
    );
    ctx.closePath();
    ctx.clip();
    clippedCone = true;
  }

  drawTilesInView(player.x - r, player.y - r, player.x + r, player.y + r);
  drawCliffWallLinesInView(player.x - r, player.y - r, player.x + r, player.y + r);
  drawDigSitesAndDens2D(player);
  drawCeremonyPinMarker(mapData.ceremonyPin, false);
  drawBloodSpots();

  const renderRadiusSq = renderRadius * renderRadius;
  for (let p of plants) {
    if (climatePhase === 'drought' && !isInOasis(p.x, p.y)) continue;
    if (isPlantBuriedAndUnexposed(p)) continue;
    const dx = p.x - player.x;
    const dy = p.y - player.y;
    if (ceremonyActive || (dx * dx + dy * dy) <= renderRadiusSq) {
      drawPlant(p, playerElev);
    }
  }
  drawBuriedRootDepthIndicators(player.x - r, player.y - r, player.x + r, player.y + r);

  for (let m of meats) {
    const dx = m.x - player.x;
    const dy = m.y - player.y;
    if (ceremonyActive || (dx * dx + dy * dy) <= renderRadiusSq) {
      drawMeat(m, playerElev);
    }
  }

  const allCreatures = typeof getAllRenderedCreatures === 'function' ? getAllRenderedCreatures() : creatures;
  for (let i = 1; i < allCreatures.length; i++) {
    const c = allCreatures[i];
    if (!c || c.hp <= 0 || c.inDen) continue;
    const dx = c.x - player.x;
    const dy = c.y - player.y;
    const maxCreatureDist = renderRadius + (c.radius || 0);
    if (ceremonyActive || (dx * dx + dy * dy) <= maxCreatureDist * maxCreatureDist) {
      const cElev = getElevationAt(c.x, c.y);
      const isBuddy = Boolean((typeof playerGroupId !== 'undefined' && playerGroupId && c.isFriend) || c.isRemotePlayer);
      if (!ceremonyActive && !isBuddy && isHiddenByCaveStalker(player, c)) continue;
      if (!ceremonyActive && !isBuddy && Math.round(playerElev) < 0 && cElev > Math.round(playerElev)) continue;
      if (!ceremonyActive && !isBuddy && isSightBlockedByHigherTerrain(player.x, player.y, Math.round(playerElev), c.x, c.y, cElev)) continue;
      if (!ceremonyActive && !c.isRemotePlayer && !isBuddy && !c.isHidden && isSightBlockedByObstacle(player.x, player.y, c.x, c.y)) continue;
      drawCreatureSunShadow2D(c, playerElev);
      const eScale = c.isRemotePlayer ? 1.0 : getRelativeDepthScale(playerElev, cElev);
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(eScale, eScale);
      ctx.translate(-c.x, -c.y);
      drawCreature2D(c);
      drawEatingIndicator(c, c.x, c.y - c.radius - 12, 1);
      ctx.restore();
    }
  }

  for (let bp of breedPulses) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(bp.x, bp.y, bp.r, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 133, 192, ${bp.alpha})`;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  for (let obs of mapData.obstacles) {
    if (!ceremonyActive) {
      const dx = obs.x - player.x;
      const dy = obs.y - player.y;
      const maxObsDist = renderRadius + obs.r;
      if ((dx * dx + dy * dy) > maxObsDist * maxObsDist) continue;
    }
    drawObstacle2D(obs);
  }

  if (clippedCone) {
    ctx.restore();
  }

  // Draw grouped buddies & remote players respecting stealth/den & vision cone unless grouped
  for (let i = 1; i < allCreatures.length; i++) {
    const rc = allCreatures[i];
    if (!rc || rc.hp <= 0 || rc.inDen) continue;
    const isGrouped = Boolean((typeof playerGroupId !== 'undefined' && playerGroupId && rc.isFriend) || rc.isRemoteGroupMember);
    if (!rc.isRemotePlayer && !(typeof playerGroupId !== 'undefined' && playerGroupId && rc.isFriend)) continue;
    if (!ceremonyActive && !isGrouped && rc.isHidden) continue;
    const dist = Math.hypot(rc.x - player.x, rc.y - player.y);
    if (!ceremonyActive && !isGrouped && dist > effVision) continue;
    drawCreature2D(rc);
    drawEatingIndicator(rc, rc.x, rc.y - rc.radius - 12, 1);
  }

  let beaconTarget = null;
  let beaconColor = '#4dd2ff';
  if (climatePhase === 'warning' && typeof isFullAquatic === 'function' && isFullAquatic(player)) {
    beaconTarget = findNearestOasis(player.x, player.y, Infinity);
    beaconColor = '#6fd199';
  } else if (climatePhase === 'drought' && !player.inDen) {
    beaconTarget = findNearestOasisOrWater(player.x, player.y, 15);
    beaconColor = beaconTarget?.kind === 'oasis' ? '#6fd199' : '#4dd2ff';
  } else if ((player.earthMoversLevel || 0) > 0 && !player.inDen) {
    beaconTarget = findNearestBuriedRootCluster(player.x, player.y, 15);
    beaconColor = '#f5a623';
  }

  if (beaconTarget && beaconTarget.dist > 35) {
    const bAng = Math.atan2(beaconTarget.y - player.y, beaconTarget.x - player.x);
    const bDist = Math.min(beaconTarget.dist, (player.radius || 21) + 54);
    const bx = player.x + Math.cos(bAng) * bDist;
    const by = player.y + Math.sin(bAng) * bDist;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(bAng);
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-7, -7);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fillStyle = beaconColor;
    ctx.fill();
    ctx.restore();
  }

  if (!ceremonyActive) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.arc(
      player.x, player.y,
      effVision,
      player.angle - getEffectiveVisionAngle(player) / 2,
      player.angle + getEffectiveVisionAngle(player) / 2
    );
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  if (!player.inDen) {
    drawCreatureSunShadow2D(player, playerElev);
    drawCreature2D(player);
    drawPlayerSlopeIndicator2D(player);
    drawEatingIndicator(player, player.x, player.y - (player.radius || 21) - 12, 1);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawPlay25D(player) {
  drawPlay2D(player);
}

function drawTopographicLinesInEditor(minX, minY, maxX, maxY) {
  ensureElevationArray();
  const margin = HEX_R * 2.2;
  const startCol = Math.max(0, Math.floor((minX - margin) / HEX_W));
  const endCol = Math.min(GRID_COLS - 1, Math.ceil((maxX + margin) / HEX_W));
  const startRow = Math.max(0, Math.floor((minY - margin) / HEX_ROW_STEP));
  const endRow = Math.min(GRID_ROWS - 1, Math.ceil((maxY + margin) / HEX_ROW_STEP));

  ctx.save();
  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const idx = r * GRID_COLS + c;
      const e = Math.max(-4, Math.min(4, Number(mapData.elevation[idx] || 0)));
      const center = getHexCenter(c, r);
      const verts = getPointyHexVertices(center.x, center.y, HEX_R);
      const edges = getHexNeighborEdges(c, r);

      for (let ed of edges) {
        const eN = Math.max(-4, Math.min(4, Number(mapData.elevation[ed.r * GRID_COLS + ed.c] || 0)));
        if (e !== eN) {
          const steps = Math.abs(e - eN);
          const isRising = eN > e;
          const pA = verts[ed.v0];
          const pB = verts[ed.v1];
          const midX = (pA.x + pB.x) * 0.5;
          const midY = (pA.y + pB.y) * 0.5;
          const toCenterX = (center.x - midX) / HEX_R;
          const toCenterY = (center.y - midY) / HEX_R;

          ctx.strokeStyle = isRising ? 'rgba(248, 220, 134, 0.85)' : 'rgba(130, 202, 255, 0.80)';
          ctx.lineWidth = Math.max(1.0, Math.min(3.5, 1.6 / Math.max(0.35, cam.zoom)));
          for (let s = 1; s <= steps; s++) {
            const frac = s / (steps + 1);
            const shift = (isRising ? (1 - frac) : frac) * 14;
            const sx = toCenterX * shift;
            const sy = toCenterY * shift;
            ctx.beginPath();
            ctx.moveTo(pA.x + sx, pA.y + sy);
            ctx.lineTo(pB.x + sx, pB.y + sy);
            ctx.stroke();
          }
        }
      }

      if (e !== 0 && cam.zoom >= 0.25) {
        ctx.fillStyle = e > 0 ? 'rgba(248, 220, 134, 0.88)' : 'rgba(130, 202, 255, 0.88)';
        ctx.font = `${Math.max(10, Math.round(11 / Math.max(0.4, cam.zoom)))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`L${e > 0 ? '+' : ''}${e}`, center.x, center.y);
      }
    }
  }
  ctx.restore();
}

function drawEditor() {
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#14171a';
  ctx.fillRect(0, 0, W, H);

  ctx.translate(W / 2, H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  const halfW = (W / 2) / cam.zoom;
  const halfH = (H / 2) / cam.zoom;
  drawTilesInView(cam.x - halfW, cam.y - halfH, cam.x + halfW, cam.y + halfH);
  drawTopographicLinesInEditor(cam.x - halfW, cam.y - halfH, cam.x + halfW, cam.y + halfH);
  drawCliffWallLinesInView(cam.x - halfW, cam.y - halfH, cam.x + halfW, cam.y + halfH);

  ctx.strokeStyle = '#ff6b6b';
  ctx.lineWidth = 4 / cam.zoom;
  ctx.strokeRect(0, 0, WORLD_W, WORLD_H);

  for (let obs of mapData.obstacles) {
    drawObstacle2D(obs);
  }

  ensureSpawnPointsArray();
  const dotR = Math.max(8, 12 / Math.max(0.25, cam.zoom));
  mapData.spawnPoints.forEach((sp) => {
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, dotR, 0, Math.PI * 2);
    ctx.fillStyle = '#e6c24d';
    ctx.fill();
    ctx.strokeStyle = '#181b20';
    ctx.lineWidth = Math.max(1.5, 2 / Math.max(0.35, cam.zoom));
    ctx.stroke();
  });

  drawCeremonyPinMarker(mapData.ceremonyPin, true);

  ctx.beginPath();
  const previewR = (activeTool === 'rock' || activeTool === 'bush' || activeTool === 'grass_tree' || activeTool === 'jungle_tree')
    ? ((activeTool === 'grass_tree' || activeTool === 'jungle_tree') ? (48 + brushSize * 14) : (25 + brushSize * 12))
    : (brushSize - 0.5) * HEX_W;
  ctx.arc(mouseWorld.x, mouseWorld.y, Math.max(20, previewR), 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2 / cam.zoom;
  ctx.stroke();

  ctx.restore();
}
