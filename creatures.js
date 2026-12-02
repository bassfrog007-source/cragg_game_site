// creatures.js — Diet shapes & base colors, customLook, elevation depth scale, cover translucency, speed-scaled feet & bars
const CreatureRenderer = (() => {
  const DIET_BASE_COLORS = {
    carnivore: '#e63946',
    herbivore: '#2a9d8f',
    omnivore: '#e6c24d'
  };

  function defaultCustomLook(diet = 'omnivore') {
    const baseColor = DIET_BASE_COLORS[diet] || DIET_BASE_COLORS.omnivore;
    return {
      hullColor: baseColor,
      patternColor: '#e6c24d',
      marking: 'solid',
      tail: {
        animate: true,
        color: baseColor,
        shape: 'tapered',
        w: 1.0,
        l: 1.0,
        x: 0,
        y: 0,
        rot: 0
      },
      feet: {
        show: true,
        color: baseColor,
        shape: diet === 'carnivore' ? 'claws' : (diet === 'herbivore' ? 'hooves' : 'paws'),
        size: 14,
        spread: 1.0,
        frontX: 0.35,
        backX: -0.4
      },
      armorPieces: [
        { shape: 'curved_plate', color: '#94a3b8', angle: 0, offset: 1.0, w: 1.0, l: 1.0 },
        { shape: 'curved_plate', color: '#94a3b8', angle: 60, offset: 1.0, w: 1.0, l: 1.0 },
        { shape: 'curved_plate', color: '#94a3b8', angle: 120, offset: 1.0, w: 1.0, l: 1.0 },
        { shape: 'curved_plate', color: '#94a3b8', angle: 180, offset: 1.0, w: 1.0, l: 1.0 },
        { shape: 'curved_plate', color: '#94a3b8', angle: 240, offset: 1.0, w: 1.0, l: 1.0 },
        { shape: 'curved_plate', color: '#94a3b8', angle: 300, offset: 1.0, w: 1.0, l: 1.0 }
      ],
      finPairs: [
        { animate: true, color: '#38bdf8', x: 0.15, y: 0.85, rot: 20, w: 1.0, l: 1.0 },
        { animate: true, color: '#38bdf8', x: -0.25, y: 0.85, rot: 28, w: 0.9, l: 0.9 }
      ],
      bars: {
        hp: { style: 'straight', x: 0, y: -42, rot: 0, arcR: 48 },
        water: { style: 'straight', x: 0, y: -35, rot: 0, arcR: 42 },
        stamina: { style: 'straight', x: 0, y: -28, rot: 0, arcR: 36 }
      }
    };
  }

  function ensureCustomLook(creature) {
    if (!creature) return defaultCustomLook('omnivore');
    const base = defaultCustomLook(creature.diet || 'omnivore');
    const cur = creature.customLook || creature.style || {};
    const merged = {
      ...base,
      ...cur,
      tail: { ...base.tail, ...(cur.tail || {}) },
      feet: { ...base.feet, ...(cur.feet || {}) },
      bars: {
        hp: { ...base.bars.hp, ...(cur.bars && cur.bars.hp ? cur.bars.hp : {}) },
        water: { ...base.bars.water, ...(cur.bars && cur.bars.water ? cur.bars.water : {}) },
        stamina: { ...base.bars.stamina, ...(cur.bars && cur.bars.stamina ? cur.bars.stamina : {}) }
      }
    };
    if (!Array.isArray(merged.armorPieces) || merged.armorPieces.length < 6) {
      merged.armorPieces = base.armorPieces.map((def, i) => ({ ...def, ...(cur.armorPieces && cur.armorPieces[i] ? cur.armorPieces[i] : {}) }));
    }
    if (!Array.isArray(merged.finPairs) || merged.finPairs.length < 2) {
      merged.finPairs = base.finPairs.map((def, i) => ({ ...def, ...(cur.finPairs && cur.finPairs[i] ? cur.finPairs[i] : {}) }));
    }
    creature.customLook = merged;
    return merged;
  }

  function getUnlockedArmorCount(creature) {
    const armorLvl = Math.max(0, (creature && creature.traits && creature.traits.armor) || 0);
    return Math.min(6, armorLvl);
  }

  function getUnlockedFinPairCount(creature) {
    const aqLvl = (creature && creature.traits && creature.traits.aquatic) || 0;
    if (aqLvl <= 0) return 0;
    return aqLvl >= 6 ? 2 : 1;
  }

  function getElevationDepthScale(elev = 0, isDiving = false, aquaticLvl = 0) {
    if (aquaticLvl >= 1 && isDiving) {
      return 1.0;
    }
    if (elev > 0) return Math.min(1.16, 1 + elev * 0.04);
    if (elev < 0) return Math.max(0.82, 1 + elev * 0.045);
    return 1.0;
  }

  function getEvolutionHullMetrics(c, elev = 0) {
    const tr = c.traits || {};
    const stats = c.stats || {};
    const depthScale = getElevationDepthScale(elev, !!c.diving, tr.aquatic || 0);
    const radius = (stats.radius || Math.max(12, Math.min(56, 30 + (tr.bodyMass || 0) * 2.2))) * depthScale;
    const maxSpeed = stats.baseSpeed || 180;
    const speedRatio = maxSpeed / 180;
    const stretchX = Math.max(0.75, Math.min(1.45, 1 + (speedRatio - 1) * 0.9 + (tr.movementSpeed || 0) * 0.02));
    const stretchY = Math.max(0.78, Math.min(1.25, 1 - (tr.movementSpeed || 0) * 0.012));
    const lineWidth = Math.max(2, (3 + (tr.bodyMass || 0) * 0.35) * depthScale);
    return { radius, stretchX, stretchY, lineWidth, depthScale };
  }

  function traceHullPath(ctx, diet, r) {
    ctx.beginPath();
    if (diet === 'carnivore') {
      ctx.moveTo(r * 1.25, 0);
      ctx.lineTo(-r * 0.95, -r * 0.9);
      ctx.lineTo(-r * 0.95, r * 0.9);
      ctx.closePath();
    } else if (diet === 'herbivore') {
      ctx.ellipse(0, 0, r * 1.15, r * 0.85, 0, 0, Math.PI * 2);
    } else {
      ctx.moveTo(r * 1.2, 0);
      ctx.lineTo(0, -r * 0.95);
      ctx.lineTo(-r * 1.2, 0);
      ctx.lineTo(0, r * 0.95);
      ctx.closePath();
    }
  }

  function drawMarkings(ctx, look, diet, r) {
    if (!look.marking || look.marking === 'solid') return;
    ctx.save();
    traceHullPath(ctx, diet, r * 0.94);
    ctx.clip();
    ctx.fillStyle = look.patternColor || '#e6c24d';
    ctx.strokeStyle = look.patternColor || '#e6c24d';

    if (look.marking === 'dorsal_spine') {
      ctx.lineWidth = Math.max(2.5, r * 0.14);
      ctx.beginPath();
      ctx.moveTo(-r * 0.95, 0);
      ctx.lineTo(r * 0.95, 0);
      ctx.stroke();
    } else if (look.marking === 'cross_stripes') {
      ctx.lineWidth = Math.max(2, r * 0.12);
      for (let x = -r * 0.7; x <= r * 0.7; x += r * 0.36) {
        ctx.beginPath();
        ctx.moveTo(x, -r);
        ctx.lineTo(x, r);
        ctx.stroke();
      }
    } else if (look.marking === 'dappled_spots') {
      const spots = [
        [0.25, -0.32, 0.14], [-0.2, 0.35, 0.16], [-0.45, -0.25, 0.13],
        [0.45, 0.22, 0.12], [-0.05, -0.08, 0.15]
      ];
      for (const [sx, sy, sr] of spots) {
        ctx.beginPath();
        ctx.arc(sx * r, sy * r, sr * r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawSelectionOutline(ctx, x, y, w, h, rot = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = '#e6c24d';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }

  function drawCreature(ctx, c, animTime, achievements = [], lookOverride = null, selection = null, elev = 0, inCover = false) {
    const look = lookOverride || ensureCustomLook(c);
    const tr = c.traits || {};
    const { radius: r, stretchX, stretchY, lineWidth } = getEvolutionHullMetrics(c, elev);

    // Base diet colors: red triangle (carnivore), green oval (herbivore), yellow diamond (omnivore)
    const dietColor = DIET_BASE_COLORS[c.diet] || DIET_BASE_COLORS.omnivore;
    let strokeColor = look.hullColor || dietColor;
    if ((tr.aquatic || 0) >= 1 && !lookOverride) strokeColor = '#38bdf8';

    // Current movement speed for foot cycle scaling
    const curSpeed = Math.hypot(c.vx || 0, c.vy || 0) || (c.isMoving ? (c.stats ? c.stats.baseSpeed : 180) : 0);
    const speedRatio = Math.max(0, Math.min(2.5, curSpeed / 180));

    ctx.save();
    ctx.translate(c.x, c.y);

    // Sneak / cover translucency in tall grass, under trees, or eligible water stealth
    if (c.sneaking || inCover) {
      ctx.globalAlpha = c.sneaking && inCover ? 0.36 : 0.56;
    }

    // Apex Achievement Auras
    const hasTotalPackage = achievements.includes('total_package');
    const hasFirstApex = achievements.includes('apex_legend') || achievements.includes('master_excavator');
    if (hasTotalPackage || hasFirstApex) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.48, 0, Math.PI * 2);
      ctx.fillStyle = hasTotalPackage
        ? 'rgba(250, 204, 21, 0.28)'
        : (c.diet === 'carnivore' ? 'rgba(239, 68, 68, 0.24)' : (c.diet === 'herbivore' ? 'rgba(34, 197, 94, 0.24)' : 'rgba(249, 115, 22, 0.24)'));
      ctx.fill();
    }

    ctx.save();
    ctx.rotate(c.angle || 0);
    ctx.scale(stretchX, stretchY);

    // 1. Feet with speed-scaled stride animation
    if (look.feet.show) {
      drawFeet(ctx, r, look.feet, animTime, speedRatio, selection && selection.type === 'feet');
    }

    // 2. Aquatic Fins
    const unlockedFins = lookOverride ? 2 : getUnlockedFinPairCount(c);
    for (let i = 0; i < unlockedFins; i++) {
      const fp = look.finPairs[i];
      if (fp) drawFinPair(ctx, r, fp, animTime, speedRatio, selection && selection.type === 'fin' && selection.index === i);
    }

    // 3. Tail
    drawTail(ctx, r, look.tail, animTime, speedRatio, selection && selection.type === 'tail');

    // 4. Body Shape + Markings
    traceHullPath(ctx, c.diet, r);
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = strokeColor;
    ctx.stroke();

    drawMarkings(ctx, look, c.diet, r);

    if (selection && (selection.type === 'body' || selection.type === 'pattern')) {
      drawSelectionOutline(ctx, 0, 0, r * 2.55, r * 2.15, 0);
    }

    // 5. Modular Carapace Armor Pieces
    const unlockedArmor = lookOverride ? 6 : getUnlockedArmorCount(c);
    for (let i = 0; i < unlockedArmor; i++) {
      const ap = look.armorPieces[i];
      if (ap) drawArmorPiece(ctx, r, ap, selection && selection.type === 'armor' && selection.index === i);
    }

    ctx.restore(); // unrotate for upright bars

    // 6. Health, Water & Stamina Bars (with Metabolic Efficiency chevrons, up to 5 at +10)
    drawStatBars(ctx, c, r, look.bars, selection);

    // 7. 3-second Eating Progress Bar (cancels immediately if creature moves)
    if (c.eatingFoodId && typeof c.eatProgress === 'number' && c.eatProgress > 0 && curSpeed < 1) {
      const barW = 54;
      const barH = 6;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.fillRect(-barW / 2, -r - 34, barW, barH);
      ctx.fillStyle = '#e6c24d';
      ctx.fillRect(-barW / 2, -r - 34, barW * Math.min(1, c.eatProgress), barH);
    }

    ctx.restore();
  }

  function drawFeet(ctx, r, ft, animTime, speedRatio, isSelected) {
    const fSize = r * ((ft.size || 14) / 100) * 1.9;
    const yOff = r * 0.76 * (ft.spread || 1);
    const fx = r * (ft.frontX ?? 0.35);
    const bx = r * (ft.backX ?? -0.4);
    const strideFreq = 4 + speedRatio * 10;
    const strideAmp = speedRatio > 0.02 ? Math.min(12, r * 0.22 * speedRatio) : 0;
    const phase = animTime * strideFreq;

    const pts = [
      { x: fx + Math.sin(phase) * strideAmp, y: -yOff },
      { x: fx + Math.sin(phase + Math.PI) * strideAmp, y: yOff },
      { x: bx + Math.sin(phase + Math.PI) * strideAmp, y: -yOff },
      { x: bx + Math.sin(phase) * strideAmp, y: yOff }
    ];

    ctx.fillStyle = ft.color || '#d1d5db';
    for (const p of pts) {
      ctx.beginPath();
      if (ft.shape === 'hooves') {
        ctx.arc(p.x, p.y, fSize, -Math.PI * 0.42, Math.PI * 0.42);
      } else {
        ctx.arc(p.x, p.y, fSize * 0.85, 0, Math.PI * 2);
      }
      ctx.fill();
      if (ft.shape === 'claws') {
        ctx.strokeStyle = '#f9fafb';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(p.x + fSize * 0.5, p.y - 2);
        ctx.lineTo(p.x + fSize * 1.35, p.y - 3);
        ctx.moveTo(p.x + fSize * 0.5, p.y + 2);
        ctx.lineTo(p.x + fSize * 1.35, p.y + 3);
        ctx.stroke();
      }
    }
    if (isSelected) {
      drawSelectionOutline(ctx, (fx + bx) / 2, 0, Math.abs(fx - bx) + fSize * 3 + strideAmp * 2, yOff * 2 + fSize * 2.5, 0);
    }
  }

  function drawTail(ctx, r, tl, animTime, speedRatio, isSelected) {
    const wagRate = 4 + speedRatio * 6;
    const wag = tl.animate ? Math.sin(animTime * wagRate) * (0.16 + speedRatio * 0.12) : 0;
    const baseRot = ((tl.rot || 0) * Math.PI) / 180;
    const len = r * 0.95 * (tl.l || 1);
    const wid = r * 0.32 * (tl.w || 1);
    const tx = -r * 0.9 + (tl.x || 0);
    const ty = tl.y || 0;

    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(baseRot + wag);
    ctx.fillStyle = tl.color || '#9ca3af';
    ctx.beginPath();
    if (tl.shape === 'fluke') {
      ctx.moveTo(0, -wid * 0.35);
      ctx.lineTo(-len * 0.75, -wid * 0.25);
      ctx.lineTo(-len, -wid * 1.4);
      ctx.lineTo(-len * 0.85, 0);
      ctx.lineTo(-len, wid * 1.4);
      ctx.lineTo(-len * 0.75, wid * 0.25);
      ctx.lineTo(0, wid * 0.35);
      ctx.closePath();
    } else if (tl.shape === 'forked') {
      ctx.moveTo(0, 0);
      ctx.lineTo(-len, -wid * 1.25);
      ctx.lineTo(-len * 0.6, 0);
      ctx.lineTo(-len, wid * 1.25);
      ctx.closePath();
    } else if (tl.shape === 'rounded') {
      ctx.ellipse(-len * 0.5, 0, len * 0.52, wid, 0, 0, Math.PI * 2);
    } else {
      ctx.moveTo(0, -wid * 0.6);
      ctx.lineTo(-len, 0);
      ctx.lineTo(0, wid * 0.6);
      ctx.closePath();
    }
    ctx.fill();
    if (isSelected) {
      drawSelectionOutline(ctx, -len * 0.5, 0, len + 8, wid * 2.6 + 8, 0);
    }
    ctx.restore();
  }

  function drawFinPair(ctx, r, fp, animTime, speedRatio, isSelected) {
    const wave = fp.animate ? Math.sin(animTime * (5 + speedRatio * 5)) * 0.24 : 0;
    const rotRad = ((fp.rot || 20) * Math.PI) / 180;
    const len = r * 0.75 * (fp.l || 1);
    const wid = r * 0.32 * (fp.w || 1);
    const fx = r * (fp.x || 0);
    const fy = r * (fp.y || 0.85);

    [-1, 1].forEach((side) => {
      ctx.save();
      ctx.translate(fx, side * fy);
      ctx.rotate(side * (rotRad + wave));
      ctx.fillStyle = fp.color || '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(0, side * len * 0.5, wid, len, 0, 0, Math.PI * 2);
      ctx.fill();
      if (isSelected) {
        drawSelectionOutline(ctx, 0, side * len * 0.5, wid * 2.4 + 6, len * 2.1 + 6, 0);
      }
      ctx.restore();
    });
  }

  function drawArmorPiece(ctx, r, ap, isSelected) {
    const ang = ((ap.angle || 0) * Math.PI) / 180;
    const dist = r * (ap.offset || 1.0);
    const px = Math.cos(ang) * dist;
    const py = Math.sin(ang) * dist;
    const w = 12 * (ap.w || 1);
    const l = 14 * (ap.l || 1);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.fillStyle = ap.color || '#94a3b8';
    ctx.beginPath();
    if (ap.shape === 'horn') {
      ctx.moveTo(l * 1.45, 0);
      ctx.lineTo(-l * 0.4, -w * 0.35);
      ctx.lineTo(-l * 0.4, w * 0.35);
      ctx.closePath();
    } else if (ap.shape === 'broad_spike') {
      ctx.moveTo(l * 1.05, 0);
      ctx.lineTo(-l * 0.45, -w * 0.85);
      ctx.lineTo(-l * 0.45, w * 0.85);
      ctx.closePath();
    } else if (ap.shape === 'round_stud') {
      ctx.arc(0, 0, Math.max(4, w * 0.55), 0, Math.PI * 2);
    } else {
      ctx.arc(0, 0, w * 0.85, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.lineWidth = Math.max(3, l * 0.35);
      ctx.strokeStyle = ap.color || '#94a3b8';
      ctx.stroke();
    }
    if (ap.shape !== 'curved_plate') ctx.fill();
    if (isSelected) {
      drawSelectionOutline(ctx, 0, 0, l * 2 + 10, w * 2 + 10, 0);
    }
    ctx.restore();
  }

  function drawStatBars(ctx, c, r, bars, selection) {
    const maxHp = c.stats ? c.stats.maxHp : 100;
    const maxStam = c.stats ? c.stats.maxStamina : 45;
    const metLvl = (c.traits && c.traits.metabolic) || 0;
    const chevrons = c.stats && typeof c.stats.chevrons === 'number'
      ? Math.min(5, c.stats.chevrons)
      : (metLvl > 0 ? Math.min(5, Math.floor(metLvl / 2)) : 0);

    const defs = [
      { key: 'hp', pct: (c.hp ?? maxHp) / maxHp, color: '#ef4444', chev: chevrons },
      { key: 'water', pct: (c.water ?? 100) / 100, color: '#38bdf8', chev: chevrons },
      { key: 'stamina', pct: (c.stamina ?? maxStam) / maxStam, color: '#facc15', chev: 0 }
    ];

    for (const d of defs) {
      const b = bars[d.key] || { style: 'straight', x: 0, y: -r - 12, rot: 0, arcR: r + 14 };
      const isSel = selection && selection.type === 'bar' && selection.key === d.key;
      const rotRad = ((b.rot || 0) * Math.PI) / 180;
      const clamped = Math.max(0, Math.min(1, d.pct));

      ctx.save();
      ctx.translate(b.x || 0, b.y || 0);
      ctx.rotate(rotRad);

      if (b.style === 'contour') {
        const arcR = Math.max(14, b.arcR || r + 12);
        const span = Math.PI * 0.55;
        const start = -Math.PI / 2 - span / 2;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,0.68)';
        ctx.beginPath();
        ctx.arc(0, 0, arcR, start, start + span);
        ctx.stroke();

        ctx.strokeStyle = d.color;
        ctx.beginPath();
        ctx.arc(0, 0, arcR, start, start + span * clamped);
        ctx.stroke();

        if (isSel) {
          drawSelectionOutline(ctx, 0, -arcR, arcR * 1.4, 14, 0);
        }
      } else {
        const w = 46;
        const h = 4;
        ctx.fillStyle = 'rgba(0,0,0,0.68)';
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.fillStyle = d.color;
        ctx.fillRect(-w / 2, -h / 2, w * clamped, h);

        if (d.chev > 0) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          for (let i = 1; i <= d.chev; i++) {
            const cx = -w / 2 + (w / (d.chev + 1)) * i;
            ctx.beginPath();
            ctx.moveTo(cx, -h / 2);
            ctx.lineTo(cx, h / 2);
            ctx.stroke();
          }
        }
        if (isSel) {
          drawSelectionOutline(ctx, 0, 0, w + 8, h + 8, 0);
        }
      }
      ctx.restore();
    }
  }

  return {
    DIET_BASE_COLORS,
    defaultCustomLook,
    ensureCustomLook,
    getUnlockedArmorCount,
    getUnlockedFinPairCount,
    getElevationDepthScale,
    getEvolutionHullMetrics,
    drawCreature
  };
})();
