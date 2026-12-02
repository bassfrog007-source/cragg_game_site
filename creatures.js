// creatures.js — Geometric hollow shapes, traits visual morphs, limbs, auras, and custom HUD bars
const CreatureRenderer = (() => {
  function drawCreature(ctx, c, animTime, achievements = []) {
    const st = c.style || {};
    const tr = c.traits || {};
    const r = c.stats ? c.stats.radius : 30;

    // Speed stretches (+1..+10) or condenses (-1..-10) the body shape
    const stretchX = 1 + (tr.movementSpeed || 0) * 0.03;
    const stretchY = 1 - (tr.movementSpeed || 0) * 0.015;

    // Outline color: blue if aquatic >= 1, else diet color
    let strokeColor = st.strokeColor || (c.diet === 'carnivore' ? '#e63946' : (c.diet === 'herbivore' ? '#2a9d8f' : '#f4a261'));
    if ((tr.aquatic || 0) >= 1) strokeColor = '#38bdf8';

    // Stroke thickness scales with Body Mass & Max HP
    const lineWidth = Math.max(2, 3 + (tr.bodyMass || 0) * 0.35);

    ctx.save();
    ctx.translate(c.x, c.y);

    // Apex Achievement Auras (Red/Green/Orange for Apex Legend or Master Excavator; Gold for Total Package)
    const hasTotalPackage = achievements.includes('total_package');
    const hasFirstApex = achievements.includes('apex_legend') || achievements.includes('master_excavator');
    if (hasTotalPackage || hasFirstApex) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.48, 0, Math.PI * 2);
      if (hasTotalPackage) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
      } else {
        ctx.fillStyle = c.diet === 'carnivore'
          ? 'rgba(239, 68, 68, 0.24)'
          : (c.diet === 'herbivore' ? 'rgba(34, 197, 94, 0.24)' : 'rgba(249, 115, 22, 0.24)');
      }
      ctx.fill();
    }

    ctx.save();
    ctx.rotate(c.angle || 0);
    ctx.scale(stretchX, stretchY);

    // 1. Feet (underneath or outside body, fore/aft adjustable)
    drawFeet(ctx, r, st);

    // 2. Side Fins (unlocked when Aquatic Adaptation >= 1)
    if ((tr.aquatic || 0) >= 1) {
      drawFins(ctx, r, st, animTime);
    }

    // 3. Tail (tapered, rounded, split, curled)
    drawTail(ctx, r, st, animTime);

    // 4. Hollow Body Shape (Red Triangle, Green Oval, Yellow Diamond)
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = strokeColor;
    ctx.fillStyle = st.bodyFill && st.bodyFill !== 'transparent' ? st.bodyFill : 'rgba(0,0,0,0)';

    ctx.beginPath();
    if (c.diet === 'carnivore') {
      // Hollow Triangle pointing forward (+X)
      ctx.moveTo(r * 1.25, 0);
      ctx.lineTo(-r * 0.95, -r * 0.9);
      ctx.lineTo(-r * 0.95, r * 0.9);
      ctx.closePath();
    } else if (c.diet === 'herbivore') {
      // Hollow Oval
      ctx.ellipse(0, 0, r * 1.15, r * 0.85, 0, 0, Math.PI * 2);
    } else {
      // Hollow Diamond
      ctx.moveTo(r * 1.2, 0);
      ctx.lineTo(0, -r * 0.95);
      ctx.lineTo(-r * 1.2, 0);
      ctx.lineTo(0, r * 0.95);
      ctx.closePath();
    }
    if (st.bodyFill && st.bodyFill !== 'transparent') ctx.fill();
    ctx.stroke();

    ctx.restore(); // unrotate for upright stat bars

    // 5. Stat Bars (Health/Food, Water, Stamina with chevrons)
    drawStatBars(ctx, c, r, st);

    ctx.restore();
  }

  function drawFeet(ctx, r, st) {
    const fSize = (st.footSize || 1) * 6;
    const foreAft = (st.footForeAft || 0) * (r * 0.5);
    const inOut = (st.footInOut || 0) * (r * 0.5);
    const yOffset = r * 0.78 + inOut;

    ctx.fillStyle = st.footFill || '#d1d5db';
    const positions = [
      { x: r * 0.35 + foreAft, y: -yOffset },
      { x: r * 0.35 + foreAft, y: yOffset },
      { x: -r * 0.4 + foreAft, y: -yOffset },
      { x: -r * 0.4 + foreAft, y: yOffset }
    ];

    for (const p of positions) {
      ctx.beginPath();
      if (st.footType === 'hooves') {
        ctx.arc(p.x, p.y, fSize, -Math.PI * 0.4, Math.PI * 0.4);
      } else {
        ctx.arc(p.x, p.y, fSize * 0.85, 0, Math.PI * 2);
      }
      ctx.fill();
      if (st.footType === 'claws') {
        ctx.strokeStyle = '#f9fafb';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.x + fSize * 0.6, p.y - 2);
        ctx.lineTo(p.x + fSize * 1.4, p.y - 3);
        ctx.moveTo(p.x + fSize * 0.6, p.y + 2);
        ctx.lineTo(p.x + fSize * 1.4, p.y + 3);
        ctx.stroke();
      }
    }
  }

  function drawFins(ctx, r, st, animTime) {
    const sway = st.finAnimated !== false ? Math.sin(animTime * 6) * 0.25 : 0;
    const len = r * 0.75 * (st.finLength || 1);
    const wid = r * 0.35 * (st.finWidth || 1);
    ctx.fillStyle = st.finFill || '#38bdf8';

    [-1, 1].forEach((side) => {
      ctx.save();
      ctx.translate(0, side * r * 0.75);
      ctx.rotate(side * (0.4 + sway));
      ctx.beginPath();
      ctx.ellipse(0, side * len * 0.5, wid, len, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  function drawTail(ctx, r, st, animTime) {
    const wag = st.tailAnimated !== false ? Math.sin(animTime * 5) * 0.22 : 0;
    const len = r * 0.95 * (st.tailLength || 1);
    const wid = r * 0.32 * (st.tailWidth || 1);
    ctx.save();
    ctx.translate(-r * 0.9, 0);
    ctx.rotate(wag);
    ctx.fillStyle = st.tailFill || '#9ca3af';
    ctx.beginPath();
    if (st.tailType === 'split') {
      ctx.moveTo(0, 0);
      ctx.lineTo(-len, -wid * 1.3);
      ctx.lineTo(-len * 0.65, 0);
      ctx.lineTo(-len, wid * 1.3);
      ctx.closePath();
    } else if (st.tailType === 'rounded') {
      ctx.ellipse(-len * 0.5, 0, len * 0.55, wid, 0, 0, Math.PI * 2);
    } else if (st.tailType === 'curled') {
      ctx.arc(-len * 0.45, 0, wid * 1.1, 0, Math.PI * 1.65);
    } else {
      // Tapered default
      ctx.moveTo(0, -wid * 0.6);
      ctx.lineTo(-len, 0);
      ctx.lineTo(0, wid * 0.6);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }

  function drawStatBars(ctx, c, r, st) {
    const bars = (st.bars) || {
      health: { x: 0, y: -r - 18 },
      water: { x: 0, y: -r - 12 },
      stamina: { x: 0, y: -r - 6 }
    };
    const w = 44;
    const h = 4;

    const maxHp = c.stats ? c.stats.maxHp : 100;
    const maxStam = c.stats ? c.stats.maxStamina : 45;
    const chevrons = c.stats ? c.stats.chevrons : 0;

    drawSingleBar(ctx, bars.health.x - w / 2, bars.health.y, w, h, c.hp / maxHp, '#22c55e', chevrons);
    drawSingleBar(ctx, bars.water.x - w / 2, bars.water.y, w, h, c.water / 100, '#38bdf8', chevrons);
    drawSingleBar(ctx, bars.stamina.x - w / 2, bars.stamina.y, w, h, c.stamina / maxStam, '#facc15', 0);
  }

  function drawSingleBar(ctx, x, y, w, h, pct, color, chevrons) {
    const clamped = Math.max(0, Math.min(1, pct));
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * clamped, h);

    // Draw metabolic chevrons (+1 per 2 positive levels, up to 5)
    if (chevrons > 0) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      for (let i = 1; i <= chevrons; i++) {
        const cx = x + (w / (chevrons + 1)) * i;
        ctx.beginPath();
        ctx.moveTo(cx, y);
        ctx.lineTo(cx, y + h);
        ctx.stroke();
      }
    }
  }

  return { drawCreature };
})();
