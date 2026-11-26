<?php
declare(strict_types=1);

/**
 * GET /plan.php - printable, server-rendered copy of the signed-in user's plan.
 * Every user-controlled value goes through e() (htmlspecialchars) before it is
 * written into the HTML.
 */
require __DIR__ . '/../src/bootstrap.php';

header('Content-Type: text/html; charset=utf-8');
header("Content-Security-Policy: default-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'");
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

$id = current_user_id();
$user = $id === null ? null : find_user(db(), $id);

if ($user === null) {
    http_response_code(401);
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Sign in required</title>'
       . '<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="styles.css"></head>'
       . '<body><main class="container print-page"><h1>Sign in required</h1>'
       . '<p>Please <a href="./">sign in</a> to see your printable plan.</p></main></body></html>';
    exit;
}

$pdo      = db();
$meals    = list_meals($pdo, (int) $user['id'], ['q' => '', 'day' => 'all', 'type' => 'all', 'max' => null, 'sort' => 'week']);
$summary  = plan_summary($pdo, (int) $user['id']);
$total    = $summary['totals']['cost'];
$budget   = $summary['budget'];
$leftover = $budget - $total;
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Weekly meal plan - <?= e($user['display_name']) ?></title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main class="container print-page">
    <h1>Weekly meal plan for <?= e($user['display_name']) ?></h1>
    <p>
      Budget: <strong>Rs <?= number_format($budget) ?></strong> &middot;
      Planned: <strong>Rs <?= number_format($total) ?></strong> &middot;
      <?= $leftover >= 0 ? 'Left' : 'Over by' ?>: <strong>Rs <?= number_format(abs($leftover)) ?></strong>
    </p>

    <?php if ($meals === []): ?>
      <p class="empty">No meals planned yet.</p>
    <?php else: ?>
      <div class="table-wrap">
        <table>
          <caption class="visually-hidden">All planned meals in week order</caption>
          <thead>
            <tr><th scope="col">Day</th><th scope="col">Type</th><th scope="col">Meal</th><th scope="col">Cost</th><th scope="col">Calories</th><th scope="col">Prep</th></tr>
          </thead>
          <tbody>
            <?php foreach ($meals as $m): ?>
              <tr>
                <td><?= e($m['day']) ?></td>
                <td><?= e($m['type']) ?></td>
                <th scope="row"><?= e($m['name']) ?></th>
                <td>Rs <?= (int) $m['cost'] ?></td>
                <td><?= (int) $m['calories'] ?> kcal</td>
                <td><?= (int) $m['prep'] ?> min</td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>

    <p class="no-print"><a href="./">&larr; Back to the planner</a></p>
  </main>
</body>
</html>
