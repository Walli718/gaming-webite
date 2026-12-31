/* =========================================================
   OBSIDIAN — Main Gaming Hub Logic & Firebase Session Guard
   ========================================================= */

import {
  watchFirebaseAuth,
  logoutFirebase,
  getUserProfileFromDB,
  saveUserProfileToDB,
  getUserSavedFromDB,
  setUserSavedInDB,
  updateDisplayNameFirebase,
  sendFirebaseReset,
  formatFirebaseError,
} from "../firebase/config.js";

const KEY_SESSION_LOCAL = "obsidian_session_local_v2";
const KEY_ACCOUNTS = "obsidian_accounts_v2";

// ---------------- Storage Helpers ----------------
function readJSON(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota / privacy mode errors
  }
}

// Active user state (hydrated by Firebase auth guard)
let firebaseUserRef = null;
let currentUser = readJSON(localStorage, KEY_SESSION_LOCAL, null);
let savedIdsCache = [];

function getSavedKey() {
  return `obsidian_saved_${currentUser ? currentUser.userId || currentUser.id : "guest"}`;
}

function getSavedIds() {
  return savedIdsCache;
}

function setSavedIds(ids) {
  savedIdsCache = [...new Set(ids)];
  writeJSON(localStorage, getSavedKey(), savedIdsCache);
  if (firebaseUserRef) {
    setUserSavedInDB(firebaseUserRef.uid, savedIdsCache);
  }
}

// Quick synchronous redirect fallback if there is no cached session at all
if (!currentUser) {
  // Let Firebase check once before bouncing, in case user just signed in via popup
  setTimeout(() => {
    if (!currentUser && !firebaseUserRef) {
      window.location.replace("index.html");
    }
  }, 1600);
}

// ---------------- Showcase Catalog ----------------
const CATALOG = [
  {
    id: "midnight-drift-run",
    title: "Midnight District: Carbon Drift Run",
    category: "4K Gameplay",
    image: "assets/images/hub-gameplay.jpg",
    variant: "",
    duration: "04:18",
    durationSec: 258,
    views: "148K",
    rating: "4.9",
    creator: "Shadow",
    quality: "4K · 60 FPS",
    featured: true,
    description:
      "Full-throttle touge lines through rain-soaked obsidian streets in a twin-turbo widebody spec. Captured raw at 4K ultra with ray-traced reflections and zero HUD clutter.",
    specs: ["4K HDR", "Ray Tracing Ultra", "Raw Capture", "No HUD"],
  },
  {
    id: "eclipse-gtr-build",
    title: "V12 Eclipse GT-R — Matte Carbon Spec",
    category: "Custom Builds",
    image: "assets/images/hub-build.jpg",
    variant: "",
    duration: "03:42",
    durationSec: 222,
    views: "96K",
    rating: "4.9",
    creator: "VortexZero",
    quality: "4K Showcase",
    description:
      "Hand-tuned widebody chassis dressed in dry-weave obsidian carbon fiber, lowered coilover geometry, and titanium quad-exit exhaust dialed for midnight highway sprints.",
    specs: ["1,120 HP", "AWD Drift Tune", "Dry Carbon Kit", "Stage 4 Turbo"],
  },
  {
    id: "harbor-vault-heist",
    title: "Harbor Vault — 5-Star Coastal Escape",
    category: "Heists & Pursuits",
    image: "assets/images/hub-pursuit.jpg",
    variant: "",
    duration: "06:12",
    durationSec: 372,
    views: "212K",
    rating: "4.8",
    creator: "NightRaven",
    quality: "4K · 60 FPS",
    description:
      "Four-player silent extraction turned high-speed harbor bridge pursuit. Zero casualties, tight tunnel weaves, and a clean switch into underground parking.",
    specs: ["4-Player Co-Op", "Zero Fails", "Coastal Bridge", "S+ Rank"],
  },
  {
    id: "obsidian-arena-clutch",
    title: "1v4 Final Round — Obsidian Corridor",
    category: "Clips",
    image: "assets/images/hub-clip.jpg",
    variant: "",
    duration: "00:54",
    durationSec: 54,
    views: "318K",
    rating: "5.0",
    creator: "KuroByte",
    quality: "1440p · 120 FPS",
    description:
      "Ten seconds on the clock, low armor, crisp crossfire isolation down the fogged obsidian corridor. Cleanest clutch clip submitted to Season 04 so far.",
    specs: ["1v4 Clutch", "120 FPS", "Season 04", "Ranked"],
  },
  {
    id: "obsidian-monolith-raid",
    title: "Obsidian Monolith — Solo Raid Run",
    category: "4K Gameplay",
    image: "assets/images/obsidian-bg.jpg",
    variant: "thumb-variant-2",
    duration: "08:05",
    durationSec: 485,
    views: "89K",
    rating: "4.8",
    creator: "AetherX",
    quality: "4K · HDR",
    description:
      "No-hit deep vault boss encounter underneath the floating obsidian pillars. Tight timing, dark ambient audio mix, and precision parry chains.",
    specs: ["No-Hit Run", "4K HDR", "Solo Difficulty", "Boss Rush"],
  },
  {
    id: "phantom-spec-rx",
    title: "Phantom Spec — Stealth Street Build",
    category: "Custom Builds",
    image: "assets/images/hub-build.jpg",
    variant: "thumb-variant-3",
    duration: "02:56",
    durationSec: 176,
    views: "74K",
    rating: "4.7",
    creator: "DriftKits",
    quality: "4K Showcase",
    description:
      "Minimalist blackout paint finish paired with custom forged aero wheels, aggressive camber balance, and short-ratio gearing built strictly for corner exits.",
    specs: ["890 HP", "Forged Aero", "Blackout Trim", "Grip Tune"],
  },
  {
    id: "interstate-99-chase",
    title: "Interstate 99 — Fog Line Pursuit",
    category: "Heists & Pursuits",
    image: "assets/images/hub-pursuit.jpg",
    variant: "thumb-variant-4",
    duration: "05:19",
    durationSec: 319,
    views: "129K",
    rating: "4.8",
    creator: "Spectre",
    quality: "4K · 60 FPS",
    description:
      "Twin getaway cars threading through blind fog and spike-strip roadblocks at 290 km/h until losing line-of-sight past the old rail yard.",
    specs: ["Duo Escape", "Heat Level 5", "290 km/h Peak", "Night Fog"],
  },
  {
    id: "zero-g-alley-flick",
    title: "Last-Second Alley Flick Montage",
    category: "Clips",
    image: "assets/images/hub-gameplay.jpg",
    variant: "thumb-variant-3",
    duration: "01:12",
    durationSec: 72,
    views: "184K",
    rating: "4.9",
    creator: "NovaPulse",
    quality: "4K · 120 FPS",
    description:
      "Rapid-fire community highlight reel packed with millimeter bumper passes, rain-drift transitions, and back-to-back clean overtakes.",
    specs: ["Highlight Reel", "120 FPS", "Community Pick", "Audio Sync"],
  },
];

// ---------------- DOM References ----------------
const navAvatar = document.getElementById("navAvatar");
const navUsername = document.getElementById("navUsername");
const savedNavBadge = document.getElementById("savedNavBadge");
const savedMobileBadge = document.getElementById("savedMobileBadge");
const userPillBtn = document.getElementById("userPillBtn");
const openProfileNavBtn = document.getElementById("openProfileNavBtn");
const logoutBtn = document.getElementById("logoutBtn");
const mobileProfileBtn = document.getElementById("mobileProfileBtn");
const mobileLogoutBtn = document.getElementById("mobileLogoutBtn");
const menuToggle = document.getElementById("menuToggle");
const mobileDrawer = document.getElementById("mobileDrawer");

const searchInput = document.getElementById("searchInput");
const mobileSearchInput = document.getElementById("mobileSearchInput");
const searchClear = document.getElementById("searchClear");

const heroMedia = document.getElementById("heroMedia");
const heroTitle = document.getElementById("heroTitle");
const heroTagline = document.getElementById("heroTagline");
const heroDuration = document.getElementById("heroDuration");
const heroViews = document.getElementById("heroViews");
const heroRating = document.getElementById("heroRating");
const heroCreator = document.getElementById("heroCreator");
const watchHeroBtn = document.getElementById("watchHeroBtn");
const saveHeroBtn = document.getElementById("saveHeroBtn");
const saveHeroLabel = document.getElementById("saveHeroLabel");

const filterTabs = document.getElementById("filterTabs");
const tabIndicator = document.getElementById("tabIndicator");
const resultsCount = document.getElementById("resultsCount");
const cardsGrid = document.getElementById("cardsGrid");
const exploreEmpty = document.getElementById("exploreEmpty");
const resetFiltersBtn = document.getElementById("resetFiltersBtn");

const savedGrid = document.getElementById("savedGrid");
const savedEmpty = document.getElementById("savedEmpty");
const savedCountLabel = document.getElementById("savedCountLabel");
const clearSavedBtn = document.getElementById("clearSavedBtn");

const stripAvatar = document.getElementById("stripAvatar");
const profileHeading = document.getElementById("profileHeading");
const stripEmail = document.getElementById("stripEmail");
const stripSavedCount = document.getElementById("stripSavedCount");
const stripRank = document.getElementById("stripRank");
const stripLevel = document.getElementById("stripLevel");
const stripEditProfileBtn = document.getElementById("stripEditProfileBtn");
const footerProfileBtn = document.getElementById("footerProfileBtn");

const previewModal = document.getElementById("previewModal");
const previewStage = document.getElementById("previewStage");
const previewImage = document.getElementById("previewImage");
const previewPlayBtn = document.getElementById("previewPlayBtn");
const barPlayBtn = document.getElementById("barPlayBtn");
const progressTrack = document.getElementById("progressTrack");
const progressFill = document.getElementById("progressFill");
const playerTime = document.getElementById("playerTime");
const muteBtn = document.getElementById("muteBtn");
const previewCategory = document.getElementById("previewCategory");
const previewQuality = document.getElementById("previewQuality");
const previewTitle = document.getElementById("previewTitle");
const previewCreator = document.getElementById("previewCreator");
const previewViews = document.getElementById("previewViews");
const previewRating = document.getElementById("previewRating");
const previewDesc = document.getElementById("previewDesc");
const previewSpecs = document.getElementById("previewSpecs");
const previewSaveBtn = document.getElementById("previewSaveBtn");
const previewSaveLabel = document.getElementById("previewSaveLabel");

const profileModal = document.getElementById("profileModal");
const modalAvatar = document.getElementById("modalAvatar");
const modalNameDisplay = document.getElementById("modalNameDisplay");
const modalEmailDisplay = document.getElementById("modalEmailDisplay");
const modalSavedCount = document.getElementById("modalSavedCount");
const modalProvider = document.getElementById("modalProvider");
const modalJoined = document.getElementById("modalJoined");
const updateNameForm = document.getElementById("updateNameForm");
const displayNameInput = document.getElementById("displayNameInput");
const bioInput = document.getElementById("bioInput");
const displayNameError = document.getElementById("displayNameError");
const securityHint = document.getElementById("securityHint");
const sendResetFromProfileBtn = document.getElementById("sendResetFromProfileBtn");

const toastRegion = document.getElementById("toastRegion");

let activeCategory = "All";
let searchQuery = "";
let activePreviewItem = null;
let isPlaying = false;
let isMuted = false;
let currentSec = 0;
let playInterval = null;

const featuredItem = CATALOG.find((c) => c.featured) || CATALOG[0];

// ---------------- Toast Utility ----------------
function showToast(message, variant = "info") {
  const toast = document.createElement("div");
  toast.className = `toast is-${variant}`;
  const dot = document.createElement("span");
  dot.className = "toast-dot";
  const text = document.createElement("span");
  text.textContent = message;
  toast.append(dot, text);
  toastRegion.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("is-leaving");
    setTimeout(() => toast.remove(), 220);
  }, 2800);
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

// ---------------- User UI Sync ----------------
function syncUserUI() {
  if (!currentUser) return;
  const tag = currentUser.tag || "Player";
  const initial = tag.charAt(0).toUpperCase();
  const savedCount = getSavedIds().length;

  navAvatar.textContent = initial;
  navUsername.textContent = tag;
  savedNavBadge.textContent = String(savedCount);
  savedMobileBadge.textContent = String(savedCount);
  savedCountLabel.textContent = `${savedCount} saved`;
  if (clearSavedBtn) clearSavedBtn.hidden = savedCount === 0;

  stripAvatar.textContent = initial;
  profileHeading.textContent = tag;
  stripEmail.textContent = currentUser.email || "";
  stripSavedCount.textContent = String(savedCount);
  stripRank.textContent = currentUser.rank || "Obsidian I";
  stripLevel.textContent = String(currentUser.level || 1);

  modalAvatar.textContent = initial;
  modalNameDisplay.textContent = tag;
  modalEmailDisplay.textContent = currentUser.email || "";
  modalSavedCount.textContent = String(savedCount);
  modalProvider.textContent = currentUser.provider || "Firebase";
  modalJoined.textContent = currentUser.createdAt
    ? new Date(currentUser.createdAt).toLocaleDateString("en-US", { month: "short", year: "numeric" })
    : "2026";

  syncHeroSaveButton();
  if (activePreviewItem) syncPreviewSaveButton();
}

// ---------------- Hero Setup ----------------
function renderHero() {
  heroMedia.style.backgroundImage = `url("${featuredItem.image}")`;
  heroTitle.textContent = featuredItem.title;
  heroTagline.textContent = featuredItem.description;
  heroDuration.textContent = featuredItem.duration;
  heroViews.textContent = featuredItem.views;
  heroRating.textContent = featuredItem.rating;
  heroCreator.textContent = featuredItem.creator;
  syncHeroSaveButton();
}

function syncHeroSaveButton() {
  const saved = getSavedIds().includes(featuredItem.id);
  saveHeroBtn.classList.toggle("is-saved", saved);
  saveHeroBtn.setAttribute("aria-pressed", String(saved));
  saveHeroLabel.textContent = saved ? "Saved" : "Save Highlight";
}

// ---------------- Save / Like Toggle ----------------
function toggleSave(itemId) {
  const saved = getSavedIds();
  const exists = saved.includes(itemId);
  const next = exists ? saved.filter((id) => id !== itemId) : [...saved, itemId];
  setSavedIds(next);

  const item = CATALOG.find((c) => c.id === itemId);
  showToast(
    exists ? `Removed "${item ? item.title : "item"}" from Saved` : `Saved "${item ? item.title : "item"}"`,
    exists ? "info" : "success"
  );

  syncUserUI();
  renderExploreGrid();
  renderSavedGrid();
}

// ---------------- Card Factory ----------------
function createCard(item, index = 0) {
  const isSaved = getSavedIds().includes(item.id);
  const article = document.createElement("article");
  article.className = "card";
  article.style.animationDelay = `${Math.min(index * 40, 240)}ms`;
  article.setAttribute("tabindex", "0");
  article.setAttribute("role", "button");
  article.setAttribute("aria-label", `Preview ${item.title}`);

  const thumb = document.createElement("div");
  thumb.className = `card-thumb ${item.variant || ""}`.trim();

  const img = document.createElement("img");
  img.src = item.image;
  img.alt = item.title;
  img.loading = "lazy";

  const playOverlay = document.createElement("div");
  playOverlay.className = "card-play";
  playOverlay.innerHTML = `<span><svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5.5 3.9a1 1 0 0 1 1.52-.85l9.6 6.1a1 1 0 0 1 0 1.7l-9.6 6.1A1 1 0 0 1 5.5 16.1V3.9Z"/></svg></span>`;

  const duration = document.createElement("span");
  duration.className = "card-duration";
  duration.textContent = item.duration;

  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = `card-save-btn${isSaved ? " is-saved" : ""}`;
  saveBtn.setAttribute("aria-label", isSaved ? `Remove ${item.title} from saved` : `Save ${item.title}`);
  saveBtn.setAttribute("aria-pressed", String(isSaved));
  saveBtn.innerHTML = `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 16.8l-1.1-.98C4.4 11.8 2 9.6 2 6.8A3.8 3.8 0 0 1 5.8 3c1.6 0 3.1.76 4.2 2 1.1-1.24 2.6-2 4.2-2A3.8 3.8 0 0 1 18 6.8c0 2.8-2.4 5-6.9 9.02L10 16.8Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
  saveBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleSave(item.id);
  });

  thumb.append(img, playOverlay, duration, saveBtn);

  const body = document.createElement("div");
  body.className = "card-body";

  const topRow = document.createElement("div");
  topRow.className = "card-top-row";

  const cat = document.createElement("span");
  cat.className = "card-cat";
  cat.textContent = item.category;

  const rating = document.createElement("span");
  rating.className = "card-rating";
  rating.textContent = `${item.rating} ★`;

  topRow.append(cat, rating);

  const title = document.createElement("h3");
  title.className = "card-title";
  title.textContent = item.title;

  const meta = document.createElement("div");
  meta.className = "card-meta";
  const creator = document.createElement("span");
  creator.textContent = item.creator;
  const views = document.createElement("span");
  views.textContent = `${item.views} views`;
  meta.append(creator, views);

  body.append(topRow, title, meta);
  article.append(thumb, body);

  const openItem = () => openPreview(item);
  article.addEventListener("click", openItem);
  article.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openItem();
    }
  });

  // Add subtle 3D gloss layer and mouse tilt (desktop fine-pointer only)
  const gloss = document.createElement("div");
  gloss.className = "card-gloss";
  gloss.setAttribute("aria-hidden", "true");
  article.appendChild(gloss);
  attachCardTilt(article);

  return article;
}

// ---------------- 3D Tilt Effect (Disabled on Touch / Reduced Motion) ----------------
const canTilt =
  window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function attachCardTilt(card) {
  if (!canTilt) return;
  const MAX_DEG = 7.5;

  card.addEventListener("pointerenter", () => {
    card.classList.add("is-tilting");
  });

  card.addEventListener("pointermove", (e) => {
    const rect = card.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - y) * MAX_DEG * 2;
    const ry = (x - 0.5) * MAX_DEG * 2;

    card.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    card.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
    card.style.setProperty("--gx", `${(x * 100).toFixed(1)}%`);
    card.style.setProperty("--gy", `${(y * 100).toFixed(1)}%`);
    card.style.setProperty("--gloss-o", "1");
  });

  card.addEventListener("pointerleave", () => {
    card.classList.remove("is-tilting");
    card.style.setProperty("--rx", "0deg");
    card.style.setProperty("--ry", "0deg");
    card.style.setProperty("--gloss-o", "0");
  });
}

// ---------------- Render Grids ----------------
function getFilteredItems() {
  const q = searchQuery.trim().toLowerCase();
  return CATALOG.filter((item) => {
    const catMatch = activeCategory === "All" || item.category === activeCategory;
    if (!catMatch) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.creator.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.specs.some((s) => s.toLowerCase().includes(q))
    );
  });
}

function renderExploreGrid() {
  const items = getFilteredItems();
  cardsGrid.replaceChildren(...items.map((item, idx) => createCard(item, idx)));
  exploreEmpty.hidden = items.length > 0;
  resultsCount.textContent = `${items.length} ${items.length === 1 ? "item" : "items"}`;
}

function renderSavedGrid() {
  const savedIds = getSavedIds();
  const items = CATALOG.filter((item) => savedIds.includes(item.id));
  savedGrid.replaceChildren(...items.map((item, idx) => createCard(item, idx)));
  savedEmpty.hidden = items.length > 0;
}

// ---------------- Filter Tab Indicator ----------------
function moveTabIndicator() {
  const activeBtn = filterTabs.querySelector(".tab-btn.active");
  if (!activeBtn) return;
  tabIndicator.style.width = `${activeBtn.offsetWidth}px`;
  tabIndicator.style.transform = `translateX(${activeBtn.offsetLeft - 5}px)`;
}

function setCategory(cat) {
  activeCategory = cat;
  filterTabs.querySelectorAll(".tab-btn").forEach((btn) => {
    const isMatch = btn.getAttribute("data-category") === cat;
    btn.classList.toggle("active", isMatch);
    btn.setAttribute("aria-selected", String(isMatch));
  });
  moveTabIndicator();
  renderExploreGrid();
}

filterTabs.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => setCategory(btn.getAttribute("data-category")));
});

document.querySelectorAll("[data-filter-link]").forEach((link) => {
  link.addEventListener("click", () => {
    setCategory(link.getAttribute("data-filter-link"));
    mobileDrawer.hidden = true;
    menuToggle.setAttribute("aria-expanded", "false");
  });
});

window.addEventListener("resize", moveTabIndicator, { passive: true });

// ---------------- Live Search ----------------
function applySearch(val) {
  searchQuery = val;
  if (searchInput.value !== val) searchInput.value = val;
  if (mobileSearchInput.value !== val) mobileSearchInput.value = val;
  searchClear.hidden = val.length === 0;
  renderExploreGrid();
}

searchInput.addEventListener("input", (e) => applySearch(e.target.value));
mobileSearchInput.addEventListener("input", (e) => applySearch(e.target.value));
searchClear.addEventListener("click", () => {
  applySearch("");
  searchInput.focus();
});

resetFiltersBtn.addEventListener("click", () => {
  applySearch("");
  setCategory("All");
});

window.addEventListener("keydown", (e) => {
  if (
    e.key === "/" &&
    document.activeElement.tagName !== "INPUT" &&
    document.activeElement.tagName !== "TEXTAREA"
  ) {
    e.preventDefault();
    searchInput.focus();
  }
  if (e.key === "Escape") {
    document.querySelectorAll(".modal-backdrop:not([hidden])").forEach(closeModal);
    mobileDrawer.hidden = true;
    menuToggle.setAttribute("aria-expanded", "false");
  }
  if (
    e.code === "Space" &&
    !previewModal.hidden &&
    document.activeElement.tagName !== "BUTTON" &&
    document.activeElement.tagName !== "INPUT"
  ) {
    e.preventDefault();
    togglePlayback();
  }
});

window.addEventListener("resize", () => {
  if (window.innerWidth > 960 && !mobileDrawer.hidden) {
    mobileDrawer.hidden = true;
    menuToggle.setAttribute("aria-expanded", "false");
  }
});

if (clearSavedBtn) {
  clearSavedBtn.addEventListener("click", () => {
    if (getSavedIds().length === 0) return;
    setSavedIds([]);
    syncUserUI();
    renderExploreGrid();
    renderSavedGrid();
    showToast("Cleared all saved items.", "info");
  });
}

// ---------------- Modals ----------------
function openModal(modal) {
  if (!modal) return;
  modal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeModal(modal) {
  if (!modal) return;
  if (modal === previewModal) stopPlayback();
  modal.hidden = true;
  if (!document.querySelector(".modal-backdrop:not([hidden])")) {
    document.body.style.overflow = "";
  }
}

document.querySelectorAll("[data-close-modal]").forEach((btn) => {
  btn.addEventListener("click", () => closeModal(btn.closest(".modal-backdrop")));
});

document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal(backdrop);
  });
});

// ---------------- Preview Modal Player ----------------
function syncPreviewSaveButton() {
  if (!activePreviewItem) return;
  const saved = getSavedIds().includes(activePreviewItem.id);
  previewSaveBtn.classList.toggle("is-saved", saved);
  previewSaveBtn.setAttribute("aria-pressed", String(saved));
  previewSaveLabel.textContent = saved ? "Saved" : "Save";
}

function updateProgressUI() {
  if (!activePreviewItem) return;
  const pct = (currentSec / activePreviewItem.durationSec) * 100;
  progressFill.style.width = `${Math.min(100, pct)}%`;
  progressTrack.setAttribute("aria-valuenow", String(Math.round(pct)));
  playerTime.textContent = `${formatTime(currentSec)} / ${activePreviewItem.duration}`;
}

function startPlayback() {
  if (!activePreviewItem || isPlaying) return;
  isPlaying = true;
  previewStage.classList.add("is-playing");
  barPlayBtn.textContent = "Pause";
  playInterval = setInterval(() => {
    currentSec += 1;
    if (currentSec >= activePreviewItem.durationSec) {
      currentSec = 0;
      stopPlayback();
    }
    updateProgressUI();
  }, 1000);
}

function stopPlayback() {
  isPlaying = false;
  previewStage.classList.remove("is-playing");
  barPlayBtn.textContent = "Play";
  clearInterval(playInterval);
  playInterval = null;
}

function togglePlayback() {
  if (isPlaying) stopPlayback();
  else startPlayback();
}

function openPreview(item) {
  activePreviewItem = item;
  stopPlayback();
  currentSec = 0;
  previewImage.src = item.image;
  previewImage.alt = item.title;
  previewCategory.textContent = item.category;
  previewQuality.textContent = item.quality;
  previewTitle.textContent = item.title;
  previewCreator.textContent = item.creator;
  previewViews.textContent = `${item.views} views`;
  previewRating.textContent = `${item.rating} ★`;
  previewDesc.textContent = item.description;

  previewSpecs.replaceChildren(
    ...item.specs.map((spec) => {
      const el = document.createElement("span");
      el.className = "spec-chip";
      el.textContent = spec;
      return el;
    })
  );

  syncPreviewSaveButton();
  updateProgressUI();
  openModal(previewModal);
}

watchHeroBtn.addEventListener("click", () => {
  openPreview(featuredItem);
  startPlayback();
});

saveHeroBtn.addEventListener("click", () => toggleSave(featuredItem.id));
previewSaveBtn.addEventListener("click", () => {
  if (activePreviewItem) toggleSave(activePreviewItem.id);
});

previewPlayBtn.addEventListener("click", togglePlayback);
barPlayBtn.addEventListener("click", togglePlayback);

progressTrack.addEventListener("click", (e) => {
  if (!activePreviewItem) return;
  const rect = progressTrack.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  currentSec = Math.floor(ratio * activePreviewItem.durationSec);
  updateProgressUI();
});

muteBtn.addEventListener("click", () => {
  isMuted = !isMuted;
  muteBtn.textContent = isMuted ? "Muted" : "Audio On";
});

// ---------------- Profile Modal & Display Name Update ----------------
function openProfileModal() {
  if (!currentUser) return;
  displayNameInput.value = currentUser.tag || "";
  if (bioInput) bioInput.value = currentUser.bio || "";
  displayNameError.textContent = "";
  if (securityHint) {
    securityHint.textContent =
      currentUser.provider === "Google"
        ? "Password managed via your Google account"
        : "Password managed by Firebase Auth";
  }
  if (sendResetFromProfileBtn) {
    sendResetFromProfileBtn.hidden = currentUser.provider === "Google";
  }
  syncUserUI();
  mobileDrawer.hidden = true;
  menuToggle.setAttribute("aria-expanded", "false");
  openModal(profileModal);
  setTimeout(() => displayNameInput.focus(), 60);
}

if (sendResetFromProfileBtn) {
  sendResetFromProfileBtn.addEventListener("click", async () => {
    if (!currentUser || !currentUser.email) return;
    sendResetFromProfileBtn.disabled = true;
    try {
      await sendFirebaseReset(currentUser.email);
      showToast(`Reset link sent to ${currentUser.email}`, "success");
    } catch (err) {
      showToast(formatFirebaseError(err), "error");
    } finally {
      sendResetFromProfileBtn.disabled = false;
    }
  });
}

[userPillBtn, openProfileNavBtn, stripEditProfileBtn, mobileProfileBtn, footerProfileBtn].forEach((btn) => {
  if (btn) btn.addEventListener("click", openProfileModal);
});

updateNameForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;
  const newName = displayNameInput.value.trim();
  const newBio = bioInput ? bioInput.value.trim() : currentUser.bio || "";

  if (!/^[A-Za-z0-9_]{3,20}$/.test(newName)) {
    displayNameError.textContent = "Use 3–20 letters, numbers, or underscores.";
    return;
  }

  try {
    if (firebaseUserRef) {
      await updateDisplayNameFirebase(firebaseUserRef, newName);
      await saveUserProfileToDB(firebaseUserRef.uid, { bio: newBio });
    }

    currentUser = { ...currentUser, tag: newName, bio: newBio };
    writeJSON(localStorage, KEY_SESSION_LOCAL, currentUser);

    const accounts = readJSON(localStorage, KEY_ACCOUNTS, []);
    const idx = accounts.findIndex((a) => a.id === currentUser.userId);
    if (idx !== -1) {
      accounts[idx].tag = newName;
      accounts[idx].bio = newBio;
      writeJSON(localStorage, KEY_ACCOUNTS, accounts);
    }

    displayNameError.textContent = "";
    syncUserUI();
    closeModal(profileModal);
    showToast("Profile updated!", "success");
  } catch (err) {
    displayNameError.textContent = err.message || "Could not update profile.";
  }
});

// ---------------- Logout ----------------
async function handleLogout() {
  try {
    await logoutFirebase();
  } catch {
    // Ignore if already signed out of Firebase
  }
  localStorage.removeItem(KEY_SESSION_LOCAL);
  window.location.replace("index.html");
}

logoutBtn.addEventListener("click", handleLogout);
mobileLogoutBtn.addEventListener("click", handleLogout);

// ---------------- Mobile Drawer Toggle ----------------
menuToggle.addEventListener("click", () => {
  const opening = mobileDrawer.hidden;
  mobileDrawer.hidden = !opening;
  menuToggle.setAttribute("aria-expanded", String(opening));
});

mobileDrawer.querySelectorAll("a.mobile-link").forEach((a) => {
  a.addEventListener("click", () => {
    mobileDrawer.hidden = true;
    menuToggle.setAttribute("aria-expanded", "false");
  });
});

// ---------------- Interactive 3D Hero Background (Three.js via CDN) ----------------
async function initHero3D() {
  const canvasEl = document.getElementById("hero3dCanvas");
  const heroEl = document.getElementById("home");
  if (!canvasEl || !heroEl) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  try {
    const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js");

    const renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05050a, 0.085);

    const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 100);
    camera.position.set(0, 0.4, 7.6);

    // Hero focal group positioned gracefully on the right side behind the banner
    const coreGroup = new THREE.Group();
    coreGroup.position.set(2.45, 0.15, -0.5);
    scene.add(coreGroup);

    // Outer glowing violet wireframe torus knot
    const knotGeo = new THREE.TorusKnotGeometry(1.55, 0.36, 110, 14);
    const knotMat = new THREE.MeshBasicMaterial({
      color: 0x9b87f5,
      wireframe: true,
      transparent: true,
      opacity: 0.34,
    });
    const torusKnot = new THREE.Mesh(knotGeo, knotMat);
    coreGroup.add(torusKnot);

    // Inner razor-crisp cyan wireframe icosahedron
    const icoGeo = new THREE.IcosahedronGeometry(0.82, 1);
    const icoMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      wireframe: true,
      transparent: true,
      opacity: 0.48,
    });
    const icoCore = new THREE.Mesh(icoGeo, icoMat);
    coreGroup.add(icoCore);

    // Orbiting sleek neon ring
    const ringGeo = new THREE.TorusGeometry(2.55, 0.018, 8, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xc4b5fd,
      transparent: true,
      opacity: 0.45,
    });
    const orbitRing = new THREE.Mesh(ringGeo, ringMat);
    orbitRing.rotation.x = Math.PI * 0.38;
    coreGroup.add(orbitRing);

    // Subtle receding neon cyber-grid floor
    const grid = new THREE.GridHelper(32, 32, 0x22d3ee, 0x6d55dc);
    grid.position.set(0, -2.55, -3);
    grid.material.opacity = 0.18;
    grid.material.transparent = true;
    scene.add(grid);

    // Floating geometric particle field
    const isMobile = window.matchMedia("(max-width: 768px)").matches;
    const particleCount = isMobile ? 90 : 180;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 9;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 10 - 1;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xa5f3fc,
      size: 0.055,
      transparent: true,
      opacity: 0.65,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    const resize = () => {
      const w = heroEl.clientWidth || window.innerWidth;
      const h = heroEl.clientHeight || 460;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      coreGroup.position.x = w < 820 ? 0.4 : 2.45;
      coreGroup.scale.setScalar(w < 640 ? 0.72 : 1);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(heroEl);

    // Gentle cursor reaction (desktop only)
    let targetMX = 0;
    let targetMY = 0;
    let curMX = 0;
    let curMY = 0;

    if (canTilt) {
      heroEl.addEventListener(
        "pointermove",
        (e) => {
          const rect = heroEl.getBoundingClientRect();
          targetMX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
          targetMY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        },
        { passive: true }
      );
      heroEl.addEventListener("pointerleave", () => {
        targetMX = 0;
        targetMY = 0;
      });
    }

    // Pause rendering when hero scrolls out of view or tab is hidden
    let isHeroVisible = true;
    let isTabVisible = !document.hidden;

    const io = new IntersectionObserver(
      (entries) => {
        isHeroVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    io.observe(heroEl);

    document.addEventListener("visibilitychange", () => {
      isTabVisible = !document.hidden;
    });

    const clock = new THREE.Clock();
    const animate = () => {
      requestAnimationFrame(animate);
      if (!isHeroVisible || !isTabVisible) return;

      const t = clock.getElapsedTime();
      curMX += (targetMX - curMX) * 0.05;
      curMY += (targetMY - curMY) * 0.05;

      torusKnot.rotation.x = t * 0.16 + curMY * 0.25;
      torusKnot.rotation.y = t * 0.22 + curMX * 0.3;

      icoCore.rotation.x = -t * 0.38;
      icoCore.rotation.y = t * 0.44;

      orbitRing.rotation.z = t * 0.18;
      coreGroup.position.y = 0.15 + Math.sin(t * 0.9) * 0.16;

      grid.position.z = ((t * 0.9) % 1) - 3;
      particles.rotation.y = t * 0.025 + curMX * 0.08;
      particles.rotation.x = curMY * 0.05;

      camera.position.x = curMX * 0.42;
      camera.position.y = 0.4 - curMY * 0.24;
      camera.lookAt(0.4, 0, 0);

      renderer.render(scene, camera);
    };
    animate();
  } catch {
    // Graceful fallback: hero remains crisp with background image if offline / WebGL blocked
  }
}

// ---------------- Boot & Real Firebase Auth Guard ----------------
renderHero();
initHero3D();
if (currentUser) {
  savedIdsCache = readJSON(localStorage, getSavedKey(), []);
  syncUserUI();
}
renderExploreGrid();
renderSavedGrid();
requestAnimationFrame(moveTabIndicator);

watchFirebaseAuth(async (firebaseUser) => {
  if (firebaseUser) {
    firebaseUserRef = firebaseUser;
    const profile = (await getUserProfileFromDB(firebaseUser.uid)) || {};
    const tag = profile.tag || firebaseUser.displayName || firebaseUser.email.split("@")[0];

    currentUser = {
      userId: firebaseUser.uid,
      email: firebaseUser.email,
      tag,
      provider: profile.provider || "Obsidian",
      rank: profile.rank || "Obsidian I",
      level: profile.level || 1,
      bio: profile.bio || "Synced via Firebase",
      createdAt: profile.createdAt || Date.now(),
      source: "firebase",
    };
    writeJSON(localStorage, KEY_SESSION_LOCAL, currentUser);

    // Sync saved items from Realtime Database (with local fallback)
    const remoteSaved = await getUserSavedFromDB(firebaseUser.uid);
    const localSaved = readJSON(localStorage, getSavedKey(), []);
    savedIdsCache = remoteSaved !== null ? [...new Set([...remoteSaved, ...localSaved])] : localSaved;
    writeJSON(localStorage, getSavedKey(), savedIdsCache);

    syncUserUI();
    renderExploreGrid();
    renderSavedGrid();
    return;
  }

  // Not authenticated in Firebase → redirect back to login page
  localStorage.removeItem(KEY_SESSION_LOCAL);
  window.location.replace("index.html");
});
