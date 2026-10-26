# CampusMind AI

**A unified, AI-powered college operations platform** — attendance, library management,
examinations, notices and assignments brought together in one system, with a RAG-powered
assistant that answers questions using your institution's own data instead of generic answers.

🌐 **Live app:** https://campusmind-ai-six.vercel.app
📱 **Android APK:** https://campusmind-ai-six.vercel.app/CampusMindAI.apk

Built with Next.js, Express, PostgreSQL + pgvector, and hosted entirely on free-tier
infrastructure (Vercel, Render, Supabase).

---

## Table of Contents

- [Why this exists](#why-this-exists)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [Demo Accounts](#demo-accounts)
- [Project Structure](#project-structure)
- [Deployment](#deployment)
- [Known Limitations](#known-limitations--roadmap)

---

## Why this exists

Most colleges still run core operations — attendance, library access, exam eligibility,
notices — on paper registers, physical ID cards, notice boards, and disconnected spreadsheets.
That means delayed information, no real way to verify eligibility rules, and students asking
around for answers that already exist somewhere in a policy document.

CampusMind AI replaces that with one connected platform, accessible from any device on any
network, where the rules are enforced by the system itself — not by someone remembering to check.

## Features

### 🎓 Student
- **AI Assistant** — ask natural questions ("Is my attendance enough for exams?") and get
  answers grounded in real policy documents *and* your own live data, with source citations
- **Attendance** — overall %, per-subject breakdown, and a weekly trend chart
- **Digital Library Card** — QR-code card for library entry/exit; apply for an optional
  time-bound membership card (photo + mobile on file, librarian-approved)
- **Library** — search/browse the catalog, reserve books, track fines and due dates
- **Exams & Grades** — view grades per exam, download auto-generated hall tickets (PDF) —
  gated on real attendance/fine eligibility, not just a policy statement
- **Assignments & Notices** — view, download attachments, filtered to your department/year
- **Self-registration** — create your own account; verified instantly against your college's
  roll-number roster (no manual approval wait)
- **Real-time notifications** — new notices, upcoming classes (~15 min before), due dates,
  attendance drops

### 👩‍🏫 Faculty
- **Attendance roll-call** — mark attendance per scheduled class, defaults to Present,
  updates student percentages live
- **Exams & Grades** — schedule exams, enter marks per student
- **Assignments & Notices** — post with optional attachments (auto-ingested into the AI
  knowledge base)
- **My Students** — department roster with live attendance

### 📚 Librarian
- **QR Scanner** — camera-based scanning with two modes: Entry/Exit and Issue/Return Book
  (scan a card, search a book, issue in one flow)
- **Card Requests** — approve/reject student membership applications, set validity period
- **Fines** — auto-calculated on late return, track and mark paid
- **Analytics** — visitor trends, peak hours, most borrowed books (Recharts)

### 🛠️ Admin
- **User management** — create accounts, block/unblock (enforced immediately, even on an
  active session), delete
- **Roll-number roster** — bulk-upload the master list of enrolled students that
  self-registration verifies against
- **Departments, Timetable, Documents, Notices** — full CRUD
- **Oversight access** — can view any role's dashboards for troubleshooting

### 🤖 The AI Assistant, in more detail
No model is trained or fine-tuned anywhere in this project — all intelligence comes from
calling hosted inference (Groq) and embeddings (Voyage AI) APIs at request time. A LangGraph
workflow classifies each question, retrieves relevant knowledge-base chunks and/or the asking
user's own data, and generates a cited answer — skipping retrieval entirely for personal-data
questions and skipping the user's data entirely for policy questions, rather than always doing
both.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router, TypeScript), Tailwind CSS |
| Backend | Express.js (TypeScript), Prisma ORM |
| Database | PostgreSQL + `pgvector` (hosted on Supabase) |
| AI | Groq (LLM inference) + Voyage AI (embeddings), orchestrated via LangGraph |
| Mobile | Capacitor (wraps the live web app as a native Android app) |
| Charts | Recharts |
| QR | `html5-qrcode` (scanning), `qrcode` (generation) |
| Hosting | Vercel (frontend) · Render (backend) · Supabase (database) |

## Architecture

```
 ┌─────────────────────────────────────────────┐
 │                CLIENT LAYER                   │
 │   Web Browser   │   Android App (Capacitor)   │
 └───────────────────────┬───────────────────────┘
                          │ HTTPS (proxied same-origin via Next.js rewrites)
 ┌───────────────────────▼───────────────────────┐
 │              APPLICATION LAYER                  │
 │   Express.js — Auth, RBAC, business rules       │
 │   Attendance │ Library │ Exams │ Notices │ ...  │
 └────────┬──────────────────────────┬─────────────┘
          │                          │
 ┌────────▼─────────┐      ┌─────────▼───────────┐
 │  PostgreSQL        │      │   AI Services          │
 │  + pgvector         │      │   Groq + Voyage AI     │
 └─────────────────────┘      └────────────────────────┘
```

The frontend proxies `/api/*` through Next.js to the backend (`next.config.js` rewrite) so the
session cookie stays same-origin even though the two are deployed to different domains —
otherwise cross-domain cookies silently fail to reach server-side middleware. See
[`frontend/next.config.js`](frontend/next.config.js) for details.

## Getting Started

### Prerequisites
- Node.js 20+
- A PostgreSQL database with the **pgvector** extension (e.g. a free [Supabase](https://supabase.com) project)
- A [Groq](https://console.groq.com) API key and a [Voyage AI](https://voyageai.com) API key

### Setup

```bash
git clone https://github.com/vikasmandlik7229-cell/campusmind-ai.git
cd campusmind-ai
npm install
```

Create `backend/.env` (see `.env.example`) with:
```
DATABASE_URL="postgresql://..."
JWT_SECRET="<any long random string>"
GROQ_API_KEY="..."
VOYAGE_API_KEY="..."
FRONTEND_ORIGIN="http://localhost:3000"
```

Create `frontend/.env.local`:
```
NEXT_PUBLIC_API_URL=http://localhost:4000
```

Then migrate, seed, and ingest the sample knowledge base:

```bash
cd backend
npx prisma migrate deploy
npm run db:seed       # demo accounts, departments, timetable, sample attendance/library data
npm run db:ingest     # embeds the sample policy documents (rate-limited to Voyage's free tier)
```

### Run it

**Development** (two terminals, from repo root):
```bash
npm run dev:backend    # http://localhost:4000
npm run dev:frontend   # http://localhost:3000
```

**Production build**:
```bash
npm run build
npm run start
```

## Demo Accounts

All passwords: `password123`

| Role | Email | Notes |
|---|---|---|
| Student | student@campusmind.edu | CSE, Year 3, ~85% attendance |
| Student | priya@campusmind.edu | ECE, Year 2, ~75% attendance (borderline exam eligibility) |
| Student | arjun@campusmind.edu | CSE, Year 1, ~65% attendance (below exam eligibility) |
| Faculty | faculty@campusmind.edu | |
| Librarian | librarian@campusmind.edu | |
| Admin | admin@campusmind.edu | |

Try asking the AI Assistant:
- *"Is my attendance good enough for exams?"*
- *"What time is the library open and how do I borrow a book?"*
- *"Am I eligible for the merit scholarship?"*

## Project Structure

```
campusmind-ai/
├── backend/
│   ├── prisma/           # schema + migrations
│   ├── src/
│   │   ├── routes/       # one file per resource (auth, attendance, library, exams, ...)
│   │   ├── services/     # RAG pipeline, LangGraph assistant, notifications, fines
│   │   └── middleware/   # auth (JWT + block check), RBAC
│   └── knowledge-base/   # sample policy documents for the AI assistant
├── frontend/
│   ├── src/app/          # Next.js App Router — one folder per role (student/faculty/librarian/admin)
│   ├── src/components/   # shared UI (Sidebar, Topbar, NotificationBell, NavIcon, ...)
│   ├── src/lib/api.ts    # typed API client
│   └── android/          # Capacitor-generated native Android project
└── package.json          # npm workspaces root
```

## Deployment

| Service | Platform | Notes |
|---|---|---|
| Frontend | [Vercel](https://vercel.com) | Auto-deploys from `master` |
| Backend | [Render](https://render.com) free tier | Kept awake via a free [UptimeRobot](https://uptimerobot.com) ping every 5 minutes, so scheduled notification checks keep running |
| Database | [Supabase](https://supabase.com) | PostgreSQL + pgvector, connected via the session pooler |
| Android app | [Capacitor](https://capacitorjs.com) | Wraps the live site in a native WebView shell — no separate codebase to maintain |

## Known Limitations / Roadmap

- **Push notifications are in-app only** (polled every 60s while the app is open) — a true
  system-level push (alerting even when the app is closed) would need Firebase Cloud Messaging,
  not yet integrated.
- **No payment gateway** — the library card membership fee is marked paid manually by library
  staff at the desk.
- **No offline mode** — the app requires an internet connection throughout.
- **No automated test suite** — correctness has been verified through manual end-to-end testing
  against the live deployment (curl-driven API checks plus real device testing for the mobile app).

---

Built as an iterative, feature-by-feature project — each module (auth, attendance, library,
exams, notifications) was designed, built, and verified against the live database before moving
to the next.
