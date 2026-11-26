<?php
declare(strict_types=1);

/**
 * Sessions, CSRF protection and ownership checks.
 *
 * - The session cookie is HttpOnly + SameSite=Lax (+ Secure on HTTPS).
 * - The session id is regenerated at login (prevents session fixation).
 * - Every state-changing request must carry the per-session CSRF token in the
 *   X-CSRF-Token header and, when the browser sends an Origin header, it must
 *   match this site.
 * - Data access always filters by the signed-in user's id (ownership).
 */

const SESSION_IDLE_SECONDS = 7200;

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('mealplanner_sid');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'secure'   => is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();

    $last = $_SESSION['last_seen'] ?? null;
    if (is_int($last) && time() - $last > SESSION_IDLE_SECONDS) {
        $_SESSION = [];
        session_regenerate_id(true);
    }
    $_SESSION['last_seen'] = time();
}

function csrf_token(): string
{
    start_session();
    if (empty($_SESSION['csrf']) || !is_string($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

/** Stop the request unless it is same-origin and carries the right CSRF token. */
function require_csrf(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? null;
    if ($origin !== null) {
        $host = parse_url($origin, PHP_URL_HOST);
        $port = parse_url($origin, PHP_URL_PORT);
        $originHost = is_string($host) ? strtolower($host . ($port ? ':' . $port : '')) : '';
        if ($originHost === '' || $originHost !== strtolower($_SERVER['HTTP_HOST'] ?? '')) {
            fail(403, 'bad_origin', 'This request came from a different site and was blocked.');
        }
    }

    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($sent) || $sent === '' || !hash_equals(csrf_token(), $sent)) {
        fail(403, 'csrf_invalid', 'Your session token is missing or out of date. Reload the page and try again.');
    }
}

function current_user_id(): ?int
{
    start_session();
    $id = $_SESSION['uid'] ?? null;
    return is_int($id) ? $id : null;
}

/** Return the signed-in user's row or stop with 401. */
function require_user(): array
{
    $id = current_user_id();
    $user = $id === null ? null : find_user(db(), $id);
    if ($user === null) {
        fail(401, 'unauthenticated', 'Please sign in to continue.');
    }
    return $user;
}

function login_user(int $userId): void
{
    start_session();
    session_regenerate_id(true);
    $_SESSION['uid'] = $userId;
    $_SESSION['csrf'] = bin2hex(random_bytes(32)); // fresh token for the new session
}

function logout_user(): void
{
    start_session();
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires'  => time() - 3600,
            'path'     => $p['path'],
            'secure'   => $p['secure'],
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }
    session_destroy();
}

/* Small per-session brake on password guessing (5 failures -> 60 second pause). */
function login_throttle_check(): void
{
    start_session();
    $until = $_SESSION['login_block_until'] ?? 0;
    if (is_int($until) && $until > time()) {
        fail(429, 'too_many_attempts', 'Too many failed sign-in attempts. Wait a minute and try again.');
    }
}

function login_throttle_record(bool $success): void
{
    start_session();
    if ($success) {
        unset($_SESSION['login_failures'], $_SESSION['login_block_until']);
        return;
    }
    $_SESSION['login_failures'] = ($_SESSION['login_failures'] ?? 0) + 1;
    if ($_SESSION['login_failures'] >= 5) {
        $_SESSION['login_block_until'] = time() + 60;
        $_SESSION['login_failures'] = 0;
    }
}
