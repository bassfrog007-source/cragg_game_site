const MAX_AI_CAP = 85;
const MAX_HERD_CAP = 4;
const DROUGHT_ROLL_INTERVAL_SEC = 900; // 15 minutes
const DROUGHT_WARNING_SEC = 60;        // 1 minute warning
const DROUGHT_MIN_SEC = 60;            // 1 minute min duration
const DROUGHT_MAX_SEC = 300;           // 5 minutes max duration
const FEED_PAUSE_SEC = 3.0;            // 3-second feeding timer

let mode = 'play';
let activeTool = 'grassland';
let brushSize = 3;
let randomRotationEnabled = true;

let cam = { x: 6000, y: 6000, zoom: 0.45 };
let isPanning = false;
let isPainting = false;
let paintedStrokeTiles = new Set();
let panStart = { x: 0, y: 0 };
let mouseScreen = { x: 0, y: 0 };
let mouseWorld = { x: 6000, y: 6000 };

let view3D = false;
let showWorldMap = false;
let worldMapView = { zoom: 1.0, panX: 0, panY: 0, isDragging: false, dragStartX: 0, dragStartY: 0, origPanX: 0, origPanY: 0 };

function resetWorldMapView() {
  worldMapView.zoom = 1.0;
  worldMapView.panX = 0;
  worldMapView.panY = 0;
  worldMapView.isDragging = false;
}
let radialWheelOpen = false;
let radialHoverEmote = null;
let activeUnifiedTab = 'skills';
let appearanceDragTarget = null;
let selectedAppearancePart = { kind: 'body', index: 0 };
let appearancePreviewZoom = 1.0;
let draftCustomLook = null;

let playInput = { targetAngle: 0, w: false, a: false, s: false, d: false, lookLeft: false, lookRight: false, sprint: false };
let regenTimer = 0;
let bannerTimeout = null;

const modeBtn = document.getElementById('modeBtn');
const viewToggleBtn = document.getElementById('viewToggleBtn');
const mapToggleBtn = document.getElementById('mapToggleBtn');
const unifiedMenuBtn = document.getElementById('unifiedMenuBtn');
const palette = document.getElementById('palette');
const editorFilePanel = document.getElementById('editorFilePanel');
const playActionsPanel = document.getElementById('playActionsPanel');
const hint = document.getElementById('controls-hint');
const coordsEl = document.getElementById('coords');
const brushSlider = document.getElementById('brushSize');
const sizeVal = document.getElementById('sizeVal');
const helpDropdown = document.getElementById('helpDropdown');
const fileInput = document.getElementById('fileInput');

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function dietColor(diet) {
  if (diet === 'carnivore') return '#ff5c5c';
  if (diet === 'herbivore') return '#66d966';
  return '#5ca8e6';
}

function darkenHex(hex, factor) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.min(255, Math.round(((num >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((num >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((num & 255) * factor)));
  return `rgb(${r}, ${g}, ${b})`;
}

function isInventoryMenuOpen() {
  return document.getElementById('unifiedMenuModal').style.display === 'flex';
}

function isUIOpen() {
  return onboardingActiveFlag ||
    introCrawlActive ||
    playerDeathTimer > 0 ||
    isCeremonyActive() ||
    showWorldMap ||
    radialWheelOpen ||
    isInventoryMenuOpen() ||
    document.getElementById('offspringChoiceModal').style.display === 'flex' ||
    document.getElementById('herdSwapModal').style.display === 'flex' ||
    document.getElementById('abandonedDenModal').style.display === 'flex' ||
    document.getElementById('offlineDeathModal').style.display === 'flex';
}

function showBanner(msg, color = '#6fd199', duration = 10000) {
  const el = document.getElementById('statusBanner');
  if (!el) return;
  el.textContent = msg;
  el.style.borderColor = color;
  el.style.opacity = '1';
  el.style.display = 'block';
  clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(() => {
    el.style.display = 'none';
  }, duration);
}

function refreshKeybindLabels() {
  document.getElementById('hkMove').textContent = `${formatKeyCode(keybinds.moveUp)} ${formatKeyCode(keybinds.moveLeft)} ${formatKeyCode(keybinds.moveDown)} ${formatKeyCode(keybinds.moveRight)}`;
  document.getElementById('hkPrimary').textContent = formatKeyCode(keybinds.primaryAttack);
  document.getElementById('hkSecondary').textContent = formatKeyCode(keybinds.secondarySkill);
  document.getElementById('hkSprint').textContent = formatKeyCode(keybinds.sprint);
  document.getElementById('hkSneak').textContent = formatKeyCode(keybinds.sneak);
  document.getElementById('hkEmotes').textContent = `${formatKeyCode(keybinds.emoteCourt)} / ${formatKeyCode(keybinds.emoteAccept)} / ${formatKeyCode(keybinds.emoteReject)}`;
  document.getElementById('hkMenu').textContent = formatKeyCode(keybinds.openMenu);
  document.getElementById('hkMisc').textContent = `${formatKeyCode(keybinds.toggle3D)} / ${formatKeyCode(keybinds.openMap)} / ${formatKeyCode(keybinds.restBed)} / ${formatKeyCode(keybinds.digDen)}`;
  document.getElementById('unifiedMenuBtn').innerHTML = `Inventory (${formatKeyCode(keybinds.openMenu)})<span id="menuBadge" class="badge">${getMenuBadgeTotal()}</span>`;
  document.getElementById('mapToggleBtn').textContent = `Map (${formatKeyCode(keybinds.openMap)})`;
  document.getElementById('sneakBtn').textContent = `${sneakActive ? 'Sneak: ON' : 'Sneak: OFF'} (${formatKeyCode(keybinds.sneak)})`;
  document.getElementById('bedBtn').textContent = `Rest Bed (${formatKeyCode(keybinds.restBed)})`;
  document.getElementById('denBtn').textContent = `Den (${formatKeyCode(keybinds.digDen)})`;
}

function updateOmniDietHUD(player) {
  const bar = document.getElementById('omniDietBar');
  if (!player || mode !== 'play' || player.diet !== 'omnivore' || showWorldMap) {
    bar.style.display = 'none';
    return;
  }
  bar.style.display = 'flex';
  const shift = player.omniShift || 0;
  const pct = 50 + (shift / 30) * 50;
  document.getElementById('omniDietMarker').style.left = `${Math.max(2, Math.min(98, pct))}%`;
  const label = shift === 0
    ? 'OMNIVORE (0 / 30)'
    : (shift > 0 ? `OMNIVORE (+${shift} / 30 Meat)` : `OMNIVORE (${shift} / 30 Flora)`);
  document.getElementById('omniDietStatus').textContent = label;
}

function findBiomeSpot(preferredBiome, nearX = null, nearY = null) {
  for (let i = 0; i < 40; i++) {
    let c, r;
    if (nearX !== null && i < 20) {
      const originHex = worldToHex(nearX, nearY);
      const colSpan = Math.max(2, Math.round(1600 / HEX_W));
      const rowSpan = Math.max(2, Math.round(1600 / HEX_ROW_STEP));
      c = Math.max(1, Math.min(GRID_COLS - 2, originHex.c + Math.round((Math.random() - 0.5) * colSpan)));
      r = Math.max(1, Math.min(GRID_ROWS - 2, originHex.r + Math.round((Math.random() - 0.5) * rowSpan)));
    } else {
      c = 1 + Math.floor(Math.random() * (GRID_COLS - 2));
      r = 1 + Math.floor(Math.random() * (GRID_ROWS - 2));
    }
    const center = getHexCenter(c, r);
    const jitterR = Math.random() * (HEX_R * 0.35);
    const jitterA = Math.random() * Math.PI * 2;
    const x = Math.max(60, Math.min(WORLD_W - 60, center.x + Math.cos(jitterA) * jitterR));
    const y = Math.max(60, Math.min(WORLD_H - 60, center.y + Math.sin(jitterA) * jitterR));
    if (i < 28 && getEffectiveBiomeAt(x, y) !== preferredBiome) continue;
    if (!isInsideSolidBoulder(x, y, 45)) return { x, y };
  }
  return { x: mapData.spawn.x + (Math.random() - 0.5) * 600, y: mapData.spawn.y + (Math.random() - 0.5) * 600 };
}

function revealAround(x, y, range) {
  const pad = range + HEX_R * 1.4;
  const minC = Math.max(0, Math.floor((x - pad) / HEX_W));
  const maxC = Math.min(GRID_COLS - 1, Math.ceil((x + pad) / HEX_W));
  const minR = Math.max(0, Math.floor((y - pad) / HEX_ROW_STEP));
  const maxR = Math.min(GRID_ROWS - 1, Math.ceil((y + pad) / HEX_ROW_STEP));
  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      const center = getHexCenter(c, r);
      if (Math.hypot(center.x - x, center.y - y) <= range + HEX_R * 0.75) {
        exploredTiles[r * GRID_COLS + c] = 1;
      }
    }
  }
}

function resetProgressionClock() {
  activeSurvivalHours = 0;
  earnedPointsCount = 0;
  nextPointIntervalHours = 1;
}


let onboardingStep = 'idle'; // 'idle' | 'account' | 'creature'
let pendingOnboardingAccount = '';
let onboardingActiveFlag = false;

function hasCompletedFirstOnboarding() {
  try {
    return localStorage.getItem('evo_first_onboarding_done_v1') === '1';
  } catch {
    return false;
  }
}

function markFirstOnboardingDone() {
  try {
    localStorage.setItem('evo_first_onboarding_done_v1', '1');
  } catch {}
}

function ensureOnboardingModalElement() {
  let modal = document.getElementById('firstRunOnboardingModal');
  if (modal) return modal;

  modal = document.createElement('div');
  modal.id = 'firstRunOnboardingModal';
  modal.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:2500',
    'display:none',
    'align-items:center',
    'justify-content:center',
    'background:rgba(8, 10, 14, 0.90)',
    'padding:16px',
    'font-family:system-ui, -apple-system, sans-serif'
  ].join(';');

  modal.innerHTML = `
    <div style="width:100%; max-width:460px; background:#191d24; color:#e6e8ec; border:1px solid rgba(255,255,255,0.16); border-radius:10px; padding:20px; box-shadow:0 16px 48px rgba(0,0,0,0.65);">
      <div id="onboardingAccountStep">
        <h3 style="margin:0 0 6px 0; font-size:16px; color:#6fd199;">Create Your Account</h3>
        <p style="margin:0 0 12px 0; font-size:12px; color:#a8b0bc;">Enter an account name to save your creature, nursery, and progress.</p>
        <input type="text" id="onboardingAccountInput" placeholder="Enter account name..." maxlength="24" style="width:100%; box-sizing:border-box; background:#101318; color:#e6e8ec; border:1px solid rgba(255,255,255,0.22); border-radius:6px; padding:9px 11px; font-size:13px; margin-bottom:10px;">
        <div id="onboardingAccountError" style="display:none; color:#ff7b7b; font-size:11.5px; margin-bottom:8px;">Please enter an account name first.</div>
        <div style="display:flex; justify-content:flex-end; gap:8px;">
          <button type="button" id="onboardingAccountNextBtn" class="active" style="padding:7px 14px; font-size:12.5px; font-weight:600; cursor:pointer;">Next: Choose Creature →</button>
        </div>
      </div>

      <div id="onboardingCreatureStep" style="display:none;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
          <h3 style="margin:0; font-size:16px; color:#6fd199;">Choose Starting Creature</h3>
          <button type="button" id="onboardingBackToAccountBtn" style="padding:4px 8px; font-size:11px; cursor:pointer;">← Change Name</button>
        </div>
        <p id="onboardingAccountBanner" style="margin:0 0 12px 0; font-size:12px; color:#a8b0bc;"></p>
        <div id="onboardingCreatureChoices" style="display:flex; flex-direction:column; gap:7px; max-height:340px; overflow-y:auto;"></div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const inputEl = document.getElementById('onboardingAccountInput');
  const errEl = document.getElementById('onboardingAccountError');
  const nextBtn = document.getElementById('onboardingAccountNextBtn');
  const backBtn = document.getElementById('onboardingBackToAccountBtn');

  const submitAccountName = () => {
    const clean = (inputEl.value || '').trim();
    if (!clean) {
      errEl.style.display = 'block';
      inputEl.focus();
      return;
    }
    errEl.style.display = 'none';
    pendingOnboardingAccount = clean;
    openOnboardingCreatureStep(clean);
  };

  nextBtn.addEventListener('click', submitAccountName);
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitAccountName();
    }
  });

  backBtn.addEventListener('click', () => {
    openOnboardingAccountStep(pendingOnboardingAccount);
  });

  return modal;
}

function openOnboardingAccountStep(prefill = '') {
  const modal = ensureOnboardingModalElement();
  onboardingStep = 'account';
  onboardingActiveFlag = true;
  introCrawlActive = false;
  clearMovementInputs();

  const crawlEl = document.getElementById('introCrawlOverlay');
  if (crawlEl) crawlEl.style.display = 'none';

  document.getElementById('onboardingAccountStep').style.display = 'block';
  document.getElementById('onboardingCreatureStep').style.display = 'none';
  const inputEl = document.getElementById('onboardingAccountInput');
  const errEl = document.getElementById('onboardingAccountError');
  errEl.style.display = 'none';
  inputEl.value = prefill || currentAccountName || '';

  const store = typeof getAccountsStore === 'function' ? getAccountsStore() : {};
  const savedNames = Object.keys(store || {});
  let pickerEl = document.getElementById('onboardingSavedAccountsPicker');
  if (!pickerEl) {
    pickerEl = document.createElement('div');
    pickerEl.id = 'onboardingSavedAccountsPicker';
    pickerEl.style.cssText = 'margin-bottom:12px;';
    inputEl.parentNode.insertBefore(pickerEl, inputEl);
  }

  if (savedNames.length > 0) {
    pickerEl.innerHTML = `
      <div style="font-size:11.5px; color:#b8c0cc; margin-bottom:6px;">Select an existing account or type a new name below:</div>
      <div style="display:flex; flex-direction:column; gap:6px; max-height:175px; overflow-y:auto;">
        ${savedNames.map(name => {
          const accObj = store[name] || {};
          const snap = accObj.savedCreatureSnapshot;
          const creatureSummary = (snap && (snap.hp ?? 100) > 0)
            ? `${snap.name || snap.archKey || 'Creature'}${snap.inDen ? ' (In Den)' : ''}`
            : 'No active creature';
          return `
            <button type="button" data-pick-saved-acc="${encodeURIComponent(name)}" style="display:flex; justify-content:space-between; align-items:center; text-align:left; padding:8px 10px; border-radius:6px; background:#222832; color:#e6e8ec; border:1px solid rgba(255,255,255,0.16); cursor:pointer;">
              <span><b>${name}</b><br><span style="font-size:11px; color:#9aa2ae;">${creatureSummary}</span></span>
              <span style="color:#6fd199; font-weight:700;">Log In →</span>
            </button>
          `;
        }).join('')}
      </div>
    `;
    pickerEl.querySelectorAll('button[data-pick-saved-acc]').forEach(btn => {
      btn.addEventListener('click', () => {
        const chosenName = decodeURIComponent(btn.getAttribute('data-pick-saved-acc') || '');
        if (!chosenName) return;
        const accStore = getAccountsStore();
        const chosenAcc = accStore[chosenName];
        currentAccountName = chosenName;
        markFirstOnboardingDone();
        onboardingStep = 'idle';
        onboardingActiveFlag = false;
        modal.style.display = 'none';
        if (typeof loginToLiveAccount === 'function') {
          loginToLiveAccount(chosenName);
        }
        const curPlayer = creatures && creatures[0];
        if (curPlayer && curPlayer.hp > 0) {
          hasSeenFirstIntro = false;
          startIntroAndGrace();
        } else if (chosenAcc && (!chosenAcc.savedCreatureSnapshot || (chosenAcc.savedCreatureSnapshot.hp ?? 0) <= 0)) {
          openOnboardingCreatureStep(chosenName);
        }
      });
    });
  } else {
    pickerEl.innerHTML = '';
  }

  modal.style.display = 'flex';
  setTimeout(() => inputEl.focus(), 20);
}

function openOnboardingCreatureStep(accountName) {
  const modal = ensureOnboardingModalElement();
  onboardingStep = 'creature';
  onboardingActiveFlag = true;
  introCrawlActive = false;
  clearMovementInputs();

  document.getElementById('onboardingAccountStep').style.display = 'none';
  document.getElementById('onboardingCreatureStep').style.display = 'block';
  document.getElementById('onboardingAccountBanner').textContent = `Account: ${accountName} — Pick your starting creature to begin the opening story.`;

  const choicesWrap = document.getElementById('onboardingCreatureChoices');
  choicesWrap.innerHTML = '';

  const choices = [
    { key: 'omnivore_land', title: 'Omnivore (Land)', sub: 'Balanced land scavenger — can shift toward meat or plants over time' },
    { key: 'omnivore_water', title: 'Omnivore (Water)', sub: 'Balanced river/water omnivore with strong water mobility' },
    { key: 'carnivore_land', title: 'Carnivore (Land)', sub: 'Land hunter focused on tracking and taking down prey' },
    { key: 'carnivore_water', title: 'Carnivore (Water)', sub: 'Aquatic hunter built for water ambushes and swimming' },
    { key: 'herbivore_land', title: 'Herbivore (Land)', sub: 'Land grazer built for endurance and defensive survival' },
    { key: 'herbivore_water', title: 'Herbivore (Water)', sub: 'Water grazer adapted to rivers and aquatic flora' }
  ];

  choices.forEach((ch, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.style.cssText = [
      'display:flex',
      'justify-content:space-between',
      'align-items:center',
      'text-align:left',
      'padding:9px 11px',
      'border-radius:6px',
      'background:#222832',
      'color:#e6e8ec',
      'cursor:pointer',
      idx === 0 ? 'border:1px solid #6fd199' : 'border:1px solid rgba(255,255,255,0.16)'
    ].join(';');
    btn.innerHTML = `<span><b>${ch.title}</b><br><span style="font-size:11px; color:#9aa2ae;">${ch.sub}</span></span><span style="color:#6fd199; font-weight:700;">Start →</span>`;
    btn.addEventListener('click', () => {
      completeOnboardingAndStartIntro(accountName, ch.key, ch.title);
    });
    choicesWrap.appendChild(btn);
  });

  modal.style.display = 'flex';
}

function completeOnboardingAndStartIntro(accountName, archKey, archTitle) {
  const clean = (accountName || 'Player').trim();
  const store = getAccountsStore();
  const existing = store[clean];

  currentAccountName = clean;
  currentPlayerArch = archKey;

  if (existing) {
    keybinds = { ...DEFAULT_KEYBINDS, ...(existing.keybinds || {}) };
    personalNursery = Array.isArray(existing.personalNursery) ? existing.personalNursery : [];
    herdNursery = Array.isArray(existing.herdNursery) ? existing.herdNursery : [];
    stashedOfflineHerd = Array.isArray(existing.stashedOfflineHerd) ? existing.stashedOfflineHerd : [];
    refreshKeybindLabels();
  }

  const spec = ARCHETYPES[archKey] || ARCHETYPES.omnivore;
  const isAqua = spec.habitat === 'water' || (spec.aquatic || 0) >= 0.65;
  const sp = typeof getMatchedSpawnPoint === 'function' ? getMatchedSpawnPoint(isAqua) : mapData.spawn;
  const fresh = createCreatureFromArch(archKey, sp.x, sp.y, true);
  fresh.ownerAccount = clean;
  creatures[0] = fresh;
  resetProgressionClock();
  saveAccountSession(false);
  markFirstOnboardingDone();
  updateBadges();
  rebuildBottomHotbar();

  onboardingStep = 'idle';
  onboardingActiveFlag = false;
  const modal = document.getElementById('firstRunOnboardingModal');
  if (modal) modal.style.display = 'none';

  hasSeenFirstIntro = false;
  startIntroAndGrace();
  showBanner(`Account "${clean}" ready with ${archTitle}.`, '#6fd199', 5000);
}

function startIntroAndGrace() {
  if (hasSeenFirstIntro) return;
  if (!currentAccountName && (!hasCompletedFirstOnboarding() || Object.keys(getAccountsStore() || {}).length > 0)) {
    openOnboardingAccountStep(pendingOnboardingAccount || '');
    return;
  }
  hasSeenFirstIntro = true;
  gracePeriodRemaining = 60;
  introCrawlActive = true;
  introCrawlOffset = 45;
  clearMovementInputs();
  document.getElementById('introCrawlOverlay').style.display = 'flex';
  document.getElementById('introCrawlStream').style.transform = `translateY(${introCrawlOffset}px)`;
}

function dismissIntroCrawl() {
  introCrawlActive = false;
  document.getElementById('introCrawlOverlay').style.display = 'none';
  if (gracePeriodRemaining > 0) {
    showBanner(`Grace period active: ${Math.ceil(gracePeriodRemaining)}s of protection remaining to build a bloodline.`, '#6fd199');
  }
}

document.getElementById('skipIntroBtn').addEventListener('click', dismissIntroCrawl);

function populateEcosystem() {
  tileEnergy.fill(TILE_ENERGY_CAP);
  exploredTiles.fill(0);
  plants = [];
  meats = [];
  bloodSpots = [];
  ripples = [];
  breedPulses = [];
  dens = [];
  digSites = [];
  playerBed = null;
  selectedTarget = null;
  sneakActive = false;
  draftCustomLook = null;
  playerDeathTimer = 0;
  ceremonyState.active = false;
  ceremonyState.timer = 0;
  document.getElementById('ceremonyCenterBanner').style.display = 'none';
  document.getElementById('deathOverlayBanner').style.display = 'none';
  clearDroughtState();
  climateTimer = DROUGHT_ROLL_INTERVAL_SEC;
  lastCycleHadDrought = false;
  updateSneakBtn();
  resetProgressionClock();

  for (let i = 0; i < MAX_PLANTS; i++) spawnSinglePlant();

  ensureSpawnPointsArray();
  const fallbackSpawnX = mapData.spawnPoints?.[0]?.x ?? mapData.spawn?.x ?? 6000;
  const fallbackSpawnY = mapData.spawnPoints?.[0]?.y ?? mapData.spawn?.y ?? 6000;
  const initArch = ARCHETYPES[currentPlayerArch] || ARCHETYPES.omnivore;
  const playerIsAqua = initArch.habitat === 'water' || (initArch.aquatic || 0) >= 0.65;
  const pSpawn = getMatchedSpawnPoint(playerIsAqua);
  const spawnX = pSpawn.x;
  const spawnY = pSpawn.y;
  const savedDens = loadWorldDensFromStorage();
  if (savedDens.length > 0) {
    dens = savedDens;
  }
  let player = null;
  if (currentAccountName) {
    const accStore = getAccountsStore();
    const accObj = accStore[currentAccountName];
    if (accObj && accObj.savedCreatureSnapshot && (accObj.savedCreatureSnapshot.hp ?? 100) > 0) {
      player = hydrateCreatureFromSnapshot(accObj.savedCreatureSnapshot, currentAccountName);
      if (player) {
        upgradePoints = accObj.upgradePoints || 0;
        activeSurvivalHours = accObj.activeSurvivalHours || 0;
        earnedPointsCount = accObj.earnedPointsCount || 0;
        nextPointIntervalHours = accObj.nextPointIntervalHours || 1;
      }
    }
  }
  if (!player) {
    player = createCreatureFromArch(currentPlayerArch, spawnX, spawnY, true);
  }
  creatures = [player];

  if (playerGroupId) {
    const f = createCreatureFromArch('omnivore', spawnX + 140, spawnY + 80, false);
    f.name = 'Groupmate';
    f.isFriend = true;
    creatures.push(f);
    friendBot = f;
  } else {
    friendBot = null;
  }

  for (let h of herdNursery) {
    if (creatures.length - 1 < MAX_AI_CAP) {
      const hm = createCreatureFromHybrid(h, player.x + 70, player.y + 50, false);
      hm.isHerdMember = true;
      creatures.push(hm);
    }
  }

  revealAround(player.x, player.y, player.visionRange);

  const aiRoster = [
    'omnivore_land', 'omnivore_water',
    'carnivore_land', 'carnivore_water',
    'herbivore_land', 'herbivore_water'
  ];

  ensurePredatorSpawnPointsArray();
  spawnRoundRobinIndex = 0;
  while (creatures.length - 1 < 75) {
    const idx = creatures.length - 1;
    const key = aiRoster[idx % aiRoster.length];
    const aSpec = ARCHETYPES[key];
    const aiIsAqua = aSpec.habitat === 'water' || (aSpec.aquatic || 0) >= 0.65;
    const isCarnivore = aSpec.diet === 'carnivore';
    const pos = isCarnivore
      ? getPredatorSpawnPoint(aiIsAqua, idx)
      : getMatchedSpawnPoint(aiIsAqua, idx);
    creatures.push(createCreatureFromArch(key, pos.x, pos.y, false));
  }

  startIntroAndGrace();
  updateBadges();
  rebuildBottomHotbar();
}

function switchPlayerArchetype(archKey) {
  if (creatures[0] && creatures[0].hp > 0) return;
  currentPlayerArch = archKey;
}

function adoptNurseryCreature(hybrid) {
  const oldPlayer = creatures[0];
  const myDen = dens.find(d => d.ownerAccount === currentAccountName) || dens[0];
  const spawnX = myDen ? myDen.x : (oldPlayer ? oldPlayer.x : mapData.spawn.x);
  const spawnY = myDen ? myDen.y : (oldPlayer ? oldPlayer.y : mapData.spawn.y);

  draftCustomLook = null;
  const next = createCreatureFromHybrid(hybrid, spawnX, spawnY, true);
  next.angle = oldPlayer ? oldPlayer.angle : 0;
  creatures[0] = next;
  resetProgressionClock();
  closeUnifiedMenu();
  updateBadges();
  rebuildBottomHotbar();
  showBanner(`Now playing as ${hybrid.name} (${hybrid.diet})!`);
}

function getMenuBadgeTotal() {
  const p = creatures[0];
  const availSp = p ? Math.max(0, (p.skillPoints || 0) - (p.unlockedSkills?.length || 0)) : 0;
  return availSp + upgradePoints;
}

function getUnlockedAchievementCount() {
  return ACHIEVEMENT_DEFS.filter(d => Boolean(achievementState.unlocked?.[d.id])).length;
}

function updateBadges() {
  const p = creatures[0];
  const availSp = p ? Math.max(0, (p.skillPoints || 0) - (p.unlockedSkills?.length || 0)) : 0;
  const nursTotal = personalNursery.length + herdNursery.length + publicNursery.length;

  const menuBadge = document.getElementById('menuBadge');
  if (menuBadge) menuBadge.textContent = availSp + upgradePoints;
  document.getElementById('spTabCount').textContent = availSp;
  document.getElementById('epTabCount').textContent = upgradePoints;
  const achBadge = document.getElementById('achTabCount');
  if (achBadge) achBadge.textContent = `${getUnlockedAchievementCount()}/${ACHIEVEMENT_DEFS.length}`;
  document.getElementById('nursTabCount').textContent = nursTotal;

  document.getElementById('persTabCount').textContent = personalNursery.length;
  document.getElementById('herdTabCount').textContent = `${herdNursery.length}/${MAX_HERD_CAP}`;
  document.getElementById('pubTabCount').textContent = publicNursery.length;
  document.getElementById('herdCapLabel').textContent = `${herdNursery.length}/${MAX_HERD_CAP}`;
  document.getElementById('modalPts').textContent = upgradePoints;
  document.getElementById('nextMilestoneHrs').textContent = nextPointIntervalHours;

  if (p) {
    const nextXp = p.skillPoints < XP_MILESTONES.length ? XP_MILESTONES[p.skillPoints] : 'MAX';
    document.getElementById('xpHudBadge').textContent = `XP: ${p.xp || 0}/${nextXp}`;
  }
}

const HOTBAR_POS_STORAGE_KEY = 'evo_skill_hotbar_pos_v1';
let hotbarDragState = { active: false, pointerId: null, offsetX: 0, offsetY: 0 };
let hotbarListenersBound = false;

function clampHotbarToViewport(bar, left, top) {
  const pad = 8;
  const maxW = typeof window.innerWidth === 'number' ? window.innerWidth : 1280;
  const maxH = typeof window.innerHeight === 'number' ? window.innerHeight : 720;
  const rect = bar.getBoundingClientRect();
  const bw = rect.width || bar.offsetWidth || 320;
  const bh = rect.height || bar.offsetHeight || 80;
  const clampedLeft = Math.max(pad, Math.min(Math.max(pad, maxW - bw - pad), left));
  const clampedTop = Math.max(pad, Math.min(Math.max(pad, maxH - bh - pad), top));
  return { left: Math.round(clampedLeft), top: Math.round(clampedTop) };
}

function applySavedHotbarPosition(bar) {
  if (!bar) return;
  try {
    const raw = localStorage.getItem(HOTBAR_POS_STORAGE_KEY);
    if (!raw) return;
    const pos = JSON.parse(raw);
    if (typeof pos?.left === 'number' && typeof pos?.top === 'number') {
      bar.classList.add('custom-pos');
      const clamped = clampHotbarToViewport(bar, pos.left, pos.top);
      bar.style.left = `${clamped.left}px`;
      bar.style.top = `${clamped.top}px`;
      bar.style.bottom = 'auto';
    }
  } catch {}
}

function saveHotbarPosition(left, top) {
  try {
    localStorage.setItem(HOTBAR_POS_STORAGE_KEY, JSON.stringify({ left: Math.round(left), top: Math.round(top) }));
  } catch {}
}

function ensureHotbarDragListeners(bar) {
  if (!bar || hotbarListenersBound) return;
  hotbarListenersBound = true;

  bar.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const handle = e.target.closest('.hotbar-drag-handle');
    const onBarBg = e.target === bar;
    if (!handle && !onBarBg) return;

    e.preventDefault();
    e.stopPropagation();

    const rect = bar.getBoundingClientRect();
    if (!bar.classList.contains('custom-pos')) {
      bar.classList.add('custom-pos');
      bar.style.left = `${Math.round(rect.left)}px`;
      bar.style.top = `${Math.round(rect.top)}px`;
      bar.style.bottom = 'auto';
    }

    hotbarDragState.active = true;
    hotbarDragState.pointerId = e.pointerId;
    hotbarDragState.offsetX = e.clientX - rect.left;
    hotbarDragState.offsetY = e.clientY - rect.top;
    bar.classList.add('dragging');
    try { bar.setPointerCapture(e.pointerId); } catch {}
  });

  bar.addEventListener('pointermove', (e) => {
    if (!hotbarDragState.active || e.pointerId !== hotbarDragState.pointerId) return;
    e.preventDefault();
    const next = clampHotbarToViewport(bar, e.clientX - hotbarDragState.offsetX, e.clientY - hotbarDragState.offsetY);
    bar.style.left = `${next.left}px`;
    bar.style.top = `${next.top}px`;
  });

  const finishDrag = (e) => {
    if (!hotbarDragState.active) return;
    if (e && e.pointerId !== undefined && e.pointerId !== hotbarDragState.pointerId) return;
    const rect = bar.getBoundingClientRect();
    const clamped = clampHotbarToViewport(bar, rect.left, rect.top);
    bar.style.left = `${clamped.left}px`;
    bar.style.top = `${clamped.top}px`;
    saveHotbarPosition(clamped.left, clamped.top);
    hotbarDragState.active = false;
    hotbarDragState.pointerId = null;
    bar.classList.remove('dragging');
    try { if (e && e.pointerId !== undefined) bar.releasePointerCapture(e.pointerId); } catch {}
  };

  bar.addEventListener('pointerup', finishDrag);
  bar.addEventListener('pointercancel', finishDrag);

  window.addEventListener('resize', () => {
    if (!bar.classList.contains('custom-pos')) return;
    const rect = bar.getBoundingClientRect();
    const clamped = clampHotbarToViewport(bar, rect.left, rect.top);
    bar.style.left = `${clamped.left}px`;
    bar.style.top = `${clamped.top}px`;
  });
}

function rebuildBottomHotbar() {
  const bar = document.getElementById('skillHotbar');
  const p = creatures[0];
  if (!p || mode !== 'play') {
    bar.style.display = 'none';
    return;
  }
  bar.style.display = 'flex';
  ensureHotbarDragListeners(bar);

  const diet = p.diet || 'omnivore';
  const primaryArt = diet === 'carnivore' ? 'strike_carnivore'
    : diet === 'herbivore' ? 'strike_herbivore'
    : 'strike_omnivore';
  const primaryLabel = diet === 'carnivore' ? 'Lunge Bite'
    : diet === 'herbivore' ? 'Headbutt'
    : 'Snap';

  const slots = [
    {
      id: 'primary',
      art: primaryArt,
      key: formatKeyCode(keybinds.primaryAttack),
      label: primaryLabel,
      unlocked: true
    },
    ...(DIET_SKILLS[diet] || DIET_SKILLS.omnivore).map(sk => ({
      id: sk.id,
      art: sk.art,
      key: sk.type === 'active' ? formatKeyCode(keybinds.secondarySkill) : 'PASSIVE',
      label: sk.name,
      unlocked: (p.unlockedSkills || []).includes(sk.id)
    })),
    {
      id: 'earth_movers',
      art: 'herb_surefoot',
      key: formatKeyCode(keybinds.digEarthMover),
      label: `Earth Movers Lv${p.earthMoversLevel || 0}`,
      unlocked: (p.earthMoversLevel || 0) > 0
    }
  ];

  bar.innerHTML = `<div class="hotbar-drag-handle" title="Drag hotbar anywhere on screen">⋮⋮</div>` + slots.map((s, idx) => `
    <div class="hotbar-slot ${s.unlocked ? 'unlocked' : 'locked'}" title="${s.label}">
      <span class="hotbar-key">${s.key}</span>
      <canvas id="hbCanvas_${idx}" width="36" height="36"></canvas>
      <span class="hotbar-label">${s.label}</span>
      <div class="hotbar-cd" id="hbCd_${s.id}"></div>
    </div>
  `).join('');

  slots.forEach((s, idx) => {
    drawSkillSprite(document.getElementById(`hbCanvas_${idx}`), s.art);
  });

  applySavedHotbarPosition(bar);
}

function updateBottomHotbarCooldowns() {
  const p = creatures[0];
  if (!p) return;
  const pCd = document.getElementById('hbCd_primary');
  if (pCd) {
    if (p.attackCooldown > 0) {
      pCd.style.display = 'flex';
      pCd.textContent = p.attackCooldown.toFixed(1);
    } else {
      pCd.style.display = 'none';
    }
  }
  const secId = p.diet === 'carnivore' ? 'carn_maul' : p.diet === 'herbivore' ? 'herb_kick' : 'omni_feint';
  const sCd = document.getElementById(`hbCd_${secId}`);
  if (sCd) {
    if (p.secondaryCooldown > 0) {
      sCd.style.display = 'flex';
      sCd.textContent = p.secondaryCooldown.toFixed(1);
    } else {
      sCd.style.display = 'none';
    }
  }
}

function openOffspringChoiceModal(child, spawnX, spawnY) {
  clearMovementInputs();
  pendingOffspring = { child, spawnX, spawnY };
  updateBadges();
  const summary = document.getElementById('offspringChoiceSummary');
  summary.innerHTML = `
    <strong style="font-size:13px; color:#ff85c0;">${child.name}</strong> <span class="arch-tag">${child.diet}</span>
    <div class="stat-line">Size: ${child.radius} | Speed: ${child.maxSpeed} | Stam: ${child.maxStamina} | Water: ${child.maxWater} | Swim: ${Math.round(child.aquatic * 100)}% | Efficiency: ${Math.round((child.efficiency || 1) * 100)}%</div>
  `;
  document.getElementById('offspringChoiceModal').style.display = 'flex';
}

function addOffspringToHerd(child, spawnX, spawnY) {
  const hm = createCreatureFromHybrid(child, spawnX + 24, spawnY + 24, false);
  hm.isHerdMember = true;
  hm.ownerAccount = currentAccountName;
  herdNursery.push(child);
  if (creatures.length - 1 < MAX_AI_CAP) {
    creatures.push(hm);
  }
  updateBadges();
  showBanner(`${child.name} joined your AI Herd/Pack (${herdNursery.length}/${MAX_HERD_CAP}).`, '#5ca8e6');
}

function openHerdSwapModal(child, spawnX, spawnY) {
  pendingSwapChild = { child, spawnX, spawnY };
  const swapList = document.getElementById('herdSwapList');
  swapList.innerHTML = '';

  herdNursery.forEach((member, idx) => {
    const card = document.createElement('div');
    card.className = 'card-item';
    card.innerHTML = `
      <div>
        <strong style="font-size:13px;">${member.name}</strong> <span class="arch-tag">${member.diet}</span>
        <div class="stat-line">Size: ${member.radius} | Speed: ${member.maxSpeed} | Stam: ${member.maxStamina} | HP: ${member.maxHp}</div>
      </div>
      <button data-idx="${idx}">Retire &amp; Swap</button>
    `;
    card.querySelector('button').addEventListener('click', () => {
      const retired = herdNursery[idx];
      herdNursery[idx] = child;

      const aiIdx = creatures.findIndex(c => !c.isPlayer && c.isHerdMember && c.name === retired.name);
      const newAi = createCreatureFromHybrid(child, spawnX + 24, spawnY + 24, false);
      newAi.isHerdMember = true;
      newAi.ownerAccount = currentAccountName;
      if (aiIdx !== -1) {
        creatures[aiIdx] = newAi;
      } else if (creatures.length - 1 < MAX_AI_CAP) {
        creatures.push(newAi);
      }

      document.getElementById('herdSwapModal').style.display = 'none';
      pendingSwapChild = null;
      updateBadges();
      showBanner(`Swapped out ${retired.name} for newer build ${child.name}!`, '#6fd199');
    });
    swapList.appendChild(card);
  });

  document.getElementById('herdSwapModal').style.display = 'flex';
}

document.getElementById('cancelHerdSwapBtn').addEventListener('click', () => {
  document.getElementById('herdSwapModal').style.display = 'none';
  pendingSwapChild = null;
});

document.getElementById('choiceKeepBtn').addEventListener('click', () => {
  if (!pendingOffspring) return;
  personalNursery.push(pendingOffspring.child);
  updateBadges();
  document.getElementById('offspringChoiceModal').style.display = 'none';
  showBanner(`Saved ${pendingOffspring.child.name} to your Personal Nursery in Inventory (${formatKeyCode(keybinds.openMenu)})!`, '#6fd199');
  pendingOffspring = null;
});

document.getElementById('choiceHerdBtn').addEventListener('click', () => {
  if (!pendingOffspring) return;
  const { child, spawnX, spawnY } = pendingOffspring;
  document.getElementById('offspringChoiceModal').style.display = 'none';
  pendingOffspring = null;

  if (herdNursery.length < MAX_HERD_CAP) {
    addOffspringToHerd(child, spawnX, spawnY);
  } else {
    openHerdSwapModal(child, spawnX, spawnY);
  }
});

document.getElementById('choicePublicBtn').addEventListener('click', () => {
  if (!pendingOffspring) return;
  const { child } = pendingOffspring;
  publicNursery.push(child);
  saveLiveWorldRegistry();
  updateBadges();
  document.getElementById('offspringChoiceModal').style.display = 'none';
  showBanner(`Shared ${child.name} to the Community Public Nursery!`, '#b388eb');
  pendingOffspring = null;
});

document.getElementById('choicePlayNowBtn').addEventListener('click', () => {
  if (!pendingOffspring) return;
  const { child, spawnX, spawnY } = pendingOffspring;
  document.getElementById('offspringChoiceModal').style.display = 'none';
  pendingOffspring = null;

  const oldPlayer = creatures[0];
  if (oldPlayer) {
    oldPlayer.isPlayer = false;
    oldPlayer.ownerAccount = null;
  }
  draftCustomLook = null;
  const newPlayer = createCreatureFromHybrid(child, spawnX + 20, spawnY + 20, true);
  newPlayer.spawnProtectTimer = 60;
  creatures.unshift(newPlayer);
  resetProgressionClock();
  updateBadges();
  rebuildBottomHotbar();
  showBanner(`Now playing as ${newPlayer.name}! Previous creature released.`, '#e6a23c');
});

function triggerEmote(creature, symbol) {
  if (playerDeathTimer > 0) return;
  creature.emote = symbol;
  creature.emoteTimer = 3.5;

  if (!creature.isPlayer) return;

  if (symbol === '?' || symbol === '✔️') {
    if (!selectedTarget || !creatures.includes(selectedTarget) || selectedTarget.hp <= 0) {
      showBanner('Left-click a nearby creature first to target who you are signaling!', '#e6c24d');
      return;
    }

    const other = selectedTarget;

    if (other.aggroTarget === creature) {
      showBanner(`${other.name} is hostile and ignores your signal!`, '#ff6b6b');
      return;
    }

    if (symbol === '?') {
      const sizeRatio = Math.max(creature.radius, other.radius) / Math.min(creature.radius, other.radius);
      const compatible = sizeRatio <= 2.25 && other.hp > other.maxHp * 0.3;

      if (!compatible) {
        other.emote = '✖️';
        other.emoteTimer = 2.8;
        achievementState.consecutiveFirstTryBreeds = 0;
        saveAchievementState();
        showBanner(`Breeding FAILED with ${other.name} (incompatible size or low health).`, '#ff6b6b');
        return;
      }

      other.breedAttemptsByPlayer = (other.breedAttemptsByPlayer || 0) + 1;
      const attempt = other.breedAttemptsByPlayer;
      const odds = attempt >= 4 ? 1.0 : 0.2 + attempt * 0.2;

      if (Math.random() <= odds) {
        other.emote = '✔️';
        other.emoteTimer = 8.0;
        other.courtingPlayer = true;
        other.courtingTimer = 12.0;
        other.breedAttemptsByPlayer = 0;
        if (attempt === 1) {
          achievementState.consecutiveFirstTryBreeds = (achievementState.consecutiveFirstTryBreeds || 0) + 1;
          setAchievementProgress('unbroken_lineage', achievementState.consecutiveFirstTryBreeds, creature);
        } else {
          achievementState.consecutiveFirstTryBreeds = 0;
          saveAchievementState();
        }
        showBanner(`Breeding SUCCEEDED with ${other.name} (Attempt ${attempt}/4)! Press ${formatKeyCode(keybinds.emoteAccept)} (✔️) up close.`, '#6fd199', 10000);
      } else {
        other.emote = '✖️';
        other.emoteTimer = 3.0;
        other.courtingPlayer = false;
        achievementState.consecutiveFirstTryBreeds = 0;
        saveAchievementState();
        const nextPct = Math.min(100, Math.round((0.2 + (attempt + 1) * 0.2) * 100));
        showBanner(`Breeding FAILED with ${other.name} (Attempt ${attempt}/4). Next chance: ${nextPct}%.`, '#ff8573', 10000);
      }
    } else if (symbol === '✔️') {
      if (!other.courtingPlayer) {
        showBanner(`Send ? (${formatKeyCode(keybinds.emoteCourt)}) to ${other.name} first so they can accept!`, '#e6c24d');
        return;
      }
      const dist = Math.hypot(other.x - creature.x, other.y - creature.y);
      if (dist > creature.radius + other.radius + 95) {
        showBanner(`Move closer to ${other.name} to complete pairing.`, '#e6c24d');
        return;
      }
      if (creature.breedCooldown > 0) {
        showBanner(`Breeding cooldown active (${Math.ceil(creature.breedCooldown)}s remaining).`, '#e6c24d');
        return;
      }

      const child = breedOffspring(creature, other);
      creature.breedCooldown = 25;
      other.breedCooldown = 25;
      other.courtingPlayer = false;
      other.courtingTimer = 0;
      breedPulses.push({ x: (creature.x + other.x) / 2, y: (creature.y + other.y) / 2, r: 12, alpha: 1.0 });
      setAchievementProgress('first_bloodline', 1, creature);
      openOffspringChoiceModal(child, (creature.x + other.x) / 2, (creature.y + other.y) / 2);
    }
  } else if (symbol === '✖️') {
    if (selectedTarget && selectedTarget.courtingPlayer) {
      selectedTarget.courtingPlayer = false;
      selectedTarget.courtingTimer = 0;
      selectedTarget.emote = '✖️';
      selectedTarget.emoteTimer = 2.5;
    }
  }
}

function toggleSneak() {
  sneakActive = !sneakActive;
  updateSneakBtn();
}

function updateSneakBtn() {
  const btn = document.getElementById('sneakBtn');
  btn.textContent = `${sneakActive ? 'Sneak: ON' : 'Sneak: OFF'} (${formatKeyCode(keybinds.sneak)})`;
  btn.classList.toggle('active', sneakActive);
}

function clearMovementInputs() {
  playInput.w = false;
  playInput.a = false;
  playInput.s = false;
  playInput.d = false;
  playInput.lookLeft = false;
  playInput.lookRight = false;
  playInput.sprint = false;
}

function cancelEating(c) {
  if (!c) return;
  c.eatingTimer = 0;
  c.eatingDuration = 0;
  c.eatingKind = null;
  c.eatingTargetRef = null;
}

function findEdibleFoodInReach(c, maxDist = null) {
  const reach = maxDist ?? (c.radius + 16);
  if (c.diet !== 'carnivore') {
    for (let i = 0; i < plants.length; i++) {
      const p = plants[i];
      if (isPlantBuriedAndUnexposed(p)) continue;
      if (climatePhase === 'drought' && !isInOasis(p.x, p.y)) continue;
      if (Math.hypot(p.x - c.x, p.y - c.y) <= reach) {
        return { kind: 'plant', item: p };
      }
    }
  }
  if (c.diet !== 'herbivore') {
    for (let i = 0; i < meats.length; i++) {
      const m = meats[i];
      if (Math.hypot(m.x - c.x, m.y - c.y) <= reach + m.radius) {
        return { kind: 'meat', item: m };
      }
    }
  }
  return null;
}

function startFeeding(c, foodRef) {
  if (!c || !foodRef || c.hp <= 0 || c.inDen || c.isSleeping) return;
  if ((c.eatingTimer || 0) > 0 && c.eatingTargetRef === foodRef.item) return;
  c.eatingTimer = FEED_PAUSE_SEC;
  c.eatingDuration = FEED_PAUSE_SEC;
  c.eatingKind = foodRef.kind;
  c.eatingTargetRef = foodRef.item;
  c.vx = 0;
  c.vy = 0;
}

function completeFeeding(c) {
  const kind = c.eatingKind;
  const target = c.eatingTargetRef;
  cancelEating(c);
  if (!kind || !target) return;

  const yieldMult = (c.diet === 'omnivore' && (c.unlockedSkills || []).includes('omni_forager')) ? 1.25 : 1.0;
  const wasFullHp = c.hp >= c.maxHp - 0.01;

  if (kind === 'plant') {
    const idx = plants.indexOf(target);
    if (idx === -1) return;
    const def = PLANT_DEFS[target.type] || PLANT_DEFS.grass;
    const isDigger = (c.earthMoversLevel || 0) > 0 || Boolean(c.caveStalker);
    const isAquaticCreature = (typeof isFullAquatic === 'function' && isFullAquatic(c)) || (c.aquatic || 0) >= 0.65 || c.habitat === 'water';
    const isLandCreature = !isAquaticCreature;

    let fillMult = 1.0;
    let bonusWater = 0;
    if (target.type === 'root') {
      fillMult = isDigger ? 1.45 : 1.0;
      bonusWater = 8;
    } else if (target.type === 'weed') {
      fillMult = isAquaticCreature ? 1.45 : 1.0;
    } else if (target.type === 'grass') {
      fillMult = isLandCreature ? 1.45 : 1.0;
    } else if (target.type === 'fruit') {
      fillMult = 1.0;
      bonusWater = 6;
    }

    c.hp = Math.min(c.maxHp, c.hp + def.hp * yieldMult * fillMult);
    c.stamina = Math.min(c.maxStamina, c.stamina + def.stamina * yieldMult * fillMult);
    c.water = Math.min(c.maxWater || 100, (c.water || 100) + ((def.water || 4) + bonusWater) * yieldMult);
    drainTileEnergy(target.x, target.y, def.energy * 1.4);
    registerFoodForDietShift(c, 'plant');
    plants.splice(idx, 1);
    if (c.isPlayer && !isCeremonyActive()) {
      if (wasFullHp) incrementAchievementProgress('food_hoarder', 1, c);
      if (target.type === 'root') incrementAchievementProgress('deep_roots', 1, c);
    }
  } else if (kind === 'meat') {
    const idx = meats.indexOf(target);
    if (idx === -1) return;
    const isMeatEater = c.diet === 'carnivore' || c.diet === 'omnivore';
    const meatWaterGain = (target.water || 6) + (isMeatEater ? 4 : 0);
    c.hp = Math.min(c.maxHp, c.hp + target.hp * yieldMult);
    c.stamina = Math.min(c.maxStamina, c.stamina + target.stamina * yieldMult);
    c.water = Math.min(c.maxWater || 100, (c.water || 100) + meatWaterGain * yieldMult);
    registerFoodForDietShift(c, 'meat');
    meats.splice(idx, 1);
    if (c.isPlayer && !isCeremonyActive() && wasFullHp) {
      incrementAchievementProgress('food_hoarder', 1, c);
    }
  }
}

function updateEatingState(c, dt, allowMovementEscape = false) {
  if ((c.eatingTimer || 0) <= 0) return false;
  if (c.hp <= 0 || c.inDen || c.isSleeping || c.stunTimer > 0 || c.hitFlash > 0) {
    cancelEating(c);
    return false;
  }
  if (allowMovementEscape && (playInput.w || playInput.a || playInput.s || playInput.d)) {
    cancelEating(c);
    return false;
  }
  if (c.eatingKind === 'plant' && (!plants.includes(c.eatingTargetRef) || isPlantBuriedAndUnexposed(c.eatingTargetRef) || (climatePhase === 'drought' && !isInOasis(c.eatingTargetRef.x, c.eatingTargetRef.y)))) {
    cancelEating(c);
    return false;
  }
  if (c.eatingKind === 'meat' && !meats.includes(c.eatingTargetRef)) {
    cancelEating(c);
    return false;
  }

  c.vx = 0;
  c.vy = 0;
  c.eatingTimer -= dt;
  if (c.eatingTimer <= 0) {
    completeFeeding(c);
    return false;
  }
  return true;
}

function isNearBloodTrail(c, maxDist = 95) {
  if (!c || typeof bloodSpots === 'undefined' || !Array.isArray(bloodSpots) || bloodSpots.length === 0) return false;
  for (let i = 0; i < bloodSpots.length; i++) {
    const b = bloodSpots[i];
    if (b && b.life > 0 && Math.hypot(b.x - c.x, b.y - c.y) <= maxDist + (c.radius || 0)) {
      return true;
    }
  }
  return false;
}

function updateBloodAndWoundedState(c, dt) {
  if (!c || c.hp <= 0) return;

  if ((c.bloodTrailTimer || 0) > 0) {
    c.bloodTrailTimer = Math.max(0, c.bloodTrailTimer - dt);
    const spd = Math.hypot(c.vx || 0, c.vy || 0);
    if (spd > 12) {
      c.bloodDropAccum = (c.bloodDropAccum || 0) - dt * (0.65 + spd / 220);
      if (c.bloodDropAccum <= 0) {
        c.bloodDropAccum = 0.28;
        emitBloodSpotForCreature(c);
      }
    }
  }

  if (isLowHpWounded(c)) {
    const stamFloor = c.maxStamina * 0.25;
    if (c.stamina < stamFloor) {
      c.stamina = Math.min(stamFloor, c.stamina + 9 * dt);
    }
  }
}

function clearAllPredatorAggro(targetCreature) {
  for (let i = 1; i < creatures.length; i++) {
    const ai = creatures[i];
    if (ai.aggroTarget === targetCreature) ai.aggroTarget = null;
    const dist = Math.hypot(ai.x - targetCreature.x, ai.y - targetCreature.y);
    if (dist < ai.visionRange + 250) {
      ai.aiTargetAngle = Math.atan2(ai.y - targetCreature.y, ai.x - targetCreature.x) + (Math.random() - 0.5) * 1.2;
      ai.aiTimer = 2.2 + Math.random() * 1.5;
    }
  }
}

function isDenOccupied(den, excludeCreature = null) {
  for (let c of creatures) {
    if (c === excludeCreature || c.hp <= 0) continue;
    if (c.inDen && c.activeDen === den) return true;
  }
  return false;
}

function enterDen(player, den) {
  if (isDenOccupied(den, player)) {
    showBanner('That den is already occupied!', '#ff8573');
    return;
  }
  cancelEating(player);
  player.inDen = true;
  player.activeDen = den;
  player.isSleeping = false;
  player.x = den.x;
  player.y = den.y;
  player.vx = 0;
  player.vy = 0;
  clearMovementInputs();
  clearAllPredatorAggro(player);
  const ownerNote = den.ownerAccount && den.ownerAccount !== player.ownerAccount
    ? ` (Owned by ${den.ownerAccount})`
    : '';
  const droughtNote = climatePhase === 'drought' ? ' Food & water drain paused while weathering the drought.' : '';
  showBanner(`Inside Permanent Den${ownerNote}: 100% safe & evolution clock paused.${droughtNote} Click outside to leave.`, '#6fd199');
  try {
    if (typeof saveWorldDensToStorage === 'function') saveWorldDensToStorage();
    if (typeof saveAccountSession === 'function') saveAccountSession(false);
  } catch {}
}

function exitDen(player, targetWorldPos = null) {
  player.inDen = false;
  player.activeDen = null;
  if (targetWorldPos) {
    const ang = Math.atan2(targetWorldPos.y - player.y, targetWorldPos.x - player.x);
    player.angle = ang;
    playInput.targetAngle = ang;
  }
  showBanner('Stepped outside the den.');
  try {
    if (typeof saveWorldDensToStorage === 'function') saveWorldDensToStorage();
    if (typeof saveAccountSession === 'function') saveAccountSession(false);
  } catch {}
}

function toggleRestBed() {
  const p = creatures[0];
  if (!p || mode !== 'play' || playerDeathTimer > 0) return;
  if (p.inDen) {
    exitDen(p);
    return;
  }
  if (p.isSleeping) {
    p.isSleeping = false;
    playerBed = null;
    showBanner('Woke up from resting bed.');
  } else {
    if (p.stamina < 25) {
      showBanner('Need at least 25 Stamina to build a resting bed.', '#ff8573');
      return;
    }
    cancelEating(p);
    p.stamina -= 25;
    p.isSleeping = true;
    p.vx = 0; p.vy = 0;
    clearMovementInputs();
    playerBed = { x: p.x, y: p.y, wear: 0 };
    clearAllPredatorAggro(p);
    showBanner('Curled into Temporary Bed (Protected & clock paused; heavy foot traffic can wear it down).', '#6fd199');
  }
}

function finalizeSingleDenOwnership(player, newDen) {
  const ownerTag = player.ownerAccount || 'LocalPlayer';
  const oldDenIndex = dens.findIndex(d => d.ownerAccount === ownerTag && d !== newDen);
  if (oldDenIndex !== -1) {
    const oldDen = dens[oldDenIndex];
    const occupant = creatures.find(c => c !== player && c.inDen && c.activeDen === oldDen);
    if (occupant && occupant.isPlayer) {
      oldDen.ownerAccount = null;
      oldDen.abandoned = true;
      pendingAbandonedDen = oldDen;
      document.getElementById('abandonedDenModal').style.display = 'flex';
    } else {
      if (occupant) {
        occupant.inDen = false;
        occupant.activeDen = null;
      }
      dens.splice(oldDenIndex, 1);
    }
  }
  newDen.ownerAccount = ownerTag;
  newDen.abandoned = false;
  saveLiveWorldRegistry();
}

document.getElementById('claimAbandonedDenBtn').addEventListener('click', () => {
  document.getElementById('abandonedDenModal').style.display = 'none';
  const p = creatures[0];
  if (pendingAbandonedDen && p) {
    finalizeSingleDenOwnership(p, pendingAbandonedDen);
    showBanner('Claimed ownership of this den! Any older den you owned has despawned.', '#6fd199');
  }
  pendingAbandonedDen = null;
});

document.getElementById('leaveAbandonedDenBtn').addEventListener('click', () => {
  document.getElementById('abandonedDenModal').style.display = 'none';
  const p = creatures[0];
  if (pendingAbandonedDen && p) {
    exitDen(p);
    dens = dens.filter(d => d !== pendingAbandonedDen);
  }
  pendingAbandonedDen = null;
});

function interactPermanentDen() {
  const p = creatures[0];
  if (!p || mode !== 'play' || playerDeathTimer > 0) return;
  if (p.inDen) {
    exitDen(p);
    return;
  }

  for (let d of dens) {
    const denR = d.r || Math.max(42, p.radius + 16);
    if (Math.hypot(p.x - d.x, p.y - d.y) <= denR + p.radius + 95) {
      enterDen(p, d);
      return;
    }
  }

  if (climatePhase === 'drought') {
    showBanner('Cannot create a new den after a drought has started! Only existing pre-drought dens can be used.', '#ff8573');
    return;
  }

  const biome = getEffectiveBiomeAt(p.x, p.y);
  if (biome === 2) {
    showBanner('Cannot dig a permanent den in water!', '#ff8573');
    return;
  }

  const requiredStam = p.maxStamina * 0.95;
  if (p.stamina < requiredStam) {
    showBanner(`Need a full bar of Stamina (${Math.round(p.maxStamina)}) to dig a den stage!`, '#ff8573');
    return;
  }

  const maxStamDig = p.maxStamina >= 180;
  const stagesAdded = maxStamDig ? 3 : 1;

  let site = null;
  for (let ds of digSites) {
    if (Math.hypot(p.x - ds.x, p.y - ds.y) <= 85) {
      site = ds;
      break;
    }
  }
  if (!site) {
    site = { x: p.x, y: p.y, r: Math.max(42, p.radius + 16), progress: 0 };
    digSites.push(site);
  }

  cancelEating(p);
  p.stamina = 0;
  site.progress = Math.min(3, site.progress + stagesAdded);

  if (site.progress >= 3) {
    digSites = digSites.filter(item => item !== site);
    const newDen = {
      id: 'den_' + Date.now(),
      ownerAccount: p.ownerAccount || 'LocalPlayer',
      x: site.x,
      y: site.y,
      r: site.r,
      evictTimer: 0,
      evictTarget: null
    };
    dens.push(newDen);
    finalizeSingleDenOwnership(p, newDen);
    enterDen(p, newDen);
    showBanner(maxStamDig ? 'Max Stamina 1-Shot Den complete (previous den despawned)!' : 'Den excavation complete (3/3)! Previous den despawned.', '#6fd199');
  } else {
    showBanner(`Excavating den: Stage ${site.progress}/3 (1 full stamina bar used — recover to continue).`, '#e6c24d');
  }
}

function getEarthMoverRoundsRequired(level) {
  if (!level || level <= 0) return Infinity;
  if (level === 1) return 3;
  if (level === 2) return 2;
  return 1;
}

function triggerEarthMoverDig(player) {
  if (!player || mode !== 'play' || playerDeathTimer > 0 || player.inDen || player.isSleeping) return;
  const lv = player.earthMoversLevel || 0;
  if (lv <= 0) {
    showBanner('Unlock Earth Movers in Inventory → Evolution to dig terrain!', '#e6c24d', 10000);
    return;
  }

  const curElev = getElevationAt(player.x, player.y);
  if (curElev <= -4) {
    showBanner('This tile is already at minimum depth (-4)!', '#ff8573', 10000);
    return;
  }

  const reqRounds = getEarthMoverRoundsRequired(lv);
  const fullStamNeeded = player.maxStamina * 0.95;
  if (player.stamina < fullStamNeeded) {
    showBanner(`Need a full Stamina bar (${Math.round(fullStamNeeded)}) to complete an Earth Movers round!`, '#ff8573', 10000);
    return;
  }

  cancelEating(player);
  player.stamina = 0;
  player.earthMoversStaminaSpent = (player.earthMoversStaminaSpent || 0) + 1;

  if (player.earthMoversStaminaSpent < reqRounds) {
    const drainPct = player.earthMoversStaminaSpent * 15;
    showBanner(
      `Earth Movers round ${player.earthMoversStaminaSpent}/${reqRounds} spent (+${drainPct}% food/water drain until dug).`,
      '#e6c24d',
      3600
    );
    return;
  }

  ensureElevationArray();
  const cIdx = getTileIndexAt(player.x, player.y);
  const nextElev = Math.max(-4, Math.min(4, Number(mapData.elevation[cIdx] || 0) - 1));
  mapData.elevation[cIdx] = nextElev;

  if (!isCeremonyActive() && nextElev === -4) {
    setAchievementProgress('shaper_of_earth', 1, player);
    if (!Array.isArray(achievementState.dugMinus4TilesThisLife)) {
      achievementState.dugMinus4TilesThisLife = [];
    }
    if (!achievementState.dugMinus4TilesThisLife.includes(cIdx)) {
      achievementState.dugMinus4TilesThisLife.push(cIdx);
      setAchievementProgress('master_excavator', achievementState.dugMinus4TilesThisLife.length, player);
    }
  }

  const backX = player.x - Math.cos(player.angle) * HEX_W;
  const backY = player.y - Math.sin(player.angle) * HEX_W;
  const backHex = worldToHex(backX, backY);
  const bIdx = backHex.r * GRID_COLS + backHex.c;
  if (bIdx !== cIdx && mapData.tiles[bIdx] !== 2) {
    mapData.elevation[bIdx] = Math.max(-4, Math.min(4, Number(mapData.elevation[bIdx] || 0) + 1));
  }

  player.earthMoversStaminaSpent = 0;
  showBanner('Dug tile down 1 level & raised tile behind you as a ramp! Food/water drain penalty reset.', '#6fd199', 10000);
}

function getAccountsStore() {
  try {
    return JSON.parse(localStorage.getItem('evo_live_accounts_v1') || '{}');
  } catch {
    return {};
  }
}

function saveAccountsStore(store) {
  localStorage.setItem('evo_live_accounts_v1', JSON.stringify(store));
}

function saveLiveWorldRegistry() {
  localStorage.setItem('evo_live_public_nursery_v1', JSON.stringify(publicNursery));
}


const SAVED_DENS_STORAGE_KEY = 'evo_saved_world_dens_v1';

function serializePlayerCreatureSnapshot(c) {
  if (!c) return null;
  let resolvedDenId = c.activeDen ? (c.activeDen.id || null) : (c.activeDenId || null);
  let resolvedInDen = Boolean(c.inDen);
  let resolvedX = Number(c.x ?? (mapData?.spawn?.x ?? 6000));
  let resolvedY = Number(c.y ?? (mapData?.spawn?.y ?? 6000));

  if (Array.isArray(dens) && dens.length > 0) {
    const matched = (resolvedDenId && dens.find(d => d.id === resolvedDenId))
      || (resolvedInDen && dens.find(d => d.ownerAccount && d.ownerAccount === (c.ownerAccount || currentAccountName)))
      || (resolvedInDen && dens.find(d => Math.hypot(d.x - resolvedX, d.y - resolvedY) <= (d.r || 50) + 60));
    if (matched) {
      resolvedDenId = matched.id || resolvedDenId;
      if (resolvedInDen) {
        resolvedX = Number(matched.x);
        resolvedY = Number(matched.y);
      }
    }
  }

  return {
    id: c.id || ('player_' + Date.now()),
    name: c.name || 'Creature',
    archKey: c.archKey || currentPlayerArch || 'omnivore_land',
    diet: c.diet || 'omnivore',
    habitat: c.habitat || 'land',
    radius: Number(c.radius || 16),
    hp: Number(c.hp ?? 100),
    maxHp: Number(c.maxHp || 100),
    stamina: Number(c.stamina ?? 100),
    maxStamina: Number(c.maxStamina || 100),
    water: Number(c.water ?? 100),
    maxWater: Number(c.maxWater || 100),
    aquatic: Number(c.aquatic ?? 0.2),
    rearArmor: Number(c.rearArmor ?? 0),
    speedBoost: Number(c.speedBoost ?? 0),
    maxSpeed: Number(c.maxSpeed || 154),
    maxTurnRate: Number(c.maxTurnRate || 2.6),
    turnRate: Number(c.turnRate || 2.5),
    visionRange: Number(c.visionRange || 410),
    visionAngle: Number(c.visionAngle || 1.2),
    hearingRange: Number(c.hearingRange || 600),
    efficiency: Number(c.efficiency || 1.0),
    sureFootedLevel: Number(c.sureFootedLevel || 0),
    earthMoversLevel: Number(c.earthMoversLevel || 0),
    earthMoversStaminaSpent: Number(c.earthMoversStaminaSpent || 0),
    caveStalker: Boolean(c.caveStalker),
    unlockedSkills: Array.isArray(c.unlockedSkills) ? [...c.unlockedSkills] : [],
    skillPoints: Number(c.skillPoints || 0),
    xp: Number(c.xp || 0),
    omniShift: Number(c.omniShift || 0),
    x: resolvedX,
    y: resolvedY,
    angle: Number(c.angle || 0),
    inDen: resolvedInDen,
    activeDenId: resolvedDenId,
    customLook: c.customLook ? JSON.parse(JSON.stringify(c.customLook)) : null,
    ownerAccount: c.ownerAccount || currentAccountName || null
  };
}

function hydrateCreatureFromSnapshot(snap, accountName) {
  if (!snap || typeof snap !== 'object') return null;
  if (!Array.isArray(dens) || dens.length === 0) {
    const loaded = typeof loadWorldDensFromStorage === 'function' ? loadWorldDensFromStorage() : [];
    if (loaded.length > 0) dens = loaded;
  }
  const archKey = snap.archKey || currentPlayerArch || 'omnivore_land';
  const base = typeof createCreatureFromArch === 'function'
    ? createCreatureFromArch(archKey, snap.x ?? 6000, snap.y ?? 6000, true)
    : {
        id: snap.id || ('player_' + Date.now()),
        name: snap.name || 'Creature',
        diet: snap.diet || 'omnivore',
        radius: snap.radius || 16,
        hp: snap.hp ?? 100,
        maxHp: snap.maxHp || 100,
        stamina: snap.stamina ?? 100,
        maxStamina: snap.maxStamina || 100,
        water: snap.water ?? 100,
        maxWater: snap.maxWater || 100,
        x: snap.x ?? 6000,
        y: snap.y ?? 6000
      };

  const ownerTag = accountName || snap.ownerAccount || null;
  const restored = {
    ...base,
    ...snap,
    id: snap.id || base.id,
    name: snap.name || base.name,
    archKey,
    diet: snap.diet || base.diet,
    radius: Number(snap.radius ?? base.radius ?? 16),
    maxHp: Number(snap.maxHp ?? base.maxHp ?? 100),
    hp: Math.max(1, Number(snap.hp ?? snap.maxHp ?? base.maxHp ?? 100)),
    maxStamina: Number(snap.maxStamina ?? base.maxStamina ?? 100),
    stamina: Math.max(0, Number(snap.stamina ?? snap.maxStamina ?? base.maxStamina ?? 100)),
    maxWater: Number(snap.maxWater ?? base.maxWater ?? 100),
    water: Math.max(0, Number(snap.water ?? snap.maxWater ?? base.maxWater ?? 100)),
    x: Number(snap.x ?? base.x ?? 6000),
    y: Number(snap.y ?? base.y ?? 6000),
    vx: 0,
    vy: 0,
    angle: Number(snap.angle || 0),
    unlockedSkills: Array.isArray(snap.unlockedSkills) ? [...snap.unlockedSkills] : [],
    customLook: snap.customLook ? JSON.parse(JSON.stringify(snap.customLook)) : base.customLook,
    isPlayer: true,
    ownerAccount: ownerTag,
    spawnProtectTimer: 5,
    inDen: Boolean(snap.inDen),
    activeDen: null,
    isSleeping: false
  };

  if (Array.isArray(dens) && dens.length > 0) {
    const matchedDen = (snap.activeDenId && dens.find(d => d.id === snap.activeDenId))
      || (ownerTag && dens.find(d => d.ownerAccount === ownerTag))
      || dens.find(d => Math.hypot(d.x - restored.x, d.y - restored.y) <= (d.r || 50) + 60);
    if (matchedDen && restored.inDen) {
      restored.activeDen = matchedDen;
      restored.inDen = true;
      restored.x = Number(matchedDen.x);
      restored.y = Number(matchedDen.y);
      if (typeof revealAround === 'function') {
        revealAround(restored.x, restored.y, restored.visionRange || 410);
      }
    } else {
      restored.inDen = false;
      restored.activeDen = null;
    }
  } else {
    restored.inDen = false;
    restored.activeDen = null;
  }

  return restored;
}

function saveWorldDensToStorage() {
  try {
    if (!Array.isArray(dens)) return;
    const cleanDens = dens
      .filter(d => d && typeof d.x === 'number' && typeof d.y === 'number')
      .map(d => ({
        id: d.id || ('den_' + Math.round(d.x) + '_' + Math.round(d.y)),
        ownerAccount: d.ownerAccount || null,
        x: d.x,
        y: d.y,
        r: d.r || 50,
        abandoned: Boolean(d.abandoned)
      }));
    localStorage.setItem(SAVED_DENS_STORAGE_KEY, JSON.stringify(cleanDens));
  } catch {}
}

function loadWorldDensFromStorage() {
  try {
    const raw = localStorage.getItem(SAVED_DENS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(d => d && typeof d.x === 'number' && typeof d.y === 'number')
      .map(d => ({
        id: d.id || ('den_' + Math.round(d.x) + '_' + Math.round(d.y)),
        ownerAccount: d.ownerAccount || null,
        x: d.x,
        y: d.y,
        r: d.r || 50,
        evictTimer: 0,
        evictTarget: null,
        abandoned: Boolean(d.abandoned)
      }));
  } catch {
    return [];
  }
}

let lastAutoSaveTime = 0;
function autoSaveProgressTick(dt) {
  lastAutoSaveTime += dt;
  if (lastAutoSaveTime >= 3.0) {
    lastAutoSaveTime = 0;
    saveWorldDensToStorage();
    if (currentAccountName) {
      saveAccountSession(false);
    }
  }
}

function saveAccountSession(isLoggingOff = false) {
  saveWorldDensToStorage();
  if (!currentAccountName) return;
  const store = getAccountsStore();
  const p = creatures[0];

  if (isLoggingOff && p && p.isPlayer) {
    p.isPlayer = false;
    const livingHerd = creatures.filter(c => c.isHerdMember && c.ownerAccount === currentAccountName).map(serializeCreature);
    stashedOfflineHerd = [...stashedOfflineHerd, ...livingHerd].slice(0, MAX_HERD_CAP);
    creatures = creatures.filter(c => !(c.isHerdMember && c.ownerAccount === currentAccountName));
  }

  const alivePlayer = (p && p.hp > 0) ? p : null;
  const snap = alivePlayer ? serializePlayerCreatureSnapshot(alivePlayer) : (store[currentAccountName]?.savedCreatureSnapshot || null);

  store[currentAccountName] = {
    username: currentAccountName,
    keybinds: { ...keybinds },
    personalNursery: [...personalNursery],
    herdNursery: [...herdNursery],
    stashedOfflineHerd: [...stashedOfflineHerd],
    activeCreatureId: alivePlayer ? alivePlayer.id : null,
    savedCreatureSnapshot: snap,
    upgradePoints,
    activeSurvivalHours,
    earnedPointsCount,
    nextPointIntervalHours,
    lastUpdated: Date.now()
  };

  saveAccountsStore(store);
  saveLiveWorldRegistry();
}

function loginToLiveAccount(username) {
  const clean = (username || '').trim();
  if (!clean) return;
  if (currentAccountName && currentAccountName !== clean) {
    saveAccountSession(true);
  } else if (currentAccountName === clean) {
    saveAccountSession(false);
  }

  const store = getAccountsStore();
  const acc = store[clean];
  currentAccountName = clean;

  if (!Array.isArray(dens) || dens.length === 0) {
    const savedDens = loadWorldDensFromStorage();
    if (savedDens.length > 0) dens = savedDens;
  }

  if (!acc) {
    saveAccountSession(false);
    closeUnifiedMenu();
    openStarterCreatureChoiceModal(clean, true);
    return;
  }

  keybinds = { ...DEFAULT_KEYBINDS, ...(acc.keybinds || {}) };
  personalNursery = Array.isArray(acc.personalNursery) ? acc.personalNursery : [];
  herdNursery = Array.isArray(acc.herdNursery) ? acc.herdNursery : [];
  stashedOfflineHerd = Array.isArray(acc.stashedOfflineHerd) ? acc.stashedOfflineHerd : [];

  refreshKeybindLabels();

  const myDen = dens.find(d => d.ownerAccount === clean);
  if (myDen) {
    const occupant = creatures.find(c => c.inDen && c.activeDen === myDen && c.ownerAccount !== clean);
    if (occupant) {
      myDen.evictTimer = 5.0;
      myDen.evictTarget = occupant;
      if (occupant.isPlayer) {
        showBanner('Den Owner Logged In! You have 5 seconds before being booted outside.', '#ff8573', 10000);
      }
    }
  }

  let liveCreature = acc.activeCreatureId ? creatures.find(c => c.id === acc.activeCreatureId && c.hp > 0) : null;
  if (!liveCreature && acc.savedCreatureSnapshot && (acc.savedCreatureSnapshot.hp ?? 100) > 0) {
    liveCreature = hydrateCreatureFromSnapshot(acc.savedCreatureSnapshot, clean);
  }

  if (liveCreature) {
    if (creatures[0] && creatures[0] !== liveCreature) {
      creatures[0].isPlayer = false;
    }
    creatures = creatures.filter(c => c !== liveCreature);
    liveCreature.isPlayer = true;
    liveCreature.ownerAccount = clean;
    liveCreature.spawnProtectTimer = 5;
    creatures.unshift(liveCreature);

    upgradePoints = acc.upgradePoints || 0;
    activeSurvivalHours = acc.activeSurvivalHours || 0;
    earnedPointsCount = acc.earnedPointsCount || 0;
    nextPointIntervalHours = acc.nextPointIntervalHours || 1;

    spawnQueuedHerdMembers(liveCreature);
    updateBadges();
    rebuildBottomHotbar();
    closeUnifiedMenu();
    const denStatus = liveCreature.inDen ? ' inside your den' : '';
    showBanner(`Welcome back, ${clean}! Restored ${liveCreature.name}${denStatus}.`, '#6fd199', 10000);
  } else {
    upgradePoints = 0;
    resetProgressionClock();
    updateBadges();
    closeUnifiedMenu();
    openOfflineDeathChoiceModal();
  }
}

function spawnQueuedHerdMembers(player) {
  if (!stashedOfflineHerd.length) return;
  const stillQueued = [];
  stashedOfflineHerd.forEach((mateData, idx) => {
    if (creatures.length - 1 < MAX_AI_CAP) {
      const ang = (idx + 1) * 1.4;
      const hm = createCreatureFromHybrid(mateData, player.x + Math.cos(ang) * 65, player.y + Math.sin(ang) * 65, false);
      hm.isHerdMember = true;
      hm.ownerAccount = currentAccountName;
      hm.spawnProtectTimer = 5;
      creatures.push(hm);
    } else {
      stillQueued.push(mateData);
    }
  });
  stashedOfflineHerd = stillQueued;
}

function openOfflineDeathChoiceModal() {
  const wrap = document.getElementById('offlineDeathChoices');
  wrap.innerHTML = '';

  const addOption = (title, sub, onPick, primary = false) => {
    const btn = document.createElement('button');
    if (primary) btn.style.borderColor = '#6fd199';
    btn.innerHTML = `<span><b>${title}</b><br><span style="font-size:11px; color:#9aa2ae;">${sub}</span></span><span>Select →</span>`;
    btn.onclick = () => {
      document.getElementById('offlineDeathModal').style.display = 'none';
      onPick();
    };
    wrap.appendChild(btn);
  };

  addOption('Start Fresh From Base Archetype', 'Respawn at world spawn with 60s grace period', () => {
    const fresh = createCreatureFromArch(currentPlayerArch, mapData.spawn.x, mapData.spawn.y, true);
    creatures[0] = fresh;
    gracePeriodRemaining = 60;
    spawnQueuedHerdMembers(fresh);
    updateBadges();
    rebuildBottomHotbar();
  }, true);

  if (herdNursery.length > 0) {
    addOption(`Select From Private Herd (${herdNursery.length})`, 'Take control of one of your saved packmates', () => {
      const picked = herdNursery.shift();
      const next = createCreatureFromHybrid(picked, mapData.spawn.x, mapData.spawn.y, true);
      next.spawnProtectTimer = 60;
      creatures[0] = next;
      spawnQueuedHerdMembers(next);
      updateBadges();
      rebuildBottomHotbar();
    });
  }

  if (publicNursery.length > 0) {
    addOption(`Adopt From Public Nursery (${publicNursery.length})`, 'Adopt a bloodline shared by another player', () => {
      const picked = publicNursery.shift();
      saveLiveWorldRegistry();
      const next = createCreatureFromHybrid(picked, mapData.spawn.x, mapData.spawn.y, true);
      next.spawnProtectTimer = 15;
      creatures[0] = next;
      spawnQueuedHerdMembers(next);
      updateBadges();
      rebuildBottomHotbar();
    });
  }

  if (herdNursery.length === 0 && publicNursery.length === 0) {
    openStarterCreatureChoiceModal(currentAccountName || 'Player', false);
    return;
  }

  document.getElementById('offlineDeathModal').style.display = 'flex';
}

function openStarterCreatureChoiceModal(accountLabel, isNewAccount) {
  const wrap = document.getElementById('offlineDeathChoices');
  if (!wrap) return;
  wrap.innerHTML = '';
  const choices = [
    { key: 'omnivore_land', title: 'Omnivore (Land)', sub: 'Balanced land scavenger — can shift toward meat or plants over time' },
    { key: 'omnivore_water', title: 'Omnivore (Water)', sub: 'Balanced river/water omnivore with strong water mobility' },
    { key: 'carnivore_land', title: 'Carnivore (Land)', sub: 'Land hunter focused on tracking and taking down prey' },
    { key: 'carnivore_water', title: 'Carnivore (Water)', sub: 'Aquatic hunter built for water ambushes and swimming' },
    { key: 'herbivore_land', title: 'Herbivore (Land)', sub: 'Land grazer built for endurance and defensive survival' },
    { key: 'herbivore_water', title: 'Herbivore (Water)', sub: 'Water grazer adapted to rivers and aquatic flora' }
  ];
  choices.forEach((ch, i) => {
    const btn = document.createElement('button');
    if (i === 0) btn.style.borderColor = '#6fd199';
    btn.innerHTML = `<span><b>${ch.title}</b><br><span style="font-size:11px; color:#9aa2ae;">${ch.sub}</span></span><span>Pick →</span>`;
    btn.onclick = () => {
      document.getElementById('offlineDeathModal').style.display = 'none';
      currentPlayerArch = ch.key;
      const spec = ARCHETYPES[ch.key] || ARCHETYPES.omnivore;
      const isAqua = spec.habitat === 'water' || (spec.aquatic || 0) >= 0.65;
      const sp = typeof getMatchedSpawnPoint === 'function' ? getMatchedSpawnPoint(isAqua) : mapData.spawn;
      const fresh = createCreatureFromArch(ch.key, sp.x, sp.y, true);
      fresh.ownerAccount = currentAccountName || accountLabel;
      creatures[0] = fresh;
      gracePeriodRemaining = 60;
      resetProgressionClock();
      saveAccountSession(false);
      updateBadges();
      rebuildBottomHotbar();
      showBanner(
        isNewAccount
          ? `Account created for ${accountLabel} as ${ch.title}. Creature type is locked for this run.`
          : `Started a new creature as ${ch.title}.`,
        '#6fd199',
        6000
      );
    };
    wrap.appendChild(btn);
  });
  document.getElementById('offlineDeathModal').style.display = 'flex';
}

function screenToWorldPlay(sx, sy, player) {
  if (!view3D) {
    const sizePullback = 1 - Math.min(0.28, (player.radius - 14) * 0.008);
    const visionPullback = Math.min(1.05, Math.max(0.75, 380 / player.visionRange));
    const zoom = Math.max(0.62, visionPullback * sizePullback);
    return {
      x: player.x + (sx - W / 2) / zoom,
      y: player.y + (sy - H / 2) / zoom
    };
  } else {
    const horizonY = H * 0.26;
    const focal = H * 0.72;
    const camHeight = 145;
    const camBack = 155;
    const camX = player.x - Math.cos(player.angle) * camBack;
    const camY = player.y - Math.sin(player.angle) * camBack;

    const dyScreen = Math.max(12, sy - horizonY);
    const depth = (camHeight * focal) / dyScreen;
    const lat = ((sx - W / 2) * depth) / focal;

    const fwdX = Math.cos(player.angle);
    const fwdY = Math.sin(player.angle);
    const rightX = -fwdY;
    const rightY = fwdX;

    return {
      x: camX + fwdX * depth + rightX * lat,
      y: camY + fwdY * depth + rightY * lat
    };
  }
}

function findClickedDen(worldPt, player) {
  for (let d of dens) {
    const denR = d.r || Math.max(42, player.radius + 16);
    if (Math.hypot(worldPt.x - d.x, worldPt.y - d.y) <= denR + 22) {
      return d;
    }
  }
  return null;
}

function findClickedCreature(worldPt, player) {
  let closest = null;
  let bestDist = 42;
  for (let i = 1; i < creatures.length; i++) {
    const c = creatures[i];
    if (c.hp <= 0) continue;
    if ((c.isHidden || isHiddenByCaveStalker(player, c)) && !(playerGroupId && c.isFriend)) continue;
    const d = Math.hypot(worldPt.x - c.x, worldPt.y - c.y);
    if (d <= c.radius + 24 && d < bestDist) {
      bestDist = d;
      closest = c;
    }
  }
  return closest;
}

function openUnifiedMenu(tab = activeUnifiedTab) {
  if (playerDeathTimer > 0) return;
  clearMovementInputs();
  activeUnifiedTab = tab;
  document.getElementById('unifiedMenuModal').style.display = 'flex';
  switchUnifiedTab(tab);
}

function closeUnifiedMenu() {
  listeningBindKey = null;
  appearanceDragTarget = null;
  draftCustomLook = null;
  const modalBox = document.querySelector('#unifiedMenuModal .modal-box');
  if (modalBox) modalBox.classList.remove('appearance-wide');
  document.getElementById('unifiedMenuModal').style.display = 'none';
}

function switchUnifiedTab(tab) {
  if (activeUnifiedTab === 'appearance' && tab !== 'appearance') {
    draftCustomLook = null;
    appearanceDragTarget = null;
  }
  activeUnifiedTab = tab;
  const modalBox = document.querySelector('#unifiedMenuModal .modal-box');
  if (modalBox) {
    modalBox.classList.toggle('appearance-wide', tab === 'appearance');
  }
  document.querySelectorAll('.menu-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.utab === tab));
  document.querySelectorAll('.utab-pane').forEach(p => p.style.display = 'none');
  const pane = document.getElementById('utab-' + tab);
  if (pane) pane.style.display = 'block';

  updateBadges();
  if (tab === 'skills') renderSkillsPane();
  else if (tab === 'evolve') renderUpgradeList();
  else if (tab === 'achievements') renderAchievementsPane();
  else if (tab === 'appearance') {
    if (!draftCustomLook && creatures[0]) {
      draftCustomLook = JSON.parse(JSON.stringify(ensureCustomLook(creatures[0])));
    }
    renderAppearancePane();
  }
  else if (tab === 'nursery') renderNurseryPane(nurseryTab);
  else if (tab === 'build') renderBuildGroupPane();
  else if (tab === 'keybinds') renderKeybindsPane();
  else if (tab === 'account') {
    if (pane) pane.style.pointerEvents = 'auto';
    renderAccountPane();
  }
}

function renderAchievementsPane() {
  const pane = document.getElementById('utab-achievements');
  const p = creatures[0];
  if (!pane) return;

  const unlockedCount = getUnlockedAchievementCount();
  const tierOrder = [
    { key: 'common', label: 'Common' },
    { key: 'uncommon', label: 'Uncommon' },
    { key: 'rare', label: 'Rare' },
    { key: 'epic', label: 'Epic' },
    { key: 'apex', label: 'Apex' }
  ];

  pane.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
      <div>
        <strong style="font-size:13px; color:#ffd74d;">Achievements Unlocked: ${unlockedCount} / ${ACHIEVEMENT_DEFS.length}</strong>
        <div class="stat-line">Cumulative progress persists across sessions in localStorage.</div>
      </div>
      <button id="adminCompleteAllAchBtn" style="border-color:#e6a23c; color:#f2d06b;">Admin: Complete All Achievements (Test)</button>
    </div>
    ${tierOrder.map(t => {
      const items = ACHIEVEMENT_DEFS.filter(d => d.tier === t.key);
      return `
        <div style="margin-bottom:14px;">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">
            <span class="tier-badge tier-${t.key}">${t.label}</span>
            <span style="font-size:11px; color:#9aa2ae;">${items.filter(d => achievementState.unlocked?.[d.id]).length}/${items.length}</span>
          </div>
          ${items.map(def => {
            const cur = Math.min(def.target, Math.max(0, achievementState.progress?.[def.id] || 0));
            const done = Boolean(achievementState.unlocked?.[def.id]);
            const pct = Math.max(0, Math.min(100, (cur / Math.max(1, def.target)) * 100));
            return `
              <div class="card-item" style="flex-direction:column; align-items:stretch;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                  <div>
                    <strong style="font-size:13px; color:${done ? '#ffd74d' : '#e6e8ec'};">${def.name}</strong>
                    <div class="stat-line">${def.desc}</div>
                  </div>
                  <span style="font-size:11.5px; font-weight:700; color:${done ? '#ffd74d' : '#6fd199'}; white-space:nowrap;">
                    ${done ? 'UNLOCKED' : `${Math.floor(cur)} / ${def.target}`}
                  </span>
                </div>
                <div class="ach-prog-bar">
                  <div class="ach-prog-fill ${done ? 'done' : ''}" style="width:${pct.toFixed(1)}%;"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }).join('')}
  `;
}

// --- CREATURE APPEARANCE DESIGNER TAB (DRAFT UNTIL SAVE) ---
function getSelectedPartColor(lk) {
  if (!lk) return '#1b1d21';
  if (selectedAppearancePart.kind === 'pattern') return lk.patternColor || '#2c323c';
  if (selectedAppearancePart.kind === 'tail') return lk.tail?.color || '#232830';
  if (selectedAppearancePart.kind === 'feet') return lk.feetColor || '#252a32';
  if (selectedAppearancePart.kind === 'fin') return lk.finPairs?.[selectedAppearancePart.index]?.color || '#283645';
  if (selectedAppearancePart.kind === 'armor') return lk.armorPieces?.[selectedAppearancePart.index]?.color || '#7c8796';
  return lk.fillColor || '#1b1d21';
}

function setSelectedPartColor(lk, hex) {
  if (!lk) return;
  if (selectedAppearancePart.kind === 'pattern') lk.patternColor = hex;
  else if (selectedAppearancePart.kind === 'tail' && lk.tail) lk.tail.color = hex;
  else if (selectedAppearancePart.kind === 'feet') lk.feetColor = hex;
  else if (selectedAppearancePart.kind === 'fin' && lk.finPairs?.[selectedAppearancePart.index]) lk.finPairs[selectedAppearancePart.index].color = hex;
  else if (selectedAppearancePart.kind === 'armor' && lk.armorPieces?.[selectedAppearancePart.index]) lk.armorPieces[selectedAppearancePart.index].color = hex;
  else lk.fillColor = hex;
}

function drawAppearancePreviewCanvas(previewCanvas, player, lk) {
  if (!previewCanvas || !player || !lk) return;
  const pCtx = previewCanvas.getContext('2d');
  const pw = previewCanvas.width;
  const ph = previewCanvas.height;

  const baseScale = Math.min(2.5, 64 / Math.max(14, player.radius));
  const previewScale = baseScale * appearancePreviewZoom;
  const clone = {
    ...player,
    x: 0,
    y: 0,
    angle: 0,
    vx: 40,
    vy: 0,
    walkPhase: performance.now() * 0.005,
    customLook: lk
  };

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#12151a';
  ctx.fillRect(0, 0, pw, ph);

  const stepPx = Math.max(16, 28 * previewScale);
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = (pw / 2) % stepPx; gx < pw; gx += stepPx) {
    ctx.moveTo(gx, 0); ctx.lineTo(gx, ph);
  }
  for (let gy = (ph / 2) % stepPx; gy < ph; gy += stepPx) {
    ctx.moveTo(0, gy); ctx.lineTo(pw, gy);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.beginPath();
  ctx.moveTo(pw / 2, 0); ctx.lineTo(pw / 2, ph);
  ctx.moveTo(0, ph / 2); ctx.lineTo(pw, ph / 2);
  ctx.stroke();

  ctx.translate(pw / 2, ph / 2);
  ctx.scale(previewScale, previewScale);
  drawCreature2D(clone, true);

  const { rx, ry } = getCreatureHullVertices(clone, clone.radius);
  ctx.strokeStyle = '#e6c24d';
  ctx.lineWidth = 1.6 / Math.max(0.25, previewScale);
  ctx.setLineDash([4, 3]);
  if (selectedAppearancePart.kind === 'tail') {
    const tx = -rx * 0.8 + (lk.tail?.offsetX || 0) * rx;
    const ty = (lk.tail?.offsetY || 0) * ry;
    ctx.strokeRect(tx - rx * 0.65, ty - ry * 0.75, rx * 0.75, ry * 1.5);
  } else if (selectedAppearancePart.kind === 'feet') {
    const reach = ry * (lk.feetReach || 0.88);
    ctx.strokeRect(-rx * 0.75, -reach * 1.25, rx * 1.5, reach * 2.5);
  } else if (selectedAppearancePart.kind === 'fin') {
    const fp = lk.finPairs?.[selectedAppearancePart.index] || { posX: 0.12 };
    ctx.strokeRect(rx * ((fp.posX ?? 0.12) - 0.35), -ry * 1.5, rx * 0.7, ry * 3.0);
  } else if (selectedAppearancePart.kind === 'armor') {
    const ap = lk.armorPieces?.[selectedAppearancePart.index];
    if (ap) {
      const rShift = (ap.radialOffset || 0) * Math.max(rx, ry);
      ctx.beginPath();
      ctx.arc(Math.cos(ap.angle || 0) * (rx + 3 + rShift), Math.sin(ap.angle || 0) * (ry + 3 + rShift), 10, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (selectedAppearancePart.kind === 'bar') {
    const bk = selectedAppearancePart.key || 'hp';
    const bCfg = lk.bars?.[bk];
    if (bCfg) {
      if (bCfg.style === 'contour') {
        const sc = bCfg.scale ?? 0.72;
        const a = bCfg.angle ?? 0;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rx * sc, Math.sin(a) * ry * sc, 7, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const bx = (bCfg.offsetX ?? 0) * rx;
        const by = (bCfg.offsetY ?? 0) * ry;
        ctx.strokeRect(bx - rx * 0.62, by - 5, rx * 1.24, 10);
      }
    }
  } else {
    ctx.strokeRect(-rx * 1.15, -ry * 1.0, rx * 2.3, ry * 2.0);
  }
  ctx.setLineDash([]);
  ctx.restore();

  pCtx.clearRect(0, 0, pw, ph);
  pCtx.drawImage(canvas, 0, 0, pw, ph, 0, 0, pw, ph);
}

function syncAppearanceSelectionUI(pane, lk) {
  const picker = document.getElementById('sharedPartColorPicker');
  if (picker) picker.value = getSelectedPartColor(lk);

  const activeLabel = document.getElementById('activePartLabel');
  if (activeLabel) {
    const idxTag = (selectedAppearancePart.kind === 'armor' || selectedAppearancePart.kind === 'fin')
      ? ` #${(selectedAppearancePart.index || 0) + 1}`
      : (selectedAppearancePart.kind === 'bar' ? ` (${(selectedAppearancePart.key || 'hp').toUpperCase()})` : '');
    activeLabel.textContent = `${selectedAppearancePart.kind.toUpperCase()}${idxTag}`;
  }

  const bodyCard = document.getElementById('bodyCardBox');
  const tailCard = document.getElementById('tailCardBox');
  const feetCard = document.getElementById('feetCardBox');
  const colorCard = document.getElementById('colorCardBox');
  if (colorCard) colorCard.style.borderColor = '#e6c24d';
  if (bodyCard) bodyCard.style.borderColor = (selectedAppearancePart.kind === 'body' || selectedAppearancePart.kind === 'pattern') ? '#e6c24d' : 'rgba(255,255,255,0.08)';
  if (tailCard) tailCard.style.borderColor = selectedAppearancePart.kind === 'tail' ? '#e6c24d' : 'rgba(255,255,255,0.08)';
  if (feetCard) feetCard.style.borderColor = selectedAppearancePart.kind === 'feet' ? '#e6c24d' : 'rgba(255,255,255,0.08)';

  const selBodyBtn = document.getElementById('selectBodyPartBtn');
  const selPatBtn = document.getElementById('selectPatternPartBtn');
  const selTailBtn = document.getElementById('selectTailPartBtn');
  const selFeetBtn = document.getElementById('selectFeetPartBtn');
  if (selBodyBtn) selBodyBtn.classList.toggle('active', selectedAppearancePart.kind === 'body');
  if (selPatBtn) selPatBtn.classList.toggle('active', selectedAppearancePart.kind === 'pattern');
  if (selTailBtn) selTailBtn.classList.toggle('active', selectedAppearancePart.kind === 'tail');
  if (selFeetBtn) selFeetBtn.classList.toggle('active', selectedAppearancePart.kind === 'feet');

  pane.querySelectorAll('button[data-selarmor]').forEach(btn => {
    const idx = Number(btn.dataset.selarmor);
    const active = selectedAppearancePart.kind === 'armor' && selectedAppearancePart.index === idx;
    btn.classList.toggle('active', active);
    if (btn.parentElement) {
      btn.parentElement.style.outline = active ? '1px solid #e6c24d' : 'none';
      btn.parentElement.style.borderRadius = active ? '5px' : '0';
      btn.parentElement.style.padding = active ? '5px' : '0';
    }
  });

  pane.querySelectorAll('button[data-selfin]').forEach(btn => {
    const idx = Number(btn.dataset.selfin);
    const active = selectedAppearancePart.kind === 'fin' && selectedAppearancePart.index === idx;
    btn.classList.toggle('active', active);
    if (btn.parentElement) {
      btn.parentElement.style.outline = active ? '1px solid #e6c24d' : 'none';
      btn.parentElement.style.borderRadius = active ? '5px' : '0';
      btn.parentElement.style.padding = active ? '5px' : '0';
    }
  });

  pane.querySelectorAll('button[data-selbar]').forEach(btn => {
    const bk = btn.dataset.selbar;
    const active = selectedAppearancePart.kind === 'bar' && selectedAppearancePart.key === bk;
    btn.classList.toggle('active', active);
    const rowWrap = btn.closest('div')?.parentElement;
    if (rowWrap) {
      rowWrap.style.outline = active ? '1px solid #e6c24d' : 'none';
      rowWrap.style.borderRadius = active ? '5px' : '0';
      rowWrap.style.padding = active ? '5px' : '0';
    }
  });
}

let appearanceSectionFilter = 'all';

function renderAppearancePane() {
  const pane = document.getElementById('utab-appearance');
  const p = creatures[0];
  if (!p) return;
  if (!draftCustomLook) {
    draftCustomLook = JSON.parse(JSON.stringify(ensureCustomLook(p)));
  }
  const lk = draftCustomLook;
  const armorCount = getUnlockedArmorSlotCount(p);
  const finCount = getUnlockedFinSlotCount(p);
  const activeColor = getSelectedPartColor(lk);

  const showBodyTailFeet = appearanceSectionFilter === 'all' || appearanceSectionFilter === 'body_limbs';
  const showArmorFins = appearanceSectionFilter === 'all' || appearanceSectionFilter === 'armor_fins';
  const showBars = appearanceSectionFilter === 'all' || appearanceSectionFilter === 'stat_bars';

  pane.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
      <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
        <label style="font-size:11.5px; color:#b8c0cc;">Section:</label>
        <select id="appearanceSectionSelect" style="background:#15181e; color:#e6e8ec; border:1px solid rgba(255,255,255,0.22); border-radius:5px; padding:4px 8px; font-size:11.5px;">
          <option value="all" ${appearanceSectionFilter === 'all' ? 'selected' : ''}>All Parts &amp; Bars</option>
          <option value="body_limbs" ${appearanceSectionFilter === 'body_limbs' ? 'selected' : ''}>Body, Tail &amp; Feet</option>
          <option value="armor_fins" ${appearanceSectionFilter === 'armor_fins' ? 'selected' : ''}>Armor &amp; Aquatic Fins</option>
          <option value="stat_bars" ${appearanceSectionFilter === 'stat_bars' ? 'selected' : ''}>Health, Water &amp; Stamina Bars</option>
        </select>
      </div>
      <div style="display:flex; gap:6px;">
        <button id="revertAppearanceBtn">Reset Draft</button>
        <button id="saveAppearanceBtn" class="active">Save Appearance</button>
      </div>
    </div>

    <div class="appearance-workspace">
      <div class="appearance-preview-col">
        <div>
          <canvas id="appearancePreview" width="326" height="275" style="border:1px solid rgba(255,255,255,0.18); border-radius:6px; cursor:grab; display:block; width:100%;"></canvas>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:4px; margin-top:6px;">
            <span id="previewZoomLabel" style="font-size:10.5px; color:#9aa2ae;">
              Zoom: <b>${Math.round(appearancePreviewZoom * 100)}%</b> (Wheel 10%–250%)
            </span>
            <div style="display:flex; gap:4px;">
              <button id="prevZoomOutBtn" style="padding:2px 7px; font-size:11px;">-</button>
              <button id="prevZoomResetBtn" style="padding:2px 6px; font-size:10.5px;">100%</button>
              <button id="prevZoomInBtn" style="padding:2px 7px; font-size:11px;">+</button>
            </div>
          </div>
          <div style="font-size:10px; color:#8c94a0; margin-top:3px; text-align:center;">
            Click or drag Bars, Armor, Tail, Feet, or Fins in preview
          </div>
        </div>
        <div id="colorCardBox" style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:8px; padding:6px 8px; background:#20252e; border:1px solid #e6c24d; border-radius:6px;">
          <span style="font-size:11px; color:#e6e8ec;">Color (<b id="activePartLabel">${selectedAppearancePart.kind.toUpperCase()}</b>)</span>
          <input type="color" id="sharedPartColorPicker" value="${activeColor}" style="width:46px; height:26px; border:none; background:none; cursor:pointer;">
        </div>
      </div>

      <div id="appearanceControlsScroll" class="appearance-controls-col">
        ${showBodyTailFeet ? `
          <div id="bodyCardBox" class="card-item" style="flex-direction:column; align-items:stretch; margin-bottom:0;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
              <div>
                <strong style="font-size:12.5px;">Body Hull &amp; Markings</strong>
                <div class="stat-line">Hull size &amp; length stay locked to your Evolution stats</div>
              </div>
              <div style="display:flex; gap:5px;">
                <button class="${selectedAppearancePart.kind === 'body' ? 'active' : ''}" id="selectBodyPartBtn" style="padding:3px 7px; font-size:11px;">Hull Color</button>
                <button class="${selectedAppearancePart.kind === 'pattern' ? 'active' : ''}" id="selectPatternPartBtn" style="padding:3px 7px; font-size:11px;">Pattern Color</button>
              </div>
            </div>
            <div style="display:flex; gap:6px; margin-top:6px; align-items:center; flex-wrap:wrap;">
              <span style="font-size:10.5px; color:#9aa2ae;">Marking:</span>
              <select id="bodyPatternSelect" style="background:#15181e; color:#e6e8ec; border:1px solid rgba(255,255,255,0.2); border-radius:4px; padding:3px 6px; font-size:11px;">
                <option value="none" ${lk.patternStyle === 'none' ? 'selected' : ''}>Solid Hull</option>
                <option value="spine" ${lk.patternStyle === 'spine' ? 'selected' : ''}>Dorsal Spine</option>
                <option value="stripes" ${lk.patternStyle === 'stripes' ? 'selected' : ''}>Cross Stripes</option>
                <option value="spots" ${lk.patternStyle === 'spots' ? 'selected' : ''}>Dappled Spots</option>
              </select>
            </div>
          </div>

          <div id="tailCardBox" class="card-item" style="flex-direction:column; align-items:stretch; margin-bottom:0;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong style="font-size:12.5px;">Tail (Shape, Size &amp; Position)</strong>
              <div style="display:flex; gap:6px; align-items:center;">
                <label style="font-size:11px; color:#b8c0cc;"><input type="checkbox" id="tailAnimToggle" ${lk.tail.animated ? 'checked' : ''}> Animate</label>
                <button class="${selectedAppearancePart.kind === 'tail' ? 'active' : ''}" id="selectTailPartBtn" style="padding:3px 7px; font-size:11px;">Color Tail</button>
              </div>
            </div>
            <div style="display:flex; gap:6px; margin-top:6px; flex-wrap:wrap; align-items:center;">
              <select id="tailShapeSelect" style="background:#15181e; color:#e6e8ec; border:1px solid rgba(255,255,255,0.2); border-radius:4px; padding:3px 6px; font-size:11px;">
                <option value="tapered" ${lk.tail.shape === 'tapered' ? 'selected' : ''}>Tapered</option>
                <option value="fluke" ${lk.tail.shape === 'fluke' ? 'selected' : ''}>Fluke</option>
                <option value="forked" ${lk.tail.shape === 'forked' ? 'selected' : ''}>Forked</option>
                <option value="rounded" ${lk.tail.shape === 'rounded' ? 'selected' : ''}>Rounded</option>
              </select>
              <label style="font-size:10.5px; color:#9aa2ae;">W <input type="range" id="tailWidthSlider" min="45" max="185" value="${Math.round(lk.tail.width * 100)}" style="width:54px;"></label>
              <label style="font-size:10.5px; color:#9aa2ae;">L <input type="range" id="tailLengthSlider" min="45" max="185" value="${Math.round(lk.tail.length * 100)}" style="width:54px;"></label>
            </div>
            <div style="display:flex; gap:6px; margin-top:5px; flex-wrap:wrap; align-items:center;">
              <label style="font-size:10.5px; color:#9aa2ae;">X <input type="range" id="tailOxSlider" min="-40" max="35" value="${Math.round((lk.tail.offsetX || 0) * 100)}" style="width:52px;"></label>
              <label style="font-size:10.5px; color:#9aa2ae;">Y <input type="range" id="tailOySlider" min="-45" max="45" value="${Math.round((lk.tail.offsetY || 0) * 100)}" style="width:52px;"></label>
              <label style="font-size:10.5px; color:#9aa2ae;">Rot <input type="range" id="tailAngSlider" min="-48" max="48" value="${Math.round(((lk.tail.angle || 0) * 180) / Math.PI)}" style="width:52px;"></label>
            </div>
          </div>

          <div id="feetCardBox" class="card-item" style="flex-direction:column; align-items:stretch; margin-bottom:0;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong style="font-size:12.5px;">Feet, Hooves &amp; Claws</strong>
              <div style="display:flex; gap:6px; align-items:center;">
                <label style="font-size:11px; color:#b8c0cc;"><input type="checkbox" id="feetEnabledToggle" ${lk.feetEnabled ? 'checked' : ''}> Show</label>
                <button class="${selectedAppearancePart.kind === 'feet' ? 'active' : ''}" id="selectFeetPartBtn" style="padding:3px 7px; font-size:11px;">Color Feet</button>
              </div>
            </div>
            <div style="display:flex; gap:5px; margin-top:6px; flex-wrap:wrap; align-items:center;">
              <button class="feet-shape-btn ${lk.feetShape === 'paws' ? 'active' : ''}" data-fshape="paws" style="padding:3px 7px; font-size:11px;">Paws</button>
              <button class="feet-shape-btn ${lk.feetShape === 'hooves' ? 'active' : ''}" data-fshape="hooves" style="padding:3px 7px; font-size:11px;">Hooves</button>
              <button class="feet-shape-btn ${lk.feetShape === 'claws' ? 'active' : ''}" data-fshape="claws" style="padding:3px 7px; font-size:11px;">Claws</button>
              <label id="feetSizeLabel" style="font-size:10.5px; color:#9aa2ae;">Size (${Math.round(lk.feetScale * 100)}%) <input type="range" id="feetScaleSlider" min="8" max="25" value="${Math.round(lk.feetScale * 100)}" style="width:62px;"></label>
            </div>
            <div style="display:flex; gap:6px; margin-top:5px; flex-wrap:wrap; align-items:center;">
              <label style="font-size:10.5px; color:#9aa2ae;">Spread <input type="range" id="feetReachSlider" min="55" max="125" value="${Math.round((lk.feetReach ?? 0.88) * 100)}" style="width:52px;"></label>
              <label style="font-size:10.5px; color:#9aa2ae;">Front X <input type="range" id="feetForeSlider" min="-40" max="40" value="${Math.round((lk.feetForeOffset ?? 0) * 100)}" style="width:50px;"></label>
              <label style="font-size:10.5px; color:#9aa2ae;">Back X <input type="range" id="feetHindSlider" min="-40" max="40" value="${Math.round((lk.feetHindOffset ?? 0) * 100)}" style="width:50px;"></label>
            </div>
          </div>
        ` : ''}

        ${showArmorFins ? `
          <div class="card-item" style="flex-direction:column; align-items:stretch; margin-bottom:0;">
            <strong style="font-size:12.5px;">Modular Armor (${armorCount} Unlocked)</strong>
            ${armorCount === 0
              ? '<div class="stat-line">Upgrade Modular Carapace Armor in Evolution to unlock armor pieces.</div>'
              : lk.armorPieces.map((ap, idx) => {
                const isSel = selectedAppearancePart.kind === 'armor' && selectedAppearancePart.index === idx;
                return `
                  <div style="display:flex; flex-direction:column; gap:5px; margin-top:6px; padding-top:6px; border-top:1px solid rgba(255,255,255,0.06); ${isSel ? 'outline:1px solid #e6c24d; border-radius:5px; padding:5px;' : ''}">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
                      <button class="${isSel ? 'active' : ''}" data-selarmor="${idx}" style="padding:2px 7px; font-size:11px;">Piece #${idx + 1} (${Math.round(((ap.angle || 0) * 180) / Math.PI)}°)</button>
                      <select data-apshape="${idx}" style="background:#15181e; color:#e6e8ec; border:1px solid rgba(255,255,255,0.2); border-radius:4px; padding:3px 6px; font-size:11px;">
                        <option value="plate" ${ap.shape === 'plate' ? 'selected' : ''}>Curved Plate</option>
                        <option value="horn" ${ap.shape === 'horn' ? 'selected' : ''}>Long Thin Triangle (Horn)</option>
                        <option value="spike" ${ap.shape === 'spike' ? 'selected' : ''}>Broad Spike</option>
                        <option value="stud" ${ap.shape === 'stud' ? 'selected' : ''}>Round Stud</option>
                      </select>
                    </div>
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
                      <label style="font-size:10.5px; color:#9aa2ae;">Angle <input type="range" data-apang="${idx}" min="-180" max="180" value="${Math.round(((ap.angle || 0) * 180) / Math.PI)}" style="width:52px;"></label>
                      <label style="font-size:10.5px; color:#9aa2ae;">Offset <input type="range" data-aprad="${idx}" min="-25" max="45" value="${Math.round((ap.radialOffset || 0) * 100)}" style="width:48px;"></label>
                      <label style="font-size:10.5px; color:#9aa2ae;">W <input type="range" data-apw="${idx}" min="50" max="170" value="${Math.round((ap.width || 1) * 100)}" style="width:48px;"></label>
                      <label style="font-size:10.5px; color:#9aa2ae;">L <input type="range" data-apl="${idx}" min="50" max="170" value="${Math.round((ap.length || 1) * 100)}" style="width:48px;"></label>
                    </div>
                  </div>
                `;
              }).join('')
            }
          </div>

          <div class="card-item" style="flex-direction:column; align-items:stretch; margin-bottom:0;">
            <strong style="font-size:12.5px;">Aquatic Fins (${finCount} Pair${finCount === 1 ? '' : 's'} Unlocked)</strong>
            ${finCount === 0
              ? '<div class="stat-line">Increase Aquatic Adaptation above 15% in Evolution to unlock fins.</div>'
              : lk.finPairs.slice(0, finCount).map((fp, idx) => {
                const isSel = selectedAppearancePart.kind === 'fin' && selectedAppearancePart.index === idx;
                return `
                  <div style="display:flex; flex-direction:column; gap:5px; margin-top:6px; padding-top:6px; border-top:1px solid rgba(255,255,255,0.06); ${isSel ? 'outline:1px solid #e6c24d; border-radius:5px; padding:5px;' : ''}">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                      <button class="${isSel ? 'active' : ''}" data-selfin="${idx}" style="padding:2px 7px; font-size:11px;">Fin Pair #${idx + 1}</button>
                      <label style="font-size:11px; color:#b8c0cc;"><input type="checkbox" data-fpanim="${idx}" ${fp.animated ? 'checked' : ''}> Wave</label>
                    </div>
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
                      <label style="font-size:10.5px; color:#9aa2ae;">X <input type="range" data-fppos="${idx}" min="-75" max="65" value="${Math.round((fp.posX ?? 0.12) * 100)}" style="width:46px;"></label>
                      <label style="font-size:10.5px; color:#9aa2ae;">Y <input type="range" data-fpy="${idx}" min="40" max="110" value="${Math.round((fp.spreadY ?? 0.65) * 100)}" style="width:46px;"></label>
                      <label style="font-size:10.5px; color:#9aa2ae;">Rot <input type="range" data-fpang="${idx}" min="-48" max="48" value="${Math.round(((fp.angle || 0) * 180) / Math.PI)}" style="width:46px;"></label>
                      <label style="font-size:10.5px; color:#9aa2ae;">W <input type="range" data-fpw="${idx}" min="50" max="170" value="${Math.round((fp.width || 1) * 100)}" style="width:46px;"></label>
                      <label style="font-size:10.5px; color:#9aa2ae;">L <input type="range" data-fpl="${idx}" min="50" max="170" value="${Math.round((fp.length || 1) * 100)}" style="width:46px;"></label>
                    </div>
                  </div>
                `;
              }).join('')
            }
          </div>
        ` : ''}

        ${showBars ? `
          <div class="card-item" style="flex-direction:column; align-items:stretch; margin-bottom:0;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:4px;">
              <strong style="font-size:12.5px;">Health, Water &amp; Stamina Bars</strong>
              <span style="font-size:10.5px; color:#9aa2ae;">Drag anywhere inside, outside, or stacked</span>
            </div>
            ${[
              { key: 'hp', label: 'Health (Red)', col: '#ff5c5c' },
              { key: 'water', label: 'Water (Blue)', col: '#4dd2ff' },
              { key: 'stamina', label: 'Stamina (Yellow)', col: '#f5d142' }
            ].map(b => {
              const cfg = lk.bars[b.key];
              const isBarSel = selectedAppearancePart.kind === 'bar' && selectedAppearancePart.key === b.key;
              return `
                <div style="display:flex; flex-direction:column; gap:5px; margin-top:6px; padding-top:6px; border-top:1px solid rgba(255,255,255,0.06); ${isBarSel ? 'outline:1px solid #e6c24d; border-radius:5px; padding:5px;' : ''}">
                  <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
                    <button class="${isBarSel ? 'active' : ''}" data-selbar="${b.key}" style="padding:2px 8px; font-size:11px; color:${b.col}; font-weight:700;">${b.label}</button>
                    <select data-barstyle="${b.key}" style="background:#15181e; color:#e6e8ec; border:1px solid rgba(255,255,255,0.2); border-radius:4px; padding:3px 6px; font-size:11px;">
                      <option value="straight" ${cfg.style === 'straight' ? 'selected' : ''}>Straight Line</option>
                      <option value="contour" ${cfg.style === 'contour' ? 'selected' : ''}>Follow Body Contour</option>
                    </select>
                    <button data-centerbar="${b.key}" style="padding:2px 6px; font-size:10.5px;">Centerline</button>
                  </div>
                  <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
                    <label style="font-size:10.5px; color:#9aa2ae;">X <input type="range" data-barox="${b.key}" min="-450" max="450" value="${Math.round((cfg.offsetX ?? 0) * 100)}" style="width:58px;"></label>
                    <label style="font-size:10.5px; color:#9aa2ae;">Y <input type="range" data-baroy="${b.key}" min="-450" max="450" value="${Math.round((cfg.offsetY ?? 0) * 100)}" style="width:58px;"></label>
                    <label style="font-size:10.5px; color:#9aa2ae;">Rot <input type="range" data-barang="${b.key}" min="-180" max="180" value="${Math.round(((cfg.angle || 0) * 180) / Math.PI)}" style="width:58px;"></label>
                    <label style="font-size:10.5px; color:#9aa2ae;">ArcR <input type="range" data-barscale="${b.key}" min="20" max="320" value="${Math.round((cfg.scale ?? 0.72) * 100)}" style="width:54px;"></label>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : ''}
      </div>
    </div>
  `;

  const prevCanvas = document.getElementById('appearancePreview');
  const redrawPreview = () => drawAppearancePreviewCanvas(prevCanvas, p, lk);
  redrawPreview();
  syncAppearanceSelectionUI(pane, lk);

  const setPreviewZoom = (nextZoom) => {
    appearancePreviewZoom = Math.max(0.10, Math.min(2.50, Number(nextZoom.toFixed(3))));
    const zEl = document.getElementById('previewZoomLabel');
    if (zEl) zEl.innerHTML = `Zoom: <b>${Math.round(appearancePreviewZoom * 100)}%</b> (Wheel 10%–250%)`;
    redrawPreview();
  };

  document.getElementById('prevZoomOutBtn').addEventListener('click', () => setPreviewZoom(appearancePreviewZoom * 0.85));
  document.getElementById('prevZoomInBtn').addEventListener('click', () => setPreviewZoom(appearancePreviewZoom * 1.18));
  document.getElementById('prevZoomResetBtn').addEventListener('click', () => setPreviewZoom(1.0));

  document.getElementById('appearanceSectionSelect').addEventListener('change', (e) => {
    appearanceSectionFilter = e.target.value;
    renderAppearancePane();
  });

  document.getElementById('saveAppearanceBtn').addEventListener('click', () => {
    p.customLook = JSON.parse(JSON.stringify(lk));
    ensureCustomLook(p);
    draftCustomLook = JSON.parse(JSON.stringify(p.customLook));
    saveAccountSession(false);
    showBanner('Appearance saved to your creature!', '#6fd199');
  });

  document.getElementById('revertAppearanceBtn').addEventListener('click', () => {
    draftCustomLook = JSON.parse(JSON.stringify(ensureCustomLook(p)));
    renderAppearancePane();
    showBanner('Reverted unsaved appearance edits.', '#e6c24d');
  });

  prevCanvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.86;
    setPreviewZoom(appearancePreviewZoom * factor);
  }, { passive: false });

  prevCanvas.addEventListener('mousedown', (e) => {
    const rect = prevCanvas.getBoundingClientRect();
    const scaleX = prevCanvas.width / Math.max(1, rect.width);
    const scaleY = prevCanvas.height / Math.max(1, rect.height);
    const mx = (e.clientX - rect.left) * scaleX - prevCanvas.width / 2;
    const my = (e.clientY - rect.top) * scaleY - prevCanvas.height / 2;

    const baseScale = Math.min(2.5, 64 / Math.max(14, p.radius));
    const previewScale = baseScale * appearancePreviewZoom;
    const { rx, ry } = getCreatureHullVertices(p, p.radius);
    const localX = mx / Math.max(0.05, previewScale);
    const localY = my / Math.max(0.05, previewScale);

    prevCanvas.style.cursor = 'grabbing';

    const barHitCandidates = [];
    for (let bk of ['hp', 'water', 'stamina']) {
      const bCfg = lk.bars[bk];
      let bx, by;
      if (bCfg.style === 'contour') {
        const sc = bCfg.scale ?? 0.72;
        const a = bCfg.angle ?? 0;
        bx = Math.cos(a) * rx * sc;
        by = Math.sin(a) * ry * sc;
      } else {
        bx = (bCfg.offsetX ?? 0) * rx;
        by = (bCfg.offsetY ?? 0) * ry;
      }
      const d = Math.hypot(localX - bx, localY - by);
      if (d <= Math.max(14, rx * 0.62)) {
        barHitCandidates.push({ key: bk, dist: d });
      }
    }

    if (barHitCandidates.length > 0 && selectedAppearancePart.kind === 'bar') {
      const activeHit = barHitCandidates.find(c => c.key === selectedAppearancePart.key);
      const chosen = activeHit ? activeHit.key : barHitCandidates.sort((a, b) => a.dist - b.dist)[0].key;
      selectedAppearancePart = { kind: 'bar', key: chosen };
      appearanceDragTarget = { kind: 'bar', key: chosen };
      syncAppearanceSelectionUI(pane, lk);
      redrawPreview();
      return;
    }

    if (lk.armorPieces.length > 0) {
      let bestIdx = -1;
      let bestDist = Infinity;
      lk.armorPieces.forEach((ap, idx) => {
        const rShift = (ap.radialOffset || 0) * Math.max(rx, ry);
        const ax = Math.cos(ap.angle || 0) * (rx + 2 + rShift);
        const ay = Math.sin(ap.angle || 0) * (ry + 2 + rShift);
        const d = Math.hypot(localX - ax, localY - ay);
        if (d < 14 && d < bestDist) { bestDist = d; bestIdx = idx; }
      });
      if (bestIdx !== -1) {
        selectedAppearancePart = { kind: 'armor', index: bestIdx };
        appearanceDragTarget = { kind: 'armor', index: bestIdx };
        syncAppearanceSelectionUI(pane, lk);
        redrawPreview();
        return;
      }
    }

    const tailAnchorX = -rx * 0.95 + (lk.tail?.offsetX || 0) * rx;
    const tailAnchorY = (lk.tail?.offsetY || 0) * ry;
    if (Math.hypot(localX - tailAnchorX, localY - tailAnchorY) <= Math.max(12, ry * 0.7)) {
      selectedAppearancePart = { kind: 'tail', index: 0 };
      appearanceDragTarget = { kind: 'tail', index: 0 };
      syncAppearanceSelectionUI(pane, lk);
      redrawPreview();
      return;
    }

    if (finCount > 0) {
      let bestFin = -1;
      let bestFinDist = Infinity;
      for (let i = 0; i < finCount; i++) {
        const fp = lk.finPairs[i];
        const fx = rx * (fp.posX ?? 0.12);
        const fy = ry * (fp.spreadY ?? 0.65);
        const d = Math.min(Math.hypot(localX - fx, localY - fy), Math.hypot(localX - fx, localY + fy));
        if (d < 14 && d < bestFinDist) { bestFinDist = d; bestFin = i; }
      }
      if (bestFin !== -1) {
        selectedAppearancePart = { kind: 'fin', index: bestFin };
        appearanceDragTarget = { kind: 'fin', index: bestFin };
        syncAppearanceSelectionUI(pane, lk);
        redrawPreview();
        return;
      }
    }

    let bestBar = 'hp';
    let bestBarDist = Infinity;
    for (let bk of ['hp', 'water', 'stamina']) {
      const bCfg = lk.bars[bk];
      const bx = bCfg.style === 'contour' ? Math.cos(bCfg.angle || 0) * rx * (bCfg.scale ?? 0.72) : (bCfg.offsetX ?? 0) * rx;
      const by = bCfg.style === 'contour' ? Math.sin(bCfg.angle || 0) * ry * (bCfg.scale ?? 0.72) : (bCfg.offsetY ?? 0) * ry;
      const d = Math.hypot(localX - bx, localY - by);
      if (d < bestBarDist) { bestBarDist = d; bestBar = bk; }
    }
    selectedAppearancePart = { kind: 'bar', key: bestBar };
    appearanceDragTarget = { kind: 'bar', key: bestBar };
    syncAppearanceSelectionUI(pane, lk);
    redrawPreview();
  });

  prevCanvas.addEventListener('mousemove', (e) => {
    if (!appearanceDragTarget) return;
    const rect = prevCanvas.getBoundingClientRect();
    const scaleX = prevCanvas.width / Math.max(1, rect.width);
    const scaleY = prevCanvas.height / Math.max(1, rect.height);
    const mx = (e.clientX - rect.left) * scaleX - prevCanvas.width / 2;
    const my = (e.clientY - rect.top) * scaleY - prevCanvas.height / 2;
    const baseScale = Math.min(2.5, 64 / Math.max(14, p.radius));
    const previewScale = baseScale * appearancePreviewZoom;
    const { rx, ry } = getCreatureHullVertices(p, p.radius);
    const localX = mx / Math.max(0.05, previewScale);
    const localY = my / Math.max(0.05, previewScale);
    const ang = Math.atan2(localY, localX);

    if (appearanceDragTarget.kind === 'armor') {
      const idx = appearanceDragTarget.index;
      lk.armorPieces[idx].angle = ang;
      const selBtn = pane.querySelector(`button[data-selarmor="${idx}"]`);
      if (selBtn) selBtn.textContent = `Piece #${idx + 1} (${Math.round((ang * 180) / Math.PI)}°)`;
      const angInp = pane.querySelector(`input[data-apang="${idx}"]`);
      if (angInp) angInp.value = Math.round((ang * 180) / Math.PI);
    } else if (appearanceDragTarget.kind === 'tail') {
      const ox = Math.max(-0.40, Math.min(0.35, (localX + rx * 0.95) / Math.max(1, rx)));
      const oy = Math.max(-0.45, Math.min(0.45, localY / Math.max(1, ry)));
      lk.tail.offsetX = Number(ox.toFixed(2));
      lk.tail.offsetY = Number(oy.toFixed(2));
      const oxEl = document.getElementById('tailOxSlider');
      const oyEl = document.getElementById('tailOySlider');
      if (oxEl) oxEl.value = Math.round(ox * 100);
      if (oyEl) oyEl.value = Math.round(oy * 100);
    } else if (appearanceDragTarget.kind === 'fin') {
      const idx = appearanceDragTarget.index;
      const px = Math.max(-0.75, Math.min(0.65, localX / Math.max(1, rx)));
      const py = Math.max(0.40, Math.min(1.10, Math.abs(localY) / Math.max(1, ry)));
      lk.finPairs[idx].posX = Number(px.toFixed(2));
      lk.finPairs[idx].spreadY = Number(py.toFixed(2));
      const posEl = pane.querySelector(`input[data-fppos="${idx}"]`);
      const yEl = pane.querySelector(`input[data-fpy="${idx}"]`);
      if (posEl) posEl.value = Math.round(px * 100);
      if (yEl) yEl.value = Math.round(py * 100);
    } else if (appearanceDragTarget.kind === 'bar') {
      const bk = appearanceDragTarget.key;
      if (lk.bars[bk].style === 'contour') {
        lk.bars[bk].angle = ang;
        const radRatio = Math.max(0.2, Math.min(3.2, Math.hypot(localX / Math.max(1, rx), localY / Math.max(1, ry))));
        lk.bars[bk].scale = Number(radRatio.toFixed(2));
        const angSlider = pane.querySelector(`input[data-barang="${bk}"]`);
        if (angSlider) angSlider.value = Math.round((ang * 180) / Math.PI);
        const scSlider = pane.querySelector(`input[data-barscale="${bk}"]`);
        if (scSlider) scSlider.value = Math.round(radRatio * 100);
      } else {
        let ox = Math.max(-4.5, Math.min(4.5, localX / Math.max(1, rx)));
        let oy = Math.max(-4.5, Math.min(4.5, localY / Math.max(1, ry)));
        if (Math.abs(oy) < 0.04) oy = 0;
        lk.bars[bk].offsetX = Number(ox.toFixed(2));
        lk.bars[bk].offsetY = Number(oy.toFixed(2));
        const oxSlider = pane.querySelector(`input[data-barox="${bk}"]`);
        const oySlider = pane.querySelector(`input[data-baroy="${bk}"]`);
        if (oxSlider) oxSlider.value = Math.round(ox * 100);
        if (oySlider) oySlider.value = Math.round(oy * 100);
      }
    }
    redrawPreview();
  });

  const endPreviewDrag = () => {
    appearanceDragTarget = null;
    prevCanvas.style.cursor = 'grab';
  };
  prevCanvas.addEventListener('mouseup', endPreviewDrag);
  prevCanvas.addEventListener('mouseleave', endPreviewDrag);

  document.getElementById('sharedPartColorPicker').addEventListener('input', (e) => {
    setSelectedPartColor(lk, e.target.value);
    redrawPreview();
  });

  const selBodyBtn = document.getElementById('selectBodyPartBtn');
  if (selBodyBtn) selBodyBtn.addEventListener('click', () => {
    selectedAppearancePart = { kind: 'body', index: 0 };
    syncAppearanceSelectionUI(pane, lk);
    redrawPreview();
  });

  const selPatBtn = document.getElementById('selectPatternPartBtn');
  if (selPatBtn) selPatBtn.addEventListener('click', () => {
    selectedAppearancePart = { kind: 'pattern', index: 0 };
    syncAppearanceSelectionUI(pane, lk);
    redrawPreview();
  });

  const bodyPatSel = document.getElementById('bodyPatternSelect');
  if (bodyPatSel) bodyPatSel.addEventListener('change', (e) => {
    lk.patternStyle = e.target.value;
    if (lk.patternStyle !== 'none') {
      selectedAppearancePart = { kind: 'pattern', index: 0 };
      syncAppearanceSelectionUI(pane, lk);
    }
    redrawPreview();
  });

  const selTailBtn = document.getElementById('selectTailPartBtn');
  if (selTailBtn) selTailBtn.addEventListener('click', () => {
    selectedAppearancePart = { kind: 'tail', index: 0 };
    syncAppearanceSelectionUI(pane, lk);
    redrawPreview();
  });

  const selFeetBtn = document.getElementById('selectFeetPartBtn');
  if (selFeetBtn) selFeetBtn.addEventListener('click', () => {
    selectedAppearancePart = { kind: 'feet', index: 0 };
    syncAppearanceSelectionUI(pane, lk);
    redrawPreview();
  });

  const tailShapeEl = document.getElementById('tailShapeSelect');
  if (tailShapeEl) tailShapeEl.addEventListener('change', (e) => {
    lk.tail.shape = e.target.value;
    redrawPreview();
  });
  const tailWEl = document.getElementById('tailWidthSlider');
  if (tailWEl) tailWEl.addEventListener('input', (e) => {
    lk.tail.width = Number(e.target.value) / 100;
    redrawPreview();
  });
  const tailLEl = document.getElementById('tailLengthSlider');
  if (tailLEl) tailLEl.addEventListener('input', (e) => {
    lk.tail.length = Number(e.target.value) / 100;
    redrawPreview();
  });
  const tailOxEl = document.getElementById('tailOxSlider');
  if (tailOxEl) tailOxEl.addEventListener('input', (e) => {
    lk.tail.offsetX = Number(e.target.value) / 100;
    redrawPreview();
  });
  const tailOyEl = document.getElementById('tailOySlider');
  if (tailOyEl) tailOyEl.addEventListener('input', (e) => {
    lk.tail.offsetY = Number(e.target.value) / 100;
    redrawPreview();
  });
  const tailAngEl = document.getElementById('tailAngSlider');
  if (tailAngEl) tailAngEl.addEventListener('input', (e) => {
    lk.tail.angle = (Number(e.target.value) * Math.PI) / 180;
    redrawPreview();
  });
  const tailAnimEl = document.getElementById('tailAnimToggle');
  if (tailAnimEl) tailAnimEl.addEventListener('change', (e) => {
    lk.tail.animated = e.target.checked;
    redrawPreview();
  });

  const feetEnEl = document.getElementById('feetEnabledToggle');
  if (feetEnEl) feetEnEl.addEventListener('change', (e) => {
    lk.feetEnabled = e.target.checked;
    redrawPreview();
  });
  pane.querySelectorAll('.feet-shape-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      lk.feetShape = btn.dataset.fshape;
      selectedAppearancePart = { kind: 'feet', index: 0 };
      pane.querySelectorAll('.feet-shape-btn').forEach(b => b.classList.toggle('active', b === btn));
      syncAppearanceSelectionUI(pane, lk);
      redrawPreview();
    });
  });
  const feetScaleEl = document.getElementById('feetScaleSlider');
  if (feetScaleEl) feetScaleEl.addEventListener('input', (e) => {
    const pct = Math.min(25, Math.max(8, Number(e.target.value)));
    lk.feetScale = pct / 100;
    const lbl = document.getElementById('feetSizeLabel');
    if (lbl && lbl.firstChild) lbl.firstChild.textContent = `Size (${pct}%) `;
    redrawPreview();
  });
  const feetReachEl = document.getElementById('feetReachSlider');
  if (feetReachEl) feetReachEl.addEventListener('input', (e) => {
    lk.feetReach = Number(e.target.value) / 100;
    redrawPreview();
  });
  const feetForeEl = document.getElementById('feetForeSlider');
  if (feetForeEl) feetForeEl.addEventListener('input', (e) => {
    lk.feetForeOffset = Number(e.target.value) / 100;
    redrawPreview();
  });
  const feetHindEl = document.getElementById('feetHindSlider');
  if (feetHindEl) feetHindEl.addEventListener('input', (e) => {
    lk.feetHindOffset = Number(e.target.value) / 100;
    redrawPreview();
  });

  pane.querySelectorAll('button[data-selarmor]').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedAppearancePart = { kind: 'armor', index: Number(btn.dataset.selarmor) };
      syncAppearanceSelectionUI(pane, lk);
      redrawPreview();
    });
  });
  pane.querySelectorAll('select[data-apshape]').forEach(sel => {
    sel.addEventListener('change', (e) => {
      lk.armorPieces[Number(sel.dataset.apshape)].shape = e.target.value;
      redrawPreview();
    });
  });
  pane.querySelectorAll('input[data-apang]').forEach(inp => {
    inp.addEventListener('input', (e) => {
      const idx = Number(inp.dataset.apang);
      const rad = (Number(e.target.value) * Math.PI) / 180;
      lk.armorPieces[idx].angle = rad;
      const selBtn = pane.querySelector(`button[data-selarmor="${idx}"]`);
      if (selBtn) selBtn.textContent = `Piece #${idx + 1} (${Math.round(Number(e.target.value))}°)`;
      redrawPreview();
    });
  });
  pane.querySelectorAll('input[data-aprad]').forEach(inp => {
    inp.addEventListener('input', (e) => {
      lk.armorPieces[Number(inp.dataset.aprad)].radialOffset = Number(e.target.value) / 100;
      redrawPreview();
    });
  });
  pane.querySelectorAll('input[data-apw]').forEach(inp => {
    inp.addEventListener('input', (e) => {
      lk.armorPieces[Number(inp.dataset.apw)].width = Number(e.target.value) / 100;
      redrawPreview();
    });
  });
  pane.querySelectorAll('input[data-apl]').forEach(inp => {
    inp.addEventListener('input', (e) => {
      lk.armorPieces[Number(inp.dataset.apl)].length = Number(e.target.value) / 100;
      redrawPreview();
    });
  });

  pane.querySelectorAll('button[data-selfin]').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedAppearancePart = { kind: 'fin', index: Number(btn.dataset.selfin) };
      syncAppearanceSelectionUI(pane, lk);
      redrawPreview();
    });
  });
  pane.querySelectorAll('input[data-fppos]').forEach(inp => {
    inp.addEventListener('input', (e) => {
      lk.finPairs[Number(inp.dataset.fppos)].posX = Number(e.target.value) / 100;
      redrawPreview();
    });
  });
  pane.querySelectorAll('input[data-fpy]').forEach(inp => {
    inp.addEventListener('input', (e) => {
      lk.finPairs[Number(inp.dataset.fpy)].spreadY = Number(e.target.value) / 100;
      redrawPreview();
    });
  });
  pane.querySelectorAll('input[data-fpang]').forEach(inp => {
    inp.addEventListener('input', (e) => {
      lk.finPairs[Number(inp.dataset.fpang)].angle = (Number(e.target.value) * Math.PI) / 180;
      redrawPreview();
    });
  });
  pane.querySelectorAll('input[data-fpw]').forEach(inp => {
    inp.addEventListener('input', (e) => {
      lk.finPairs[Number(inp.dataset.fpw)].width = Number(e.target.value) / 100;
      redrawPreview();
    });
  });
  pane.querySelectorAll('input[data-fpl]').forEach(inp => {
    inp.addEventListener('input', (e) => {
      lk.finPairs[Number(inp.dataset.fpl)].length = Number(e.target.value) / 100;
      redrawPreview();
    });
  });
  pane.querySelectorAll('input[data-fpanim]').forEach(inp => {
    inp.addEventListener('change', (e) => {
      lk.finPairs[Number(inp.dataset.fpanim)].animated = e.target.checked;
      redrawPreview();
    });
  });

  pane.querySelectorAll('button[data-selbar]').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedAppearancePart = { kind: 'bar', key: btn.dataset.selbar };
      syncAppearanceSelectionUI(pane, lk);
      redrawPreview();
    });
  });
  pane.querySelectorAll('button[data-centerbar]').forEach(btn => {
    btn.addEventListener('click', () => {
      const bk = btn.dataset.centerbar;
      lk.bars[bk].offsetY = 0;
      const oySlider = pane.querySelector(`input[data-baroy="${bk}"]`);
      if (oySlider) oySlider.value = 0;
      redrawPreview();
    });
  });
  pane.querySelectorAll('select[data-barstyle]').forEach(sel => {
    sel.addEventListener('change', (e) => {
      lk.bars[sel.dataset.barstyle].style = e.target.value;
      redrawPreview();
    });
  });
  pane.querySelectorAll('input[data-barox]').forEach(inp => {
    inp.addEventListener('input', (e) => {
      lk.bars[inp.dataset.barox].offsetX = Number(e.target.value) / 100;
      redrawPreview();
    });
  });
  pane.querySelectorAll('input[data-baroy]').forEach(inp => {
    inp.addEventListener('input', (e) => {
      lk.bars[inp.dataset.baroy].offsetY = Number(e.target.value) / 100;
      redrawPreview();
    });
  });
  pane.querySelectorAll('input[data-barang]').forEach(inp => {
    inp.addEventListener('input', (e) => {
      lk.bars[inp.dataset.barang].angle = (Number(e.target.value) * Math.PI) / 180;
      redrawPreview();
    });
  });
  pane.querySelectorAll('input[data-barscale]').forEach(inp => {
    inp.addEventListener('input', (e) => {
      lk.bars[inp.dataset.barscale].scale = Number(e.target.value) / 100;
      redrawPreview();
    });
  });
}

function renderBuildGroupPane() {
  const pane = document.getElementById('utab-build');
  const archEntries = Object.entries(ARCHETYPES);

  pane.innerHTML = `
    <p style="font-size:12px; color:#9aa2ae; margin-bottom:10px;">
      Test archetypes &amp; group tools live inside Inventory so the main play screen stays clean.
    </p>
    <div style="display:flex; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
      <button id="menuGroupToggle" class="${playerGroupId ? 'active' : ''}">${playerGroupId ? 'Group: Active (Leave)' : 'Group: Solo (Join)'}</button>
      <button id="menuBeaconToggle" class="${compassBeaconEnabled ? 'active' : ''}">${compassBeaconEnabled ? 'Compass: ON' : 'Compass: OFF'}</button>
    </div>
    ${archEntries.map(([key, a]) => `
      <div class="card-item">
        <div>
          <strong style="font-size:13px;">${a.name}</strong> <span class="arch-tag">${a.diet}</span>
          <div class="stat-line">HP: ${a.maxHp} | Speed: ${a.maxSpeed} | Swim: ${Math.round(a.aquatic * 100)}%</div>
        </div>
        <button class="${currentPlayerArch === key ? 'active' : ''}" data-pickarch="${key}">${currentPlayerArch === key ? 'Active' : 'Switch Build'}</button>
      </div>
    `).join('')}
  `;

  document.getElementById('menuGroupToggle').addEventListener('click', () => {
    const player = creatures[0];
    if (!player) return;
    if (!playerGroupId) {
      playerGroupId = 'GROUP-1';
      if (!friendBot || !creatures.includes(friendBot)) {
        const f = createCreatureFromArch('omnivore', player.x + 150, player.y + 90, false);
        f.name = 'Groupmate';
        f.isFriend = true;
        creatures.push(f);
        friendBot = f;
      }
      showBanner('Joined Group: Friend outline, map marker & compass unlocked.', '#6fd199');
    } else {
      playerGroupId = null;
      if (friendBot) friendBot.isFriend = false;
      showBanner('Left Group.');
    }
    renderBuildGroupPane();
  });

  document.getElementById('menuBeaconToggle').addEventListener('click', () => {
    compassBeaconEnabled = !compassBeaconEnabled;
    renderBuildGroupPane();
  });

  pane.querySelectorAll('button[data-pickarch]').forEach(btn => {
    btn.addEventListener('click', () => {
      switchPlayerArchetype(btn.dataset.pickarch);
      renderBuildGroupPane();
    });
  });
}

function renderSkillsPane() {
  const pane = document.getElementById('utab-skills');
  const p = creatures[0];
  if (!p) return;
  const diet = p.diet || 'omnivore';
  const availSp = Math.max(0, (p.skillPoints || 0) - (p.unlockedSkills?.length || 0));
  const list = DIET_SKILLS[diet] || DIET_SKILLS.omnivore;

  pane.innerHTML = `
    <p style="font-size:12px; color:#9aa2ae; margin-bottom:10px;">
      Available Skill Points: <b style="color:#6fd199;">${availSp}</b> &nbsp;(Earn +20 XP from kills, surviving hits, 30s aggro escapes, or defensive strikes. Milestones: <b>100 / 300 / 600 XP</b>. Unlock in any order.)
    </p>
    ${list.map((sk, idx) => {
      const unlocked = (p.unlockedSkills || []).includes(sk.id);
      return `
        <div class="card-item">
          <div style="display:flex; align-items:center; gap:12px;">
            <div class="skill-icon-wrap">
              <canvas id="skTabSprite_${idx}" width="36" height="36"></canvas>
            </div>
            <div>
              <strong style="font-size:13px;">${sk.name}</strong> <span class="arch-tag">${sk.type === 'active' ? 'Active (' + formatKeyCode(keybinds.secondarySkill) + ')' : 'Passive'}</span>
              <div class="stat-line">${sk.desc}</div>
            </div>
          </div>
          <div>
            ${unlocked
              ? '<span style="color:#6fd199; font-size:12px; font-weight:700;">Unlocked</span>'
              : `<button ${availSp <= 0 ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : 'class="active"'} data-skid="${sk.id}">Unlock (1 SP)</button>`
            }
          </div>
        </div>
      `;
    }).join('')}
  `;

  list.forEach((sk, idx) => {
    drawSkillSprite(document.getElementById(`skTabSprite_${idx}`), sk.art);
  });

  pane.querySelectorAll('button[data-skid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.skid;
      const curSp = Math.max(0, (p.skillPoints || 0) - (p.unlockedSkills?.length || 0));
      if (curSp <= 0 || p.unlockedSkills.includes(id)) return;
      p.unlockedSkills.push(id);
      updateBadges();
      rebuildBottomHotbar();
      renderSkillsPane();
    });
  });
}

function renderKeybindsPane() {
  const pane = document.getElementById('utab-keybinds');
  pane.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px; flex-wrap:wrap;">
      <span style="font-size:12px; color:#9aa2ae;">Click any key button and press a key (or Esc to clear/use Mouse look). To look with A/D: clear Strafe Left/Right with Esc and bind Look Left = A, Look Right = D.</span>
      <button id="resetKeybindsBtn">Reset Defaults</button>
    </div>
    ${Object.keys(KEYBIND_LABELS).map(action => {
      const val = keybinds[action];
      const disp = listeningBindKey === action
        ? 'Press Key...'
        : (val ? formatKeyCode(val) : ((action === 'lookLeft' || action === 'lookRight') ? 'Mouse Look' : 'Unbound'));
      return `
      <div class="keybind-row">
        <span>${KEYBIND_LABELS[action]}</span>
        <button class="key-cap ${listeningBindKey === action ? 'listening' : ''}" data-bind="${action}">
          ${disp}
        </button>
      </div>
    `;
    }).join('')}
  `;

  document.getElementById('resetKeybindsBtn').addEventListener('click', () => {
    keybinds = { ...DEFAULT_KEYBINDS };
    refreshKeybindLabels();
    rebuildBottomHotbar();
    renderKeybindsPane();
  });

  pane.querySelectorAll('button[data-bind]').forEach(btn => {
    btn.addEventListener('click', () => {
      listeningBindKey = btn.dataset.bind;
      renderKeybindsPane();
    });
  });
}

function logoutFromAccountSnapshot() {
  if (!currentAccountName) {
    if (typeof openOnboardingAccountStep === 'function') {
      openOnboardingAccountStep('');
    }
    return;
  }
  const loggingOutName = currentAccountName;
  if (creatures && creatures[0]) {
    creatures[0].ownerAccount = loggingOutName;
    if (creatures[0].inDen && creatures[0].activeDen) {
      creatures[0].x = creatures[0].activeDen.x;
      creatures[0].y = creatures[0].activeDen.y;
      creatures[0].activeDenId = creatures[0].activeDen.id;
    }
  }
  saveWorldDensToStorage();
  saveAccountSession(true);
  currentAccountName = null;
  clearMovementInputs();
  closeUnifiedMenu();
  if (typeof openOnboardingAccountStep === 'function') {
    openOnboardingAccountStep('');
  }
  showBanner(`Saved snapshot for "${loggingOutName}" and logged out. Pick an account to continue.`, '#6fd199', 6000);
}

let accountGroupEnabled = false;
let accountGroupSelectedIds = [];
let connectedGroupMemberIds = [];
let connectedGroupMemberNames = [];
let latestOnlineRemotePlayers = [];

function normalizePlayerKey(name) {
  return String(name || '').trim().toLowerCase();
}

function filterActiveLiveRemotes(list, localP) {
  const localId = localP ? String(localP.id) : null;
  const localNameKey = normalizePlayerKey(currentAccountName || localP?.name || '');
  const now = Date.now();

  const raw = (Array.isArray(list) ? list : []).filter(rc => {
    if (!rc || rc.pausedOffline) return false;
    const rcId = String(rc.id);
    const rcNameKey = normalizePlayerKey(rc.name);
    if (localId && rcId === localId && rcNameKey === localNameKey) return false;
    if (rc.updatedAt && (now - Number(rc.updatedAt) > 15000)) return false;
    if (rcNameKey === 'guest' && Math.round(rc.x || 0) === 6000 && Math.round(rc.y || 0) === 6000 && !rc.groupEnabled) return false;
    return true;
  });

  const byKey = new Map();
  for (const rc of raw) {
    const k = String(rc.id) + '::' + (normalizePlayerKey(rc.name) || 'player');
    const prev = byKey.get(k);
    if (!prev || (Number(rc.updatedAt || 0) >= Number(prev.updatedAt || 0))) {
      byKey.set(k, rc);
    }
  }
  return Array.from(byKey.values());
}

function syncMultiplayerGroupStateFromServer(msgRemoteCreatures) {
  const localP = creatures[0];
  const localId = localP ? String(localP.id) : null;
  const activeRemotes = filterActiveLiveRemotes(msgRemoteCreatures, localP);

  latestOnlineRemotePlayers = activeRemotes;

  const myServerEntry = (Array.isArray(msgRemoteCreatures) ? msgRemoteCreatures : [])
    .find(rc => rc && !rc.pausedOffline && String(rc.id) === localId);

  if (myServerEntry && Array.isArray(myServerEntry.groupMemberIds) && myServerEntry.groupMemberIds.length > 0) {
    connectedGroupMemberIds = myServerEntry.groupMemberIds.map(String);
    connectedGroupMemberNames = Array.isArray(myServerEntry.groupMemberNames) ? myServerEntry.groupMemberNames : [];
    playerGroupId = myServerEntry.groupId || 'GROUP-LIVE';
  } else if (accountGroupEnabled) {
    const selSet = new Set((accountGroupSelectedIds || []).map(String));
    const mutual = activeRemotes.filter(rp => rp.groupEnabled && (selSet.has(String(rp.id)) || (Array.isArray(rp.groupSelectedIds) && localId && rp.groupSelectedIds.map(String).includes(localId))));
    connectedGroupMemberIds = mutual.map(rp => String(rp.id));
    connectedGroupMemberNames = mutual.map(rp => rp.name || 'Player');
    playerGroupId = mutual.length > 0 ? 'GROUP-LIVE' : null;
  } else {
    connectedGroupMemberIds = [];
    connectedGroupMemberNames = [];
    playerGroupId = null;
  }
}

let accountPaneDocDelegationBound = false;

function handleAccountPaneAction(targetEl) {
  if (!targetEl || typeof targetEl.closest !== 'function') return false;

  const signInBtn = targetEl.closest('#accSignInBtn');
  if (signInBtn) {
    const inp = document.getElementById('accNameInput');
    const val = inp ? inp.value : '';
    loginToLiveAccount(val);
    return true;
  }

  const logOffBtn = targetEl.closest('#accLogOffBtn');
  if (logOffBtn) {
    logoutFromAccountSnapshot();
    return true;
  }

  const quickBtn = targetEl.closest('.acc-quick-btn');
  if (quickBtn) {
    const encoded = quickBtn.getAttribute('data-acc') || '';
    const accName = decodeURIComponent(encoded);
    if (accName) {
      loginToLiveAccount(accName);
    }
    return true;
  }

  const toggleTarget = targetEl.closest('#accountGroupToggleBtn');
  if (toggleTarget) {
    accountGroupEnabled = !accountGroupEnabled;
    if (!accountGroupEnabled) {
      accountGroupSelectedIds = [];
      connectedGroupMemberIds = [];
      connectedGroupMemberNames = [];
      playerGroupId = null;
      showBanner('Turned Group OFF.', '#e6c24d', 2500);
    } else {
      showBanner('Turned Group ON — click a player on the list to highlight them.', '#6fd199', 3000);
    }
    if (typeof liveSyncAccum !== 'undefined') liveSyncAccum = 999;
    if (typeof sendLivePlayerTick === 'function') {
      try { sendLivePlayerTick(0.1); } catch {}
    }
    renderAccountPane();
    return true;
  }

  const rowTarget = targetEl.closest('[data-group-player-id]');
  if (rowTarget) {
    if (!accountGroupEnabled) {
      showBanner('Turn Group ON first before highlighting players.', '#e6c24d', 2500);
      return true;
    }
    const targetId = String(rowTarget.getAttribute('data-group-player-id') || '');
    if (!targetId) return true;
    const idx = accountGroupSelectedIds.indexOf(targetId);
    if (idx === -1) {
      accountGroupSelectedIds.push(targetId);
    } else {
      accountGroupSelectedIds.splice(idx, 1);
    }
    if (typeof liveSyncAccum !== 'undefined') liveSyncAccum = 999;
    if (typeof sendLivePlayerTick === 'function') {
      try { sendLivePlayerTick(0.1); } catch {}
    }
    renderAccountPane();
    return true;
  }

  return false;
}

function ensureAccountPaneDocumentDelegation() {
  if (accountPaneDocDelegationBound) return;
  accountPaneDocDelegationBound = true;

  document.addEventListener('click', (e) => {
    const pane = document.getElementById('utab-account');
    if (!pane || !pane.contains(e.target)) return;
    if (handleAccountPaneAction(e.target)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
}

function bindDirectAccountPaneListeners(pane) {
  if (!pane) return;
  const controls = pane.querySelectorAll('#accSignInBtn, #accLogOffBtn, .acc-quick-btn, #accountGroupToggleBtn, [data-group-player-id]');
  controls.forEach((el) => {
    el.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleAccountPaneAction(el);
    };
  });
}

function renderAccountPane() {
  ensureAccountPaneDocumentDelegation();
  const pane = document.getElementById('utab-account');
  if (!pane) return;

  const activeInput = document.getElementById('accNameInput');
  const preserveTypedInput = (activeInput && document.activeElement === activeInput) ? activeInput.value : null;

  const store = getAccountsStore();
  const names = Object.keys(store);
  const localP = creatures[0];
  const localId = localP ? String(localP.id) : '';
  const selectedSet = new Set(accountGroupSelectedIds.map(String));
  const connectedSet = new Set(connectedGroupMemberIds.map(String));

  const connectedNamesDisplay = connectedGroupMemberNames.length > 0
    ? connectedGroupMemberNames.map(n => `<span style="display:inline-block; padding:2px 8px; border-radius:999px; background:rgba(111,209,153,0.22); border:1px solid #6fd199; color:#9ef0c0; font-weight:700; font-size:11px; margin-right:6px;">${n}</span>`).join('')
    : '<span style="color:#8c94a0; font-size:11.5px;">No players connected in a group yet.</span>';

  const playerRowsHtml = latestOnlineRemotePlayers.length === 0
    ? '<div style="font-size:12px; color:#8c94a0; padding:8px 0;">No other online players detected on the live server right now.</div>'
    : latestOnlineRemotePlayers.map(rp => {
        const rpId = String(rp.id);
        const isConnected = connectedSet.has(rpId);
        const isHighlighted = isConnected || selectedSet.has(rpId);
        const themEnabled = Boolean(rp.groupEnabled);
        let statusText = accountGroupEnabled
          ? (isConnected ? 'Connected in Group' : (themEnabled ? 'Group ON — Click to pair' : 'Waiting for them to turn Group ON'))
          : 'Turn Group ON to select';
        let statusColor = isConnected ? '#6fd199' : (themEnabled ? '#e6c24d' : '#9aa2ae');

        return `
          <div data-group-player-id="${rpId}" onclick="handleAccountPaneAction(this)" style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:8px 10px; border-radius:6px; margin-bottom:6px; cursor:${accountGroupEnabled ? 'pointer' : 'default'}; background:${isConnected ? 'rgba(111,209,153,0.16)' : (isHighlighted ? 'rgba(230,194,77,0.14)' : '#1a1e26')}; border:1px solid ${isConnected ? '#6fd199' : (isHighlighted ? '#e6c24d' : 'rgba(255,255,255,0.10)')};">
            <div>
              <strong style="font-size:12.5px; color:${isHighlighted ? '#ffffff' : '#d8dde6'};">${rp.name || 'Player'}</strong>
              <span class="arch-tag" style="margin-left:6px;">${rp.diet || 'omnivore'}</span>
              <div class="stat-line">Pos: (${Math.round(rp.x || 0)}, ${Math.round(rp.y || 0)}) ${themEnabled ? '• Group: ON' : '• Group: OFF'}</div>
            </div>
            <span style="font-size:11px; font-weight:700; color:${statusColor}; text-align:right;">${statusText}</span>
          </div>
        `;
      }).join('');

  const inputValue = preserveTypedInput !== null ? preserveTypedInput : (currentAccountName || '');

  pane.innerHTML = `
    <div class="card-item" style="flex-direction:column; align-items:stretch;">
      <strong style="font-size:13px; color:#6fd199;">Live-World Account Persistence (${currentAccountName ? 'Signed in: ' + currentAccountName : 'Not Signed In'})</strong>
      <div class="stat-line">Logging out saves a snapshot of your creature, stats, and exact map position (including inside your den) so logging back in restores you there while other creatures respawn normally.</div>
      <div style="display:flex; gap:8px; margin-top:8px; flex-wrap:wrap;">
        <input type="text" id="accNameInput" placeholder="Enter player account name..." value="${inputValue.replace(/"/g, '&quot;')}" style="flex:1; min-width:180px; background:#15181e; color:#e6e8ec; border:1px solid rgba(255,255,255,0.2); border-radius:5px; padding:6px 10px; font-size:12px;">
        <button type="button" id="accSignInBtn" class="active" onclick="loginToLiveAccount(document.getElementById('accNameInput')?.value || '')">Sign In / Switch</button>
        ${currentAccountName ? '<button type="button" id="accLogOffBtn" style="border-color:#e6a23c; color:#f2d06b;" onclick="logoutFromAccountSnapshot()">Log Out (Save Snapshot)</button>' : ''}
      </div>
      ${names.length > 0 ? `<div style="margin-top:8px; font-size:11px; color:#9aa2ae;">Saved Accounts: ${names.map(n => `<button type="button" class="acc-quick-btn" data-acc="${encodeURIComponent(n)}" onclick="loginToLiveAccount(decodeURIComponent('${encodeURIComponent(n)}'))" style="margin:2px 4px 2px 0; padding:3px 7px; font-size:11px;">${n}</button>`).join('')}</div>` : ''}
    </div>

    <div class="card-item" style="flex-direction:column; align-items:stretch;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <div>
          <strong style="font-size:13px; color:#6fd199;">Multiplayer Group &amp; Player List</strong>
          <div class="stat-line">Toggle Group ON, click a player to highlight them, and have them turn Group ON to finish the connection.</div>
        </div>
        <button type="button" id="accountGroupToggleBtn" class="${accountGroupEnabled ? 'active' : ''}" onclick="handleAccountPaneAction(this)">
          ${accountGroupEnabled ? 'Group: ON' : 'Group: OFF'}
        </button>
      </div>

      <div style="margin-top:10px; padding:8px 10px; border-radius:6px; background:#151920; border:1px solid rgba(255,255,255,0.08);">
        <div style="font-size:11px; color:#9aa2ae; margin-bottom:4px;">Connected Group Members (Highlighted for All):</div>
        <div>${connectedNamesDisplay}</div>
      </div>

      <div style="margin-top:10px;">
        <div style="font-size:11px; color:#9aa2ae; margin-bottom:6px;">Online Players ${localId ? `(You: ${currentAccountName || localP?.name || 'Local'})` : ''}:</div>
        ${playerRowsHtml}
      </div>
    </div>
  `;
  bindDirectAccountPaneListeners(pane);
}

function renderNurseryPane(tab = nurseryTab) {
  nurseryTab = tab;
  updateBadges();
  document.getElementById('tabPersonalBtn').classList.toggle('active', tab === 'personal');
  document.getElementById('tabHerdBtn').classList.toggle('active', tab === 'herd');
  document.getElementById('tabPublicBtn').classList.toggle('active', tab === 'public');

  const list = document.getElementById('nurseryList');
  const desc = document.getElementById('nurseryDesc');
  list.innerHTML = '';

  if (tab === 'personal') {
    desc.textContent = `Your private cross-bred bloodlines. Left-click a creature in the world, press ${formatKeyCode(keybinds.emoteCourt)} (?) then ${formatKeyCode(keybinds.emoteAccept)} (✔️) to breed.`;
    if (personalNursery.length === 0) {
      list.innerHTML = `<div style="font-size:12px; color:#8c94a0; padding:12px 0;">No creatures in your Personal Nursery yet.</div>`;
    } else {
      personalNursery.forEach((child, idx) => {
        const card = document.createElement('div');
        card.className = 'card-item';
        card.innerHTML = `
          <div>
            <strong style="font-size:13px;">${child.name}</strong> <span class="arch-tag">${child.diet}</span>
            <div class="stat-line">Size: ${child.radius} | Speed: ${child.maxSpeed} | Stam: ${child.maxStamina} | Sight: ${child.visionRange}m | Hear: ${computeHearingRange(child)}m</div>
          </div>
          <button data-idx="${idx}">Play Build</button>
        `;
        card.querySelector('button').addEventListener('click', () => adoptNurseryCreature(child));
        list.appendChild(card);
      });
    }
  } else if (tab === 'herd') {
    desc.textContent = `Active AI Herd / Pack (${herdNursery.length}/${MAX_HERD_CAP} slots). Safely despawns when you log off and queues back in on login.`;
    if (herdNursery.length === 0) {
      list.innerHTML = `<div style="font-size:12px; color:#8c94a0; padding:12px 0;">No packmates in your AI Herd yet. Choose "Join AI Herd / Pack" after breeding.</div>`;
    } else {
      herdNursery.forEach((member, idx) => {
        const card = document.createElement('div');
        card.className = 'card-item';
        card.innerHTML = `
          <div>
            <strong style="font-size:13px;">${member.name}</strong> <span class="arch-tag">${member.diet}</span>
            <div class="stat-line">Size: ${member.radius} | Speed: ${member.maxSpeed} | Stam: ${member.maxStamina} | HP: ${member.maxHp}</div>
          </div>
          <div class="evo-btn-group">
            <button class="play-herd-btn">Play</button>
            <button class="retire-herd-btn">Retire</button>
          </div>
        `;
        card.querySelector('.play-herd-btn').addEventListener('click', () => adoptNurseryCreature(member));
        card.querySelector('.retire-herd-btn').addEventListener('click', () => {
          const removed = herdNursery.splice(idx, 1)[0];
          creatures = creatures.filter(c => c.isPlayer || !c.isHerdMember || c.name !== removed.name);
          showBanner(`Retired ${removed.name} from your herd.`);
          renderNurseryPane('herd');
        });
        list.appendChild(card);
      });
    }
  } else {
    desc.textContent = 'Community bloodlines shared by players for others to adopt and test in the world.';
    if (publicNursery.length === 0) {
      list.innerHTML = `<div style="font-size:12px; color:#8c94a0; padding:12px 0;">No creatures in the Public Nursery yet.</div>`;
    } else {
      publicNursery.forEach((child, idx) => {
        const card = document.createElement('div');
        card.className = 'card-item';
        card.innerHTML = `
          <div>
            <strong style="font-size:13px;">${child.name}</strong> <span class="arch-tag">${child.diet}</span>
            <div class="stat-line">Size: ${child.radius} | Speed: ${child.maxSpeed} | Stam: ${child.maxStamina} | Sight: ${child.visionRange}m | Hear: ${computeHearingRange(child)}m</div>
          </div>
          <button data-idx="${idx}">Play Build</button>
        `;
        card.querySelector('button').addEventListener('click', () => adoptNurseryCreature(child));
        list.appendChild(card);
      });
    }
  }
}

function setEvoTooltip(tr, focusDir = 'both') {
  const box = document.getElementById('evoTooltipBox');
  const incStyle = focusDir === 'inc' ? 'border: 1px solid #6fd199; background: rgba(111,209,153,0.12);' : '';
  const decStyle = focusDir === 'dec' ? 'border: 1px solid #e6a23c; background: rgba(230,162,60,0.12);' : '';
  box.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center;">
      <strong style="color:#6fd199;">${tr.label}</strong>
      <span style="font-size:11px; color:#b8c0cc;">Current: <b>${tr.val}</b></span>
    </div>
    <div style="color:#d0d5dd; font-size:11.5px; margin-top:3px;">${tr.summary}</div>
    <div class="tradeoff-grid">
      <div class="tradeoff-col" style="${decStyle}">
        <b style="color:#e6a23c;">-1 Direction:</b><br>${tr.decDesc}
      </div>
      <div class="tradeoff-col" style="${incStyle}">
        <b style="color:#6fd199;">+1 Direction:</b><br>${tr.incDesc}
      </div>
    </div>
  `;
}

function getHillClimbMultiplier(c) {
  if (!c || c.inDen) return 1.0;
  if (typeof getEffectiveBiomeAt === 'function' && getEffectiveBiomeAt(c.x, c.y) === 2) return 1.0;
  const elev = Math.max(-4, Math.min(4, getElevationAt(c.x, c.y)));
  if (elev <= 0) return 1.0;
  const penalty = elev * 0.20;
  const sureFootBonus = (c.sureFootedLevel || 0) * 0.15;
  return Math.max(0.10, Math.min(1.0, 1.0 - penalty + sureFootBonus));
}

function renderUpgradeList() {
  const list = document.getElementById('upgradeList');
  const p = creatures[0];
  if (!p) return;
  p.maxSpeed = computeEffectiveMaxSpeed(p);
  p.turnRate = computeEffectiveTurnRate(p);
  p.hearingRange = computeHearingRange(p);
  p.visionAngle = computeVisionAngleFromRange(p.visionRange);
  ensureCustomLook(p);
  updateBadges();
  list.innerHTML = '';

  const degCone = Math.round((p.visionAngle * 180) / Math.PI);
  const armorSlots = getUnlockedArmorSlotCount(p);
  const sureLv = p.sureFootedLevel || 0;

  const traits = [
    {
      label: 'Body Mass & Max HP',
      val: `${p.radius} rad / ${p.maxHp} HP`,
      summary: 'Increases HP & knockback mass, adds thicker body lines and HP bar chevrons, but slows movement.',
      incDesc: '+2 Size & +18 Max HP, adds +1 HP chevron & thicker stroke, but lowers speed until Speed is upgraded.',
      decDesc: '-2 Size & -18 Max HP; lightens your frame and fits smaller Tall Brush cover.',
      canInc: p.radius < 56,
      canDec: p.radius > 12,
      inc: () => {
        p.radius = Math.min(56, p.radius + 2);
        p.maxHp += 18;
        p.hp = Math.min(p.maxHp, p.hp + 18);
        p.maxSpeed = computeEffectiveMaxSpeed(p);
        p.turnRate = computeEffectiveTurnRate(p);
      },
      dec: () => {
        p.radius = Math.max(12, p.radius - 2);
        p.maxHp = Math.max(40, p.maxHp - 18);
        p.hp = Math.min(p.maxHp, p.hp);
        p.maxSpeed = computeEffectiveMaxSpeed(p);
        p.turnRate = computeEffectiveTurnRate(p);
      }
    },
    {
      label: 'Movement Speed',
      val: `${p.maxSpeed} u/s (Turn ${p.turnRate})`,
      summary: 'Adds speed after hill penalties are applied while slightly narrowing turn rate.',
      incDesc: '+9 stride speed (added after uphill penalties), but slightly reduces turning agility.',
      decDesc: '-9 stride speed, but slightly improves turning agility.',
      canInc: (p.speedBoost || 0) < 45,
      canDec: (p.speedBoost || 0) > -36,
      inc: () => {
        p.speedBoost = (p.speedBoost || 0) + 9;
        p.maxTurnRate = Math.max(2.0, Number(((p.maxTurnRate || 2.6) - 0.05).toFixed(2)));
        p.maxSpeed = computeEffectiveMaxSpeed(p);
        p.turnRate = computeEffectiveTurnRate(p);
      },
      dec: () => {
        p.speedBoost = (p.speedBoost || 0) - 9;
        p.maxTurnRate = Math.min(3.1, Number(((p.maxTurnRate || 2.6) + 0.05).toFixed(2)));
        p.maxSpeed = computeEffectiveMaxSpeed(p);
        p.turnRate = computeEffectiveTurnRate(p);
      }
    },
    {
      label: 'Sure-Footed (Hill Climb)',
      val: `Lv ${sureLv}/5 (+${sureLv * 15}% uphill, capped at 100%)`,
      summary: 'Hills lose 20% speed per level above 0 (before Speed evolution); Sure-Footed restores +15% per rank up to 100%.',
      incDesc: `+15% uphill speed recovery (now +${Math.min(5, sureLv + 1) * 15}%), capped so uphill never exceeds normal speed.`,
      decDesc: `-15% uphill speed recovery (now +${Math.max(0, sureLv - 1) * 15}%).`,
      canInc: sureLv < 5,
      canDec: sureLv > 0,
      inc: () => {
        p.sureFootedLevel = Math.min(5, sureLv + 1);
      },
      dec: () => {
        p.sureFootedLevel = Math.max(0, sureLv - 1);
      }
    },
    {
      label: 'Stamina & Hydration Pool',
      val: `${Math.round(p.maxStamina)} Stam / ${Math.round(p.maxWater)} H2O`,
      summary: 'Expands sprint, strike, and dig stamina alongside water reserves and stamina chevrons.',
      incDesc: '+14 Max Stamina & +10 Max Water for longer runs, strikes, and den digging.',
      decDesc: '-14 Max Stamina & -10 Max Water; frees points for other survival traits.',
      canInc: p.maxStamina < 220,
      canDec: p.maxStamina > 65,
      inc: () => {
        p.maxStamina += 14;
        p.stamina = Math.min(p.maxStamina, p.stamina + 14);
        p.maxWater = (p.maxWater || 100) + 10;
        p.water = Math.min(p.maxWater, (p.water || 100) + 10);
      },
      dec: () => {
        p.maxStamina = Math.max(65, p.maxStamina - 14);
        p.stamina = Math.min(p.maxStamina, p.stamina);
        p.maxWater = Math.max(60, (p.maxWater || 100) - 10);
        p.water = Math.min(p.maxWater, p.water || 0);
      }
    },
    {
      label: 'Aquatic Adaptation',
      val: `${Math.round((p.aquatic || 0) * 100)}% (Water ${Math.round(getAquaticWaterSpeedMult(p.aquatic) * 100)}% / Land ${Math.round(getAquaticLandSpeedMult(p.aquatic) * 100)}%)`,
      summary: 'Improves river speed, water stealth, and unlocks customizable side fins in Appearance.',
      incDesc: '+15% Aquatic adaptation for faster swimming and unlocks/expands fin pairs in Appearance.',
      decDesc: '-15% Aquatic adaptation; restores land speed while lowering swim speed.',
      canInc: (p.aquatic || 0) < 1.0,
      canDec: (p.aquatic || 0) > 0.05,
      inc: () => {
        p.aquatic = Number(Math.min(1.0, (p.aquatic || 0) + 0.15).toFixed(2));
        syncFinSlotsWithAquatic(p);
      },
      dec: () => {
        p.aquatic = Number(Math.max(0.05, (p.aquatic || 0) - 0.15).toFixed(2));
        syncFinSlotsWithAquatic(p);
      }
    },
    {
      label: 'Modular Carapace Armor',
      val: `${Math.round((p.rearArmor || 0) * 100)}% Deflect (${armorSlots} piece${armorSlots === 1 ? '' : 's'})`,
      summary: 'Unlocks placeable armor shapes in Appearance that deflect hits from their placed direction.',
      incDesc: '+12% Deflection & unlocks another customizable armor piece in Appearance; adds turn drag.',
      decDesc: '-12% Deflection & removes 1 armor piece; improves turn agility.',
      canInc: (p.rearArmor || 0) < 0.72,
      canDec: (p.rearArmor || 0) > 0,
      inc: () => {
        p.rearArmor = Number(Math.min(0.72, (p.rearArmor || 0) + 0.12).toFixed(2));
        p.turnRate = computeEffectiveTurnRate(p);
        syncArmorSlotsWithLevel(p);
      },
      dec: () => {
        p.rearArmor = Number(Math.max(0, (p.rearArmor || 0) - 0.12).toFixed(2));
        p.turnRate = computeEffectiveTurnRate(p);
        syncArmorSlotsWithLevel(p);
      }
    },
    {
      label: 'Vision & Senses',
      val: `${p.visionRange}m / ${degCone}° cone (Hear ${p.hearingRange}m)`,
      summary: 'Longer sight narrows cone angle and hearing range; wider cone boosts awareness.',
      incDesc: '+35m Vision range, but narrows cone angle and hearing range.',
      decDesc: '-35m Vision range, widening cone angle and hearing range.',
      canInc: p.visionRange < 620,
      canDec: p.visionRange > 240,
      inc: () => {
        p.visionRange = Math.min(620, p.visionRange + 35);
        p.visionAngle = computeVisionAngleFromRange(p.visionRange);
        p.hearingRange = computeHearingRange(p);
      },
      dec: () => {
        p.visionRange = Math.max(240, p.visionRange - 35);
        p.visionAngle = computeVisionAngleFromRange(p.visionRange);
        p.hearingRange = computeHearingRange(p);
      }
    },
    {
      label: 'Earth Movers (Dig & Ramp)',
      val: `Lv ${p.earthMoversLevel || 0}/3 (${getEarthMoverRoundsRequired(p.earthMoversLevel) === Infinity ? 'Locked' : getEarthMoverRoundsRequired(p.earthMoversLevel) + ' Stam Round(s)'})`,
      summary: 'Lowers tile by 1 level and raises tile behind you as a ramp; +15% hunger/thirst drain per stamina bar used.',
      incDesc: '+1 Earth Movers rank (fewer full stamina rounds needed: 3 → 2 → 1, reducing extra food/water drain).',
      decDesc: '-1 Earth Movers rank.',
      canInc: (p.earthMoversLevel || 0) < 3,
      canDec: (p.earthMoversLevel || 0) > 0,
      inc: () => {
        p.earthMoversLevel = Math.min(3, (p.earthMoversLevel || 0) + 1);
        rebuildBottomHotbar();
      },
      dec: () => {
        p.earthMoversLevel = Math.max(0, (p.earthMoversLevel || 0) - 1);
        p.earthMoversStaminaSpent = 0;
        rebuildBottomHotbar();
      }
    },
    {
      label: 'Metabolic Efficiency',
      val: `${Math.round((p.efficiency || 1.0) * 100)}%`,
      summary: 'Reduces passive hunger and thirst drain over time and adds Water bar chevrons.',
      incDesc: '+10% Metabolic efficiency for slower hunger and water loss.',
      decDesc: '-10% Metabolic efficiency; faster hunger and water drain.',
      canInc: (p.efficiency || 1.0) < 1.6,
      canDec: (p.efficiency || 1.0) > 0.6,
      inc: () => {
        p.efficiency = Number(Math.min(1.6, (p.efficiency || 1.0) + 0.1).toFixed(2));
      },
      dec: () => {
        p.efficiency = Number(Math.max(0.6, (p.efficiency || 1.0) - 0.1).toFixed(2));
      }
    }
  ];

  const caveStalkerPerk = {
    label: 'Cave Stalker (Single-Rank Perk)',
    val: p.caveStalker ? 'Active (Invisible on -4 to higher ground, +25% sight cone on -4)' : 'Not Unlocked',
    summary: 'Passive canyon ambush trait: invisible on -4 tiles to creatures ≥1 level higher, and widens your sight cone by +25% on -4 tiles.',
    incDesc: 'Unlock Cave Stalker for 1 Evolution Point (can be removed later for a full 1-point refund).',
    decDesc: 'Remove Cave Stalker and refund +1 Evolution Point back to your pool.'
  };

  const caveCard = document.createElement('div');
  caveCard.className = 'card-item';
  caveCard.innerHTML = `
    <div>
      <strong style="font-size:13px;">${caveStalkerPerk.label}</strong>
      <div class="stat-line">${caveStalkerPerk.val} — ${caveStalkerPerk.summary}</div>
    </div>
    <div class="evo-btn-group">
      ${p.caveStalker
        ? '<button id="removeCaveStalkerBtn" style="border-color:#e6a23c; color:#f2d06b;">Remove (+1 Pt Refund)</button>'
        : `<button id="unlockCaveStalkerBtn" class="${upgradePoints > 0 ? 'active' : ''}" ${upgradePoints <= 0 ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''}>Unlock (1 Pt)</button>`
      }
    </div>
  `;
  caveCard.addEventListener('mouseenter', () => setEvoTooltip(caveStalkerPerk, p.caveStalker ? 'dec' : 'inc'));
  const unlockCaveBtn = caveCard.querySelector('#unlockCaveStalkerBtn');
  if (unlockCaveBtn) {
    unlockCaveBtn.addEventListener('click', () => {
      if (upgradePoints <= 0 || p.caveStalker) return;
      p.caveStalker = true;
      upgradePoints--;
      updateBadges();
      renderUpgradeList();
      setEvoTooltip(caveStalkerPerk, 'dec');
    });
  }
  const removeCaveBtn = caveCard.querySelector('#removeCaveStalkerBtn');
  if (removeCaveBtn) {
    removeCaveBtn.addEventListener('click', () => {
      if (!p.caveStalker) return;
      p.caveStalker = false;
      upgradePoints++;
      updateBadges();
      renderUpgradeList();
      setEvoTooltip(caveStalkerPerk, 'inc');
    });
  }
  list.appendChild(caveCard);

  traits.forEach(tr => {
    const card = document.createElement('div');
    card.className = 'card-item';
    card.innerHTML = `
      <div>
        <strong style="font-size:13px;">${tr.label}</strong>
        <div class="stat-line">${tr.val} — ${tr.summary}</div>
      </div>
      <div class="evo-btn-group">
        <button class="dec-btn" ${upgradePoints <= 0 || !tr.canDec ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''}>-1</button>
        <button class="inc-btn ${upgradePoints > 0 && tr.canInc ? 'active' : ''}" ${upgradePoints <= 0 || !tr.canInc ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''}>+1</button>
      </div>
    `;
    card.addEventListener('mouseenter', () => setEvoTooltip(tr, 'both'));
    const decBtn = card.querySelector('.dec-btn');
    const incBtn = card.querySelector('.inc-btn');
    decBtn.addEventListener('mouseenter', (e) => { e.stopPropagation(); setEvoTooltip(tr, 'dec'); });
    incBtn.addEventListener('mouseenter', (e) => { e.stopPropagation(); setEvoTooltip(tr, 'inc'); });

    decBtn.addEventListener('click', () => {
      if (upgradePoints <= 0 || !tr.canDec) return;
      tr.dec();
      upgradePoints--;
      updateBadges();
      renderUpgradeList();
      setEvoTooltip(tr, 'dec');
    });

    incBtn.addEventListener('click', () => {
      if (upgradePoints <= 0 || !tr.canInc) return;
      tr.inc();
      upgradePoints--;
      updateBadges();
      renderUpgradeList();
      setEvoTooltip(tr, 'inc');
    });

    list.appendChild(card);
  });
}

function setMode(nextMode) {
  mode = nextMode;
  const isPlay = mode === 'play';
  modeBtn.textContent = isPlay ? 'BACK TO MAP EDITOR' : 'SWITCH TO TEST PLAY';
  modeBtn.classList.toggle('active', isPlay);

  palette.style.display = isPlay ? 'none' : 'flex';
  editorFilePanel.style.display = isPlay ? 'none' : 'flex';
  playActionsPanel.style.display = isPlay ? 'flex' : 'none';
  viewToggleBtn.style.display = isPlay ? 'inline-block' : 'none';
  mapToggleBtn.style.display = isPlay ? 'inline-block' : 'none';
  unifiedMenuBtn.style.display = isPlay ? 'inline-block' : 'none';
  document.getElementById('xpHudBadge').style.display = isPlay ? 'inline-block' : 'none';
  hint.textContent = isPlay
    ? `Look: Mouse | Move: ${formatKeyCode(keybinds.moveUp)}/${formatKeyCode(keybinds.moveLeft)}/${formatKeyCode(keybinds.moveDown)}/${formatKeyCode(keybinds.moveRight)} | Sneak: ${formatKeyCode(keybinds.sneak)} | Strike: ${formatKeyCode(keybinds.primaryAttack)} | Menu: ${formatKeyCode(keybinds.openMenu)}`
    : 'Left-Click: Paint / Place | Right-Click Drag: Pan Camera | Scroll Wheel: Zoom';

  if (isPlay) {
    try {
      populateEcosystem();
    } catch (err) {
      console.error('Error entering play mode:', err);
      if (!Array.isArray(creatures) || creatures.length === 0) {
        const sx = mapData?.spawn?.x ?? 6000;
        const sy = mapData?.spawn?.y ?? 6000;
        creatures = [createCreatureFromArch('omnivore_land', sx, sy, true)];
      }
      showBanner('Entered play mode with fallback creature—check console for details.', '#e6a23c', 10000);
    }
  } else {
    showWorldMap = false;
    ceremonyState.active = false;
    ceremonyState.timer = 0;
    document.getElementById('ceremonyCenterBanner').style.display = 'none';
    closeUnifiedMenu();
    helpDropdown.style.display = 'none';
    document.getElementById('skillHotbar').style.display = 'none';
    document.getElementById('omniDietBar').style.display = 'none';
  }
}

modeBtn.addEventListener('click', () => setMode(mode === 'edit' ? 'play' : 'edit'));

viewToggleBtn.addEventListener('click', () => {
  view3D = !view3D;
  viewToggleBtn.textContent = view3D ? 'View: 2.5D Cam' : 'View: 2D Top';
});

mapToggleBtn.addEventListener('click', () => {
  if (mode !== 'play' || playerDeathTimer > 0) return;
  showWorldMap = !showWorldMap;
  if (showWorldMap) resetWorldMapView();
  clearMovementInputs();
});

unifiedMenuBtn.addEventListener('click', () => {
  if (mode !== 'play') return;
  if (document.getElementById('unifiedMenuModal').style.display === 'flex') closeUnifiedMenu();
  else openUnifiedMenu(activeUnifiedTab);
});

document.getElementById('closeUnifiedMenuBtn').addEventListener('click', closeUnifiedMenu);
document.querySelectorAll('.menu-tab-btn').forEach(btn => {
  btn.addEventListener('click', () => switchUnifiedTab(btn.dataset.utab));
});

document.getElementById('tabPersonalBtn').addEventListener('click', () => renderNurseryPane('personal'));
document.getElementById('tabHerdBtn').addEventListener('click', () => renderNurseryPane('herd'));
document.getElementById('tabPublicBtn').addEventListener('click', () => renderNurseryPane('public'));

document.getElementById('sneakBtn').addEventListener('click', (e) => { e.currentTarget.blur(); toggleSneak(); });
document.getElementById('bedBtn').addEventListener('click', (e) => { e.currentTarget.blur(); toggleRestBed(); });
document.getElementById('denBtn').addEventListener('click', (e) => { e.currentTarget.blur(); interactPermanentDen(); });
document.getElementById('timeScaleBtn').addEventListener('click', (e) => {
  e.currentTarget.blur();
  clockSpeedMult = 1;
  e.target.textContent = `Clock: 1x`;
});

document.getElementById('helpBtn').addEventListener('click', () => {
  helpDropdown.style.display = helpDropdown.style.display === 'flex' ? 'none' : 'flex';
});
document.getElementById('closeHelpBtn').addEventListener('click', () => {
  helpDropdown.style.display = 'none';
});

brushSlider.addEventListener('input', () => {
  brushSize = Number(brushSlider.value);
  sizeVal.textContent = brushSize;
});

document.querySelectorAll('.tool-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeTool = btn.dataset.tool;
  });
});

document.getElementById('clearBtn').addEventListener('click', () => {
  initStarterTerrain();
  cam = { x: mapData.spawn.x, y: mapData.spawn.y, zoom: 0.45 };
  showBanner('Reset map to starter continental layout.');
});

const randomRotBtn = document.getElementById('randomRotBtn');
if (randomRotBtn) {
  randomRotBtn.addEventListener('click', () => {
    randomRotationEnabled = !randomRotationEnabled;
    randomRotBtn.classList.toggle('active', randomRotationEnabled);
    randomRotBtn.textContent = randomRotationEnabled ? 'Random Rot: ON' : 'Random Rot: OFF';
  });
}

let activeMapFileHandle = null;
let activeMapFileName = 'ecosystem_map.json';

function parseAndApplyMapJson(rawText, labelName = 'map.json') {
  const parsed = JSON.parse(String(rawText || ''));
  const expectedCount = GRID_COLS * GRID_ROWS;
  if (!Array.isArray(parsed.tiles) || parsed.tiles.length !== expectedCount) {
    showBanner(`Invalid map file: expected ${GRID_COLS}x${GRID_ROWS} (${expectedCount}) hex tiles array.`, '#ff6b6b');
    return false;
  }
  mapData = {
    cols: parsed.cols || GRID_COLS,
    rows: parsed.rows || GRID_ROWS,
    tileSize: parsed.tileSize || TILE_SIZE,
    gridType: 'hex_pointy',
    tiles: parsed.tiles.slice(0, expectedCount),
    tileRotations: Array.isArray(parsed.tileRotations) && parsed.tileRotations.length === expectedCount
      ? parsed.tileRotations.slice(0, expectedCount).map(v => Number(v) || 0)
      : new Array(expectedCount).fill(0),
    elevation: Array.isArray(parsed.elevation) && parsed.elevation.length === expectedCount
      ? parsed.elevation.slice(0, expectedCount).map(v => Math.max(-4, Math.min(4, Number(v || 0))))
      : new Array(expectedCount).fill(0),
    obstacles: Array.isArray(parsed.obstacles) ? parsed.obstacles : [],
    spawn: parsed.spawn && typeof parsed.spawn.x === 'number' && typeof parsed.spawn.y === 'number'
      ? { x: parsed.spawn.x, y: parsed.spawn.y }
      : { x: 6000, y: 6000 },
    spawnPoints: Array.isArray(parsed.spawnPoints) && parsed.spawnPoints.length > 0
      ? parsed.spawnPoints
      : (parsed.spawn && typeof parsed.spawn.x === 'number' && typeof parsed.spawn.y === 'number'
          ? [{ x: parsed.spawn.x, y: parsed.spawn.y }]
          : [{ x: 6000, y: 6000 }]),
    ceremonyPin: parsed.ceremonyPin && typeof parsed.ceremonyPin.x === 'number' && typeof parsed.ceremonyPin.y === 'number'
      ? { x: parsed.ceremonyPin.x, y: parsed.ceremonyPin.y }
      : (parsed.spawn && typeof parsed.spawn.x === 'number' && typeof parsed.spawn.y === 'number'
          ? { x: parsed.spawn.x, y: parsed.spawn.y - 180 }
          : { x: 6000, y: 5820 })
  };
  ensureSpawnPointsArray();
  cam.x = mapData.spawn.x;
  cam.y = mapData.spawn.y;
  try {
    localStorage.setItem('evo_last_loaded_map_v1', JSON.stringify({
      name: labelName,
      mapData: mapData
    }));
  } catch {}
  showBanner(`Loaded map "${labelName}" (${mapData.obstacles.length} obstacles).`);
  return true;
}

function restoreLastLoadedMapOnStartup() {
  try {
    const raw = localStorage.getItem('evo_last_loaded_map_v1');
    if (!raw) return false;
    const saved = JSON.parse(raw);
    const mapObj = saved && saved.mapData ? saved.mapData : saved;
    if (!mapObj || !Array.isArray(mapObj.tiles)) return false;
    const expectedCount = GRID_COLS * GRID_ROWS;
    if (mapObj.tiles.length !== expectedCount) return false;
    mapData = {
      cols: mapObj.cols || GRID_COLS,
      rows: mapObj.rows || GRID_ROWS,
      tileSize: mapObj.tileSize || TILE_SIZE,
      gridType: 'hex_pointy',
      tiles: mapObj.tiles.slice(0, expectedCount),
      tileRotations: Array.isArray(mapObj.tileRotations) && mapObj.tileRotations.length === expectedCount
        ? mapObj.tileRotations.slice(0, expectedCount).map(v => Number(v) || 0)
        : new Array(expectedCount).fill(0),
      elevation: Array.isArray(mapObj.elevation) && mapObj.elevation.length === expectedCount
        ? mapObj.elevation.slice(0, expectedCount).map(v => Math.max(-4, Math.min(4, Number(v || 0))))
        : new Array(expectedCount).fill(0),
      obstacles: Array.isArray(mapObj.obstacles) ? mapObj.obstacles : [],
      spawn: mapObj.spawn && typeof mapObj.spawn.x === 'number' && typeof mapObj.spawn.y === 'number'
        ? { x: mapObj.spawn.x, y: mapObj.spawn.y }
        : { x: 6000, y: 6000 },
      spawnPoints: Array.isArray(mapObj.spawnPoints) && mapObj.spawnPoints.length > 0
        ? mapObj.spawnPoints
        : (mapObj.spawn && typeof mapObj.spawn.x === 'number' && typeof mapObj.spawn.y === 'number'
            ? [{ x: mapObj.spawn.x, y: mapObj.spawn.y }]
            : [{ x: 6000, y: 6000 }]),
      ceremonyPin: mapObj.ceremonyPin && typeof mapObj.ceremonyPin.x === 'number' && typeof mapObj.ceremonyPin.y === 'number'
        ? { x: mapObj.ceremonyPin.x, y: mapObj.ceremonyPin.y }
        : (mapObj.spawn && typeof mapObj.spawn.x === 'number' && typeof mapObj.spawn.y === 'number'
            ? { x: mapObj.spawn.x, y: mapObj.spawn.y - 180 }
            : { x: 6000, y: 5820 })
    };
    ensureSpawnPointsArray();
    cam.x = mapData.spawn.x;
    cam.y = mapData.spawn.y;
    const label = saved && saved.name ? saved.name : 'saved map';
    activeMapFileName = label;
    showBanner(`Auto-loaded "${label}" after refresh.`, '#6fd199', 4500);
    return true;
  } catch {
    return false;
  }
}

function downloadMapJson(filename) {
  const safeName = (filename || 'ecosystem_map.json').endsWith('.json')
    ? filename
    : `${filename}.json`;
  const jsonStr = JSON.stringify(mapData, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.click();
  URL.revokeObjectURL(url);
  activeMapFileName = safeName;
  showBanner(`Saved "${safeName}".`, '#6fd199', 3000);
}

async function saveMapOverwrite() {
  const jsonStr = JSON.stringify(mapData, null, 2);
  if (activeMapFileHandle && typeof activeMapFileHandle.createWritable === 'function') {
    try {
      const writable = await activeMapFileHandle.createWritable();
      await writable.write(jsonStr);
      await writable.close();
      showBanner(`Saved over "${activeMapFileName}".`, '#6fd199', 3000);
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  if (typeof window.showSaveFilePicker === 'function') {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: activeMapFileName || 'ecosystem_map.json',
        types: [{ description: 'JSON Map File', accept: { 'application/json': ['.json'] } }]
      });
      activeMapFileHandle = handle;
      activeMapFileName = handle.name || activeMapFileName || 'ecosystem_map.json';
      const writable = await handle.createWritable();
      await writable.write(jsonStr);
      await writable.close();
      showBanner(`Saved "${activeMapFileName}".`, '#6fd199', 3000);
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  downloadMapJson(activeMapFileName || 'ecosystem_map.json');
}

async function saveNewMapFile() {
  const jsonStr = JSON.stringify(mapData, null, 2);
  if (typeof window.showSaveFilePicker === 'function') {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: 'ecosystem_map_new.json',
        types: [{ description: 'JSON Map File', accept: { 'application/json': ['.json'] } }]
      });
      activeMapFileHandle = handle;
      activeMapFileName = handle.name || 'ecosystem_map_new.json';
      const writable = await handle.createWritable();
      await writable.write(jsonStr);
      await writable.close();
      showBanner(`Saved new map "${activeMapFileName}".`, '#6fd199', 3000);
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  const entered = window.prompt('Enter a name for the new map file:', 'ecosystem_map_new.json');
  if (entered === null) return;
  activeMapFileHandle = null;
  downloadMapJson(entered.trim() || 'ecosystem_map_new.json');
}

document.getElementById('exportBtn').addEventListener('click', () => {
  saveMapOverwrite();
});

const saveNewBtn = document.getElementById('saveNewBtn');
if (saveNewBtn) {
  saveNewBtn.addEventListener('click', () => {
    saveNewMapFile();
  });
}

document.getElementById('importBtn').addEventListener('click', async () => {
  if (typeof window.showOpenFilePicker === 'function') {
    try {
      const [handle] = await window.showOpenFilePicker({
        multiple: false,
        types: [{ description: 'JSON Map File', accept: { 'application/json': ['.json'] } }]
      });
      if (!handle) return;
      const file = await handle.getFile();
      const text = await file.text();
      if (parseAndApplyMapJson(text, file.name)) {
        activeMapFileHandle = handle;
        activeMapFileName = file.name || 'ecosystem_map.json';
      }
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  fileInput.click();
});

fileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      if (parseAndApplyMapJson(ev.target.result, file.name)) {
        activeMapFileHandle = null;
        activeMapFileName = file.name || 'ecosystem_map.json';
      }
    } catch {
      showBanner('Could not parse JSON map file.', '#ff6b6b');
    }
  };
  reader.readAsText(file);
  fileInput.value = '';
});


function ensurePredatorSpawnPointsArray() {
  if (!Array.isArray(mapData.predatorSpawnPoints)) {
    mapData.predatorSpawnPoints = [];
  }
}

function getPredatorSpawnPoint(wantsAquatic, slotIndex = null) {
  ensurePredatorSpawnPointsArray();
  const matching = mapData.predatorSpawnPoints.filter(pt => {
    if (!pt || typeof pt.x !== 'number' || typeof pt.y !== 'number') return false;
    const isPtAqua = typeof isSpawnPointAquatic === 'function'
      ? isSpawnPointAquatic(pt)
      : (typeof getEffectiveBiomeAt === 'function' && getEffectiveBiomeAt(pt.x, pt.y) === 2);
    return isPtAqua === Boolean(wantsAquatic);
  });

  if (matching.length > 0) {
    const idx = typeof slotIndex === 'number'
      ? ((slotIndex % matching.length) + matching.length) % matching.length
      : Math.floor(Math.random() * matching.length);
    const chosen = matching[idx];
    const spreadR = 45 + Math.random() * 110;
    const spreadA = Math.random() * Math.PI * 2;
    return {
      x: Math.max(90, Math.min(WORLD_W - 90, chosen.x + Math.cos(spreadA) * spreadR)),
      y: Math.max(90, Math.min(WORLD_H - 90, chosen.y + Math.sin(spreadA) * spreadR))
    };
  }

  // Fallback: if no dedicated predator spawn point of that class is placed yet,
  // pick a matching biome spot across the map so predators still spread out and match biome.
  if (typeof findBiomeSpot === 'function') {
    const prefBiome = wantsAquatic ? 2 : (Math.random() < 0.5 ? 0 : 1);
    return findBiomeSpot(prefBiome);
  }
  return getMatchedSpawnPoint(wantsAquatic, slotIndex);
}

function ensurePredatorSpawnToolButton() {
  const pal = document.getElementById('palette');
  if (!pal || document.getElementById('predSpawnToolBtn')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'predSpawnToolBtn';
  btn.className = 'tool-btn';
  btn.dataset.tool = 'predator_spawn';
  btn.textContent = 'Predator Spawn';
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeTool = 'predator_spawn';
  });
  pal.appendChild(btn);
}
ensurePredatorSpawnToolButton();

function applyEditorToolAt(wx, wy) {
  if (activeTool === 'spawn') {
    ensureSpawnPointsArray();
    const nx = Math.max(20, Math.min(WORLD_W - 20, wx));
    const ny = Math.max(20, Math.min(WORLD_H - 20, wy));
    mapData.spawnPoints.push({ x: nx, y: ny });
    if (!mapData.spawn) mapData.spawn = { x: nx, y: ny };
    return;
  }

  if (activeTool === 'predator_spawn') {
    ensurePredatorSpawnPointsArray();
    const nx = Math.max(20, Math.min(WORLD_W - 20, wx));
    const ny = Math.max(20, Math.min(WORLD_H - 20, wy));
    mapData.predatorSpawnPoints.push({ x: nx, y: ny });
    showBanner(`Added predator spawn (${mapData.predatorSpawnPoints.length} total).`, '#ff7b7b', 2200);
    return;
  }

  if (activeTool === 'ceremony_pin') {
    mapData.ceremonyPin = {
      x: Math.max(100, Math.min(WORLD_W - 100, wx)),
      y: Math.max(100, Math.min(WORLD_H - 100, wy))
    };
    return;
  }

  if (activeTool === 'rock' || activeTool === 'bush' || activeTool === 'grass_tree' || activeTool === 'jungle_tree') {
    const baseR = (activeTool === 'grass_tree' || activeTool === 'jungle_tree')
      ? (48 + brushSize * 14)
      : (25 + brushSize * 12);
    const tooClose = mapData.obstacles.some(o => Math.hypot(o.x - wx, o.y - wy) < (o.r + baseR) * 0.45);
    if (!tooClose) {
      mapData.obstacles.push({
        x: Math.max(60, Math.min(WORLD_W - 60, wx)),
        y: Math.max(60, Math.min(WORLD_H - 60, wy)),
        r: baseR,
        type: activeTool,
        rot: randomRotationEnabled ? Math.random() * Math.PI * 2 : 0
      });
    }
    return;
  }

  if (activeTool === 'erase_obs') {
    const eraseR = Math.max(40, (brushSize - 0.5) * TILE_SIZE);
    const beforeObs = mapData.obstacles.length;
    mapData.obstacles = mapData.obstacles.filter(o => Math.hypot(o.x - wx, o.y - wy) > eraseR + o.r * 0.5);
    ensureSpawnPointsArray();
    const keptSpawns = mapData.spawnPoints.filter(sp => Math.hypot(sp.x - wx, sp.y - wy) > eraseR + 24);
    if (keptSpawns.length < mapData.spawnPoints.length) {
      if (keptSpawns.length > 0) {
        mapData.spawnPoints = keptSpawns;
        mapData.spawn = { ...keptSpawns[0] };
        showBanner(`Erased spawn point (${mapData.spawnPoints.length} remaining).`, '#e6c24d', 2500);
      } else {
        mapData.spawnPoints = [{ x: mapData.spawn?.x ?? 6000, y: mapData.spawn?.y ?? 6000 }];
        showBanner('At least 1 spawn point must remain on the map.', '#ff8573', 2500);
      }
    }
    ensurePredatorSpawnPointsArray();
    const keptPredSpawns = mapData.predatorSpawnPoints.filter(sp => Math.hypot(sp.x - wx, sp.y - wy) > eraseR + 24);
    if (keptPredSpawns.length < mapData.predatorSpawnPoints.length) {
      mapData.predatorSpawnPoints = keptPredSpawns;
      showBanner(`Erased predator spawn (${mapData.predatorSpawnPoints.length} remaining).`, '#e6c24d', 2500);
    }
    return;
  }

  if (activeTool === 'raise_terrain' || activeTool === 'lower_terrain') {
    ensureElevationArray();
    const delta = activeTool === 'raise_terrain' ? 1 : -1;
    const { c: centerC, r: centerR } = worldToHex(wx, wy);
    const radHex = Math.max(0, brushSize - 1);
    const maxBrushDist = radHex * HEX_W + HEX_R * 0.45;
    for (let dr = -radHex - 1; dr <= radHex + 1; dr++) {
      for (let dc = -radHex - 1; dc <= radHex + 1; dc++) {
        const c = centerC + dc;
        const r = centerR + dr;
        if (c >= 0 && c < GRID_COLS && r >= 0 && r < GRID_ROWS) {
          const hc = getHexCenter(c, r);
          if (Math.hypot(hc.x - wx, hc.y - wy) > maxBrushDist) continue;
          const idx = r * GRID_COLS + c;
          if (paintedStrokeTiles.has(idx)) continue;
          paintedStrokeTiles.add(idx);
          const nextE = Math.max(-4, Math.min(4, Number(mapData.elevation[idx] || 0) + delta));
          mapData.elevation[idx] = nextE;
        }
      }
    }
    return;
  }

  const biomeIndex = activeTool === 'dirt' ? 4 : BIOME_NAMES.indexOf(activeTool);
  if (biomeIndex === -1) return;
  const { c: centerC, r: centerR } = worldToHex(wx, wy);
  const radHex = Math.max(0, brushSize - 1);
  const maxBrushDist = radHex * HEX_W + HEX_R * 0.45;

  for (let dr = -radHex - 1; dr <= radHex + 1; dr++) {
    for (let dc = -radHex - 1; dc <= radHex + 1; dc++) {
      const c = centerC + dc;
      const r = centerR + dr;
      if (c >= 0 && c < GRID_COLS && r >= 0 && r < GRID_ROWS) {
        const hc = getHexCenter(c, r);
        if (Math.hypot(hc.x - wx, hc.y - wy) > maxBrushDist) continue;
        const tIdx = r * GRID_COLS + c;
        mapData.tiles[tIdx] = biomeIndex;
        if (typeof ensureTileRotationsArray === 'function') ensureTileRotationsArray();
        if (Array.isArray(mapData.tileRotations)) {
          mapData.tileRotations[tIdx] = randomRotationEnabled ? Math.random() * Math.PI * 2 : 0;
        }
      }
    }
  }
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('mousemove', (e) => {
  mouseScreen.x = e.clientX;
  mouseScreen.y = e.clientY;

  if (mode === 'play' && showWorldMap && worldMapView.isDragging) {
    worldMapView.panX = worldMapView.origPanX + (e.clientX - worldMapView.dragStartX);
    worldMapView.panY = worldMapView.origPanY + (e.clientY - worldMapView.dragStartY);
    return;
  }

  if (mode === 'edit') {
    mouseWorld.x = cam.x + (mouseScreen.x - W / 2) / cam.zoom;
    mouseWorld.y = cam.y + (mouseScreen.y - H / 2) / cam.zoom;
    if (isPanning) {
      cam.x = Math.max(0, Math.min(WORLD_W, panStart.x - (e.clientX - panStart.mx) / cam.zoom));
      cam.y = Math.max(0, Math.min(WORLD_H, panStart.y - (e.clientY - panStart.my) / cam.zoom));
    } else if (isPainting) {
      applyEditorToolAt(mouseWorld.x, mouseWorld.y);
    }
    coordsEl.textContent = `X: ${Math.round(mouseWorld.x)}, Y: ${Math.round(mouseWorld.y)}`;
  } else if (mode === 'play') {
    const player = creatures[0];
    if (player) {
      const wp = screenToWorldPlay(mouseScreen.x, mouseScreen.y, player);
      mouseWorld = wp;
      if (!player.inDen && !player.isSleeping && playerDeathTimer <= 0 && !isUIOpen()) {
        playInput.targetAngle = Math.atan2(wp.y - player.y, wp.x - player.x);
      }
      coordsEl.textContent = `X: ${Math.round(player.x)}, Y: ${Math.round(player.y)}`;
    }
  }
});

canvas.addEventListener('mousedown', (e) => {
  if (mode === 'edit') {
    mouseWorld.x = cam.x + (e.clientX - W / 2) / cam.zoom;
    mouseWorld.y = cam.y + (e.clientY - H / 2) / cam.zoom;
    if (e.button === 2 || e.button === 1) {
      isPanning = true;
      panStart = { x: cam.x, y: cam.y, mx: e.clientX, my: e.clientY };
    } else if (e.button === 0) {
      applyEditorToolAt(mouseWorld.x, mouseWorld.y);
      if (activeTool !== 'spawn') {
        isPainting = true;
        paintedStrokeTiles.clear();
      }
    }
  } else if (mode === 'play' && showWorldMap) {
    if (e.button === 0 || e.button === 2 || e.button === 1) {
      worldMapView.isDragging = true;
      worldMapView.dragStartX = e.clientX;
      worldMapView.dragStartY = e.clientY;
      worldMapView.origPanX = worldMapView.panX;
      worldMapView.origPanY = worldMapView.panY;
    }
    return;
  } else if (mode === 'play' && e.button === 0) {
    const player = creatures[0];
    if (!player || playerDeathTimer > 0 || isUIOpen()) return;
    const wp = screenToWorldPlay(e.clientX, e.clientY, player);

    if (player.inDen) {
      const denR = player.activeDen?.r || Math.max(42, player.radius + 16);
      if (Math.hypot(wp.x - player.activeDen.x, wp.y - player.activeDen.y) > denR + 12) {
        exitDen(player, wp);
      }
      return;
    }

    const clickedDen = findClickedDen(wp, player);
    if (clickedDen && Math.hypot(player.x - clickedDen.x, player.y - clickedDen.y) <= (clickedDen.r || 50) + player.radius + 95) {
      enterDen(player, clickedDen);
      return;
    }

    const clickedCreature = findClickedCreature(wp, player);
    if (clickedCreature) {
      selectedTarget = clickedCreature;
      return;
    }

    selectedTarget = null;
    if (!player.isSleeping && (player.eatingTimer || 0) <= 0) {
      const foodInReach = findEdibleFoodInReach(player, player.radius + 32);
      if (foodInReach) {
        startFeeding(player, foodInReach);
      }
    }
  }
});

window.addEventListener('mouseup', () => {
  isPanning = false;
  isPainting = false;
  worldMapView.isDragging = false;
  paintedStrokeTiles.clear();
});

canvas.addEventListener('wheel', (e) => {
  if (mode === 'play' && showWorldMap) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.16 : 0.86;
    worldMapView.zoom = Math.max(0.65, Math.min(4.5, Number((worldMapView.zoom * factor).toFixed(3))));
    return;
  }
  if (mode !== 'edit') return;
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.12 : 0.89;
  cam.zoom = Math.max(0.14, Math.min(2.2, cam.zoom * factor));
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.code === 'Tab' || e.code === keybinds.sneak) {
    e.preventDefault();
  }

  if (listeningBindKey) {
    e.preventDefault();
    if (e.code === 'Escape') {
      keybinds[listeningBindKey] = '';
      refreshKeybindLabels();
      rebuildBottomHotbar();
    } else {
      keybinds[listeningBindKey] = e.code;
      refreshKeybindLabels();
      rebuildBottomHotbar();
    }
    listeningBindKey = null;
    renderKeybindsPane();
    return;
  }

  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  if (introCrawlActive) {
    if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
      e.preventDefault();
      dismissIntroCrawl();
    }
    return;
  }

  if (mode !== 'play') return;

  if (e.code === keybinds.openMenu) {
    e.preventDefault();
    if (document.getElementById('unifiedMenuModal').style.display === 'flex') closeUnifiedMenu();
    else openUnifiedMenu(activeUnifiedTab);
    return;
  }

  if (e.code === keybinds.openMap) {
    e.preventDefault();
    if (playerDeathTimer <= 0 && !isCeremonyActive()) {
      showWorldMap = !showWorldMap;
      clearMovementInputs();
    }
    return;
  }

  if (playerDeathTimer > 0 || isUIOpen()) return;

  if (e.code === keybinds.moveUp) { playInput.w = true; cancelEating(creatures[0]); }
  else if (e.code === keybinds.moveDown) { playInput.s = true; cancelEating(creatures[0]); }
  else if (keybinds.moveLeft && e.code === keybinds.moveLeft) { playInput.a = true; cancelEating(creatures[0]); }
  else if (keybinds.moveRight && e.code === keybinds.moveRight) { playInput.d = true; cancelEating(creatures[0]); }
  else if (keybinds.lookLeft && e.code === keybinds.lookLeft) { playInput.lookLeft = true; }
  else if (keybinds.lookRight && e.code === keybinds.lookRight) { playInput.lookRight = true; }
  else if (e.code === keybinds.sprint) {
    e.preventDefault();
    playInput.sprint = true;
    cancelEating(creatures[0]);
    if (sneakActive) {
      sneakActive = false;
      updateSneakBtn();
    }
  } else if (e.code === keybinds.sneak) {
    e.preventDefault();
    toggleSneak();
  } else if (e.code === keybinds.primaryAttack) {
    cancelEating(creatures[0]);
    triggerPrimaryStrike(creatures[0]);
  } else if (e.code === keybinds.secondarySkill) {
    cancelEating(creatures[0]);
    triggerSecondarySkill(creatures[0]);
  } else if (e.code === keybinds.emoteCourt) triggerEmote(creatures[0], '?');
  else if (e.code === keybinds.emoteAccept) triggerEmote(creatures[0], '✔️');
  else if (e.code === keybinds.emoteReject) triggerEmote(creatures[0], '✖️');
  else if (e.code === keybinds.toggle3D) {
    view3D = !view3D;
    viewToggleBtn.textContent = view3D ? 'View: 2.5D Cam' : 'View: 2D Top';
  } else if (e.code === keybinds.restBed) toggleRestBed();
  else if (e.code === keybinds.digDen) interactPermanentDen();
  else if (e.code === keybinds.digEarthMover) triggerEarthMoverDig(creatures[0]);
});

window.addEventListener('keyup', (e) => {
  if (e.code === keybinds.moveUp) playInput.w = false;
  else if (e.code === keybinds.moveDown) playInput.s = false;
  else if (keybinds.moveLeft && e.code === keybinds.moveLeft) playInput.a = false;
  else if (keybinds.moveRight && e.code === keybinds.moveRight) playInput.d = false;
  else if (keybinds.lookLeft && e.code === keybinds.lookLeft) playInput.lookLeft = false;
  else if (keybinds.lookRight && e.code === keybinds.lookRight) playInput.lookRight = false;
  else if (e.code === keybinds.sprint) playInput.sprint = false;
});

function resolveObstacleCollisions(c) {
  for (let obs of mapData.obstacles) {
    if (obs.type !== 'rock' || (typeof isObstacleSubmergedPassable === 'function' && isObstacleSubmergedPassable(obs))) continue;
    const dx = c.x - obs.x;
    const dy = c.y - obs.y;
    const dist = Math.hypot(dx, dy);
    const minDist = obs.r + c.radius;
    if (dist < minDist) {
      const nx = dist > 0.001 ? dx / dist : 1;
      const ny = dist > 0.001 ? dy / dist : 0;
      c.x = obs.x + nx * minDist;
      c.y = obs.y + ny * minDist;
    }
  }
  c.x = Math.max(c.radius + 10, Math.min(WORLD_W - c.radius - 10, c.x));
  c.y = Math.max(c.radius + 10, Math.min(WORLD_H - c.radius - 10, c.y));
}

function resolveCreatureCollisions() {
  for (let i = 0; i < creatures.length; i++) {
    const a = creatures[i];
    if (!a || a.hp <= 0 || a.inDen) continue;
    for (let j = i + 1; j < creatures.length; j++) {
      const b = creatures[j];
      if (!b || b.hp <= 0 || b.inDen) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius;
      if (dist < minDist) {
        const nx = dist > 0.001 ? dx / dist : Math.cos(i * 1.3);
        const ny = dist > 0.001 ? dy / dist : Math.sin(i * 1.3);
        const overlap = minDist - dist;
        const massA = a.radius * a.radius;
        const massB = b.radius * b.radius;
        const totalMass = massA + massB;
        const shareA = b.isSleeping ? 1.0 : (a.isSleeping ? 0.0 : massB / totalMass);
        const shareB = 1.0 - shareA;
        a.x -= nx * overlap * shareA;
        a.y -= ny * overlap * shareA;
        b.x += nx * overlap * shareB;
        b.y += ny * overlap * shareB;
      }
    }
  }
}

function cleanupDeadCreatures() {
  for (let i = creatures.length - 1; i >= 1; i--) {
    const c = creatures[i];
    if (!c || c.hp <= 0) {
      if (c && !c.meatDropped) {
        c.meatDropped = true;
        dropMeatFromPrey(c);
      }
      if (selectedTarget === c) selectedTarget = null;
      creatures.splice(i, 1);
    }
  }
}

function updateCreatureTimersAndCombat(c, dt) {
  c.hitFlash = Math.max(0, (c.hitFlash || 0) - dt);
  c.armorFlash = Math.max(0, (c.armorFlash || 0) - dt);
  c.attackCooldown = Math.max(0, (c.attackCooldown || 0) - dt);
  c.secondaryCooldown = Math.max(0, (c.secondaryCooldown || 0) - dt);
  c.breedCooldown = Math.max(0, (c.breedCooldown || 0) - dt);
  c.denBootProtectTimer = Math.max(0, (c.denBootProtectTimer || 0) - dt);
  c.spawnProtectTimer = Math.max(0, (c.spawnProtectTimer || 0) - dt);
  c.stunTimer = Math.max(0, (c.stunTimer || 0) - dt);

  if (c.emoteTimer > 0) {
    c.emoteTimer -= dt;
    if (c.emoteTimer <= 0) c.emote = null;
  }
  if (c.courtingTimer > 0) {
    c.courtingTimer -= dt;
    if (c.courtingTimer <= 0) c.courtingPlayer = false;
  }

  if ((c.bleedTimer || 0) > 0 && c.hp > 0) {
    c.bleedTimer = Math.max(0, c.bleedTimer - dt);
    c.hp = Math.max(0, c.hp - 4.5 * dt);
    c.lastDamageCause = 'combat';
    if (c.hp <= 0 && !c.isPlayer && !c.meatDropped) {
      c.meatDropped = true;
      dropMeatFromPrey(c);
    }
  }

  if ((c.attackWindup || 0) > 0) {
    c.attackWindup -= dt;
    if (c.attackWindup <= 0) {
      c.attackWindup = 0;
      c.attackActive = 0.14;
      executeTimedStrikeHitbox(c);
    }
  } else if ((c.attackActive || 0) > 0) {
    c.attackActive = Math.max(0, c.attackActive - dt);
    if (c.attackActive === 0) c.pendingStrikeType = null;
  }
}

const AI_ACTIVE_SPAWN_RANGE = 1350;
const PREDATOR_TERRITORY_RADIUS = 300;
const AQUATIC_INLAND_MAX_TILES = 4;
const HERBIVORE_HERD_MAX = 5;

function isAIAquaticCreature(ai) {
  if (!ai) return false;
  if (typeof isFullAquatic === 'function' && isFullAquatic(ai)) return true;
  if (ai.habitat === 'water') return true;
  if (typeof ai.aquatic === 'number' && ai.aquatic >= 0.65) return true;
  const spec = typeof ARCHETYPES !== 'undefined' ? ARCHETYPES[ai.archKey] : null;
  if (spec && (spec.habitat === 'water' || (spec.aquatic || 0) >= 0.65)) return true;
  return false;
}

function getDistanceToNearestWaterTile(x, y, maxTilesSearch = 12) {
  if (typeof getEffectiveBiomeAt !== 'function') return Infinity;
  if (getEffectiveBiomeAt(x, y) === 2) return 0;
  const step = Math.max(48, HEX_W || TILE_SIZE || 96);
  let bestDist = Infinity;
  for (let r = 1; r <= maxTilesSearch; r++) {
    const radPx = r * step;
    const samples = Math.max(8, r * 8);
    for (let s = 0; s < samples; s++) {
      const ang = (s / samples) * Math.PI * 2;
      const sx = x + Math.cos(ang) * radPx;
      const sy = y + Math.sin(ang) * radPx;
      if (sx < 20 || sx > WORLD_W - 20 || sy < 20 || sy > WORLD_H - 20) continue;
      if (getEffectiveBiomeAt(sx, sy) === 2) {
        const d = Math.hypot(sx - x, sy - y);
        if (d < bestDist) bestDist = d;
      }
    }
    if (bestDist < Infinity) break;
  }
  return bestDist;
}

function findWaterPatrolOrCoverSpot(ai, maxTilesRadius = 14) {
  const step = Math.max(64, HEX_W || TILE_SIZE || 96);
  const maxPx = maxTilesRadius * step;
  let bestWater = null;
  let bestShoreCover = null;
  let bestWaterScore = -Infinity;
  let bestShoreScore = -Infinity;

  for (let i = 0; i < 24; i++) {
    const ang = (ai.riverPatrolDir || 1) * (0.25 + Math.random() * 1.15) + (i % 2 === 0 ? 0 : Math.PI);
    const dist = 180 + Math.random() * Math.min(maxPx, 950);
    const tx = Math.max(80, Math.min(WORLD_W - 80, ai.x + Math.cos(ang) * dist));
    const ty = Math.max(80, Math.min(WORLD_H - 80, ai.y + Math.sin(ang) * dist));
    const biome = typeof getEffectiveBiomeAt === 'function' ? getEffectiveBiomeAt(tx, ty) : 0;

    if (biome === 2) {
      const dFromCur = Math.hypot(tx - ai.x, ty - ai.y);
      const score = dFromCur - Math.abs(dFromCur - 420) * 0.35;
      if (score > bestWaterScore) {
        bestWaterScore = score;
        bestWater = { x: tx, y: ty };
      }
    } else if (ai.diet === 'carnivore') {
      const dWater = getDistanceToNearestWaterTile(tx, ty, 3);
      if (dWater <= step * 1.6) {
        const hasCover = Array.isArray(mapData?.obstacles) && mapData.obstacles.some(
          o => o && (o.type === 'bush' || o.type === 'grass_tree' || o.type === 'jungle_tree') && Math.hypot(o.x - tx, o.y - ty) <= (o.r || 40) + 35
        );
        const score = (hasCover ? 260 : 80) + Math.hypot(tx - ai.x, ty - ai.y) * 0.25 - dWater * 0.4;
        if (score > bestShoreScore) {
          bestShoreScore = score;
          bestShoreCover = { x: tx, y: ty, hasCover };
        }
      }
    }
  }

  if (ai.diet === 'carnivore' && bestShoreCover && bestShoreCover.hasCover && Math.random() < 0.45) {
    return bestShoreCover;
  }
  if (bestWater) return bestWater;
  if (bestShoreCover) return bestShoreCover;
  return typeof findNearestOasisOrWater === 'function' ? findNearestOasisOrWater(ai.x, ai.y, maxTilesRadius) : null;
}

function findLandCoverSpot(ai, searchRadius = 460) {
  if (!Array.isArray(mapData?.obstacles) || mapData.obstacles.length === 0) return null;
  let best = null;
  let bestScore = -Infinity;
  for (let i = 0; i < mapData.obstacles.length; i++) {
    const obs = mapData.obstacles[i];
    if (!obs || (obs.type !== 'bush' && obs.type !== 'grass_tree' && obs.type !== 'jungle_tree')) continue;
    const d = Math.hypot(obs.x - ai.x, obs.y - ai.y);
    if (d < 35 || d > searchRadius) continue;
    const b = typeof getEffectiveBiomeAt === 'function' ? getEffectiveBiomeAt(obs.x, obs.y) : 0;
    if (b === 2) continue;
    const isTree = obs.type === 'grass_tree' || obs.type === 'jungle_tree';
    const score = (isTree ? 120 : 140) - d * 0.25 + (Math.random() - 0.5) * 45;
    if (score > bestScore) {
      bestScore = score;
      best = { x: obs.x, y: obs.y };
    }
  }
  return best;
}

function ensurePredatorTerritory(ai) {
  if (!ai || ai.diet !== 'carnivore' || ai.isHerdMember || ai.isFriend) return null;
  if (gracePeriodRemaining > 0) {
    ai.territoryInitialized = false;
    return null;
  }
  if (!ai.territoryInitialized || !ai.territoryCenter) {
    ai.territoryCenter = { x: ai.x, y: ai.y };
    ai.territoryRadius = PREDATOR_TERRITORY_RADIUS;
    ai.territoryInitialized = true;
  }
  return ai.territoryCenter;
}

function findRivalSameClassPredatorInTerritory(ai, idx) {
  if (!ai || ai.diet !== 'carnivore' || gracePeriodRemaining > 0) return null;
  const terr = ensurePredatorTerritory(ai);
  if (!terr) return null;
  const aiAqua = isAIAquaticCreature(ai);

  for (let j = 1; j < creatures.length; j++) {
    if (j === idx) continue;
    const other = creatures[j];
    if (!other || other.hp <= 0 || other.inDen || other.isSleeping || other.isHerdMember || other.isFriend) continue;
    if (other.diet !== 'carnivore') continue;
    if (isAIAquaticCreature(other) !== aiAqua) continue;
    if (other.spawnProtectTimer > 0 || other.denBootProtectTimer > 0) continue;
    if (other.bloodlineId && ai.bloodlineId && other.bloodlineId === ai.bloodlineId) continue;

    const distToMyTerritory = Math.hypot(other.x - terr.x, other.y - terr.y);
    const distToMe = Math.hypot(other.x - ai.x, other.y - ai.y);
    if (distToMyTerritory <= (ai.territoryRadius || PREDATOR_TERRITORY_RADIUS) && distToMe <= (ai.visionRange || 410) * 0.9) {
      return other;
    }
  }
  return null;
}

function getForeignPredatorTerritoryAvoidAngle(ai, idx) {
  if (!ai || ai.diet !== 'carnivore' || gracePeriodRemaining > 0) return null;
  const hpRatio = ai.hp / Math.max(1, ai.maxHp);
  const needsHuntAcrossTerritory = hpRatio < 0.45 && (ai.hp / Math.max(1, ai.maxHp)) < 0.45;
  if (needsHuntAcrossTerritory) return null;

  const aiAqua = isAIAquaticCreature(ai);
  for (let j = 1; j < creatures.length; j++) {
    if (j === idx) continue;
    const other = creatures[j];
    if (!other || other.hp <= 0 || other.inDen || other.isSleeping || other.isHerdMember || other.isFriend) continue;
    if (other.diet !== 'carnivore') continue;
    if (isAIAquaticCreature(other) !== aiAqua) continue;
    if (!other.territoryInitialized || !other.territoryCenter) continue;
    if (other.bloodlineId && ai.bloodlineId && other.bloodlineId === ai.bloodlineId) continue;

    const rOther = other.territoryRadius || PREDATOR_TERRITORY_RADIUS;
    const dCenter = Math.hypot(ai.x - other.territoryCenter.x, ai.y - other.territoryCenter.y);
    if (dCenter < rOther + 45) {
      return Math.atan2(ai.y - other.territoryCenter.y, ai.x - other.territoryCenter.x);
    }
  }
  return null;
}

function updateHerbivoreHerdingAndBloodline(ai, idx, dt) {
  if (!ai || ai.hp <= 0 || ai.diet !== 'herbivore' || ai.isHerdMember || ai.isFriend) return null;
  if (!ai.bloodlineId) {
    ai.bloodlineId = 'bl_herb_' + (ai.id || idx);
  }
  if (!ai.herdId) {
    ai.herdId = 'herd_' + (ai.id || idx);
  }

  const sameHerd = [];
  for (let k = 1; k < creatures.length; k++) {
    const c = creatures[k];
    if (!c || c.hp <= 0 || c.inDen || c.isSleeping || c.diet !== 'herbivore') continue;
    if (c.herdId === ai.herdId) sameHerd.push(c);
  }

  if (sameHerd.length > HERBIVORE_HERD_MAX) {
    const oldestFounder = sameHerd.find(m => m.bloodlineId === ai.bloodlineId) || sameHerd[0];
    const outsider = sameHerd.find(m => m.bloodlineId && m.bloodlineId !== oldestFounder.bloodlineId);
    if (outsider) {
      outsider.herdId = 'solo_' + (outsider.id || Math.random().toString(36).slice(2, 7));
      outsider.aiTargetAngle = normalizeAngle((outsider.aiTargetAngle || 0) + Math.PI * 0.75);
      outsider.aiTimer = 1.2;
      if (outsider === ai) {
        return { action: 'seek_herd', angle: outsider.aiTargetAngle };
      }
    }
  }

  if (ai.herdId && ai.herdId.startsWith('solo_')) {
    let targetHerdMember = null;
    let bestD = 520;
    for (let k = 1; k < creatures.length; k++) {
      const other = creatures[k];
      if (!other || other === ai || other.hp <= 0 || other.inDen || other.isSleeping || other.diet !== 'herbivore') continue;
      const d = Math.hypot(other.x - ai.x, other.y - ai.y);
      if (d > bestD) continue;

      if (other.herdId && !other.herdId.startsWith('solo_')) {
        let count = 0;
        for (let m = 1; m < creatures.length; m++) {
          if (creatures[m] && creatures[m].hp > 0 && creatures[m].herdId === other.herdId) count++;
        }
        if (count < HERBIVORE_HERD_MAX) {
          bestD = d;
          targetHerdMember = other;
        }
      } else if (other.herdId && other.herdId.startsWith('solo_')) {
        bestD = d;
        targetHerdMember = other;
      }
    }

    if (targetHerdMember) {
      if (bestD < 75) {
        if (targetHerdMember.herdId && !targetHerdMember.herdId.startsWith('solo_')) {
          ai.herdId = targetHerdMember.herdId;
        } else {
          const mergedId = 'herd_pair_' + targetHerdMember.id;
          targetHerdMember.herdId = mergedId;
          ai.herdId = mergedId;
        }
      } else {
        return { action: 'seek_herd', angle: Math.atan2(targetHerdMember.y - ai.y, targetHerdMember.x - ai.x) };
      }
    }
  } else {
    let sumX = 0, sumY = 0, cnt = 0;
    for (let k = 1; k < creatures.length; k++) {
      const m = creatures[k];
      if (m && m.hp > 0 && !m.inDen && m.herdId === ai.herdId) {
        sumX += m.x;
        sumY += m.y;
        cnt++;
      }
    }
    if (cnt > 1) {
      const cx = sumX / cnt;
      const cy = sumY / cnt;
      const dCent = Math.hypot(cx - ai.x, cy - ai.y);
      if (dCent > 150) {
        return { action: 'rejoin_herd', angle: Math.atan2(cy - ai.y, cx - ai.x) };
      }
    }
  }

  return null;
}

function advanceAISurvivalProgression(ai, simDt) {
  if (!ai || ai.hp <= 0 || ai.inDen || ai.isSleeping) return;
  ai.bgSurvivalHours = (ai.bgSurvivalHours || 0) + simDt / 3600;
  ai.bgNextPointHrs = ai.bgNextPointHrs || 1;
  ai.bgEarnedPts = ai.bgEarnedPts || 0;
  while (ai.bgSurvivalHours >= ai.bgNextPointHrs) {
    ai.bgEarnedPts++;
    ai.bgNextPointHrs += ai.bgEarnedPts;
    if (typeof applyAIEvolutionUpgrade === 'function') {
      applyAIEvolutionUpgrade(ai);
    }
  }
}

function stepDormantAIBackground(ai, simDt, dt) {
  ai.isDormant = true;
  ai.vx = 0;
  ai.vy = 0;
  cancelEating(ai);

  advanceAISurvivalProgression(ai, simDt);

  const eff = ai.efficiency || 1.0;
  ai.water = Math.max(25, Math.min(ai.maxWater || 100, (ai.water ?? 100) - (0.35 / eff) * simDt));
  ai.hp = Math.min(ai.maxHp, ai.hp + 2.0 * dt);
  ai.stamina = Math.min(ai.maxStamina, ai.stamina + 8.0 * dt);

  ai.aiTimer = (ai.aiTimer || 0) - dt;
  if (ai.aiTimer <= 0) {
    ai.aiTimer = 2.5 + Math.random() * 3.0;
    if (!ai.riverPatrolDir) ai.riverPatrolDir = Math.random() < 0.5 ? 1 : -1;
    if (Math.random() < 0.25) ai.riverPatrolDir *= -1;
    ai.aiTargetAngle = normalizeAngle((ai.aiTargetAngle || 0) + (Math.random() - 0.5) * 1.4);
  }
  const bgBiome = getEffectiveBiomeAt(ai.x, ai.y);
  const bgLeash = getBiomeLeashAngleIfDrifted(ai, bgBiome);
  const bgAngle = bgLeash !== null ? bgLeash : (ai.aiTargetAngle || 0);
  ai.x = Math.max(80, Math.min(WORLD_W - 80, ai.x + Math.cos(bgAngle) * 34 * dt));
  ai.y = Math.max(80, Math.min(WORLD_H - 80, ai.y + Math.sin(bgAngle) * 34 * dt));
}

function trySlotCappedAIBreeding(ai, dt) {
  if (!ai || ai.hp <= 0 || ai.isHerdMember || ai.isFriend) return;
  if ((ai.breedCooldown || 0) > 0) return;
  if (creatures.length - 1 >= MAX_AI_CAP) return;

  const isOmnivore = ai.diet === 'omnivore';
  const baseCd = isOmnivore ? 65 : 22;
  ai.aiBreedTimer = (ai.aiBreedTimer ?? baseCd) - dt;
  if (ai.aiBreedTimer > 0) return;
  ai.aiBreedTimer = isOmnivore ? (65 + Math.random() * 45) : (18 + Math.random() * 14);
  if (isOmnivore && Math.random() < 0.65) return;

  if (ai.hp < ai.maxHp * 0.55 || (ai.water ?? 100) < (ai.maxWater || 100) * 0.45) return;

  for (let k = 1; k < creatures.length; k++) {
    const mate = creatures[k];
    if (!mate || mate === ai || mate.hp <= 0 || mate.isHerdMember || mate.isFriend) continue;
    if ((mate.breedCooldown || 0) > 0) continue;
    if (mate.aggroTarget === ai || ai.aggroTarget === mate) continue;
    const sizeRatio = Math.max(ai.radius, mate.radius) / Math.max(1, Math.min(ai.radius, mate.radius));
    if (sizeRatio > 2.25) continue;

    if (Math.hypot(mate.x - ai.x, mate.y - ai.y) <= ai.radius + mate.radius + 115) {
      if (creatures.length - 1 >= MAX_AI_CAP) return;
      const childSpec = breedOffspring(ai, mate);
      const spawnX = Math.max(80, Math.min(WORLD_W - 80, (ai.x + mate.x) * 0.5 + (Math.random() - 0.5) * 40));
      const spawnY = Math.max(80, Math.min(WORLD_H - 80, (ai.y + mate.y) * 0.5 + (Math.random() - 0.5) * 40));
      const baby = createCreatureFromHybrid(childSpec, spawnX, spawnY, false);
      generateRandomizedAICustomLook(baby);
      baby.bloodlineId = ai.bloodlineId || ('bl_' + ai.id);
      if (ai.diet === 'herbivore') {
        baby.herdId = ai.herdId || ('herd_' + ai.id);
      }
      creatures.push(baby);
      ai.breedCooldown = isOmnivore ? 85 : 26;
      mate.breedCooldown = isOmnivore ? 85 : 26;
      ai.emote = '✔️';
      ai.emoteTimer = 3.0;
      mate.emote = '✔️';
      mate.emoteTimer = 3.0;
      breedPulses.push({ x: spawnX, y: spawnY, r: 10, alpha: 0.85 });
      return;
    }
  }
}

function findNearestBiomeAnchor(x, y, targetBiome, maxTilesRadius = 14) {
  const c0 = Math.floor(x / TILE_SIZE);
  const r0 = Math.floor(y / TILE_SIZE);
  let best = null;
  let bestDist = maxTilesRadius * TILE_SIZE;
  for (let dr = -maxTilesRadius; dr <= maxTilesRadius; dr++) {
    for (let dc = -maxTilesRadius; dc <= maxTilesRadius; dc++) {
      const nr = r0 + dr;
      const nc = c0 + dc;
      if (nr < 0 || nr >= GRID_ROWS || nc < 0 || nc >= GRID_COLS) continue;
      const tx = (nc + 0.5) * TILE_SIZE;
      const ty = (nr + 0.5) * TILE_SIZE;
      if (getEffectiveBiomeAt(tx, ty) === targetBiome) {
        const d = Math.hypot(tx - x, ty - y);
        if (d < bestDist && d > TILE_SIZE * 1.2) {
          bestDist = d;
          best = { x: tx, y: ty, dist: d };
        }
      }
    }
  }
  return best;
}

function getBiomeLeashAngleIfDrifted(ai, currentBiome) {
  const isAqua = isAIAquaticCreature(ai);
  const hpRatio = ai.hp / Math.max(1, ai.maxHp);
  const step = Math.max(64, HEX_W || TILE_SIZE || 96);

  if (climatePhase === 'warning' || climatePhase === 'drought') {
    const ref = typeof findNearestOasisOrWater === 'function' ? findNearestOasisOrWater(ai.x, ai.y, 18) : null;
    if (ref && ref.dist > step * 1.2) {
      return Math.atan2(ref.y - ai.y, ref.x - ai.x);
    }
  }

  if (isAqua) {
    if (currentBiome !== 2) {
      const distWater = getDistanceToNearestWaterTile(ai.x, ai.y, 10);
      const starvingNoPrey = hpRatio < 0.35 && !ai.aggroTarget;
      if (!starvingNoPrey || distWater > step * AQUATIC_INLAND_MAX_TILES) {
        const poolRef = typeof findNearestOasisOrWater === 'function' ? findNearestOasisOrWater(ai.x, ai.y, 16) : null;
        if (poolRef) return Math.atan2(poolRef.y - ai.y, poolRef.x - ai.x);
      }
    }
    return null;
  }

  const prefBiome = typeof getPreferredBiomeForBuild === 'function' ? getPreferredBiomeForBuild(ai) : 0;
  if (currentBiome === 2 || currentBiome !== prefBiome) {
    const homeRef = findNearestBiomeAnchor(ai.x, ai.y, prefBiome, 16)
      || (currentBiome === 2 ? (findNearestBiomeAnchor(ai.x, ai.y, 0, 12) || findNearestBiomeAnchor(ai.x, ai.y, 1, 12)) : null);
    if (homeRef) {
      return Math.atan2(homeRef.y - ai.y, homeRef.x - ai.x);
    }
  }
  return null;
}

function executeAICombatAction(ai, target, distToTarget, nearestThreat, nearestThreatDist) {
  if (!ai || ai.hp <= 0 || ai.stunTimer > 0) return;
  if (ai.diet === 'carnivore' && gracePeriodRemaining > 0) return;
  const unlocked = ai.unlockedSkills || [];

  if (nearestThreat && (ai.aiIntent === 'flee' || ai.aiIntent === 'defend')) {
    if (ai.diet === 'herbivore' && unlocked.includes('herb_kick') && ai.secondaryCooldown <= 0 && ai.stamina >= 20) {
      if (nearestThreatDist <= ai.radius + nearestThreat.radius + 44) {
        triggerSecondarySkill(ai);
        return;
      }
    }
    if (ai.diet === 'omnivore' && unlocked.includes('omni_feint') && ai.secondaryCooldown <= 0 && ai.stamina >= 18) {
      if (nearestThreatDist <= ai.radius + nearestThreat.radius + 75) {
        triggerSecondarySkill(ai);
        return;
      }
    }
  }

  if (!target || target.hp <= 0 || target.inDen || target.isSleeping) return;
  const strikeReach = ai.radius + target.radius + 32;
  if (distToTarget > strikeReach) return;

  const angleToTarget = Math.atan2(target.y - ai.y, target.x - ai.x);
  const facingDiff = Math.abs(normalizeAngle(ai.angle - angleToTarget));
  if (facingDiff > 1.05) return;

  if (ai.diet === 'carnivore' && unlocked.includes('carn_maul') && ai.secondaryCooldown <= 0 && ai.stamina >= 24) {
    triggerSecondarySkill(ai);
    return;
  }

  if (ai.attackCooldown <= 0 && ai.attackWindup <= 0 && ai.attackActive <= 0 && ai.stamina >= 14) {
    triggerPrimaryStrike(ai);
  }
}

function updatePlay(dt) {
  const simDt = dt * clockSpeedMult;

  if (introCrawlActive) {
    introCrawlOffset -= 22 * dt;
    const stream = document.getElementById('introCrawlStream');
    stream.style.transform = `translateY(${introCrawlOffset}px)`;
    if (introCrawlOffset < -520) dismissIntroCrawl();
    return;
  }

  if (gracePeriodRemaining > 0) {
    gracePeriodRemaining = Math.max(0, gracePeriodRemaining - dt);
  }

  const player = creatures[0];
  if (!player) return;

  if (isCeremonyActive()) {
    clearMovementInputs();
    for (let c of creatures) {
      if (!c) continue;
      c.vx = 0;
      c.vy = 0;
      c.aggroTarget = null;
      c.attackWindup = 0;
      c.attackActive = 0;
    }
    ceremonyState.timer = Math.max(0, ceremonyState.timer - dt);
    const sub = document.getElementById('ceremonyCenterSub');
    if (sub) {
      sub.textContent = `${ceremonyState.timer.toFixed(1)}s remaining`;
    }
    if (ceremonyState.timer <= 0) {
      finishTotalPackageCeremony();
    }
    return;
  }

  evaluateAchievementMilestones(player, simDt, dt);

  if (playerDeathTimer > 0) {
    playerDeathTimer = Math.max(0, playerDeathTimer - dt);
    document.getElementById('deathTimerText').textContent = `Respawning in ${playerDeathTimer.toFixed(1)}s...`;
    if (playerDeathTimer <= 0) {
      completePlayerDeathRespawn(player);
    }
    return;
  }

  for (let d of dens) {
    if (d.evictTimer > 0 && d.evictTarget) {
      d.evictTimer = Math.max(0, d.evictTimer - dt);
      if (d.evictTimer <= 0) {
        const t = d.evictTarget;
        if (t.inDen && t.activeDen === d) {
          t.inDen = false;
          t.activeDen = null;
          t.denBootProtectTimer = 6.0;
          if (t.isPlayer) showBanner('Den owner arrived — you were moved outside with 6s protection.', '#ff8573');
        }
        d.evictTarget = null;
      }
    }
  }

  climateTimer -= simDt;
  if (climateTimer <= 0) {
    if (climatePhase === 'normal') {
      const rolledDrought = !lastCycleHadDrought && Math.random() < 0.5;
      if (rolledDrought) {
        climatePhase = 'warning';
        climateTimer = DROUGHT_WARNING_SEC;
        prepareOasisAndWaterLayout();
        const extraAquaNote = isFullAquatic(player)
          ? ' Oasis beacon active—move to a water tile or oasis before drought hits.'
          : '';
        showBanner(`DROUGHT WARNING: 1 minute until drought hits!${extraAquaNote}`, '#e6c24d', 10000);
      } else {
        lastCycleHadDrought = false;
        climateTimer = DROUGHT_ROLL_INTERVAL_SEC;
        showBanner('15-minute climate check passed: normal weather continues.', '#6fd199', 10000);
      }
    } else if (climatePhase === 'warning') {
      climatePhase = 'drought';
      lastCycleHadDrought = true;
      const durationSec = DROUGHT_MIN_SEC + Math.random() * (DROUGHT_MAX_SEC - DROUGHT_MIN_SEC);
      climateTimer = durationSec;
      activateDroughtSnapshot();
      applyDroughtFoodCull();
      showBanner(`DROUGHT ACTIVE (${Math.round(durationSec / 60)}m): Rivers receded, non-oasis flora dried out, and pre-drought dens pause drain.`, '#e6a23c', 10000);
    } else {
      if (!isCeremonyActive()) {
        incrementAchievementProgress('oasis_survivor', 1, player);
      }
      achievementState.stormCleanActive = false;
      achievementState.stormFailedThisCycle = false;
      achievementState.dryTravelDist = 0;
      saveAchievementState();
      clearDroughtState();
      climateTimer = DROUGHT_ROLL_INTERVAL_SEC;
      showBanner('Drought ended — normal weather returned. Next drought roll in 15 minutes.', '#6fd199', 10000);
    }
  }

  const targetVis = typeof getTargetEffectiveVisionRange === 'function' ? getTargetEffectiveVisionRange(player) : (player.visionRange || 410);
  if (typeof player.smoothedVisionRange !== 'number' || Number.isNaN(player.smoothedVisionRange)) {
    player.smoothedVisionRange = targetVis;
  }
  const visBlend = 1 - Math.exp(-4.2 * dt);
  player.smoothedVisionRange += (targetVis - player.smoothedVisionRange) * visBlend;

  const sizePullback = 1 - Math.min(0.28, (player.radius - 14) * 0.008);
  const visionPullback = Math.min(1.05, Math.max(0.75, 380 / Math.max(90, player.smoothedVisionRange)));
  const targetZoom = Math.max(0.62, visionPullback * sizePullback);
  if (typeof player.smoothedPlayZoom !== 'number' || Number.isNaN(player.smoothedPlayZoom)) {
    player.smoothedPlayZoom = targetZoom;
  }
  player.smoothedPlayZoom += (targetZoom - player.smoothedPlayZoom) * visBlend;

  const rawElev = (typeof getEffectiveBiomeAt === 'function' && getEffectiveBiomeAt(player.x, player.y) === 2)
    ? 0
    : getElevationAt(player.x, player.y);
  if (typeof player.smoothedElev !== 'number' || Number.isNaN(player.smoothedElev)) {
    player.smoothedElev = rawElev;
  }
  player.smoothedElev += (rawElev - player.smoothedElev) * visBlend;

  const menuPaused = isInventoryMenuOpen();
  const inPreDroughtDen = Boolean(player.inDen && climatePhase === 'drought');
  const sheltered = Boolean(player.inDen || player.isSleeping || menuPaused);
  if (!sheltered) {
    activeSurvivalHours += simDt / 3600;
    while (activeSurvivalHours >= nextPointIntervalHours) {
      upgradePoints++;
      earnedPointsCount++;
      nextPointIntervalHours += earnedPointsCount;
      updateBadges();
      showBanner(`Earned +1 Evolution Point! Open Inventory (${formatKeyCode(keybinds.openMenu)}) → Evolution.`, '#6fd199', 10000);
    }
  }

  updateCreatureTimersAndCombat(player, dt);
  updateBloodAndWoundedState(player, dt);
  const playerFeeding = updateEatingState(player, dt, true);

  if (!player.inDen && !player.isSleeping && player.hp > 0) {
    if (!isUIOpen()) {
      const wp = screenToWorldPlay(mouseScreen.x, mouseScreen.y, player);
      mouseWorld = wp;
      const lookTurnDir = (playInput.lookRight ? 1 : 0) - (playInput.lookLeft ? 1 : 0);
      if (lookTurnDir !== 0) {
        const turnSpeed = Math.max(2.2, (player.turnRate || 2.5) * 1.15);
        playInput.targetAngle = normalizeAngle(playInput.targetAngle + lookTurnDir * turnSpeed * dt);
      } else if (!keybinds.lookLeft && !keybinds.lookRight) {
        playInput.targetAngle = Math.atan2(wp.y - player.y, wp.x - player.x);
      }
    }

    const desiredAngle = isUIOpen() ? player.angle : playInput.targetAngle;
    const diff = normalizeAngle(desiredAngle - player.angle);
    const maxStep = (player.turnRate || 2.5) * dt;
    if (Math.abs(diff) <= maxStep) player.angle = desiredAngle;
    else player.angle = normalizeAngle(player.angle + Math.sign(diff) * maxStep);

    const forwardInput = (playInput.w ? 1 : 0) - (playInput.s ? 1 : 0);
    const strafeInput = (playInput.d ? 1 : 0) - (playInput.a ? 1 : 0);
    const hasMoveInput = forwardInput !== 0 || strafeInput !== 0;

    if (playInput.sprint && hasMoveInput && sneakActive) {
      sneakActive = false;
      updateSneakBtn();
    }

    let moveDirX = 0;
    let moveDirY = 0;
    if (hasMoveInput) {
      const fwdX = Math.cos(desiredAngle);
      const fwdY = Math.sin(desiredAngle);
      const rightX = -fwdY;
      const rightY = fwdX;
      const rawX = fwdX * forwardInput + rightX * strafeInput;
      const rawY = fwdY * forwardInput + rightY * strafeInput;
      const mag = Math.hypot(rawX, rawY) || 1;
      moveDirX = rawX / mag;
      moveDirY = rawY / mag;
    }

    const biome = getEffectiveBiomeAt(player.x, player.y);
    const inWater = biome === 2;
    const inBrush = isHiddenInBrush(player);
    player.isHidden = inBrush;
    player.isSneaking = Boolean(sneakActive || isWaterStealthed(player, playInput.sprint));

    let speedMult = 1.0;
    if (inWater) {
      speedMult *= getAquaticWaterSpeedMult(player.aquatic);
    } else {
      speedMult *= getAquaticLandSpeedMult(player.aquatic);
      if (biome === 4) speedMult *= 0.86;
      else if (biome === 1) speedMult *= 0.92;
      if (inBrush) speedMult *= 0.84;
    }
    if (player.isSneaking && !playInput.sprint) speedMult *= 0.62;
    if (player.stunTimer > 0) speedMult *= 0.35;
    if (isLowHpWounded(player)) speedMult *= 0.72;

    const moveScale = 0.75;
    const stamScale = 0.75;
    const woundedDrainMult = isLowHpWounded(player) ? 0.5 : 1.0;
    const sprinting = Boolean(!menuPaused && playInput.sprint && hasMoveInput && player.stamina > 2 && player.stunTimer <= 0);
    if (sprinting) {
      player.bloodHasteReset = true;
      speedMult *= 1.42;
      player.stamina = Math.max(0, player.stamina - 16 * stamScale * woundedDrainMult * dt);
    } else {
      if (!playInput.sprint) player.bloodHasteReset = false;
      if ((player.unlockedSkills || []).includes('carn_bloodtrail') && !player.bloodHasteReset && hasMoveInput && isNearBloodTrail(player, 95)) {
        speedMult *= 1.15;
      }
      if (!menuPaused) {
        const regenMult = (player.unlockedSkills || []).includes('herb_thickhide') ? 1.2 : 1.0;
        player.stamina = Math.min(player.maxStamina, player.stamina + (hasMoveInput ? 6 : 13) * stamScale * regenMult * dt);
      }
    }

    const hillMult = getHillClimbMultiplier(player);
    const speedBoostBonus = (player.speedBoost || 0) * moveScale;
    const baseWithoutSpeedEvo = Math.max(48, ((player.maxSpeed || 154) - (player.speedBoost || 0)) * moveScale);
    const adjustedSpeed = Math.max(36, baseWithoutSpeedEvo * hillMult + speedBoostBonus);
    const targetSpeed = hasMoveInput && player.hp > 0 ? adjustedSpeed * speedMult : 0;
    const targetVx = moveDirX * targetSpeed;
    const targetVy = moveDirY * targetSpeed;
    const accel = Math.min(1, dt * 9);
    player.vx += (targetVx - player.vx) * accel;
    player.vy += (targetVy - player.vy) * accel;

    const nextPX = player.x + player.vx * dt;
    const nextPY = player.y + player.vy * dt;
    if (typeof isCliffWallBlocked !== 'function' || !isCliffWallBlocked(player.x, player.y, nextPX, nextPY, player.radius)) {
      player.x = nextPX;
      player.y = nextPY;
    } else {
      player.vx = 0;
      player.vy = 0;
    }

    const speedMag = Math.hypot(player.vx, player.vy);
    player.walkPhase = (player.walkPhase || 0) + speedMag * 0.065 * dt;

    drainTileEnergy(player.x, player.y, (1.8 + (sprinting ? 1.6 : 0)) * simDt);

    if (!hasMoveInput && !playerFeeding && player.stunTimer <= 0) {
      const nearbyFood = findEdibleFoodInReach(player, player.radius + 10);
      if (nearbyFood) startFeeding(player, nearbyFood);
    }

    if (!inPreDroughtDen && !menuPaused) {
      const eff = player.efficiency || 1.0;
      const emPenaltyMult = 1 + (player.earthMoversStaminaSpent || 0) * 0.15;
      const droughtDrain = (climatePhase === 'drought' && !isInOasis(player.x, player.y) ? 1.35 : 1.0) * emPenaltyMult;
      const waterCost = (inWater ? -8.775 : 0.75 * droughtDrain) / eff;
      player.water = Math.max(0, Math.min(player.maxWater || 100, (player.water ?? 100) - waterCost * simDt));

      const hungerDrain = (0.42 * droughtDrain + (sprinting ? 0.45 : 0)) / eff;
      if (player.water <= 0) {
        player.hp = Math.max(0, player.hp - 2.4 * simDt);
        player.lastDamageCause = 'thirst';
      } else {
        player.hp = Math.max(0, player.hp - hungerDrain * 0.25 * simDt);
        if (player.hp <= 0) player.lastDamageCause = 'hunger';
      }

      if (player.hp <= 0 && playerDeathTimer <= 0) {
        beginPlayerDeathSequence(player, player.lastDamageCause || 'general');
        return;
      }
    }

    player.rippleTimer = (player.rippleTimer || 0) - dt;
    if (speedMag > 18 && player.rippleTimer <= 0) {
      const softStepMult = (player.unlockedSkills || []).includes('herb_softstep') ? 0.5 : 1.0;
      const hearScale = (player.isSneaking ? 0.34 : (sprinting ? 1.45 : 1.0)) * softStepMult;
      ripples.push({
        x: player.x,
        y: player.y,
        r: player.radius,
        maxR: Math.max(40, (player.hearingRange || 600) * 0.16 * hearScale),
        color: inWater ? 'rgba(115, 205, 255, 0.55)' : 'rgba(220, 226, 235, 0.38)',
        alpha: 0.7
      });
      player.rippleTimer = sprinting ? 0.28 : 0.52;
    }
  } else if (player.isSleeping && player.hp > 0) {
    player.stamina = Math.min(player.maxStamina, player.stamina + 22 * dt);
    player.hp = Math.min(player.maxHp, player.hp + 8 * dt);
  }

  for (let i = 1; i < creatures.length; i++) {
    const ai = creatures[i];
    if (!ai || ai.hp <= 0) continue;

    const distToPlayer = Math.hypot(ai.x - player.x, ai.y - player.y);
    const isTrackedBuddy = Boolean(ai.isHerdMember || ai.isFriend);
    if (!isTrackedBuddy && distToPlayer > AI_ACTIVE_SPAWN_RANGE) {
      stepDormantAIBackground(ai, simDt, dt);
      trySlotCappedAIBreeding(ai, dt);
      continue;
    }

    ai.isDormant = false;
    advanceAISurvivalProgression(ai, simDt);
    updateCreatureTimersAndCombat(ai, dt);
    updateBloodAndWoundedState(ai, dt);
    trySlotCappedAIBreeding(ai, dt);
    if (ai.hp <= 0 || ai.inDen || ai.isSleeping || ai.stunTimer > 0) continue;

    const b = getEffectiveBiomeAt(ai.x, ai.y);
    const inWater = b === 2;
    const inBrush = isHiddenInBrush(ai);
    const isAqua = isAIAquaticCreature(ai);
    ai.isHidden = inBrush;

    const eff = ai.efficiency || 1.0;
    const waterCost = (inWater ? -8.775 : 0.45) / eff;
    ai.water = Math.max(15, Math.min(ai.maxWater || 100, (ai.water ?? 100) - waterCost * simDt));

    drainTileEnergy(ai.x, ai.y, 1.1 * simDt);

    ensurePredatorTerritory(ai);
    const herbDirective = updateHerbivoreHerdingAndBloodline(ai, i, dt);

    let nearestThreat = null;
    let nearestThreatDist = Infinity;
    for (let j = 0; j < creatures.length; j++) {
      if (i === j) continue;
      const cand = creatures[j];
      if (!cand || cand.hp <= 0 || cand.inDen || cand.isSleeping || cand.isHidden || isHiddenByCaveStalker(ai, cand)) continue;
      if (ai.isHerdMember && cand.isPlayer) continue;
      if ((cand.spawnProtectTimer > 0 || cand.denBootProtectTimer > 0) || (cand.isPlayer && gracePeriodRemaining > 0)) continue;
      const d = Math.hypot(cand.x - ai.x, cand.y - ai.y);
      const isPredatorThreat = (cand.diet === 'carnivore' || cand.aggroTarget === ai) && cand.radius >= ai.radius * 0.90;
      if (isPredatorThreat && d < ai.visionRange * 0.85 && d < nearestThreatDist) {
        nearestThreatDist = d;
        nearestThreat = cand;
      }
    }

    if (ai.wasHitInEncounter && !nearestThreat) {
      ai.escapeTimer = (ai.escapeTimer || 0) + dt;
      if (ai.escapeTimer >= 30) {
        ai.wasHitInEncounter = false;
        ai.escapeTimer = 0;
        awardCombatXp(ai, 20, 'Escaped predator');
      }
    }

    const hpRatio = ai.hp / Math.max(1, ai.maxHp);
    const waterRatio = (ai.water ?? 100) / Math.max(1, ai.maxWater || 100);
    const isThirsty = waterRatio < 0.55;
    const isHungry = hpRatio < 0.80 || (ai.diet === 'carnivore' && hpRatio < 0.92);
    const isStarvingNoPrey = isAqua && hpRatio < 0.35;
    const isFullAndSafe = hpRatio > 0.85 && waterRatio > 0.75 && !nearestThreat;

    if ((ai.eatingTimer || 0) > 0 && nearestThreat && nearestThreatDist < ai.radius + nearestThreat.radius + 130) {
      const criticalNeed = hpRatio < 0.25 || waterRatio < 0.20;
      const canDefendSelf = ai.hp > ai.maxHp * 0.65 && ai.stamina > 35 && ai.radius >= nearestThreat.radius;
      if (!criticalNeed && !canDefendSelf) {
        cancelEating(ai);
      }
    }

    if (updateEatingState(ai, dt, false)) continue;

    const foodInReach = findEdibleFoodInReach(ai, ai.radius + 14);
    if (foodInReach && !ai.aggroTarget && (!nearestThreat || nearestThreatDist > ai.radius + nearestThreat.radius + 140)) {
      startFeeding(ai, foodInReach);
      continue;
    }

    const rivalPredator = findRivalSameClassPredatorInTerritory(ai, i);
    const foreignTerritoryAvoidAngle = getForeignPredatorTerritoryAvoidAngle(ai, i);

    ai.aiTimer -= dt;
    if (ai.aiTimer <= 0) {
      ai.aiTimer = 0.55 + Math.random() * 0.85;
      ai.isSneaking = false;

      if (!ai.riverPatrolDir) ai.riverPatrolDir = Math.random() < 0.5 ? 1 : -1;

      if (isTrackedBuddy) {
        const dx = player.x - ai.x;
        const dy = player.y - ai.y;
        const dist = Math.hypot(dx, dy);
        ai.aiIntent = 'roam';
        ai.aiTargetAngle = dist > 180 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
      } else if (ai.diet === 'carnivore' && gracePeriodRemaining > 0) {
        ai.aggroTarget = null;
        ai.aiIntent = 'roam';
        let awayX = 0, awayY = 0;
        for (let k = 1; k < creatures.length; k++) {
          if (k === i) continue;
          const pOther = creatures[k];
          if (!pOther || pOther.hp <= 0 || pOther.diet !== 'carnivore') continue;
          const dx = ai.x - pOther.x;
          const dy = ai.y - pOther.y;
          const d = Math.hypot(dx, dy);
          if (d > 1 && d < 520) {
            awayX += (dx / d) / Math.max(60, d);
            awayY += (dy / d) / Math.max(60, d);
          }
        }
        const leash = getBiomeLeashAngleIfDrifted(ai, b);
        if (leash !== null) {
          ai.aiTargetAngle = leash;
        } else if (Math.hypot(awayX, awayY) > 0.001) {
          ai.aiTargetAngle = Math.atan2(awayY, awayX);
        } else {
          ai.aiTargetAngle = normalizeAngle((ai.aiTargetAngle || 0) + (Math.random() - 0.5) * 1.1);
        }
      } else if (rivalPredator && hpRatio >= 0.35) {
        ai.aggroTarget = rivalPredator;
        ai.aiIntent = 'hunt';
        ai.aiTargetAngle = Math.atan2(rivalPredator.y - ai.y, rivalPredator.x - ai.x);
      } else if (nearestThreat && (hpRatio < 0.42 || ai.diet === 'herbivore')) {
        const canDefend = ai.diet === 'herbivore' && hpRatio > 0.45 && ai.stamina >= 18 && nearestThreatDist < ai.radius + nearestThreat.radius + 75;
        if (canDefend) {
          ai.aiIntent = 'defend';
          if ((ai.unlockedSkills || []).includes('herb_kick') && ai.secondaryCooldown <= 0) {
            ai.aiTargetAngle = Math.atan2(ai.y - nearestThreat.y, ai.x - nearestThreat.x);
          } else {
            ai.aiTargetAngle = Math.atan2(nearestThreat.y - ai.y, nearestThreat.x - ai.x);
          }
        } else if (inBrush || (isAqua && inWater)) {
          ai.aiIntent = 'hide';
          ai.isSneaking = true;
          ai.aiTargetAngle = Math.atan2(ai.y - nearestThreat.y, ai.x - nearestThreat.x) + (Math.random() - 0.5) * 0.6;
        } else {
          ai.aiIntent = 'flee';
          ai.aiTargetAngle = Math.atan2(ai.y - nearestThreat.y, ai.x - nearestThreat.x);
        }
      } else if (climatePhase === 'warning' || climatePhase === 'drought' || isThirsty) {
        const ref = findNearestOasisOrWater(ai.x, ai.y, 18);
        if (ref) {
          ai.aiIntent = 'seek_water';
          ai.aiTargetAngle = Math.atan2(ref.y - ai.y, ref.x - ai.x);
        } else {
          const leashAngle = getBiomeLeashAngleIfDrifted(ai, b);
          ai.aiIntent = 'roam';
          ai.aiTargetAngle = leashAngle !== null ? leashAngle : normalizeAngle(ai.aiTargetAngle + (Math.random() - 0.5) * 1.4);
        }
      } else if (ai.diet === 'carnivore') {
        let prey = null;
        let bestD = ai.visionRange * 0.95;
        const step = Math.max(64, HEX_W || TILE_SIZE || 96);
        const distToWater = getDistanceToNearestWaterTile(ai.x, ai.y, 8);

        for (let j = 0; j < creatures.length; j++) {
          if (i === j) continue;
          const cand = creatures[j];
          if (!cand || cand.hp <= 0 || cand.inDen || cand.isSleeping || cand.isHidden || isHiddenByCaveStalker(ai, cand)) continue;
          if ((cand.spawnProtectTimer > 0 || cand.denBootProtectTimer > 0) || (cand.isPlayer && gracePeriodRemaining > 0)) continue;
          if (cand.diet === 'carnivore' && cand.radius >= ai.radius * 0.95) continue;
          if (isAqua && !isStarvingNoPrey) {
            const cBiome = getEffectiveBiomeAt(cand.x, cand.y);
            const cWaterDist = getDistanceToNearestWaterTile(cand.x, cand.y, 4);
            if (cBiome !== 2 && cWaterDist > step * 2.2) continue;
          }
          const d = Math.hypot(cand.x - ai.x, cand.y - ai.y);
          const detectRange = bestD * (cand.isSneaking ? 0.35 : 1.0);
          if (d < detectRange && cand.radius <= ai.radius * 1.25) {
            bestD = d;
            prey = cand;
          }
        }

        const foodChunk = findNearestFoodForCreature(ai, ai.visionRange * 0.85);
        const canSearchFoodInland = !isAqua || (isStarvingNoPrey && distToWater <= step * AQUATIC_INLAND_MAX_TILES);

        if (prey && isHungry) {
          ai.aggroTarget = prey;
          ai.aiTargetAngle = Math.atan2(prey.y - ai.y, prey.x - ai.x);
          if (bestD <= ai.radius + prey.radius + 42) {
            ai.aiIntent = 'hunt';
          } else if (bestD < 260 || inBrush || (isAqua && inWater)) {
            ai.aiIntent = 'stalk';
            ai.isSneaking = true;
          } else {
            ai.aiIntent = 'hunt';
          }
        } else if (foodChunk && isHungry && canSearchFoodInland) {
          ai.aggroTarget = null;
          ai.aiIntent = 'seek_food';
          ai.aiTargetAngle = Math.atan2(foodChunk.y - ai.y, foodChunk.x - ai.x);
        } else if (foreignTerritoryAvoidAngle !== null) {
          ai.aggroTarget = null;
          ai.aiIntent = 'roam';
          ai.aiTargetAngle = foreignTerritoryAvoidAngle;
        } else if (isAqua) {
          ai.aggroTarget = null;
          const spot = findWaterPatrolOrCoverSpot(ai, 14);
          if (spot && spot.hasCover && !inWater) {
            ai.aiIntent = 'stalk';
            ai.isSneaking = true;
            ai.aiTargetAngle = Math.atan2(spot.y - ai.y, spot.x - ai.x);
          } else if (spot) {
            ai.aiIntent = 'roam';
            ai.isSneaking = inWater && Math.random() < 0.45;
            ai.aiTargetAngle = Math.atan2(spot.y - ai.y, spot.x - ai.x);
          } else {
            if (Math.random() < 0.25) ai.riverPatrolDir *= -1;
            ai.aiIntent = 'roam';
            ai.aiTargetAngle = normalizeAngle((ai.aiTargetAngle || 0) + ai.riverPatrolDir * 0.7);
          }
        } else {
          // Land predator: hide/stalk in tall grass or under trees when not actively hunting; patrol territory when hungry
          ai.aggroTarget = null;
          if (!isHungry) {
            const coverSpot = findLandCoverSpot(ai, 480);
            if (coverSpot) {
              const dCover = Math.hypot(coverSpot.x - ai.x, coverSpot.y - ai.y);
              if (dCover < 28) {
                ai.aiIntent = 'hide';
                ai.isSneaking = true;
              } else {
                ai.aiIntent = 'stalk';
                ai.isSneaking = true;
                ai.aiTargetAngle = Math.atan2(coverSpot.y - ai.y, coverSpot.x - ai.x);
              }
            } else if (inBrush) {
              ai.aiIntent = 'hide';
              ai.isSneaking = true;
            } else {
              const leash = getBiomeLeashAngleIfDrifted(ai, b);
              ai.aiIntent = 'stalk';
              ai.isSneaking = true;
              ai.aiTargetAngle = leash !== null ? leash : normalizeAngle((ai.aiTargetAngle || 0) + (Math.random() - 0.5) * 1.3);
            }
          } else {
            const leash = getBiomeLeashAngleIfDrifted(ai, b);
            ai.aiIntent = 'roam';
            ai.aiTargetAngle = leash !== null ? leash : normalizeAngle((ai.aiTargetAngle || 0) + (Math.random() - 0.5) * 1.4);
          }
        }
      } else if (ai.diet === 'herbivore' && herbDirective) {
        ai.aiIntent = 'roam';
        ai.aiTargetAngle = herbDirective.angle;
      } else {
        const food = findNearestFoodForCreature(ai, ai.visionRange * 0.85);
        const step = Math.max(64, HEX_W || TILE_SIZE || 96);
        const distWater = getDistanceToNearestWaterTile(ai.x, ai.y, 8);
        const canHerbOrOmniTakeFood = !isAqua || (isStarvingNoPrey && distWater <= step * AQUATIC_INLAND_MAX_TILES);

        if (food && isHungry && canHerbOrOmniTakeFood) {
          ai.aiIntent = 'seek_food';
          ai.aiTargetAngle = Math.atan2(food.y - ai.y, food.x - ai.x);
        } else if (isAqua) {
          const spot = findWaterPatrolOrCoverSpot(ai, 14);
          if (spot) {
            ai.aiIntent = 'roam';
            ai.isSneaking = inWater && Math.random() < 0.35;
            ai.aiTargetAngle = Math.atan2(spot.y - ai.y, spot.x - ai.x);
          } else {
            if (Math.random() < 0.25) ai.riverPatrolDir *= -1;
            ai.aiIntent = 'roam';
            ai.aiTargetAngle = normalizeAngle((ai.aiTargetAngle || 0) + ai.riverPatrolDir * 0.7);
          }
        } else if (isFullAndSafe && (inBrush || (isAqua && inWater))) {
          ai.aiIntent = 'hide';
          ai.isSneaking = true;
        } else {
          const leashAngle = getBiomeLeashAngleIfDrifted(ai, b);
          ai.aiIntent = 'roam';
          ai.aiTargetAngle = leashAngle !== null ? leashAngle : normalizeAngle(ai.aiTargetAngle + (Math.random() - 0.5) * 1.4);
        }
      }
    }

    if (ai.aggroTarget && ai.aggroTarget.hp > 0 && !ai.aggroTarget.inDen && !ai.aggroTarget.isSleeping && !ai.aggroTarget.isHidden && !isHiddenByCaveStalker(ai, ai.aggroTarget)) {
      const targetDist = Math.hypot(ai.aggroTarget.x - ai.x, ai.aggroTarget.y - ai.y);
      if (targetDist <= ai.visionRange * 1.05) {
        ai.aiTargetAngle = Math.atan2(ai.aggroTarget.y - ai.y, ai.aggroTarget.x - ai.x);
      } else {
        ai.aggroTarget = null;
      }
    }

    const diff = normalizeAngle(ai.aiTargetAngle - ai.angle);
    const maxStep = (ai.turnRate || 2.4) * dt;
    ai.angle = Math.abs(diff) <= maxStep ? ai.aiTargetAngle : normalizeAngle(ai.angle + Math.sign(diff) * maxStep);

    const activeTarget = ai.aggroTarget || (ai.aiIntent === 'defend' ? nearestThreat : null);
    const activeTargetDist = activeTarget ? Math.hypot(activeTarget.x - ai.x, activeTarget.y - ai.y) : Infinity;
    executeAICombatAction(ai, activeTarget, activeTargetDist, nearestThreat, nearestThreatDist);

    let spdMult = inWater ? getAquaticWaterSpeedMult(ai.aquatic) : getAquaticLandSpeedMult(ai.aquatic);
    if (isLowHpWounded(ai)) spdMult *= 0.72;
    if ((ai.unlockedSkills || []).includes('carn_bloodtrail') && !ai.aggroTarget && isNearBloodTrail(ai, 95)) {
      spdMult *= 1.15;
    }

    const aiMoveScale = 0.75;
    const aiStamScale = 0.75;
    let paceFactor = 0.72;
    if (ai.aiIntent === 'hide') paceFactor = 0.0;
    else if (ai.aiIntent === 'stalk') paceFactor = 0.55;
    else if (ai.aiIntent === 'hunt' || ai.aiIntent === 'flee') paceFactor = 1.15;
    else if (ai.aiIntent === 'seek_food' || ai.aiIntent === 'seek_water') paceFactor = 0.88;

    const aiSprinting = (ai.aiIntent === 'hunt' || ai.aiIntent === 'flee') && ai.stamina > 18 && paceFactor > 1.0;
    if (aiSprinting) {
      ai.stamina = Math.max(0, ai.stamina - 14 * aiStamScale * dt);
      paceFactor = 1.32;
    } else {
      const regenMult = (ai.unlockedSkills || []).includes('herb_thickhide') ? 1.2 : 1.0;
      ai.stamina = Math.min(ai.maxStamina, ai.stamina + (paceFactor > 0.1 ? 6 : 13) * aiStamScale * regenMult * dt);
    }

    const aiHillMult = getHillClimbMultiplier(ai);
    const aiSpdBoost = (ai.speedBoost || 0) * aiMoveScale;
    const aiBaseWithoutSpeedEvo = Math.max(48, ((ai.maxSpeed || 154) - (ai.speedBoost || 0)) * aiMoveScale);
    const aiAdjustedSpeed = Math.max(36, aiBaseWithoutSpeedEvo * aiHillMult + aiSpdBoost);

    const spd = aiAdjustedSpeed * spdMult * paceFactor;
    ai.vx += (Math.cos(ai.angle) * spd - ai.vx) * Math.min(1, dt * 6);
    ai.vy += (Math.sin(ai.angle) * spd - ai.vy) * Math.min(1, dt * 6);
    const nextAX = ai.x + ai.vx * dt;
    const nextAY = ai.y + ai.vy * dt;
    if (typeof isCliffWallBlocked !== 'function' || !isCliffWallBlocked(ai.x, ai.y, nextAX, nextAY, ai.radius)) {
      ai.x = nextAX;
      ai.y = nextAY;
    } else {
      ai.aiTargetAngle = normalizeAngle((ai.aiTargetAngle || 0) + Math.PI * 0.65);
      ai.aiTimer = 0.4;
    }
    ai.walkPhase = (ai.walkPhase || 0) + Math.hypot(ai.vx, ai.vy) * 0.065 * dt;
  }

  cleanupDeadCreatures();
  resolveCreatureCollisions();
  recoverTileEnergy(simDt);
  for (let i = 0; i < creatures.length; i++) {
    const c = creatures[i];
    if (!c || c.hp <= 0 || c.inDen) continue;
    resolveObstacleCollisions(c);
  }
  revealAround(player.x, player.y, player.visionRange);

  for (let i = bloodSpots.length - 1; i >= 0; i--) {
    bloodSpots[i].life -= dt;
    if (bloodSpots[i].life <= 0) bloodSpots.splice(i, 1);
  }

  for (let i = ripples.length - 1; i >= 0; i--) {
    const rp = ripples[i];
    rp.r += 110 * dt;
    rp.alpha -= 0.9 * dt;
    if (rp.alpha <= 0 || rp.r >= (rp.maxR || 120)) ripples.splice(i, 1);
  }

  for (let i = breedPulses.length - 1; i >= 0; i--) {
    const bp = breedPulses[i];
    bp.r += 140 * dt;
    bp.alpha -= 1.1 * dt;
    if (bp.alpha <= 0) breedPulses.splice(i, 1);
  }

  for (let i = meats.length - 1; i >= 0; i--) {
    meats[i].life -= simDt;
    if (meats[i].life <= 0) meats.splice(i, 1);
  }

  regenTimer += simDt;
  if (regenTimer >= 0.45) {
    regenTimer = 0;
    const cap = getTargetPlantCap();
    if (plants.length < cap) {
      spawnSinglePlant(climatePhase === 'drought');
    }
  }

  updateOmniDietHUD(player);
  updateBottomHotbarCooldowns();
  const climateLabel = climatePhase === 'drought'
    ? `Climate: Drought (${Math.ceil(climateTimer)}s)`
    : (climatePhase === 'warning' ? `Climate: Drought Warning (${Math.ceil(climateTimer)}s)` : 'Climate: Normal');
  document.getElementById('droughtStatus').textContent = climateLabel;
  document.getElementById('droughtStatus').style.color = climatePhase === 'drought' ? '#e6a23c' : (climatePhase === 'warning' ? '#f2d06b' : '#8ce673');
  autoSaveProgressTick(dt);
  if (Array.isArray(remoteCreaturesList) && remoteCreaturesList.length > 0) {
    const blend = 1 - Math.exp(-14 * dt);
    for (let rc of remoteCreaturesList) {
      if (!rc) continue;
      if (typeof rc.vx === 'number' && typeof rc.vy === 'number') {
        rc.x += rc.vx * dt;
        rc.y += rc.vy * dt;
      }
      if (typeof rc.targetX === 'number' && typeof rc.targetY === 'number') {
        rc.x += (rc.targetX - rc.x) * blend;
        rc.y += (rc.targetY - rc.y) * blend;
      }
      if (typeof rc.targetAngle === 'number') {
        const adiff = normalizeAngle(rc.targetAngle - (rc.angle || 0));
        rc.angle = normalizeAngle((rc.angle || 0) + adiff * blend);
      }
      if (typeof rc.emoteTimer === 'number' && rc.emoteTimer > 0) {
        rc.emoteTimer = Math.max(0, rc.emoteTimer - dt);
        if (rc.emoteTimer <= 0) rc.emote = null;
      }
    }
  }
  document.getElementById('survivalTimer').textContent = `Active: ${activeSurvivalHours.toFixed(2)}h / ${nextPointIntervalHours}h`;
  coordsEl.textContent = `X: ${Math.round(player.x)}, Y: ${Math.round(player.y)}`;
}

function drawWorldMapOverlay(player) {
  ctx.save();
  ctx.fillStyle = 'rgba(12, 15, 20, 0.94)';
  ctx.fillRect(0, 0, W, H);

  const pad = 48;
  const baseSize = Math.max(120, Math.min(W - pad * 2, H - pad * 2));
  const mapZoom = Math.max(0.65, Math.min(4.5, worldMapView.zoom || 1.0));
  const size = baseSize * mapZoom;

  const maxPanX = Math.max(size * 0.55, W * 0.45);
  const maxPanY = Math.max(size * 0.55, H * 0.45);
  worldMapView.panX = Math.max(-maxPanX, Math.min(maxPanX, worldMapView.panX || 0));
  worldMapView.panY = Math.max(-maxPanY, Math.min(maxPanY, worldMapView.panY || 0));

  const ox = (W - size) / 2 + worldMapView.panX;
  const oy = (H - size) / 2 + worldMapView.panY;
  const hexScale = size / Math.max(WORLD_W, WORLD_H);
  const mapHexR = Math.max(1.2, HEX_R * hexScale);

  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const idx = r * GRID_COLS + c;
      const b = mapData.tiles[idx];
      const hc = getHexCenter(c, r);
      const mx = ox + hc.x * hexScale;
      const my = oy + hc.y * hexScale;
      if (mx + mapHexR * 2 < 0 || mx - mapHexR * 2 > W || my + mapHexR * 2 < 0 || my - mapHexR * 2 > H) continue;
      ctx.fillStyle = exploredTiles[idx] ? (BIOME_COLORS[b] || '#2d4739') : '#191d24';
      tracePointyHexPath(mx, my, mapHexR + 0.35);
      ctx.fill();
    }
  }

  ctx.strokeStyle = 'rgba(255, 107, 107, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ox, oy, (WORLD_W / Math.max(WORLD_W, WORLD_H)) * size, (WORLD_H / Math.max(WORLD_W, WORLD_H)) * size);

  if (player) {
    const px = ox + (player.x / Math.max(WORLD_W, WORLD_H)) * size;
    const py = oy + (player.y / Math.max(WORLD_W, WORLD_H)) * size;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(4, 5 * Math.min(1.6, mapZoom)), 0, Math.PI * 2);
    ctx.fillStyle = '#6fd199';
    ctx.fill();
  }

  ctx.fillStyle = '#e6e8ec';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `World Map (${Math.round(mapZoom * 100)}%) — Scroll to Zoom | Drag to Pan | Press ${formatKeyCode(keybinds.openMap)} to Close`,
    W / 2,
    28
  );
  ctx.restore();
}

function render() {
  if (mode === 'edit') {
    drawEditor();
  } else {
    const player = creatures[0];
    if (player) {
      if (view3D) drawPlay25D(player);
      else drawPlay2D(player);
      if (showWorldMap) drawWorldMapOverlay(player);
      if (activeUnifiedTab === 'appearance' &&
          document.getElementById('unifiedMenuModal').style.display === 'flex' &&
          draftCustomLook) {
        const prevCanvas = document.getElementById('appearancePreview');
        if (prevCanvas) drawAppearancePreviewCanvas(prevCanvas, player, draftCustomLook);
      }
    }
  }
}

let lastFrameTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  try {
    if (mode === 'play') { updatePlay(dt); if (typeof sendLivePlayerTick === 'function') sendLivePlayerTick(dt); }
    render();
  } catch (err) {
    console.error('Loop frame error:', err);
  }
  requestAnimationFrame(loop);
}


// --- OPTIONAL LIVE MULTIPLAYER SERVER SYNC (UP TO 75 CREATURES) ---
// Set window.LIVE_SERVER_WS_URL = 'wss://your-server-domain' before loading main.js to connect to a live Node WebSocket room.
let liveWs = null;
let liveSyncAccum = 0;
let liveWorldStateAccum = 0;
let liveReconnectTimer = null;
let hasAnnouncedLiveConnect = false;

function scheduleLiveReconnect() {
  if (liveReconnectTimer) return;
  liveReconnectTimer = setTimeout(() => {
    liveReconnectTimer = null;
    if (!liveWs && window.LIVE_SERVER_WS_URL) {
      initLiveServerSync();
    }
  }, 2500);
}

function initLiveServerSync() {
  const wsUrl = window.LIVE_SERVER_WS_URL;
  if (!wsUrl || typeof WebSocket === 'undefined') return;
  if (liveWs && (liveWs.readyState === WebSocket.OPEN || liveWs.readyState === WebSocket.CONNECTING)) return;
  try {
    const socket = new WebSocket(wsUrl);
    liveWs = socket;
    socket.addEventListener('open', () => {
      if (!hasAnnouncedLiveConnect) {
        hasAnnouncedLiveConnect = true;
        showBanner('Connected to live multiplayer server.', '#6fd199', 4000);
      }
      const pNow = creatures[0];
      socket.send(JSON.stringify({
        type: 'join',
        creatureId: pNow?.id,
        account: currentAccountName || pNow?.name || 'Guest',
        archKey: pNow?.archKey || currentPlayerArch,
        radius: Number(pNow?.radius) > 0 ? Number(pNow.radius) : 21,
        maxSpeed: Number(pNow?.maxSpeed) > 0 ? Number(pNow.maxSpeed) : 154,
        efficiency: Number(pNow?.efficiency) > 0 ? Number(pNow.efficiency) : 1.0,
        maxCreatures: 75
      }));
    });
    socket.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'world_snapshot' && msg.world && typeof msg.world === 'object') {
          if (Array.isArray(msg.world.dens) && msg.world.dens.length > 0) {
            dens = msg.world.dens;
          }
          if (Array.isArray(msg.world.elevation) && Array.isArray(mapData?.elevation) && msg.world.elevation.length === mapData.elevation.length) {
            for (let idx = 0; idx < mapData.elevation.length; idx++) {
              const v = Number(msg.world.elevation[idx]);
              if (!Number.isNaN(v)) mapData.elevation[idx] = Math.max(-4, Math.min(4, v));
            }
          }
        } else if (msg.type === 'elevation_delta' && typeof msg.idx === 'number' && typeof msg.elev === 'number') {
          if (Array.isArray(mapData?.elevation) && msg.idx >= 0 && msg.idx < mapData.elevation.length) {
            mapData.elevation[msg.idx] = Math.max(-4, Math.min(4, Math.round(msg.elev)));
          }
        } else if (msg.type === 'world_sync' && Array.isArray(msg.remoteCreatures) && mode === 'play') {
          syncMultiplayerGroupStateFromServer(msg.remoteCreatures);
          const localP = creatures[0];
          if (!localP) return;
          const buddies = creatures.filter((c, idx) => idx > 0 && (c.isHerdMember || (c.isFriend && !c.isRemotePlayer)));
          const activeRemotes = filterActiveLiveRemotes(msg.remoteCreatures, localP);
          const cappedRemote = activeRemotes.slice(0, Math.max(0, 75 - buddies.length));
          const merged = [localP, ...buddies];
          const connSet = new Set(connectedGroupMemberIds.map(String));

          for (const rc of cappedRemote) {
            const rcId = String(rc.id);
            const selectedSetSync = new Set((accountGroupSelectedIds || []).map(String));
            const inMyGroup = Boolean(accountGroupEnabled) && (
              connSet.has(rcId) ||
              (playerGroupId && rc.groupId && rc.groupId === playerGroupId) ||
              (selectedSetSync.has(rcId) && Boolean(rc.groupEnabled))
            );
            const safeRadius = Number(rc.radius) > 0 && Number.isFinite(Number(rc.radius)) ? Number(rc.radius) : 21;
            const safeMaxSpeed = Number(rc.maxSpeed) > 0 && Number.isFinite(Number(rc.maxSpeed)) ? Number(rc.maxSpeed) : 154;
            const safeEfficiency = Number(rc.efficiency) > 0 && Number.isFinite(Number(rc.efficiency)) ? Number(rc.efficiency) : 1.0;

            const prevRc = Array.isArray(remoteCreaturesList)
              ? remoteCreaturesList.find(existing => existing && String(existing.id) === rcId)
              : null;
            const incomingX = typeof rc.x === 'number' && Number.isFinite(rc.x) ? rc.x : 6000;
            const incomingY = typeof rc.y === 'number' && Number.isFinite(rc.y) ? rc.y : 6000;
            const incomingAngle = typeof rc.angle === 'number' && Number.isFinite(rc.angle) ? rc.angle : 0;
            const remoteCreature = {
              ...rc,
              x: prevRc && typeof prevRc.x === 'number' ? prevRc.x : incomingX,
              y: prevRc && typeof prevRc.y === 'number' ? prevRc.y : incomingY,
              targetX: incomingX,
              targetY: incomingY,
              angle: prevRc && typeof prevRc.angle === 'number' ? prevRc.angle : incomingAngle,
              targetAngle: incomingAngle,
              id: rcId,
              isPlayer: false,
              isRemotePlayer: true,
              isFriend: Boolean(inMyGroup),
              isHidden: inMyGroup ? false : Boolean(rc.isHidden),
              name: rc.name || 'Player',
              diet: rc.diet || 'omnivore',
              archKey: rc.archKey || 'omnivore_land',
              lineageMark: rc.lineageMark || 'crest',
              radius: safeRadius,
              maxSpeed: safeMaxSpeed,
              efficiency: safeEfficiency,
              x: typeof rc.x === 'number' && Number.isFinite(rc.x) ? rc.x : 6000,
              y: typeof rc.y === 'number' && Number.isFinite(rc.y) ? rc.y : 6000,
              angle: typeof rc.angle === 'number' && Number.isFinite(rc.angle) ? rc.angle : 0,
              vx: Number.isFinite(Number(rc.vx)) ? Number(rc.vx) : 0,
              vy: Number.isFinite(Number(rc.vy)) ? Number(rc.vy) : 0,
              hp: typeof rc.hp === 'number' && Number.isFinite(rc.hp) ? rc.hp : 100,
              maxHp: typeof rc.maxHp === 'number' && rc.maxHp > 0 ? rc.maxHp : 100,
              stamina: typeof rc.stamina === 'number' && Number.isFinite(rc.stamina) ? rc.stamina : 100,
              maxStamina: typeof rc.maxStamina === 'number' && rc.maxStamina > 0 ? rc.maxStamina : 100,
              water: typeof rc.water === 'number' && Number.isFinite(rc.water) ? rc.water : 100,
              maxWater: typeof rc.maxWater === 'number' && rc.maxWater > 0 ? rc.maxWater : 100,
              aquatic: typeof rc.aquatic === 'number' && Number.isFinite(rc.aquatic) ? rc.aquatic : 0.15,
              rearArmor: typeof rc.rearArmor === 'number' && Number.isFinite(rc.rearArmor) ? rc.rearArmor : 0,
              customLook: rc.customLook && typeof rc.customLook === 'object' ? rc.customLook : null
            };
            if (typeof ensureCustomLook === 'function') {
              ensureCustomLook(remoteCreature);
            }
            merged.push(remoteCreature);
          }
          if (typeof msg.climatePhase === 'string') {
            climatePhase = msg.climatePhase;
          }
          if (typeof msg.climateTimer === 'number' && Number.isFinite(msg.climateTimer)) {
            climateTimer = msg.climateTimer;
          }
          const localOnly = creatures.filter(c => c && !c.isRemotePlayer);
          const nextLocal = localOnly.length > 0 ? localOnly : [localP];
          const syncedRemotes = merged.slice(1).map(rc => ({
            ...rc,
            isRemotePlayer: true,
            isRemoteGroupMember: Boolean(rc.isFriend)
          }));
          remoteCreaturesList = syncedRemotes;
          creatures = nextLocal;
          if (activeUnifiedTab === 'account' && isInventoryMenuOpen()) {
            renderAccountPane();
          }
        }
      } catch {}
    });
    socket.addEventListener('close', () => {
      if (liveWs === socket) liveWs = null;
      connectedGroupMemberIds = [];
      connectedGroupMemberNames = [];
      latestOnlineRemotePlayers = [];
      scheduleLiveReconnect();
    });
    socket.addEventListener('error', () => {
      if (liveWs === socket) liveWs = null;
      scheduleLiveReconnect();
    });
  } catch {
    scheduleLiveReconnect();
  }
}

function sendLivePlayerTick(dt) {
  if (!liveWs || liveWs.readyState !== WebSocket.OPEN || mode !== 'play') return;
  liveSyncAccum += dt;
  liveWorldStateAccum += dt;
  if (liveSyncAccum < 0.05) return; // 20 Hz lightweight state push
  liveSyncAccum = 0;
  const p = creatures[0];
  if (!p) return;
  liveWs.send(JSON.stringify({
    type: 'player_tick',
    id: p.id,
    name: (currentAccountName && currentAccountName.trim()) ? currentAccountName.trim() : (p.name || 'Player'),
    account: (currentAccountName && currentAccountName.trim()) ? currentAccountName.trim() : (p.name || 'Player'),
    diet: p.diet,
    archKey: p.archKey || currentPlayerArch,
    lineageMark: p.lineageMark || 'crest',
    radius: Number(p.radius) > 0 ? Number(p.radius) : 21,
    maxSpeed: Number(p.maxSpeed) > 0 ? Number(p.maxSpeed) : 154,
    efficiency: Number(p.efficiency) > 0 ? Number(p.efficiency) : 1.0,
    x: Number((p.x || 0).toFixed(2)),
    y: Number((p.y || 0).toFixed(2)),
    angle: Number((p.angle || 0).toFixed(3)),
    vx: Number((p.vx || 0).toFixed(1)),
    vy: Number((p.vy || 0).toFixed(1)),
    hp: Math.round(p.hp || 0),
    maxHp: Math.round(p.maxHp || 100),
    stamina: Math.round(p.stamina ?? 100),
    maxStamina: Math.round(p.maxStamina ?? 100),
    water: Math.round(p.water ?? 100),
    maxWater: Math.round(p.maxWater ?? 100),
    aquatic: Number((p.aquatic ?? 0.15).toFixed(2)),
    rearArmor: Number((p.rearArmor ?? 0).toFixed(2)),
    customLook: p.customLook || null,
    groupEnabled: Boolean(accountGroupEnabled),
    groupSelectedIds: accountGroupSelectedIds,
    eatingTimer: Number(p.eatingTimer) || 0,
    eatingDuration: Number(p.eatingDuration) || 0,
    eatingKind: p.eatingKind || null,
    isHidden: Boolean(p.isHidden),
    isSneaking: Boolean(p.isSneaking),
    inDen: Boolean(p.inDen),
    emote: p.emote || null
  }));
  if (liveWorldStateAccum >= 1.5) {
    liveWorldStateAccum = 0;
    liveWs.send(JSON.stringify({
      type: 'world_state_update',
      world: {
        dens: Array.isArray(dens) ? dens.map(d => ({ id: d.id, ownerAccount: d.ownerAccount, x: Math.round(d.x), y: Math.round(d.y), r: d.r })) : [],
        elevation: Array.isArray(mapData?.elevation) ? mapData.elevation : null
      }
    }));
  }
}

initLiveServerSync();

async function loadActiveServerMapOrFallback() {
  try {
    const res = await fetch(`./active_map.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res && res.ok) {
      const text = await res.text();
      if (parseAndApplyMapJson(text, 'active_map.json')) {
        return true;
      }
    }
  } catch {}
  return restoreLastLoadedMapOnStartup();
}

(async () => {
  await loadActiveServerMapOrFallback();
  refreshKeybindLabels();
  setMode('play');
})();

if (typeof W === 'number' && typeof H === 'number') { mouseScreen.x = W / 2; mouseScreen.y = H / 2; }
requestAnimationFrame(loop);

window.addEventListener('pagehide', () => {
  try { saveAccountSession(false); } catch {}
});
window.addEventListener('beforeunload', () => {
  try { saveAccountSession(false); } catch {}
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    try { saveAccountSession(false); } catch {}
  }
});
