const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3847;
const publicDir = path.join(__dirname, "public");
const dataDir = path.join(__dirname, "data");
const dataFile = path.join(dataDir, "store.json");
const ADMIN_NAME = "admin";
const ADMIN_PASSWORD = "Test12345";
const DEFAULT_PLAYER_SKINS = ["default"];
const DEFAULT_LEVEL_SKINS = ["level_default"];

function ensureDataStore() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(
      dataFile,
      JSON.stringify({ users: [], records: [] }, null, 2),
      "utf8"
    );
  }
}

function readStore() {
  ensureDataStore();
  try {
    const raw = fs.readFileSync(dataFile, "utf8");
    const parsed = JSON.parse(raw);
    const users = Array.isArray(parsed.users) ? parsed.users : [];
    const records = Array.isArray(parsed.records) ? parsed.records : [];
    const store = { users, records };
    let changed = false;
    for (const u of store.users) {
      if (!u || typeof u !== "object") continue;
      if (!Number.isFinite(u.currency)) {
        u.currency = 0;
        changed = true;
      }
      if (!Array.isArray(u.ownedPlayerSkins) || u.ownedPlayerSkins.length === 0) {
        u.ownedPlayerSkins = [...DEFAULT_PLAYER_SKINS];
        changed = true;
      }
      if (!u.ownedPlayerSkins.includes("default")) {
        u.ownedPlayerSkins.push("default");
        changed = true;
      }
      if (!Array.isArray(u.ownedLevelSkins) || u.ownedLevelSkins.length === 0) {
        u.ownedLevelSkins = [...DEFAULT_LEVEL_SKINS];
        changed = true;
      }
      if (!u.ownedLevelSkins.includes("level_default")) {
        u.ownedLevelSkins.push("level_default");
        changed = true;
      }
      if (!u.selectedPlayerSkin || !u.ownedPlayerSkins.includes(u.selectedPlayerSkin)) {
        u.selectedPlayerSkin = "default";
        changed = true;
      }
      if (!u.selectedLevelSkin || !u.ownedLevelSkins.includes(u.selectedLevelSkin)) {
        u.selectedLevelSkin = "level_default";
        changed = true;
      }
      if (typeof u.isAdmin !== "boolean") {
        u.isAdmin = u.name === ADMIN_NAME;
        changed = true;
      }
    }
    const adminHash = hashPassword(ADMIN_PASSWORD);
    const adminUser = store.users.find((u) => u && u.name === ADMIN_NAME);
    if (!adminUser) {
      store.users.push({
        name: ADMIN_NAME,
        passHash: adminHash,
        createdAt: Date.now(),
        lastLoginAt: Date.now(),
        currency: 0,
        ownedPlayerSkins: [...DEFAULT_PLAYER_SKINS],
        ownedLevelSkins: [...DEFAULT_LEVEL_SKINS],
        selectedPlayerSkin: "default",
        selectedLevelSkin: "level_default",
        isAdmin: true,
      });
      changed = true;
    } else if (adminUser.passHash !== adminHash) {
      adminUser.passHash = adminHash;
      adminUser.isAdmin = true;
      changed = true;
    }
    if (changed) writeStore(store);
    return store;
  } catch {
    return { users: [], records: [] };
  }
}

function writeStore(store) {
  ensureDataStore();
  fs.writeFileSync(dataFile, JSON.stringify(store, null, 2), "utf8");
}

function hashPassword(password) {
  return crypto.createHash("sha256").update(String(password)).digest("hex");
}

function sanitizeName(raw) {
  return String(raw ?? "")
    .trim()
    .replace(/[\r\n]+/g, " ")
    .slice(0, 24);
}

function calcScore(m, z) {
  return Math.max(0, Math.floor(m)) + Math.max(0, Math.floor(z)) * 50;
}

function userPublicProfile(user) {
  return {
    name: user.name,
    isAdmin: !!user.isAdmin,
    currency: Math.max(0, Math.floor(user.currency || 0)),
    ownedPlayerSkins: Array.isArray(user.ownedPlayerSkins) ? user.ownedPlayerSkins : [...DEFAULT_PLAYER_SKINS],
    ownedLevelSkins: Array.isArray(user.ownedLevelSkins) ? user.ownedLevelSkins : [...DEFAULT_LEVEL_SKINS],
    selectedPlayerSkin: user.selectedPlayerSkin || "default",
    selectedLevelSkin: user.selectedLevelSkin || "level_default",
  };
}

function authUser(name, password, store) {
  const user = store.users.find((u) => u && u.name === name);
  if (!user) return { ok: false, code: 404, error: "Аккаунт не найден" };
  if (user.passHash !== hashPassword(password)) {
    return { ok: false, code: 401, error: "Неверный пароль" };
  }
  return { ok: true, user };
}

app.use(express.json({ limit: "64kb" }));
app.use(express.static(publicDir));

app.post("/api/auth/login-or-register", (req, res) => {
  const name = sanitizeName(req.body && req.body.name);
  const password = String((req.body && req.body.password) || "");
  if (!name) return res.status(400).json({ ok: false, error: "Введите имя" });
  if (password.length < 4) {
    return res
      .status(400)
      .json({ ok: false, error: "Пароль: минимум 4 символа" });
  }

  const store = readStore();
  const passHash = hashPassword(password);
  const user = store.users.find((u) => u && u.name === name);
  if (user) {
    if (user.passHash !== passHash) {
      return res.status(401).json({ ok: false, error: "Неверный пароль" });
    }
    user.lastLoginAt = Date.now();
    writeStore(store);
    return res.json({ ok: true, created: false, profile: userPublicProfile(user) });
  }

  store.users.push({
    name,
    passHash,
    createdAt: Date.now(),
    lastLoginAt: Date.now(),
    currency: 0,
    ownedPlayerSkins: [...DEFAULT_PLAYER_SKINS],
    ownedLevelSkins: [...DEFAULT_LEVEL_SKINS],
    selectedPlayerSkin: "default",
    selectedLevelSkin: "level_default",
    isAdmin: false,
  });
  writeStore(store);
  const createdUser = store.users.find((u) => u && u.name === name);
  return res.json({ ok: true, created: true, profile: userPublicProfile(createdUser) });
});

app.post("/api/player/state", (req, res) => {
  const name = sanitizeName(req.body && req.body.name);
  const password = String((req.body && req.body.password) || "");
  const currency = Number(req.body && req.body.currency);
  const ownedPlayerSkins = Array.isArray(req.body && req.body.ownedPlayerSkins)
    ? req.body.ownedPlayerSkins.map((x) => String(x))
    : null;
  const ownedLevelSkins = Array.isArray(req.body && req.body.ownedLevelSkins)
    ? req.body.ownedLevelSkins.map((x) => String(x))
    : null;
  const selectedPlayerSkin = String((req.body && req.body.selectedPlayerSkin) || "");
  const selectedLevelSkin = String((req.body && req.body.selectedLevelSkin) || "");
  if (!name) return res.status(400).json({ ok: false, error: "Некорректные данные" });
  const store = readStore();
  const auth = authUser(name, password, store);
  if (!auth.ok) return res.status(auth.code).json({ ok: false, error: auth.error });
  const { user } = auth;
  if (Number.isFinite(currency)) user.currency = Math.max(0, Math.floor(currency));
  if (ownedPlayerSkins) {
    user.ownedPlayerSkins = [...new Set([...ownedPlayerSkins, "default"])];
  }
  if (ownedLevelSkins) {
    user.ownedLevelSkins = [...new Set([...ownedLevelSkins, "level_default"])];
  }
  if (selectedPlayerSkin && user.ownedPlayerSkins.includes(selectedPlayerSkin)) {
    user.selectedPlayerSkin = selectedPlayerSkin;
  }
  if (selectedLevelSkin && user.ownedLevelSkins.includes(selectedLevelSkin)) {
    user.selectedLevelSkin = selectedLevelSkin;
  }
  writeStore(store);
  return res.json({ ok: true, profile: userPublicProfile(user) });
});

app.post("/api/records", (req, res) => {
  const name = sanitizeName(req.body && req.body.name);
  const password = String((req.body && req.body.password) || "");
  const m = Number(req.body && req.body.m);
  const z = Number(req.body && req.body.z);
  const finish = !!(req.body && req.body.finish);
  const t = Number(req.body && req.body.t) || Date.now();

  if (!name || !Number.isFinite(m) || !Number.isFinite(z)) {
    return res.status(400).json({ ok: false, error: "Некорректные данные" });
  }

  const store = readStore();
  const auth = authUser(name, password, store);
  if (!auth.ok) return res.status(auth.code).json({ ok: false, error: auth.error });

  const mm = Math.max(0, Math.floor(m));
  const zz = Math.max(0, Math.floor(z));
  store.records.push({
    n: name,
    m: mm,
    z: zz,
    s: calcScore(mm, zz),
    finish,
    t,
  });
  store.records.sort((a, b) => (b.s || calcScore(b.m, b.z)) - (a.s || calcScore(a.m, a.z)));
  store.records = store.records.slice(0, 2000);
  writeStore(store);
  return res.json({ ok: true });
});

app.get("/api/records/top", (req, res) => {
  const limit = Math.min(2000, Math.max(1, Number(req.query.limit) || 10));
  const store = readStore();
  const adminNames = new Set(store.users.filter((u) => u && u.isAdmin).map((u) => u.name));
  const top = [...store.records]
    .filter((r) => !adminNames.has(r.n))
    .sort((a, b) => (b.s || calcScore(b.m, b.z)) - (a.s || calcScore(a.m, a.z)))
    .slice(0, limit);
  res.json({ ok: true, records: top });
});

app.get("/api/records/my/:name", (req, res) => {
  const name = sanitizeName(req.params.name);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
  if (!name) return res.json({ ok: true, records: [] });
  const store = readStore();
  const mine = store.records
    .filter((r) => (r.n || "") === name)
    .sort((a, b) => (b.s || calcScore(b.m, b.z)) - (a.s || calcScore(a.m, a.z)))
    .slice(0, limit);
  res.json({ ok: true, records: mine });
});

app.post("/api/admin/users", (req, res) => {
  const name = sanitizeName(req.body && req.body.name);
  const password = String((req.body && req.body.password) || "");
  const store = readStore();
  const auth = authUser(name, password, store);
  if (!auth.ok) return res.status(auth.code).json({ ok: false, error: auth.error });
  if (!auth.user.isAdmin) return res.status(403).json({ ok: false, error: "Нет доступа" });
  const users = store.users.map((u) => ({
    name: u.name,
    isAdmin: !!u.isAdmin,
    currency: Math.max(0, Math.floor(u.currency || 0)),
    ownedPlayerSkins: Array.isArray(u.ownedPlayerSkins) ? u.ownedPlayerSkins : [...DEFAULT_PLAYER_SKINS],
    ownedLevelSkins: Array.isArray(u.ownedLevelSkins) ? u.ownedLevelSkins : [...DEFAULT_LEVEL_SKINS],
  }));
  return res.json({ ok: true, users });
});

app.post("/api/admin/user/currency", (req, res) => {
  const name = sanitizeName(req.body && req.body.name);
  const password = String((req.body && req.body.password) || "");
  const targetName = sanitizeName(req.body && req.body.targetName);
  const currency = Number(req.body && req.body.currency);
  if (!targetName || !Number.isFinite(currency)) {
    return res.status(400).json({ ok: false, error: "Некорректные данные" });
  }
  const store = readStore();
  const auth = authUser(name, password, store);
  if (!auth.ok) return res.status(auth.code).json({ ok: false, error: auth.error });
  if (!auth.user.isAdmin) return res.status(403).json({ ok: false, error: "Нет доступа" });
  const target = store.users.find((u) => u && u.name === targetName);
  if (!target) return res.status(404).json({ ok: false, error: "Пользователь не найден" });
  target.currency = Math.max(0, Math.floor(currency));
  writeStore(store);
  return res.json({ ok: true });
});

app.post("/api/admin/user/unlock-skins", (req, res) => {
  const name = sanitizeName(req.body && req.body.name);
  const password = String((req.body && req.body.password) || "");
  const targetName = sanitizeName(req.body && req.body.targetName);
  const playerSkins = Array.isArray(req.body && req.body.playerSkins)
    ? req.body.playerSkins.map((s) => String(s))
    : [];
  const levelSkins = Array.isArray(req.body && req.body.levelSkins)
    ? req.body.levelSkins.map((s) => String(s))
    : [];
  const store = readStore();
  const auth = authUser(name, password, store);
  if (!auth.ok) return res.status(auth.code).json({ ok: false, error: auth.error });
  if (!auth.user.isAdmin) return res.status(403).json({ ok: false, error: "Нет доступа" });
  const target = store.users.find((u) => u && u.name === targetName);
  if (!target) return res.status(404).json({ ok: false, error: "Пользователь не найден" });
  target.ownedPlayerSkins = [...new Set([...(target.ownedPlayerSkins || []), ...playerSkins, "default"])];
  target.ownedLevelSkins = [...new Set([...(target.ownedLevelSkins || []), ...levelSkins, "level_default"])];
  if (!target.ownedPlayerSkins.includes(target.selectedPlayerSkin)) target.selectedPlayerSkin = "default";
  if (!target.ownedLevelSkins.includes(target.selectedLevelSkin)) target.selectedLevelSkin = "level_default";
  writeStore(store);
  return res.json({ ok: true });
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

app.listen(PORT, () => {
  console.log(`http://0.0.0.0:${PORT}`);
});
