# OBSIDIAN — Gaming Platform & Showcase Hub

A sleek, obsidian-black gaming website built with pure **HTML, CSS, and JavaScript (ES Modules)**, powered by **Firebase Authentication** and **Firebase Realtime Database**.

---

## Folder Structure

```text
Website for gaming/
├── index.html            # Login, Sign Up, Password Reset & About page
├── home.html             # Main Gaming Hub (protected by Firebase Auth)
├── game.html             # Neon Overdrive HTML5 Canvas Arcade Mini-Game
├── server.js             # Zero-dependency local dev server (`npm run dev`)
├── package.json          # Project metadata, scripts & dependencies
├── README.md             # You are here
├── src/
│   ├── firebase/
│   │   └── config.js     # Firebase config, Auth, Realtime DB & error helpers
│   ├── css/
│   │   ├── auth.css      # Login page, spotlight reveal & About styles
│   │   ├── home.css      # Main Gaming Hub, cards & modal styles
│   │   └── game.css      # Neon Overdrive arcade styles
│   └── js/
│       ├── auth.js       # Login/Signup flows, Google OAuth & spotlight effect
│       ├── home.js       # Session guard, search, filters, modals & saved sync
│       └── game.js       # Canvas space shooter, touch controls & leaderboard
└── assets/
    └── images/
        ├── obsidian-bg.jpg    # Login page monolith backdrop
        ├── hub-gameplay.jpg   # Featured 4K gameplay showcase
        ├── hub-build.jpg      # Custom widebody car build showcase
        ├── hub-pursuit.jpg    # Night heist & pursuit showcase
        └── hub-clip.jpg       # Tactical arena clutch clip showcase
```

---

## How to Run Locally

```powershell
npm run dev
```

Then open:
- **Login / Sign Up:** `http://localhost:5173/`
- **Main Gaming Hub:** `http://localhost:5173/home.html` *(redirects to login if signed out)*

If port `5173` is already busy:
```powershell
$env:PORT=3000; npm run dev
```

---

## Features

### Login & Sign Up (`index.html`)
- Interactive **obsidian spotlight reveal** — background rests dull black and turns crisp/clear wherever the mouse slides.
- **Firebase Email/Password Auth** (Create Account, Sign In, Keep me signed in persistence, Forgot Password reset email).
- **Google Sign-In** popup via Firebase Auth.
- **About section** summarizing the platform with smooth scrolling.
- Working **Terms** and **Privacy** modals.

### Main Gaming Hub (`home.html`)
- Strict **Firebase Auth session guard** (`onAuthStateChanged`).
- Sticky dark glassmorphic navbar with **live search** (press `/` to jump to search), saved count badge, user pill, **Logout**, and mobile drawer.
- Featured **4K Hero Showcase** with **Watch Highlight** & **Save Highlight**.
- Smooth **Category Filter Tabs**: `All`, `4K Gameplay`, `Custom Builds`, `Heists & Pursuits`, `Clips`.
- Interactive **Video/Image Preview Modal** (Play/Pause, `Space` shortcut, clickable progress bar, Mute toggle, Save sync).
- **Saved & Favorites** section synced per user to **Firebase Realtime Database** (`saved/{uid}`) + local cache, with **Clear all**.
- **Player Profile Modal** with live **Display Name**, **Short Bio** editing, **Saved Items count**, and **Send reset email**.

---

## Firebase Console Setup (`gaming-website-b1495`)

1. **Authentication → Sign-in method:** Enable **Email/Password** and **Google**.
2. **Authentication → Settings → Authorized domains:** Ensure `localhost` is listed.
3. **Realtime Database → Rules:**
   ```json
   {
     "rules": {
       "users": {
         ".read": "auth != null",
         "$uid": { ".write": "$uid === auth.uid" }
       },
       "saved": {
         "$uid": { ".read": "$uid === auth.uid", ".write": "$uid === auth.uid" }
       }
     }
   }
   ```
   *(Allowing `.read: "auth != null"` on `users` powers the global Top Players leaderboard in `game.html`.)*

> **Note:** `src/firebase/config.js` loads official `firebase@13.5.1` browser ES modules directly from `gstatic.com` (matching `package.json`), so the site works cleanly with `npm run dev` and any static host without needing a build step.
