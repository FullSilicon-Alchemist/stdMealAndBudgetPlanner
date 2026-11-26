-- Student Meal & Budget Planner: schema (SQLite)
-- Two tables. Every meal belongs to exactly one user (ownership).

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    email          TEXT    NOT NULL UNIQUE COLLATE NOCASE CHECK (length(email) BETWEEN 5 AND 120),
    display_name   TEXT    NOT NULL CHECK (length(display_name) BETWEEN 2 AND 40),
    password_hash  TEXT    NOT NULL,
    weekly_budget  INTEGER NOT NULL DEFAULT 2000 CHECK (weekly_budget BETWEEN 100 AND 100000),
    created_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS meals (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name          TEXT    NOT NULL CHECK (length(name) BETWEEN 2 AND 40),
    day           TEXT    NOT NULL CHECK (day IN ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')),
    meal_type     TEXT    NOT NULL CHECK (meal_type IN ('Breakfast','Lunch','Dinner','Snack')),
    cost          INTEGER NOT NULL CHECK (cost BETWEEN 0 AND 5000),
    calories      INTEGER NOT NULL CHECK (calories BETWEEN 50 AND 3000),
    prep_minutes  INTEGER NOT NULL DEFAULT 0 CHECK (prep_minutes BETWEEN 0 AND 240),
    created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at    TEXT    NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, day, meal_type)          -- one meal per slot, per user
);

CREATE INDEX IF NOT EXISTS idx_meals_user ON meals (user_id);
