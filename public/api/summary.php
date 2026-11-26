<?php
declare(strict_types=1);

/** GET /api/summary.php - budget, totals and per-day breakdown for the signed-in user. */
require __DIR__ . '/../../src/bootstrap.php';

route([
    'GET' => static function (): void {
        $user = require_user();
        ok(plan_summary(db(), (int) $user['id']));
    },
]);
