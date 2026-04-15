/**
 * Kub Dash — куб/корабль, волнообразный пол, сложность, зомби и выстрелы.
 */

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const overlay = document.getElementById("overlay");
const runStatsEl = document.getElementById("run-stats");
const leaderboardEl = document.getElementById("leaderboard");
const goTitleEl = document.getElementById("go-title");
const goSubEl = document.getElementById("go-sub");
const mainMenuOverlay = document.getElementById("main-menu-overlay");
const btnMmNew = document.getElementById("btn-mm-new");
const btnMmSkins = document.getElementById("btn-mm-skins");
const btnMmRecords = document.getElementById("btn-mm-records");
const btnChangeName = document.getElementById("btn-change-name");
const nameOverlay = document.getElementById("name-overlay");
const nameInput = document.getElementById("name-input");
const namePasswordInput = document.getElementById("name-password");
const nameStatusEl = document.getElementById("name-status");
const nameOk = document.getElementById("name-ok");
const nameCancel = document.getElementById("name-cancel");
const playerTagEl = document.getElementById("player-tag");
const recordsOverlay = document.getElementById("records-overlay");
const recordsListEl = document.getElementById("records-list");
const recordsClose = document.getElementById("records-close");
const btnNewGame = document.getElementById("btn-new-game");
const btnToMenu = document.getElementById("btn-to-menu");
const btnToggleOverlay = document.getElementById("btn-toggle-overlay");
const btnShowOverlay = document.getElementById("btn-show-overlay");
const skinsOverlay = document.getElementById("skins-overlay");
const skinsListEl = document.getElementById("skins-list");
const skinsClose = document.getElementById("skins-close");
const pointsDisplayEl = document.getElementById("points-display");
const hintEl = document.getElementById("hint");
const mobileControlsEl = document.getElementById("mobile-controls");
const mobileJumpBtn = document.getElementById("mobile-jump");
const mobileShootBtn = document.getElementById("mobile-shoot");

/** Запланирован старт после ввода имени */
let pendingNewGameAfterName = false;
const IS_MOBILE_INPUT =
  window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;

const W = canvas.width;
const H = canvas.height;

const METER_SCALE = 12;
const DIFFICULTY_EVERY_M = 200;
/** Пройдена дистанция — уровень завершён */
const FINISH_DISTANCE_M = 2000;
const POINTS_PER_LEVEL_CLEAR = 5;
const SKIN_PRICE_POINTS = 20;
const LS_POINTS = "kubdash_points_v1";
const LS_SKINS_OWNED = "kubdash_skins_owned_v1";
const LS_SKIN_SELECTED = "kubdash_skin_selected_v1";
const LS_PLAYER_NAME = "kubdash_player_name_v1";

/** Код → очки (многоразово) */
const PROMO_CODES = {
  "332211": 10,
};
let authPassword = "";

const SHIP_HIT_INSET = 5;

/** @type {{ id: string; name: string; cost: number; cube: [string, string]; ship: [string, string] }[]} */
const SKINS = [
  {
    id: "default",
    name: "Классика",
    cost: 0,
    cube: ["#5eb8ff", "#e8f4ff"],
    ship: ["#7cfbff", "#b8fff9"],
  },
  {
    id: "emerald",
    name: "Изумруд",
    cost: SKIN_PRICE_POINTS,
    cube: ["#3ecf8e", "#c8ffe8"],
    ship: ["#5dff9e", "#b8ffd9"],
  },
  {
    id: "sunset",
    name: "Закат",
    cost: SKIN_PRICE_POINTS,
    cube: ["#ff8c69", "#ffe0d4"],
    ship: ["#ffb347", "#ffe8c8"],
  },
  {
    id: "violet",
    name: "Неон",
    cost: SKIN_PRICE_POINTS,
    cube: ["#b388ff", "#f0e6ff"],
    ship: ["#d4a5ff", "#f5e9ff"],
  },
  {
    id: "gold",
    name: "Золото",
    cost: SKIN_PRICE_POINTS,
    cube: ["#e8c547", "#fff8dc"],
    ship: ["#ffd56b", "#fff5d6"],
  },
];

/** Базовая линия «пола»; сдвиг только ступенями (целые кубы) */
const BASE_GROUND_Y = H - 58;
const TERRAIN_MAX_LEVEL = 12;
/** Высота коридора корабля — зазор для полёта между шипами */
const CHANNEL_H = Math.min(468, H * 0.76);

const PLAYER_W = 32;
const PLAYER_H = 32;
const ZOMBIE_W = PLAYER_W * 2;
const ZOMBIE_H = PLAYER_H * 2;
const PLAYER_SCREEN_X = 260;

const GRAVITY = 2200;
const JUMP_V = -520;
const JUMP_BOOST = -680;
const DOUBLE_TAP_MS = 380;

const SHIP_GRAVITY = 1350;
const SHIP_THRUST = 3200;
const SHIP_VY_MAX = 480;

const SCROLL_BASE = 240;
const SCROLL_PER_TIER = 26;
const SPIN_TURNS_PER_SEC = 1.35;

const BULLET_W = 14;
const BULLET_H = 5;
const BULLET_SPEED = 520;
const SHOOT_COOLDOWN_MS = 220;

const SPAWN_AHEAD = 1600;
const CULL_BEHIND = 700;

/** @type {'cube' | 'ship'} */
let playerMode = "cube";
let spaceKeyHeld = false;
let mouseLeftHeld = false;
function thrustHeld() {
  return spaceKeyHeld || mouseLeftHeld;
}

let lastJumpTapMs = 0;
let airBoostUsed = false;
let playerSpin = 0;

let zombiesKilledThisRun = 0;
let lastShotMs = 0;

/** @type {{ x: number; y: number; w: number; h: number }[]} */
let bullets = [];

/** @type {'menu' | 'playing' | 'gameover' | 'won'} */
let state = "menu";
let cameraScroll = 0;
let playerY = 0;
let playerVy = 0;
let grounded = true;

let spawnPhase = "cube";
let shipChunksLeft = 0;

/** @type {any[]} */
let obstacles = [];

let lastSpawnEndX = 420;
let lastSpawnMeta = null;
let lastTime = performance.now();

/** Ступени рельефа: x — мир, level — сколько кубов вверх от базы (пол выше на level×PLAYER_H) */
let terrainSteps = [{ x: -1e9, level: 0 }];
let currentTerrainLevel = 0;

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function groundLevelAt(wx) {
  let lv = 0;
  for (const s of terrainSteps) {
    if (s.x <= wx) lv = s.level;
  }
  return lv;
}

function groundYAt(wx) {
  const gy = BASE_GROUND_Y - groundLevelAt(wx) * PLAYER_H;
  return Math.min(H - 20, Math.max(H * 0.38, gy));
}

function ceilingYAt(wx) {
  return groundYAt(wx) - CHANNEL_H;
}

function metersNow() {
  return cameraScroll / METER_SCALE;
}

function difficultyTier() {
  return Math.floor(metersNow() / DIFFICULTY_EVERY_M);
}

/** Текущая скорость прокрутки мира */
function currentScrollSpeed() {
  return SCROLL_BASE + difficultyTier() * SCROLL_PER_TIER;
}

/** Слегка ужимает зазоры на высоких уровнях (без резкого /3 — он делал проходы невозможными) */
function gapDifficultyMul() {
  return Math.pow(0.965, difficultyTier());
}

/** Минимальный горизонтальный зазор в мире: время на реакцию + короткий прыжок при текущей скорости */
function minComfortGapWorld() {
  const v = currentScrollSpeed();
  return 84 + v * 0.38;
}

function loadPoints() {
  const n = parseInt(localStorage.getItem(LS_POINTS) || "0", 10);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

function savePoints(p) {
  localStorage.setItem(LS_POINTS, String(Math.max(0, p)));
  updatePointsDisplay();
}

/** @returns {{ ok: boolean; msg: string }} */
function redeemPromoCode(raw) {
  const key = String(raw ?? "")
    .trim()
    .replace(/\s+/g, "");
  if (!key) return { ok: false, msg: "Введите код" };
  const pts = PROMO_CODES[key];
  if (pts == null) return { ok: false, msg: "Неверный код" };
  addPoints(pts);
  if (skinsListEl && skinsOverlay && !skinsOverlay.classList.contains("hidden")) {
    renderSkinsPanel();
  }
  return { ok: true, msg: `+${pts} очков` };
}

function getPlayerName() {
  return (localStorage.getItem(LS_PLAYER_NAME) || "").trim();
}

function normalizePlayerName(raw) {
  return String(raw ?? "")
    .trim()
    .replace(/[\r\n]+/g, " ")
    .slice(0, 24);
}

async function apiJson(url, options) {
  const r = await fetch(url, options);
  let data = null;
  try {
    data = await r.json();
  } catch {
    data = null;
  }
  if (!r.ok || !data || data.ok === false) {
    const msg = (data && data.error) || "Ошибка сети";
    throw new Error(msg);
  }
  return data;
}

async function authLoginOrRegister(name, password) {
  return apiJson("/api/auth/login-or-register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, password }),
  });
}

async function postRunRecord(entry) {
  if (!authPassword || !getPlayerName()) return;
  try {
    await apiJson("/api/records", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: getPlayerName(),
        password: authPassword,
        ...entry,
      }),
    });
  } catch {
    /* ignore */
  }
}

async function fetchTopRecords(limit = 10) {
  const data = await apiJson(`/api/records/top?limit=${limit}`, { method: "GET" });
  return Array.isArray(data.records) ? data.records : [];
}

async function fetchMyRecords(name, limit = 15) {
  const data = await apiJson(
    `/api/records/my/${encodeURIComponent(name)}?limit=${limit}`,
    { method: "GET" }
  );
  return Array.isArray(data.records) ? data.records : [];
}

function setPlayerNameLocal(raw) {
  const s = normalizePlayerName(raw);
  if (!s) return false;
  localStorage.setItem(LS_PLAYER_NAME, s);
  updatePlayerTagDisplay();
  return true;
}

function updatePlayerTagDisplay() {
  const n = getPlayerName();
  if (playerTagEl) playerTagEl.textContent = n ? `Игрок: ${n}` : "Игрок: —";
}

function openNameOverlay() {
  if (!nameOverlay) return;
  nameOverlay.classList.remove("hidden");
  if (nameInput) {
    nameInput.value = getPlayerName();
    nameInput.focus();
    nameInput.select();
  }
  if (namePasswordInput) namePasswordInput.value = "";
  if (nameStatusEl) {
    nameStatusEl.textContent = "";
    nameStatusEl.style.color = "#c9b8ff";
  }
  updateMobileControlsVisibility();
}

function closeNameOverlay() {
  if (nameOverlay) nameOverlay.classList.add("hidden");
  pendingNewGameAfterName = false;
  updateMobileControlsVisibility();
}

async function confirmNameDialog() {
  const name = normalizePlayerName(nameInput ? nameInput.value : "");
  const password = String(namePasswordInput ? namePasswordInput.value : "").trim();
  if (!name) {
    if (nameStatusEl) {
      nameStatusEl.textContent = "Введите имя";
      nameStatusEl.style.color = "#ff9a9a";
    }
    return;
  }
  if (password.length < 4) {
    if (nameStatusEl) {
      nameStatusEl.textContent = "Пароль: минимум 4 символа";
      nameStatusEl.style.color = "#ff9a9a";
    }
    return;
  }
  if (nameStatusEl) {
    nameStatusEl.textContent = "Проверка аккаунта...";
    nameStatusEl.style.color = "#c9b8ff";
  }
  try {
    const result = await authLoginOrRegister(name, password);
    setPlayerNameLocal(name);
    authPassword = password;
    if (nameStatusEl) {
      nameStatusEl.textContent = result.created
        ? "Новый аккаунт создан"
        : "Вход выполнен";
      nameStatusEl.style.color = "#7cfc9a";
    }
    const go = pendingNewGameAfterName;
    pendingNewGameAfterName = false;
    if (nameOverlay) nameOverlay.classList.add("hidden");
    updateMobileControlsVisibility();
    if (go) startGame();
  } catch (err) {
    if (nameStatusEl) {
      nameStatusEl.textContent = err && err.message ? err.message : "Ошибка входа";
      nameStatusEl.style.color = "#ff9a9a";
    }
  }
}

function tryRequestNewGame() {
  if (!getPlayerName() || !authPassword) {
    pendingNewGameAfterName = true;
    openNameOverlay();
    return;
  }
  startGame();
}

function mainMenuOpen() {
  return mainMenuOverlay && !mainMenuOverlay.classList.contains("hidden");
}

function nameOverlayOpen() {
  return nameOverlay && !nameOverlay.classList.contains("hidden");
}

async function renderMyRecords() {
  if (!recordsListEl) return;
  const me = getPlayerName();
  recordsListEl.innerHTML = "";
  if (!me) {
    const li = document.createElement("li");
    li.textContent = "Введите имя в главном меню.";
    recordsListEl.appendChild(li);
    return;
  }
  let mine = [];
  try {
    mine = await fetchMyRecords(me, 15);
  } catch {
    mine = [];
  }
  if (mine.length === 0) {
    const li = document.createElement("li");
    li.textContent = "Пока нет записей.";
    recordsListEl.appendChild(li);
    return;
  }
  mine.forEach((e, i) => {
    const li = document.createElement("li");
    const tag = e.finish ? " ★" : "";
    li.textContent = `${i + 1}. ${e.m} м — зомби: ${e.z ?? 0}${tag}`;
    recordsListEl.appendChild(li);
  });
}

let promoFeedbackTimer = 0;
function showPromoFeedback(text, ok) {
  const fb = document.getElementById("promo-feedback");
  if (!fb) return;
  fb.textContent = text;
  fb.style.color = ok ? "#7cfc9a" : "#ff9a9a";
  clearTimeout(promoFeedbackTimer);
  promoFeedbackTimer = window.setTimeout(() => {
    fb.textContent = "";
  }, 4000);
}

function applyPromoFromInput() {
  const el = document.getElementById("promo-input");
  const r = redeemPromoCode(el ? el.value : "");
  showPromoFeedback(r.msg, r.ok);
  if (r.ok && el) el.value = "";
}

function addPoints(n) {
  savePoints(loadPoints() + n);
}

function updatePointsDisplay() {
  if (pointsDisplayEl) pointsDisplayEl.textContent = `Очки: ${loadPoints()}`;
}

function loadOwnedSkins() {
  try {
    const raw = localStorage.getItem(LS_SKINS_OWNED);
    if (!raw) return new Set(["default"]);
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr) || arr.length === 0) return new Set(["default"]);
    const s = new Set(arr);
    s.add("default");
    return s;
  } catch {
    return new Set(["default"]);
  }
}

function saveOwnedSkins(set) {
  localStorage.setItem(LS_SKINS_OWNED, JSON.stringify([...set]));
}

function getSkinById(id) {
  return SKINS.find((s) => s.id === id) || SKINS[0];
}

function getCurrentSkin() {
  const sel = localStorage.getItem(LS_SKIN_SELECTED) || "default";
  const owned = loadOwnedSkins();
  if (!owned.has(sel)) return getSkinById("default");
  return getSkinById(sel);
}

function buySkin(id) {
  const s = getSkinById(id);
  if (!s || s.cost <= 0) return;
  const owned = loadOwnedSkins();
  if (owned.has(id)) return;
  const pts = loadPoints();
  if (pts < s.cost) return;
  savePoints(pts - s.cost);
  owned.add(id);
  saveOwnedSkins(owned);
  localStorage.setItem(LS_SKIN_SELECTED, id);
  renderSkinsPanel();
}

function equipSkin(id) {
  if (!loadOwnedSkins().has(id)) return;
  localStorage.setItem(LS_SKIN_SELECTED, id);
  renderSkinsPanel();
}

function renderSkinsPanel() {
  if (!skinsListEl) return;
  const pts = loadPoints();
  const owned = loadOwnedSkins();
  const selected = localStorage.getItem(LS_SKIN_SELECTED) || "default";
  skinsListEl.innerHTML = "";
  for (const s of SKINS) {
    const row = document.createElement("div");
    row.className = "skin-row";
    const sw = document.createElement("span");
    sw.className = "skin-swatch";
    sw.style.background = `linear-gradient(135deg, ${s.cube[0]}, ${s.ship[0]})`;
    const info = document.createElement("div");
    info.className = "skin-info";
    const nameEl = document.createElement("div");
    nameEl.className = "skin-name";
    nameEl.textContent = s.name;
    const meta = document.createElement("div");
    meta.className = "skin-meta";
    const isOwned = owned.has(s.id);
    if (s.cost > 0) {
      meta.textContent = isOwned
        ? `Куплено · ${s.cost} очк.`
        : `Цена: ${s.cost} очк.`;
    } else {
      meta.textContent = "Бесплатно";
    }
    info.appendChild(nameEl);
    info.appendChild(meta);
    const actions = document.createElement("div");
    actions.className = "skin-actions";
    const btn = document.createElement("button");
    btn.type = "button";
    if (s.id === selected) {
      btn.textContent = "Выбрано";
      btn.disabled = true;
    } else if (isOwned) {
      btn.textContent = "Надеть";
      btn.onclick = () => equipSkin(s.id);
    } else if (s.cost <= 0) {
      btn.textContent = "Надеть";
      btn.onclick = () => equipSkin(s.id);
    } else if (pts >= s.cost) {
      btn.textContent = `Купить за ${s.cost}`;
      btn.onclick = () => buySkin(s.id);
    } else {
      btn.textContent = `Нужно ${s.cost} очк.`;
      btn.disabled = true;
    }
    actions.appendChild(btn);
    row.appendChild(sw);
    row.appendChild(info);
    row.appendChild(actions);
    skinsListEl.appendChild(row);
  }
}

function skinsOverlayOpen() {
  return skinsOverlay && !skinsOverlay.classList.contains("hidden");
}

function updateMobileControlsVisibility() {
  if (!IS_MOBILE_INPUT || !mobileControlsEl) return;
  const showControls = state === "playing" && !skinsOverlayOpen() && !nameOverlayOpen();
  mobileControlsEl.classList.toggle("hidden", !showControls);
  if (mobileShootBtn) {
    const hideShoot = !showControls || playerMode !== "ship";
    mobileShootBtn.classList.toggle("hidden", hideShoot);
  }
}

function showEndOverlay() {
  if (overlay) overlay.classList.remove("hidden");
  if (btnShowOverlay) btnShowOverlay.classList.add("hidden");
  if (btnToggleOverlay) btnToggleOverlay.textContent = "Скрыть окно";
}

function hideEndOverlay() {
  if (overlay) overlay.classList.add("hidden");
  if (btnShowOverlay) btnShowOverlay.classList.remove("hidden");
  if (btnToggleOverlay) btnToggleOverlay.textContent = "Показать окно";
}

function toggleEndOverlay() {
  if (state !== "gameover" && state !== "won") return;
  if (overlay.classList.contains("hidden")) showEndOverlay();
  else hideEndOverlay();
}

function goToMenu() {
  state = "menu";
  if (skinsOverlay) skinsOverlay.classList.add("hidden");
  if (nameOverlay) nameOverlay.classList.add("hidden");
  if (recordsOverlay) recordsOverlay.classList.add("hidden");
  pendingNewGameAfterName = false;
  showEndOverlay();
  overlay.classList.add("hidden");
  if (btnShowOverlay) btnShowOverlay.classList.add("hidden");
  if (mainMenuOverlay) mainMenuOverlay.classList.remove("hidden");
  playerMode = "cube";
  spaceKeyHeld = false;
  mouseLeftHeld = false;
  cameraScroll = 0;
  terrainSteps = [{ x: -1e9, level: 0 }];
  currentTerrainLevel = 0;
  const gx = cameraScroll + PLAYER_SCREEN_X + PLAYER_W / 2;
  playerY = groundYAt(gx) - PLAYER_H;
  playerVy = 0;
  grounded = true;
  airBoostUsed = false;
  lastJumpTapMs = 0;
  playerSpin = 0;
  zombiesKilledThisRun = 0;
  lastShotMs = 0;
  bullets = [];
  obstacles = [];
  lastSpawnEndX = 420;
  lastSpawnMeta = null;
  spawnPhase = "cube";
  shipChunksLeft = 0;
  updateMobileControlsVisibility();
}

function startGame() {
  state = "playing";
  if (mainMenuOverlay) mainMenuOverlay.classList.add("hidden");
  if (nameOverlay) nameOverlay.classList.add("hidden");
  playerMode = "cube";
  spaceKeyHeld = false;
  mouseLeftHeld = false;
  cameraScroll = 0;
  terrainSteps = [{ x: -1e9, level: 0 }];
  currentTerrainLevel = 0;
  const gx = playerWorldLeft() + PLAYER_W / 2;
  playerY = groundYAt(gx) - PLAYER_H;
  playerVy = 0;
  grounded = true;
  airBoostUsed = false;
  lastJumpTapMs = 0;
  playerSpin = 0;
  zombiesKilledThisRun = 0;
  lastShotMs = 0;
  bullets = [];
  obstacles = [];
  lastSpawnEndX = 420;
  lastSpawnMeta = null;
  spawnPhase = "cube";
  shipChunksLeft = 0;
  showEndOverlay();
  overlay.classList.add("hidden");
  if (btnShowOverlay) btnShowOverlay.classList.add("hidden");
  spawnAhead();
  updateMobileControlsVisibility();
}

function minWorldGapAfter(prev) {
  const mul = gapDifficultyMul();
  const floorG = minComfortGapWorld();
  let base;
  if (!prev) {
    base = 198;
  } else {
    const h = prev.h ?? 40;
    const w = prev.w ?? 70;
    base = 138 + h * 0.42 + w * 0.26;
  }
  return Math.max(floorG, base * mul);
}

function playerWorldLeft() {
  return cameraScroll + PLAYER_SCREEN_X;
}

function platTop(o) {
  const cx = o.x + o.w * 0.5;
  if (o.type !== "box") return groundYAt(cx) - o.h;
  if (o.anchor === "air") return o.yTop;
  if (o.anchor === "ceiling") return ceilingYAt(cx);
  return groundYAt(cx) - o.h;
}

function platBottom(o) {
  const cx = o.x + o.w * 0.5;
  if (o.type !== "box") return groundYAt(cx);
  if (o.anchor === "air") return o.yTop + o.h;
  if (o.anchor === "ceiling") return ceilingYAt(cx) + o.h;
  return groundYAt(cx);
}

function obstacleHitsPlayer(o) {
  if (o.type === "portal") return true;
  if (o.gameLayer === "ship" && playerMode !== "ship") return false;
  if (o.gameLayer === "cube" && playerMode !== "cube") return false;
  return true;
}

function spawnLadder(startX) {
  const steps = 5 + Math.floor(rand(0, 3));
  const platH = 15;
  const platW = 72;
  const stepDx = 74;
  let x = startX;
  for (let i = 0; i < steps; i++) {
    const gx = x + platW * 0.5;
    const gy = groundYAt(gx);
    const yTop = gy - 28 - i * 34;
    obstacles.push({
      type: "box",
      x,
      w: platW,
      h: platH,
      yTop,
      anchor: "air",
      gameLayer: "cube",
    });
    x += stepDx;
  }
  lastSpawnEndX = x + 40;
  lastSpawnMeta = { w: steps * stepDx, h: 44 };
}

function spawnMultiLevelSpikes(startX) {
  const lanes = Math.random() < 0.5 ? 3 : 2;
  const safeLane = Math.floor(rand(0, lanes));
  const laneGapY = 102;
  const laneBoxH = 14;
  const laneStepX = 94;
  const sectionSteps = 6 + Math.floor(rand(0, 3));
  const left = startX;
  const sectionW = sectionSteps * laneStepX;
  const right = left + sectionW;
  const laneStartStep = [0, 1, 2 + Math.floor(rand(0, 2))];
  const lanePattern = Array.from({ length: lanes }, () =>
    Array.from({ length: sectionSteps }, () => false)
  );

  const laneTopAt = (lane, wx) => {
    const gy = groundYAt(wx);
    const cy = ceilingYAt(wx);
    const want = gy - 56 - lane * laneGapY;
    return Math.max(cy + 20, want);
  };

  const addAirPlatform = (x, w, lane) => {
    const cx = x + w * 0.5;
    obstacles.push({
      type: "box",
      x,
      w,
      h: laneBoxH,
      yTop: laneTopAt(lane, cx),
      anchor: "air",
      gameLayer: "cube",
    });
  };

  // Входная лесенка: даёт реальную возможность забраться на безопасный уровень.
  if (safeLane > 0) {
    for (let i = 0; i < safeLane; i++) {
      const x = left - (safeLane - i) * 58;
      addAirPlatform(x, 64, i);
    }
  }

  // Генерация "островков" по уровням, а не сплошных линий.
  for (let lane = 0; lane < lanes; lane++) {
    let step = laneStartStep[lane];
    while (step < sectionSteps) {
      const run = 1 + Math.floor(rand(0, lane === safeLane ? 3 : 2));
      for (let k = 0; k < run && step + k < sectionSteps; k++) {
        lanePattern[lane][step + k] = true;
      }
      step += run + Math.floor(rand(1, 3));
    }
  }

  // Гарантия проходимости: безопасный уровень непрерывно активен после своего старта.
  const safeStart = laneStartStep[safeLane];
  for (let step = safeStart; step < sectionSteps; step++) {
    lanePattern[safeLane][step] = true;
  }

  // Иногда открываем окно для подъёма ещё выше.
  if (lanes >= 3 && safeLane < lanes - 1 && Math.random() < 0.55) {
    const upStep = Math.min(sectionSteps - 2, safeStart + 2 + Math.floor(rand(0, 2)));
    lanePattern[safeLane + 1][upStep] = true;
    lanePattern[safeLane + 1][upStep + 1] = true;
    addAirPlatform(left + upStep * laneStepX - 24, 56, safeLane);
  }

  // Рисуем платформы по шаблону.
  for (let lane = 0; lane < lanes; lane++) {
    for (let step = 0; step < sectionSteps; step++) {
      if (!lanePattern[lane][step]) continue;
      const x = left + step * laneStepX;
      addAirPlatform(x, laneStepX, lane);
    }
  }

  // Шипы ставим только там, куда в принципе можно попасть без "телепорта":
  // уровни выше safeLane могут оказаться декоративными — их не перегружаем.
  const maxHazardLane = Math.min(lanes - 1, safeLane + 1);
  for (let lane = 0; lane <= maxHazardLane; lane++) {
    if (lane === safeLane) continue;
    for (let step = 0; step < sectionSteps; step++) {
      if (!lanePattern[lane][step]) continue;
      const leftOn = step > 0 && lanePattern[lane][step - 1];
      const rightOn = step + 1 < sectionSteps && lanePattern[lane][step + 1];
      if (!leftOn && !rightOn) continue;
      if (Math.random() < 0.32) continue;
      const cellX = left + step * laneStepX;
      const spikeW = rand(34, 44);
      const x = cellX + rand(8, Math.max(10, laneStepX - spikeW - 8));
      const yBase = laneTopAt(lane, x + spikeW * 0.5);
      obstacles.push({
        type: "spike",
        x,
        w: spikeW,
        h: rand(PLAYER_H * 0.9, PLAYER_H * 1.35),
        yBase,
        surface: "floor",
        anchor: "air",
        gameLayer: "cube",
      });
    }
  }

  lastSpawnEndX = right + Math.max(96, rand(120, 220));
  lastSpawnMeta = { w: sectionW, h: lanes * laneGapY };
}

function spawnShipFlappyGate(baseX) {
  const spikeW = rand(78, 102);
  const gapWant = rand(PLAYER_H * 3.4, PLAYER_H * 5.2);
  const cx = baseX + spikeW * 0.5;
  const gY = groundYAt(cx);
  const cY = ceilingYAt(cx);
  const passage = gY - cY;
  const margin = 22;
  const usable = Math.max(0, passage - 2 * margin);
  const gSize = Math.min(gapWant, usable);
  const gapY0 = cY + margin + Math.random() * Math.max(0.001, usable - gSize);
  const gapY1 = gapY0 + gSize;

  const hFloor = gY - gapY1;
  const hCeil = gapY0 - cY;

  obstacles.push({
    type: "spike",
    x: baseX,
    w: spikeW,
    h: Math.max(24, hFloor),
    surface: "floor",
    gameLayer: "ship",
  });
  obstacles.push({
    type: "spike",
    x: baseX,
    w: spikeW,
    h: Math.max(24, hCeil),
    surface: "ceiling",
    gameLayer: "ship",
  });
  lastSpawnEndX = baseX + spikeW + rand(110, 220);
  lastSpawnMeta = { w: spikeW, h: Math.max(hFloor, hCeil) };
}

function spawnZombie(baseX) {
  const cx = baseX + ZOMBIE_W * 0.5;
  const gy = groundYAt(cx);
  const cy = ceilingYAt(cx);
  const passage = gy - cy - ZOMBIE_H;
  const yBase = cy + passage * rand(0.2, 0.8);
  const vAmp = Math.min(52, Math.max(18, passage * 0.38));
  obstacles.push({
    type: "zombie",
    x: baseX,
    yBase,
    vAmp,
    w: ZOMBIE_W,
    h: ZOMBIE_H,
    phase: rand(0, Math.PI * 2),
    dead: false,
    gameLayer: "ship",
  });
  lastSpawnEndX = baseX + ZOMBIE_W + rand(50, 120);
  lastSpawnMeta = { w: ZOMBIE_W, h: ZOMBIE_H };
}

function pushPortalToShip(x) {
  const cx = x + 36;
  const top = ceilingYAt(cx) + 12;
  const bot = groundYAt(cx) - 12;
  const ph = Math.max(80, bot - top);
  obstacles.push({
    type: "portal",
    x,
    y: top,
    w: 72,
    h: ph,
    target: "ship",
    gameLayer: "all",
  });
  lastSpawnEndX = x + 72 + rand(80, 160) + 300;
  lastSpawnMeta = { w: 72, h: 80 };
  spawnPhase = "ship";
  shipChunksLeft = 10 + Math.floor(rand(0, 6));
}

function pushPortalToCube(x) {
  const cx = x + 36;
  const top = ceilingYAt(cx) + 12;
  const bot = groundYAt(cx) - 12;
  const ph = Math.max(80, bot - top);
  obstacles.push({
    type: "portal",
    x,
    y: top,
    w: 72,
    h: ph,
    target: "cube",
    gameLayer: "all",
  });
  lastSpawnEndX = x + 72 + rand(100, 220);
  lastSpawnMeta = { w: 72, h: 80 };
  spawnPhase = "cube";
}

function spawnAhead() {
  while (lastSpawnEndX < cameraScroll + SPAWN_AHEAD) {
    let gap;
    if (
      spawnPhase === "cube" &&
      lastSpawnEndX > 520 &&
      Math.random() < 0.24
    ) {
      gap = minComfortGapWorld() + rand(40, 118);
    } else {
      const gapMin = minWorldGapAfter(lastSpawnMeta);
      const gapExtra =
        rand(48, 240) * (0.82 + 0.18 * gapDifficultyMul());
      gap = Math.max(minComfortGapWorld(), gapMin + gapExtra);
    }
    let x = lastSpawnEndX + gap;

    if (spawnPhase === "cube" && Math.random() < 0.34) {
      const u = Math.random();
      let d = 0;
      if (u < 0.34) d = 1;
      else if (u < 0.48) d = 2;
      else if (u < 0.72) d = -1;
      const nl = Math.max(
        0,
        Math.min(TERRAIN_MAX_LEVEL, currentTerrainLevel + d)
      );
      if (nl !== currentTerrainLevel) {
        terrainSteps.push({ x, level: nl });
        currentTerrainLevel = nl;
        terrainSteps.sort((a, b) => a.x - b.x);
      }
    }

    if (spawnPhase === "ship") {
      if (shipChunksLeft > 0) {
        spawnShipFlappyGate(x);
        shipChunksLeft--;
        if (Math.random() < 0.38) {
          const zx = lastSpawnEndX + rand(30, 90);
          spawnZombie(zx);
        }
        continue;
      }
      pushPortalToCube(x);
      continue;
    }

    if (spawnPhase === "cube" && lastSpawnEndX > 2000 && Math.random() < 0.065) {
      pushPortalToShip(x);
      continue;
    }

    const roll = Math.random();
    if (roll < 0.08) {
      spawnMultiLevelSpikes(x);
      continue;
    }
    if (roll < 0.16) {
      spawnLadder(x);
      continue;
    }

    const hUnit = Math.random() < 0.5 ? PLAYER_H : PLAYER_H * 2;

    if (roll < 0.55) {
      const sw = rand(40, 56);
      obstacles.push({
        type: "spike",
        x,
        w: sw,
        h: hUnit,
        surface: "floor",
        gameLayer: "cube",
      });
      if (Math.random() < 0.32) {
        obstacles.push({
          type: "spike",
          x,
          w: sw,
          h: rand(PLAYER_H * 1.1, PLAYER_H * 2.1),
          surface: "ceiling",
          gameLayer: "cube",
        });
      }
      lastSpawnEndX = x + sw;
      lastSpawnMeta = { w: sw, h: hUnit };
    } else {
      const bw = rand(56, 96);
      obstacles.push({
        type: "box",
        x,
        w: bw,
        h: hUnit,
        anchor: "floor",
        gameLayer: "cube",
      });
      lastSpawnEndX = x + bw;
      lastSpawnMeta = { w: bw, h: hUnit };
    }
  }
}

function cullObstacles() {
  const cut = cameraScroll - CULL_BEHIND;
  obstacles = obstacles.filter((o) => {
    if (o.type === "zombie" && o.dead) return false;
    return o.x + o.w > cut;
  });
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function pointInTriangle(px, py, x0, y0, x1, y1, x2, y2) {
  function sign(px, py, ax, ay, bx, by) {
    return (px - bx) * (ay - by) - (ax - bx) * (py - by);
  }
  const d1 = sign(px, py, x0, y0, x1, y1);
  const d2 = sign(px, py, x1, y1, x2, y2);
  const d3 = sign(px, py, x2, y2, x0, y0);
  const hasN = d1 < 0 || d2 < 0 || d3 < 0;
  const hasP = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasN && hasP);
}

function pointInRect(px, py, rx, ry, rw, rh) {
  return px >= rx && px <= rx + rw && py >= ry && py <= ry + rh;
}

function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

function segmentHitsRect(x1, y1, x2, y2, rx, ry, rw, rh) {
  if (pointInRect(x1, y1, rx, ry, rw, rh) || pointInRect(x2, y2, rx, ry, rw, rh))
    return true;
  const r = [
    [rx, ry, rx + rw, ry],
    [rx + rw, ry, rx + rw, ry + rh],
    [rx + rw, ry + rh, rx, ry + rh],
    [rx, ry + rh, rx, ry],
  ];
  for (const [a, b, c, d] of r) {
    if (segmentsIntersect(x1, y1, x2, y2, a, b, c, d)) return true;
  }
  return false;
}

function spikeFloorHitsPlayer(px, py, pw, ph, o) {
  const gy =
    o.anchor === "air" && o.yBase != null
      ? o.yBase
      : groundYAt(o.x + o.w * 0.5);
  const inset = 2;
  const x0 = o.x + inset;
  const y0 = gy;
  const x1 = o.x + o.w / 2;
  const y1 = gy - o.h;
  const x2 = o.x + o.w - inset;
  const y2 = gy;
  const corners = [
    [px, py],
    [px + pw, py],
    [px + pw, py + ph],
    [px, py + ph],
  ];
  for (const [cx, cy] of corners) {
    if (pointInTriangle(cx, cy, x0, y0, x1, y1, x2, y2)) return true;
  }
  if (pointInRect(x0, y0, px, py, pw, ph)) return true;
  if (pointInRect(x1, y1, px, py, pw, ph)) return true;
  if (pointInRect(x2, y2, px, py, pw, ph)) return true;
  return (
    segmentHitsRect(x0, y0, x1, y1, px, py, pw, ph) ||
    segmentHitsRect(x1, y1, x2, y2, px, py, pw, ph)
  );
}

function spikeCeilingHitsPlayer(px, py, pw, ph, o) {
  const yBase =
    o.anchor === "air" && o.yBase != null
      ? o.yBase
      : ceilingYAt(o.x + o.w * 0.5);
  const inset = 2;
  const x0 = o.x + inset;
  const y0 = yBase;
  const x1 = o.x + o.w / 2;
  const y1 = yBase + o.h;
  const x2 = o.x + o.w - inset;
  const y2 = yBase;
  const corners = [
    [px, py],
    [px + pw, py],
    [px + pw, py + ph],
    [px, py + ph],
  ];
  for (const [cx, cy] of corners) {
    if (pointInTriangle(cx, cy, x0, y0, x1, y1, x2, y2)) return true;
  }
  if (pointInRect(x0, y0, px, py, pw, ph)) return true;
  if (pointInRect(x1, y1, px, py, pw, ph)) return true;
  if (pointInRect(x2, y2, px, py, pw, ph)) return true;
  return (
    segmentHitsRect(x0, y0, x1, y1, px, py, pw, ph) ||
    segmentHitsRect(x1, y1, x2, y2, px, py, pw, ph)
  );
}

function boxDeathRect(o) {
  const top = platTop(o);
  const padX = 5;
  const padTop = 4;
  const cx = o.x + o.w * 0.5;
  const g = groundYAt(cx);
  if (o.anchor === "ceiling") {
    const c = ceilingYAt(cx);
    return {
      x: o.x + padX,
      y: c + padTop,
      w: o.w - padX * 2,
      h: o.h - padTop,
    };
  }
  if (o.anchor === "air") {
    return {
      x: o.x + padX,
      y: top + padTop,
      w: o.w - padX * 2,
      h: o.h - padTop,
    };
  }
  return {
    x: o.x + padX,
    y: top + padTop,
    w: o.w - padX * 2,
    h: g - top - padTop,
  };
}

function zombieY(o, t) {
  const amp = o.vAmp != null ? o.vAmp : 32;
  return (
    o.yBase +
    Math.sin(o.phase + t * 2.38) * amp +
    Math.sin(o.phase * 1.27 + t * 4.15) * (amp * 0.4)
  );
}

function restartHintText() {
  return IS_MOBILE_INPUT
    ? "Нажми «Новая игра» или «В главное меню»"
    : "Enter, кнопка «Новая игра» или «В главное меню» (пробел и ЛКМ отключены)";
}

function recordsSame(a, b) {
  if (!a || !b) return false;
  return (
    (a.n || "") === (b.n || "") &&
    Number(a.m) === Number(b.m) &&
    Number(a.z) === Number(b.z) &&
    !!a.finish === !!b.finish &&
    Number(a.t) === Number(b.t)
  );
}

function renderLeaderboardRows(rows) {
  leaderboardEl.innerHTML = "";
  rows.forEach((row) => {
    const li = document.createElement("li");
    if (row.ellipsis) {
      li.textContent = "...";
      li.style.opacity = "0.72";
      li.style.listStyle = "none";
      li.style.marginLeft = "-12px";
      leaderboardEl.appendChild(li);
      return;
    }
    const tag = row.e.finish ? " ★" : "";
    li.textContent = `${row.rank}. ${row.e.n || "—"} — ${row.e.m} м — зомби: ${row.e.z ?? 0}${tag}`;
    leaderboardEl.appendChild(li);
  });
}

async function renderTopLeaderboard(limit, currentEntry) {
  leaderboardEl.innerHTML = "";
  let top = [];
  try {
    top = await fetchTopRecords(limit);
  } catch {
    top = [];
  }
  if (top.length <= 5) {
    renderLeaderboardRows(top.map((e, i) => ({ rank: i + 1, e })));
    return;
  }
  const idx = currentEntry ? top.findIndex((e) => recordsSame(e, currentEntry)) : -1;
  if (idx >= 5) {
    renderLeaderboardRows([
      ...top.slice(0, 4).map((e, i) => ({ rank: i + 1, e })),
      { ellipsis: true },
      { rank: idx + 1, e: top[idx] },
    ]);
    return;
  }
  renderLeaderboardRows(top.slice(0, 5).map((e, i) => ({ rank: i + 1, e })));
}

function showGameOverUI() {
  if (goTitleEl) goTitleEl.textContent = "Game Over";
  if (goSubEl) goSubEl.textContent = restartHintText();

  const m = Math.floor(metersNow());
  const rec = {
    m,
    z: zombiesKilledThisRun,
    t: Date.now(),
    n: getPlayerName() || "—",
  };
  postRunRecord(rec).then(() => renderTopLeaderboard(200, rec));

  runStatsEl.innerHTML = `Дистанция: <strong>${m}</strong> м<br />Зомби сбито: <strong>${zombiesKilledThisRun}</strong><br />Скорость (текущий участок): <strong>${Math.round(currentScrollSpeed())}</strong> px/s · уровень сложности: <strong>${difficultyTier()}</strong> (каждые ${DIFFICULTY_EVERY_M} м)`;

  renderTopLeaderboard(200, rec);
}

function showWinUI() {
  if (goTitleEl) goTitleEl.textContent = "Финиш!";
  if (goSubEl)
    goSubEl.textContent = IS_MOBILE_INPUT
      ? "Нажми «Новая игра» или «В главное меню»"
      : "Enter, «Новая игра» или «В главное меню» — пробел и ЛКМ не перезапускают";

  const m = Math.max(FINISH_DISTANCE_M, Math.floor(metersNow()));
  const rec = {
    m,
    z: zombiesKilledThisRun,
    t: Date.now(),
    finish: true,
    n: getPlayerName() || "—",
  };
  postRunRecord(rec).then(() => renderTopLeaderboard(200, rec));

  runStatsEl.innerHTML = `Пройдено: <strong>${FINISH_DISTANCE_M}</strong> м<br />Зомби сбито: <strong>${zombiesKilledThisRun}</strong><br />Скорость на финише: <strong>${Math.round(currentScrollSpeed())}</strong> px/s<br />Начислено: <strong>+${POINTS_PER_LEVEL_CLEAR}</strong> очков · всего очков: <strong>${loadPoints()}</strong>`;

  renderTopLeaderboard(200, rec);
}

function win() {
  cameraScroll = FINISH_DISTANCE_M * METER_SCALE;
  state = "won";
  if (mainMenuOverlay) mainMenuOverlay.classList.add("hidden");
  addPoints(POINTS_PER_LEVEL_CLEAR);
  showWinUI();
  showEndOverlay();
  updateMobileControlsVisibility();
}

function die() {
  state = "gameover";
  if (mainMenuOverlay) mainMenuOverlay.classList.add("hidden");
  showGameOverUI();
  showEndOverlay();
  updateMobileControlsVisibility();
}

function tryPortals(px, py, pw, ph) {
  for (const o of obstacles) {
    if (o.type !== "portal" || o.consumed) continue;
    if (!rectsOverlap(px, py, pw, ph, o.x, o.y, o.w, o.h)) continue;
    if (o.target === "ship" && playerMode === "cube") {
      playerMode = "ship";
      playerVy *= 0.35;
      const wc = o.x + o.w * 0.5;
      const cy = ceilingYAt(wc);
      const gy = groundYAt(wc);
      playerY = (cy + gy - PLAYER_H) / 2;
      o.consumed = true;
      updateMobileControlsVisibility();
      return true;
    }
    if (o.target === "cube" && playerMode === "ship") {
      playerMode = "cube";
      playerVy = 0;
      const gx = o.x + o.w * 0.5;
      playerY = groundYAt(gx) - PLAYER_H;
      grounded = true;
      o.consumed = true;
      updateMobileControlsVisibility();
      return true;
    }
  }
  return false;
}

function updateBullets(dt, spd) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += (BULLET_SPEED + spd) * dt;
    let hit = false;
    for (const o of obstacles) {
      if (o.type !== "zombie" || o.dead || !obstacleHitsPlayer(o)) continue;
      const zy = zombieY(o, performance.now() / 1000);
      if (rectsOverlap(b.x, b.y, b.w, b.h, o.x, zy, o.w, o.h)) {
        o.dead = true;
        zombiesKilledThisRun++;
        hit = true;
        break;
      }
    }
    if (hit || b.x > cameraScroll + W + 400) {
      bullets.splice(i, 1);
    }
  }
}

function tryShoot(now) {
  if (skinsOverlayOpen()) return;
  if (nameOverlayOpen()) return;
  if (playerMode !== "ship" || state !== "playing") return;
  if (now - lastShotMs < SHOOT_COOLDOWN_MS) return;
  lastShotMs = now;
  const px = playerWorldLeft() + PLAYER_W;
  const py = playerY + PLAYER_H * 0.5 - BULLET_H * 0.5;
  bullets.push({ x: px, y: py, w: BULLET_W, h: BULLET_H });
}

function updateCube(dt, prevBottom) {
  const gx = playerWorldLeft() + PLAYER_W * 0.5;
  const floorY = groundYAt(gx);

  playerVy += GRAVITY * dt;
  playerY += playerVy * dt;
  grounded = false;

  if (playerY + PLAYER_H >= floorY) {
    playerY = floorY - PLAYER_H;
    playerVy = 0;
    grounded = true;
  }

  const px = playerWorldLeft();
  const boxes = obstacles.filter(
    (o) => o.type === "box" && obstacleHitsPlayer(o)
  );
  for (const o of boxes) {
    const top = platTop(o);
    const horiz = px + PLAYER_W > o.x && px < o.x + o.w;
    if (!horiz) continue;
    if (playerVy >= 0 && prevBottom <= top + 1 && playerY + PLAYER_H >= top - 2) {
      playerY = top - PLAYER_H;
      playerVy = 0;
      grounded = true;
      break;
    }
  }

  const py = playerY;
  const pw = PLAYER_W;
  const ph = PLAYER_H;

  if (tryPortals(px, py, pw, ph)) return;

  for (const o of obstacles) {
    if (!obstacleHitsPlayer(o)) continue;
    if (o.type !== "spike") continue;
    if ((o.surface || "floor") === "floor") {
      if (spikeFloorHitsPlayer(px, py, pw, ph, o)) {
        die();
        return;
      }
    } else if (spikeCeilingHitsPlayer(px, py, pw, ph, o)) {
      die();
      return;
    }
  }

  for (const o of obstacles) {
    if (!obstacleHitsPlayer(o) || o.type !== "box") continue;
    const top = platTop(o);
    const bottom = py + ph;
    const onTop =
      Math.abs(bottom - top) < 6 && px + pw > o.x + 2 && px < o.x + o.w - 2;
    if (onTop) continue;
    const br = boxDeathRect(o);
    if (rectsOverlap(px, py, pw, ph, br.x, br.y, br.w, br.h)) {
      die();
      return;
    }
  }

  if (!grounded) {
    playerSpin += SPIN_TURNS_PER_SEC * Math.PI * 2 * dt;
  } else {
    playerSpin = 0;
  }
}

function shipHitRect() {
  const m = SHIP_HIT_INSET;
  return {
    px: playerWorldLeft() + m,
    py: playerY + m,
    pw: PLAYER_W - 2 * m,
    ph: PLAYER_H - 2 * m,
  };
}

function updateShip(dt, spd) {
  if (thrustHeld()) {
    playerVy -= SHIP_THRUST * dt;
  }
  playerVy += SHIP_GRAVITY * dt;
  playerVy = Math.max(-SHIP_VY_MAX, Math.min(SHIP_VY_MAX, playerVy));
  playerY += playerVy * dt;

  const gx = playerWorldLeft() + PLAYER_W * 0.5;
  const floorY = groundYAt(gx);

  if (playerY + PLAYER_H >= floorY - 0.5) {
    die();
    return;
  }

  const pFullX = playerWorldLeft();
  const pFullY = playerY;
  if (tryPortals(pFullX, pFullY, PLAYER_W, PLAYER_H)) return;

  const { px, py, pw, ph } = shipHitRect();

  updateBullets(dt, spd);

  playerSpin = Math.min(0.5, Math.max(-0.5, playerVy * 0.0015));

  const tsec = performance.now() / 1000;
  for (const o of obstacles) {
    if (!obstacleHitsPlayer(o)) continue;
    if (o.type === "zombie" && !o.dead) {
      const zy = zombieY(o, tsec);
      if (rectsOverlap(px, py, pw, ph, o.x, zy, o.w, o.h)) {
        die();
        return;
      }
      continue;
    }
    if (o.type === "spike") {
      const hit =
        (o.surface || "floor") === "ceiling"
          ? spikeCeilingHitsPlayer(px, py, pw, ph, o)
          : spikeFloorHitsPlayer(px, py, pw, ph, o);
      if (hit) {
        die();
        return;
      }
    } else if (o.type === "box") {
      const top = platTop(o);
      if (rectsOverlap(px, py, pw, ph, o.x, top, o.w, o.h)) {
        die();
        return;
      }
    }
  }
}

function update(dt) {
  if (state !== "playing") return;
  if (skinsOverlayOpen()) return;
  if (nameOverlayOpen()) return;

  const prevBottom = playerY + PLAYER_H;
  const spd = currentScrollSpeed();
  cameraScroll += spd * dt;

  if (metersNow() >= FINISH_DISTANCE_M) {
    win();
    return;
  }

  spawnAhead();
  cullObstacles();

  if (playerMode === "ship") {
    updateShip(dt, spd);
  } else {
    updateCube(dt, prevBottom);
  }
}

function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#2d1b4e");
  g.addColorStop(1, "#1a0a2e");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(150, 100, 200, 0.1)";
  ctx.lineWidth = 1;
  const grid = 52;
  const off = -(cameraScroll % grid);
  for (let x = off; x < W + grid; x += grid) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
}

function sampleTerrainLine(wxStart, step, fn) {
  ctx.beginPath();
  for (let sx = 0; sx <= W + step; sx += step) {
    const wx = cameraScroll + sx;
    const y = fn(wx);
    if (sx === 0) ctx.moveTo(sx, y);
    else ctx.lineTo(sx, y);
  }
}

function drawTerrain() {
  const step = 4;
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#e0aaff";
  ctx.fillStyle = "#12081f";
  ctx.beginPath();
  sampleTerrainLine(0, step, groundYAt);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  sampleTerrainLine(0, step, ceilingYAt);
  ctx.strokeStyle = "#9d8cff";
  ctx.stroke();

  ctx.fillStyle = "rgba(18, 8, 31, 0.92)";
  ctx.beginPath();
  sampleTerrainLine(0, step, ceilingYAt);
  ctx.lineTo(W, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();
}

function worldToScreen(wx) {
  return wx - cameraScroll;
}

function drawSpike(o, sx) {
  const floor = (o.surface || "floor") === "floor";
  const big = o.gameLayer === "ship";
  ctx.fillStyle = big ? "#e63e6b" : "#ff4d6d";
  ctx.strokeStyle = big ? "#ffc6d9" : "#ffb3c6";
  ctx.lineWidth = big ? 3.5 : 2;
  ctx.beginPath();
  if (floor) {
    const gy =
      o.anchor === "air" && o.yBase != null
        ? o.yBase
        : groundYAt(o.x + o.w * 0.5);
    const top = gy - o.h;
    ctx.moveTo(sx, gy);
    ctx.lineTo(sx + o.w / 2, top);
    ctx.lineTo(sx + o.w, gy);
  } else {
    const cy =
      o.anchor === "air" && o.yBase != null
        ? o.yBase
        : ceilingYAt(o.x + o.w * 0.5);
    const bot = cy + o.h;
    ctx.moveTo(sx, cy);
    ctx.lineTo(sx + o.w / 2, bot);
    ctx.lineTo(sx + o.w, cy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawObstacles() {
  const tsec = performance.now() / 1000;
  for (const o of obstacles) {
    const sx = worldToScreen(o.x);
    if (sx > W + 220 || o.x + o.w < cameraScroll - 120) continue;

    if (o.type === "portal") {
      ctx.save();
      ctx.strokeStyle = o.target === "ship" ? "#00e5ff" : "#ffea00";
      ctx.fillStyle =
        o.target === "ship"
          ? "rgba(0, 200, 255, 0.15)"
          : "rgba(255, 230, 0, 0.15)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(
        sx + o.w / 2,
        o.y + o.h / 2,
        o.w / 2,
        o.h / 2,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (o.type === "spike") {
      drawSpike(o, sx);
      continue;
    }

    if (o.type === "zombie" && !o.dead) {
      const zy = zombieY(o, tsec);
      ctx.fillStyle = "#6a5acd";
      ctx.strokeStyle = "#c4b5fd";
      ctx.lineWidth = 2;
      ctx.fillRect(sx, zy, o.w, o.h);
      ctx.strokeRect(sx, zy, o.w, o.h);
      ctx.fillStyle = "#ff6b6b";
      ctx.fillRect(sx + 12, zy + 18, 10, 8);
      ctx.fillRect(sx + 42, zy + 18, 10, 8);
      continue;
    }

    if (o.type === "box") {
      const top = platTop(o);
      const bot = platBottom(o);
      const grd = ctx.createLinearGradient(sx, top, sx, bot);
      grd.addColorStop(0, "#4a3a6b");
      grd.addColorStop(1, "#1f1533");
      ctx.fillStyle = grd;
      ctx.strokeStyle = "#f8f8ff";
      ctx.lineWidth = 2;
      ctx.fillRect(sx, top, o.w, bot - top);
      ctx.strokeRect(sx, top, o.w, bot - top);
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.moveTo(sx, top);
      ctx.lineTo(sx + o.w, top);
      ctx.stroke();
    }
  }
}

function drawBullets() {
  ctx.fillStyle = "#ffec80";
  ctx.strokeStyle = "#fff";
  for (const b of bullets) {
    const sx = worldToScreen(b.x);
    if (sx > -20 && sx < W + 40) {
      ctx.fillRect(sx, b.y, b.w, b.h);
      ctx.strokeRect(sx, b.y, b.w, b.h);
    }
  }
}

function drawPlayerCube(sx, sy) {
  const skin = getCurrentSkin();
  const cx = sx + PLAYER_W / 2;
  const cy = sy + PLAYER_H / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(playerSpin);
  ctx.translate(-cx, -cy);
  ctx.fillStyle = skin.cube[0];
  ctx.strokeStyle = skin.cube[1];
  ctx.lineWidth = 2;
  ctx.fillRect(sx, sy, PLAYER_W, PLAYER_H);
  ctx.strokeRect(sx, sy, PLAYER_W, PLAYER_H);
  ctx.fillStyle = "#fff";
  ctx.fillRect(sx + 8, sy + 10, 4, 4);
  ctx.fillRect(sx + 20, sy + 10, 4, 4);
  ctx.beginPath();
  ctx.moveTo(sx + 8, sy + 22);
  ctx.quadraticCurveTo(sx + PLAYER_W / 2, sy + 26, sx + PLAYER_W - 8, sy + 22);
  ctx.stroke();
  ctx.restore();
}

function drawPlayerShip(sx, sy) {
  const skin = getCurrentSkin();
  const cx = sx + PLAYER_W / 2;
  const cy = sy + PLAYER_H / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(playerSpin);
  ctx.translate(-cx, -cy);
  ctx.fillStyle = skin.ship[0];
  ctx.strokeStyle = skin.ship[1];
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx + PLAYER_W, cy);
  ctx.lineTo(sx, sy + 6);
  ctx.lineTo(sx, sy + PLAYER_H - 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.fillRect(sx + 6, cy - 3, 5, 5);
  ctx.restore();
}

function drawPlayer() {
  const sx = PLAYER_SCREEN_X;
  const sy = playerY;
  if (playerMode === "ship") drawPlayerShip(sx, sy);
  else drawPlayerCube(sx, sy);
}

function drawDistanceHud() {
  const m = Math.floor(metersNow());
  ctx.save();
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.fillStyle = "#e0aaff";
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 4;
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText(`${m} м`, W - 14, 12);
  ctx.restore();
}

function drawModeHud() {
  ctx.save();
  ctx.font = "600 15px system-ui, sans-serif";
  ctx.fillStyle = playerMode === "ship" ? "#7cfbff" : "#c9b8ff";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  let line1 = playerMode === "ship" ? "Корабль" : "Куб";
  let line2 = `Сложн. ${difficultyTier()} · ${Math.round(currentScrollSpeed())} px/s`;
  ctx.fillText(line1, 14, 12);
  ctx.font = "500 13px system-ui, sans-serif";
  ctx.fillStyle = "#a898cc";
  ctx.fillText(line2, 14, 32);
  ctx.restore();
}

function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);

  drawBackground();
  drawTerrain();
  drawObstacles();
  drawBullets();
  drawPlayer();
  drawDistanceHud();
  drawModeHud();

  requestAnimationFrame(loop);
}

function jumpCube(now) {
  if (state === "menu") return;
  if (state === "gameover" || state === "won") return;
  if (playerMode !== "cube") return;

  const dt = now - lastJumpTapMs;
  lastJumpTapMs = now;

  if (grounded) {
    playerVy = JUMP_V;
    grounded = false;
    airBoostUsed = false;
    return;
  }

  if (!airBoostUsed && dt > 30 && dt < DOUBLE_TAP_MS) {
    playerVy = JUMP_BOOST;
    airBoostUsed = true;
  }
}

window.addEventListener("keydown", (e) => {
  if ((e.code === "KeyH" || e.key === "h" || e.key === "H") && (state === "gameover" || state === "won")) {
    e.preventDefault();
    toggleEndOverlay();
    return;
  }
  if (e.code === "Enter" || e.key === "Enter") {
    const t = /** @type {HTMLElement | null} */ (e.target);
    if (t && t.id === "promo-input") {
      e.preventDefault();
      applyPromoFromInput();
      return;
    }
    if (t && (t.id === "name-input" || t.id === "name-password")) {
      e.preventDefault();
      confirmNameDialog();
      return;
    }
    if (state === "gameover" || state === "won") {
      e.preventDefault();
      tryRequestNewGame();
    }
    return;
  }
  if (e.code === "Space" || e.key === " ") {
    e.preventDefault();
    if (state === "menu") return;
    if (state === "gameover" || state === "won") return;
    spaceKeyHeld = true;
    if (playerMode === "cube" && !e.repeat) {
      jumpCube(performance.now());
    }
  }
  if ((e.code === "ControlLeft" || e.code === "ControlRight") && !e.repeat) {
    e.preventDefault();
    tryShoot(performance.now());
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "Space" || e.key === " ") {
    e.preventDefault();
    spaceKeyHeld = false;
  }
});

canvas.addEventListener("contextmenu", (e) => e.preventDefault());

canvas.addEventListener("mousedown", (e) => {
  if (e.button === 2) {
    e.preventDefault();
    tryShoot(performance.now());
    return;
  }
  if (e.button !== 0) return;
  e.preventDefault();
  if (skinsOverlayOpen()) return;
  if (nameOverlayOpen()) return;
  if (state === "menu") {
    return;
  }
  if (state === "gameover" || state === "won") {
    return;
  }
  if (state !== "playing") return;
  mouseLeftHeld = true;
  if (playerMode === "cube") {
    jumpCube(performance.now());
  }
});

window.addEventListener("mouseup", (e) => {
  if (e.button === 0) mouseLeftHeld = false;
});

const promoSubmit = document.getElementById("promo-submit");
if (promoSubmit) promoSubmit.addEventListener("click", () => applyPromoFromInput());

if (btnMmNew) btnMmNew.addEventListener("click", () => tryRequestNewGame());
if (btnNewGame) btnNewGame.addEventListener("click", () => tryRequestNewGame());
if (btnMmSkins) {
  btnMmSkins.addEventListener("click", () => {
    if (!skinsOverlay) return;
    skinsOverlay.classList.toggle("hidden");
    if (!skinsOverlay.classList.contains("hidden")) renderSkinsPanel();
    updateMobileControlsVisibility();
  });
}
if (btnMmRecords) {
  btnMmRecords.addEventListener("click", () => {
    if (recordsOverlay) recordsOverlay.classList.remove("hidden");
    renderMyRecords();
    updateMobileControlsVisibility();
  });
}
if (recordsClose && recordsOverlay) {
  recordsClose.addEventListener("click", () => {
    recordsOverlay.classList.add("hidden");
    updateMobileControlsVisibility();
  });
}
if (btnChangeName) {
  btnChangeName.addEventListener("click", () => {
    pendingNewGameAfterName = false;
    openNameOverlay();
  });
}
if (nameOk) nameOk.addEventListener("click", () => confirmNameDialog());
if (nameCancel) {
  nameCancel.addEventListener("click", () => closeNameOverlay());
}
if (skinsClose && skinsOverlay) {
  skinsClose.addEventListener("click", () => {
    skinsOverlay.classList.add("hidden");
    updateMobileControlsVisibility();
  });
}
if (btnToMenu) btnToMenu.addEventListener("click", () => goToMenu());
if (btnToggleOverlay) btnToggleOverlay.addEventListener("click", () => toggleEndOverlay());
if (btnShowOverlay) btnShowOverlay.addEventListener("click", () => showEndOverlay());

if (IS_MOBILE_INPUT) {
  if (hintEl) hintEl.textContent = "Моб. управление: кнопки снизу — прыжок/вверх";
  document.addEventListener(
    "dblclick",
    (e) => {
      e.preventDefault();
    },
    { passive: false }
  );
  document.addEventListener(
    "gesturestart",
    (e) => {
      e.preventDefault();
    },
    { passive: false }
  );
  document.addEventListener(
    "gesturechange",
    (e) => {
      e.preventDefault();
    },
    { passive: false }
  );
}

if (mobileJumpBtn) {
  const jumpDown = (e) => {
    e.preventDefault();
    if (state !== "playing") return;
    if (skinsOverlayOpen() || nameOverlayOpen()) return;
    mouseLeftHeld = true;
    spaceKeyHeld = true;
    if (playerMode === "cube") jumpCube(performance.now());
  };
  const jumpUp = (e) => {
    e.preventDefault();
    mouseLeftHeld = false;
    spaceKeyHeld = false;
  };
  mobileJumpBtn.addEventListener("pointerdown", jumpDown);
  mobileJumpBtn.addEventListener("pointerup", jumpUp);
  mobileJumpBtn.addEventListener("pointercancel", jumpUp);
  mobileJumpBtn.addEventListener("pointerleave", jumpUp);
}

if (mobileShootBtn) {
  mobileShootBtn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    tryShoot(performance.now());
  });
}

updatePointsDisplay();
updatePlayerTagDisplay();
goToMenu();
updateMobileControlsVisibility();
requestAnimationFrame(loop);
