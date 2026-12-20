<?php
declare(strict_types=1);

/**
 * Create the database and seed the core records from Assignment 1.
 *
 *   php database/seed.php           create tables, add demo data if the DB is empty
 *   php database/seed.php --fresh   delete the database file first, then rebuild
 *
 * Demo accounts (for local testing only):
 *   ayesha@example.com / Student#2026   (the 10 sample meals)
 *   bilal@example.com  / Hostel#2026    (3 meals, used to test ownership rules)
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

define('APP_ROOT', dirname(__DIR__));
require_once APP_ROOT . '/src/db.php';
require_once APP_ROOT . '/src/validation.php';
require_once APP_ROOT . '/src/samples.php';
require_once APP_ROOT . '/src/repository.php';

$path = database_path();
if (in_array('--fresh', $argv, true) && is_file($path)) {
    unlink($path);
    echo "Removed existing database.\n";
}
if (!is_dir(dirname($path))) {
    mkdir(dirname($path), 0775, true);
}

$pdo = connect($path);
$pdo->exec((string) file_get_contents(__DIR__ . '/schema.sql'));
echo "Schema ready: $path\n";

if ((int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn() > 0) {
    echo "Users already exist, skipping seed data. Use --fresh to start over.\n";
    exit(0);
}

$ayesha = create_user($pdo, 'ayesha@example.com', 'Ayesha', 'Student#2026');
load_sample_meals($pdo, $ayesha);

$bilal = create_user($pdo, 'bilal@example.com', 'Bilal', 'Hostel#2026');
foreach ([
    ['Paratha roll',   'Monday',  'Breakfast', 90,  380, 10],
    ['Chicken pulao',  'Monday',  'Dinner',    260, 700, 40],
    ['Fruit chaat',    'Friday',  'Snack',     70,  180, 5],
] as [$name, $day, $type, $cost, $cal, $prep]) {
    create_meal($pdo, $bilal, [
        'name' => $name, 'day' => $day, 'type' => $type,
        'cost' => $cost, 'calories' => $cal, 'prep' => $prep,
    ]);
}

echo "Seeded 2 users and " . (int) $pdo->query('SELECT COUNT(*) FROM meals')->fetchColumn() . " meals.\n";
echo "Sign in with ayesha@example.com / Student#2026\n";
