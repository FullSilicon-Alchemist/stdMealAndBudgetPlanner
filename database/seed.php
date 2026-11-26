<?php
declare(strict_types=1);

/**
 *   php database/seed.php                    create tables, add the default account if the DB is empty
 *   php database/seed.php --fresh            delete the database file first, then rebuild
 *   php database/seed.php --with-test-user   also add a second user (used by the automated tests)
 *
 * Default account: mharoonabid@gmail.com (name "Haroon") with the 10 sample meals.
 * The password is never stored in the code. It is taken, in this order, from:
 *   1. the SEED_PASSWORD environment variable,
 *   2. a hidden prompt when you run the script in a terminal,
 *   3. a random password that is printed once (when run without a terminal).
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

const DEFAULT_EMAIL = 'mharoonabid@gmail.com';
const DEFAULT_NAME  = 'Haroon';

/** Read a line from the terminal without echoing it (falls back to visible input where stty is missing). */
function prompt_hidden(string $label): string
{
    echo $label;
    $hidden = DIRECTORY_SEPARATOR === '/' && is_string(shell_exec('stty -echo 2>/dev/null'));
    $line = fgets(STDIN);
    if ($hidden) {
        shell_exec('stty echo 2>/dev/null');
        echo "\n";
    }
    return $line === false ? '' : trim($line);
}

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

/* ---------- choose the password ---------- */
$password = getenv('SEED_PASSWORD');
$generated = false;
if (!is_string($password) || $password === '') {
    $password = '';
    if (stream_isatty(STDIN)) {
        $password = prompt_hidden('Choose a password for ' . DEFAULT_EMAIL . ' (8+ chars, a letter and a number; Enter for a random one): ');
    }
    if ($password === '') {
        $password = 'Pw-' . bin2hex(random_bytes(5)) . 'a1';
        $generated = true;
    }
}

[, $errors] = validate_registration(['display_name' => DEFAULT_NAME, 'email' => DEFAULT_EMAIL, 'password' => $password]);
if ($errors !== []) {
    fwrite(STDERR, 'Cannot create the account: ' . implode(' ', $errors) . "\n");
    exit(1);
}

/* ---------- default account + the ten sample meals ---------- */
$owner = create_user($pdo, DEFAULT_EMAIL, DEFAULT_NAME, $password);
load_sample_meals($pdo, $owner);
$users = 1;

/* ---------- optional second user, only for ownership tests ---------- */
if (in_array('--with-test-user', $argv, true)) {
    $bilal = create_user($pdo, 'bilal@example.com', 'Bilal', 'Hostel#2026');
    foreach ([
        ['Paratha roll',  'Monday', 'Breakfast', 90,  380, 10],
        ['Chicken pulao', 'Monday', 'Dinner',    260, 700, 40],
        ['Fruit chaat',   'Friday', 'Snack',     70,  180, 5],
    ] as [$name, $day, $type, $cost, $cal, $prep]) {
        create_meal($pdo, $bilal, [
            'name' => $name, 'day' => $day, 'type' => $type,
            'cost' => $cost, 'calories' => $cal, 'prep' => $prep,
        ]);
    }
    $users++;
}

echo "Seeded $users user(s) and " . (int) $pdo->query('SELECT COUNT(*) FROM meals')->fetchColumn() . " meals.\n";
echo 'Sign in with ' . DEFAULT_EMAIL . ($generated ? ' / ' . $password . "   (random password, shown once: save it)\n" : "\n");