<div align="center">
  <img src="public/icon-192.png" alt="MekuriDeck" width="76" height="76" />
  <h1>MekuriDeck</h1>
  <p>
    A minimalist, offline-first flashcard PWA built for fast vocabulary &amp; kanji recall —<br />
    combining tactile folder organization, session-based Anki-style SRS, and optional cloud sync.
  </p>
</div>

---

## Highlights

| Area | What it does |
| :--- | :--- |
| **Repetitive SRS** | Round-based Anki-style scheduling (`Again`, `Hard`, `Good`, `Easy`) without calendar day locks — designed for intensive multi-deck study with progressive intervals, proportional fuzz, overdue priority, and same-session lapse re-queuing. |
| **Three Study Modes** | Switch seamlessly between **3D Flip**, **Single-Side Reveal** (tap to unblur answer), and **Study List** (2-column scrollable table with per-column blur and instant search). |
| **Tactile Library** | Category folders with customizable accents, Windows-style deck file explorer (grid &amp; list layouts), instant search, multi-deck selection to combine decks into a single study or repetitive session. |
| **Offline-First PWA** | Works 100% offline on iOS &amp; Android Home Screen via an auto-precaching Service Worker (`public/sw.js`) and `localStorage` persistence with automatic session resume and history. |
| **Optional Cloud Sync** | Lazy-loaded **Firebase Auth** (Google &amp; Email/Password) + **Firestore** merge sync to keep repetitive sets, streaks, session history, and custom decks in sync between phone and laptop. |
| **Reading Comfort** | CJK-aware auto-sizing typography (prevents mid-word breaks on mobile), customizable front/back font sizes, text alignment, and hands-free **Auto-Play** with Screen Wake Lock. |

---

## Keyboard Shortcuts

### Standard Flashcards
| Key | Action |
| :--- | :--- |
| `Space` | Flip card / reveal answer |
| `↑` or `D` | Mark **Got it** |
| `↓` or `A` | Mark **Missed** |
| `←` / `→` | Previous / next card |

### Repetitive Mode
| Key | Action |
| :--- | :--- |
| `Space` | Flip card / reveal answer *(customizable in-session)* |
| `←` / `↑` / `↓` / `→` | Rate **Again** / **Hard** / **Good** / **Easy** *(press once to select, twice to confirm; customizable in-session)* |

---

## Tech Stack

- **React 18** + **TypeScript**
- **Vite** (code-split lazy views &amp; custom SW precache build plugin)
- **Tailwind CSS** + **Lucide Icons**
- **Firebase Auth &amp; Firestore** *(optional, lazy-loaded only when signed in)*
- **`localStorage`** + **Service Worker** (`public/sw.js`) for offline-first storage

---

## Local Development

```bash
npm install
npm run dev
```

Available scripts:

```bash
npm run dev        # Start local dev server (network-accessible via --host)
npm run typecheck  # Strict TypeScript check (tsconfig.app.json)
npm run build      # Production build + auto-generated SW precache manifest
npm run preview    # Preview production bundle locally
```

---

## Optional: Cloud Sync Setup (Firebase)

MekuriDeck works fully offline out of the box without any backend. To enable cross-device sync:

1. Create a free Firebase project (Spark Plan) and enable **Authentication** (`Google` and `Email/Password`) plus **Cloud Firestore**.
2. Add your production domain under **Authentication → Settings → Authorized domains**.
3. Publish these Firestore Security Rules:

```js
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/sync/main {
      allow read: if request.auth != null && request.auth.uid == userId;
      allow create, update: if request.auth != null
        && request.auth.uid == userId
        && request.resource.data.v == 1
        && request.resource.data.updatedAt is number
        && request.resource.data.repetitiveSets is list
        && request.resource.data.repetitiveSets.size() <= 100
        && request.resource.data.deltaDecks is list
        && request.resource.data.deltaDecks.size() <= 300
        && request.resource.data.history is list
        && request.resource.data.history.size() <= 8
        && request.resource.data.keys().hasOnly([
          'v',
          'updatedAt',
          'repetitiveSets',
          'deletedRepSetIds',
          'deltaDecks',
          'deletedDeckIds',
          'sessions',
          'history',
          'streak'
        ]);
      allow delete: if false;
    }
  }
}
```

4. Copy `.env.example` to `.env.local` and fill in your Firebase Web App config:

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

---

## Deployment (Cloudflare Pages)

- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Environment variables:** Add the six `VITE_FIREBASE_*` variables under *Settings → Environment variables* if using Cloud Sync.
- SPA routing fallback is configured via `public/_redirects` (`/* /index.html 200`).
