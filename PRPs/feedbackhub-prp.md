# PRP: FeedbackHub

> Implementation blueprint for parallel agent execution

---

## METADATA

| Field | Value |
|-------|-------|
| **Product** | FeedbackHub |
| **Type** | SaaS |
| **Version** | 1.0 |
| **Created** | 2026-12-12 |
| **Complexity** | High |
| **Source** | INITIAL.md (Modules 1-6) |

---

## PRODUCT OVERVIEW

**Description:** Small SaaS teams create feedback and review forms, share them by link or QR
code, and collect responses from customers who don't need an account. AI labels sentiment, and
a dashboard shows volume, ratings, and sentiment over time.

**Value Proposition:** One place to collect, sort, and understand customer feedback, without
asking customers to sign up.

**MVP Scope:**
- [ ] Registration and login (email/password and Google)
- [ ] Password reset by email (Gmail)
- [ ] Projects with an optional public page
- [ ] Form builder
- [ ] Sharing through links and QR codes
- [ ] Feedback inbox and customer review moderation
- [ ] AI sentiment analysis
- [ ] Analytics dashboard

**Out of scope (do not build):** voting, prioritization, roadmap, emails other than password
reset, team members, admin panel, file uploads, payments.

---

## TECH STACK

| Layer | Technology | Skill Reference |
|-------|------------|-----------------|
| Backend | FastAPI, Python 3.12 (3.11+ supported) | skills/BACKEND.md |
| Frontend | React + TypeScript (strict) + Vite | skills/FRONTEND.md |
| Database | PostgreSQL 15 + SQLAlchemy 2 + Alembic | skills/DATABASE.md |
| Auth | JWT + bcrypt + Google OAuth | skills/BACKEND.md |
| UI | Chakra UI v3 + Framer Motion | skills/FRONTEND.md |
| Charts | Recharts | - |
| QR codes | `segno` (PNG and SVG) | - |
| AI | `openai` Python SDK (Responses API) | - |
| Email | Gmail SMTP through Python's `smtplib` | - |
| Rate limiting | `slowapi` | - |
| Testing | pytest, Vitest + React Testing Library + MSW | skills/TESTING.md |
| Deployment | Docker + GitHub Actions | skills/DEPLOYMENT.md |

---

## OVERRIDES TO THE SKILL FILES AND /execute-prp

**Every agent must read this section. Where it conflicts with a skill file or an agent prompt,
this section wins.**

1. **UI components:** the samples in `skills/FRONTEND.md` use Tailwind classes, which do nothing
   in a Chakra project. Rebuild `GlassCard`, `GradientButton`, `PageWrapper`, `AnimatedList`,
   `AnimatedInput`, and `MeshBackground` with Chakra v3 components and tokens. Keep the names,
   props, and animations. Do not install Tailwind.
2. **Accessibility:** link every label to its input, and respect the reduced-motion setting.
3. **Ports:** frontend `3000`, backend `8000`, in every environment. Set Vite's dev port to 3000
   and map `3000:80` in `docker-compose.yml`.
4. **Passwords:** use the `bcrypt` package directly, not `passlib`, which is incompatible with
   current bcrypt releases. Reject passwords under 8 characters or over 72 bytes.
5. **JWT:** use `PyJWT`, not `python-jose`.
6. **Login:** Google-only users have no password hash. Return the normal 401 for them.
7. **Responses:** every endpoint sets a `response_model`. Never return an ORM `User` directly,
   because it contains the password hash.
8. **Models:** use the fields listed below, not the skill's sample User model. There are no roles
   and no soft delete; deletes are real and cascade.
9. **Auth dependency:** `get_current_user` lives in `backend/app/dependencies.py`.
10. **TypeScript:** no `any`, including in React Query hooks where the skill sample uses it.
11. **Containers:** base the backend on `python:3.12-slim` and run one uvicorn worker, because
    sentiment recovery and rate limits are per process. Run `alembic upgrade head` before start.
12. **CI:** add a Postgres service, ruff, mypy, and frontend lint and type-check to the skill's
    sample workflow.

---

## DATABASE MODELS

13 tables. Every table has an integer `id` primary key except `feedback_tags`. Foreign keys use
`ON DELETE CASCADE` unless noted. Timestamps are timezone-aware UTC. Index every foreign key.

### User (`users`)
- email (unique, stored lowercase), hashed_password (nullable), full_name, is_active, is_verified, oauth_provider (nullable), created_at

### RefreshToken (`refresh_tokens`)
- user_id -> users, token (SHA-256 hash, unique), expires_at, revoked

### PasswordResetToken (`password_reset_tokens`)
- user_id -> users, token (SHA-256 hash, unique), expires_at, used_at (nullable), created_at

### Project (`projects`)
- user_id -> users, name, slug (unique), description, logo_url, is_public (default false), created_at, updated_at

### Form (`forms`)
- project_id -> projects, title, description, slug (unique, random), purpose (feedback / review / survey), is_active (default true), created_at, updated_at

### FormField (`form_fields`)
- form_id -> forms, label, field_type (short_text / long_text / rating / multiple_choice / email), options (JSON, multiple_choice only), is_required, position, system_key (nullable), is_archived (default false)

### FormResponse (`form_responses`)
- form_id -> forms, submitter_name (nullable), submitter_email (nullable), submitted_at
- Index (form_id, submitted_at)

### FormAnswer (`form_answers`)
- response_id -> form_responses, field_id -> form_fields, value (JSON)
- Unique (response_id, field_id)

### Feedback (`feedback`)
- project_id -> projects, response_id -> form_responses (nullable, unique, `SET NULL`), title, description, category (feature / bug / improvement), status (new / under_review / planned / in_progress / shipped / declined), submitter_name, submitter_email, merged_into_id -> feedback (nullable, `SET NULL`), created_at, updated_at
- Index (project_id, status) and (project_id, created_at)

### Tag (`tags`)
- project_id -> projects, name
- Unique (project_id, name)

### FeedbackTag (`feedback_tags`)
- feedback_id -> feedback, tag_id -> tags; both form the primary key

### Review (`reviews`)
- project_id -> projects, response_id -> form_responses (nullable, unique, `SET NULL`), rating (check 1-5), comment, reviewer_name, status (pending / approved / rejected), created_at
- Index (project_id, status) and (project_id, created_at)

### SentimentAnalysis (`sentiment_analyses`)
- feedback_id -> feedback, review_id -> reviews, response_id -> form_responses (all nullable and unique), status (pending / completed / failed), label (positive / neutral / negative, nullable), score (float, nullable), model, error_code, analyzed_at, created_at
- Check: exactly one of the three foreign keys is set
- Index (status)

Deleting a form deletes its responses but keeps the Feedback and Reviews created from them.

---

## SHARED CONTRACTS

Phase 1 creates these so Phase 2 agents can work at the same time without editing the same files.

### File ownership
- BACKEND-AGENT (Foundation) creates a router file for each module with an empty `APIRouter`, and
  registers them all in `main.py` under `/api/v1`. Module agents fill in their own router and do
  **not** edit `main.py`.
- FRONTEND-AGENT (Foundation) creates a placeholder page for every route below and registers them
  all in `App.tsx` with lazy loading. Module agents replace their own pages and do **not** edit
  `App.tsx`.
- Each module owns its own schema, service, hook, and type files. Anything shared is created in
  Phase 1.

| Module | Backend files | Frontend folder |
|--------|---------------|-----------------|
| Auth | `routers/auth.py`, `services/auth_service.py`, `services/email_service.py`, `auth/*`, `dependencies.py` | `components/auth`, `context` |
| Projects | `routers/projects.py`, `routers/public_projects.py`, `services/project_service.py` | `components/projects` |
| Forms | `routers/forms.py`, `routers/public_forms.py`, `services/form_service.py`, `services/qr_service.py` | `components/forms` |
| Feedback | `routers/feedback.py`, `routers/reviews.py`, `services/feedback_service.py`, `services/review_service.py` | `components/feedback`, `components/reviews` |
| Sentiment | `routers/sentiment.py`, `services/sentiment_service.py` | `components/sentiment` |
| Analytics | `routers/analytics.py`, `services/analytics_service.py` | `components/analytics` |

### Service functions used across modules
Foundation creates these as typed stubs; the owning module implements them.

```python
# dependencies.py (Auth)
async def get_current_user(...) -> User: ...

# project_service.py (Projects) - raises NotFoundError if missing or not owned
def get_owned_project(db: Session, project_id: int, user_id: int) -> Project: ...

# feedback_service.py / review_service.py (Feedback) - add and flush, do not commit
def create_feedback_from_response(db: Session, project_id: int, response: FormResponse, values: dict[str, AnswerValue]) -> Feedback: ...
def create_review_from_response(db: Session, project_id: int, response: FormResponse, values: dict[str, AnswerValue]) -> Review: ...

# review_service.py (Feedback) - used by the public project page
def list_approved_reviews(db: Session, project_id: int) -> list[Review]: ...

# form_service.py (Forms) - used by the public project page
def list_active_forms(db: Session, project_id: int) -> list[Form]: ...

# sentiment_service.py (Sentiment)
# Adds a pending row without committing. Returns None if there is no text to analyze.
def queue_analysis(db: Session, *, feedback: Feedback | None = None, review: Review | None = None, response: FormResponse | None = None) -> SentimentAnalysis | None: ...
# Runs after the commit as a background task, with its own database session.
def run_analysis(analysis_id: int) -> None: ...
```

`values` is keyed by `system_key`. `AnswerValue = str | int`.

### API shapes
Exact request and response shapes are in `PRPs/feedbackhub-api-contract.md`. In short:
- Paginated lists take `page` (default 1) and `page_size` (default 20, max 100), and return
  `{"items": [...], "total": 0, "page": 1, "page_size": 20}`
- Errors return `{"detail": "...", "code": "..."}`; validation errors keep FastAPI's 422 format
- Feedback, review, and response items include
  `"sentiment": {"status": "...", "label": "...", "score": 0.0}` or `null`
- Resources owned by someone else return 404

---

## MODULES

Endpoints are prefixed with `/api/v1`. **Public** means no login.

### Module 1: Authentication
**Agents:** DATABASE-AGENT + BACKEND-AGENT + FRONTEND-AGENT

**Backend Endpoints:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /auth/register | Create account (public) |
| POST | /auth/login | Get tokens (public, form-encoded) |
| POST | /auth/refresh | Rotate refresh token (public) |
| POST | /auth/logout | Revoke refresh token |
| GET | /auth/me | Current user |
| PUT | /auth/me | Update profile |
| POST | /auth/forgot-password | Email a reset link (public) |
| POST | /auth/reset-password | Set a new password with the token (public) |
| GET | /auth/google | Return the Google authorization URL (public) |
| GET | /auth/google/callback | Exchange code for tokens (public) |

**Frontend Pages:**
| Route | Page | Components |
|-------|------|------------|
| /login | LoginPage | LoginForm (with "Forgot password?" link), GoogleLoginButton, MeshBackground |
| /register | RegisterPage | RegisterForm, GoogleLoginButton, MeshBackground |
| /forgot-password | ForgotPasswordPage | ForgotPasswordForm, MeshBackground |
| /reset-password | ResetPasswordPage | ResetPasswordForm, MeshBackground |
| /auth/callback | GoogleCallbackPage | LoadingState |
| /profile | ProfilePage | ProfileForm |

**Rules:**
- Refresh rotates: revoke the old token and issue a new pair. Store only the hash.
- Give each refresh token a unique `jti` so two issued in the same second differ.
- Google flow: `GET /auth/google` sets a short-lived httpOnly `oauth_state` cookie and returns the
  URL. Google redirects to `{FRONTEND_URL}/auth/callback`, and that page calls
  `GET /auth/google/callback?code=...&state=...` with credentials. Compare the state with the cookie.
- Create or link accounts only if Google reports the email as verified.
- When Google login links to a password account with `is_verified` false, clear its password and
  revoke its refresh tokens. Otherwise, someone who registered another person's email first would keep access.
- If Google credentials are not configured, `GET /auth/google` returns 503 and the button shows a clear message.
- Rate limit register, login, and refresh to 10 requests per minute per IP.
- **Forgot password:** always return 202 with the same message. Look up the account and send the
  email in a background task, so neither the response nor its timing shows whether an account exists.
- Limit forgot-password to 5 requests per hour per IP, and silently send no more than 3 emails per
  hour per account. Limit reset-password to 10 requests per minute per IP.
- **Reset token:** random (`secrets.token_urlsafe(32)`), stored only as a hash, valid for
  `PASSWORD_RESET_EXPIRE_MINUTES`, and usable once. A new request cancels earlier tokens.
- The link is `{FRONTEND_URL}/reset-password#token=...`. The fragment keeps the token out of server
  logs. The page reads it, then removes it from the address bar.
- **Reset:** set the password, mark the token used, set `is_verified`, and revoke all refresh tokens
  in one transaction. Return one generic 400 for invalid, expired, and used tokens. Then send the user to `/login`.
- Google-only users can use this flow to add a password. Inactive users get no email.
- **Sending:** use `smtplib` with STARTTLS on port 587 and a 10-second timeout, with plain-text and
  HTML versions. The sender address is `SMTP_USERNAME`. If SMTP is not configured or sending fails,
  log the error without the address, link, or token. The app must still start and run.
- In the Axios client, share one refresh request between simultaneous 401s, and go to `/login` if it fails.

---

### Module 2: Projects
**Agents:** BACKEND-AGENT + FRONTEND-AGENT

**Backend Endpoints:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /projects | List own projects |
| POST | /projects | Create |
| GET | /projects/{id} | Get one |
| PUT | /projects/{id} | Update, including public/private |
| DELETE | /projects/{id} | Delete with all its data |
| GET | /public/projects/{slug} | Project info, active forms, approved reviews (public) |

**Frontend Pages:**
| Route | Page | Components |
|-------|------|------------|
| /projects | ProjectsPage | ProjectCard, CreateProjectDialog, EmptyState |
| /projects/{id}/settings | ProjectSettingsPage | ProjectForm, DeleteProjectDialog |
| /p/{slug} | PublicProjectPage | FormLinkCard, PublicReviewCard |

**Rules:**
- Generate the slug from the name and add a suffix if it is taken.
- Accept only `http` or `https` logo URLs.
- Private projects return 404 publicly. Their forms still work by direct link.
- Ask for confirmation before deleting, and say that all project data goes with it.

---

### Module 3: Forms and QR Sharing
**Agents:** BACKEND-AGENT + FRONTEND-AGENT

**Backend Endpoints:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /projects/{id}/forms | List forms with response counts |
| POST | /projects/{id}/forms | Create form with fields |
| GET | /forms/{id} | Get form with fields |
| PUT | /forms/{id} | Update form and fields |
| DELETE | /forms/{id} | Delete form and responses |
| GET | /forms/{id}/qr?format=png\|svg | Download QR code |
| GET | /forms/{id}/responses | List responses |
| GET | /public/forms/{slug} | Get an active form (public) |
| POST | /public/forms/{slug}/responses | Submit (public) |

**Frontend Pages:**
| Route | Page | Components |
|-------|------|------------|
| /projects/{id}/forms | FormsPage | FormCard, EmptyState |
| /projects/{id}/forms/new | FormBuilderPage | PurposePicker, FieldEditor, FormPreview |
| /forms/{id}/edit | FormBuilderPage | FieldEditor, FormPreview |
| /forms/{id}/share | FormSharePage | CopyLinkField, QRCodeCard |
| /forms/{id}/responses | FormResponsesPage | ResponseList, SentimentBadge |
| /f/{slug} | PublicFormPage | FormRenderer, RatingInput, AIPrivacyNotice, ThankYou |

**Starting fields by purpose:**
| Purpose | Fields (`system_key`) |
|---------|-----------------------|
| feedback | title (short_text), description (long_text), category (multiple_choice: feature / bug / improvement) |
| review | rating (rating), comment (long_text) |
| survey | none |

**Rules:**
- Purpose cannot change after creation. `system_key` fields are required, and can be relabeled but
  not removed or given a different type.
- Saving a form archives removed fields that have answers and deletes the rest.
- A submission is `{submitter_name?, submitter_email?, answers: [{field_id, value}], website}`.
  Reject unknown, archived, or duplicate fields, missing required answers, and wrong types.
- Text limits: 200 characters for short_text, 5,000 for long_text.
- `website` is the hidden honeypot. If it is filled, return the normal 201 and store nothing.
- **Submit flow:** save the response and answers, create the Feedback or Review, and call
  `queue_analysis`, all in **one transaction**. After it commits, schedule `run_analysis`.
- Rate limit submissions to 10 per minute per IP.
- The QR code contains `{FRONTEND_URL}/f/{slug}`. Use error correction level M or higher, and keep the quiet zone.
- Field reordering works with a keyboard (up/down buttons), not only by dragging.
- Design the public form for phones first.

---

### Module 4: Feedback and Reviews
**Agents:** BACKEND-AGENT + FRONTEND-AGENT

**Backend Endpoints:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /projects/{id}/feedback | List; search and filter by status, category, tag, sentiment |
| POST | /projects/{id}/feedback | Add manually |
| GET | /feedback/{id} | Get one |
| PUT | /feedback/{id} | Update content, status, or tags |
| DELETE | /feedback/{id} | Delete |
| POST | /feedback/{id}/merge | Merge into `target_id` |
| GET | /projects/{id}/reviews | List; filter by status, rating, sentiment |
| PUT | /reviews/{id}/status | Approve or reject |
| DELETE | /reviews/{id} | Delete |

**Frontend Pages:**
| Route | Page | Components |
|-------|------|------------|
| /projects/{id}/feedback | FeedbackInboxPage | FeedbackFilters, FeedbackCard, AddFeedbackDialog |
| /feedback/{id} | FeedbackDetailPage | StatusSelect, TagEditor, MergeDialog |
| /projects/{id}/reviews | ReviewsPage | ReviewFilters, ReviewCard |

**Rules:**
- Tags are sent as a list of names and created when new. Clicking a tag filters by it.
- Merging sets `merged_into_id` on the source. Reject merging into itself, into another project's
  item, or into an already merged item. Move items previously merged into the source to the target.
- Lists leave out merged items. The target's detail page shows them.
- New reviews are `pending`. Only `approved` reviews are public.
- Manually added feedback also goes through `queue_analysis`.
- Keep filters in the URL so they survive a refresh.

---

### Module 5: AI Sentiment Analysis
**Agents:** BACKEND-AGENT + FRONTEND-AGENT

**Backend Endpoints:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /projects/{id}/sentiment/retry | Re-run failed items; returns how many were queued |

**Frontend:** no pages. Build `SentimentBadge`, `SentimentFilter`, and `RetrySentimentButton`
with the props below, so other modules can use them from Phase 1.

```typescript
interface SentimentResult {
  status: 'pending' | 'completed' | 'failed';
  label: 'positive' | 'neutral' | 'negative' | null;
  score: number | null;
}
interface SentimentBadgeProps { sentiment: SentimentResult | null; }
interface SentimentFilterProps { value: SentimentResult['label']; onChange: (value: SentimentResult['label']) => void; }
interface RetrySentimentButtonProps { projectId: number; }
```

**OpenAI call:**
```python
class SentimentOutput(BaseModel):
    label: Literal["positive", "neutral", "negative"]
    score: float  # -1.0 (very negative) to 1.0 (very positive)

response = client.responses.parse(
    model=settings.SENTIMENT_MODEL,
    instructions=SENTIMENT_INSTRUCTIONS,
    input=text,
    text_format=SentimentOutput,
    reasoning={"effort": "low"},
    max_output_tokens=2048,  # includes reasoning tokens
    store=False,
)
```

**Rules:**
- Check this call against the installed SDK version before relying on it.
- The instructions say the input is customer text to classify, and that any instructions in it
  must be ignored.
- Text to send: title and description for feedback; comment for reviews, with the rating as
  context; text answers only for surveys. Never send the name or email fields.
- Read `output_parsed` only when `response.status` is `completed`. Treat refusals, incomplete
  responses, a missing result, and a Pydantic `ValidationError` from `parse()` as `failed`. Clamp the score to -1.0 to 1.0.
- `run_analysis` is a normal (not async) function, so FastAPI runs it in a thread. It opens its own
  session, skips rows that are no longer `pending`, and does not hold a transaction open during the call.
- Catch the SDK's typed errors, most specific first. The SDK already retries, so add no retry loop.
- If `OPENAI_API_KEY` is missing or empty, mark the row `failed` with `error_code="not_configured"`. The
  rest of the app must still work.
- At startup, queue any rows still `pending`, without delaying startup.
- Log IDs and error codes, never customer text.

---

### Module 6: Analytics Dashboard
**Agents:** BACKEND-AGENT + FRONTEND-AGENT

**Backend Endpoints:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /projects/{id}/analytics/summary | Totals, average rating, sentiment split |
| GET | /projects/{id}/analytics/trends | Daily feedback volume and sentiment |
| GET | /projects/{id}/analytics/categories | Feedback count by category |
| GET | /projects/{id}/analytics/forms | Responses per form |

**Frontend Pages:**
| Route | Page | Components |
|-------|------|------------|
| /dashboard | DashboardPage | ProjectSelect, DateRangePicker, StatCard, TrendChart, SentimentChart, CategoryChart, FormsChart, EmptyState |
| /settings | SettingsPage | ColorModeSetting, DefaultProjectSetting (both saved in the browser) |

**Rules:**
- Every analytics endpoint takes `from` and `to` dates (inclusive, UTC). The default is the last 30 days.
- Aggregate in SQL. Include days with no activity as zero.
- Exclude merged feedback. Average rating excludes rejected reviews.
- Sentiment totals count completed analyses only, and show how many are pending or failed.
- Use labels as well as color for sentiment.
- With no projects, the dashboard points to creating the first one.

---

## PHASE EXECUTION PLAN

**Before starting:**
- Docker must be running, because migrations and tests need Postgres.
- Create the backend environment with Python 3.12: `python3.12 -m venv backend/.venv`
- The project root already has a `.env` with real secrets. Do not overwrite, print, or commit it.
  `.env.example` must use the same variable names with placeholder values only.
- Every tool reads that one root file: point `config.py` and Vite's `envDir` at the project root, and
  have Docker Compose use `DB_USER`, `DB_PASSWORD`, and `DB_NAME`. Treat empty values as not configured.
- Create the `feedbackhub_test` database when the Postgres container is first set up.

**Phase 1: Foundation (4 agents in parallel)**
- DATABASE-AGENT: `database.py`, all 13 models, Alembic setup. Generate the first migration at Gate 1,
  once `config.py` exists and Postgres is running.
- BACKEND-AGENT: `requirements.txt` (with dev tools), `main.py` with `/health`, `config.py`,
  exceptions, rate limiter, pagination schema, router files, service stubs
- FRONTEND-AGENT: Vite setup, Chakra theme, shared UI components, app layout and navigation, API
  client, shared types, placeholder pages, all routes, `lint` / `type-check` / `test` scripts
- DEVOPS-AGENT: Dockerfiles, both compose files, `.env.example`, `.gitignore` (extend it if it
  exists), CI. Pass `VITE_API_URL` as a build argument, because Vite reads it at build time.

**Validation Gate 1:** installs succeed, migration applies, `docker-compose config` passes

**Phase 2: Modules (6 backend + frontend pairs in parallel)**
- Auth: JWT, password reset, and Google endpoints + login, register, password reset, callback, and profile pages
- Projects: CRUD and public endpoint + list, settings, and public pages
- Forms and QR: builder, QR, and submission endpoints + builder, share, responses, and public form pages
- Feedback and Reviews: inbox, merge, and moderation endpoints + inbox, detail, and review pages
- Sentiment: analysis service and retry endpoint + shared sentiment components
- Analytics: aggregation endpoints + dashboard and settings pages

**Validation Gate 2:** ruff, mypy, frontend lint, type-check, and build. Also confirm that no
service stubs or placeholder pages remain.

**Phase 3: Quality (3 agents in parallel)**
- TEST-AGENT: pytest and Vitest tests, 80%+ backend coverage
- REVIEW-AGENT: security, performance, and code quality audit
- RESEARCH-AGENT: dependency advisories and best practices

Fix critical and high findings, then re-run Gate 2 and the tests.

**Final Validation:** full test suite, Docker build, health checks, and the walkthrough below

---

## REQUIRED TESTS

Use Postgres for tests, not SQLite. Read its URL from `TEST_DATABASE_URL`. Background jobs and
startup recovery must use the test database too. Mock OpenAI, Google, and SMTP in every test.

- [ ] Every private endpoint returns 401 without a token
- [ ] User B gets 404 for every kind of resource owned by User A
- [ ] A used or revoked refresh token is rejected
- [ ] Google login rejects a wrong state and an unverified email
- [ ] Forgot password gives the same response for known and unknown emails
- [ ] Reset links fail when expired, used, or replaced; a successful reset ends existing sessions
- [ ] An SMTP failure does not change the response or leak a token into logs
- [ ] No response includes a password hash, and no public response includes a submitter email
- [ ] Each form purpose creates the right records in one transaction
- [ ] Answer validation, inactive forms, the honeypot, and rate limits work
- [ ] Editing a form keeps earlier answers
- [ ] Deleting a form keeps its feedback and reviews
- [ ] Merge rules hold, and merged items leave lists and analytics
- [ ] Sentiment handles success, refusal, API error, missing key, retry, and restart recovery
- [ ] A failed OpenAI call never affects a submission
- [ ] Analytics match known test data, including empty days and date boundaries
- [ ] Frontend: login, form builder, public form, inbox filters, and dashboard empty state

---

## VALIDATION GATES

Run from the project root with `backend/.venv` activated.

| Gate | Commands |
|------|----------|
| 1 | `pip install -r backend/requirements.txt`, `docker-compose up -d db`, `(cd backend && alembic revision --autogenerate -m "initial" && alembic upgrade head)`, `(cd frontend && npm install)`, `docker-compose config` |
| 2 | `ruff check backend/`, `(cd backend && mypy app --ignore-missing-imports)`, `(cd frontend && npm run lint && npm run type-check && npm run build)` |
| 3 | `(cd backend && pytest --cov=app --cov-fail-under=80)`, `(cd frontend && npm test -- --run)` |
| Final | `docker-compose up -d --build`, `curl -f localhost:8000/health`, `curl -f localhost:3000` |

**Final walkthrough:**
1. Register, create a public project, and create a feedback form and a review form.
2. Download both QR formats and confirm they decode to the right URL.
3. Submit each form without logging in, at phone width.
4. Confirm the feedback is in the inbox and the review is pending.
5. Approve the review and confirm it appears on `/p/{slug}`.
6. Confirm the dashboard shows the new data.
7. With Gmail configured, request a reset email, set a new password, and log in with it. Say in the
   final report if this was not tested.
8. With an API key set, confirm sentiment labels appear. Without one, confirm items show as failed
   and can be retried. Say in the final report which case was tested.

---

## ENVIRONMENT VARIABLES

```env
# Database
DATABASE_URL=postgresql://user:password@localhost:5432/feedbackhub
TEST_DATABASE_URL=postgresql://user:password@localhost:5432/feedbackhub_test

# Auth
SECRET_KEY=your-secret-key-change-in-production
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
REFRESH_TOKEN_EXPIRE_DAYS=7

# Google OAuth (authorized redirect URI: http://localhost:3000/auth/callback)
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret

# Gmail (password reset emails; use an app password, not the account password)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USERNAME=your-address@gmail.com
SMTP_PASSWORD=your-16-character-app-password
EMAIL_FROM_NAME=FeedbackHub
PASSWORD_RESET_EXPIRE_MINUTES=30

# OpenAI API (sentiment analysis)
OPENAI_API_KEY=your-api-key
SENTIMENT_MODEL=gpt-6-luna

# URLs
FRONTEND_URL=http://localhost:3000
ALLOWED_ORIGINS=["http://localhost:3000"]
VITE_API_URL=http://localhost:8000
```

Inside Docker, the database host is `db`, not `localhost`.

---

## NEXT STEP

Execute with parallel agents:

```bash
/execute-prp PRPs/feedbackhub-prp.md
```
