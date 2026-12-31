/* =========================================================
   OBSIDIAN — Mouse-Reveal Spotlight + Firebase Auth Engine
   Uses real Firebase Authentication & Realtime Database
   ========================================================= */

import {
  registerWithFirebase,
  loginWithFirebase,
  loginWithGoogleFirebase,
  sendFirebaseReset,
  watchFirebaseAuth,
  logoutFirebase,
  getUserProfileFromDB,
  formatFirebaseError,
} from "../firebase/config.js";

const KEY_SESSION_LOCAL = "obsidian_session_local_v2";
const KEY_REMEMBER = "obsidian_remembered_user";
const KEY_ACCOUNTS = "obsidian_accounts_v2";

const DEMO_EMAIL = "shadow@obsidian.gg";
const DEMO_PASS = "Obsidian123!";

// DOM References
const rootStyle = document.documentElement.style;
const backdropDull = document.getElementById("backdropDull");
const backdropClear = document.getElementById("backdropClear");

const modeSwitch = document.getElementById("modeSwitch");
const tabLogin = document.getElementById("tabLogin");
const tabSignup = document.getElementById("tabSignup");
const cardHeader = document.getElementById("cardHeader");
const cardTitle = document.getElementById("cardTitle");
const cardSubtitle = document.getElementById("cardSubtitle");
const formBanner = document.getElementById("formBanner");
const ssoSection = document.getElementById("ssoSection");
const cardFoot = document.querySelector(".card-foot");

const panelLogin = document.getElementById("panelLogin");
const panelSignup = document.getElementById("panelSignup");
const panelReset = document.getElementById("panelReset");
const welcomeState = document.getElementById("welcomeState");

const loginIdentifier = document.getElementById("loginIdentifier");
const loginPassword = document.getElementById("loginPassword");
const rememberMe = document.getElementById("rememberMe");
const fillDemoBtn = document.getElementById("fillDemoBtn");
const loginSubmit = document.getElementById("loginSubmit");

const signupTag = document.getElementById("signupTag");
const signupEmail = document.getElementById("signupEmail");
const signupPassword = document.getElementById("signupPassword");
const signupSubmit = document.getElementById("signupSubmit");
const strengthBar = document.querySelector(".strength-bar");
const strengthLabel = document.getElementById("strengthLabel");

const resetEmail = document.getElementById("resetEmail");
const resetSubmit = document.getElementById("resetSubmit");
const forgotBtn = document.getElementById("forgotBtn");
const backToLoginBtn = document.getElementById("backToLoginBtn");

const welcomeAvatar = document.getElementById("welcomeAvatar");
const welcomeProviderBadge = document.getElementById("welcomeProviderBadge");
const welcomeTitle = document.getElementById("welcomeTitle");
const welcomeSub = document.getElementById("welcomeSub");
const welcomeRank = document.getElementById("welcomeRank");
const welcomeLevel = document.getElementById("welcomeLevel");
const enterLobbyBtn = document.getElementById("enterLobbyBtn");
const signOutBtn = document.getElementById("signOutBtn");

const aboutCreateBtn = document.getElementById("aboutCreateBtn");
const onlineCountEl = document.getElementById("onlineCount");
const toastRegion = document.getElementById("toastRegion");

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let isRedirecting = false;

// ---------------- Utilities ----------------
function showToast(message, variant = "info") {
  const toast = document.createElement("div");
  toast.className = `toast is-${variant}`;
  toast.setAttribute("role", "status");

  const dot = document.createElement("span");
  dot.className = "toast-dot";
  const text = document.createElement("span");
  text.textContent = message;

  toast.append(dot, text);
  toastRegion.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("is-leaving");
    toast.addEventListener("animationend", () => toast.remove(), { once: true });
  }, 3400);
}

function setBanner(message, variant = "error") {
  if (!message) {
    formBanner.hidden = true;
    formBanner.textContent = "";
    formBanner.classList.remove("is-success");
    return;
  }
  formBanner.textContent = message;
  formBanner.classList.toggle("is-success", variant === "success");
  formBanner.hidden = false;
}

function writeJSON(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

function readJSON(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function mirrorSessionToLocal(userData, remember = true) {
  const session = {
    userId: userData.uid,
    email: userData.email,
    tag: userData.tag,
    provider: userData.provider || "Firebase",
    rank: userData.rank || "Obsidian I",
    level: userData.level || 1,
    bio: userData.bio || "Synced via Firebase",
    createdAt: userData.createdAt || Date.now(),
    source: userData.source || "firebase",
    loginAt: Date.now(),
  };
  writeJSON(localStorage, KEY_SESSION_LOCAL, session);

  // Also cache profile record locally for fast initial paint in home.html
  const accounts = readJSON(localStorage, KEY_ACCOUNTS, []).filter(
    (a) => a.id !== userData.uid
  );
  accounts.push({
    id: userData.uid,
    tag: userData.tag,
    email: userData.email,
    provider: session.provider,
    bio: session.bio,
    rank: session.rank,
    level: session.level,
    createdAt: session.createdAt,
  });
  writeJSON(localStorage, KEY_ACCOUNTS, accounts);

  if (remember && userData.email) {
    localStorage.setItem(KEY_REMEMBER, userData.email);
  } else if (!remember) {
    localStorage.removeItem(KEY_REMEMBER);
  }
  return session;
}

function redirectToHome() {
  isRedirecting = true;
  setTimeout(() => {
    window.location.href = "home.html";
  }, 420);
}

// ---------------- Validation Helpers ----------------
function setError(inputEl, errorId, message) {
  const errEl = document.getElementById(errorId);
  if (message) {
    inputEl.classList.add("is-invalid");
    if (errEl) {
      errEl.textContent = message;
      errEl.classList.add("show");
    }
  } else {
    inputEl.classList.remove("is-invalid");
    if (errEl) {
      errEl.textContent = "";
      errEl.classList.remove("show");
    }
  }
}

function isValidEmail(val) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val);
}

function scorePassword(pwd) {
  if (!pwd) return 0;
  let score = 0;
  if (pwd.length >= 6) score += 1;
  if (pwd.length >= 10) score += 1;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score += 1;
  if (/\d/.test(pwd) || /[^A-Za-z0-9]/.test(pwd)) score += 1;
  return Math.min(4, Math.max(1, score));
}

function setButtonLoading(btn, isLoading, loadingText, idleText) {
  const label = btn.querySelector(".btn-label");
  btn.classList.toggle("is-loading", isLoading);
  btn.disabled = isLoading;
  if (label) label.textContent = isLoading ? loadingText : idleText;
}

// ---------------- Mode Switching ----------------
const COPY = {
  login: {
    title: "Welcome back, player.",
    subtitle: "Sign in with your Firebase account to enter the Gaming Hub.",
  },
  signup: {
    title: "Claim your player ID.",
    subtitle: "Create your Obsidian account powered by Firebase Auth.",
  },
  reset: {
    title: "Recover access.",
    subtitle: "We'll send a real password reset link to your email via Firebase.",
  },
};

function clearAllErrors() {
  document.querySelectorAll(".field-error").forEach((el) => el.classList.remove("show"));
  document.querySelectorAll(".input.is-invalid").forEach((el) => el.classList.remove("is-invalid"));
  setBanner("");
}

function switchMode(mode) {
  const isSignup = mode === "signup";
  const isAuthTab = mode === "login" || mode === "signup";

  welcomeState.hidden = true;
  cardHeader.style.display = "";
  modeSwitch.style.display = isAuthTab ? "grid" : "none";
  ssoSection.style.display = isAuthTab ? "block" : "none";
  cardFoot.style.display = "";

  modeSwitch.classList.toggle("is-signup", isSignup);
  tabLogin.classList.toggle("active", mode === "login");
  tabLogin.setAttribute("aria-selected", String(mode === "login"));
  tabSignup.classList.toggle("active", isSignup);
  tabSignup.setAttribute("aria-selected", String(isSignup));

  panelLogin.classList.toggle("active", mode === "login");
  panelSignup.classList.toggle("active", isSignup);
  panelReset.classList.toggle("active", mode === "reset");

  cardTitle.textContent = COPY[mode].title;
  cardSubtitle.textContent = COPY[mode].subtitle;
  clearAllErrors();
}

function renderWelcome(account) {
  modeSwitch.style.display = "none";
  cardHeader.style.display = "none";
  panelLogin.classList.remove("active");
  panelSignup.classList.remove("active");
  panelReset.classList.remove("active");
  ssoSection.style.display = "none";
  cardFoot.style.display = "none";
  setBanner("");

  welcomeAvatar.textContent = (account.tag || "P").charAt(0).toUpperCase();
  welcomeProviderBadge.textContent =
    account.provider && account.provider !== "Obsidian"
      ? `Signed in via ${account.provider}`
      : "Firebase Session Active";
  welcomeTitle.textContent = `Welcome, ${account.tag}`;
  welcomeSub.textContent = account.bio || `${account.email} · Ready for matchmaking`;
  welcomeRank.textContent = account.rank || "Obsidian I";
  welcomeLevel.textContent = String(account.level || 1);
  welcomeState.hidden = false;
}

tabLogin.addEventListener("click", () => switchMode("login"));
tabSignup.addEventListener("click", () => switchMode("signup"));
forgotBtn.addEventListener("click", () => {
  const val = loginIdentifier.value.trim();
  if (isValidEmail(val)) resetEmail.value = val;
  switchMode("reset");
});
backToLoginBtn.addEventListener("click", () => switchMode("login"));

aboutCreateBtn.addEventListener("click", () => {
  switchMode("signup");
  window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
  setTimeout(() => signupTag.focus({ preventScroll: true }), 420);
});

fillDemoBtn.addEventListener("click", () => {
  loginIdentifier.value = DEMO_EMAIL;
  loginPassword.value = DEMO_PASS;
  setError(loginIdentifier, "loginIdentifierError", "");
  setError(loginPassword, "loginPasswordError", "");
  setBanner("Demo email filled. Sign up once with this email if not created in Firebase yet.", "success");
});

// ---------------- Password Visibility Toggles ----------------
document.querySelectorAll("[data-toggle-password]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const targetId = btn.getAttribute("data-toggle-password");
    const input = document.getElementById(targetId);
    if (!input) return;
    const showing = input.type === "text";
    input.type = showing ? "password" : "text";
    btn.classList.toggle("is-visible", !showing);
    btn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    input.focus({ preventScroll: true });
  });
});

// Clear inline errors on typing
[
  [loginIdentifier, "loginIdentifierError"],
  [loginPassword, "loginPasswordError"],
  [signupTag, "signupTagError"],
  [signupEmail, "signupEmailError"],
  [resetEmail, "resetEmailError"],
].forEach(([el, errId]) => {
  if (el) el.addEventListener("input", () => setError(el, errId, ""));
});

const STRENGTH_TEXT = ["", "Weak", "Fair", "Strong", "Elite"];
signupPassword.addEventListener("input", () => {
  setError(signupPassword, "signupPasswordError", "");
  const score = scorePassword(signupPassword.value);
  strengthBar.classList.toggle("show", signupPassword.value.length > 0);
  strengthBar.setAttribute("data-score", String(score));
  strengthLabel.textContent = STRENGTH_TEXT[score] || "";
});

// ---------------- Sign In Handler (Firebase Auth) ----------------
panelLogin.addEventListener("submit", async (e) => {
  e.preventDefault();
  setBanner("");

  const emailVal = loginIdentifier.value.trim();
  const pwdVal = loginPassword.value;
  let valid = true;

  if (!isValidEmail(emailVal)) {
    setError(loginIdentifier, "loginIdentifierError", "Enter your account email address.");
    valid = false;
  }
  if (!pwdVal) {
    setError(loginPassword, "loginPasswordError", "Enter your password.");
    valid = false;
  }
  if (!valid) return;

  setButtonLoading(loginSubmit, true, "Signing in...", "Sign In to Arena");

  try {
    const user = await loginWithFirebase(emailVal, pwdVal, rememberMe.checked);
    const profile = (await getUserProfileFromDB(user.uid)) || {};
    const tag = profile.tag || user.displayName || user.email.split("@")[0];

    mirrorSessionToLocal(
      {
        uid: user.uid,
        tag,
        email: user.email,
        provider: profile.provider || "Obsidian",
        bio: profile.bio || "Synced via Firebase",
        rank: profile.rank || "Obsidian I",
        level: profile.level || 1,
        createdAt: profile.createdAt || Date.now(),
        source: "firebase",
      },
      rememberMe.checked
    );

    setButtonLoading(loginSubmit, false, "Signing in...", "Sign In to Arena");
    showToast(`Welcome back, ${tag}! Entering Hub...`, "success");
    redirectToHome();
  } catch (err) {
    setButtonLoading(loginSubmit, false, "Signing in...", "Sign In to Arena");
    setBanner(formatFirebaseError(err));
  }
});

// ---------------- Sign Up Handler (Firebase Auth + RTDB) ----------------
panelSignup.addEventListener("submit", async (e) => {
  e.preventDefault();
  setBanner("");

  const tagVal = signupTag.value.trim();
  const emailVal = signupEmail.value.trim().toLowerCase();
  const pwdVal = signupPassword.value;
  let valid = true;

  if (!/^[A-Za-z0-9_]{3,20}$/.test(tagVal)) {
    setError(signupTag, "signupTagError", "Use 3–20 letters, numbers, or underscores.");
    valid = false;
  }
  if (!isValidEmail(emailVal)) {
    setError(signupEmail, "signupEmailError", "Enter a valid email address.");
    valid = false;
  }
  if (pwdVal.length < 8) {
    setError(signupPassword, "signupPasswordError", "Password must be at least 8 characters.");
    valid = false;
  }
  if (!valid) return;

  setButtonLoading(signupSubmit, true, "Creating ID...", "Claim Player ID");

  try {
    const user = await registerWithFirebase(tagVal, emailVal, pwdVal);
    mirrorSessionToLocal(
      {
        uid: user.uid,
        tag: tagVal,
        email: user.email,
        provider: "Obsidian",
        bio: "New challenger · Season 04",
        rank: "Initiate I",
        level: 1,
        createdAt: Date.now(),
        source: "firebase",
      },
      true
    );

    setButtonLoading(signupSubmit, false, "Creating ID...", "Claim Player ID");
    showToast(`Player ID #${tagVal} created! Entering Hub...`, "success");
    redirectToHome();
  } catch (err) {
    setButtonLoading(signupSubmit, false, "Creating ID...", "Claim Player ID");
    setBanner(formatFirebaseError(err));
  }
});

// ---------------- Forgot Password (Firebase Reset Email) ----------------
panelReset.addEventListener("submit", async (e) => {
  e.preventDefault();
  setBanner("");

  const emailVal = resetEmail.value.trim().toLowerCase();
  if (!isValidEmail(emailVal)) {
    setError(resetEmail, "resetEmailError", "Enter a valid account email.");
    return;
  }

  setButtonLoading(resetSubmit, true, "Sending...", "Send Reset Link");

  try {
    await sendFirebaseReset(emailVal);
    setButtonLoading(resetSubmit, false, "Sending...", "Send Reset Link");
    switchMode("login");
    loginIdentifier.value = emailVal;
    setBanner(`Reset link sent to ${emailVal}. Check your inbox or spam folder.`, "success");
    showToast("Password reset email sent!", "success");
  } catch (err) {
    setButtonLoading(resetSubmit, false, "Sending...", "Send Reset Link");
    setBanner(formatFirebaseError(err));
  }
});

// Reset password form completes via Firebase email link

// ---------------- Modals Helper ----------------
function openModal(modal) {
  if (!modal) return;
  modal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeModal(modal) {
  if (!modal) return;
  modal.hidden = true;
  if (!document.querySelector(".modal-backdrop:not([hidden])")) {
    document.body.style.overflow = "";
  }
}

document.querySelectorAll("[data-modal]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = document.getElementById(btn.getAttribute("data-modal"));
    openModal(target);
  });
});

document.querySelectorAll("[data-close-modal]").forEach((btn) => {
  btn.addEventListener("click", () => closeModal(btn.closest(".modal-backdrop")));
});

document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal(backdrop);
  });
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    document.querySelectorAll(".modal-backdrop:not([hidden])").forEach(closeModal);
  }
});

// ---------------- Google Sign-In (Firebase Popup) ----------------
document.querySelectorAll(".sso-btn[data-provider='Google']").forEach((btn) => {
  btn.addEventListener("click", async () => {
    setBanner("");
    try {
      const user = await loginWithGoogleFirebase();
      const profile = (await getUserProfileFromDB(user.uid)) || {};
      const tag =
        profile.tag ||
        (user.displayName || user.email.split("@")[0]).replace(/\s+/g, "").slice(0, 20);

      mirrorSessionToLocal(
        {
          uid: user.uid,
          tag,
          email: user.email,
          provider: "Google",
          bio: profile.bio || "Signed in via Google",
          rank: profile.rank || "Obsidian I",
          level: profile.level || 12,
          createdAt: profile.createdAt || Date.now(),
          source: "firebase",
        },
        true
      );

      showToast(`Signed in via Google as ${tag}! Entering Hub...`, "success");
      redirectToHome();
    } catch (err) {
      setBanner(formatFirebaseError(err));
    }
  });
});

// ---------------- Welcome State Buttons ----------------
enterLobbyBtn.addEventListener("click", () => {
  window.location.href = "home.html";
});

signOutBtn.addEventListener("click", async () => {
  try {
    await logoutFirebase();
  } catch {
    // Ignore if already signed out of Firebase
  }
  localStorage.removeItem(KEY_SESSION_LOCAL);
  switchMode("login");
  showToast("Signed out safely.", "info");
});

// ---------------- Live Online Counter Drift ----------------
let currentOnline = 14820;
setInterval(() => {
  const delta = Math.floor(Math.random() * 19) - 9;
  currentOnline = Math.max(14200, Math.min(15600, currentOnline + delta));
  onlineCountEl.textContent = currentOnline.toLocaleString("en-US");
}, 4500);

// ---------------- Mouse-Slide Clear Spotlight Reveal ----------------
if (!reducedMotion && window.matchMedia("(pointer: fine)").matches) {
  let targetX = window.innerWidth * 0.35;
  let targetY = window.innerHeight * 0.45;
  let curX = targetX;
  let curY = targetY;
  let targetOpacity = 0;
  let curOpacity = 0;
  let idleTimer = null;

  const wakeSpotlight = (x, y) => {
    targetX = x;
    targetY = y;
    targetOpacity = 1;

    const px = (x / window.innerWidth - 0.5) * -12;
    const py = (y / window.innerHeight - 0.5) * -9;
    const transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
    backdropDull.style.transform = transform;
    backdropClear.style.transform = transform;

    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      targetOpacity = 0;
    }, 1150);
  };

  window.addEventListener("pointermove", (e) => wakeSpotlight(e.clientX, e.clientY), { passive: true });
  document.addEventListener("mouseleave", () => {
    clearTimeout(idleTimer);
    targetOpacity = 0;
  });

  const tickReveal = () => {
    curX += (targetX - curX) * 0.14;
    curY += (targetY - curY) * 0.14;
    curOpacity += (targetOpacity - curOpacity) * 0.08;

    rootStyle.setProperty("--spot-x", `${curX.toFixed(1)}px`);
    rootStyle.setProperty("--spot-y", `${curY.toFixed(1)}px`);
    rootStyle.setProperty("--spot-opacity", curOpacity.toFixed(3));
    requestAnimationFrame(tickReveal);
  };
  requestAnimationFrame(tickReveal);
}

// ---------------- Obsidian Ambient Particles ----------------
const canvas = document.getElementById("particlesCanvas");
const ctx = canvas ? canvas.getContext("2d") : null;

if (canvas && ctx && !reducedMotion) {
  let width = 0;
  let height = 0;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const particles = [];
  const COUNT = 44;

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const createParticle = (randomY = true) => ({
    x: Math.random() * width,
    y: randomY ? Math.random() * height : height + 10,
    r: Math.random() * 1.55 + 0.4,
    vx: (Math.random() - 0.5) * 0.15,
    vy: -(Math.random() * 0.25 + 0.07),
    alpha: Math.random() * 0.42 + 0.1,
    hue: Math.random() > 0.35 ? "214, 210, 255" : "155, 135, 245",
    twinkle: Math.random() * Math.PI * 2,
  });

  resize();
  for (let i = 0; i < COUNT; i += 1) particles.push(createParticle(true));
  window.addEventListener("resize", resize, { passive: true });

  const animateParticles = () => {
    ctx.clearRect(0, 0, width, height);
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.twinkle += 0.018;

      if (p.y < -12 || p.x < -12 || p.x > width + 12) {
        particles[i] = createParticle(false);
        continue;
      }

      const flicker = 0.72 + Math.sin(p.twinkle) * 0.28;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${p.hue}, ${(p.alpha * flicker).toFixed(3)})`;
      ctx.fill();
    }
    requestAnimationFrame(animateParticles);
  };
  requestAnimationFrame(animateParticles);
}

// ---------------- Boot ----------------
const savedRemember = localStorage.getItem(KEY_REMEMBER);
if (savedRemember) {
  loginIdentifier.value = savedRemember;
  rememberMe.checked = true;
}

// Check if already authenticated with Firebase
watchFirebaseAuth(async (firebaseUser) => {
  if (firebaseUser && !isRedirecting) {
    const profile = (await getUserProfileFromDB(firebaseUser.uid)) || {};
    const tag = profile.tag || firebaseUser.displayName || firebaseUser.email.split("@")[0];
    const session = mirrorSessionToLocal(
      {
        uid: firebaseUser.uid,
        tag,
        email: firebaseUser.email,
        provider: profile.provider || "Obsidian",
        bio: profile.bio || "Synced via Firebase",
        rank: profile.rank || "Obsidian I",
        level: profile.level || 1,
        createdAt: profile.createdAt || Date.now(),
        source: "firebase",
      },
      true
    );
    renderWelcome(session);
  }
});
