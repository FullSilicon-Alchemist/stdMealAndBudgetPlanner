<?php
declare(strict_types=1);

defined('APP_ROOT') || define('APP_ROOT', dirname(__DIR__));

/** Where the SQLite file lives. PLANNER_DB overrides it (used by the tests). */
function database_path(): string
{
    $path = getenv('PLANNER_DB');
    return is_string($path) && $path !== '' ? $path : APP_ROOT . '/data/planner.sqlite';
}

/** Open a PDO connection with safe defaults. */
function connect(string $path): PDO
{
    $pdo = new PDO('sqlite:' . $path, null, null, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false, // real prepared statements
    ]);
    $pdo->exec('PRAGMA foreign_keys = ON');
    return $pdo;
}

/** Shared connection for web requests. */
function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $path = database_path();
    if (!is_file($path)) {
        fail(503, 'database_missing', 'The database has not been created yet. Run: php database/seed.php');
    }
    $pdo = connect($path);
    return $pdo;
}
