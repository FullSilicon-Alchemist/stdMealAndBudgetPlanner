<?php
declare(strict_types=1);

/**
 * GET /api/session.php
 * Who is signed in (or null) plus the CSRF token the browser must send
 * back in the X-CSRF-Token header on every POST, PUT and DELETE.
 */
require __DIR__ . '/../../src/bootstrap.php';

route([
    'GET' => static function (): void {
        $id = current_user_id();
        $user = $id === null ? null : find_user(db(), $id);
        ok([
            'user' => $user === null ? null : public_user($user),
            'csrf' => csrf_token(),
        ]);
    },
]);
