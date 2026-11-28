# MekuriDeck

Minimalist, offline-first flashcard PWA with an iOS Liquid Glass folder interface, 3D card stack physics, swipe gestures, manual/bulk `Front - Back` deck builder, and JSON import/export.

## Tech Stack

- **React 18** + **TypeScript**
- **Vite**
- **Tailwind CSS**
- **`localStorage`** + **Service Worker** (`public/sw.js`) for offline-first persistence

## Local Development

```bash
npm install
npm run dev
npm run build
```

## Cloudflare Pages Deployment

- **Build command:** `npm run build`
- **Build output directory:** `dist`
- SPA fallback is configured via `public/_redirects` (`/* /index.html 200`).
