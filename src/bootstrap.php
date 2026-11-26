<?php
declare(strict_types=1);

/** Loaded at the top of every endpoint. */

define('APP_ROOT', dirname(__DIR__));

require_once __DIR__ . '/http.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/validation.php';
require_once __DIR__ . '/samples.php';
require_once __DIR__ . '/repository.php';
require_once __DIR__ . '/security.php';

// Never leak PHP warnings or stack traces to the browser.
ini_set('display_errors', '0');
error_reporting(E_ALL);

set_exception_handler(static function (Throwable $e): void {
    error_log('[planner] ' . $e::class . ': ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    if (!headers_sent()) {
        fail(500, 'server_error', 'Something went wrong on the server. Please try again.');
    }
});
