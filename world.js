// world.js — Pointy-top hex grid (76x80, tileSize 159, hex_pointy), ./asset_tiles/*.png sprites, elevation/sight/fog, and obstacles
const WorldRenderer = (() => {
  const HEX_R = 92;
  const HEX_W = Math.sqrt(3) * HEX_R;        // ~159.35 units
  const HEX_H = 2 * HEX_R;                   // 184 units
  const HEX_ROW_STEP = 1.5 * HEX_R;          // 138 units
  const TILE_SIZE = Math.round(HEX_W);       // 159
  const GRID_COLS = 76;
  const GRID_ROWS = 80;
  const WORLD_W = Math.round((GRID_COLS + 0.5) * HEX_W);
  const WORLD_H = Math.round((GRID_ROWS - 1) * HEX_ROW_STEP + HEX_H);

  const BIOME_NAMES = ['grass', 'jungle', 'water', 'mountain', 'dirt'];
  const BIOME_FALLBACK_RGB = [
    [45, 71, 57],   // 0: grass
    [28, 54, 39],   // 1: jungle
    [34, 75, 110],  // 2: water
    [75, 79, 86],   // 3: mountain
    [89, 66, 43]    // 4: dirt / dried riverbed
  ];

  const ASSET_BASE = './asset_tiles';
  const sprites = {};
  ['grass', 'jungle', 'water', 'mountain', 'dirt', 'grass_tree', 'jungle_tree', 'tallgrass', 'boulder', 'meat', 'map_fog'].forEach((name) => {
    const img = new Image();
    img.src = `${ASSET_BASE}/${name}.png`;
    sprites[name] = img;
  });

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
        const d2 = (sx - center.x) ** 2 + (sy - center.y) ** 2;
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

  function tracePointyHexPath(ctx, cx, cy, radius = HEX_R) {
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

  function getBiomeAt(mapData, x, y) {
    if (!mapData || !Array.isArray(mapData.tiles)) return 0;
    const idx = getHexIndexAt(x, y);
    return Number(mapData.tiles[idx] ?? 0);
  }

  function getElevationAt(mapData, x, y) {
    if (!mapData || !Array.isArray(mapData.elevation)) return 0;
    const idx = getHexIndexAt(x, y);
    return Math.max(-4, Math.min(4, Number(mapData.elevation[idx] ?? 0)));
  }

  function getTileAtWorld(worldMeta, px, py) {
    if (!worldMeta || !Array.isArray(worldMeta.tiles) || worldMeta.tiles.length === 0) return null;
    const { c, r } = worldToHex(px, py);
    const idx = r * GRID_COLS + c;
    const biomeId = Number(worldMeta.tiles[idx] ?? 0);
    const elev = Array.isArray(worldMeta.elevation) ? Number(worldMeta.elevation[idx] ?? 0) : 0;
    return {
      x: c,
      y: r,
      biome: BIOME_NAMES[biomeId] || 'grass',
      biomeId,
      elev
    };
  }

  function isCreatureInCover(worldMeta, creature) {
    if (!worldMeta || !creature) return false;
    const biomeId = getBiomeAt(worldMeta, creature.x, creature.y);
    if (biomeId === 2 && (creature.traits?.aquatic || 0) >= 1 && creature.sneaking) {
      return true;
    }
    const objs = worldMeta.obstacles || worldMeta.objects || [];
    for (const obj of objs) {
      if (obj.type === 'bush' || obj.type === 'tall_grass' || obj.type === 'tallgrass' || obj.type === 'grass_tree' || obj.type === 'jungle_tree') {
        if (Math.hypot(obj.x - creature.x, obj.y - creature.y) <= (obj.r || 28) + 20) return true;
      }
    }
    return false;
  }

  function canTraverseStep(fromTile, toTile, creature) {
    if (!fromTile || !toTile) return true;
    const fromElev = fromTile.biome === 'water' && !(creature?.traits?.aquatic >= 1 && creature?.diving) ? 0 : fromTile.elev;
    const toElev = toTile.biome === 'water' && !(creature?.traits?.aquatic >= 1 && creature?.diving) ? 0 : toTile.elev;
    return Math.abs(toElev - fromElev) <= 2;
  }

  function getEffectiveVision(me, tileElev, tileBiome) {
    const baseVision = me.stats ? me.stats.baseVision : 420;
    const baseConeDeg = me.stats ? me.stats.baseConeDeg : 85;
    const isAquatic = me.traits && me.traits.aquatic >= 1;

    let effElev = (tileBiome === 'water' && !me.diving) ? 0 : tileElev;

    if (isAquatic && me.diving && effElev < 0) {
      return { range: baseVision, coneRad: (baseConeDeg * Math.PI) / 180 };
    }

    if (me.traits && me.traits.caveStalker) {
      if (effElev <= -4) {
        return { range: baseVision, coneRad: ((baseConeDeg + 20) * Math.PI) / 180 };
      }
      const penalty = Math.max(0.45, 1 - (effElev + 4) * 0.1);
      return { range: baseVision * penalty, coneRad: ((baseConeDeg * penalty) * Math.PI) / 180 };
    }

    let rangeMult = 1.0;
    let coneMult = 1.0;
    if (effElev > 0) {
      rangeMult = 1 + effElev * 0.25;
      coneMult = 1 + effElev * 0.10;
    } else if (effElev < 0) {
      rangeMult = Math.max(0.25, 1 - Math.abs(effElev) * 0.1875);
      coneMult = Math.max(0.60, 1 - Math.abs(effElev) * 0.10);
    }

    return {
      range: baseVision * rangeMult,
      coneRad: ((baseConeDeg * coneMult) * Math.PI) / 180
    };
  }

  function isOccludedByHigherTerrain(worldMeta, viewer, target, viewerElev, targetElev) {
    if (!worldMeta || !Array.isArray(worldMeta.elevation)) return false;
    if (target.traits && target.traits.caveStalker && targetElev <= -4 && (viewerElev - targetElev) >= 1) {
      return true;
    }
    if (targetElev <= viewerElev) return false;

    const steps = 8;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = viewer.x + (target.x - viewer.x) * t;
      const sy = viewer.y + (target.y - viewer.y) * t;
      const midElev = getElevationAt(worldMeta, sx, sy);
      if (midElev > viewerElev && midElev >= targetElev) {
        return true;
      }
    }
    return false;
  }

  function drawWorld(ctx, canvas, mapData, me, foods, fish, camera) {
    if (!mapData || !Array.isArray(mapData.tiles) || mapData.tiles.length === 0 || !me) return;
    const zoom = camera && camera.zoom ? camera.zoom : 1.0;
    const camX = camera && typeof camera.x === 'number' ? camera.x : me.x;
    const camY = camera && typeof camera.y === 'number' ? camera.y : me.y;

    const halfW = (canvas.width * 0.5) / zoom + HEX_R * 2.2;
    const halfH = (canvas.height * 0.5) / zoom + HEX_R * 2.2;
    const startCol = Math.max(0, Math.floor((camX - halfW) / HEX_W));
    const endCol = Math.min(GRID_COLS - 1, Math.ceil((camX + halfW) / HEX_W));
    const startRow = Math.max(0, Math.floor((camY - halfH) / HEX_ROW_STEP));
    const endRow = Math.min(GRID_ROWS - 1, Math.ceil((camY + halfH) / HEX_ROW_STEP));

    for (let r = startRow; r <= endRow; r++) {
      for (let c = startCol; c <= endCol; c++) {
        const idx = r * GRID_COLS + c;
        const { x: tx, y: ty } = getHexCenter(c, r);
        const biome = Number(mapData.tiles[idx] ?? 0);
        const elev = Math.max(-4, Math.min(4, Number(mapData.elevation?.[idx] ?? 0)));
        const rot = Number(mapData.tileRotations?.[idx] || 0);
        const spriteName = BIOME_NAMES[biome] || 'grass';
        const img = sprites[spriteName];

        ctx.save();
        tracePointyHexPath(ctx, tx, ty, HEX_R + 0.6);
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.clip();
          ctx.translate(tx, ty);
          if (rot !== 0) ctx.rotate(rot);
          const drawSize = HEX_H * 1.12;
          ctx.drawImage(img, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
          if (elev !== 0) {
            ctx.fillStyle = elev > 0
              ? `rgba(255, 255, 255, ${Math.min(0.28, elev * 0.06)})`
              : `rgba(0, 0, 0, ${Math.min(0.55, Math.abs(elev) * 0.12)})`;
            ctx.fillRect(-drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
          }
        } else {
          const [br, bg, bb] = BIOME_FALLBACK_RGB[biome] || BIOME_FALLBACK_RGB[0];
          const shade = 1 + elev * 0.08;
          ctx.fillStyle = `rgb(${Math.max(10, Math.min(255, Math.round(br * shade)))}, ${Math.max(10, Math.min(255, Math.round(bg * shade)))}, ${Math.max(10, Math.min(255, Math.round(bb * shade)))})`;
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Draw Foods
    for (const f of (foods || [])) {
      if (Math.abs(f.x - camX) > halfW || Math.abs(f.y - camY) > halfH) continue;
      if (f.type === 'meat' && sprites.meat && sprites.meat.complete && sprites.meat.naturalWidth > 0) {
        ctx.drawImage(sprites.meat, f.x - 12, f.y - 12, 24, 24);
      } else {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.type === 'meat' ? 8 : 6, 0, Math.PI * 2);
        ctx.fillStyle = f.type === 'meat' ? '#ef4444' : (f.type === 'roots' ? '#d97706' : (f.type === 'jungle_fruit' ? '#f59e0b' : '#6fd199'));
        ctx.fill();
      }
    }

    // Draw Mobile Food (Fish)
    for (const fi of (fish || [])) {
      if (Math.abs(fi.x - camX) > halfW || Math.abs(fi.y - camY) > halfH) continue;
      ctx.save();
      ctx.translate(fi.x, fi.y);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw Obstacles (rock/boulder, bush/tallgrass, grass_tree, jungle_tree)
    const obstacles = mapData.obstacles || mapData.objects || [];
    for (const obs of obstacles) {
      if (Math.abs(obs.x - camX) > halfW || Math.abs(obs.y - camY) > halfH) continue;
      const key = obs.type === 'rock' ? 'boulder' : (obs.type === 'bush' || obs.type === 'tall_grass' ? 'tallgrass' : obs.type);
      const img = sprites[key];
      ctx.save();
      ctx.translate(obs.x, obs.y);
      if (obs.rot) ctx.rotate(obs.rot);
      if (img && img.complete && img.naturalWidth > 0) {
        const d = (obs.r || 24) * 2.2;
        ctx.drawImage(img, -d * 0.5, -d * 0.5, d, d);
      } else {
        ctx.fillStyle = (obs.type === 'rock' || obs.type === 'boulder') ? '#6b7280' : '#2f6f44';
        ctx.beginPath();
        ctx.arc(0, 0, obs.r || 22, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawElevationFogAndSightCone(ctx, canvas, me, smoothedVision, tileElev, cameraZoom = 1.0) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const rangePx = Math.max(70, smoothedVision.range * cameraZoom);
    const halfCone = smoothedVision.coneRad / 2;

    let fogRgb = '12, 15, 20';
    let fogAlpha = 0.88;
    if (tileElev < 0 && !(me.traits && me.traits.aquatic >= 1 && me.diving)) {
      fogRgb = '4, 6, 10';
      fogAlpha = Math.min(0.96, 0.86 + Math.abs(tileElev) * 0.025);
    } else if (tileElev > 0) {
      fogRgb = '36, 34, 26';
      fogAlpha = Math.max(0.76, 0.88 - tileElev * 0.03);
    }

    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, canvas.height);
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, rangePx, me.angle - halfCone, me.angle + halfCone);
    ctx.closePath();
    ctx.moveTo(cx + 48, cy);
    ctx.arc(cx, cy, 48, 0, Math.PI * 2);
    ctx.closePath();

    ctx.fillStyle = `rgba(${fogRgb}, ${fogAlpha})`;
    ctx.fill('evenodd');

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, rangePx, me.angle - halfCone, me.angle + halfCone);
    ctx.closePath();
    ctx.fillStyle = tileElev > 0 ? 'rgba(255, 244, 214, 0.05)' : 'rgba(255, 255, 255, 0.03)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }

  return {
    HEX_R,
    HEX_W,
    HEX_H,
    HEX_ROW_STEP,
    TILE_SIZE,
    GRID_COLS,
    GRID_ROWS,
    WORLD_W,
    WORLD_H,
    getHexCenter,
    worldToHex,
    getHexIndexAt,
    getBiomeAt,
    getElevationAt,
    getTileAtWorld,
    isCreatureInCover,
    canTraverseStep,
    getEffectiveVision,
    isOccludedByHigherTerrain,
    drawWorld,
    drawElevationFogAndSightCone
  };
})();
