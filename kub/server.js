const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3847;
const publicDir = path.join(__dirname, "public");
const dataDir = path.join(__dirname, "data");
const dataFile = path.join(dataDir, "store.json");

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
    return { users, records };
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
    return res.json({ ok: true, created: false, name });
  }

  store.users.push({
    name,
    passHash,
    createdAt: Date.now(),
    lastLoginAt: Date.now(),
  });
  writeStore(store);
  return res.json({ ok: true, created: true, name });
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
  const user = store.users.find((u) => u && u.name === name);
  if (!user) return res.status(404).json({ ok: false, error: "Аккаунт не найден" });
  if (user.passHash !== hashPassword(password)) {
    return res.status(401).json({ ok: false, error: "Неверный пароль" });
  }

  store.records.push({
    n: name,
    m: Math.max(0, Math.floor(m)),
    z: Math.max(0, Math.floor(z)),
    finish,
    t,
  });
  store.records.sort((a, b) => b.m - a.m);
  store.records = store.records.slice(0, 2000);
  writeStore(store);
  return res.json({ ok: true });
});

app.get("/api/records/top", (req, res) => {
  const limit = Math.min(2000, Math.max(1, Number(req.query.limit) || 10));
  const store = readStore();
  const top = [...store.records].sort((a, b) => b.m - a.m).slice(0, limit);
  res.json({ ok: true, records: top });
});

app.get("/api/records/my/:name", (req, res) => {
  const name = sanitizeName(req.params.name);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
  if (!name) return res.json({ ok: true, records: [] });
  const store = readStore();
  const mine = store.records
    .filter((r) => (r.n || "") === name)
    .sort((a, b) => b.m - a.m)
    .slice(0, limit);
  res.json({ ok: true, records: mine });
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

app.listen(PORT, () => {
  console.log(`http://0.0.0.0:${PORT}`);
});
