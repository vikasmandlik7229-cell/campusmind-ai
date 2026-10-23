# CampusMind AI

AI-powered college operations & student support platform, with working dashboards for all four
roles — **student, faculty, librarian and admin** — backed by RBAC-enforced APIs, a RAG-powered AI
assistant, and an in-app notification system. The student UI follows a sidebar-navigation design
(Dashboard, AI Assistant, Timetable, Attendance, Notices, Library, Assignments, Documents,
Profile); faculty/librarian/admin use a lighter tab-navigation shell suited to desk/desktop use.

Each role has its own top-level route (`/student`, `/faculty`, `/librarian`, `/admin`); a Next.js
`proxy.ts` (the renamed-in-v16 middleware convention) reads the session cookie and redirects you
to the right one, or back to `/` if you're not logged in. Admin can additionally browse into any
other role's pages for oversight (e.g. `/librarian/analytics`) without being redirected away.

The student shell is mobile-first: the sidebar is an off-canvas drawer below the `lg` breakpoint
(opened via a hamburger button in the topbar, closes on backdrop tap or navigation) and a
permanent static sidebar above it, since most students are expected to use this on a phone.

No ML model is trained or fine-tuned anywhere in this project. All AI capability comes from
calling Groq's hosted inference API (chat/reasoning, OpenAI-compatible) and the Voyage AI
embeddings API at request time. "Training" here only ever means adding documents to the knowledge
base.

## What's built vs. what's scaffolded

| Module | Status |
|---|---|
| Auth (JWT in httpOnly cookie) + RBAC middleware | ✅ working |
| Admin-only `/auth/register` (account creation is managed, not self-signup) | ✅ working |
| Role-based routing (`/student`, `/faculty`, `/librarian`, `/admin` + redirect proxy) | ✅ working |
| Student dashboard (profile card, this week's timetable, attendance badge, notices, upcoming exams, assignments, floating AI entry point) | ✅ working |
| Full weekly timetable page | ✅ working |
| Attendance page (overall % + per-subject breakdown with progress bars) | ✅ working |
| Notices page (category filter tabs) | ✅ working |
| Digital library card + QR from a short-lived signed token (not raw student data) | ✅ working |
| My Library (issued books with overdue flags, reservations with cancel, borrowing history) | ✅ working |
| Browse & search books, reserve fully-issued titles | ✅ working |
| Assignments page (read-only listing, no submission flow) | ✅ working |
| Documents page (lists + opens knowledge-base files the student can access) | ✅ working |
| Profile page (read-only) | ✅ working |
| AI College Assistant (full chat page, quick-reply suggestions, clickable source citations) | ✅ working |
| RAG knowledge base (PDF + text/markdown extraction → chunk → embed → pgvector store → retrieve) | ✅ working |
| Pure retrieval test endpoint (`POST /documents/search`, no chat model involved) | ✅ working |
| LangGraph assistant workflow (`POST /assistant/ask`, 5 nodes, conditional branching) | ✅ working |
| Student data personalization (attendance, library status, timetable blended into answers) | ✅ working |
| Librarian QR scanning UI (`/librarian/scan`, camera via html5-qrcode + manual fallback, toast confirmation) | ✅ working |
| Librarian book management (`/librarian/books` — Book/BookCopy CRUD, issue/return) | ✅ working |
| Librarian/admin analytics dashboard (`/librarian/analytics` — Recharts: visitor trends, peak hours, most active students, borrowing stats) | ✅ working |
| Notice upload (category + department scoping, optional file attachment) with automatic RAG ingestion | ✅ working |
| Smart timetable (full week + recent changes in assistant context, `/admin/timetable` CRUD with change-notify) | ✅ working |
| In-app notifications (bell + dropdown, 5 triggers: new notice, book due tomorrow, reservation available, timetable change, attendance below threshold) | ✅ working |
| Faculty dashboard (`/faculty` — post notices, upload study material, view own department's student attendance, AI assistant) | ✅ working |
| Admin dashboard (`/admin` — system reports, user management, departments, documents, notices, timetable; library management via oversight access to `/librarian/*`) | ✅ working |
| Production build + single-command start (`npm run build && npm run start`, no Docker) | ✅ working |
| Agentic actions (assistant calling tools like "reserve this for me"), assignment submission | 🚧 schema/pipeline supports it, not implemented |

## Prerequisites

- Node.js 20+ (you have v24 — fine)
- PostgreSQL 15+ with the **pgvector** extension
- A Groq API key (chat, from console.groq.com) and a Voyage AI API key (embeddings)

## 1. Install PostgreSQL + pgvector (Windows)

1. Download and install PostgreSQL from https://www.postgresql.org/download/windows/ (the EDB
   installer). Remember the password you set for the `postgres` user and the port (default 5432).
2. Install pgvector for your exact PostgreSQL version:
   - Easiest option: install the extension via [Stack Builder] if offered, **or**
   - Download the prebuilt DLL from https://github.com/pgvector/pgvector/releases matching your
     PostgreSQL major version (e.g. 16), and copy:
     - `vector.dll` → `<PostgreSQL install dir>\lib\`
     - `vector--*.sql` and `vector.control` → `<PostgreSQL install dir>\share\extension\`
   - Restart the `postgresql-x64-<version>` Windows service afterwards.
3. Create the database:
   ```powershell
   psql -U postgres -c "CREATE DATABASE campusmind;"
   ```
   (The `CREATE EXTENSION vector` step happens automatically via Prisma migrations in step 3
   below — no need to run it manually.)

## 2. Configure environment variables

```powershell
Copy-Item .env.example backend\.env
Copy-Item .env.example .env   # optional, for NEXT_PUBLIC_API_URL if you run scripts from root
```

Edit `backend/.env` and fill in:
- `DATABASE_URL` — update user/password/port if different from the default
- `GROQ_API_KEY`
- `VOYAGE_API_KEY`
- `JWT_SECRET` — any long random string

Also create `frontend/.env.local` with:
```
NEXT_PUBLIC_API_URL=http://localhost:4000
```

## 3. Install dependencies, migrate, seed, ingest

From the repo root:

```powershell
npm install
cd backend
npx prisma migrate deploy   # applies the tracked migration in prisma/migrations/ (non-interactive;
                            # use `prisma db push` instead for quick schema iteration without migration files)
npm run db:seed             # creates departments, demo users/students, timetable, attendance, notices, a book
npm run db:ingest           # chunks + embeds the sample documents in backend/knowledge-base/ (needs API keys first)
```

## 4. Run it

**For active development** (hot-reload on file changes), in two terminals from the repo root:

```powershell
npm run dev:backend    # http://localhost:4000
npm run dev:frontend   # http://localhost:3000
```

**As a packaged application** (production build, one terminal, one command):

```powershell
npm run build   # tsc for the backend, next build for the frontend
npm run start   # runs both together via `concurrently`, color-coded backend/frontend output
```

Both land on the same `http://localhost:3000` / `:4000`. The production backend runs with
`NODE_ENV=production` (via `cross-env`, for Windows compatibility), which makes the session cookie
`Secure` — this still works over plain `http://localhost` because browsers treat loopback
addresses as a secure context by spec, but it means logging in would **not** work if you ever
pointed this at a real non-localhost host without HTTPS in front of it. That's correct behavior
for real production, just worth knowing if `/auth/login` ever stops setting a cookie after a
deploy.

Open http://localhost:3000 and sign in with any demo account (password for all: `password123`):

| Role | Email | Notes |
|---|---|---|
| Student | student@campusmind.edu | CSE, Year 3, ~85% attendance |
| Student | priya@campusmind.edu | ECE, Year 2, ~75% attendance (borderline exam eligibility) |
| Student | arjun@campusmind.edu | CSE, Year 1, ~65% attendance (below exam eligibility) |
| Faculty | faculty@campusmind.edu | |
| Librarian | librarian@campusmind.edu | |
| Admin | admin@campusmind.edu | |

The three student accounts span different departments, years and attendance levels so you can
test personalization and eligibility-rule answers against more than one profile. All four roles
now have a working dashboard — admin can also browse into `/librarian/*`, `/faculty/*` and
`/student/*` for oversight without being redirected away.

Try asking the assistant things like:
- "What's my attendance in Operating Systems?"
- "What time is the library open and how do I borrow a book?"
- "Am I eligible for the merit scholarship?"
- "What's on my timetable today?"

Each answer is grounded in the retrieved knowledge-base excerpts and/or your own student record,
and cites its source document.

## Architecture notes

- **Database**: PostgreSQL + the `pgvector` extension, managed through Prisma. Since Prisma can't
  read/write `vector` columns natively, `backend/src/services/rag/vectorStore.ts` uses raw SQL
  for embedding inserts and cosine-similarity search (`<=>` operator).
- **RAG pipeline**: `backend/src/services/rag/` — extract (PDF via `extractText.ts`, or plain
  UTF-8 text) → chunk per page → embed (Voyage AI, one batched call per document) → store →
  retrieve, filtered by the requesting user's role and department. `POST /documents/search` exposes
  retrieval directly (embed query → pgvector search → return top-k chunks with source titles) for
  testing the pipeline without invoking the chat model at all — `POST /assistant/ask` is the only
  route that actually calls Groq.
- **Orchestration**: `backend/src/services/langgraph/assistantGraph.ts` implements the assistant as
  an explicit LangGraph (JS) graph, not a single prompt, so each step logs its own progress
  (`[assistant] ...` lines in the backend console) and is independently inspectable:
  1. `understand_question` — a JSON-mode Groq call classifies whether the question needs a
     knowledge-base lookup, the user's own personal data, or both.
  2. `retrieve_knowledge` — embeds the question and runs the pgvector similarity search, scoped to
     the user's department. **Conditional**: only runs if step 1 said it's needed.
  3. `fetch_student_context` — looks up the user's own attendance/timetable/library/exam records.
     **Conditional**: only runs if step 1 said it's needed (and resolves to `null` for non-student
     roles, since there's no profile to fetch).
  4. `generate_answer` — calls Groq with only whatever was actually retrieved/fetched; skips the
     LLM call entirely if nothing was available, rather than asking it to admit ignorance.
  5. `respond` — packages the final answer with its cited sources (derived from the retrieved
     chunks, no LLM call).

  Steps 2 and 3 are wired as a LangGraph conditional fan-out (`addConditionalEdges`) that can
  route to either, both (run in parallel, converging on `generate_answer` once both finish), or
  neither. This means a purely informational question (`"What time is the library open?"`) never
  touches the database for student records, and a purely personal one (`"What's my attendance?"`)
  never calls the embeddings API — each costs exactly one Groq call for classification plus one
  for generation, instead of always doing all the work up front. The tradeoff: classification can
  under-call a mixed question (e.g. an eligibility question needs both the user's attendance *and*
  the policy threshold) — the classifier prompt explicitly calls this pattern out and defaults to
  "prefer true when unsure" to mitigate it, but it's a probabilistic classification, not a
  guarantee.
- **Personalization**: `backend/src/services/studentContext.ts` pulls the asking student's own
  attendance, timetable, library status, upcoming exams (there's no dedicated Exam entity — this
  reads EXAM-category notices as a proxy) and recent notices, and blends it into the same prompt as
  the retrieved documents.
- **RBAC**: enforced server-side via `backend/src/middleware/rbac.ts` on every route, not just in
  the UI.
- **Auth**: the JWT lives only in an httpOnly, `sameSite=lax` cookie set by `POST /auth/login` —
  never in the response body or localStorage, so it's inaccessible to JS/XSS. The frontend sends
  `credentials: "include"` on every request instead of attaching an `Authorization` header; the
  Express API falls back to reading a `Bearer` header too, purely so curl/scripts stay easy to
  test with. `frontend/src/proxy.ts` (Next.js 16's renamed middleware convention) does a lightweight
  *unverified* decode of the cookie's `role` claim purely to pick which `/student|/faculty|/librarian|/admin`
  route to redirect to — it is not a security boundary. The real boundary is the Express API, which
  verifies the JWT signature on every request via `requireAuth`.
- **Digital library card QR**: the QR code encodes a short-lived signed JWT (`{type: "library_card",
  studentId, issuedAt}`, 2-minute expiry, same server secret as the session JWT but with its own
  `signLibraryCardToken`/`verifyLibraryCardToken` pair in `utils/jwt.ts` and a `type` discriminator
  so a regular session cookie can't be replayed as a card token) — never the student's raw library
  card ID or other personal data. `GET /library/card-token` (student-only) issues the token; the
  frontend renders the QR entirely client-side via the `qrcode` npm package
  (`student/library/page.tsx`) and automatically re-fetches a fresh token ~15s before the current
  one expires, so the QR on screen never goes stale while the page is open. `POST /library/checkin`
  (librarian/admin-only) verifies the token's signature and expiry before resolving it to a
  student and logging the visit (entry → exit toggle, duration computed on exit) — a forged or
  expired QR is rejected with a 401 rather than ever touching the database. `/librarian/scan` drives
  this with `html5-qrcode` for camera scanning, plus a manual token-entry fallback for when a
  camera isn't available; each check-in shows a toast with the student's name and entry/exit.
- **Book catalog**: `Book` holds metadata; availability is tracked per physical `BookCopy`
  (`AVAILABLE`/`ISSUED`/`LOST`/`DAMAGED`) rather than a cached counter on `Book`, so it can't drift
  out of sync — see `backend/src/routes/books.routes.ts`. Issuing picks any `AVAILABLE` copy
  transactionally; returning frees that specific copy. `BookReservation` is for when a book has
  **zero** available copies (`POST /books/:id/reserve` rejects if a copy is actually free) and is
  fulfilled manually by a librarian, not automatically, in this prototype.
- **Library analytics**: `GET /library/analytics` aggregates the full visit/issue history in JS
  (daily/weekly/monthly visitor trends, peak hours, most active students, most borrowed
  books/categories) rather than SQL `GROUP BY` — simpler and entirely adequate at this prototype's
  data volume. `/librarian/analytics` renders it with Recharts; every chart here is single-series
  (one metric each), so it uses one consistent indigo hue throughout rather than a categorical
  palette — there's no multi-series identity to disambiguate with color.
- **Notice → RAG ingestion**: `POST /notices` (`backend/src/routes/notices.routes.ts`) chunks and
  embeds every notice's title+body (plus an optional PDF/text attachment's content) into the same
  knowledge base `/documents/search` and the assistant use, via `ingestDocument`'s `extraPages`
  option. A notice with no attachment gets a small synthetic `.txt` file written to `uploads/` so
  `Document.filePath` stays uniform. Ingestion is best-effort — if embedding fails (e.g. a Voyage
  rate limit), the notice is still created; only the semantic-search inclusion is skipped, logged
  as a warning. There's no link back from `Notice` to the `Document` it produced, so deleting a
  notice does **not** clean up its ingested chunks — a known gap, not a bug (see below).
- **Timetable change tracking**: `TimetableChangeLog` records a human-readable diff (room/time/
  subject/faculty) whenever `backend/src/routes/timetable.routes.ts` creates, updates or deletes a
  `TimetableEntry`, and notifies every student in that cohort. `buildStudentContext` includes the
  full week's timetable (not just today) plus the last 14 days of changes for the student's own
  cohort, so the assistant can answer "what do I have Friday?" or "did my timetable change?" rather
  than only ever describing today's post-change state with no history.
- **Notifications**: `backend/src/services/notifications.ts` holds one function per trigger —
  `notifyNewNotice`, `notifyTimetableChange`, and `notifyReservationAvailable` fire inline from the
  event that causes them (notice posted, timetable edited, book returned); `checkBooksDueTomorrow`
  and `checkAttendanceThresholds` are periodic, run once on backend startup and every 30 minutes
  via `setInterval` in `index.ts`, and are also exposed as `npm run notifications:check` for
  on-demand testing. The periodic checks dedupe to once per user per type per day by checking for
  an existing notification of that type created today — so a student with two books due the same
  day only gets one `LIBRARY_DUE` notification that day, a known simplification. The attendance
  threshold (75%, matching the exam-eligibility rule used elsewhere) is a named constant
  (`ATTENDANCE_THRESHOLD_PERCENT`) in that same file.

## Known gaps / things to know

- No browser automation tool is available in this environment, so every UI piece in this repo
  (mobile sidebar drawer, dashboard layouts, QR camera scanner, Recharts analytics, notification
  bell dropdown, the faculty/admin dashboards) was verified via TypeScript compilation, production
  builds, server logs showing clean 200s with no SSR errors, curl-driven API/route-access checks,
  and tracing through component logic by hand — never by actually rendering a page and looking at
  it. The camera scanner in particular (requires real `getUserMedia` permission prompts) and every
  table/form layout have **not** been visually confirmed in a browser. Please check these on a real
  device before treating them as done.
- `npm audit` flags a few unresolved dev-toolchain vulnerabilities in Tailwind CSS v3's file
  watcher dependency chain (braces/chokidar ReDoS). These only affect the local build process, not
  anything served at runtime; fixing them means migrating to Tailwind v4's config format, which
  hasn't been done here. Separately, root `package.json` has a `"overrides": { "shell-quote":
  "^1.12.0" }` — `concurrently@10.0.5` (used by the root `start` script) pins a `shell-quote`
  version with a critical command-injection advisory; the override forces a patched version
  without needing to downgrade `concurrently` itself.
- Attendance is stored as individual present/absent records and the percentage is computed on
  read — there's no separate "attendance summary" table.
- Reserving a book and viewing the digital library card are both implemented as direct UI/API
  actions now. What's still not implemented is the *agentic* version — asking the AI assistant in
  chat to "reserve this book for me" and have it actually call the reservation endpoint. The
  LangGraph graph is structured so a tool-calling node could be added later without restructuring
  the rest of the pipeline, but no such node exists yet.
- The `POST /documents` ingestion endpoint accepts `.pdf`, `.txt` and `.md` files (admin or
  faculty only). PDFs are parsed per-page via `pdf-parse`/pdfjs so `DocumentChunk.pageNumber` is
  populated for citations; plain text/markdown has no real pagination, so its chunks carry
  `pageNumber: null`. It does not handle Word docs (`.docx`) — add a parser like `mammoth` in
  `services/rag/extractText.ts` if that's needed later.
- Chunk size (~500 tokens, ~18% overlap) is a word-count approximation (`services/rag/chunk.ts`),
  not a real tokenizer — there's no cheap way to match Voyage's exact tokenization, and this is
  close enough for chunk sizing at prototype scale.
- Reservations are never auto-fulfilled when a copy is returned — the student gets a
  `LIBRARY_AVAILABLE` notification, but a librarian still has to notice the pending reservation and
  manually issue the freed copy to that student rather than whoever asks first at the desk.
- Voyage AI's free tier (no payment method on file) is capped at **3 requests/minute**. Each chat
  question uses 1 embedding call, so normal one-at-a-time use is fine, but ingesting several
  documents back-to-back or rapid-fire testing will hit 429s. `db:ingest` paces itself with a 25s
  delay between documents for this reason.
- `POST /auth/register` only creates the `User` row plus the matching role profile (student/faculty
  need a department and, for students, year/semester/section/roll number/library card — see
  `backend/src/routes/auth.routes.ts` for the exact required fields). `/admin/users` has a UI form
  for this now, but changing an *existing* user's role isn't supported anywhere (`PATCH` only
  covers deleting a user and re-registering them correctly) — switching STUDENT↔FACULTY would need
  to migrate or discard their role-specific profile, which this prototype doesn't attempt.
- Migration folder names need a full timestamp prefix (`YYYYMMDDHHMMSS_name`) for Prisma to order
  them correctly — using a shared date-only prefix across migrations created the same day (as this
  repo did once) sorts them *alphabetically by suffix*, which silently reordered `init` after
  `add_book_copies` and broke shadow-database replay. Fixed by renaming the folders and updating
  `_prisma_migrations.migration_name` to match; keep using full timestamps for any new migration.
- Deleting a notice (`DELETE /notices/:id`, admin-only) does not delete the `Document`/
  `DocumentChunk` rows it was ingested into — there's no FK between `Notice` and `Document` by
  design (see the architecture note above), so a stale knowledge-base entry can outlive its notice.
  Clean it up manually (by title) if that matters for a given demo.
- **Fixed bug** (found during a full role-by-role walkthrough, not by inspection): several
  `DELETE`/`PATCH` handlers (`departments.routes.ts`, `admin.routes.ts` user delete,
  `books.routes.ts` book delete) used `.catch(() => null)` on the Prisma call and then
  unconditionally responded `{ok: true}` — so a delete blocked by a foreign-key constraint (e.g. a
  department with a faculty member still assigned to it, which the original guard only checked for
  *students*) silently failed while the API claimed success. Caught it when a test department I'd
  deleted earlier turned out to still exist. Fixed by checking for the dependent records up front
  (department deletion now also blocks on faculty, not just students; book deletion now also blocks
  on pending reservations, not just active issues) and by `try/catch`-ing the delete itself to
  report a real error instead of a false success if it fails for any other reason.
