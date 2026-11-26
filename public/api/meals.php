<?php
declare(strict_types=1);

/**
 * Meals resource (all rows belong to the signed-in user).
 *
 *   GET    /api/meals.php?q=&day=&type=&max=&sort=   list + filter (Read)
 *   POST   /api/meals.php                            create        (Create)
 *   PUT    /api/meals.php?id=12                      update        (Update)
 *   DELETE /api/meals.php?id=12                      delete one    (Delete)
 *   DELETE /api/meals.php?all=1                      delete all
 */
require __DIR__ . '/../../src/bootstrap.php';

/** Read ?id= as a positive integer or stop with 422. */
function requested_id(): int
{
    $id = whole_number($_GET['id'] ?? null, 1, PHP_INT_MAX);
    if ($id === null) {
        fail(422, 'invalid_id', 'A valid meal id is required.');
    }
    return $id;
}

function slot_conflict_response(SlotConflict $c, array $meal): never
{
    $msg = $meal['day'] . ' ' . strtolower($meal['type']) . ' already has "' . $c->existing['name'] . '".';
    fail(409, 'slot_taken', $msg, ['day' => $msg]);
}

route([
    'GET' => static function (): void {
        $user = require_user();
        [$filters, $errors] = validate_filters($_GET);
        if ($errors !== []) {
            fail(422, 'validation_failed', 'One of the filters is not valid.', $errors);
        }
        $pdo = db();
        $meals = list_meals($pdo, (int) $user['id'], $filters);
        ok(['meals' => $meals, 'count' => count($meals), 'total' => count_meals($pdo, (int) $user['id'])]);
    },

    'POST' => static function (): void {
        require_csrf();
        $user = require_user();
        $body = read_json_body();
        [$meal, $errors] = validate_meal($body);
        if ($errors !== []) {
            fail(422, 'validation_failed', 'Please fix the highlighted fields.', $errors);
        }
        try {
            $created = create_meal(db(), (int) $user['id'], $meal, ($body['replace'] ?? false) === true);
        } catch (SlotConflict $c) {
            slot_conflict_response($c, $meal);
        }
        ok($created, 201);
    },

    'PUT' => static function (): void {
        require_csrf();
        $user = require_user();
        $id   = requested_id();
        [$meal, $errors] = validate_meal(read_json_body());
        if ($errors !== []) {
            fail(422, 'validation_failed', 'Please fix the highlighted fields.', $errors);
        }
        try {
            $updated = update_meal(db(), (int) $user['id'], $id, $meal);
        } catch (SlotConflict $c) {
            slot_conflict_response($c, $meal);
        }
        if ($updated === null) {
            // Same answer whether the meal is missing or belongs to someone else.
            fail(404, 'not_found', 'That meal was not found.');
        }
        ok($updated);
    },

    'DELETE' => static function (): void {
        require_csrf();
        $user = require_user();
        $pdo  = db();

        if (($_GET['all'] ?? null) === '1') {
            ok(['deleted' => delete_all_meals($pdo, (int) $user['id'])]);
        }
        $id = requested_id();
        if (!delete_meal($pdo, (int) $user['id'], $id)) {
            fail(404, 'not_found', 'That meal was not found.');
        }
        ok(['deleted' => 1]);
    },
]);
