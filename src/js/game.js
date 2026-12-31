/* =========================================================
   OBSIDIAN — Neon Overdrive (Pure HTML5 Canvas Space Shooter)
   Connected to Firebase Auth + Realtime Database High Scores
   ========================================================= */

import {
  watchFirebaseAuth,
  logoutFirebase,
  getUserProfileFromDB,
  getUserHighScoreFromDB,
  saveHighScoreToDB,
  getTopPlayersFromDB,
} from "../firebase/config.js";

const KEY_SESSION_LOCAL = "obsidian_session_local_v2";

// ---------------- DOM Elements ----------------
const navAvatar = document.getElementById("navAvatar");
const navUsername = document.getElementById("navUsername");
const logoutBtn = document.getElementById("logoutBtn");

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const startBtn = document.getElementById("startBtn");
const pauseBtn = document.getElementById("pauseBtn");
const restartBtn = document.getElementById("restartBtn");
const soundBtn = document.getElementById("soundBtn");

const scoreVal = document.getElementById("scoreVal");
const bestVal = document.getElementById("bestVal");
const comboVal = document.getElementById("comboVal");
const waveVal = document.getElementById("waveVal");
const weaponVal = document.getElementById("weaponVal");
const shieldLabel = document.getElementById("shieldLabel");
const shieldPips = document.getElementById("shieldPips");
const energyShieldTrack = document.getElementById("energyShieldTrack");
const energyShieldFill = document.getElementById("energyShieldFill");

const overlay = document.getElementById("overlay");
const overlayKicker = document.getElementById("overlayKicker");
const overlayTitle = document.getElementById("overlayTitle");
const overlayDesc = document.getElementById("overlayDesc");
const overlayStats = document.getElementById("overlayStats");
const finalScoreVal = document.getElementById("finalScoreVal");
const finalBestVal = document.getElementById("finalBestVal");
const finalWaveVal = document.getElementById("finalWaveVal");
const newRecordBadge = document.getElementById("newRecordBadge");
const overlayActionBtn = document.getElementById("overlayActionBtn");

const syncStatus = document.getElementById("syncStatus");
const syncText = document.getElementById("syncText");
const sideBestVal = document.getElementById("sideBestVal");
const sideBestSub = document.getElementById("sideBestSub");
const leaderboardList = document.getElementById("leaderboardList");
const refreshBoardBtn = document.getElementById("refreshBoardBtn");
const lbNote = document.getElementById("lbNote");
const touchFireBtn = document.getElementById("touchFireBtn");
const toastRegion = document.getElementById("toastRegion");

// ---------------- Auth / Player State ----------------
function readLocalSession() {
  try {
    const raw = localStorage.getItem(KEY_SESSION_LOCAL);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

let currentUser = readLocalSession();
let firebaseUserRef = null;
let bestScore = 0;

function getLocalScoreKey() {
  return `obsidian_highscore_${currentUser ? currentUser.userId || currentUser.uid : "guest"}`;
}

function loadLocalBest() {
  try {
    return Number(localStorage.getItem(getLocalScoreKey()) || 0);
  } catch {
    return 0;
  }
}

function saveLocalBest(score) {
  try {
    localStorage.setItem(getLocalScoreKey(), String(score));
  } catch {
    // Ignore storage errors
  }
}

function showToast(message, variant = "info") {
  const el = document.createElement("div");
  el.className = `toast is-${variant}`;
  el.textContent = message;
  toastRegion.appendChild(el);
  setTimeout(() => el.remove(), 2900);
}

function syncProfileUI() {
  const tag = (currentUser && currentUser.tag) || "Player";
  navAvatar.textContent = tag.charAt(0).toUpperCase();
  navUsername.textContent = tag;
  bestVal.textContent = bestScore.toLocaleString("en-US");
  sideBestVal.textContent = bestScore.toLocaleString("en-US");
}

function setSyncState(isCloud, label, subText) {
  syncStatus.classList.toggle("is-local", !isCloud);
  syncText.textContent = label;
  if (subText) sideBestSub.textContent = subText;
}

async function refreshLeaderboard() {
  const res = await getTopPlayersFromDB(8);
  leaderboardList.replaceChildren();

  if (!res.ok) {
    // Graceful fallback when RTDB rules only allow reading own users/$uid node
    const me = document.createElement("li");
    me.className = "lb-row is-me";
    const left = document.createElement("div");
    left.className = "lb-left";
    const rank = document.createElement("span");
    rank.className = "lb-rank";
    rank.textContent = "#1";
    const name = document.createElement("span");
    name.className = "lb-name";
    name.textContent = `${(currentUser && currentUser.tag) || "You"} (You)`;
    left.append(rank, name);
    const sc = document.createElement("span");
    sc.className = "lb-score";
    sc.textContent = bestScore.toLocaleString("en-US");
    me.append(left, sc);
    leaderboardList.appendChild(me);
    lbNote.textContent = "Showing your synced record. Allow read on /users in Firebase RTDB rules to display global rankings.";
    return;
  }

  lbNote.textContent = res.players.length > 0 ? "Live from Firebase Realtime Database." : "";

  if (res.players.length === 0) {
    const empty = document.createElement("li");
    empty.className = "lb-empty";
    empty.textContent = "No high scores yet. Set the first record!";
    leaderboardList.appendChild(empty);
    return;
  }

  res.players.forEach((p, idx) => {
    const li = document.createElement("li");
    const isMe = firebaseUserRef && p.uid === firebaseUserRef.uid;
    li.className = `lb-row${isMe ? " is-me" : ""}`;

    const left = document.createElement("div");
    left.className = "lb-left";

    const rank = document.createElement("span");
    rank.className = "lb-rank";
    rank.textContent = `#${idx + 1}`;

    const name = document.createElement("span");
    name.className = "lb-name";
    name.textContent = isMe ? `${p.tag} (You)` : p.tag;

    const sc = document.createElement("span");
    sc.className = "lb-score";
    sc.textContent = p.highScore.toLocaleString("en-US");

    left.append(rank, name);
    li.append(left, sc);
    leaderboardList.appendChild(li);
  });
}

refreshBoardBtn.addEventListener("click", () => {
  refreshLeaderboard();
  showToast("Leaderboard refreshed.");
});

// ---------------- Logout ----------------
logoutBtn.addEventListener("click", async () => {
  try {
    await logoutFirebase();
  } catch {
    // Ignore
  }
  localStorage.removeItem(KEY_SESSION_LOCAL);
  window.location.replace("index.html");
});

// ---------------- Web Audio Synth SFX (zero external files) ----------------
let soundEnabled = true;
let audioCtx = null;

function ensureAudio() {
  if (!soundEnabled) return null;
  if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freqStart, freqEnd, duration, type = "triangle", gainPeak = 0.045) {
  const ctxA = ensureAudio();
  if (!ctxA) return;
  const now = ctxA.currentTime;
  const osc = ctxA.createOscillator();
  const gain = ctxA.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
  gain.gain.setValueAtTime(gainPeak, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain).connect(ctxA.destination);
  osc.start(now);
  osc.stop(now + duration);
}

soundBtn.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundBtn.classList.toggle("is-muted", !soundEnabled);
  soundBtn.setAttribute("aria-pressed", String(soundEnabled));
});

// ---------------- Canvas Game Engine ----------------
const W = canvas.width;
const H = canvas.height;

const keys = new Set();
const touchDirs = new Set();
let pointerActive = false;
let pointerTarget = { x: W / 2, y: H - 80 };

const MIN_BULLET_LEVEL = 2;
const MAX_BULLET_LEVEL = 7;
const SHIELD_DURATION = 8.0;

// Game state
let state = "ready"; // ready | playing | paused | over
let score = 0;
let wave = 1;
let combo = 1;
let comboTimer = 0;
let bulletLevel = MIN_BULLET_LEVEL;
let shieldActive = false;
let shieldTimer = 0;
let upgradeFlash = 0;
let upgradeFlashColor = "#22c55e";
let spawnTimer = 0;
let pickupTimer = 5.5;
let fireCooldown = 0;
let shakeTime = 0;
let shakePower = 0;
let gridOffset = 0;
let rafId = null;
let lastFrame = 0;

const player = {
  x: W / 2,
  y: H - 72,
  r: 18,
  speed: 350,
  hp: 3,
  maxHp: 3,
  invuln: 0,
  tilt: 0,
};

let bullets = [];
let enemies = [];
let pickups = [];
let particles = [];
let popups = [];

// Parallax starfield
const stars = Array.from({ length: 78 }, () => ({
  x: Math.random() * W,
  y: Math.random() * H,
  size: Math.random() * 1.9 + 0.5,
  speed: Math.random() * 68 + 22,
  alpha: Math.random() * 0.55 + 0.2,
  tint: Math.random() > 0.4 ? "#c4b5fd" : "#67e8f9",
}));

function resetGameEntities() {
  player.x = W / 2;
  player.y = H - 72;
  player.hp = player.maxHp;
  player.invuln = 0;
  player.tilt = 0;
  score = 0;
  wave = 1;
  combo = 1;
  comboTimer = 0;
  bulletLevel = MIN_BULLET_LEVEL;
  shieldActive = false;
  shieldTimer = 0;
  upgradeFlash = 0;
  spawnTimer = 0.55;
  pickupTimer = 5.5;
  fireCooldown = 0;
  shakeTime = 0;
  bullets = [];
  enemies = [];
  pickups = [];
  particles = [];
  popups = [];
  updateHUD();
}

function updateHUD() {
  scoreVal.textContent = score.toLocaleString("en-US");
  bestVal.textContent = Math.max(bestScore, score).toLocaleString("en-US");
  comboVal.textContent = `x${combo}`;
  waveVal.textContent = String(wave);
  if (weaponVal) {
    const isMax = bulletLevel >= MAX_BULLET_LEVEL;
    weaponVal.textContent = isMax ? "LVL MAX" : `LVL ${bulletLevel}/${MAX_BULLET_LEVEL}`;
    weaponVal.classList.toggle("is-max", isMax);
  }

  const pips = shieldPips.querySelectorAll(".pip");
  pips.forEach((pip, i) => pip.classList.toggle("active", i < player.hp));
  shieldPips.setAttribute("aria-label", `${player.hp} hull points remaining`);

  if (shieldLabel && energyShieldTrack && energyShieldFill) {
    if (shieldActive) {
      shieldLabel.textContent = `SHIELD ${shieldTimer.toFixed(1)}s`;
      energyShieldTrack.hidden = false;
      energyShieldFill.style.width = `${Math.max(0, Math.min(100, (shieldTimer / SHIELD_DURATION) * 100))}%`;
    } else {
      shieldLabel.textContent = "Hull";
      energyShieldTrack.hidden = true;
    }
  }
}

function setOverlay(mode, isNewRecord = false) {
  overlayStats.hidden = mode !== "over";
  newRecordBadge.hidden = !isNewRecord;

  if (mode === "ready") {
    overlayKicker.textContent = "READY TO LAUNCH";
    overlayTitle.textContent = "NEON OVERDRIVE";
    overlayDesc.textContent =
      "Pilot your obsidian starfighter through neon waves. Dodge incoming raiders, destroy drones, and collect energy cores to multiply your score.";
    overlayActionBtn.textContent = "Start Mission";
    overlay.hidden = false;
  } else if (mode === "paused") {
    overlayKicker.textContent = "SYSTEM PAUSED";
    overlayTitle.textContent = "PAUSED";
    overlayDesc.textContent = "Take a breather. Resume whenever you're ready to jump back in.";
    overlayActionBtn.textContent = "Resume";
    overlay.hidden = false;
  } else if (mode === "over") {
    overlayKicker.textContent = "SHIELD DEPLETED";
    overlayTitle.textContent = "GAME OVER";
    overlayDesc.textContent = isNewRecord
      ? "Incredible flying — you beat your personal best!"
      : "Good run, pilot. Sharpen your drift and push for a higher wave.";
    finalScoreVal.textContent = score.toLocaleString("en-US");
    finalBestVal.textContent = bestScore.toLocaleString("en-US");
    finalWaveVal.textContent = String(wave);
    overlayActionBtn.textContent = "Play Again";
    overlay.hidden = false;
  } else {
    overlay.hidden = true;
  }
}

function startGame() {
  ensureAudio();
  if (state === "paused") {
    state = "playing";
    pauseBtn.textContent = "Pause";
    setOverlay("hidden");
    lastFrame = performance.now();
    return;
  }
  resetGameEntities();
  state = "playing";
  startBtn.disabled = true;
  pauseBtn.disabled = false;
  pauseBtn.textContent = "Pause";
  setOverlay("hidden");
  lastFrame = performance.now();
}

function togglePause() {
  if (state === "playing") {
    state = "paused";
    pauseBtn.textContent = "Resume";
    setOverlay("paused");
  } else if (state === "paused") {
    state = "playing";
    pauseBtn.textContent = "Pause";
    setOverlay("hidden");
    lastFrame = performance.now();
  }
}

function restartGame() {
  resetGameEntities();
  state = "playing";
  startBtn.disabled = true;
  pauseBtn.disabled = false;
  pauseBtn.textContent = "Pause";
  setOverlay("hidden");
  lastFrame = performance.now();
}

async function handleGameOver() {
  state = "over";
  startBtn.disabled = false;
  pauseBtn.disabled = true;
  pauseBtn.textContent = "Pause";

  let isNewRecord = false;
  if (score > bestScore) {
    bestScore = score;
    isNewRecord = true;
    saveLocalBest(bestScore);
    syncProfileUI();
    playTone(520, 920, 0.28, "triangle", 0.06);

    if (firebaseUserRef) {
      const res = await saveHighScoreToDB(
        firebaseUserRef.uid,
        bestScore,
        currentUser ? currentUser.tag : "Player"
      );
      if (res.saved) {
        bestScore = res.highScore;
        setSyncState(true, "Synced", `Saved to users/${firebaseUserRef.uid.slice(0, 6)}.../highScore`);
        showToast(`New High Score saved to Firebase: ${bestScore.toLocaleString("en-US")}`, "success");
        refreshLeaderboard();
      } else {
        setSyncState(false, "Local cache", "Saved locally (check RTDB rules)");
      }
    }
  } else {
    playTone(220, 70, 0.35, "sawtooth", 0.055);
  }

  setOverlay("over", isNewRecord);
}

// Button listeners
startBtn.addEventListener("click", startGame);
pauseBtn.addEventListener("click", togglePause);
restartBtn.addEventListener("click", restartGame);
overlayActionBtn.addEventListener("click", () => {
  if (state === "paused") togglePause();
  else startGame();
});

// Keyboard controls
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
    if (state === "playing") e.preventDefault();
  }
  keys.add(k);

  if (k === "p" || (k === "escape" && (state === "playing" || state === "paused"))) {
    togglePause();
  } else if (k === "r" && state !== "ready") {
    restartGame();
  } else if (k === "enter" && (state === "ready" || state === "over")) {
    startGame();
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.key.toLowerCase());
});

// Mobile button controls
document.querySelectorAll("[data-dir]").forEach((btn) => {
  const dir = btn.getAttribute("data-dir");
  const down = (e) => {
    e.preventDefault();
    touchDirs.add(dir);
    btn.classList.add("is-pressed");
  };
  const up = () => {
    touchDirs.delete(dir);
    btn.classList.remove("is-pressed");
  };
  btn.addEventListener("pointerdown", down);
  btn.addEventListener("pointerup", up);
  btn.addEventListener("pointerleave", up);
  btn.addEventListener("pointercancel", up);
});

touchFireBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (state === "playing") firePulse(true);
});

// Direct touch / drag steering on canvas
function updatePointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  pointerTarget.x = ((e.clientX - rect.left) / rect.width) * W;
  pointerTarget.y = ((e.clientY - rect.top) / rect.height) * H;
}

canvas.addEventListener("pointerdown", (e) => {
  if (state !== "playing") return;
  pointerActive = true;
  updatePointerPos(e);
});

canvas.addEventListener("pointermove", (e) => {
  if (!pointerActive || state !== "playing") return;
  updatePointerPos(e);
});

window.addEventListener("pointerup", () => {
  pointerActive = false;
});

// ---------------- Spawning & Combat ----------------
function spawnParticles(x, y, color, count = 14, speed = 190) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = Math.random() * speed + 40;
    particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      r: Math.random() * 2.8 + 1,
      life: Math.random() * 0.42 + 0.22,
      maxLife: 0.64,
      color,
    });
  }
}

function addPopup(x, y, text, color) {
  popups.push({ x, y, text, color, life: 0.72, maxLife: 0.72 });
}

function firePulse(isBurst = false) {
  if (fireCooldown > 0 && !isBurst) return;
  const count = bulletLevel;
  const center = (count - 1) / 2;
  const speed = 640;
  const spacing = count <= 3 ? 11 : count <= 5 ? 9.5 : 8.5;
  const angleStep = count <= 2 ? 0 : isBurst ? 0.068 : 0.048;

  for (let i = 0; i < count; i += 1) {
    const offsetIndex = i - center;
    const angle = offsetIndex * angleStep;
    const ox = offsetIndex * spacing;
    bullets.push({
      x: player.x + ox,
      y: player.y - 20 + Math.abs(offsetIndex) * 2,
      vx: Math.sin(angle) * speed,
      vy: -Math.cos(angle) * speed,
      angle,
      r: isBurst ? 4 : 3.2,
    });
  }

  fireCooldown = isBurst ? 0.12 : 0.17;
  playTone(720 + count * 28, 280, 0.06, "triangle", 0.02);
}

function spawnEnemy() {
  const roll = Math.random();
  const baseSpeed = 95 + wave * 17;

  if (roll < 0.56) {
    // Cyan Shard Drone
    enemies.push({
      kind: "drone",
      x: 34 + Math.random() * (W - 68),
      y: -28,
      r: 16,
      hp: 1,
      vx: (Math.random() - 0.5) * 40,
      vy: baseSpeed + Math.random() * 35,
      pts: 100,
      color: "#22d3ee",
      rot: 0,
      flash: 0,
    });
  } else if (roll < 0.82) {
    // Pink Striker (tracks player lightly)
    enemies.push({
      kind: "striker",
      x: 34 + Math.random() * (W - 68),
      y: -30,
      r: 17,
      hp: 2,
      vx: 0,
      vy: baseSpeed * 1.18,
      pts: 180,
      color: "#fb7185",
      rot: 0,
      flash: 0,
    });
  } else {
    // Heavy Obsidian Block
    enemies.push({
      kind: "block",
      x: 42 + Math.random() * (W - 84),
      y: -36,
      r: 23,
      hp: 3 + Math.floor(wave / 4),
      vx: (Math.random() - 0.5) * 26,
      vy: baseSpeed * 0.72,
      pts: 260,
      color: "#a78bfa",
      rot: Math.random() * Math.PI,
      flash: 0,
    });
  }
}

function spawnPickup() {
  // ~58% Green Orb (Weapon Level Up), ~42% Blue Orb (Energy Shield)
  const type = Math.random() < 0.58 ? "weapon" : "shield";
  pickups.push({
    type,
    x: 40 + Math.random() * (W - 80),
    y: -20,
    r: 14,
    vy: 112,
    pulse: Math.random() * Math.PI * 2,
  });
}

// ---------------- Update Loop ----------------
function update(dt) {
  gridOffset = (gridOffset + dt * (110 + wave * 12)) % 48;

  // Starfield always scrolls smoothly
  for (const s of stars) {
    s.y += s.speed * dt * (state === "playing" ? 1.5 : 0.45);
    if (s.y > H + 6) {
      s.y = -6;
      s.x = Math.random() * W;
    }
  }

  if (state !== "playing") return;

  // Wave progression
  wave = Math.floor(score / 1800) + 1;

  // Combo decay
  if (comboTimer > 0) {
    comboTimer -= dt;
    if (comboTimer <= 0) combo = 1;
  }

  // Movement
  let mx = 0;
  let my = 0;
  if (keys.has("arrowleft") || keys.has("a") || touchDirs.has("left")) mx -= 1;
  if (keys.has("arrowright") || keys.has("d") || touchDirs.has("right")) mx += 1;
  if (keys.has("arrowup") || keys.has("w") || touchDirs.has("up")) my -= 1;
  if (keys.has("arrowdown") || keys.has("s") || touchDirs.has("down")) my += 1;

  if (mx !== 0 && my !== 0) {
    const inv = 1 / Math.SQRT2;
    mx *= inv;
    my *= inv;
  }

  if (pointerActive) {
    const dx = pointerTarget.x - player.x;
    const dy = pointerTarget.y - player.y;
    player.x += dx * Math.min(1, dt * 11);
    player.y += dy * Math.min(1, dt * 11);
    player.tilt += (Math.max(-1, Math.min(1, dx / 40)) - player.tilt) * dt * 12;
  } else {
    player.x += mx * player.speed * dt;
    player.y += my * player.speed * dt;
    player.tilt += (mx - player.tilt) * dt * 12;
  }

  player.x = Math.max(24, Math.min(W - 24, player.x));
  player.y = Math.max(36, Math.min(H - 26, player.y));
  if (player.invuln > 0) player.invuln -= dt;
  if (upgradeFlash > 0) upgradeFlash -= dt;

  // Shield timer countdown
  if (shieldActive) {
    shieldTimer -= dt;
    if (shieldTimer <= 0) {
      shieldActive = false;
      shieldTimer = 0;
      addPopup(player.x, player.y - 26, "SHIELD DOWN", "#7dd3fc");
    }
  }

  // Fire (auto-fire enabled + Spacebar pulse)
  fireCooldown -= dt;
  if (keys.has(" ")) {
    firePulse(false);
  } else if (fireCooldown <= 0) {
    firePulse(false);
  }

  // Spawners
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnEnemy();
    spawnTimer = Math.max(0.28, 0.92 - wave * 0.065) * (0.75 + Math.random() * 0.5);
  }

  pickupTimer -= dt;
  if (pickupTimer <= 0) {
    spawnPickup();
    pickupTimer = 6.2 + Math.random() * 3.5;
  }

  // Bullets
  for (let i = bullets.length - 1; i >= 0; i -= 1) {
    const b = bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.y < -20) bullets.splice(i, 1);
  }

  // Enemies
  for (let i = enemies.length - 1; i >= 0; i -= 1) {
    const en = enemies[i];
    if (en.kind === "striker") {
      const steer = Math.sign(player.x - en.x);
      en.vx += steer * 115 * dt;
      en.vx = Math.max(-120, Math.min(120, en.vx));
    }
    en.x += en.vx * dt;
    en.y += en.vy * dt;
    en.rot += (en.kind === "block" ? 1.8 : 0.6) * dt;
    if (en.flash > 0) en.flash -= dt;

    if (en.x < en.r || en.x > W - en.r) en.vx *= -1;
    if (en.y > H + 40) {
      enemies.splice(i, 1);
      continue;
    }

    // Bullet collisions
    let destroyed = false;
    for (let j = bullets.length - 1; j >= 0; j -= 1) {
      const b = bullets[j];
      const dx = b.x - en.x;
      const dy = b.y - en.y;
      if (dx * dx + dy * dy <= (en.r + b.r) * (en.r + b.r)) {
        bullets.splice(j, 1);
        en.hp -= 1;
        en.flash = 0.09;
        spawnParticles(b.x, b.y, en.color, 5, 110);
        if (en.hp <= 0) {
          const gained = en.pts * combo;
          score += gained;
          combo = Math.min(5, combo + 1);
          comboTimer = 2.6;
          spawnParticles(en.x, en.y, en.color, 18, 220);
          addPopup(en.x, en.y - 8, `+${gained}`, en.color);
          playTone(260, 75, 0.14, "sawtooth", 0.032);
          enemies.splice(i, 1);
          destroyed = true;
          break;
        }
      }
    }
    if (destroyed) continue;

    // Player collision (Energy Shield absorbs the hit before Hull!)
    if (player.invuln <= 0) {
      const dx = player.x - en.x;
      const dy = player.y - en.y;
      const hitRadius = shieldActive ? player.r + en.r + 6 : player.r + en.r - 5;
      if (dx * dx + dy * dy <= hitRadius * hitRadius) {
        enemies.splice(i, 1);

        if (shieldActive) {
          shieldActive = false;
          shieldTimer = 0;
          player.invuln = 1.0;
          upgradeFlash = 0.38;
          upgradeFlashColor = "#38bdf8";
          shakeTime = 0.18;
          shakePower = 5;
          spawnParticles(player.x, player.y, "#38bdf8", 24, 240);
          addPopup(player.x, player.y - 26, "SHIELD BROKEN!", "#38bdf8");
          playTone(540, 160, 0.22, "triangle", 0.05);
          updateHUD();
          continue;
        }

        player.hp -= 1;
        player.invuln = 1.4;
        combo = 1;
        shakeTime = 0.28;
        shakePower = 8;
        spawnParticles(player.x, player.y, "#fb7185", 24, 240);
        playTone(180, 55, 0.26, "sawtooth", 0.055);
        if (player.hp <= 0) {
          updateHUD();
          handleGameOver();
          return;
        }
      }
    }
  }

  // Pickups
  for (let i = pickups.length - 1; i >= 0; i -= 1) {
    const p = pickups[i];
    p.y += p.vy * dt;
    p.pulse += dt * 5;
    if (p.y > H + 24) {
      pickups.splice(i, 1);
      continue;
    }
    const dx = player.x - p.x;
    const dy = player.y - p.y;
    if (dx * dx + dy * dy <= (player.r + p.r + 4) * (player.r + p.r + 4)) {
      pickups.splice(i, 1);
      upgradeFlash = 0.45;

      if (p.type === "weapon") {
        // Green Orb — Bullet Level Up
        upgradeFlashColor = "#22c55e";
        if (bulletLevel < MAX_BULLET_LEVEL) {
          bulletLevel = Math.min(MAX_BULLET_LEVEL, bulletLevel + 1);
          const msg =
            bulletLevel >= MAX_BULLET_LEVEL
              ? "MAX WEAPON! (7/7)"
              : `BULLETS UP! (${bulletLevel}/${MAX_BULLET_LEVEL})`;
          addPopup(player.x, player.y - 28, msg, "#22c55e");
          spawnParticles(p.x, p.y, "#22c55e", 22, 210);
          playTone(460, 1080, 0.22, "triangle", 0.055);
        } else {
          score += 100;
          addPopup(player.x, player.y - 28, "MAX POWER! +100", "#4ade80");
          spawnParticles(p.x, p.y, "#4ade80", 20, 190);
          playTone(640, 1200, 0.16, "sine", 0.05);
        }
      } else {
        // Blue Orb — Energy Shield (8s or 1 hit)
        upgradeFlashColor = "#38bdf8";
        if (shieldActive) {
          shieldTimer = SHIELD_DURATION;
          score += 75;
          addPopup(player.x, player.y - 28, "SHIELD REFRESH! +75", "#38bdf8");
          spawnParticles(p.x, p.y, "#38bdf8", 20, 190);
          playTone(580, 960, 0.18, "sine", 0.05);
        } else {
          shieldActive = true;
          shieldTimer = SHIELD_DURATION;
          addPopup(player.x, player.y - 28, "SHIELD ACTIVE!", "#38bdf8");
          spawnParticles(p.x, p.y, "#38bdf8", 24, 210);
          playTone(420, 880, 0.24, "sine", 0.055);
        }
      }
    }
  }

  // Particles
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const pt = particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 0.96;
    pt.vy *= 0.96;
    pt.life -= dt;
    if (pt.life <= 0) particles.splice(i, 1);
  }

  // Score popups
  for (let i = popups.length - 1; i >= 0; i -= 1) {
    const pp = popups[i];
    pp.y -= 42 * dt;
    pp.life -= dt;
    if (pp.life <= 0) popups.splice(i, 1);
  }

  if (shakeTime > 0) shakeTime -= dt;
  updateHUD();
}

// ---------------- Render Loop ----------------
function draw() {
  ctx.save();

  if (shakeTime > 0) {
    const mag = shakePower * (shakeTime / 0.28);
    ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
  }

  // Obsidian space background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#04040a");
  bg.addColorStop(1, "#0b0918");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle moving neon grid
  ctx.strokeStyle = "rgba(155, 135, 245, 0.065)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 48) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
  }
  for (let y = gridOffset - 48; y <= H; y += 48) {
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
  }
  ctx.stroke();

  // Stars
  for (const s of stars) {
    ctx.globalAlpha = s.alpha;
    ctx.fillStyle = s.tint;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Distinct Green (Weapon) & Blue (Shield) Orbs
  for (const p of pickups) {
    const glow = 1 + Math.sin(p.pulse) * 0.14;
    const isWeapon = p.type === "weapon";
    const mainColor = isWeapon ? "#22c55e" : "#38bdf8";
    const innerColor = isWeapon ? "#052e16" : "#082f49";
    const strokeLight = isWeapon ? "#dcfce7" : "#e0f2fe";

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.shadowBlur = 20;
    ctx.shadowColor = mainColor;

    // Outer neon orb shell
    ctx.fillStyle = innerColor;
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, p.r * glow, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner bright icon (Up arrow for Weapon, Shield ring for Shield)
    ctx.shadowBlur = 0;
    ctx.strokeStyle = strokeLight;
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (isWeapon) {
      // Double upward chevron arrow
      ctx.beginPath();
      ctx.moveTo(-5, 1.5);
      ctx.lineTo(0, -4.5);
      ctx.lineTo(5, 1.5);
      ctx.moveTo(-3.5, 5.5);
      ctx.lineTo(0, 1.5);
      ctx.lineTo(3.5, 5.5);
      ctx.stroke();
    } else {
      // Crisp shield emblem
      ctx.beginPath();
      ctx.moveTo(0, -6.5);
      ctx.lineTo(5.8, -3.8);
      ctx.lineTo(5, 1.8);
      ctx.lineTo(0, 6.8);
      ctx.lineTo(-5, 1.8);
      ctx.lineTo(-5.8, -3.8);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Bullets (angled cleanly along spread vector)
  for (const b of bullets) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle || 0);
    ctx.shadowBlur = 12;
    ctx.shadowColor = bulletLevel >= MAX_BULLET_LEVEL ? "#22c55e" : "#22d3ee";
    ctx.fillStyle = bulletLevel >= MAX_BULLET_LEVEL ? "#86efac" : "#a5f3fc";
    ctx.fillRect(-2, -9, 4, 15);
    ctx.restore();
  }

  // Enemies
  for (const en of enemies) {
    ctx.save();
    ctx.translate(en.x, en.y);
    ctx.rotate(en.rot);
    ctx.shadowBlur = 16;
    ctx.shadowColor = en.color;
    const fill = en.flash > 0 ? "#ffffff" : "#0b0b14";
    ctx.fillStyle = fill;
    ctx.strokeStyle = en.color;
    ctx.lineWidth = 2.2;

    ctx.beginPath();
    if (en.kind === "drone") {
      ctx.moveTo(0, -en.r);
      ctx.lineTo(en.r * 0.9, 0);
      ctx.lineTo(0, en.r);
      ctx.lineTo(-en.r * 0.9, 0);
    } else if (en.kind === "striker") {
      ctx.moveTo(0, en.r + 3);
      ctx.lineTo(en.r, -en.r * 0.8);
      ctx.lineTo(0, -en.r * 0.3);
      ctx.lineTo(-en.r, -en.r * 0.8);
    } else {
      for (let k = 0; k < 6; k += 1) {
        const a = (Math.PI / 3) * k;
        const px = Math.cos(a) * en.r;
        const py = Math.sin(a) * en.r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Upgrade pulse aura ring around player
  if (upgradeFlash > 0) {
    const progress = 1 - upgradeFlash / 0.45;
    ctx.save();
    ctx.globalAlpha = (1 - progress) * 0.85;
    ctx.strokeStyle = upgradeFlashColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 18 + progress * 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Active Blue Energy Shield Bubble around Player
  if (shieldActive) {
    const expiring = shieldTimer < 1.8 && Math.floor(shieldTimer * 10) % 2 === 0;
    const ratio = Math.max(0, Math.min(1, shieldTimer / SHIELD_DURATION));
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.globalAlpha = expiring ? 0.45 : 0.92;

    // Translucent energy bubble fill
    const sg = ctx.createRadialGradient(0, 0, 12, 0, 0, 32);
    sg.addColorStop(0, "rgba(56, 189, 248, 0.04)");
    sg.addColorStop(0.75, "rgba(56, 189, 248, 0.2)");
    sg.addColorStop(1, "rgba(56, 189, 248, 0.45)");
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(0, 0, 31, 0, Math.PI * 2);
    ctx.fill();

    // Outer neon rim
    ctx.shadowBlur = 16;
    ctx.shadowColor = "#38bdf8";
    ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Remaining duration arc
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
    ctx.restore();
  }

  // Player starfighter
  const blink = player.invuln > 0 && Math.floor(player.invuln * 16) % 2 === 0;
  if (!blink) {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.tilt * 0.24);

    // Thruster flame
    const flameH = 14 + Math.random() * 10;
    const fg = ctx.createLinearGradient(0, 14, 0, 14 + flameH);
    fg.addColorStop(0, "#22d3ee");
    fg.addColorStop(1, "rgba(155, 135, 245, 0)");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-6, 14);
    ctx.lineTo(0, 14 + flameH);
    ctx.lineTo(6, 14);
    ctx.closePath();
    ctx.fill();

    // Ship hull
    ctx.shadowBlur = 18;
    ctx.shadowColor = "#9b87f5";
    ctx.fillStyle = "#10101e";
    ctx.strokeStyle = "#c4b5fd";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(18, 12);
    ctx.lineTo(8, 16);
    ctx.lineTo(0, 11);
    ctx.lineTo(-8, 16);
    ctx.lineTo(-18, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cockpit crystal
    ctx.fillStyle = "#22d3ee";
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(4.5, 2);
    ctx.lineTo(0, 6);
    ctx.lineTo(-4.5, 2);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  // Particles
  for (const pt of particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Score popups
  ctx.font = "700 14px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  for (const pp of popups) {
    ctx.globalAlpha = Math.max(0, pp.life / pp.maxLife);
    ctx.fillStyle = pp.color;
    ctx.fillText(pp.text, pp.x, pp.y);
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}

function loop(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  update(dt);
  draw();
  rafId = requestAnimationFrame(loop);
}

// ---------------- Boot & Firebase Auth Guard ----------------
syncProfileUI();
setOverlay("ready");
lastFrame = performance.now();
rafId = requestAnimationFrame(loop);

watchFirebaseAuth(async (firebaseUser) => {
  if (!firebaseUser) {
    // Allow guest play directly on /game.html with local high score cache
    currentUser = currentUser || { userId: "guest", tag: "Guest Pilot" };
    bestScore = loadLocalBest();
    setSyncState(false, "Guest Mode", "Sign in to sync high score to Firebase");
    syncProfileUI();
    refreshLeaderboard();
    return;
  }

  firebaseUserRef = firebaseUser;
  const profile = (await getUserProfileFromDB(firebaseUser.uid)) || {};
  const tag = profile.tag || firebaseUser.displayName || firebaseUser.email.split("@")[0];
  currentUser = {
    userId: firebaseUser.uid,
    email: firebaseUser.email,
    tag,
  };

  const localBest = loadLocalBest();
  const remoteBest = await getUserHighScoreFromDB(firebaseUser.uid);

  if (remoteBest !== null) {
    bestScore = Math.max(localBest, remoteBest);
    if (localBest > remoteBest) {
      await saveHighScoreToDB(firebaseUser.uid, bestScore, tag);
    }
    setSyncState(true, "Firebase Synced", `users/${firebaseUser.uid.slice(0, 6)}.../highScore`);
  } else {
    bestScore = localBest;
    setSyncState(false, "Local Cache", "Update RTDB rules to sync high scores");
  }

  saveLocalBest(bestScore);
  syncProfileUI();
  refreshLeaderboard();
});
