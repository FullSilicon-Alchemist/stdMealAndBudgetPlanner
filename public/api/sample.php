<?php
declare(strict_types=1);

/** POST /api/sample.php - replace the signed-in user's plan with the 10 sample meals. */
require __DIR__ . '/../../src/bootstrap.php';

route([
    'POST' => static function (): void {
        require_csrf();
        $user = require_user();
        load_sample_meals(db(), (int) $user['id']);
        ok(['loaded' => count(sample_meals())], 201);
    },
]);
