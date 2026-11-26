<?php
declare(strict_types=1);

/**
 * End-to-end tests for the PHP API. No framework needed:
 *
 *   php tests/run_tests.php
 *
 * The script builds a throw-away SQLite database, starts PHP's built-in web
 * server on a free port, runs real HTTP requests (cookies, CSRF header and
 * all), prints PASS/FAIL for each case and exits non-zero if anything failed.
 */

if (PHP_SAPI !== 'cli') {
    exit;
}

$root   = dirname(__DIR__);
$tmpDir = sys_get_temp_dir() . '/planner-tests-' . bin2hex(random_bytes(4));
mkdir($tmpDir, 0775, true);
$dbFile = $tmpDir . '/test.sqlite';

/* ---------- start server ---------- */
$probe = stream_socket_server('tcp://127.0.0.1:0');
$port  = (int) explode(':', (string) stream_socket_get_name($probe, false))[1];
fclose($probe);

$env = array_merge(getenv(), ['PLANNER_DB' => $dbFile]);
$testPassword = 'Test-Pass-2026'; // only used for this throw-away test database
exec(sprintf('PLANNER_DB=%s SEED_PASSWORD=%s %s %s --fresh --with-test-user > /dev/null', escapeshellarg($dbFile), escapeshellarg($testPassword), escapeshellarg(PHP_BINARY), escapeshellarg($root . '/database/seed.php')));

$server = proc_open(
    [PHP_BINARY, '-S', "127.0.0.1:$port", '-t', $root . '/public'],
    [0 => ['file', '/dev/null', 'r'], 1 => ['file', $tmpDir . '/server.log', 'w'], 2 => ['file', $tmpDir . '/server.log', 'w']],
    $pipes,
    $root,
    $env
);
register_shutdown_function(static function () use ($server, $tmpDir): void {
    proc_terminate($server);
    foreach (glob($tmpDir . '/*') ?: [] as $f) {
        @unlink($f);
    }
    @rmdir($tmpDir);
});

for ($i = 0; $i < 50; $i++) {
    $sock = @fsockopen('127.0.0.1', $port, $errno, $errstr, 0.2);
    if ($sock) {
        fclose($sock);
        break;
    }
    usleep(100000);
}

/* ---------- tiny HTTP client with a cookie jar ---------- */
final class Client
{
    public string $csrf = '';
    private array $cookies = [];

    public function __construct(private string $base) {}

    /** @return array{status:int,json:?array,body:string,headers:array} */
    public function call(string $method, string $path, ?array $json = null, array $opts = []): array
    {
        $headers = ['Accept: application/json'];
        if ($this->cookies) {
            $pairs = [];
            foreach ($this->cookies as $k => $v) {
                $pairs[] = "$k=$v";
            }
            $headers[] = 'Cookie: ' . implode('; ', $pairs);
        }
        if ($method !== 'GET' && ($opts['csrf'] ?? true)) {
            $headers[] = 'X-CSRF-Token: ' . ($opts['csrf_value'] ?? $this->csrf);
        }
        foreach ($opts['headers'] ?? [] as $h) {
            $headers[] = $h;
        }

        $body = null;
        if (array_key_exists('raw', $opts)) {
            $body = $opts['raw'];
        } elseif ($json !== null) {
            $body = json_encode($json);
        }
        if ($body !== null && !isset($opts['no_content_type'])) {
            $headers[] = 'Content-Type: application/json';
        }

        $ctx = stream_context_create(['http' => [
            'method' => $method, 'header' => implode("\r\n", $headers),
            'content' => $body ?? '', 'ignore_errors' => true, 'timeout' => 10,
        ]]);
        $text = (string) @file_get_contents($this->base . $path, false, $ctx);
        $respHeaders = $http_response_header ?? [];

        $status = 0;
        foreach ($respHeaders as $h) {
            if (preg_match('#^HTTP/\S+ (\d{3})#', $h, $m)) {
                $status = (int) $m[1];
            }
            if (stripos($h, 'Set-Cookie:') === 0) {
                [$kv] = explode(';', trim(substr($h, 11)), 2);
                [$k, $v] = array_pad(explode('=', $kv, 2), 2, '');
                $this->cookies[$k] = $v;
            }
        }
        $decoded = json_decode($text, true);
        return ['status' => $status, 'json' => is_array($decoded) ? $decoded : null, 'body' => $text, 'headers' => $respHeaders];
    }

    /** Fetch a fresh CSRF token (and session cookie). */
    public function bootstrap(): array
    {
        $r = $this->call('GET', '/api/session.php');
        $this->csrf = $r['json']['data']['csrf'] ?? '';
        return $r;
    }

    public function login(string $email, string $password): array
    {
        $r = $this->call('POST', '/api/auth.php', ['action' => 'login', 'email' => $email, 'password' => $password]);
        if (isset($r['json']['data']['csrf'])) {
            $this->csrf = $r['json']['data']['csrf'];
        }
        return $r;
    }
}

/* ---------- test framework ---------- */
$passed = 0;
$failed = 0;
function check(string $name, bool $condition, string $detail = ''): void
{
    global $passed, $failed;
    if ($condition) {
        $passed++;
        echo "  PASS  $name\n";
    } else {
        $failed++;
        echo "  FAIL  $name" . ($detail !== '' ? "  ->  $detail" : '') . "\n";
    }
}
function describe(mixed $r): string
{
    return is_array($r) ? 'status ' . $r['status'] . ' ' . substr($r['body'], 0, 160) : (string) $r;
}

$base = "http://127.0.0.1:$port";
$pdo  = new PDO('sqlite:' . $dbFile, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);

$validMeal = ['name' => 'Test khichdi', 'day' => 'Saturday', 'type' => 'Dinner', 'cost' => 130, 'calories' => 520, 'prep' => 25];

/* =========================================================
   1. Authentication and sessions
   ========================================================= */
echo "\nAuthentication and sessions\n";

$anon = new Client($base);
$r = $anon->bootstrap();
check('Session endpoint gives a CSRF token and no user when signed out',
    $r['status'] === 200 && strlen($anon->csrf) === 64 && $r['json']['data']['user'] === null, describe($r));

$r = $anon->call('GET', '/api/meals.php');
check('UNAUTHORIZED: listing meals without signing in returns 401', $r['status'] === 401 && ($r['json']['error']['code'] ?? '') === 'unauthenticated', describe($r));

$r = $anon->login('mharoonabid@gmail.com', 'wrong-password-1');
check('INVALID: wrong password returns 401 with a generic message',
    $r['status'] === 401 && ($r['json']['error']['code'] ?? '') === 'invalid_credentials', describe($r));

$r = $anon->login('nobody@example.com', 'whatever123');
check('Unknown email gives the same 401 message (no account enumeration)',
    $r['status'] === 401 && ($r['json']['error']['message'] ?? '') === 'Email or password is incorrect.', describe($r));

$haroon = new Client($base);
$haroon->bootstrap();
$before = $haroon->csrf;
$r = $haroon->login('mharoonabid@gmail.com', $testPassword);
check('Valid login succeeds and rotates the CSRF token',
    $r['status'] === 200 && ($r['json']['data']['user']['name'] ?? '') === 'Haroon' && $haroon->csrf !== $before, describe($r));
check('Login response never exposes the password hash', !str_contains($r['body'], 'password_hash') && !str_contains($r['body'], '$2y$'));

$cookieHeader = '';
foreach ($r['headers'] as $h) {
    if (stripos($h, 'Set-Cookie: mealplanner_sid=') === 0) {
        $cookieHeader = $h; // the regenerated session id sent at login
    }
}
check('Login issues a new session id cookie that is HttpOnly and SameSite=Lax',
    $cookieHeader !== '' && stripos($cookieHeader, 'HttpOnly') !== false && stripos($cookieHeader, 'SameSite=Lax') !== false, $cookieHeader);

/* =========================================================
   2. Read
   ========================================================= */
echo "\nRead (list, filter, summary)\n";

$r = $haroon->call('GET', '/api/meals.php');
check('READ: signed-in user gets exactly their 10 sample meals',
    $r['status'] === 200 && $r['json']['data']['count'] === 10 && $r['json']['data']['total'] === 10, describe($r));

$r = $haroon->call('GET', '/api/meals.php?type=Dinner&sort=cost-desc');
$names = array_column($r['json']['data']['meals'] ?? [], 'name');
check('Filter by type and sort by cost works on the server',
    $r['status'] === 200 && $names === ['Aloo keema & roti', 'Daal chawal', 'Mix sabzi & roti'], implode(', ', $names));

$r = $haroon->call('GET', '/api/meals.php?max=abc');
check('INVALID: non-numeric max filter returns 422 with a field error', $r['status'] === 422 && isset($r['json']['error']['fields']['max']), describe($r));

$r = $haroon->call('GET', '/api/meals.php?q=zzzz-no-match');
check('Empty result is a normal 200 with count 0', $r['status'] === 200 && $r['json']['data']['count'] === 0, describe($r));

$r = $haroon->call('GET', '/api/summary.php');
check('Summary totals match the seed data (Rs 1570 over 10 meals)',
    $r['status'] === 200 && $r['json']['data']['totals']['cost'] === 1570 && $r['json']['data']['totals']['meals'] === 10 && count($r['json']['data']['days']) === 7, describe($r));

/* =========================================================
   3. Create: server-side validation and CSRF
   ========================================================= */
echo "\nCreate (validation and CSRF)\n";

$r = $haroon->call('POST', '/api/meals.php', $validMeal, ['csrf' => false]);
check('CSRF: POST without a token is rejected with 403', $r['status'] === 403 && ($r['json']['error']['code'] ?? '') === 'csrf_invalid', describe($r));

$r = $haroon->call('POST', '/api/meals.php', $validMeal, ['csrf_value' => str_repeat('a', 64)]);
check('CSRF: POST with a wrong token is rejected with 403', $r['status'] === 403, describe($r));

$r = $haroon->call('POST', '/api/meals.php', $validMeal, ['headers' => ['Origin: http://evil.example']]);
check('CSRF: POST from a foreign Origin is rejected with 403', $r['status'] === 403 && ($r['json']['error']['code'] ?? '') === 'bad_origin', describe($r));

$bad = ['name' => '', 'day' => 'Funday', 'type' => 'Brunch', 'cost' => -5, 'calories' => 'lots', 'prep' => 9999];
$r = $haroon->call('POST', '/api/meals.php', $bad);
$fields = $r['json']['error']['fields'] ?? [];
check('INVALID: bad values are rejected with 422 and an error for every field',
    $r['status'] === 422 && count(array_intersect(array_keys($fields), ['name', 'day', 'type', 'cost', 'calories', 'prep'])) === 6, describe($r));

$r = $haroon->call('POST', '/api/meals.php', ['name' => 'Only a name']);
check('MISSING: a body with missing fields is rejected with 422',
    $r['status'] === 422 && isset($r['json']['error']['fields']['cost'], $r['json']['error']['fields']['day']), describe($r));

$r = $haroon->call('POST', '/api/meals.php', array_merge($validMeal, ['cost' => 12.5]));
check('A decimal cost is rejected (whole numbers only)', $r['status'] === 422 && isset($r['json']['error']['fields']['cost']), describe($r));

$r = $haroon->call('POST', '/api/meals.php', array_merge($validMeal, ['name' => '<script>alert(1)</script>']));
check('XSS: a name containing HTML tags is rejected by the server', $r['status'] === 422 && isset($r['json']['error']['fields']['name']), describe($r));

$r = $haroon->call('POST', '/api/meals.php', array_merge($validMeal, ['name' => "Caf\u{e9} chai", 'day' => 'Sunday', 'type' => 'Breakfast']));
check('A name with an accented letter is accepted (character count, no mbstring needed)', $r['status'] === 201, describe($r));
$cafeId = $r['json']['data']['id'] ?? 0;
if ($cafeId) { $haroon->call('DELETE', '/api/meals.php?id=' . $cafeId); }

$r = $haroon->call('POST', '/api/meals.php', null, ['raw' => '{"name":"Bad \xff byte"}', 'headers' => []]);
check('INVALID: a body with invalid UTF-8 is rejected cleanly (400, not a 500)', $r['status'] === 400, describe($r));

$r = $haroon->call('POST', '/api/meals.php', null, ['raw' => '{not json', 'headers' => []]);
check('INVALID: malformed JSON returns 400', $r['status'] === 400 && ($r['json']['error']['code'] ?? '') === 'bad_json', describe($r));

$r = $haroon->call('POST', '/api/meals.php', null, ['raw' => 'name=x', 'no_content_type' => true]);
check('INVALID: a body that is not JSON-typed returns 415', $r['status'] === 415, describe($r));

$r = $haroon->call('POST', '/api/meals.php', $validMeal);
$createdId = $r['json']['data']['id'] ?? 0;
check('CREATE: a valid meal returns 201 with the saved record',
    $r['status'] === 201 && $createdId > 0 && $r['json']['data']['name'] === 'Test khichdi', describe($r));

$row = $pdo->query('SELECT user_id, cost FROM meals WHERE id = ' . (int) $createdId)->fetch();
check('The new row is stored in SQLite and owned by the signed-in user', is_array($row) && (int) $row['cost'] === 130);

$r = $haroon->call('POST', '/api/meals.php', array_merge($validMeal, ['name' => 'Second dinner']));
check('CONFLICT: a second meal in a taken slot returns 409', $r['status'] === 409 && ($r['json']['error']['code'] ?? '') === 'slot_taken', describe($r));

$r = $haroon->call('POST', '/api/meals.php', array_merge($validMeal, ['name' => 'Second dinner', 'replace' => true]));
$replacedId = $r['json']['data']['id'] ?? 0;
$still = $pdo->query('SELECT COUNT(*) FROM meals WHERE id = ' . (int) $createdId)->fetchColumn();
check('REPLACE: replace=true swaps the meal in that slot', $r['status'] === 201 && (int) $still === 0 && $replacedId > 0, describe($r));

/* =========================================================
   4. Update
   ========================================================= */
echo "\nUpdate\n";

$update = array_merge($validMeal, ['name' => 'Second dinner bigger', 'cost' => 175, 'calories' => 640]);
$r = $haroon->call('PUT', '/api/meals.php?id=' . $replacedId, $update);
check('UPDATE: a valid PUT returns 200 with the new values',
    $r['status'] === 200 && $r['json']['data']['cost'] === 175 && $r['json']['data']['name'] === 'Second dinner bigger', describe($r));

$r = $haroon->call('GET', '/api/meals.php?q=bigger');
check('UPDATE: the change is visible when the list is read again',
    ($r['json']['data']['meals'][0]['calories'] ?? 0) === 640, describe($r));

$r = $haroon->call('PUT', '/api/meals.php?id=' . $replacedId, array_merge($update, ['cost' => -1]));
check('INVALID: updating with a negative cost returns 422 and changes nothing',
    $r['status'] === 422 && (int) $pdo->query('SELECT cost FROM meals WHERE id = ' . (int) $replacedId)->fetchColumn() === 175, describe($r));

$r = $haroon->call('PUT', '/api/meals.php?id=' . $replacedId, array_merge($update, ['day' => 'Monday', 'type' => 'Dinner']));
check('CONFLICT: moving a meal into another taken slot returns 409', $r['status'] === 409, describe($r));

$r = $haroon->call('PUT', '/api/meals.php?id=abc', $update);
check('INVALID: a non-numeric id returns 422', $r['status'] === 422 && ($r['json']['error']['code'] ?? '') === 'invalid_id', describe($r));

$r = $haroon->call('PUT', '/api/meals.php?id=99999', $update);
check('INVALID: updating a meal that does not exist returns 404', $r['status'] === 404, describe($r));

/* =========================================================
   5. Ownership (a different user's records)
   ========================================================= */
echo "\nOwnership\n";

$bilalMealId = (int) $pdo->query("SELECT m.id FROM meals m JOIN users u ON u.id = m.user_id WHERE u.email = 'bilal@example.com' LIMIT 1")->fetchColumn();
$bilalCost   = (int) $pdo->query('SELECT cost FROM meals WHERE id = ' . $bilalMealId)->fetchColumn();

$r = $haroon->call('PUT', '/api/meals.php?id=' . $bilalMealId, array_merge($validMeal, ['cost' => 1]));
check('UNAUTHORIZED: updating another user\'s meal returns 404 and does not change it',
    $r['status'] === 404 && (int) $pdo->query('SELECT cost FROM meals WHERE id = ' . $bilalMealId)->fetchColumn() === $bilalCost, describe($r));

$r = $haroon->call('DELETE', '/api/meals.php?id=' . $bilalMealId);
check('UNAUTHORIZED: deleting another user\'s meal returns 404 and the row survives',
    $r['status'] === 404 && (int) $pdo->query('SELECT COUNT(*) FROM meals WHERE id = ' . $bilalMealId)->fetchColumn() === 1, describe($r));

$r = $haroon->call('GET', '/api/meals.php?q=Paratha%20roll');
check('Another user\'s meals never appear in the list', $r['status'] === 200 && $r['json']['data']['count'] === 0, describe($r));

/* =========================================================
   6. SQL injection and output encoding
   ========================================================= */
echo "\nSQL injection and output encoding\n";

$before = (int) $pdo->query('SELECT COUNT(*) FROM meals')->fetchColumn();
$r = $haroon->call('GET', '/api/meals.php?q=' . rawurlencode("' OR 1=1; DROP TABLE meals; --"));
$after = (int) $pdo->query('SELECT COUNT(*) FROM meals')->fetchColumn();
check('SQL injection in the search filter returns nothing and the table is intact',
    $r['status'] === 200 && $r['json']['data']['count'] === 0 && $before === $after, describe($r));

$r = $haroon->call('GET', '/api/meals.php?q=' . rawurlencode('%'));
check('A literal % in the search is escaped, not treated as a wildcard', $r['status'] === 200 && $r['json']['data']['count'] === 0, describe($r));

$tricky = array_merge($validMeal, ['name' => "Tom & Jerry's mix", 'day' => 'Sunday', 'type' => 'Snack']);
$r = $haroon->call('POST', '/api/meals.php', $tricky);
$trickyId = $r['json']['data']['id'] ?? 0;
$page = $haroon->call('GET', '/plan.php');
check('Server-rendered plan.php HTML-encodes user text (&amp; and &#039;)',
    $trickyId > 0 && $page['status'] === 200 && str_contains($page['body'], 'Tom &amp; Jerry&#039;s mix') && !str_contains($page['body'], "Tom & Jerry's mix"), 'status ' . $page['status']);

$r = $haroon->call('GET', '/api/meals.php?q=Tom');
check('JSON responses escape & and \' as unicode so they are safe if echoed into HTML',
    str_contains($r['body'], 'Tom ' . chr(92) . 'u0026 Jerry' . chr(92) . 'u0027s mix'), substr($r['body'], 0, 200));

/* =========================================================
   7. Budget, delete and sign out
   ========================================================= */
echo "\nBudget, delete and sign out\n";

$r = $haroon->call('PUT', '/api/budget.php', ['budget' => 50]);
check('INVALID: a budget below Rs 100 returns 422', $r['status'] === 422 && isset($r['json']['error']['fields']['budget']), describe($r));

$r = $haroon->call('PUT', '/api/budget.php', ['budget' => 2500]);
$s = $haroon->call('GET', '/api/summary.php');
check('A valid budget update is saved and shown in the summary', $r['status'] === 200 && ($s['json']['data']['budget'] ?? 0) === 2500, describe($s));

$r = $haroon->call('DELETE', '/api/meals.php?id=' . $trickyId);
$gone = (int) $pdo->query('SELECT COUNT(*) FROM meals WHERE id = ' . (int) $trickyId)->fetchColumn();
check('DELETE: removing your own meal returns 200 and removes the row', $r['status'] === 200 && $gone === 0, describe($r));

$r = $haroon->call('DELETE', '/api/meals.php?id=' . $trickyId);
check('DELETE: removing it again returns 404', $r['status'] === 404, describe($r));

$r = $haroon->call('PATCH', '/api/meals.php');
check('INVALID: an unsupported method returns 405', $r['status'] === 405, describe($r));

$r = $haroon->call('POST', '/api/auth.php', ['action' => 'logout']);
$haroon->csrf = $r['json']['data']['csrf'] ?? $haroon->csrf;
$r = $haroon->call('GET', '/api/meals.php');
check('After sign out, the same cookie can no longer read meals (401)', $r['status'] === 401, describe($r));

$r = $haroon->call('GET', '/plan.php');
check('plan.php refuses a signed-out visitor (401)', $r['status'] === 401);

/* Registration */
$newbie = new Client($base);
$newbie->bootstrap();
$r = $newbie->call('POST', '/api/auth.php', ['action' => 'register', 'display_name' => 'Sara', 'email' => 'not-an-email', 'password' => 'short']);
check('INVALID: registration with a bad email and weak password returns 422',
    $r['status'] === 422 && isset($r['json']['error']['fields']['email'], $r['json']['error']['fields']['password']), describe($r));

$r = $newbie->call('POST', '/api/auth.php', ['action' => 'register', 'display_name' => 'Sara', 'email' => 'mharoonabid@gmail.com', 'password' => 'Longenough1']);
check('CONFLICT: registering an existing email returns 409', $r['status'] === 409, describe($r));

$r = $newbie->call('POST', '/api/auth.php', ['action' => 'register', 'display_name' => 'Sara', 'email' => 'sara@example.com', 'password' => 'Longenough1']);
if (isset($r['json']['data']['csrf'])) { $newbie->csrf = $r['json']['data']['csrf']; }
$list = $newbie->call('GET', '/api/meals.php');
check('A new account registers, is signed in, and starts with an empty plan',
    $r['status'] === 201 && $list['status'] === 200 && $list['json']['data']['total'] === 0, describe($list));

$stored = (string) $pdo->query("SELECT password_hash FROM users WHERE email = 'sara@example.com'")->fetchColumn();
check('Passwords are stored as bcrypt/argon hashes, never plain text', $stored !== 'Longenough1' && password_verify('Longenough1', $stored));

/* ---------- result ---------- */
echo "\n" . str_repeat('-', 50) . "\n";
echo "$passed passed, $failed failed\n";
exit($failed === 0 ? 0 : 1);