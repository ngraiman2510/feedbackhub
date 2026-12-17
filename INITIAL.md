# INITIAL.md - FeedbackHub Product Definition

> FeedbackHub collects and prioritizes customer feedback for small SaaS teams.

---

## PRODUCT

### Name
FeedbackHub

### Description
Teams create feedback and review forms, share them by link or QR code, and collect
responses from customers who don't need an account. AI labels the sentiment of each
submission, and an analytics dashboard shows volume, ratings, and sentiment over time.
After launch, voting, prioritization, and a public roadmap help teams decide what to build.

### Target User
Small SaaS teams

### Type
- [x] SaaS (Software as a Service)

---

## TECH STACK

### Backend
- [x] FastAPI + Python 3.11+

### Frontend
- [x] React + Vite + TypeScript

### Database
- [x] PostgreSQL + SQLAlchemy

### Authentication
- [x] Email/Password + Google OAuth (JWT)

### UI Framework
- [x] Chakra UI

### AI
- [x] OpenAI API through the official `openai` Python SDK (sentiment analysis)

### Email
- [x] Gmail SMTP (password reset emails only)

### Payments
- [ ] None (no payments needed)

---

## MODULES

All API endpoints below are prefixed with `/api/v1`.
Endpoints under `/public` need no login. All others require a valid access token
(except register, login, refresh, password reset, and the Google OAuth endpoints).

### Module 1: Authentication (Required, MVP)

**Description:** User authentication and authorization

**Models:**
- User: id, email (unique), hashed_password (nullable for Google-only users), full_name, is_active, is_verified, oauth_provider, created_at
- RefreshToken: id, user_id (FK), token (stored hashed), expires_at, revoked
- PasswordResetToken: id, user_id (FK), token (stored hashed), expires_at, used_at, created_at

**API Endpoints:**
- POST /auth/register - Create new account
- POST /auth/login - Login with email/password
- POST /auth/refresh - Refresh access token
- POST /auth/logout - Revoke refresh token
- GET /auth/me - Get current user profile
- PUT /auth/me - Update profile
- POST /auth/forgot-password - Email a password reset link
- POST /auth/reset-password - Set a new password using the link's token
- GET /auth/google - Start Google OAuth flow
- GET /auth/google/callback - Handle Google OAuth callback

**Frontend Pages:**
- /login - Login page
- /register - Registration page
- /forgot-password - Request a reset link
- /reset-password - Choose a new password
- /auth/callback - Google OAuth return page
- /profile - User profile page (protected)

**Note:** Password reset is the only email the MVP sends. It goes through Gmail SMTP.

---

### Module 2: Projects (MVP)

**Description:** One space per product. Each project has a single owner and an optional public page.

**Models:**
- Project: id, user_id (FK), name, slug (unique), description, logo_url, is_public, created_at, updated_at

**API Endpoints:**
- GET /projects - List the current user's projects
- POST /projects - Create project
- GET /projects/{id} - Get project
- PUT /projects/{id} - Update project, including public/private
- DELETE /projects/{id} - Delete project and its data
- GET /public/projects/{slug} - Public project info, active forms, and approved reviews

**Frontend Pages:**
- /projects - Project list with create dialog
- /projects/{id}/settings - Project settings
- /p/{slug} - Public project page

---

### Module 3: Forms and QR Sharing (MVP)

**Description:** Build forms, share them by link or QR code, and view responses.

**Models:**
- Form: id, project_id (FK), title, description, slug (unique), purpose (feedback / review / survey), is_active, created_at, updated_at
- FormField: id, form_id (FK), label, field_type (short_text / long_text / rating / multiple_choice / email), options (JSON), is_required, position, system_key (nullable), is_archived
- FormResponse: id, form_id (FK), submitter_name, submitter_email, submitted_at
- FormAnswer: id, response_id (FK), field_id (FK), value (JSON)

**How responses flow:**
- `feedback` form: each response creates one Feedback item
- `review` form: each response creates one Review, pending approval
- `survey` form: the response is stored on its own
- Feedback and review forms start with required fields marked by `system_key`
  (title, description, category / rating, comment). Owners can relabel these but not remove them.

**API Endpoints:**
- GET /projects/{id}/forms - List forms
- POST /projects/{id}/forms - Create form with fields
- GET /forms/{id} - Get form with fields
- PUT /forms/{id} - Update form and fields
- DELETE /forms/{id} - Delete form
- GET /forms/{id}/qr?format=png|svg - Download QR code for the public form URL
- GET /forms/{id}/responses - List responses (paginated)
- GET /public/forms/{slug} - Get an active form
- POST /public/forms/{slug}/responses - Submit a response (rate limited)

**Frontend Pages:**
- /projects/{id}/forms - Form list
- /projects/{id}/forms/new - Form builder
- /forms/{id}/edit - Edit form
- /forms/{id}/share - Public link and QR code download
- /forms/{id}/responses - Response list
- /f/{slug} - Public form, mobile-first because most QR visitors use phones

---

### Module 4: Feedback and Reviews (MVP)

**Description:** Inbox for feedback items, plus moderation of customer reviews.

**Models:**
- Feedback: id, project_id (FK), response_id (FK, nullable), title, description, category (feature / bug / improvement), status (new / under_review / planned / in_progress / shipped / declined), submitter_name, submitter_email, merged_into_id (FK, nullable), created_at, updated_at
- Tag: id, project_id (FK), name (unique per project)
- FeedbackTag: feedback_id (FK), tag_id (FK)
- Review: id, project_id (FK), response_id (FK, nullable), rating (1-5), comment, reviewer_name, status (pending / approved / rejected), created_at

**API Endpoints:**
- GET /projects/{id}/feedback - List with search and filters (status, category, tag, sentiment)
- POST /projects/{id}/feedback - Add feedback manually
- GET /feedback/{id} - Get feedback item
- PUT /feedback/{id} - Update content, status, or tags
- DELETE /feedback/{id} - Delete feedback item
- POST /feedback/{id}/merge - Merge into another item in the same project
- GET /projects/{id}/reviews - List reviews (filter by status, rating, sentiment)
- PUT /reviews/{id}/status - Approve or reject
- DELETE /reviews/{id} - Delete review

**Frontend Pages:**
- /projects/{id}/feedback - Feedback inbox
- /feedback/{id} - Feedback detail
- /projects/{id}/reviews - Review moderation

---

### Module 5: AI Sentiment Analysis (MVP)

**Description:** Labels the sentiment of submitted text in the background.

**Models:**
- SentimentAnalysis: id, feedback_id / review_id / response_id (exactly one set, each unique), status (pending / completed / failed), label (positive / neutral / negative), score (-1.0 to 1.0), model, error_code, analyzed_at, created_at

**Behavior:**
- Submitting creates a `pending` row and returns right away; analysis runs afterwards
- Each submission is analyzed once: as the Feedback item, the Review, or (survey forms only) the response
- Submissions with no text are skipped
- If analysis fails, the submission is kept, marked `failed`, and can be retried
- Pending rows left by a server restart are picked up at startup
- Names and emails are never sent to the AI provider

**API Endpoints:**
- POST /projects/{id}/sentiment/retry - Re-run failed items
- Sentiment is included in feedback, review, and response payloads

**Frontend:** Sentiment badges and filters on the inbox, reviews, and responses pages

---

### Module 6: Analytics Dashboard (MVP)

**Description:** Overview and statistics, filtered by project and date range.

**API Endpoints:**
- GET /projects/{id}/analytics/summary - Totals, average rating, sentiment split
- GET /projects/{id}/analytics/trends - Feedback volume and sentiment over time
- GET /projects/{id}/analytics/categories - Top categories
- GET /projects/{id}/analytics/forms - Responses per form
- GET /projects/{id}/analytics/ratings - Reviews by rating, 5 down to 1
- GET /analytics/summary, /trends, /categories, /ratings - The same reports across all projects
- GET /analytics/projects - Each project's numbers side by side, busiest first (paginated)

**Frontend Pages:**
- /dashboard - Charts and stats with project and date filters; "All projects" shows the overview
- /settings - User settings and preferences

---

### Module 7: Voting and Prioritization (Post-MVP)

**Description:** Customers upvote feedback; the team ranks it.

**Models:**
- Vote: id, feedback_id (FK), voter_email, created_at (unique per feedback_id + voter_email)
- Feedback gains: impact (1-5), effort (1-5), and a calculated priority score

**API Endpoints:**
- POST /public/feedback/{id}/votes - Upvote
- DELETE /public/feedback/{id}/votes - Remove vote
- PUT /feedback/{id}/priority - Set impact and effort
- GET /projects/{id}/priorities - Feedback sorted by score

**Frontend Pages:**
- /projects/{id}/priorities - Prioritization board
- Public feedback list with vote buttons on /p/{slug}

---

### Module 8: Roadmap (Post-MVP)

**Description:** Public Planned / In Progress / Shipped view built from feedback statuses.

**Models:**
- Feedback gains: target_date, roadmap_position, show_on_roadmap

**API Endpoints:**
- GET /projects/{id}/roadmap - Roadmap items by column
- PUT /projects/{id}/roadmap - Move, reorder, show, or hide items
- GET /public/projects/{slug}/roadmap - Public roadmap

**Frontend Pages:**
- /projects/{id}/roadmap - Roadmap manager
- /p/{slug}/roadmap - Public roadmap

---

## MVP SCOPE

### Must Have (MVP)
- [x] User registration and login (email/password and Google)
- [x] Password reset by email
- [x] Projects
- [x] Generate feedback forms
- [x] Share forms through QR codes
- [x] Collect customer reviews
- [x] AI sentiment analysis
- [x] Feedback analytics dashboard

### Nice to Have (Post-MVP)
- [ ] Voting and prioritization
- [ ] Public roadmap
- [ ] Other email notifications (welcome, new feedback alerts)
- [ ] Team members and roles
- [ ] Admin panel
- [ ] File uploads
- [ ] Payments

---

## ACCEPTANCE CRITERIA

### Authentication
- [ ] User can register with email/password
- [ ] User can login with email/password
- [ ] User can login with Google
- [ ] User can reset a forgotten password through an emailed link
- [ ] Reset links expire after 30 minutes and work only once
- [ ] The forgot password page never reveals whether an account exists
- [ ] JWT tokens work correctly with refresh
- [ ] Protected routes redirect to login

### Projects
- [ ] User can create, edit, and delete projects
- [ ] User cannot read or change another user's projects or anything inside them
- [ ] Private projects return 404 on the public page

### Forms and QR Sharing
- [ ] User can build a form with all five field types and reorder fields
- [ ] QR code downloads as PNG and SVG and opens the correct public form
- [ ] Customer can submit a form on a phone without an account
- [ ] Required fields and answer types are validated on the server
- [ ] Inactive forms do not accept responses
- [ ] Editing a form does not lose earlier answers

### Feedback and Reviews
- [ ] Feedback and review forms create the matching Feedback item or Review
- [ ] User can search, filter, tag, merge, and change the status of feedback
- [ ] Only approved reviews appear publicly
- [ ] Public pages never expose submitter emails

### AI Sentiment Analysis
- [ ] New submissions are labeled without slowing down the submit request
- [ ] A failed AI call never loses a submission and can be retried
- [ ] Automated tests mock the OpenAI API

### Analytics Dashboard
- [ ] Totals, trends, ratings, and sentiment match the underlying data
- [ ] Project and date filters apply to every chart
- [ ] Empty projects show a helpful empty state

### Quality
- [ ] All API endpoints documented in OpenAPI
- [ ] Backend test coverage 80%+
- [ ] Frontend TypeScript strict mode passes
- [ ] Docker builds and runs successfully

---

## SPECIAL REQUIREMENTS

### Security
- [x] Rate limiting on auth endpoints and public form submissions
- [x] Input validation on all endpoints
- [x] SQL injection prevention
- [x] XSS prevention (customer text is always rendered as plain text)
- [x] CSRF protection through the OAuth state parameter
- [x] Spam protection on public forms (hidden honeypot field)

### Privacy
- [x] Public forms tell customers that their text is analyzed by AI

### Integrations
- [x] Google OAuth
- [x] OpenAI API for sentiment analysis
- [x] Gmail SMTP for password reset emails
- [ ] Payments
- [ ] File upload service

---

## AGENTS

> These 6 agents will build your product in parallel:

| Agent | Role | Works On |
|-------|------|----------|
| DATABASE-AGENT | Creates all models and migrations | All database models |
| BACKEND-AGENT | Builds API endpoints and services | All modules' backends |
| FRONTEND-AGENT | Creates UI pages and components | All modules' frontends |
| DEVOPS-AGENT | Sets up Docker, CI/CD, environments | Infrastructure |
| TEST-AGENT | Writes unit and integration tests | All code |
| REVIEW-AGENT | Security and code quality audit | All code |

Build Modules 1-6 only. Modules 7 and 8 are documented for later.

---

# READY?

```bash
/generate-prp INITIAL.md
```

Then:

```bash
/execute-prp PRPs/feedbackhub-prp.md
```
