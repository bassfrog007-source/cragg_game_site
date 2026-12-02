// world.js — Terrain rendering, fog-of-war outside sight cone, elevation sight/fog rules, asset_tiles loader, and objects/food
const WorldRenderer = (() => {
  const assetImage = new Image();
  let assetLoaded = false;
  assetImage.src = 'asset_tiles.png';
  assetImage.onload = () => { assetLoaded = true; };

  const BIOME_COLORS = {
    grass: [44, 98, 56],
    jungle: [28, 72, 46],
    mountain: [82, 86, 94],
    water: [26, 78, 128],
    dirt: [96, 74, 52]
  };

  function getTileAtWorld(worldMeta, px, py) {
    if (!worldMeta || !Array.isArray(worldMeta.tiles) || worldMeta.tiles.length === 0) return null;
    const ts = worldMeta.tileSize || 150;
    const tx = Math.max(0, Math.min(worldMeta.width - 1, Math.floor(px / ts)));
    const ty = Math.max(0, Math.min(worldMeta.height - 1, Math.floor(py / ts)));
    return worldMeta.tiles[ty * worldMeta.width + tx] || null;
  }

  function isCreatureInCover(worldMeta, creature) {
    if (!worldMeta || !creature) return false;
    const tile = getTileAtWorld(worldMeta, creature.x, creature.y);
    if (tile && tile.biome === 'water' && (creature.traits?.aquatic || 0) >= 1 && creature.sneaking) {
      return true;
    }
    const objs = worldMeta.objects || [];
    for (const obj of objs) {
      if (obj.type === 'tall_grass' || obj.type === 'grass_tree' || obj.type === 'jungle_tree') {
        if (Math.hypot(obj.x - creature.x, obj.y - creature.y) <= 44) return true;
      }
    }
    return false;
  }

  function canTraverseStep(fromTile, toTile, creature) {
    if (!fromTile || !toTile) return true;
    const fromElev = fromTile.biome === 'water' && !(creature?.traits?.aquatic >= 1 && creature?.diving) ? 0 : fromTile.elev;
    const toElev = toTile.biome === 'water' && !(creature?.traits?.aquatic >= 1 && creature?.diving) ? 0 : toTile.elev;
    const maxStep = 1 + Math.max(0, creature?.traits?.earthMovers || 0) * 0.5;
    return Math.abs(toElev - fromElev) <= maxStep;
  }

  function adjustColorForElevation(rgb, elev) {
    const factor = elev > 0 ? 1 + elev * 0.08 : 1.0;
    return `rgb(${Math.min(255, Math.round(rgb[0] * factor))}, ${Math.min(255, Math.round(rgb[1] * factor))}, ${Math.min(255, Math.round(rgb[2] * factor))})`;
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
    if (!worldMeta || !Array.isArray(worldMeta.tiles) || worldMeta.tiles.length === 0) return false;
    if (target.traits && target.traits.caveStalker && targetElev <= -4 && (viewerElev - targetElev) >= 1) {
      return true;
    }
    if (targetElev <= viewerElev) return false;

    const steps = 8;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = viewer.x + (target.x - viewer.x) * t;
      const sy = viewer.y + (target.y - viewer.y) * t;
      const tx = Math.max(0, Math.min(worldMeta.width - 1, Math.floor(sx / worldMeta.tileSize)));
      const ty = Math.max(0, Math.min(worldMeta.height - 1, Math.floor(sy / worldMeta.tileSize)));
      const midTile = worldMeta.tiles[ty * worldMeta.width + tx];
      if (midTile && midTile.elev > viewerElev && midTile.elev >= targetElev) {
        return true;
      }
    }
    return false;
  }

  function drawWorld(ctx, canvas, worldMeta, me, foods, fish, cameraZoom) {
    if (!worldMeta || !Array.isArray(worldMeta.tiles) || worldMeta.tiles.length === 0 || !me) return;
    const ts = worldMeta.tileSize || 150;
    const halfW = (canvas.width / 2) / cameraZoom;
    const halfH = (canvas.height / 2) / cameraZoom;

    const minTx = Math.max(0, Math.floor((me.x - halfW) / ts) - 1);
    const maxTx = Math.min(worldMeta.width - 1, Math.ceil((me.x + halfW) / ts) + 1);
    const minTy = Math.max(0, Math.floor((me.y - halfH) / ts) - 1);
    const maxTy = Math.min(worldMeta.height - 1, Math.ceil((me.y + halfH) / ts) + 1);

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        const tile = worldMeta.tiles[ty * worldMeta.width + tx];
        if (!tile) continue;
        const baseRgb = BIOME_COLORS[tile.biome] || BIOME_COLORS.grass;
        ctx.fillStyle = adjustColorForElevation(baseRgb, tile.elev);
        ctx.fillRect(tx * ts, ty * ts, ts + 1, ts + 1);

        if (tile.elev !== 0) {
          ctx.strokeStyle = tile.elev > 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.35)';
          ctx.lineWidth = Math.abs(tile.elev) >= 2 ? 3.5 : 2;
          ctx.strokeRect(tx * ts + 1, ty * ts + 1, ts - 2, ts - 2);
        }
      }
    }

    for (const f of (foods || [])) {
      if (f.x < me.x - halfW || f.x > me.x + halfW || f.y < me.y - halfH || f.y > me.y + halfH) continue;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.type === 'meat' ? 8 : 6, 0, Math.PI * 2);
      ctx.fillStyle = f.type === 'meat' ? '#ef4444' : (f.type === 'roots' ? '#d97706' : (f.type === 'jungle_fruit' ? '#f59e0b' : '#6fd199'));
      ctx.fill();
    }

    for (const fi of (fish || [])) {
      if (fi.x < me.x - halfW || fi.x > me.x + halfW || fi.y < me.y - halfH || fi.y > me.y + halfH) continue;
      ctx.save();
      ctx.translate(fi.x, fi.y);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const obj of (worldMeta.objects || [])) {
      if (obj.x < me.x - halfW || obj.x > me.x + halfW || obj.y < me.y - halfH || obj.y > me.y + halfH) continue;
      if (assetLoaded && assetImage.width > 0) {
        ctx.drawImage(assetImage, 0, 0, 64, 64, obj.x - 24, obj.y - 24, 48, 48);
      } else {
        ctx.fillStyle = obj.type === 'boulder' ? '#6b7280' : (obj.type === 'tall_grass' ? 'rgba(111, 209, 153, 0.45)' : '#1e4d2b');
        ctx.beginPath();
        ctx.arc(obj.x, obj.y, obj.type === 'boulder' ? 20 : 26, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawElevationFogAndSightCone(ctx, canvas, me, smoothedVision, tileElev, cameraZoom = 1.0) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const rangePx = Math.max(70, smoothedVision.range * cameraZoom);
    const halfCone = smoothedVision.coneRad / 2;

    // 1. Fog covering everything outside the player's sight cone & close proximity awareness ring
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
    // Cut out sight cone
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, rangePx, me.angle - halfCone, me.angle + halfCone);
    ctx.closePath();
    // Cut out small immediate body ring so the creature itself and immediate surroundings are clear
    ctx.moveTo(cx + 48, cy);
    ctx.arc(cx, cy, 48, 0, Math.PI * 2);
    ctx.closePath();

    ctx.fillStyle = `rgba(${fogRgb}, ${fogAlpha})`;
    ctx.fill('evenodd');

    // 2. Subtle sight cone edge & light tint inside cone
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
    getTileAtWorld,
    isCreatureInCover,
    canTraverseStep,
    getEffectiveVision,
    isOccludedByHigherTerrain,
    drawWorld,
    drawElevationFogAndSightCone
  };
})();
