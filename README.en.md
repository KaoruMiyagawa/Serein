# Serein · 沉沦

<p align="center">
  <a href="./README.md">中文</a> | <strong>English</strong>
</p>

> Serein — A quiet, private everyday space built exclusively for two.

Serein is a personal Web / PWA application for couples, focused on simplicity, privacy, warmth, zero ads, and low distraction. It brings together daily shared check-ins with notes, mood tracking, anniversaries, a photo & text memory timeline, and real-time private chat.

This is a long-term personal project, not a commercial product.

## Design Philosophy

- **Minimal**: Only what two people genuinely need — no feed, no recommendations, no ads
- **Private**: JWT authentication + isolated couple spaces; memory photos are served strictly through an authenticated endpoint accessible only to members of the same space
- **Warm**: Mist-Warm paper-journal aesthetic with 4 time-of-day atmospheres (Morning / Afternoon / Sunset / Night Dark Mode)
- **Mobile-First**: Installable PWA ("Add to Home Screen") with custom icons and full-screen standalone experience, while working smoothly on desktop browsers

## Core Features

### Account & Couple Space
- Email / phone registration and login (`scrypt` password hashing + JWT)
- Create a private couple space and pair with your partner via a 6-character invite code (max 2 members)
- Profile nickname, space name, invite code copy/regeneration, and password updates

### Today Dashboard
- Dual-avatar connection capsule displaying both partners' moods and short notes at a glance
- Time-aware greetings and atmosphere switching (`Auto` / `Morning` / `Afternoon` / `Sunset` / `Night`)
- Ceremonial shared daily check-in with optional editable daily notes and celebratory sparkle animation
- One-tap mood chips with optional status notes

### Records & Memories
- Magazine-style days-together cover card
- Anniversaries list with create, edit, and delete support
- Vertical memory timeline with text & photo entries, **monthly filter pills**, edit/delete, and full-screen photo lightbox
- Floating quick-add button opening a bottom sheet composer to keep the main feed clean

### Real-Time Private Chat
- **WebSocket** real-time messaging and live partner online presence (with automatic reconnection and polling fallback)
- Chronological chat stream, auto-scroll, formatted timestamps, and unread message badge

### Interactive Pixel Cat Mascot
- Crisp pixel-art terracotta sitting cat (`crispEdges`, razor-sharp at any resolution)
- Freely draggable with automatic left/right edge docking so it never blocks content
- Reactive states: squish-hop on tap, pixel heart celebration on check-in / messages / new memories, tiny pixel envelope when unread messages arrive, and sleeping `zZ` mode at night

## Tech Stack

### Frontend
- React 19 + TypeScript + Vite 8
- CSS custom-property multi-atmosphere theme system
- PWA (`manifest.webmanifest`, network-first `sw.js`, custom SVG & iOS/Android PNG icons)

### Backend
- Python + FastAPI + Uvicorn + WebSockets
- SQLAlchemy 2.x (compatible with MySQL and local SQLite)
- JWT (`python-jose`) + `hashlib.scrypt` salted password hashing

## Project Structure

```text
.
├── backend/
│   ├── main.py              # FastAPI routes, authenticated image streaming & WebSocket hub
│   ├── models.py            # SQLAlchemy models (users, spaces, check-ins, moods, anniversaries, memories, messages)
│   ├── schemas.py           # Pydantic schemas with UTC ISO-8601 serialization
│   ├── database.py          # Database engine & session setup (MySQL / SQLite)
│   ├── auth.py              # JWT creation & verification shared by HTTP and WebSocket
│   ├── security.py          # scrypt password hashing & verification
│   ├── seed_dev.py          # Local dev seed script
│   ├── requirements.txt     # Python dependencies
│   ├── .env.example         # Backend environment template
│   └── uploads/memories/    # Stored memory images (served only via authenticated endpoint)
├── frontend/
│   ├── index.html           # Entry HTML with PWA & Apple touch icon tags
│   ├── vercel.json          # Vercel SPA rewrite config
│   ├── .env.example         # Frontend environment template
│   ├── public/
│   │   ├── manifest.webmanifest
│   │   ├── sw.js            # Network-first Service Worker
│   │   ├── serein-icon.svg
│   │   ├── apple-touch-icon.png
│   │   ├── serein-icon-192.png
│   │   └── serein-icon-512.png
│   └── src/
│       ├── App.tsx          # Root state, WebSocket client & navigation
│       ├── App.css          # Multi-atmosphere theme & component styles
│       ├── api.ts           # API / WebSocket helpers & time formatting
│       ├── types.ts         # Shared TypeScript types
│       ├── Pet.tsx / Pet.css # Draggable reactive pixel cat mascot
│       └── components/
│           ├── AuthView.tsx   # Login, registration & space pairing
│           ├── TodayTab.tsx   # Today dashboard (check-in notes & mood chips)
│           ├── RecordsTab.tsx # Anniversaries, memory timeline, month filter & bottom sheet
│           ├── ChatTab.tsx    # Real-time private chat room
│           ├── MeTab.tsx      # Profile, invite code, atmosphere switcher & settings
│           └── AuthImage.tsx  # Authenticated image loader using Bearer token + ObjectURL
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

Configure `DATABASE_URL` (MySQL connection string or `sqlite:///./serein.db` for local testing), `SECRET_KEY`, and optional `CORS_ORIGINS` (comma-separated) in `backend/.env`.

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

This project is built for personal learning and private use between two people. All memory photos are protected behind `GET /memories/images/{filename}` with JWT and couple-space membership verification rather than exposed as public static files. For long-term production use, keep `SECRET_KEY` private, enforce HTTPS, and maintain regular database backups.
