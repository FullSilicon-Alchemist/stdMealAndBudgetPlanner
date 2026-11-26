<?php
declare(strict_types=1);

/** PUT /api/budget.php   body: { "budget": 2500 } */
require __DIR__ . '/../../src/bootstrap.php';

route([
    'PUT' => static function (): void {
        require_csrf();
        $user = require_user();
        [$clean, $errors] = validate_budget(read_json_body());
        if ($errors !== []) {
            fail(422, 'validation_failed', 'Please fix the highlighted fields.', $errors);
        }
        set_budget(db(), (int) $user['id'], $clean['budget']);
        ok(['budget' => $clean['budget']]);
    },
]);
