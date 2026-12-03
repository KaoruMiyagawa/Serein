# Serein · 沉沦

<p align="center">
  <a href="./README.md">中文</a> | <strong>English</strong>
</p>

> Serein — A quiet, private everyday space built exclusively for two.

Serein is a personal Web / PWA application for couples, focused on simplicity, privacy, warmth, zero ads, and low distraction. It brings together shared daily check-ins with streak tracking, mood sync, a daily couple question, a cinematic wax-sealed love mailbox (with time capsules, vintage stamps, and Polaroid photos), a shared wish list, anniversaries, a photo & text memory timeline, real-time private chat, and a lively dress-up pixel cat mascot.

This is a long-term personal project, not a commercial product.

## Design Philosophy

- **Minimal & Uncluttered**: Only what two people genuinely need — no feeds, no ads, and clean sheet/bento organization that keeps every screen breathable
- **Private**: JWT authentication + isolated couple spaces; all memory and letter Polaroid photos are served strictly through authenticated endpoints accessible only to members of the same space
- **Warm**: Mist-Warm paper-journal aesthetic with 4 time-of-day atmospheres (Morning / Afternoon / Sunset / Night Dark Mode)
- **Mobile-First**: Installable PWA ("Add to Home Screen") with custom icons and full-screen standalone experience, while working smoothly on desktop browsers

## Core Features

### Account & Couple Space
- Email / phone registration and login (`scrypt` password hashing + JWT), plus built-in WeChat / QQ OAuth login & account binding support (activates once platform credentials or mock mode are configured)
- Create a private couple space and pair with your partner via a 6-character invite code (max 2 members, with real-time join notifications)
- Profile nickname, space name, invite code copy/regeneration, password updates, pet toggle, and splash replay

### Today Dashboard
- **Dual-Avatar Capsule & One-Tap Heartbeat Poke**: View both partners' moods at a glance; tap the center `♥` or your partner's avatar to send a real-time heartbeat ripple + gentle double-thump sound over WebSocket
- **Time-Aware Greetings & 4 Atmospheres**: `Auto` / `Morning` / `Afternoon` / `Sunset` / `Night`
- **Ceremonial Shared Check-In & Streaks**: Editable daily notes, live **🔥 consecutive streak** and **total check-in days**, sparkle celebration, and warm golden sheen when both partners complete the day
- **12 Curated Couple Moods**: One-tap sync across 12 expressive moods with optional notes, inline sync feedback, and tailored pixel cat responses
- **✨ Daily Question (Mutual Unlock)**: Compact collapsible card featuring a daily couple prompt — answers stay hidden until both partners respond, then flip open together
- **Unread Sealed Letter Alert**: When a new letter arrives from your partner, a softly wiggling sealed envelope banner appears right at the top of Today

### Love Mailbox & Cinematic Envelope Studio
- **Customizable Stationery**: 4 paper themes (`Cream` / `Blush` / `Mist` / `Night`), 5 3D wax seal colors, and 5 vintage perforated stamps (`Moon` / `Breeze` / `Rose` / `Cat` / `Sakura`) with `SEREIN POST` postmark
- **📷 Polaroid Photo Attachment**: Tuck a photo (≤ 5MB, served via authenticated `/letters/images/{filename}`) into any letter; it glides into the envelope and displays as a tilted vintage Polaroid frame inside the letter with lightbox zoom
- **⏳ Time Capsule Letters**: Optionally lock a letter until a future date — before unlock day, the wax seal turns into a golden hourglass lock with countdown feedback
- **Full-Screen 3D Sealing & Unsealing Transitions**: Sending plays a 5-stage sequence (*paper folds into envelope → 3D flap closes with stamp → wax seal stamps with sparks → envelope flies into mailbox → mailbox flag pops up*); opening lets the recipient tap the glowing wax seal to break it, swing open the 3D flap, and slide the letter out
- **🔊 Procedural Web Audio Foley**: Zero-dependency synthesized paper rustles, wax stamp thump, mailbox flag chime, seal crack, and paper slide sounds, with a one-tap mute toggle

### Records, Wishes & Memories
- Magazine-style days-together cover card + compact dual Bento row (**Love Mailbox** + **Shared Wish List**)
- **📝 Shared Wish List**: Airy bottom-sheet checklist with quick starter ideas and one-tap **Convert to Memory** for completed wishes
- **Anniversaries & Memory Timeline**: Create/edit/delete anniversaries and photo memories, **monthly filter pills**, and full-screen photo lightbox
- Floating quick-add button + smooth bottom-sheet composer

### Real-Time Private Chat
- **WebSocket** real-time messaging, live partner online presence, automatic reconnection with foreground catch-up sync, and polling fallback
- Chronological chat stream, auto-scroll, formatted timestamps, and unread message badge

### Lively Pixel Cat Mascot & Wardrobe
- **Hop-Hop Meow Splash Intro**: On launch, the pixel cat hops twice (leaving tiny paw prints 🐾), squints with a `"喵～ ♪"` meow, and smoothly reveals the main app (skippable and replayable in Settings)
- **7 Autonomous Living Behaviors**: Patrol walking (auto-flipping left/right), sudden cat zoomies, 360° playful rolls, face grooming, big stretches, joyful hops, and `zZ` naps — still freely draggable anywhere
- **5 Synthesized Cat Voices**: Tapping the cat cycles through classic soft meow, throat trill/chirp, cozy purring, double short mews, and a sleepy yawn
- **🐱 Fish Treats & Dress-Up Wardrobe**: Earn 🐟 fish treats automatically from check-ins, letters, memories, and completed wishes to unlock 4 coats (`Ginger` / `Calico` / `Tuxedo` / `Silver`) and 5 accessories (`Red Scarf` / `Ribbon Bow` / `Sunglasses` / `Golden Crown`), synced across both the floating pet and splash intro
- **Companion Toggle**: Easily toggle the pixel cat (and automatic splash intro) on or off in **Me → Settings**

## Tech Stack

### Frontend
- React 19 + TypeScript + Vite 8
- CSS custom-property multi-atmosphere theme system + unified microinteraction & motion presets (`prefers-reduced-motion` ready)
- Zero-dependency Web Audio API procedural foley & cat voice synthesizer
- PWA (`manifest.webmanifest`, network-first `sw.js`, custom SVG & iOS/Android PNG icons)

### Backend
- Python + FastAPI + Uvicorn + WebSockets
- SQLAlchemy 2.x (compatible with MySQL and local SQLite, with automatic lightweight column migration)
- JWT (`python-jose`) + `hashlib.scrypt` salted password hashing

## Project Structure

```text
.
├── backend/
│   ├── main.py              # FastAPI routes, authenticated image streaming & WebSocket hub
│   ├── oauth.py             # WeChat / QQ OAuth login, binding & mock flow
│   ├── models.py            # SQLAlchemy models (users, oauth, spaces, check-ins, moods, anniversaries, memories, messages, letters, wishes, daily questions)
│   ├── schemas.py           # Pydantic schemas with UTC ISO-8601 serialization
│   ├── database.py          # Database engine & session setup (MySQL / SQLite)
│   ├── auth.py              # JWT creation & verification shared by HTTP and WebSocket
│   ├── security.py          # scrypt password hashing & verification
│   ├── seed_dev.py          # Local dev seed script
│   ├── requirements.txt     # Python dependencies
│   ├── .env.example         # Backend environment template
│   └── uploads/             # Stored memory & letter Polaroid images (served only via authenticated endpoints)
├── frontend/
│   ├── index.html           # Entry HTML with PWA & Apple touch icon tags
│   ├── vercel.json          # Vercel SPA rewrite config
│   ├── .env.example         # Frontend environment template
│   ├── public/              # PWA manifest, Service Worker & app icons
│   └── src/
│       ├── App.tsx          # Root state, WebSocket client & navigation
│       ├── App.css          # Multi-atmosphere theme, microinteractions & motion system
│       ├── api.ts           # API / WebSocket helpers & time formatting
│       ├── types.ts         # Shared TypeScript types & 12 couple moods
│       ├── mailboxSound.ts  # Web Audio API foley & 5-voice cat synthesizer
│       ├── Pet.tsx / Pet.css # Autonomous roaming & interactive pixel cat mascot
│       └── components/
│           ├── AuthView.tsx          # Login, registration, OAuth & space pairing
│           ├── CatSplashIntro.tsx    # Hop-hop meow pixel cat launch animation
│           ├── PixelCatSvg.tsx       # Shared pixel cat SVG with coats & accessories
│           ├── TodayTab.tsx          # Today dashboard (poke, check-in streaks, 12 moods, daily question)
│           ├── RecordsTab.tsx        # Anniversaries, Mailbox/Wishes Bento & memory timeline
│           ├── MailboxStudio.tsx     # Full-screen 3D envelope studio (compose, seal, capsule, Polaroid, unseal)
│           ├── WishListSheet.tsx     # Shared wish list drawer with convert-to-memory
│           ├── PetWardrobeModal.tsx  # Fish-treat pixel cat wardrobe modal
│           ├── ChatTab.tsx           # Real-time private chat room
│           ├── MeTab.tsx             # Profile, invite code, atmosphere, pet toggle & wardrobe
│           └── AuthImage.tsx         # Authenticated image loader using Bearer token + ObjectURL
├── render.yaml              # Render Blueprint config for backend deployment
├── run-backend.sh           # Quick backend launcher for Linux/macOS/WSL
├── README.md                # Chinese README
└── README.en.md             # English README
```

## Local Development

### 1. Start the Backend

```bash
cd backend
cp .env.example .env
```

Configure `DATABASE_URL` (MySQL connection string or `sqlite:///./serein.db` for local testing), `SECRET_KEY`, and optional `CORS_ORIGINS` (comma-separated) in `backend/.env`. To enable QQ/WeChat login, provide `QQ_APP_ID` / `QQ_APP_KEY` or set `OAUTH_MOCK_ENABLED=true` for local mock testing.

```bash
python -m venv .venv
source .venv/bin/activate  # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

- Backend API: <http://127.0.0.1:8000>
- OpenAPI Docs: <http://127.0.0.1:8000/docs>

### 2. Start the Frontend

Optionally copy `frontend/.env.example` to `frontend/.env.local` and set `VITE_API_BASE_URL` (defaults to port `8000` on the current hostname for easy LAN mobile testing):

```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0 --port 5173
```

- Frontend URL: <http://localhost:5173>

## Deployment (Render / Vercel)

The repository includes [render.yaml](render.yaml) and [frontend/vercel.json](frontend/vercel.json):

1. **Backend (Render Web Service)**: Create a Blueprint on Render from this repository, set `CORS_ORIGINS` to your frontend origin, and deploy.
2. **Frontend (Render Static Site or Vercel)**:
   - Root Directory: `frontend`
   - Build Command: `npm install && npm run build`
   - Publish Directory: `dist`
   - Environment Variable: `VITE_API_BASE_URL=<your-backend-url>` (no trailing slash)
   - SPA Rewrite Rule: `/*` -> `/index.html`
3. Open the HTTPS frontend URL on your phone browser and tap **Add to Home Screen** for a standalone full-screen app experience.

> For long-term photo storage and zero cold-starts, host the backend on a VPS with persistent storage (MySQL + regular backups or object storage such as Cloudflare R2).

## Privacy & Security Note

This project is built for personal learning and private use between two people. All memory photos (`GET /memories/images/{filename}`) and letter Polaroid photos (`GET /letters/images/{filename}`) are protected behind JWT and couple-space membership verification rather than exposed as public static files. For long-term production use, keep `SECRET_KEY` private, enforce HTTPS, and maintain regular database backups.
