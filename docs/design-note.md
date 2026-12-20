# Design Note — Student Meal & Budget Planner (Assignment 3: React, Express & MongoDB)

## 1. Continuity & Evolution

The Student Meal & Budget Planner addresses the same real student problem from Assignments 1 and 2: helping a hostel student plan weekly meals ahead of time, keep spending inside a fixed weekly rupee budget, and prevent duplicate meals in a single day/type slot.

| Stage | Assignment 1 | Assignment 2 | Assignment 3 (MERN Extension) |
| --- | --- | --- | --- |
| Front end | Static HTML, CSS, vanilla JS | Vanilla JS + `fetch` against PHP JSON endpoints | Responsive **React 19** SPA (Vite) with reusable components, Bento dashboard, Weekly Calendar Grid & Card views, native `<dialog>` modals, and redesigned light/dark UI |
| Back end | None (in-browser) | PHP 8 + PDO + SQLite | **Express 5** REST API + **Mongoose / MongoDB** with `$facet` aggregations |
| Auth & Access | None | PHP sessions + single-role ownership | `HttpOnly` `SameSite=Strict` JWT cookies, bcrypt password hashing, live MongoDB role checks (`student` / `admin`), ownership isolation |
| New Feature | Core meal planner | Server persistence & printable PHP view | **Community Meal Ideas Library**, **Admin Moderation Queue**, **Smart Budget-Swap Suggestions**, and **Admin Budget Oversight Dashboard** |
| Testing | Manual checklist | 49 PHP API tests | **50 automated Express/MongoDB API tests** (normal + unauthorized/invalid) + **React Testing Library / Vitest** UI tests |
| Deployment | GitHub Pages | GitHub Pages demo mode + PHP host | Single-service **Render Free Tier** Web Service (`render.yaml`) + MongoDB Atlas M0 |

## 2. PHP / SQLite to MongoDB Data Model Mapping

```
SQLite (Assignment 2)                        MongoDB Collections (Assignment 3)
=====================                        ==================================
users                                        users
  id INTEGER PK                     ───►       _id ObjectId
  email TEXT UNIQUE                 ───►       email String (unique, lowercase)
  display_name TEXT                 ───►       displayName String (2..40)
  password_hash TEXT                ───►       passwordHash String (bcrypt, select: false)
  weekly_budget INTEGER             ───►       weeklyBudget Number (100..100000)
  created_at TEXT                   ───►       createdAt / updatedAt Date
  (not present)                     ───►     + role String ('student' | 'admin')

meals                                        meals
  id INTEGER PK                     ───►       _id ObjectId
  user_id INTEGER FK -> users.id    ───►       owner ObjectId ref 'User' (indexed)
  name TEXT                         ───►       name String (2..40)
  day TEXT                          ───►       day String ('Monday'..'Sunday')
  meal_type TEXT                    ───►       type String ('Breakfast'|'Lunch'|'Dinner'|'Snack')
  cost INTEGER                      ───►       cost Number (0..5000)
  calories INTEGER                  ───►       calories Number (50..3000)
  prep_minutes INTEGER              ───►       prep Number (0..240)
  UNIQUE(user_id, day, meal_type)   ───►       Compound Unique Index { owner: 1, day: 1, type: 1 }
  (not present)                     ───►     + sourceIdea ObjectId ref 'MealIdea'

(new in Assignment 3)                        mealideas
                                               _id ObjectId
                                               name, type, cost, calories, prep
                                               tags [String] (up to 5 lowercase tags)
                                               notes String (max 200)
                                               status ('pending' | 'approved' | 'rejected')
                                               createdBy ObjectId ref 'User'
                                               reviewedBy ObjectId ref 'User'
                                               reviewNote String (max 160)
                                               timesPlanned Number (popularity counter)
                                               createdAt / updatedAt Date
```

## 3. Role-Aware Access Matrix

| Operation | Signed Out | Student (`mharoonabid@example.com`, `mhbutt@example.com`) | Admin (`admin@example.com`) |
| --- | --- | --- | --- |
| Own weekly meals & budget CRUD | `401` | Allowed (own records only; others return `404`) | Allowed (own records only) |
| Browse approved Community Meal Ideas | `401` | Allowed (+ own pending/rejected ideas) | All ideas (all statuses) |
| Submit a new Community Meal Idea | `401` | Saved as `pending` | Published immediately as `approved` |
| Edit / delete a `pending` idea | `401` | Author only (`404` if hidden, `403` once approved) | Allowed on any idea |
| Approve / reject a Community Meal Idea | `401` | Forbidden (`403`) | Allowed (`PATCH /api/ideas/:id/review`) |
| Add approved idea to weekly plan | `401` | Allowed (`409` if slot occupied unless `replace: true`) | Allowed |
| Admin Overview & Role Management | `401` | Forbidden (`403`) | Allowed (`409` if attempting to change own role) |

## 4. UI/UX Redesign Decisions

1. **Bento Dashboard Hierarchy:** Replaced stacked plain form cards with a clean editorial bento layout featuring an animated weekly budget gauge, 4 scannable KPI tiles, a 7-day visual spending bar chart, and actionable Smart Budget Swaps.
2. **Modal-Driven Editing & Weekly Grid:** Moving meal creation/editing into an accessible native `<dialog>` freed horizontal space for a full **Weekly Grid** calendar view alongside the searchable **Card List** view. Clicking any empty calendar cell pre-fills that day and meal slot.
3. **Clear Feedback States:** Every asynchronous operation displays explicit loading skeletons/spinners, illustrated empty states (separating "empty plan" from "no filter matches"), dismissible success banners, inline server field errors, and retryable error states.
4. **Accessible & Themeable:** Light, Dark, and Auto themes (`mbp-theme` in `localStorage`), visible focus outlines, semantic status text alongside color badges, skip link, keyboard-dismissible dialogs, and print styles.

## 5. Render Free-Tier Architectural Adaptations

- **Single-Service Hosting:** Express serves compiled React assets from `client/dist` alongside `/api/*`, avoiding cross-domain cookie friction and fitting entirely inside one free Render Web Service.
- **Reverse Proxy Awareness:** `app.set('trust proxy', 1)` ensures accurate per-IP rate limiting and protocol detection behind Render's TLS proxy, and `checkOrigin` automatically trusts `RENDER_EXTERNAL_URL` and same-host proxy headers.
- **Zero-Shell Auto-Seeding:** Because Render Free does not include interactive shell access, `server/src/index.js` automatically seeds the 3 default accounts and demo datasets once on first boot if the `users` collection is empty (`AUTO_SEED=true`).
