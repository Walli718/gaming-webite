// =========================================================
// OBSIDIAN — Firebase Configuration & Auth/RTDB Helpers
// Matched to installed firebase@13.5.1 browser ES modules
// =========================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAnalytics,
  isSupported as isAnalyticsSupported,
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-analytics.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  updateProfile,
  onAuthStateChanged,
  signOut,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getDatabase,
  ref,
  get,
  set,
  update,
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";

// Your web app's Firebase configuration
export const firebaseConfig = {
  apiKey: "AIzaSyCYc250RXAAyNTVief7Y09duJ5BCHGxRkk",
  authDomain: "gaming-website-b1495.firebaseapp.com",
  databaseURL: "https://gaming-website-b1495-default-rtdb.firebaseio.com",
  projectId: "gaming-website-b1495",
  storageBucket: "gaming-website-b1495.firebasestorage.app",
  messagingSenderId: "406529940644",
  appId: "1:406529940644:web:53d7ecdf72ab30dab8da31",
  measurementId: "G-ZYPDC7PQR2",
};

// Initialize Firebase core services
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const rtdb = getDatabase(app);

// Safely initialize Analytics (won't fail on ad blockers or unsupported envs)
export let analytics = null;
isAnalyticsSupported()
  .then((supported) => {
    if (supported) analytics = getAnalytics(app);
  })
  .catch(() => {});

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

// ---------------- Error Formatter ----------------
export function formatFirebaseError(err) {
  const code = err && err.code ? err.code : "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect email or password. Please check your details and try again.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try signing in instead.";
    case "auth/weak-password":
      return "Password is too weak. Use at least 8 characters.";
    case "auth/operation-not-allowed":
      return "This sign-in method isn't enabled yet in Firebase Console → Authentication → Sign-in method.";
    case "auth/unauthorized-domain":
      return "This domain isn't authorized yet in Firebase Console → Authentication → Settings → Authorized domains.";
    case "auth/popup-closed-by-user":
      return "Sign-in popup was closed before completing.";
    case "auth/popup-blocked":
      return "Browser blocked the sign-in popup. Please allow popups for localhost.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    case "auth/network-request-failed":
      return "Network error reaching Firebase. Check your internet connection.";
    default:
      return err && err.message ? err.message : "Authentication failed. Please try again.";
  }
}

// ---------------- Realtime Database Helpers ----------------
export async function getUserProfileFromDB(uid) {
  try {
    const snap = await get(ref(rtdb, `users/${uid}`));
    return snap.exists() ? snap.val() : null;
  } catch {
    return null;
  }
}

export async function saveUserProfileToDB(uid, data) {
  try {
    await update(ref(rtdb, `users/${uid}`), {
      ...data,
      updatedAt: Date.now(),
    });
    return true;
  } catch {
    // Fail gracefully if RTDB rules aren't configured yet
    return false;
  }
}

export async function getUserSavedFromDB(uid) {
  try {
    const snap = await get(ref(rtdb, `saved/${uid}`));
    if (!snap.exists()) return null;
    const val = snap.val();
    return Array.isArray(val) ? val : Object.keys(val).filter((k) => Boolean(val[k]));
  } catch {
    return null;
  }
}

export async function setUserSavedInDB(uid, savedIds) {
  try {
    const payload = {};
    savedIds.forEach((id) => {
      payload[id] = true;
    });
    await set(ref(rtdb, `saved/${uid}`), payload);
    return true;
  } catch {
    return false;
  }
}

export async function getUserHighScoreFromDB(uid) {
  try {
    const snap = await get(ref(rtdb, `users/${uid}/highScore`));
    return snap.exists() ? Number(snap.val()) || 0 : 0;
  } catch {
    return null;
  }
}

export async function saveHighScoreToDB(uid, score, tag) {
  try {
    const existing = await getUserHighScoreFromDB(uid);
    const best = existing !== null ? Math.max(existing, score) : score;
    await update(ref(rtdb, `users/${uid}`), {
      highScore: best,
      ...(tag ? { tag } : {}),
      updatedAt: Date.now(),
    });
    return { saved: true, highScore: best };
  } catch {
    return { saved: false, highScore: score };
  }
}

export async function getTopPlayersFromDB(limit = 8) {
  try {
    const snap = await get(ref(rtdb, "users"));
    if (!snap.exists()) return { ok: true, players: [] };
    const raw = snap.val() || {};
    const players = Object.entries(raw)
      .map(([uid, info]) => ({
        uid,
        tag: (info && info.tag) || "Player",
        highScore: Number((info && info.highScore) || 0),
        rank: (info && info.rank) || "Obsidian I",
      }))
      .filter((p) => p.highScore > 0)
      .sort((a, b) => b.highScore - a.highScore)
      .slice(0, limit);
    return { ok: true, players };
  } catch {
    // Likely RTDB rules only allow reading own users/$uid node
    return { ok: false, players: [] };
  }
}

// ---------------- Auth Actions ----------------
export async function applyAuthPersistence(remember) {
  try {
    await setPersistence(
      auth,
      remember ? browserLocalPersistence : browserSessionPersistence
    );
  } catch {
    // Ignore persistence fallback errors
  }
}

export async function registerWithFirebase(tag, email, password) {
  await applyAuthPersistence(true);
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(cred.user, { displayName: tag });
  await saveUserProfileToDB(cred.user.uid, {
    uid: cred.user.uid,
    tag,
    email,
    provider: "Obsidian",
    bio: "New challenger · Season 04",
    rank: "Initiate I",
    level: 1,
    createdAt: Date.now(),
  });
  return cred.user;
}

export async function loginWithFirebase(email, password, remember = true) {
  await applyAuthPersistence(remember);
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function loginWithGoogleFirebase() {
  await applyAuthPersistence(true);
  const cred = await signInWithPopup(auth, googleProvider);
  const u = cred.user;
  const existing = await getUserProfileFromDB(u.uid);
  if (!existing) {
    await saveUserProfileToDB(u.uid, {
      uid: u.uid,
      tag: (u.displayName || u.email.split("@")[0]).replace(/\s+/g, "").slice(0, 20),
      email: u.email,
      provider: "Google",
      bio: "Signed in via Google",
      rank: "Obsidian I",
      level: 12,
      createdAt: Date.now(),
    });
  }
  return u;
}

export async function sendFirebaseReset(email) {
  await sendPasswordResetEmail(auth, email);
}

export async function updateDisplayNameFirebase(user, newTag) {
  if (user) {
    await updateProfile(user, { displayName: newTag });
    await saveUserProfileToDB(user.uid, { tag: newTag });
  }
}

export function watchFirebaseAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function logoutFirebase() {
  await signOut(auth);
}
