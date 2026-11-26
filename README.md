# Student Meal & Budget Planner

A responsive web app that helps a student plan a week of meals and keep food spending inside a weekly budget.

(this version) adds a **PHP + PDO + SQLite** back end, a **JSON API** called with `fetch` and `async/await`, accounts with sessions, CSRF protection and server-side validation. The user problem, the ten sample meals and the visual identity are unchanged.

## Live deployment

[Live demo on GitHub Pages](https://fullsilicon-alchemist.github.io/stdMealAndBudgetPlanner/)

GitHub Pages only serves static files, so it **cannot run PHP**. The Pages copy therefore runs in **demo mode**: the same front end talks to a small in-browser stand-in for the API (`public/js/demo-api.js`). Data lives in memory and resets on reload, and a banner says so. To use the real PHP/SQLite server, run it locally (below) or on any PHP host.

Demo: create an account with any email and password, then press *Reset sample data* to load the ten sample meals.



## Requirements

- PHP 8.3 or newer with the `pdo_sqlite` and `session` extensions (both are on by default in most installs). Written for PHP 8.5; see "Testing" for what was run.
- A modern browser. No Node, Composer or build step.

## Setup and run (about two minutes)

```bash
# 1. Create the database and the default account (mharoonabid@gmail.com) with the ten sample meals
php database/seed.php            # asks you to choose a password; add --fresh to wipe and rebuild

# 2. Start PHP's built-in web server, with public/ as the document root
php -S localhost:8000 -t public

# 3. Open http://localhost:8000
```

Sign in with `mharoonabid@gmail.com` and the password you chose. No password is stored in the code: the seed script reads it from the `SEED_PASSWORD` environment variable, otherwise asks for it (hidden input), otherwise generates a random one and prints it once. The password must follow the app's rule (8-72 characters with a letter and a number). You can also create more accounts on the sign-in screen.

```bash
SEED_PASSWORD='your-password-1' php database/seed.php --fresh   # non-interactive
```

`php database/seed.php --fresh` also resets an older database that still contains previous demo accounts. The optional `--with-test-user` flag adds a second user (`bilal@example.com`) that the automated tests use to check ownership rules; skip it for normal use.

The database file is `data/planner.sqlite` (created by the seed script, ignored by git). Set the `PLANNER_DB` environment variable to use another path.

## Project structure

```
public/            web root (the only folder the web server should expose)
  index.html       page (semantic HTML, forms, states)
  styles.css       variables, Grid/Flexbox layout, breakpoints, dark theme
  plan.php         printable, server-rendered plan (HTML-encoded output)
  api/             JSON endpoints: session, auth, meals, summary, budget, sample
  js/app.js        UI: events, rendering, loading/empty/error/success states
  js/api.js        fetch + async/await wrapper (CSRF header, error handling)
  js/demo-api.js   in-memory stand-in used on GitHub Pages only
src/               PHP code kept outside the web root
  http.php         JSON envelope, body parsing, routing, e() output encoder
  security.php     sessions, CSRF, origin check, login throttle
  validation.php   server-side validation rules
  repository.php   every SQL query (all prepared statements)
  db.php, samples.php, bootstrap.php
database/          schema.sql and seed.php
tests/run_tests.php  end-to-end tests of the API
docs/design-note.md  wireframes, WDLC stages, client vs server, data model, API
```

## Database

Two tables (`database/schema.sql`):

| Table | Columns |
| --- | --- |
| `users` | `id`, `email` (unique), `display_name`, `password_hash`, `weekly_budget`, `created_at` |
| `meals` | `id`, `user_id` -> users, `name`, `day`, `meal_type`, `cost`, `calories`, `prep_minutes`, `created_at`, `updated_at`; unique on (`user_id`, `day`, `meal_type`) |

`CHECK` constraints repeat the main validation rules as a last line of defence.

## JSON API

All responses use one envelope: `{"ok":true,"data":...}` or `{"ok":false,"error":{"code","message","fields"}}`.

| Method and URL | Purpose | Notes |
| --- | --- | --- |
| `GET api/session.php` | Current user and CSRF token | Called first by the page |
| `POST api/auth.php` | `register`, `login`, `logout` | `action` in the JSON body |
| `GET api/meals.php?q=&day=&type=&max=&sort=` | List and filter (Read) | Filtering is done in SQL |
| `POST api/meals.php` | Create | `replace: true` swaps a meal in a taken slot |
| `PUT api/meals.php?id=N` | Update | 404 if missing or not yours |
| `DELETE api/meals.php?id=N` / `?all=1` | Delete one / all | |
| `GET api/summary.php` | Budget, totals, per-day breakdown | SQL `GROUP BY` |
| `PUT api/budget.php` | Save weekly budget | |
| `POST api/sample.php` | Restore the ten sample meals | |

Status codes: 200/201 success, 400 bad JSON, 401 not signed in, 403 CSRF or origin failure, 404 not found (also used for other users' rows), 405 wrong method, 409 slot taken / email taken, 415 wrong content type, 422 validation failed, 429 too many sign-in attempts.

## Security measures

- **Prepared statements everywhere.** All queries live in `src/repository.php` and bind every value. The only SQL text built dynamically is the `ORDER BY`, chosen from a fixed map of whitelisted keys. `LIKE` wildcards in searches are escaped.
- **Server-side validation** (`src/validation.php`): types, ranges, whitelists and name patterns are re-checked on every create, update, budget, filter and registration request. The browser's `required`, `min`, `max` and `pattern` are only a convenience. Database `CHECK` constraints back this up.
- **Output encoding.** The browser builds the page with `textContent` (never `innerHTML`). The server-rendered `plan.php` passes every value through `htmlspecialchars` (`e()`). JSON is encoded with `JSON_HEX_*` flags so `<`, `>`, `&` and quotes never appear raw.
- **Sessions.** HttpOnly + SameSite=Lax cookie (Secure on HTTPS), strict mode, session id regenerated at login, idle timeout of two hours. Passwords use `password_hash` / `password_verify`.
- **CSRF.** A random per-session token is sent in the `X-CSRF-Token` header on every POST, PUT and DELETE and compared with `hash_equals`. A foreign `Origin` header is rejected too. The token rotates at login.
- **Ownership.** Every meal query includes `user_id = :uid` from the session. Touching another user's meal returns 404, the same as a missing one, so ids cannot be probed.
- **Other details.** Login errors are generic (no account enumeration), a per-session throttle slows password guessing, errors are logged but never shown to the browser, and the database and PHP source sit outside the web root.
- **Browser storage.** `localStorage` holds one non-sensitive value: the colour-theme preference (`mbp-theme`). Meals, budget, tokens and sessions are never stored there.

## How to use

1. **Sign in** or create an account.
2. **Budget:** enter a weekly amount (Rs 100 - Rs 100,000) and press *Save budget*.
3. **Add a meal:** name, day, meal type, cost and calories (prep optional). The form checks with the server whether the slot is free.
4. **Edit:** press *Edit* on a card, change fields, press *Save changes*.
5. **Summary:** status, progress bar, totals and per-day table refresh after every change.
6. **Filter:** search, day, type, max cost and sort are sent to the server as you type, without reloading the page.
7. **Remove / reset:** *Remove* on a card, *Clear all*, *Reset sample data*. *Printable plan* opens the server-rendered view.

## States shown to the user

| State | Where |
| --- | --- |
| Loading | "Connecting to the server", "Loading meals...", "Loading your summary...", buttons show "Saving..." |
| Success | Green messages after add, update, remove, budget save and sign out |
| Empty | Empty plan and "no meals match these filters" messages |
| Error | Field-level server errors under inputs, a red error box with *Try again* when the list or summary cannot load, session-expired handling |

## Testing

Run the API tests (starts PHP's built-in server on a free port with a throw-away database):

```bash
php tests/run_tests.php
```

49 checks, including:

- **Invalid or missing input:** empty name, bad day/type, negative or decimal cost, missing fields, malformed JSON, wrong content type, bad filter values, weak registration data.
- **Successful update:** `PUT` changes the record, and a later read shows the new values.
- **Unauthorized or invalid operations:** reading while signed out (401), wrong password (401), POST with no / wrong CSRF token or a foreign Origin (403), updating or deleting another user's meal (404, row untouched), updating a non-existent meal, non-numeric id, taken slot (409), unsupported method (405).
- **Injection and encoding:** SQL injection text in the search filter, a `<script>` name rejected, `&` and `'` encoded in `plan.php`.

Tested here with PHP 8.3.6 (the newest available in the build environment). The code uses no syntax newer than 8.3, so it should run unchanged on 8.5, but it has not been run on 8.5.

Manual browser checks (also run with Playwright in Chromium): sign-in, create / edit / delete, live filtering, loading, error and empty states, three layouts with no horizontal scrolling, demo mode.

## Requirement checklist

| Requirement | Where |
| --- | --- |
| PHP + PDO + SQLite, schema and seed script | `src/db.php`, `database/schema.sql`, `database/seed.php` |
| Create / read / update / delete | `public/api/meals.php`, `src/repository.php`, edit form in `js/app.js` |
| Prepared statements for all user input | `src/repository.php` |
| JSON endpoint called with Fetch + async/await | `public/api/*.php`, `js/api.js`, `js/app.js` |
| Loading, success, empty, error states, no reloads | `js/app.js` (`setListState`, `withBusy`, `loadSummary`) |
| Server-side validation | `src/validation.php` |
| Output encoding | `textContent` in JS, `e()` in `plan.php`, `JSON_HEX_*` |
| Session ownership and CSRF | `src/security.php`, `user_id` in every query |
| At least four tests | `tests/run_tests.php` (49 checks) |
| Browser storage for a non-sensitive preference only | Theme toggle (`mbp-theme`) |
| Updated README and deployment | This file; Pages demo mode (see above) |

## Course scaffold

No course scaffold files were provided with the brief, so `src/security.php` and `src/http.php` are small, self-written equivalents (session start, CSRF token check, `e()` encoder). If your course provides its own helpers, they can replace those two files; the endpoints only call `start_session()`, `csrf_token()`, `require_csrf()`, `require_user()` and `e()`.

## Known limitations

- The login throttle is per session; a real deployment should also rate-limit by IP at the web server.
- SQLite suits a single small server. For many users, switch `connect()` in `src/db.php` to MySQL and adapt `schema.sql`.
- No password reset or email verification.
- The GitHub Pages copy is a demo only; it has no real persistence.

