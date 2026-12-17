# FeedbackHub API Contract

Exact request and response shapes for `PRPs/feedbackhub-prp.md`. Backend and frontend agents build
against this at the same time. Follow it exactly; if something can't work, report it instead of
quietly changing it. All paths start with `/api/v1`.

## Conventions

- JSON keys are snake_case. `?` means nullable. Nullable response fields are always present.
- Timestamps are ISO 8601 UTC. Dates are `YYYY-MM-DD`.
- `Page<T>` = `{items: T[], total, page, page_size}`. Paginated lists take `page` and `page_size`,
  and sort newest first unless stated.
- `Sentiment?` = `{status, label?, score?} | null`
- Errors are `{detail, code}`. Validation errors are FastAPI's standard 422 body.
- Create returns 201. Update and get return 200. Delete returns 204 with no body.
- PUT bodies are **partial**: omitted fields stay unchanged, and `null` clears a nullable field.
- Trim text. Required text can't be blank. Maximum lengths match the database columns.
- Missing and not-owned resources both return 404 `NOT_FOUND`.

## Auth

```
User = {id, email, full_name?, is_active, is_verified, oauth_provider?, created_at}
Tokens = {access_token, refresh_token, token_type: "bearer"}

POST /auth/register         {email, password, full_name?} -> 201 User; 409 if the email is taken
POST /auth/login            form: username, password -> Tokens; 401 if wrong
POST /auth/refresh          {refresh_token} -> Tokens; 401 if invalid, used, revoked, or expired
POST /auth/logout           {refresh_token?} -> 204 (needs access token; only revokes own tokens)
GET  /auth/me               -> User
PUT  /auth/me               {full_name?} -> User
POST /auth/forgot-password  {email} -> 202 {message}
POST /auth/reset-password   {token, password} -> 204; 400 code INVALID_RESET_TOKEN
GET  /auth/google           -> {authorization_url}; 503 code GOOGLE_NOT_CONFIGURED
GET  /auth/google/callback  ?code&state -> Tokens; 400 code OAUTH_FAILED or EMAIL_NOT_VERIFIED
```

Passwords: 8 or more characters, and at most 72 bytes in UTF-8.

## Projects

```
Project = {id, name, slug, description?, logo_url?, is_public, created_at, updated_at?}

GET    /projects        -> Page<Project>
POST   /projects        {name, description?, logo_url?, is_public?} -> 201 Project
GET    /projects/{id}   -> Project
PUT    /projects/{id}   {name?, slug?, description?, logo_url?, is_public?} -> Project; 409 if the slug is taken
DELETE /projects/{id}   -> 204

GET /public/projects/{slug} -> {
  name, slug, description?, logo_url?,
  forms:   [{title, description?, slug, purpose}],
  reviews: [{id, rating, comment, reviewer_name?, created_at}]     // approved, newest 50
}
```

Renaming a project does not change its slug. Slugs contain lowercase letters, numbers, and hyphens.

## Forms

```
FormField = {id, label, field_type, options?: string[], is_required, position, system_key?}
Form = {id, project_id, title, description?, slug, purpose, is_active, public_url,
        response_count, fields: FormField[], created_at, updated_at?}
FormListItem = Form without `fields`
FieldInput = {id?, label, field_type, options?: string[], is_required}

GET    /projects/{id}/forms   -> Page<FormListItem>
POST   /projects/{id}/forms   {title, description?, purpose, fields: FieldInput[]} -> 201 Form
GET    /forms/{id}            -> Form
PUT    /forms/{id}            {title?, description?, is_active?, fields?: FieldInput[]} -> Form
DELETE /forms/{id}            -> 204
GET    /forms/{id}/qr         ?format=png|svg -> image, as an attachment
GET    /forms/{id}/responses  -> Page<Response>

Response = {id, submitter_name?, submitter_email?, submitted_at, sentiment: Sentiment?,
            answers: [{field_id, label, field_type, value: string | number}]}
```

- `position` follows the array order. `fields` in a response never includes archived fields.
- **Create:** the server adds the `system_key` fields for the purpose first, with default labels.
  `fields` holds only the extra fields. It may be empty, except that surveys need at least one.
- **Update:** `fields`, when sent, is the **complete** list in order. Entries with an `id` update that
  field, entries without one are new, and missing ones are removed. `system_key` fields must be
  present with the same type, options, and required setting. Otherwise 400 code `SYSTEM_FIELD`.
- A field that already has answers can't change its type (409 code `FIELD_HAS_ANSWERS`).
- multiple_choice needs 2 to 20 unique options of up to 100 characters. Other types have none. Maximum 50 fields.
- In a feedback form the category options are exactly `feature`, `bug`, `improvement`; the UI
  capitalizes them.
- `sentiment` on a response comes from its Feedback, Review, or the response itself.

```
PublicForm = {title, description?, slug, purpose, project_name, project_logo_url?,
              fields: [{id, label, field_type, options?, is_required, system_key?}]}

GET  /public/forms/{slug}            -> PublicForm; 404 if missing or inactive
POST /public/forms/{slug}/responses  {submitter_name?, submitter_email?, website?,
                                      answers: [{field_id, value}]} -> 201 {message}
```

Values: rating is an integer 1-5 (never a boolean), and everything else is a string. multiple_choice
must match an option, and email must be valid. Leave out unanswered optional fields. A blank string
counts as unanswered. Answer errors return 400 code `INVALID_ANSWER`, naming the field's label.

## Feedback and reviews

```
Feedback = {id, project_id, title, description, category, status, tags: string[],
            submitter_name?, submitter_email?, merged_into_id?, merged_count,
            sentiment: Sentiment?, created_at, updated_at?}
FeedbackDetail = Feedback + {merged_items: [{id, title, created_at}]}

GET    /projects/{id}/feedback  ?search&status&category&tag&sentiment&page&page_size -> Page<Feedback>
POST   /projects/{id}/feedback  {title, description?, category, status?, tags?, submitter_name?, submitter_email?} -> 201 Feedback
GET    /feedback/{id}           -> FeedbackDetail
PUT    /feedback/{id}           {title?, description?, category?, status?, tags?} -> FeedbackDetail
DELETE /feedback/{id}           -> 204
POST   /feedback/{id}/merge     {target_id} -> FeedbackDetail of the target; 400 code INVALID_MERGE

Review = {id, project_id, rating, comment, reviewer_name?, status, sentiment: Sentiment?, created_at}

GET    /projects/{id}/reviews   ?status&rating&sentiment&page&page_size -> Page<Review>
PUT    /reviews/{id}/status     {status: approved | rejected | pending} -> Review
DELETE /reviews/{id}            -> 204
```

- `search` matches title and description, ignoring case, and treats `%` and `_` as plain text.
- `sentiment` filters by label: positive, neutral, or negative.
- Tags are trimmed and compared ignoring case. Up to 20 per item. A PUT with `tags` replaces the list.
- An item that is already merged can't be merged again, or be a merge target.

## Sentiment

```
POST /projects/{id}/sentiment/retry  -> 202 {queued: number}
```

## Analytics

All take `?from&to` (inclusive UTC dates, default the last 30 days, maximum 366 days). 400 code
`INVALID_DATE_RANGE` if `from` is after `to` or the range is too long.

```
GET .../analytics/summary    -> {from, to, feedback_count, review_count, response_count, average_rating?,
                                 sentiment: {positive, neutral, negative, pending, failed}}
GET .../analytics/trends     -> {from, to, points: [{date, feedback_count, positive, neutral, negative}]}
GET .../analytics/categories -> {from, to, items: [{category, count}]}        // all three, most first
GET .../analytics/forms      -> {from, to, items: [{form_id, title, purpose, response_count}]}  // most first
GET .../analytics/ratings    -> {from, to, items: [{rating, count}]}          // 5 down to 1, all five
```

The same reports across every project the user owns, under `/analytics` (no project id):

```
GET /analytics/summary | trends | categories | ratings   -> same shapes as above
GET /analytics/projects?page&page_size -> {from, to, total, page, page_size,
    items: [{project_id, name, feedback_count, review_count, response_count, average_rating?,
             sentiment: {positive, neutral, negative}}]}                     // busiest first
```

- Sentiment counts cover feedback, reviews, and survey responses, dated by when the item was submitted.
- `review_count`, rating counts, and review sentiment exclude rejected reviews, as `average_rating` does.

## Background analysis

Callers of `queue_analysis` commit first, then schedule `enqueue_analyses([analysis.id])` with FastAPI's
`BackgroundTasks`. It runs them on a few dedicated threads, so bursts can't tie up the request threads. Frontend lists showing a `pending` sentiment refetch every 5 seconds, for at most
one minute, while any visible item is pending.
