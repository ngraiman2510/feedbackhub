<div align="center">

# 💬 FeedbackHub

### Collect, understand, and prioritize customer feedback, built for small SaaS teams.

Share a form by link or QR code. Customers answer without an account.<br>
AI labels the sentiment. Your dashboard shows what matters.

<br>

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.168+-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Chakra UI](https://img.shields.io/badge/Chakra_UI-v3-319795?logo=chakraui&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)
![OpenAI](https://img.shields.io/badge/AI-OpenAI_gpt--6--luna-412991?logo=openai&logoColor=white)

![Backend tests](https://img.shields.io/badge/backend_tests-324_passing-brightgreen)
![Backend coverage](https://img.shields.io/badge/backend_coverage-99%25-brightgreen)
![Frontend tests](https://img.shields.io/badge/frontend_tests-134_passing-brightgreen)
![Frontend coverage](https://img.shields.io/badge/frontend_coverage-87%25-green)

[Features](#-features) ·
[How it works](#-how-it-works) ·
[Tech stack](#-tech-stack) ·
[Quick start](#-quick-start) ·
[Configuration](#%EF%B8%8F-configuration) ·
[API](#-api-at-a-glance) ·
[Deploy](#-deploying-to-production) ·
[Roadmap](#%EF%B8%8F-roadmap)

</div>

---

## ✨ Features

<table>
<tr>
<td width="33%" valign="top">

### 📝 Form builder
Feedback, review, and survey forms with short text, long text, star rating, multiple choice, and email questions. Reorder by keyboard, preview live.

</td>
<td width="33%" valign="top">

### 📱 QR and link sharing
Every form gets a public link and a printable QR code (PNG and SVG). The public form is designed for phones first.

</td>
<td width="33%" valign="top">

### ⭐ Reviews
Collect star ratings and comments. Approve the good ones to show them on your public project page.

</td>
</tr>
<tr>
<td valign="top">

### 🤖 AI sentiment
Every submission is labeled positive, neutral, or negative with a score, in the background. Names and emails are never sent to the AI.

</td>
<td valign="top">

### 📥 Feedback inbox
Search, filter by status, category, tag, and sentiment, merge duplicates, and track items from *new* to *shipped*.

</td>
<td valign="top">

### 📊 Analytics dashboard
Feedback volume, sentiment over time, categories, average rating, and responses per form, for any date range.

</td>
</tr>
<tr>
<td valign="top">

### 🔐 Accounts
Email and password or Google sign-in, plus password reset by email (Gmail).

</td>
<td valign="top">

### 🛡️ Secure by default
Owner-only data, rate limits, spam honeypot, hashed tokens, security headers, and no customer text in logs.

</td>
<td valign="top">

### 🌗 Polished UI
Light and dark mode, accessible components, keyboard support, and reduced-motion support.

</td>
</tr>
</table>

---

## 🔄 How it works

```mermaid
flowchart LR
    A([👤 Customer]) -->|scans QR or opens link| B[📱 Public form<br/>/f/:slug]
    B -->|submits, no account| C{{⚙️ FastAPI}}
    C -->|one transaction| D[(🐘 PostgreSQL)]
    C -.->|after commit,<br/>in background| E[🤖 OpenAI<br/>sentiment]
    E -.->|label + score| D
    D --> F[📥 Inbox]
    D --> G[⭐ Reviews<br/>approve / reject]
    D --> H[📊 Dashboard]
    G -->|approved only| I[🌐 Public project page<br/>/p/:slug]
    T([🧑‍💼 Your team]) --> F & G & H

    style C fill:#009688,color:#fff
    style E fill:#412991,color:#fff
    style D fill:#4169E1,color:#fff
```

| Form purpose | What each response creates | Where it appears |
|---|---|---|
| 💡 **Feedback** | A feedback item (title, description, category) | Feedback inbox |
| ⭐ **Review** | A review (1–5 stars, comment), waiting for approval | Reviews page, then the public page when approved |
| 📋 **Survey** | The response itself | The form's responses page |

<details>
<summary><b>🔁 Feedback lifecycle</b></summary>

```mermaid
stateDiagram-v2
    direction LR
    [*] --> new: submitted
    new --> under_review
    under_review --> planned
    planned --> in_progress
    in_progress --> shipped
    new --> declined
    under_review --> declined
    shipped --> [*]
    declined --> [*]
```

Any item can also be **merged** into another. Merged items leave the inbox and the analytics, and are listed on the item they were merged into.

</details>

<details>
<summary><b>🤖 Sentiment pipeline</b></summary>

```mermaid
sequenceDiagram
    autonumber
    participant C as Customer
    participant API as FastAPI
    participant DB as PostgreSQL
    participant W as Sentiment worker
    participant AI as OpenAI

    C->>API: POST /public/forms/{slug}/responses
    API->>DB: save response + feedback/review + pending analysis (1 transaction)
    API-->>C: 201 Thank you (fast, no AI wait)
    API->>W: queue analysis id
    W->>DB: load text only (no name, no email)
    W->>AI: classify (structured output, store=false)
    AI-->>W: { label, score }
    W->>DB: save completed, or failed with an error code
    Note over W,DB: Failed items can be retried.<br/>Pending items resume after a restart.
```

</details>

---

## 🧱 Tech stack

```mermaid
flowchart TB
    subgraph Browser["🖥️ Browser"]
        R["React 19 + TypeScript<br/>Chakra UI v3 · Framer Motion<br/>React Query · React Router · Recharts"]
    end
    subgraph Front["🐳 frontend container"]
        N["nginx<br/>static files + security headers"]
    end
    subgraph Back["🐳 backend container"]
        F["FastAPI + Uvicorn<br/>SQLAlchemy 2 · Pydantic 2<br/>PyJWT · bcrypt · slowapi · segno"]
    end
    subgraph Data["🐳 db container"]
        P[("PostgreSQL 15")]
    end
    G["🔑 Google OAuth"]
    M["✉️ Gmail SMTP"]
    O["🤖 OpenAI API"]

    R --> N
    R -->|REST /api/v1| F
    F --> P
    F --> G
    F --> M
    F --> O
```

| Layer | Technology | Why |
|---|---|---|
| 🐍 **Backend** | FastAPI, Python 3.12, Uvicorn | Fast, typed, automatic OpenAPI docs |
| 🗄️ **Database** | PostgreSQL 15, SQLAlchemy 2, Alembic | Reliable data, versioned migrations |
| ⚛️ **Frontend** | React 19, TypeScript (strict), Vite 8 | Fast builds, no `any` types |
| 🎨 **UI** | Chakra UI v3, Framer Motion | Accessible components, light and dark mode |
| 🔄 **Data fetching** | TanStack React Query, Axios | Caching, automatic token refresh |
| 📈 **Charts** | Recharts | Loaded only on the dashboard |
| 🔐 **Auth** | PyJWT, bcrypt, Google OAuth 2.0 | Short-lived access tokens, rotating refresh tokens |
| 🤖 **AI** | OpenAI Responses API (`gpt-6-luna`) | Cheap, fast structured sentiment |
| ✉️ **Email** | Gmail SMTP (`smtplib`) | Password reset emails |
| 📱 **QR codes** | segno | PNG and SVG, generated on request |
| 🚦 **Rate limiting** | slowapi | Login, signup, reset, and public form limits |
| 🧪 **Testing** | pytest, Vitest, Testing Library, MSW | 458 tests in total |
| 🚀 **DevOps** | Docker Compose, GitHub Actions | One command to run, CI on every push |

<details>
<summary><b>🗃️ Data model (13 tables)</b></summary>

```mermaid
erDiagram
    USER ||--o{ PROJECT : owns
    USER ||--o{ REFRESH_TOKEN : has
    USER ||--o{ PASSWORD_RESET_TOKEN : has
    PROJECT ||--o{ FORM : has
    PROJECT ||--o{ FEEDBACK : has
    PROJECT ||--o{ REVIEW : has
    PROJECT ||--o{ TAG : has
    FORM ||--o{ FORM_FIELD : has
    FORM ||--o{ FORM_RESPONSE : receives
    FORM_RESPONSE ||--o{ FORM_ANSWER : contains
    FORM_FIELD ||--o{ FORM_ANSWER : answers
    FORM_RESPONSE |o--o| FEEDBACK : creates
    FORM_RESPONSE |o--o| REVIEW : creates
    FEEDBACK }o--o{ TAG : "tagged (feedback_tags)"
    FEEDBACK |o--o{ FEEDBACK : "merged into"
    FEEDBACK |o--o| SENTIMENT_ANALYSIS : analyzed
    REVIEW |o--o| SENTIMENT_ANALYSIS : analyzed
    FORM_RESPONSE |o--o| SENTIMENT_ANALYSIS : analyzed
```

Deleting a form keeps the feedback and reviews it created. Deleting a project deletes everything in it.

</details>

---

## 🚀 Quick start

> **You need:** Docker Desktop. For local development without Docker: Python 3.12 and Node 22.22+ (26 recommended).

```bash
# 1. Get the code
git clone https://github.com/ngraiman2510/feedbackhub.git
cd feedbackhub

# 2. Create your settings (then fill in the values, see Configuration below)
cp .env.example .env

# 3. Start everything
docker-compose up -d --build
```

| Open | URL |
|---|---|
| 🖥️ App | http://localhost:3000 |
| ⚙️ API | http://localhost:8000 |
| 📚 Interactive API docs | http://localhost:8000/docs |
| ❤️ Health check | http://localhost:8000/health |

Migrations run automatically when the backend starts.

<details>
<summary><b>🛠️ Local development (hot reload)</b></summary>

**With Docker** (source mounted, backend and Vite reload on save):

```bash
docker-compose -f docker-compose.dev.yml up
```

**Without Docker** (start only the database in Docker):

```bash
docker-compose up -d db

# Backend: http://localhost:8000
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload

# Frontend: http://localhost:3000 (in another terminal)
cd frontend
npm install
npm run dev
```

Stop one setup before starting the other: they share ports and the database volume.

</details>

---

## ⚙️ Configuration

All settings live in one `.env` file in the project root (ignored by git). Empty optional values switch that feature off; the rest of the app keeps working.

| Feature | Needed settings | Without them |
|---|---|---|
| 🧩 **Core app** | `SECRET_KEY`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DATABASE_URL` | The app won't start |
| 🔑 **Google sign-in** | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | The Google button explains it isn't set up |
| ✉️ **Password reset** | `SMTP_USERNAME`, `SMTP_PASSWORD` | Reset emails aren't sent |
| 🤖 **AI sentiment** | `OPENAI_API_KEY`, `SENTIMENT_MODEL` | Items show "AI check failed" and can be retried later |

<details>
<summary><b>📋 All environment variables</b></summary>

| Variable | Example | Notes |
|---|---|---|
| `DB_USER` / `DB_PASSWORD` / `DB_NAME` | `feedbackhub` | Used by Docker Compose. Avoid `@ / # %` in the password |
| `DATABASE_URL` | `postgresql://user:pass@localhost:5432/feedbackhub` | Docker replaces the host with `db` |
| `TEST_DATABASE_URL` | `…/feedbackhub_test` | Used only by the test suite |
| `SECRET_KEY` | 48+ random characters | Required. The app refuses placeholders and keys under 32 characters |
| `ALGORITHM` | `HS256` | |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `30` | |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `7` | |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | | Redirect URI: `{FRONTEND_URL}/auth/callback` |
| `SMTP_HOST` / `SMTP_PORT` | `smtp.gmail.com` / `587` | STARTTLS |
| `SMTP_USERNAME` / `SMTP_PASSWORD` | your Gmail / app password | [Create an app password](https://myaccount.google.com/apppasswords) (needs 2-Step Verification) |
| `EMAIL_FROM_NAME` | `FeedbackHub` | |
| `PASSWORD_RESET_EXPIRE_MINUTES` | `30` | |
| `OPENAI_API_KEY` | | [Create a key](https://platform.openai.com/api-keys) |
| `SENTIMENT_MODEL` | `gpt-6-luna` | Any OpenAI model with structured outputs |
| `FRONTEND_URL` | `http://localhost:3000` | Used in links, QR codes, and the Google redirect |
| `ALLOWED_ORIGINS` | `["http://localhost:3000"]` | CORS. Exact origins only, never `*` |
| `VITE_API_URL` | `http://localhost:8000` | Built into the frontend. **Never put a secret in a `VITE_` variable** |
| `FORWARDED_ALLOW_IPS` | `127.0.0.1` | Production: your reverse proxy's IP, so rate limits see real visitors |

Generate a secret key:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(48))"
```

</details>

---

## 🔌 API at a glance

**39 endpoints** under `/api/v1`. Full, interactive docs at [`/docs`](http://localhost:8000/docs). Exact shapes: [`PRPs/feedbackhub-api-contract.md`](PRPs/feedbackhub-api-contract.md).

| Area | Endpoints | Highlights |
|---|:---:|---|
| 🔐 Auth | 10 | register, login, refresh, logout, profile, forgot/reset password, Google |
| 📁 Projects | 6 | CRUD, public project page |
| 📝 Forms + QR | 9 | builder, QR (PNG/SVG), responses, public form and submit |
| 📥 Feedback + reviews | 9 | filters, tags, merge, moderation |
| 🤖 Sentiment | 1 | retry failed analyses |
| 📊 Analytics | 4 | summary, trends, categories, forms |

<details>
<summary><b>📜 Full endpoint list</b></summary>

| Method | Endpoint | Auth |
|---|---|:---:|
| `POST` | `/auth/register` · `/auth/login` · `/auth/refresh` | 🌐 |
| `POST` | `/auth/forgot-password` · `/auth/reset-password` | 🌐 |
| `GET` | `/auth/google` · `/auth/google/callback` | 🌐 |
| `POST` | `/auth/logout` | 🔒 |
| `GET` `PUT` | `/auth/me` | 🔒 |
| `GET` `POST` | `/projects` | 🔒 |
| `GET` `PUT` `DELETE` | `/projects/{id}` | 🔒 |
| `GET` | `/public/projects/{slug}` | 🌐 |
| `GET` `POST` | `/projects/{id}/forms` | 🔒 |
| `GET` `PUT` `DELETE` | `/forms/{id}` | 🔒 |
| `GET` | `/forms/{id}/qr?format=png\|svg` · `/forms/{id}/responses` | 🔒 |
| `GET` | `/public/forms/{slug}` | 🌐 |
| `POST` | `/public/forms/{slug}/responses` | 🌐 |
| `GET` `POST` | `/projects/{id}/feedback` | 🔒 |
| `GET` `PUT` `DELETE` | `/feedback/{id}` | 🔒 |
| `POST` | `/feedback/{id}/merge` | 🔒 |
| `GET` | `/projects/{id}/reviews` | 🔒 |
| `PUT` | `/reviews/{id}/status` | 🔒 |
| `DELETE` | `/reviews/{id}` | 🔒 |
| `POST` | `/projects/{id}/sentiment/retry` | 🔒 |
| `GET` | `/projects/{id}/analytics/summary` · `trends` · `categories` · `forms` | 🔒 |

🌐 public · 🔒 needs a login. Other users' resources always return `404`.

</details>

---

## 🧪 Testing and quality

| Suite | Tests | Coverage | Time |
|---|:---:|:---:|:---:|
| 🐍 Backend (pytest, real PostgreSQL) | **324** | **99%** | ~20 s |
| ⚛️ Frontend (Vitest + Testing Library + MSW) | **134** | **87%** | ~6 s |

```bash
# Backend (uses the feedbackhub_test database; OpenAI, Google, and SMTP are mocked)
cd backend && pytest --cov=app --cov-fail-under=80

# Frontend
cd frontend && npm test -- --run && npm run test:coverage

# Lint and types
ruff check backend/ && (cd backend && mypy app --ignore-missing-imports)
cd frontend && npm run lint && npm run type-check
```

**CI** (`.github/workflows/ci.yml`) runs all of this on every push and pull request, then builds the Docker images.

---

## 🛡️ Security and privacy

<details>
<summary><b>What's built in</b></summary>

| Area | Protection |
|---|---|
| 🔑 Passwords | bcrypt, 8–72 bytes, same response time for unknown accounts |
| 🎟️ Tokens | 30-minute access tokens; refresh tokens rotate, are stored hashed, and are revoked on password reset |
| 🔁 Password reset | Single-use 30-minute links, token kept out of server logs, same answer for unknown emails |
| 🌐 Google | State parameter checked in constant time; accounts linked only for verified emails |
| 🚧 Access control | Every private endpoint scoped to the owner; others get `404` |
| 🚦 Abuse | Rate limits on auth and public forms, hidden honeypot field, 1 MB request limit |
| 🤖 AI privacy | Only the text is sent (never names or emails); `store=false`; customer text sent as data, never as instructions |
| 📜 Logs | IDs and error codes only, never customer text, tokens, or emails |
| 🧱 Headers | Content-Security-Policy, X-Frame-Options, nosniff, Referrer-Policy |
| 🐳 Containers | Non-root backend user, ports bound to localhost, no secrets in images |

</details>

---

## 🌍 Deploying to production

- [ ] Use a **new** `SECRET_KEY` and database password (not your local ones)
- [ ] Set `FRONTEND_URL`, `ALLOWED_ORIGINS`, and `VITE_API_URL` to your HTTPS addresses
- [ ] Host the app and API on the same site (e.g. `app.example.com` + `api.example.com`) so Google sign-in's cookie works
- [ ] Put a reverse proxy with HTTPS in front, set `FORWARDED_ALLOW_IPS` to it, and limit request bodies (`client_max_body_size 1m`)
- [ ] Narrow `connect-src` in `frontend/nginx.conf` to your API origin, and add HSTS at the proxy
- [ ] Google Cloud: add `https://<your-domain>/auth/callback` and publish the OAuth consent screen
- [ ] OpenAI: set a monthly spend limit
- [ ] Keep one backend worker (sentiment queue and rate limits are per process)
- [ ] Back up the PostgreSQL volume

<details>
<summary><b>🧯 Troubleshooting</b></summary>

| Problem | Fix |
|---|---|
| `toomanyrequests` when building images | Docker Hub's pull limit. Run `docker login`, or pull from the mirror: `docker pull public.ecr.aws/docker/library/postgres:15-alpine` then `docker tag … postgres:15-alpine` (same for `python:3.12-slim`, `node:26-alpine`, `nginx:stable-alpine`) |
| Google says `redirect_uri_mismatch` | Add exactly `{FRONTEND_URL}/auth/callback` under **Authorized redirect URIs** |
| Reset emails don't arrive | Use a Gmail **app password**, not your normal password. Changing your Google password revokes app passwords |
| Sentiment shows "AI check failed" | Check `OPENAI_API_KEY`, then press **Retry** in the inbox |
| Backend won't start: `SECRET_KEY` | Use a random value of 32+ characters |
| Test database missing | It's created only on a fresh volume: `docker-compose exec db createdb -U <DB_USER> feedbackhub_test` |

</details>

---

## 📂 Project structure

<details>
<summary><b>Show the tree</b></summary>

```
feedbackhub/
├── backend/
│   ├── app/
│   │   ├── main.py            # App, middleware, routers
│   │   ├── config.py          # Settings from .env
│   │   ├── database.py        # Engine and sessions
│   │   ├── models/            # 13 tables
│   │   ├── schemas/           # Request and response shapes
│   │   ├── routers/           # 39 endpoints
│   │   ├── services/          # Business logic, sentiment, email, QR
│   │   └── auth/              # JWT, passwords, Google
│   ├── alembic/               # Migrations
│   └── tests/                 # 324 tests
├── frontend/
│   ├── src/
│   │   ├── pages/             # 20 routes
│   │   ├── components/        # UI kit and module components
│   │   ├── hooks/ services/   # React Query hooks and API calls
│   │   ├── context/ theme/    # Auth, color mode, Chakra theme
│   │   └── __tests__/         # 134 tests
│   └── nginx.conf
├── docker/                    # Database init (creates the test database)
├── docker-compose.yml         # Production-style stack
├── docker-compose.dev.yml     # Hot-reload stack
├── .github/workflows/ci.yml
├── PRPs/                      # Build blueprint and API contract
├── INITIAL.md · CLAUDE.md     # Product definition and coding rules
├── agents/ · skills/          # AI agent definitions and code patterns
└── .env.example
```

</details>

---

## 🤖 Built with AI agents

FeedbackHub was generated from this repo's **MicroSaaS template** with Claude Code: a product definition (`INITIAL.md`) became a blueprint (`PRPs/feedbackhub-prp.md`), which 19 specialized agents built in three phases.

```mermaid
flowchart LR
    I[📄 INITIAL.md] -->|/generate-prp| P[🗺️ PRP blueprint]
    P -->|/execute-prp| A

    subgraph A["Phase 1 · Foundation (4 parallel)"]
        direction TB
        a1[Database] ~~~ a2[Backend] ~~~ a3[Frontend] ~~~ a4[DevOps]
    end
    subgraph B["Phase 2 · Modules (12 parallel)"]
        direction TB
        b1[Auth] ~~~ b2[Projects] ~~~ b3[Forms + QR]
        b4[Feedback] ~~~ b5[Sentiment] ~~~ b6[Analytics]
    end
    subgraph C["Phase 3 · Quality (3 parallel)"]
        direction TB
        c1[Tests] ~~~ c2[Security review] ~~~ c3[Research]
    end
    A -->|Gate 1| B -->|Gate 2| C -->|Final check| D[🚀 FeedbackHub]
```

| Command | What it does |
|---|---|
| `/setup-project` | Interactive wizard that writes `INITIAL.md` and `CLAUDE.md` |
| `/generate-prp INITIAL.md` | Creates the implementation blueprint |
| `/execute-prp PRPs/<name>-prp.md` | Builds the app with parallel agents |

---

## 🗺️ Roadmap

**MVP (done)**
- [x] Accounts: email/password, Google, password reset
- [x] Projects with public pages
- [x] Form builder with QR sharing
- [x] Feedback inbox and review moderation
- [x] AI sentiment analysis
- [x] Analytics dashboard

**Next**
- [ ] Voting and prioritization (impact × effort scoring)
- [ ] Public roadmap (Planned / In progress / Shipped)
- [ ] Team members and roles
- [ ] Email notifications for new feedback
- [ ] Find, export, or delete one submitter's data (GDPR requests)
- [ ] Per-form submission caps and optional CAPTCHA
- [ ] Upgrade to PostgreSQL 17+

---

<div align="center">

Made with ☕, FastAPI, React, and a team of AI agents.

</div>
