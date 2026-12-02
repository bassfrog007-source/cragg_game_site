// main.js — WebSocket sync, HUD, Menu tabs, full Creature Appearance Editor with draft/save & canvas drag, Minimap, and Controls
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
  let smoothedZoom = 1.0;
  let smoothedVision = { range: 420, coneRad: 1.48 };

  // Creature Appearance Editor State
  let draftCustomLook = null;
  let selectedPart = { type: 'body', index: 0, key: 'hp' }; // body | pattern | tail | feet | armor | fin | bar
  let previewZoom = 1.0;
  let draggingPreview = false;
  let dragStart = { x: 0, y: 0 };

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

    const statusEl = document.getElementById('login-status');
    if (statusEl) statusEl.textContent = 'Connecting to server...';

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'login', username: myUsername, diet }));
      document.getElementById('login-modal').classList.add('hidden');
    };

    ws.onerror = () => {
      document.getElementById('login-modal').classList.remove('hidden');
      if (statusEl) statusEl.textContent = 'Could not reach game server. Check your WebSocket URL or Render server status.';
    };

    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'init') {
        myCreatureId = msg.creatureId;
        myAccount = msg.account;
        worldMeta = msg.worldMeta;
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
    if (!menuOverlay.classList.contains('hidden')) {
      initAppearanceDraft();
      refreshMenuUI();
    }
  });
  document.getElementById('close-menu-btn').addEventListener('click', () => menuOverlay.classList.add('hidden'));

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.add('active');
      if (btn.dataset.tab === 'tab-editor') {
        initAppearanceDraft();
      }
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

  document.getElementById('send-group-btn').addEventListener('click', () => {
    if (ws && selectedAccountTarget && selectedAccountTarget !== myUsername) {
      ws.send(JSON.stringify({ type: 'group_request', targetUsername: selectedAccountTarget }));
    }
  });

  // --- APPEARANCE EDITOR DRAFT / SAVE / SELECTION / DRAG WORKFLOW ---
  function getActivePlayer() {
    return creatures[myCreatureId] || {
      id: 'preview_local', x: 9000, y: 9000, angle: 0, diet: 'omnivore',
      traits: { aquatic: 0, armor: 0, bodyMass: 0, movementSpeed: 0 },
      stats: { radius: 30, maxHp: 100, maxStamina: 45, baseSpeed: 180, baseVision: 420, baseConeDeg: 85, chevrons: 0 },
      hp: 100, water: 100, stamina: 45
    };
  }

  function initAppearanceDraft() {
    const player = getActivePlayer();
    const saved = CreatureRenderer.ensureCustomLook(player);
    draftCustomLook = JSON.parse(JSON.stringify(saved));
    syncSharedColorPicker();
    renderAppearanceControls();
  }

  function setSelectedPart(nextSel) {
    selectedPart = { ...selectedPart, ...nextSel };
    syncSharedColorPicker();
    renderAppearanceControls();
  }

  function syncSharedColorPicker() {
    if (!draftCustomLook) return;
    const picker = document.getElementById('sharedPartColorPicker');
    const badge = document.getElementById('selectedPartLabel');
    let color = draftCustomLook.hullColor;
    let label = 'Hull';

    if (selectedPart.type === 'pattern') {
      color = draftCustomLook.patternColor;
      label = 'Pattern';
    } else if (selectedPart.type === 'tail') {
      color = draftCustomLook.tail.color;
      label = 'Tail';
    } else if (selectedPart.type === 'feet') {
      color = draftCustomLook.feet.color;
      label = 'Feet';
    } else if (selectedPart.type === 'armor') {
      const piece = draftCustomLook.armorPieces[selectedPart.index];
      if (piece) color = piece.color;
      label = `Armor #${selectedPart.index + 1}`;
    } else if (selectedPart.type === 'fin') {
      const fin = draftCustomLook.finPairs[selectedPart.index];
      if (fin) color = fin.color;
      label = `Fin Pair #${selectedPart.index + 1}`;
    } else if (selectedPart.type === 'bar') {
      label = `${selectedPart.key.toUpperCase()} Bar`;
    }

    if (picker && /^#[0-9a-fA-F]{6}$/.test(color)) picker.value = color;
    if (badge) badge.textContent = `Selected: ${label}`;
  }

  document.getElementById('sharedPartColorPicker').addEventListener('input', (e) => {
    if (!draftCustomLook) return;
    const c = e.target.value;
    if (selectedPart.type === 'body') draftCustomLook.hullColor = c;
    else if (selectedPart.type === 'pattern') draftCustomLook.patternColor = c;
    else if (selectedPart.type === 'tail') draftCustomLook.tail.color = c;
    else if (selectedPart.type === 'feet') draftCustomLook.feet.color = c;
    else if (selectedPart.type === 'armor' && draftCustomLook.armorPieces[selectedPart.index]) {
      draftCustomLook.armorPieces[selectedPart.index].color = c;
    } else if (selectedPart.type === 'fin' && draftCustomLook.finPairs[selectedPart.index]) {
      draftCustomLook.finPairs[selectedPart.index].color = c;
    }
  });

  document.getElementById('resetDraftBtn').addEventListener('click', () => {
    const player = getActivePlayer();
    const saved = CreatureRenderer.ensureCustomLook(player);
    draftCustomLook = JSON.parse(JSON.stringify(saved));
    syncSharedColorPicker();
    renderAppearanceControls();
  });

  document.getElementById('saveAppearanceBtn').addEventListener('click', () => {
    const player = getActivePlayer();
    if (!draftCustomLook) return;
    player.customLook = JSON.parse(JSON.stringify(draftCustomLook));
    CreatureRenderer.ensureCustomLook(player);
    if (myAccount) {
      myAccount.activeCreature = player;
      try { localStorage.setItem(`cragg_account_${myUsername}`, JSON.stringify(myAccount)); } catch {}
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'update_style', style: player.customLook }));
    }
    showBanner('Appearance saved to creature & account.');
  });

  document.getElementById('appearanceSectionFilter').addEventListener('change', renderAppearanceControls);

  // Zoom controls (10% to 250%)
  function setPreviewZoom(val) {
    previewZoom = Math.max(0.1, Math.min(2.5, +val.toFixed(2)));
    document.getElementById('previewZoomReadout').textContent = `${Math.round(previewZoom * 100)}%`;
  }
  document.getElementById('previewZoomOutBtn').addEventListener('click', () => setPreviewZoom(previewZoom - 0.15));
  document.getElementById('previewZoomResetBtn').addEventListener('click', () => setPreviewZoom(1.0));
  document.getElementById('previewZoomInBtn').addEventListener('click', () => setPreviewZoom(previewZoom + 0.15));

  const previewCanvas = document.getElementById('appearancePreview');
  previewCanvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    setPreviewZoom(previewZoom + (e.deltaY < 0 ? 0.1 : -0.1));
  }, { passive: false });

  // Direct Canvas Selection & Drag Manipulation
  function getPreviewWorldCoords(e) {
    const rect = previewCanvas.getBoundingClientRect();
    const sx = (e.clientX - rect.left) * (previewCanvas.width / rect.width);
    const sy = (e.clientY - rect.top) * (previewCanvas.height / rect.height);
    return {
      wx: (sx - previewCanvas.width / 2) / previewZoom,
      wy: (sy - previewCanvas.height / 2) / previewZoom
    };
  }

  previewCanvas.addEventListener('mousedown', (e) => {
    if (!draftCustomLook) return;
    const player = getActivePlayer();
    const { radius: r } = CreatureRenderer.getEvolutionHullMetrics(player);
    const { wx, wy } = getPreviewWorldCoords(e);

    // Hit-test stat bars first
    for (const bKey of ['hp', 'water', 'stamina']) {
      const b = draftCustomLook.bars[bKey];
      if (b && Math.hypot(wx - b.x, wy - b.y) <= 24) {
        setSelectedPart({ type: 'bar', key: bKey });
        draggingPreview = true;
        dragStart = { x: wx, y: wy };
        return;
      }
    }

    // Hit-test unlocked armor pieces
    const unlockedArmor = CreatureRenderer.getUnlockedArmorCount(player);
    for (let i = 0; i < unlockedArmor; i++) {
      const ap = draftCustomLook.armorPieces[i];
      const ang = (ap.angle * Math.PI) / 180;
      const ax = Math.cos(ang) * r * ap.offset;
      const ay = Math.sin(ang) * r * ap.offset;
      if (Math.hypot(wx - ax, wy - ay) <= 18) {
        setSelectedPart({ type: 'armor', index: i });
        draggingPreview = true;
        dragStart = { x: wx, y: wy };
        return;
      }
    }

    // Hit-test unlocked fin pairs
    const unlockedFins = CreatureRenderer.getUnlockedFinPairCount(player);
    for (let i = 0; i < unlockedFins; i++) {
      const fp = draftCustomLook.finPairs[i];
      const fx = r * fp.x;
      const fy = r * fp.y;
      if (Math.hypot(wx - fx, wy - fy) <= 22 || Math.hypot(wx - fx, wy + fy) <= 22) {
        setSelectedPart({ type: 'fin', index: i });
        draggingPreview = true;
        dragStart = { x: wx, y: wy };
        return;
      }
    }

    // Hit-test tail
    const tx = -r * 0.9 + draftCustomLook.tail.x;
    const ty = draftCustomLook.tail.y;
    if (Math.hypot(wx - tx, wy - ty) <= r * 0.85) {
      setSelectedPart({ type: 'tail' });
      draggingPreview = true;
      dragStart = { x: wx, y: wy };
      return;
    }

    // Default to body hull
    setSelectedPart({ type: 'body' });
  });

  window.addEventListener('mousemove', (e) => {
    if (!draggingPreview || !draftCustomLook) return;
    const player = getActivePlayer();
    const { radius: r } = CreatureRenderer.getEvolutionHullMetrics(player);
    const { wx, wy } = getPreviewWorldCoords(e);
    const dx = wx - dragStart.x;
    const dy = wy - dragStart.y;
    dragStart = { x: wx, y: wy };

    if (selectedPart.type === 'bar') {
      const b = draftCustomLook.bars[selectedPart.key];
      b.x = Math.round(Math.max(-90, Math.min(90, b.x + dx)));
      b.y = Math.round(Math.max(-90, Math.min(90, b.y + dy)));
    } else if (selectedPart.type === 'tail') {
      draftCustomLook.tail.x = Math.round(Math.max(-45, Math.min(25, draftCustomLook.tail.x + dx)));
      draftCustomLook.tail.y = Math.round(Math.max(-45, Math.min(45, draftCustomLook.tail.y + dy)));
    } else if (selectedPart.type === 'armor') {
      const ap = draftCustomLook.armorPieces[selectedPart.index];
      ap.angle = Math.round(((Math.atan2(wy, wx) * 180) / Math.PI + 360) % 360);
      ap.offset = +(Math.max(0.5, Math.min(1.6, Math.hypot(wx, wy) / Math.max(12, r))).toFixed(2));
    } else if (selectedPart.type === 'fin') {
      const fp = draftCustomLook.finPairs[selectedPart.index];
      fp.x = +(Math.max(-1.0, Math.min(1.0, wx / Math.max(12, r))).toFixed(2));
      fp.y = +(Math.max(0.2, Math.min(1.5, Math.abs(wy) / Math.max(12, r))).toFixed(2));
    }
  });

  window.addEventListener('mouseup', () => { if (draggingPreview) { draggingPreview = false; renderAppearanceControls(); } });

  function renderAppearanceControls() {
    const col = document.getElementById('appearanceControlsCol');
    if (!col || !draftCustomLook) return;
    const filter = document.getElementById('appearanceSectionFilter').value;
    const player = getActivePlayer();
    const unlockedArmor = CreatureRenderer.getUnlockedArmorCount(player);
    const unlockedFins = CreatureRenderer.getUnlockedFinPairCount(player);

    let html = '';

    // SECTION 1: Body Hull & Markings + Tail + Feet
    if (filter === 'all' || filter === 'body') {
      html += `
        <div class="app-section-card">
          <div class="app-section-header"><span>Body Hull &amp; Markings</span></div>
          <div class="app-row">
            <button class="compact-btn ${selectedPart.type === 'body' ? 'active-part' : ''}" data-sel-type="body">Hull Color</button>
            <button class="compact-btn ${selectedPart.type === 'pattern' ? 'active-part' : ''}" data-sel-type="pattern">Pattern Color</button>
            <label>Marking:
              <select id="ctrlMarking" class="compact-select">
                <option value="solid" ${draftCustomLook.marking === 'solid' ? 'selected' : ''}>Solid Hull</option>
                <option value="dorsal_spine" ${draftCustomLook.marking === 'dorsal_spine' ? 'selected' : ''}>Dorsal Spine</option>
                <option value="cross_stripes" ${draftCustomLook.marking === 'cross_stripes' ? 'selected' : ''}>Cross Stripes</option>
                <option value="dappled_spots" ${draftCustomLook.marking === 'dappled_spots' ? 'selected' : ''}>Dappled Spots</option>
              </select>
            </label>
          </div>
        </div>

        <div class="app-section-card">
          <div class="app-section-header">
            <span>Tail</span>
            <label><input type="checkbox" id="ctrlTailAnim" ${draftCustomLook.tail.animate ? 'checked' : ''} /> Animate</label>
          </div>
          <div class="app-row">
            <button class="compact-btn ${selectedPart.type === 'tail' ? 'active-part' : ''}" data-sel-type="tail">Color Tail</button>
            <label>Shape:
              <select id="ctrlTailShape" class="compact-select">
                <option value="tapered" ${draftCustomLook.tail.shape === 'tapered' ? 'selected' : ''}>Tapered</option>
                <option value="fluke" ${draftCustomLook.tail.shape === 'fluke' ? 'selected' : ''}>Fluke</option>
                <option value="forked" ${draftCustomLook.tail.shape === 'forked' ? 'selected' : ''}>Forked</option>
                <option value="rounded" ${draftCustomLook.tail.shape === 'rounded' ? 'selected' : ''}>Rounded</option>
              </select>
            </label>
          </div>
          ${sliderHtml('W', 'ctrlTailW', 0.4, 2.2, 0.05, draftCustomLook.tail.w, draftCustomLook.tail.w.toFixed(2))}
          ${sliderHtml('L', 'ctrlTailL', 0.4, 2.2, 0.05, draftCustomLook.tail.l, draftCustomLook.tail.l.toFixed(2))}
          ${sliderHtml('X', 'ctrlTailX', -45, 25, 1, draftCustomLook.tail.x, draftCustomLook.tail.x)}
          ${sliderHtml('Y', 'ctrlTailY', -45, 45, 1, draftCustomLook.tail.y, draftCustomLook.tail.y)}
          ${sliderHtml('Rot', 'ctrlTailRot', -90, 90, 1, draftCustomLook.tail.rot, `${draftCustomLook.tail.rot}°`)}
        </div>

        <div class="app-section-card">
          <div class="app-section-header">
            <span>Feet, Hooves &amp; Claws</span>
            <label><input type="checkbox" id="ctrlFeetShow" ${draftCustomLook.feet.show ? 'checked' : ''} /> Show</label>
          </div>
          <div class="app-row">
            <button class="compact-btn ${selectedPart.type === 'feet' ? 'active-part' : ''}" data-sel-type="feet">Color Feet</button>
            <button class="compact-btn ${draftCustomLook.feet.shape === 'paws' ? 'active-part' : ''}" data-foot-shape="paws">Paws</button>
            <button class="compact-btn ${draftCustomLook.feet.shape === 'hooves' ? 'active-part' : ''}" data-foot-shape="hooves">Hooves</button>
            <button class="compact-btn ${draftCustomLook.feet.shape === 'claws' ? 'active-part' : ''}" data-foot-shape="claws">Claws</button>
          </div>
          ${sliderHtml('Size', 'ctrlFeetSize', 8, 25, 1, draftCustomLook.feet.size, `${draftCustomLook.feet.size}%`)}
          ${sliderHtml('Spread', 'ctrlFeetSpread', 0.4, 1.6, 0.05, draftCustomLook.feet.spread, draftCustomLook.feet.spread.toFixed(2))}
          ${sliderHtml('Front X', 'ctrlFeetFrontX', -0.2, 0.9, 0.05, draftCustomLook.feet.frontX, draftCustomLook.feet.frontX.toFixed(2))}
          ${sliderHtml('Back X', 'ctrlFeetBackX', -0.9, 0.2, 0.05, draftCustomLook.feet.backX, draftCustomLook.feet.backX.toFixed(2))}
        </div>
      `;
    }

    // SECTION 2: Modular Armor & Aquatic Fins
    if (filter === 'all' || filter === 'armor_fins') {
      let armorHtml = `<div class="app-section-card"><div class="app-section-header"><span>Modular Armor</span><span>${unlockedArmor} / 6 Unlocked</span></div>`;
      if (unlockedArmor === 0) {
        armorHtml += `<div class="app-row" style="color:#9ca3af;">Upgrade Modular Carapace Armor in Evolution Traits to unlock pieces.</div>`;
      } else {
        for (let i = 0; i < unlockedArmor; i++) {
          const ap = draftCustomLook.armorPieces[i];
          const active = selectedPart.type === 'armor' && selectedPart.index === i;
          armorHtml += `
            <div class="sub-piece-box">
              <div class="app-row">
                <button class="compact-btn ${active ? 'active-part' : ''}" data-sel-armor="${i}">Piece #${i + 1} (${ap.angle}°)</button>
                <select class="compact-select" data-armor-shape="${i}">
                  <option value="curved_plate" ${ap.shape === 'curved_plate' ? 'selected' : ''}>Curved Plate</option>
                  <option value="horn" ${ap.shape === 'horn' ? 'selected' : ''}>Long Thin Triangle (Horn)</option>
                  <option value="broad_spike" ${ap.shape === 'broad_spike' ? 'selected' : ''}>Broad Spike</option>
                  <option value="round_stud" ${ap.shape === 'round_stud' ? 'selected' : ''}>Round Stud</option>
                </select>
              </div>
              ${sliderHtml('Angle', `armorAng_${i}`, 0, 359, 1, ap.angle, `${ap.angle}°`)}
              ${sliderHtml('Offset', `armorOff_${i}`, 0.5, 1.6, 0.05, ap.offset, ap.offset.toFixed(2))}
              ${sliderHtml('W', `armorW_${i}`, 0.4, 2.2, 0.05, ap.w, ap.w.toFixed(2))}
              ${sliderHtml('L', `armorL_${i}`, 0.4, 2.2, 0.05, ap.l, ap.l.toFixed(2))}
            </div>
          `;
        }
      }
      armorHtml += `</div>`;

      let finsHtml = `<div class="app-section-card"><div class="app-section-header"><span>Aquatic Fins</span><span>${unlockedFins} / 2 Pairs Unlocked</span></div>`;
      if (unlockedFins === 0) {
        finsHtml += `<div class="app-row" style="color:#9ca3af;">Upgrade Aquatic Adaptation (+1 or higher) to unlock side fin pairs.</div>`;
      } else {
        for (let i = 0; i < unlockedFins; i++) {
          const fp = draftCustomLook.finPairs[i];
          const active = selectedPart.type === 'fin' && selectedPart.index === i;
          finsHtml += `
            <div class="sub-piece-box">
              <div class="app-row">
                <button class="compact-btn ${active ? 'active-part' : ''}" data-sel-fin="${i}">Fin Pair #${i + 1}</button>
                <label><input type="checkbox" data-fin-wave="${i}" ${fp.animate ? 'checked' : ''} /> Wave</label>
              </div>
              ${sliderHtml('X', `finX_${i}`, -1.0, 1.0, 0.05, fp.x, fp.x.toFixed(2))}
              ${sliderHtml('Y', `finY_${i}`, 0.2, 1.5, 0.05, fp.y, fp.y.toFixed(2))}
              ${sliderHtml('Rot', `finRot_${i}`, -90, 90, 1, fp.rot, `${fp.rot}°`)}
              ${sliderHtml('W', `finW_${i}`, 0.4, 2.2, 0.05, fp.w, fp.w.toFixed(2))}
              ${sliderHtml('L', `finL_${i}`, 0.4, 2.2, 0.05, fp.l, fp.l.toFixed(2))}
            </div>
          `;
        }
      }
      finsHtml += `</div>`;
      html += armorHtml + finsHtml;
    }

    // SECTION 3: Health, Water & Stamina Bars
    if (filter === 'all' || filter === 'bars') {
      const barNames = [
        ['hp', 'Health Bar'],
        ['water', 'Water Bar'],
        ['stamina', 'Stamina Bar']
      ];
      let barsHtml = `<div class="app-section-card"><div class="app-section-header"><span>Health, Water &amp; Stamina Bars</span></div>`;
      for (const [bKey, bLabel] of barNames) {
        const b = draftCustomLook.bars[bKey];
        const active = selectedPart.type === 'bar' && selectedPart.key === bKey;
        barsHtml += `
          <div class="sub-piece-box">
            <div class="app-row">
              <button class="compact-btn ${active ? 'active-part' : ''}" data-sel-bar="${bKey}">${bLabel}</button>
              <button class="compact-btn" data-bar-center="${bKey}">Centerline</button>
              <select class="compact-select" data-bar-style="${bKey}">
                <option value="straight" ${b.style === 'straight' ? 'selected' : ''}>Straight Line</option>
                <option value="contour" ${b.style === 'contour' ? 'selected' : ''}>Follow Body Contour</option>
              </select>
            </div>
            ${sliderHtml('X', `barX_${bKey}`, -90, 90, 1, b.x, b.x)}
            ${sliderHtml('Y', `barY_${bKey}`, -90, 90, 1, b.y, b.y)}
            ${sliderHtml('Rot', `barRot_${bKey}`, -180, 180, 1, b.rot, `${b.rot}°`)}
            ${sliderHtml('ArcR', `barArc_${bKey}`, 16, 90, 1, b.arcR, b.arcR)}
          </div>
        `;
      }
      barsHtml += `</div>`;
      html += barsHtml;
    }

    col.innerHTML = html;
    bindAppearanceControlEvents(col);
  }

  function sliderHtml(label, id, min, max, step, val, displayVal) {
    return `
      <div class="slider-row">
        <span>${label}</span>
        <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}" />
        <span class="slider-val" id="${id}_val">${displayVal}</span>
      </div>
    `;
  }

  function bindAppearanceControlEvents(col) {
    col.querySelectorAll('[data-sel-type]').forEach(btn => {
      btn.onclick = () => setSelectedPart({ type: btn.dataset.selType });
    });
    col.querySelectorAll('[data-sel-armor]').forEach(btn => {
      btn.onclick = () => setSelectedPart({ type: 'armor', index: parseInt(btn.dataset.selArmor, 10) });
    });
    col.querySelectorAll('[data-sel-fin]').forEach(btn => {
      btn.onclick = () => setSelectedPart({ type: 'fin', index: parseInt(btn.dataset.selFin, 10) });
    });
    col.querySelectorAll('[data-sel-bar]').forEach(btn => {
      btn.onclick = () => setSelectedPart({ type: 'bar', key: btn.dataset.selBar });
    });
    col.querySelectorAll('[data-bar-center]').forEach(btn => {
      btn.onclick = () => {
        draftCustomLook.bars[btn.dataset.barCenter].y = 0;
        renderAppearanceControls();
      };
    });
    col.querySelectorAll('[data-foot-shape]').forEach(btn => {
      btn.onclick = () => {
        draftCustomLook.feet.shape = btn.dataset.footShape;
        renderAppearanceControls();
      };
    });

    const bind = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', fn);
    };

    bind('ctrlMarking', e => { draftCustomLook.marking = e.target.value; });
    bind('ctrlTailAnim', e => { draftCustomLook.tail.animate = e.target.checked; });
    bind('ctrlTailShape', e => { draftCustomLook.tail.shape = e.target.value; });
    bind('ctrlTailW', e => { draftCustomLook.tail.w = parseFloat(e.target.value); document.getElementById('ctrlTailW_val').textContent = draftCustomLook.tail.w.toFixed(2); });
    bind('ctrlTailL', e => { draftCustomLook.tail.l = parseFloat(e.target.value); document.getElementById('ctrlTailL_val').textContent = draftCustomLook.tail.l.toFixed(2); });
    bind('ctrlTailX', e => { draftCustomLook.tail.x = parseInt(e.target.value, 10); document.getElementById('ctrlTailX_val').textContent = draftCustomLook.tail.x; });
    bind('ctrlTailY', e => { draftCustomLook.tail.y = parseInt(e.target.value, 10); document.getElementById('ctrlTailY_val').textContent = draftCustomLook.tail.y; });
    bind('ctrlTailRot', e => { draftCustomLook.tail.rot = parseInt(e.target.value, 10); document.getElementById('ctrlTailRot_val').textContent = `${draftCustomLook.tail.rot}°`; });

    bind('ctrlFeetShow', e => { draftCustomLook.feet.show = e.target.checked; });
    bind('ctrlFeetSize', e => { draftCustomLook.feet.size = parseInt(e.target.value, 10); document.getElementById('ctrlFeetSize_val').textContent = `${draftCustomLook.feet.size}%`; });
    bind('ctrlFeetSpread', e => { draftCustomLook.feet.spread = parseFloat(e.target.value); document.getElementById('ctrlFeetSpread_val').textContent = draftCustomLook.feet.spread.toFixed(2); });
    bind('ctrlFeetFrontX', e => { draftCustomLook.feet.frontX = parseFloat(e.target.value); document.getElementById('ctrlFeetFrontX_val').textContent = draftCustomLook.feet.frontX.toFixed(2); });
    bind('ctrlFeetBackX', e => { draftCustomLook.feet.backX = parseFloat(e.target.value); document.getElementById('ctrlFeetBackX_val').textContent = draftCustomLook.feet.backX.toFixed(2); });

    col.querySelectorAll('[data-armor-shape]').forEach(sel => {
      sel.onchange = () => { draftCustomLook.armorPieces[parseInt(sel.dataset.armorShape, 10)].shape = sel.value; };
    });
    for (let i = 0; i < 6; i++) {
      bind(`armorAng_${i}`, e => { draftCustomLook.armorPieces[i].angle = parseInt(e.target.value, 10); document.getElementById(`armorAng_${i}_val`).textContent = `${draftCustomLook.armorPieces[i].angle}°`; });
      bind(`armorOff_${i}`, e => { draftCustomLook.armorPieces[i].offset = parseFloat(e.target.value); document.getElementById(`armorOff_${i}_val`).textContent = draftCustomLook.armorPieces[i].offset.toFixed(2); });
      bind(`armorW_${i}`, e => { draftCustomLook.armorPieces[i].w = parseFloat(e.target.value); document.getElementById(`armorW_${i}_val`).textContent = draftCustomLook.armorPieces[i].w.toFixed(2); });
      bind(`armorL_${i}`, e => { draftCustomLook.armorPieces[i].l = parseFloat(e.target.value); document.getElementById(`armorL_${i}_val`).textContent = draftCustomLook.armorPieces[i].l.toFixed(2); });
    }

    col.querySelectorAll('[data-fin-wave]').forEach(chk => {
      chk.onchange = () => { draftCustomLook.finPairs[parseInt(chk.dataset.finWave, 10)].animate = chk.checked; };
    });
    for (let i = 0; i < 2; i++) {
      bind(`finX_${i}`, e => { draftCustomLook.finPairs[i].x = parseFloat(e.target.value); document.getElementById(`finX_${i}_val`).textContent = draftCustomLook.finPairs[i].x.toFixed(2); });
      bind(`finY_${i}`, e => { draftCustomLook.finPairs[i].y = parseFloat(e.target.value); document.getElementById(`finY_${i}_val`).textContent = draftCustomLook.finPairs[i].y.toFixed(2); });
      bind(`finRot_${i}`, e => { draftCustomLook.finPairs[i].rot = parseInt(e.target.value, 10); document.getElementById(`finRot_${i}_val`).textContent = `${draftCustomLook.finPairs[i].rot}°`; });
      bind(`finW_${i}`, e => { draftCustomLook.finPairs[i].w = parseFloat(e.target.value); document.getElementById(`finW_${i}_val`).textContent = draftCustomLook.finPairs[i].w.toFixed(2); });
      bind(`finL_${i}`, e => { draftCustomLook.finPairs[i].l = parseFloat(e.target.value); document.getElementById(`finL_${i}_val`).textContent = draftCustomLook.finPairs[i].l.toFixed(2); });
    }

    col.querySelectorAll('[data-bar-style]').forEach(sel => {
      sel.onchange = () => { draftCustomLook.bars[sel.dataset.barStyle].style = sel.value; };
    });
    for (const bKey of ['hp', 'water', 'stamina']) {
      bind(`barX_${bKey}`, e => { draftCustomLook.bars[bKey].x = parseInt(e.target.value, 10); document.getElementById(`barX_${bKey}_val`).textContent = draftCustomLook.bars[bKey].x; });
      bind(`barY_${bKey}`, e => { draftCustomLook.bars[bKey].y = parseInt(e.target.value, 10); document.getElementById(`barY_${bKey}_val`).textContent = draftCustomLook.bars[bKey].y; });
      bind(`barRot_${bKey}`, e => { draftCustomLook.bars[bKey].rot = parseInt(e.target.value, 10); document.getElementById(`barRot_${bKey}_val`).textContent = `${draftCustomLook.bars[bKey].rot}°`; });
      bind(`barArc_${bKey}`, e => { draftCustomLook.bars[bKey].arcR = parseInt(e.target.value, 10); document.getElementById(`barArc_${bKey}_val`).textContent = draftCustomLook.bars[bKey].arcR; });
    }
  }

  function drawPreviewGrid(pCtx, w, h) {
    pCtx.save();
    pCtx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    pCtx.lineWidth = 1;
    const step = 20;
    for (let x = (w / 2) % step; x < w; x += step) {
      pCtx.beginPath(); pCtx.moveTo(x, 0); pCtx.lineTo(x, h); pCtx.stroke();
    }
    for (let y = (h / 2) % step; y < h; y += step) {
      pCtx.beginPath(); pCtx.moveTo(0, y); pCtx.lineTo(w, y); pCtx.stroke();
    }
    // Crosshairs
    pCtx.strokeStyle = 'rgba(111, 209, 153, 0.25)';
    pCtx.beginPath();
    pCtx.moveTo(w / 2, 0); pCtx.lineTo(w / 2, h);
    pCtx.moveTo(0, h / 2); pCtx.lineTo(w, h / 2);
    pCtx.stroke();
    pCtx.restore();
  }

  async function refreshMenuUI() {
    const me = creatures[myCreatureId];
    if (!me) return;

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
        b.className = 'compact-btn';
        b.textContent = val ? 'Refund (+1 EP)' : 'Unlock (-1 EP)';
        b.onclick = () => ws.send(JSON.stringify({ type: 'upgrade_trait', trait: key }));
        btns.appendChild(b);
      } else {
        const minus = document.createElement('button');
        minus.className = 'compact-btn';
        minus.textContent = '-';
        minus.onclick = () => ws.send(JSON.stringify({ type: 'upgrade_trait', trait: key, delta: -1 }));
        const plus = document.createElement('button');
        plus.className = 'compact-btn';
        plus.textContent = '+';
        plus.onclick = () => ws.send(JSON.stringify({ type: 'upgrade_trait', trait: key, delta: 1 }));
        btns.append(minus, plus);
      }
      row.appendChild(btns);
      traitsList.appendChild(row);
    });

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
      btn.className = 'compact-btn';
      btn.textContent = unlocked ? 'Unlocked' : 'Unlock (1 SP)';
      btn.disabled = unlocked;
      btn.onclick = () => ws.send(JSON.stringify({ type: 'unlock_skill', skillId: sid }));
      row.appendChild(btn);
      skillsList.appendChild(row);
    });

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

    const persEl = document.getElementById('personal-nursery-list');
    persEl.innerHTML = '';
    ((myAccount && myAccount.personalNursery) || []).forEach((item, idx) => {
      const r = document.createElement('div');
      r.className = 'nursery-row';
      r.innerHTML = `<span>${item.diet.toUpperCase()} Offspring #${idx + 1}</span>`;
      const b = document.createElement('button');
      b.className = 'compact-btn';
      b.textContent = 'Select';
      b.onclick = () => {
        pendingNurseryChoice = { source: 'personal', index: idx };
        document.getElementById('nursery-swap-popup').classList.remove('hidden');
      };
      r.appendChild(b);
      persEl.appendChild(r);
    });
  }

  function updateHUD() {
    const me = creatures[myCreatureId];
    if (!me) return;

    if (me.diet === 'omnivore') {
      omniHud.classList.remove('hidden');
      const pct = ((me.omnivoreMeter + 30) / 60) * 100;
      document.getElementById('omni-marker').style.left = `${Math.max(0, Math.min(100, pct))}%`;
    } else {
      omniHud.classList.add('hidden');
    }

    const hotbar = document.getElementById('skill-hotbar');
    hotbar.innerHTML = `<div class="hotbar-slot">[LMB] Attack</div><div class="hotbar-slot">Auto-Eat (3s)</div>`;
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

    if (e.code === 'Space') e.preventDefault();
    if (e.code === 'KeyM') minimap.classList.toggle('hidden');
    if (e.code === 'KeyC' || e.code === 'ControlLeft') {
      me.sneaking = !me.sneaking;
      if (me.sneaking) me.sprinting = false;
    }
    if (e.code === 'KeyG') {
      menuOverlay.classList.remove('hidden');
      document.querySelector('[data-tab="tab-account"]').click();
    }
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
      x: me.x,
      y: me.y,
      angle: me.angle,
      vx: me.vx || 0,
      vy: me.vy || 0,
      sprinting: !!me.sprinting,
      sneaking: !!me.sneaking,
      input: {
        forward: !!keys['KeyW'] || !!keys['ArrowUp'],
        backward: !!keys['KeyS'] || !!keys['ArrowDown'],
        left: !!keys['KeyA'] || !!keys['ArrowLeft'],
        right: !!keys['KeyD'] || !!keys['ArrowRight']
      }
    }));
  }, 60);

  // Main Render Loop
  let lastFrameTs = performance.now();
  function render(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;
    stepLocalSimulation(dt);
    const animTime = ts / 1000;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const me = getActivePlayer();
    if (!worldMeta || !Array.isArray(worldMeta.tiles) || worldMeta.tiles.length === 0) {
      ctx.fillStyle = '#3a7d44';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else {
      const tx = Math.max(0, Math.min(worldMeta.width - 1, Math.floor(me.x / worldMeta.tileSize)));
      const ty = Math.max(0, Math.min(worldMeta.height - 1, Math.floor(me.y / worldMeta.tileSize)));
      const myTile = worldMeta.tiles[ty * worldMeta.width + tx];
      const myElev = myTile ? myTile.elev : 0;

      const targetVis = WorldRenderer.getEffectiveVision(me, myElev, myTile ? myTile.biome : 'grass');
      smoothedVision.range += (targetVis.range - smoothedVision.range) * 0.08;
      smoothedVision.coneRad += (targetVis.coneRad - smoothedVision.coneRad) * 0.08;

      let targetZoom = 1.0;
      if (myElev < 0) {
        const zoomShift = Math.abs(myElev) * 0.08;
        targetZoom = 1.0 + ((me.traits && me.traits.aquatic >= 1 && me.diving) ? zoomShift * 0.5 : zoomShift);
      } else if (myElev > 0) {
        targetZoom = Math.max(0.72, 1.0 - myElev * 0.06);
      }
      smoothedZoom += (targetZoom - smoothedZoom) * 0.08;

      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.scale(smoothedZoom, smoothedZoom);
      ctx.translate(-me.x, -me.y);

      WorldRenderer.drawWorld(ctx, canvas, worldMeta, me, foods, fish, { x: me.x, y: me.y, zoom: smoothedZoom });

      for (const other of Object.values(creatures)) {
        const otx = Math.max(0, Math.min(worldMeta.width - 1, Math.floor(other.x / worldMeta.tileSize)));
        const oty = Math.max(0, Math.min(worldMeta.height - 1, Math.floor(other.y / worldMeta.tileSize)));
        const oTile = worldMeta.tiles[oty * worldMeta.width + otx];
        const oElev = oTile ? oTile.elev : 0;

        if (other.id !== me.id) {
          if (Math.hypot(other.x - me.x, other.y - me.y) > smoothedVision.range * 1.25) continue;
          if (WorldRenderer.isOccludedByHigherTerrain(worldMeta, me, other, myElev, oElev)) continue;
        }
        const inCov = WorldRenderer.isCreatureInCover(worldMeta, other);
        CreatureRenderer.drawCreature(ctx, other, animTime, other.id === me.id && myAccount ? myAccount.achievements : [], null, null, oElev, inCov);
      }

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

      WorldRenderer.drawElevationFogAndSightCone(ctx, canvas, me, smoothedVision, myElev, smoothedZoom);

      if (!minimap.classList.contains('hidden')) {
        mctx.clearRect(0, 0, minimap.width, minimap.height);
        const sx = minimap.width / (worldMeta.width * worldMeta.tileSize);
        const sy = minimap.height / (worldMeta.height * worldMeta.tileSize);
        mctx.fillStyle = '#6fd199';
        mctx.fillRect(me.x * sx - 3, me.y * sy - 3, 6, 6);
      }
    }

    // Live Appearance Preview Canvas (326x275 with coordinate grid, crosshairs, draftCustomLook & dashed gold selection)
    if (!menuOverlay.classList.contains('hidden')) {
      const pCanvas = document.getElementById('appearancePreview');
      const pCtx = pCanvas.getContext('2d');
      pCtx.clearRect(0, 0, pCanvas.width, pCanvas.height);
      drawPreviewGrid(pCtx, pCanvas.width, pCanvas.height);

      pCtx.save();
      pCtx.translate(pCanvas.width / 2, pCanvas.height / 2);
      pCtx.scale(previewZoom, previewZoom);
      const clone = { ...me, x: 0, y: 0, angle: 0 };
      CreatureRenderer.drawCreature(
        pCtx,
        clone,
        animTime,
        myAccount ? myAccount.achievements : [],
        draftCustomLook,
        selectedPart
      );
      pCtx.restore();
    }

    requestAnimationFrame(render);
  }


// Local terrain & elevation movement helper
  function computeTerrainSpeedFactor(creature, fromTile, toTile, dt) {
    const tr = creature.traits || {};
    const biome = toTile ? toTile.biome : 'grass';
    let mult = 1.0;

    // Biome modifiers (land, jungle, dirt/dried riverbed, water/aquatic)
    if (biome === 'jungle') mult *= 0.88;
    else if (biome === 'dirt') mult *= 0.92;
    else if (biome === 'water') {
      mult *= (tr.aquatic || 0) >= 1 ? 1.15 : 0.65;
    } else {
      // Land / grass
      if ((tr.aquatic || 0) >= 1 && !creature.diving) {
        creature.landGraceLocal = typeof creature.landGraceLocal === 'number' ? Math.max(0, creature.landGraceLocal - dt) : 2.0;
        if (creature.landGraceLocal <= 0) mult *= 0.5;
      } else {
        creature.landGraceLocal = 2.0;
      }
    }

    // Uphill / downhill elevation modifier (Sure-Footed / hill-climb applied before Stamina modifiers)
    const fromElev = fromTile ? fromTile.elev : 0;
    const toElev = toTile ? toTile.elev : 0;
    const elevDiff = toElev - fromElev;
    if (elevDiff > 0) {
      const hillClimb = tr.sureFooted || 0;
      const netClimb = Math.max(0, elevDiff - hillClimb * 0.25);
      const stamRelief = Math.max(0, (tr.stamina || 0) * 0.01);
      mult *= Math.max(0.25, 1 - netClimb * 0.22 + stamRelief);
    } else if (elevDiff < 0) {
      mult *= Math.min(1.2, 1 + Math.abs(elevDiff) * 0.05);
    }

    return mult;
  }


  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function screenToWorld(screenX, screenY, cam) {
    return {
      x: cam.x + (screenX - canvas.width * 0.5) / cam.zoom,
      y: cam.y + (screenY - canvas.height * 0.5) / cam.zoom
    };
  }

  function stepPlayerControlsRef(player, mapData, inputState, mouseScreen, cam, dt) {
    if (!player || player.hp <= 0 || player.inDenId || player.isSleeping || inputState.uiOpen) {
      player.vx = 0;
      player.vy = 0;
      player.isMoving = false;
      return;
    }

    const mouseWorld = screenToWorld(mouseScreen.x, mouseScreen.y, cam);
    const targetAngle = Math.atan2(mouseWorld.y - player.y, mouseWorld.x - player.x);
    const angleDiff = normalizeAngle(targetAngle - (player.angle || 0));
    const maxTurnStep = ((player.stats && player.stats.turnRate) || 2.6) * dt;
    if (Math.abs(angleDiff) <= maxTurnStep) {
      player.angle = targetAngle;
    } else {
      player.angle = normalizeAngle((player.angle || 0) + Math.sign(angleDiff) * maxTurnStep);
    }

    const forward = (inputState.up ? 1 : 0) - (inputState.down ? 1 : 0);
    const strafe = (inputState.right ? 1 : 0) - (inputState.left ? 1 : 0);
    if (forward === 0 && strafe === 0) {
      player.vx = 0;
      player.vy = 0;
      player.isMoving = false;
      return;
    }

    if (inputState.sprint && (player.stamina ?? 45) > 1) {
      player.sneaking = false;
      player.sprinting = true;
    } else {
      player.sprinting = false;
    }

    if (player.eatingFoodId) {
      player.eatingFoodId = null;
      player.eatProgress = 0;
    }

    const fwdX = Math.cos(targetAngle);
    const fwdY = Math.sin(targetAngle);
    const rightX = -fwdY;
    const rightY = fwdX;
    const rawX = fwdX * forward + rightX * strafe;
    const rawY = fwdY * forward + rightY * strafe;
    const mag = Math.hypot(rawX, rawY) || 1;
    const dirX = rawX / mag;
    const dirY = rawY / mag;

    const curElev = WorldRenderer.getElevationAt(mapData, player.x, player.y);
    const baseSpeed = (player.stats && player.stats.baseSpeed) || 154;
    let speedMult = 1.0;
    if (inputState.sprint && (player.stamina ?? 45) > 1) speedMult *= 1.42;
    else if (player.sneaking) speedMult *= 0.62;

    const stepDist = baseSpeed * speedMult * dt;
    const nextX = Math.max(WorldRenderer.HEX_R, Math.min(WorldRenderer.WORLD_W - WorldRenderer.HEX_R, player.x + dirX * stepDist));
    const nextY = Math.max(WorldRenderer.HEX_R, Math.min(WorldRenderer.WORLD_H - WorldRenderer.HEX_R, player.y + dirY * stepDist));
    const nextElev = WorldRenderer.getElevationAt(mapData, nextX, nextY);

    if (Math.abs(nextElev - curElev) <= 2) {
      player.x = nextX;
      player.y = nextY;
      player.vx = dirX * baseSpeed * speedMult;
      player.vy = dirY * baseSpeed * speedMult;
      player.isMoving = true;
    } else {
      player.vx = 0;
      player.vy = 0;
      player.isMoving = false;
    }
  }

  function stepAICreatureRef(ai, mapData, dt) {
    if (!ai || ai.hp <= 0 || ai.inDenId || ai.isSleeping || (ai.spawnProtectTimer || 0) > 0) {
      if (ai) { ai.vx = 0; ai.vy = 0; ai.isMoving = false; }
      return;
    }

    if (typeof ai.aiTargetAngle !== 'number') {
      ai.aiTargetAngle = ai.angle || 0;
      ai.aiTimer = 1.5 + Math.random() * 2.0;
    }

    ai.aiTimer -= dt;
    if (ai.aiTimer <= 0) {
      ai.aiTimer = 1.8 + Math.random() * 2.4;
      ai.aiTargetAngle = normalizeAngle((ai.angle || 0) + (Math.random() - 0.5) * 1.6);
    }

    const diff = normalizeAngle(ai.aiTargetAngle - (ai.angle || 0));
    const turnStep = ((ai.stats && ai.stats.turnRate) || 2.2) * dt;
    if (Math.abs(diff) <= turnStep) {
      ai.angle = ai.aiTargetAngle;
    } else {
      ai.angle = normalizeAngle((ai.angle || 0) + Math.sign(diff) * turnStep);
    }

    const alignFactor = Math.abs(diff) > 1.2 ? 0.35 : 1.0;
    const speed = ((ai.stats && ai.stats.baseSpeed) || 140) * 0.75 * alignFactor;
    const nx = Math.max(WorldRenderer.HEX_R, Math.min(WorldRenderer.WORLD_W - WorldRenderer.HEX_R, ai.x + Math.cos(ai.angle) * speed * dt));
    const ny = Math.max(WorldRenderer.HEX_R, Math.min(WorldRenderer.WORLD_H - WorldRenderer.HEX_R, ai.y + Math.sin(ai.angle) * speed * dt));

    const curBiome = WorldRenderer.getBiomeAt(mapData, ai.x, ai.y);
    const nextBiome = WorldRenderer.getBiomeAt(mapData, nx, ny);
    const curElev = WorldRenderer.getElevationAt(mapData, ai.x, ai.y);
    const nextElev = WorldRenderer.getElevationAt(mapData, nx, ny);
    const isAquatic = (ai.traits?.aquatic || 0) >= 1;

    const blockedByWater = !isAquatic && curBiome !== 2 && nextBiome === 2;
    const blockedByCliff = Math.abs(nextElev - curElev) > 2;

    if (blockedByWater || blockedByCliff) {
      ai.aiTargetAngle = normalizeAngle((ai.angle || 0) + Math.PI * (0.75 + Math.random() * 0.5));
      ai.aiTimer = 1.5;
      ai.vx = 0;
      ai.vy = 0;
      ai.isMoving = false;
    } else {
      ai.x = nx;
      ai.y = ny;
      ai.vx = Math.cos(ai.angle) * speed;
      ai.vy = Math.sin(ai.angle) * speed;
      ai.isMoving = true;
    }
  }

  function stepLocalSimulation(dt) {
    const uiOpen = !document.getElementById('login-modal').classList.contains('hidden')
      || !document.getElementById('menu-overlay').classList.contains('hidden')
      || !document.getElementById('group-invite-popup').classList.contains('hidden')
      || !document.getElementById('nursery-swap-popup').classList.contains('hidden');
    if (!creatures || typeof creatures !== 'object') return;
    const cam = { x: creatures[myCreatureId]?.x ?? 6000, y: creatures[myCreatureId]?.y ?? 5500, zoom: smoothedZoom };
    const inputState = { up: !!keys['KeyW'] || !!keys['ArrowUp'], down: !!keys['KeyS'] || !!keys['ArrowDown'], left: !!keys['KeyA'] || !!keys['ArrowLeft'], right: !!keys['KeyD'] || !!keys['ArrowRight'], sprint: !!keys['ShiftLeft'] || !!keys['ShiftRight'] || !!keys['Space'], uiOpen };
    for (const c of Object.values(creatures)) {
      if (!c) continue;
      if (typeof c.spawnProtectTimer === 'number' && c.spawnProtectTimer > 0) c.spawnProtectTimer = Math.max(0, c.spawnProtectTimer - dt);
      if (c.id === myCreatureId) {
        stepPlayerControlsRef(c, worldMeta, inputState, { x: mouseX, y: mouseY }, cam, dt);
      } else if (c.isAI) {
        stepAICreatureRef(c, worldMeta, dt);
      }
    }
  }


  // Map Editor modal controls
  const mapEditorModal = document.getElementById('map-editor-modal');
  const meBtn = document.getElementById('map-editor-btn');
  const closeMeBtn = document.getElementById('close-map-editor-btn');
  if (meBtn && mapEditorModal) {
    meBtn.addEventListener('click', () => {
      mapEditorModal.classList.remove('hidden');
      drawMapEditorPreview();
    });
  }
  if (closeMeBtn && mapEditorModal) {
    closeMeBtn.addEventListener('click', () => mapEditorModal.classList.add('hidden'));
  }

  function drawMapEditorPreview() {
    const meCanvas = document.getElementById('map-editor-canvas');
    if (!meCanvas || !worldMeta || !Array.isArray(worldMeta.tiles) || worldMeta.tiles.length === 0) return;
    const mCtx = meCanvas.getContext('2d');
    mCtx.clearRect(0, 0, meCanvas.width, meCanvas.height);
    const cols = worldMeta.cols || 76;
    const rows = worldMeta.rows || 80;
    const cw = meCanvas.width / cols;
    const ch = meCanvas.height / rows;
    const palette = ['#2d4739', '#1c3627', '#224b6e', '#4b4f56', '#59422b'];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const b = Number(worldMeta.tiles[r * cols + c] || 0);
        mCtx.fillStyle = palette[b] || palette[0];
        mCtx.fillRect(c * cw, r * ch, cw + 0.5, ch + 0.5);
      }
    }
  }

  const meCanvasEl = document.getElementById('map-editor-canvas');
  if (meCanvasEl) {
    meCanvasEl.addEventListener('click', (e) => {
      if (!worldMeta || !Array.isArray(worldMeta.tiles)) return;
      const rect = meCanvasEl.getBoundingClientRect();
      const cols = worldMeta.cols || 76;
      const rows = worldMeta.rows || 80;
      const c = Math.max(0, Math.min(cols - 1, Math.floor(((e.clientX - rect.left) / rect.width) * cols)));
      const r = Math.max(0, Math.min(rows - 1, Math.floor(((e.clientY - rect.top) / rect.height) * rows)));
      const idx = r * cols + c;
      const biomeVal = parseInt(document.getElementById('me-biome-select').value, 10);
      const elevVal = Math.max(-4, Math.min(4, parseInt(document.getElementById('me-elev-input').value, 10) || 0));
      worldMeta.tiles[idx] = biomeVal;
      if (!Array.isArray(worldMeta.elevation)) worldMeta.elevation = new Array(cols * rows).fill(0);
      worldMeta.elevation[idx] = elevVal;
      drawMapEditorPreview();
    });
  }

  const meSaveBtn = document.getElementById('me-save-btn');
  if (meSaveBtn) {
    meSaveBtn.addEventListener('click', () => {
      if (ws && ws.readyState === WebSocket.OPEN && worldMeta) {
        ws.send(JSON.stringify({ type: 'save_map', mapData: worldMeta }));
        showBanner('Saved map to active_map.json.');
      }
    });
  }

  requestAnimationFrame(render);
})();
