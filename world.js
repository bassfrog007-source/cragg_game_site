// world.js — Terrain rendering, elevation sight/fog rules, asset_tiles loader, and objects/food
const WorldRenderer = (() => {
  const assetImage = new Image();
  let assetLoaded = false;
  assetImage.src = 'asset_tiles.png'; // Sourced from asset_tiles in GitHub
  assetImage.onload = () => { assetLoaded = true; };

  const BIOME_COLORS = {
    grass: [58, 125, 68],
    jungle: [34, 85, 52],
    mountain: [115, 112, 108],
    water: [32, 104, 168],
    dirt: [122, 92, 62]
  };

  function adjustColorForElevation(rgb, elev) {
    // Positive elevation (+1..+4) shifts along a slightly lighter gradient
    const factor = elev > 0 ? 1 + elev * 0.08 : 1.0;
    return `rgb(${Math.min(255, Math.round(rgb[0] * factor))}, ${Math.min(255, Math.round(rgb[1] * factor))}, ${Math.min(255, Math.round(rgb[2] * factor))})`;
  }

  function getEffectiveVision(me, tileElev, tileBiome) {
    const baseVision = me.stats ? me.stats.baseVision : 420;
    const baseConeDeg = me.stats ? me.stats.baseConeDeg : 85;
    const isAquatic = me.traits && me.traits.aquatic >= 1;

    // Water tiles act as level 0 unless diving
    let effElev = (tileBiome === 'water' && !me.diving) ? 0 : tileElev;

    // Aquatic diving keeps sight normal (does not shrink)
    if (isAquatic && me.diving && effElev < 0) {
      return { range: baseVision, coneRad: (baseConeDeg * Math.PI) / 180 };
    }

    // Cave Stalker inverts depth sight (full normal sight at -4, reduced at 0 or higher)
    if (me.traits && me.traits.caveStalker) {
      if (effElev <= -4) {
        return { range: baseVision, coneRad: ((baseConeDeg + 20) * Math.PI) / 180 };
      }
      const penalty = Math.max(0.45, 1 - (effElev + 4) * 0.1);
      return { range: baseVision * penalty, coneRad: ((baseConeDeg * penalty) * Math.PI) / 180 };
    }

    // Standard elevation scaling (+10% cone / +25% range per positive level; -10% cone / -18.75% range per negative level)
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
    if (!worldMeta || !worldMeta.tiles) return false;
    // Cave Stalker at -4 stays hidden from higher ground (viewerElev - targetElev >= 1)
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
    if (!worldMeta || !worldMeta.tiles || !me) return;
    const ts = worldMeta.tileSize;
    const halfW = (canvas.width / 2) / cameraZoom;
    const halfH = (canvas.height / 2) / cameraZoom;

    const minTx = Math.max(0, Math.floor((me.x - halfW) / ts) - 1);
    const maxTx = Math.min(worldMeta.width - 1, Math.ceil((me.x + halfW) / ts) + 1);
    const minTy = Math.max(0, Math.floor((me.y - halfH) / ts) - 1);
    const maxTy = Math.min(worldMeta.height - 1, Math.ceil((me.y + halfH) / ts) + 1);

    // Draw visible tiles
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        const tile = worldMeta.tiles[ty * worldMeta.width + tx];
        if (!tile) continue;
        const baseRgb = BIOME_COLORS[tile.biome] || BIOME_COLORS.grass;
        ctx.fillStyle = adjustColorForElevation(baseRgb, tile.elev);
        ctx.fillRect(tx * ts, ty * ts, ts + 1, ts + 1);

        if (tile.elev !== 0) {
          ctx.strokeStyle = tile.elev > 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.28)';
          ctx.lineWidth = 2;
          ctx.strokeRect(tx * ts + 1, ty * ts + 1, ts - 2, ts - 2);
        }
      }
    }

    // Draw Foods
    for (const f of foods) {
      if (f.x < me.x - halfW || f.x > me.x + halfW || f.y < me.y - halfH || f.y > me.y + halfH) continue;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.type === 'meat' ? 8 : 6, 0, Math.PI * 2);
      ctx.fillStyle = f.type === 'meat' ? '#ef4444' : (f.type === 'roots' ? '#d97706' : (f.type === 'jungle_fruit' ? '#f59e0b' : '#4ade80'));
      ctx.fill();
    }

    // Draw Mobile Food (Fish)
    for (const fi of fish) {
      if (fi.x < me.x - halfW || fi.x > me.x + halfW || fi.y < me.y - halfH || fi.y > me.y + halfH) continue;
      ctx.save();
      ctx.translate(fi.x, fi.y);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw Objects (boulders, tall_grass, grass_tree, jungle_tree)
    for (const obj of worldMeta.objects) {
      if (obj.x < me.x - halfW || obj.x > me.x + halfW || obj.y < me.y - halfH || obj.y > me.y + halfH) continue;
      if (assetLoaded && assetImage.width > 0) {
        ctx.drawImage(assetImage, 0, 0, 64, 64, obj.x - 24, obj.y - 24, 48, 48);
      } else {
        ctx.fillStyle = obj.type === 'boulder' ? '#6b7280' : (obj.type === 'tall_grass' ? 'rgba(132, 204, 22, 0.55)' : '#15803d');
        ctx.beginPath();
        ctx.arc(obj.x, obj.y, obj.type === 'boulder' ? 20 : 26, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawElevationFogAndSightCone(ctx, canvas, me, smoothedVision, tileElev) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Elevation fog tint (nearly black at -4, subtle warm light tint above 0)
    if (tileElev < 0 && !(me.traits && me.traits.aquatic >= 1 && me.diving)) {
      const darkness = Math.min(0.86, Math.abs(tileElev) * 0.215);
      ctx.fillStyle = `rgba(4, 6, 12, ${darkness})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else if (tileElev > 0) {
      const warmth = Math.min(0.16, tileElev * 0.04);
      ctx.fillStyle = `rgba(255, 244, 214, ${warmth})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Subtle vision cone arc indicator around player center
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, smoothedVision.range, me.angle - smoothedVision.coneRad / 2, me.angle + smoothedVision.coneRad / 2);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fill();
    ctx.restore();
  }

  return {
    getEffectiveVision,
    isOccludedByHigherTerrain,
    drawWorld,
    drawElevationFogAndSightCone
  };
})();
