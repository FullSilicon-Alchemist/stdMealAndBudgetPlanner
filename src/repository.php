<?php
declare(strict_types=1);

/**
 * Data access. Every query that touches user input uses a prepared statement
 * with bound parameters. Meal queries always include "user_id = :uid", so a
 * signed-in user can only ever read or change their own rows.
 */

/** Thrown when a day + meal-type slot is already taken. */
final class SlotConflict extends RuntimeException
{
    public function __construct(public readonly array $existing)
    {
        parent::__construct('That slot is already taken.');
    }
}

/* ORDER BY text comes only from this fixed map, never from user input. */
const DAY_ORDER  = "CASE day WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3 WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 WHEN 'Saturday' THEN 6 ELSE 7 END";
const TYPE_ORDER = "CASE meal_type WHEN 'Breakfast' THEN 1 WHEN 'Lunch' THEN 2 WHEN 'Dinner' THEN 3 ELSE 4 END";
const ORDER_BY = [
    'week'          => DAY_ORDER . ', ' . TYPE_ORDER,
    'cost-asc'      => 'cost ASC, '     . DAY_ORDER . ', ' . TYPE_ORDER,
    'cost-desc'     => 'cost DESC, '    . DAY_ORDER . ', ' . TYPE_ORDER,
    'calories-desc' => 'calories DESC, ' . DAY_ORDER . ', ' . TYPE_ORDER,
];

const MEAL_COLUMNS = 'id, name, day, meal_type AS type, cost, calories, prep_minutes AS prep';

/* ---------- users ---------- */

function find_user(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare('SELECT id, email, display_name, weekly_budget FROM users WHERE id = :id');
    $stmt->execute([':id' => $id]);
    $row = $stmt->fetch();
    return $row === false ? null : $row;
}

function find_user_by_email(PDO $pdo, string $email): ?array
{
    $stmt = $pdo->prepare('SELECT id, email, display_name, weekly_budget, password_hash FROM users WHERE email = :email');
    $stmt->execute([':email' => $email]);
    $row = $stmt->fetch();
    return $row === false ? null : $row;
}

function create_user(PDO $pdo, string $email, string $name, string $password): int
{
    $stmt = $pdo->prepare(
        'INSERT INTO users (email, display_name, password_hash) VALUES (:email, :name, :hash)'
    );
    $stmt->execute([
        ':email' => $email,
        ':name'  => $name,
        ':hash'  => password_hash($password, PASSWORD_DEFAULT),
    ]);
    return (int) $pdo->lastInsertId();
}

function set_budget(PDO $pdo, int $userId, int $budget): void
{
    $stmt = $pdo->prepare('UPDATE users SET weekly_budget = :b WHERE id = :uid');
    $stmt->execute([':b' => $budget, ':uid' => $userId]);
}

/** Shape sent to the browser (never includes the password hash). */
function public_user(array $user): array
{
    return [
        'id'     => (int) $user['id'],
        'name'   => (string) $user['display_name'],
        'email'  => (string) $user['email'],
        'budget' => (int) $user['weekly_budget'],
    ];
}

/* ---------- meals ---------- */

function cast_meal(array $row): array
{
    return [
        'id'       => (int) $row['id'],
        'name'     => (string) $row['name'],
        'day'      => (string) $row['day'],
        'type'     => (string) $row['type'],
        'cost'     => (int) $row['cost'],
        'calories' => (int) $row['calories'],
        'prep'     => (int) $row['prep'],
    ];
}

function count_meals(PDO $pdo, int $uid): int
{
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM meals WHERE user_id = :uid');
    $stmt->execute([':uid' => $uid]);
    return (int) $stmt->fetchColumn();
}

/** @param array{q:string,day:string,type:string,max:?int,sort:string} $f validated filters */
function list_meals(PDO $pdo, int $uid, array $f): array
{
    $where  = ['user_id = :uid'];
    $params = [':uid' => $uid];

    if ($f['q'] !== '') {
        $where[] = "name LIKE :q ESCAPE '\\'";
        $params[':q'] = '%' . addcslashes($f['q'], '%_\\') . '%';
    }
    if ($f['day'] !== 'all') {
        $where[] = 'day = :day';
        $params[':day'] = $f['day'];
    }
    if ($f['type'] !== 'all') {
        $where[] = 'meal_type = :type';
        $params[':type'] = $f['type'];
    }
    if ($f['max'] !== null) {
        $where[] = 'cost <= :max';
        $params[':max'] = $f['max'];
    }

    $sql = 'SELECT ' . MEAL_COLUMNS . ' FROM meals WHERE ' . implode(' AND ', $where)
         . ' ORDER BY ' . ORDER_BY[$f['sort']];
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);

    return array_map('cast_meal', $stmt->fetchAll());
}

function find_meal(PDO $pdo, int $uid, int $id): ?array
{
    $stmt = $pdo->prepare('SELECT ' . MEAL_COLUMNS . ' FROM meals WHERE id = :id AND user_id = :uid');
    $stmt->execute([':id' => $id, ':uid' => $uid]);
    $row = $stmt->fetch();
    return $row === false ? null : cast_meal($row);
}

function find_slot(PDO $pdo, int $uid, string $day, string $type): ?array
{
    $stmt = $pdo->prepare(
        'SELECT ' . MEAL_COLUMNS . ' FROM meals WHERE user_id = :uid AND day = :day AND meal_type = :type'
    );
    $stmt->execute([':uid' => $uid, ':day' => $day, ':type' => $type]);
    $row = $stmt->fetch();
    return $row === false ? null : cast_meal($row);
}

/** Insert a meal. With $replace, a meal already in the slot is swapped out. */
function create_meal(PDO $pdo, int $uid, array $m, bool $replace = false): array
{
    $pdo->beginTransaction();
    try {
        $existing = find_slot($pdo, $uid, $m['day'], $m['type']);
        if ($existing !== null) {
            if (!$replace) {
                throw new SlotConflict($existing);
            }
            $del = $pdo->prepare('DELETE FROM meals WHERE id = :id AND user_id = :uid');
            $del->execute([':id' => $existing['id'], ':uid' => $uid]);
        }

        $stmt = $pdo->prepare(
            'INSERT INTO meals (user_id, name, day, meal_type, cost, calories, prep_minutes)
             VALUES (:uid, :name, :day, :type, :cost, :cal, :prep)'
        );
        $stmt->execute([
            ':uid' => $uid, ':name' => $m['name'], ':day' => $m['day'], ':type' => $m['type'],
            ':cost' => $m['cost'], ':cal' => $m['calories'], ':prep' => $m['prep'],
        ]);
        $id = (int) $pdo->lastInsertId();
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
    return find_meal($pdo, $uid, $id) ?? [];
}

/** Update one of the user's meals. Returns null when it does not exist or is not theirs. */
function update_meal(PDO $pdo, int $uid, int $id, array $m): ?array
{
    if (find_meal($pdo, $uid, $id) === null) {
        return null;
    }
    $clash = find_slot($pdo, $uid, $m['day'], $m['type']);
    if ($clash !== null && $clash['id'] !== $id) {
        throw new SlotConflict($clash);
    }

    $stmt = $pdo->prepare(
        "UPDATE meals
            SET name = :name, day = :day, meal_type = :type, cost = :cost,
                calories = :cal, prep_minutes = :prep, updated_at = datetime('now')
          WHERE id = :id AND user_id = :uid"
    );
    $stmt->execute([
        ':name' => $m['name'], ':day' => $m['day'], ':type' => $m['type'], ':cost' => $m['cost'],
        ':cal' => $m['calories'], ':prep' => $m['prep'], ':id' => $id, ':uid' => $uid,
    ]);
    return find_meal($pdo, $uid, $id);
}

function delete_meal(PDO $pdo, int $uid, int $id): bool
{
    $stmt = $pdo->prepare('DELETE FROM meals WHERE id = :id AND user_id = :uid');
    $stmt->execute([':id' => $id, ':uid' => $uid]);
    return $stmt->rowCount() > 0;
}

function delete_all_meals(PDO $pdo, int $uid): int
{
    $stmt = $pdo->prepare('DELETE FROM meals WHERE user_id = :uid');
    $stmt->execute([':uid' => $uid]);
    return $stmt->rowCount();
}

/** Replace all of a user's meals with the sample set (used by seed and reset). */
function load_sample_meals(PDO $pdo, int $uid): void
{
    $pdo->beginTransaction();
    try {
        delete_all_meals($pdo, $uid);
        $stmt = $pdo->prepare(
            'INSERT INTO meals (user_id, name, day, meal_type, cost, calories, prep_minutes)
             VALUES (:uid, :name, :day, :type, :cost, :cal, :prep)'
        );
        foreach (sample_meals() as $m) {
            $stmt->execute([
                ':uid' => $uid, ':name' => $m['name'], ':day' => $m['day'], ':type' => $m['type'],
                ':cost' => $m['cost'], ':cal' => $m['calories'], ':prep' => $m['prep'],
            ]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

/** Totals for the whole plan plus a row for each day of the week. */
function plan_summary(PDO $pdo, int $uid): array
{
    $stmt = $pdo->prepare(
        'SELECT day, COUNT(*) AS meals, SUM(cost) AS cost, SUM(calories) AS calories
           FROM meals WHERE user_id = :uid GROUP BY day'
    );
    $stmt->execute([':uid' => $uid]);
    $byDay = [];
    foreach ($stmt->fetchAll() as $row) {
        $byDay[$row['day']] = $row;
    }

    $days = [];
    $totals = ['meals' => 0, 'cost' => 0, 'calories' => 0];
    foreach (DAYS as $day) {
        $r = $byDay[$day] ?? ['meals' => 0, 'cost' => 0, 'calories' => 0];
        $days[] = ['day' => $day, 'meals' => (int) $r['meals'], 'cost' => (int) $r['cost'], 'calories' => (int) $r['calories']];
        $totals['meals']    += (int) $r['meals'];
        $totals['cost']     += (int) $r['cost'];
        $totals['calories'] += (int) $r['calories'];
    }

    $user = find_user($pdo, $uid);
    return [
        'budget'   => (int) ($user['weekly_budget'] ?? 0),
        'totals'   => $totals,
        'days'     => $days,
    ];
}
