// main.js — WebSocket sync, HUD, Menu tabs, Creature Editor, Minimap, and Controls
(() => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const minimap = document.getElementById('minimap-canvas');
  const mctx = minimap.getContext('2d');

  let ws = null;
  let serverHttpUrl = '';
  let myUsername = '';
  let myCreatureId = '';
  let myAccount = null;
  let worldMeta = null;

  let creatures = {};
  let foods = [];
  let fish = [];
  let soundRipples = [];
  let bannerTimer = null;
  let pendingGroupFrom = null;
  let pendingNurseryChoice = null;
  let selectedAccountTarget = null;

  let keys = {};
  let mouseX = 0;
  let mouseY = 0;
  let previewZoom = 1.0;
  let smoothedZoom = 1.0;
  let smoothedVision = { range: 420, coneRad: 1.48 };

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // Login flow
  document.getElementById('join-btn').addEventListener('click', () => {
    myUsername = document.getElementById('username-input').value.trim();
    const diet = document.getElementById('diet-select').value;
    const wsUrl = document.getElementById('server-url-input').value.trim();
    if (!myUsername || !wsUrl) return;

    serverHttpUrl = wsUrl.replace(/^ws/, 'http');
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'login', username: myUsername, diet }));
      document.getElementById('login-modal').classList.add('hidden');
    };

    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'init') {
        myCreatureId = msg.creatureId;
        myAccount = msg.account;
        worldMeta = msg.worldMeta;
        buildEditorControls();
        refreshMenuUI();
      } else if (msg.type === 'state') {
        creatures = msg.creatures || {};
        foods = msg.foods || [];
        fish = msg.fish || [];
        updateHUD();
      } else if (msg.type === 'banner') {
        showBanner(msg.text, msg.isCeremony);
      } else if (msg.type === 'sound_ripple') {
        soundRipples.push({ x: msg.x, y: msg.y, radius: 10, maxRadius: msg.maxTiles * 150, color: msg.color });
      } else if (msg.type === 'group_invite') {
        pendingGroupFrom = msg.from;
        document.getElementById('group-invite-text').textContent = `${msg.from} invited you to join a group.`;
        document.getElementById('group-invite-popup').classList.remove('hidden');
      }
    };
  });

  // Center-Top Steady 10-second Message Banner
  function showBanner(text, isCeremony = false) {
    const el = document.getElementById('message-banner');
    el.textContent = text;
    el.classList.remove('hidden');
    el.classList.toggle('ceremony-banner', !!isCeremony);
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, isCeremony ? 30000 : 10000);
  }

  // Omnivore HUD Dragging
  const omniHud = document.getElementById('omnivore-hud');
  const omniHandle = document.getElementById('omnivore-drag-handle');
  let draggingOmni = false, dragOffX = 0, dragOffY = 0;
  omniHandle.addEventListener('mousedown', (e) => {
    draggingOmni = true;
    dragOffX = e.clientX - omniHud.offsetLeft;
    dragOffY = e.clientY - omniHud.offsetTop;
  });
  window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    if (draggingOmni) {
      omniHud.style.left = `${e.clientX - dragOffX}px`;
      omniHud.style.top = `${e.clientY - dragOffY}px`;
      omniHud.style.transform = 'none';
    }
  });
  window.addEventListener('mouseup', () => { draggingOmni = false; });

  // Group Invite Buttons
  document.getElementById('group-accept-btn').addEventListener('click', () => {
    if (ws && pendingGroupFrom) ws.send(JSON.stringify({ type: 'group_response', from: pendingGroupFrom, accept: true }));
    document.getElementById('group-invite-popup').classList.add('hidden');
  });
  document.getElementById('group-decline-btn').addEventListener('click', () => {
    document.getElementById('group-invite-popup').classList.add('hidden');
  });

  // Menu Toggle & Tabs
  const menuOverlay = document.getElementById('menu-overlay');
  document.getElementById('menu-toggle-btn').addEventListener('click', () => {
    menuOverlay.classList.toggle('hidden');
    if (!menuOverlay.classList.contains('hidden')) refreshMenuUI();
  });
  document.getElementById('close-menu-btn').addEventListener('click', () => menuOverlay.classList.add('hidden'));

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.add('active');
      refreshMenuUI();
    });
  });

  // Nursery Swap Confirmation
  document.getElementById('nursery-yes-btn').addEventListener('click', () => {
    if (ws && pendingNurseryChoice) {
      ws.send(JSON.stringify({ type: 'nursery_swap', ...pendingNurseryChoice }));
    }
    document.getElementById('nursery-swap-popup').classList.add('hidden');
  });
  document.getElementById('nursery-no-btn').addEventListener('click', () => {
    document.getElementById('nursery-swap-popup').classList.add('hidden');
  });

  // Group Request Button
  document.getElementById('send-group-btn').addEventListener('click', () => {
    if (ws && selectedAccountTarget && selectedAccountTarget !== myUsername) {
      ws.send(JSON.stringify({ type: 'group_request', targetUsername: selectedAccountTarget }));
    }
  });

  async function refreshMenuUI() {
    const me = creatures[myCreatureId];
    if (!me) return;

    // 1. Account Tab (fetch map accounts list)
    try {
      const res = await fetch(`${serverHttpUrl}/accounts`);
      const data = await res.json();
      const listEl = document.getElementById('account-list');
      listEl.innerHTML = '';
      (data.accounts || []).forEach((acc) => {
        const row = document.createElement('div');
        row.className = `account-row ${acc.online ? 'online' : ''} ${selectedAccountTarget === acc.username ? 'selected' : ''}`;
        row.innerHTML = `<span>${acc.username}</span><span>${acc.online ? 'ONLINE' : 'Offline'}</span>`;
        row.onclick = () => {
          if (acc.online) {
            selectedAccountTarget = acc.username;
            refreshMenuUI();
          }
        };
        listEl.appendChild(row);
      });
    } catch {}

    // 2. Evolution Traits Tab
    document.getElementById('evo-points-display').textContent = me.evoPoints || 0;
    const traitDefs = [
      ['bodyMass', 'Body Mass & Max HP (-10 to +10)'],
      ['movementSpeed', 'Movement Speed (-10 to +10)'],
      ['sureFooted', 'Sure-Footed / Hill Climb (-10 to +10)'],
      ['stamina', 'Stamina (-10 to +10)'],
      ['aquatic', 'Aquatic Adaptation (-10 to +10)'],
      ['armor', 'Modular Carapace Armor (-10 to +10)'],
      ['vision', 'Vision & Senses (-10 to +10)'],
      ['earthMovers', 'Earth Movers (0 to 3)'],
      ['metabolic', 'Metabolic Efficiency (-10 to +10)'],
      ['caveStalker', 'Cave Stalker (1 EP Refundable)']
    ];
    const traitsList = document.getElementById('traits-list');
    traitsList.innerHTML = '';
    traitDefs.forEach(([key, label]) => {
      const val = me.traits[key];
      const row = document.createElement('div');
      row.className = 'trait-row';
      row.innerHTML = `<span>${label}: <strong>${val}</strong></span>`;
      const btns = document.createElement('div');
      if (key === 'caveStalker') {
        const b = document.createElement('button');
        b.textContent = val ? 'Refund (+1 EP)' : 'Unlock (-1 EP)';
        b.onclick = () => ws.send(JSON.stringify({ type: 'upgrade_trait', trait: key }));
        btns.appendChild(b);
      } else {
        const minus = document.createElement('button');
        minus.textContent = '-';
        minus.onclick = () => ws.send(JSON.stringify({ type: 'upgrade_trait', trait: key, delta: -1 }));
        const plus = document.createElement('button');
        plus.textContent = '+';
        plus.onclick = () => ws.send(JSON.stringify({ type: 'upgrade_trait', trait: key, delta: 1 }));
        btns.append(minus, plus);
      }
      row.appendChild(btns);
      traitsList.appendChild(row);
    });

    // 3. Diet Skills Tab (shows ONLY skills tied to current diet)
    document.getElementById('xp-display').textContent = me.xp || 0;
    const dietSkillsMap = {
      carnivore: [
        ['serrated_maul', 'Serrated Maul (Active — 24 Stam, 4s CD, 3s Bleed/Slow)'],
        ['pounce', 'Pounce / Predator Leap (Active — +50% Strike Stam, 10s CD, +10% Speed)'],
        ['blood_scent', 'Blood Scent Pace (Passive — +15% Walk Speed near blood trail)'],
        ['apex_ambush', 'Apex Ambush (Passive — +30% Damage & 50% Stam refund from Sneak/Brush/Water)']
      ],
      herbivore: [
        ['rear_kick', 'Rear Kick / Tail Slam (Active — 20 Stam, 3.5s CD, 180° Knockback)'],
        ['herd_alarm', 'Herd Alarm Call (Active — 5% Stam, 2.5s CD, 50-tile Beacon)'],
        ['soft_step', 'Soft Step (Passive — -50% Sound detection & ripples)'],
        ['herd_rally', 'Herd Rally & Thick Hide (Passive — +12% Rear Armor, +20% Stam Regen)']
      ],
      omnivore: [
        ['feint_dash', 'Feint & Dash (Active — 18 Stam, 3.2s CD, 1.2s Aggro Break)'],
        ['rallying_cry', 'Rallying Cry (Active — 5% Stam, 2.5s CD, 50-tile Beacon)'],
        ['scavengers_yield', "Scavenger's Yield (Passive — +25% Flora & Meat gains)"],
        ['survivors_instinct', "Survivor's Instinct (Passive — Sense Dens/Water/Meat below 35% HP/Water)"]
      ]
    };
    const skillsList = document.getElementById('skills-list');
    skillsList.innerHTML = '';
    (dietSkillsMap[me.diet] || []).forEach(([sid, label]) => {
      const unlocked = me.unlockedSkills.includes(sid);
      const row = document.createElement('div');
      row.className = 'skill-row';
      row.innerHTML = `<span>${label}</span>`;
      const btn = document.createElement('button');
      btn.textContent = unlocked ? 'Unlocked' : 'Unlock (1 SP)';
      btn.disabled = unlocked;
      btn.onclick = () => ws.send(JSON.stringify({ type: 'unlock_skill', skillId: sid }));
      row.appendChild(btn);
      skillsList.appendChild(row);
    });

    // 4. Achievements Tab
    const achList = document.getElementById('achievements-list');
    const allAch = [
      ['Food Hoarder (Common)', 'Eat 1,000 individual food items'],
      ['First Bloodline (Common)', 'Breed first offspring using courtship signals'],
      ['Deep Roots (Common)', 'Harvest 100 root plants'],
      ['Ridge Climber (Common)', 'Reach +3 or +4 elevation with 75+ stamina'],
      ['Homebody (Common)', 'Spend 10 minutes inside a permanent den or resting bed'],
      ['Survivor (Uncommon)', 'Survive 2 active hours with one creature'],
      ['Oasis Survivor (Uncommon)', 'Survive 5 active drought cycles'],
      ['Shaper of Earth (Uncommon)', 'Lower terrain to -4 with Earth Movers'],
      ['Pack Leader (Uncommon)', 'Fill all 4 AI Herd / Pack slots'],
      ["Omnivore's Balance (Uncommon)", 'Shift omnivore diet meter by 20+ points without swapping'],
      ['Survivor II (Rare)', 'Survive 7 active hours with one creature'],
      ['Canyon Phantom (Rare)', 'Get attacked on -4 tile and win the fight'],
      ['Plate Deflector (Rare)', 'Deflect 50 attacks with Modular Carapace Armor'],
      ['Apex Streak (Rare)', '200 kills in one life without entering a den'],
      ['Dry River Traveler (Rare)', 'Travel 100 tiles during drought without drinking'],
      ['Survivor III (Epic)', 'Survive 12 active hours with one creature'],
      ['Unbroken Lineage (Epic)', 'Breed 5 offspring in a row on first attempt'],
      ['Unbroken Reign (Epic)', '500 kills without dying, swapping, or entering a den'],
      ['Master Strategist (Epic)', 'Reach 600 XP on one creature without dying'],
      ['Summit to Trench (Epic)', '+4 to -4 in one life and win a trench fight vs Cave Stalker'],
      ['Apex Legend (Apex)', 'Survive 24 active game hours (86,400s) without dying or swapping'],
      ['Master Excavator (Apex)', 'Lower a 50x50 tile grid (2,500 tiles) to -4'],
      ['Total Package (Apex)', 'Max all traits & 3 diet skills after Apex Legend & Master Excavator']
    ];
    achList.innerHTML = allAch.map(([title, desc]) => `<div class="ach-row"><strong>${title}</strong><span>${desc}</span></div>`).join('');

    // 5. Nursery Tab
    const persEl = document.getElementById('personal-nursery-list');
    persEl.innerHTML = '';
    ((myAccount && myAccount.personalNursery) || []).forEach((item, idx) => {
      const r = document.createElement('div');
      r.className = 'nursery-row';
      r.innerHTML = `<span>${item.diet.toUpperCase()} Offspring #${idx + 1}</span>`;
      const b = document.createElement('button');
      b.textContent = 'Select';
      b.onclick = () => {
        pendingNurseryChoice = { source: 'personal', index: idx };
        document.getElementById('nursery-swap-popup').classList.remove('hidden');
      };
      r.appendChild(b);
      persEl.appendChild(r);
    });
  }

  // Creature Editor Controls & Stationary Zoomable Preview
  function buildEditorControls() {
    const pane = document.getElementById('editor-controls-pane');
    pane.innerHTML = `
      <div class="editor-group">
        <strong>Colors (Color Wheel Fill)</strong>
        <label>Body Fill: <input type="color" id="ed-body-fill" value="#000000" /></label>
        <label>Tail Fill: <input type="color" id="ed-tail-fill" value="#e63946" /></label>
        <label>Fin Fill: <input type="color" id="ed-fin-fill" value="#38bdf8" /></label>
        <label>Foot Fill: <input type="color" id="ed-foot-fill" value="#e63946" /></label>
      </div>
      <div class="editor-group">
        <strong>Tail Style, Size, Root & Animation</strong>
        <label>Tail Preset:
          <select id="ed-tail-type">
            <option value="tapered">Tapered</option>
            <option value="rounded">Rounded</option>
            <option value="split">Split</option>
            <option value="curled">Curled</option>
          </select>
        </label>
        <label>Tail Length: <input type="range" id="ed-tail-len" min="0.4" max="2" step="0.1" value="1" /></label>
        <label>Tail Width: <input type="range" id="ed-tail-wid" min="0.4" max="2" step="0.1" value="1" /></label>
        <label><input type="checkbox" id="ed-tail-anim" checked /> Animate Tail</label>
      </div>
      <div class="editor-group">
        <strong>Feet Type, Placement & Size</strong>
        <label>Foot Type:
          <select id="ed-foot-type">
            <option value="hooves">Split Rounded Hooves</option>
            <option value="pads">Paw Print Pads</option>
            <option value="claws">Paw Print Pads with Claws</option>
          </select>
        </label>
        <label>Forward / Backward: <input type="range" id="ed-foot-fa" min="-1" max="1" step="0.1" value="0" /></label>
        <label>Under Body / Farther Out: <input type="range" id="ed-foot-io" min="-0.8" max="0.8" step="0.1" value="0" /></label>
        <label>Foot Size: <input type="range" id="ed-foot-size" min="0.5" max="2" step="0.1" value="1" /></label>
      </div>
      <div class="editor-group">
        <strong>Fins (Unlocked at Aquatic +1)</strong>
        <label>Fin Length: <input type="range" id="ed-fin-len" min="0.4" max="2" step="0.1" value="1" /></label>
        <label>Fin Width: <input type="range" id="ed-fin-wid" min="0.4" max="2" step="0.1" value="1" /></label>
        <label><input type="checkbox" id="ed-fin-anim" checked /> Animate Fins</label>
      </div>
      <div class="editor-group">
        <strong>Stat Bar Positions (Inside or Outside Body)</strong>
        <label>Health/Food Y Offset: <input type="range" id="ed-hp-y" min="-70" max="70" step="2" value="-42" /></label>
        <label>Water Y Offset: <input type="range" id="ed-water-y" min="-70" max="70" step="2" value="-35" /></label>
        <label>Stamina Y Offset: <input type="range" id="ed-stam-y" min="-70" max="70" step="2" value="-28" /></label>
      </div>
    `;

    pane.querySelectorAll('input, select').forEach((el) => {
      el.addEventListener('input', applyEditorChanges);
    });

    document.getElementById('preview-zoom-in').onclick = () => {
      previewZoom = Math.min(2.4, +(previewZoom + 0.2).toFixed(2));
      document.getElementById('preview-zoom-label').textContent = `${Math.round(previewZoom * 100)}%`;
    };
    document.getElementById('preview-zoom-out').onclick = () => {
      previewZoom = Math.max(0.4, +(previewZoom - 0.2).toFixed(2));
      document.getElementById('preview-zoom-label').textContent = `${Math.round(previewZoom * 100)}%`;
    };
  }

  function applyEditorChanges() {
    const me = creatures[myCreatureId];
    if (!me) return;
    me.style.bodyFill = document.getElementById('ed-body-fill').value;
    me.style.tailFill = document.getElementById('ed-tail-fill').value;
    me.style.finFill = document.getElementById('ed-fin-fill').value;
    me.style.footFill = document.getElementById('ed-foot-fill').value;
    me.style.tailType = document.getElementById('ed-tail-type').value;
    me.style.tailLength = parseFloat(document.getElementById('ed-tail-len').value);
    me.style.tailWidth = parseFloat(document.getElementById('ed-tail-wid').value);
    me.style.tailAnimated = document.getElementById('ed-tail-anim').checked;
    me.style.footType = document.getElementById('ed-foot-type').value;
    me.style.footForeAft = parseFloat(document.getElementById('ed-foot-fa').value);
    me.style.footInOut = parseFloat(document.getElementById('ed-foot-io').value);
    me.style.footSize = parseFloat(document.getElementById('ed-foot-size').value);
    me.style.finLength = parseFloat(document.getElementById('ed-fin-len').value);
    me.style.finWidth = parseFloat(document.getElementById('ed-fin-wid').value);
    me.style.finAnimated = document.getElementById('ed-fin-anim').checked;
    me.style.bars.health.y = parseFloat(document.getElementById('ed-hp-y').value);
    me.style.bars.water.y = parseFloat(document.getElementById('ed-water-y').value);
    me.style.bars.stamina.y = parseFloat(document.getElementById('ed-stam-y').value);

    if (ws) ws.send(JSON.stringify({ type: 'update_style', style: me.style }));
  }

  function updateHUD() {
    const me = creatures[myCreatureId];
    if (!me) return;

    // Omnivore diet meter HUD
    if (me.diet === 'omnivore') {
      omniHud.classList.remove('hidden');
      const pct = ((me.omnivoreMeter + 30) / 60) * 100;
      document.getElementById('omni-marker').style.left = `${Math.max(0, Math.min(100, pct))}%`;
    } else {
      omniHud.classList.add('hidden');
    }

    // Hotbar
    const hotbar = document.getElementById('skill-hotbar');
    hotbar.innerHTML = `<div class="hotbar-slot">[LMB] Attack</div><div class="hotbar-slot">[E] Eat</div>`;
    if ((me.traits.aquatic || 0) >= 1) {
      hotbar.innerHTML += `<div class="hotbar-slot">[V] Dive (${me.diving ? 'ON' : 'OFF'})</div>`;
    }
    (me.unlockedSkills || []).forEach((sk, idx) => {
      hotbar.innerHTML += `<div class="hotbar-slot">[${idx + 1}] ${sk}</div>`;
    });
  }

  // Keyboard & Mouse Input
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    const me = creatures[myCreatureId];
    if (!me || !ws) return;

    if (e.code === 'KeyM') minimap.classList.toggle('hidden');
    if (e.code === 'KeyG') {
      menuOverlay.classList.remove('hidden');
      document.querySelector('[data-tab="tab-account"]').click();
    }
    if (e.code === 'KeyE') ws.send(JSON.stringify({ type: 'eat' }));
    if (e.code === 'KeyV') ws.send(JSON.stringify({ type: 'toggle_dive' }));
    if (e.code === 'Digit1' && me.unlockedSkills[0]) ws.send(JSON.stringify({ type: 'use_skill', skillId: me.unlockedSkills[0] }));
    if (e.code === 'Digit2' && me.unlockedSkills[1]) ws.send(JSON.stringify({ type: 'use_skill', skillId: me.unlockedSkills[1] }));
    if (e.code === 'Digit3' && me.unlockedSkills[2]) ws.send(JSON.stringify({ type: 'use_skill', skillId: me.unlockedSkills[2] }));
  });

  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0 && ws && menuOverlay.classList.contains('hidden')) {
      ws.send(JSON.stringify({ type: 'attack' }));
    }
  });

  setInterval(() => {
    const me = creatures[myCreatureId];
    if (!me || !ws || ws.readyState !== WebSocket.OPEN) return;
    const angle = Math.atan2(mouseY - canvas.height / 2, mouseX - canvas.width / 2);
    ws.send(JSON.stringify({
      type: 'input',
      angle,
      sprinting: !!keys['ShiftLeft'],
      sneaking: !!keys['ControlLeft'],
      input: { forward: !!keys['KeyW'] || !!keys['ArrowUp'] }
    }));
  }, 60);

  // Main Render Loop
  function render(ts) {
    const animTime = ts / 1000;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const me = creatures[myCreatureId];
    if (me && worldMeta) {
      const tx = Math.max(0, Math.min(worldMeta.width - 1, Math.floor(me.x / worldMeta.tileSize)));
      const ty = Math.max(0, Math.min(worldMeta.height - 1, Math.floor(me.y / worldMeta.tileSize)));
      const myTile = worldMeta.tiles[ty * worldMeta.width + tx];
      const myElev = myTile ? myTile.elev : 0;

      // Smoothly interpolate vision & zoom (aquatic diving zooms by half of land lower levels)
      const targetVis = WorldRenderer.getEffectiveVision(me, myElev, myTile ? myTile.biome : 'grass');
      smoothedVision.range += (targetVis.range - smoothedVision.range) * 0.08;
      smoothedVision.coneRad += (targetVis.coneRad - smoothedVision.coneRad) * 0.08;

      let targetZoom = 1.0;
      if (myElev < 0) {
        const zoomShift = Math.abs(myElev) * 0.08;
        targetZoom = 1.0 + ((me.traits.aquatic >= 1 && me.diving) ? zoomShift * 0.5 : zoomShift);
      } else if (myElev > 0) {
        targetZoom = Math.max(0.72, 1.0 - myElev * 0.06);
      }
      smoothedZoom += (targetZoom - smoothedZoom) * 0.08;

      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.scale(smoothedZoom, smoothedZoom);
      ctx.translate(-me.x, -me.y);

      WorldRenderer.drawWorld(ctx, canvas, worldMeta, me, foods, fish, smoothedZoom);

      // Draw creatures within vision & line-of-sight rules
      for (const other of Object.values(creatures)) {
        const otx = Math.max(0, Math.min(worldMeta.width - 1, Math.floor(other.x / worldMeta.tileSize)));
        const oty = Math.max(0, Math.min(worldMeta.height - 1, Math.floor(other.y / worldMeta.tileSize)));
        const oTile = worldMeta.tiles[oty * worldMeta.width + otx];
        const oElev = oTile ? oTile.elev : 0;

        if (other.id !== me.id) {
          if (Math.hypot(other.x - me.x, other.y - me.y) > smoothedVision.range * 1.25) continue;
          if (WorldRenderer.isOccludedByHigherTerrain(worldMeta, me, other, myElev, oElev)) continue;
        }
        CreatureRenderer.drawCreature(ctx, other, animTime, other.id === me.id && myAccount ? myAccount.achievements : []);
      }

      // Draw yellow 50-tile Herd Alarm / Rallying Cry sound ripples
      soundRipples = soundRipples.filter((sr) => {
        sr.radius += 18;
        ctx.beginPath();
        ctx.arc(sr.x, sr.y, sr.radius, 0, Math.PI * 2);
        ctx.strokeStyle = sr.color;
        ctx.lineWidth = 3;
        ctx.stroke();
        return sr.radius < sr.maxRadius;
      });

      ctx.restore();

      WorldRenderer.drawElevationFogAndSightCone(ctx, canvas, me, smoothedVision, myElev);

      // Update Editor Preview Canvas if Menu is open
      if (!menuOverlay.classList.contains('hidden')) {
        const pCanvas = document.getElementById('editor-preview-canvas');
        const pCtx = pCanvas.getContext('2d');
        pCtx.clearRect(0, 0, pCanvas.width, pCanvas.height);
        pCtx.save();
        pCtx.translate(pCanvas.width / 2, pCanvas.height / 2);
        pCtx.scale(previewZoom, previewZoom);
        const clone = { ...me, x: 0, y: 0, angle: 0 };
        CreatureRenderer.drawCreature(pCtx, clone, animTime, myAccount ? myAccount.achievements : []);
        pCtx.restore();
      }

      // Update Minimap ('M' key)
      if (!minimap.classList.contains('hidden')) {
        mctx.clearRect(0, 0, minimap.width, minimap.height);
        const sx = minimap.width / (worldMeta.width * worldMeta.tileSize);
        const sy = minimap.height / (worldMeta.height * worldMeta.tileSize);
        mctx.fillStyle = '#22c55e';
        mctx.fillRect(me.x * sx - 3, me.y * sy - 3, 6, 6);
      }
    }

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();
