<?php
declare(strict_types=1);

/**
 * Server-side validation. The browser's own validation is only a convenience;
 * these functions are what actually decides whether data is accepted.
 * Each returns [cleanValues, errorsByField].
 */

const DAYS  = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const SORTS = ['week', 'cost-asc', 'cost-desc', 'calories-desc'];

/** Letters, digits, space and a few punctuation marks. Same rule as the HTML pattern. */
const TEXT_PATTERN = '/^[\p{L}\p{N} ,.\'&+]+$/u';

/** Accept 12 or "12" (whole numbers only) inside [min, max]; otherwise null. */
function whole_number(mixed $value, int $min, int $max): ?int
{
    if (is_string($value) && preg_match('/^-?\d{1,9}$/', trim($value)) === 1) {
        $value = (int) trim($value);
    }
    if (!is_int($value) || $value < $min || $value > $max) {
        return null;
    }
    return $value;
}

/** Length in characters (not bytes). Uses PCRE, so the mbstring extension is not required. */
function char_length(string $text): int
{
    return preg_match_all('/./su', $text);
}

function clean_text(mixed $value): ?string
{
    if (!is_string($value) || preg_match('//u', $value) !== 1) {
        return null; // not a string, or not valid UTF-8
    }
    $collapsed = preg_replace('/\s+/u', ' ', trim($value));
    return is_string($collapsed) ? $collapsed : null;
}

function validate_meal(array $in): array
{
    $errors = [];
    $clean  = [];

    $name = clean_text($in['name'] ?? null);
    if ($name === null || $name === '') {
        $errors['name'] = 'Meal name is required.';
    } elseif (char_length($name) < 2 || char_length($name) > 40) {
        $errors['name'] = 'Meal name must be 2 to 40 characters.';
    } elseif (preg_match(TEXT_PATTERN, $name) !== 1) {
        $errors['name'] = "Use only letters, numbers, spaces and . , ' & +";
    } else {
        $clean['name'] = $name;
    }

    $day = $in['day'] ?? null;
    if (!is_string($day) || !in_array($day, DAYS, true)) {
        $errors['day'] = 'Choose a day of the week.';
    } else {
        $clean['day'] = $day;
    }

    $type = $in['type'] ?? null;
    if (!is_string($type) || !in_array($type, TYPES, true)) {
        $errors['type'] = 'Choose Breakfast, Lunch, Dinner or Snack.';
    } else {
        $clean['type'] = $type;
    }

    $cost = whole_number($in['cost'] ?? null, 0, 5000);
    if ($cost === null) {
        $errors['cost'] = 'Cost must be a whole number from 0 to 5000.';
    } else {
        $clean['cost'] = $cost;
    }

    $calories = whole_number($in['calories'] ?? null, 50, 3000);
    if ($calories === null) {
        $errors['calories'] = 'Calories must be a whole number from 50 to 3000.';
    } else {
        $clean['calories'] = $calories;
    }

    $prepRaw = $in['prep'] ?? null;
    if ($prepRaw === null || $prepRaw === '') {
        $clean['prep'] = 0; // optional field
    } else {
        $prep = whole_number($prepRaw, 0, 240);
        if ($prep === null) {
            $errors['prep'] = 'Prep time must be a whole number from 0 to 240 minutes.';
        } else {
            $clean['prep'] = $prep;
        }
    }

    return [$clean, $errors];
}

function validate_budget(array $in): array
{
    $budget = whole_number($in['budget'] ?? null, 100, 100000);
    if ($budget === null) {
        return [[], ['budget' => 'Budget must be a whole number from 100 to 100,000.']];
    }
    return [['budget' => $budget], []];
}

function validate_registration(array $in): array
{
    $errors = [];
    $clean  = [];

    $name = clean_text($in['display_name'] ?? null);
    if ($name === null || char_length($name) < 2 || char_length($name) > 40) {
        $errors['display_name'] = 'Name must be 2 to 40 characters.';
    } elseif (preg_match(TEXT_PATTERN, $name) !== 1) {
        $errors['display_name'] = "Use only letters, numbers, spaces and . , ' & +";
    } else {
        $clean['display_name'] = $name;
    }

    $email = is_string($in['email'] ?? null) ? strtolower(trim($in['email'])) : '';
    if ($email === '' || strlen($email) > 120 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
        $errors['email'] = 'Enter a valid email address.';
    } else {
        $clean['email'] = $email;
    }

    $password = $in['password'] ?? null;
    if (!is_string($password) || strlen($password) < 8 || strlen($password) > 72) {
        $errors['password'] = 'Password must be 8 to 72 characters.';
    } elseif (preg_match('/[A-Za-z]/', $password) !== 1 || preg_match('/\d/', $password) !== 1) {
        $errors['password'] = 'Password needs at least one letter and one number.';
    } else {
        $clean['password'] = $password;
    }

    return [$clean, $errors];
}

/** Validate the query string of GET /api/meals.php. */
function validate_filters(array $query): array
{
    $errors = [];
    $clean  = ['q' => '', 'day' => 'all', 'type' => 'all', 'max' => null, 'sort' => 'week'];

    if (isset($query['q'])) {
        $q = clean_text($query['q']);
        if ($q === null || char_length($q) > 40) {
            $errors['q'] = 'Search text must be 40 characters or fewer.';
        } else {
            $clean['q'] = $q;
        }
    }
    if (isset($query['day']) && $query['day'] !== 'all') {
        if (!is_string($query['day']) || !in_array($query['day'], DAYS, true)) {
            $errors['day'] = 'Unknown day.';
        } else {
            $clean['day'] = $query['day'];
        }
    }
    if (isset($query['type']) && $query['type'] !== 'all') {
        if (!is_string($query['type']) || !in_array($query['type'], TYPES, true)) {
            $errors['type'] = 'Unknown meal type.';
        } else {
            $clean['type'] = $query['type'];
        }
    }
    if (isset($query['max']) && $query['max'] !== '') {
        $max = whole_number($query['max'], 0, 1000000);
        if ($max === null) {
            $errors['max'] = 'Max cost must be a whole number of 0 or more.';
        } else {
            $clean['max'] = $max;
        }
    }
    if (isset($query['sort'])) {
        if (!is_string($query['sort']) || !in_array($query['sort'], SORTS, true)) {
            $errors['sort'] = 'Unknown sort option.';
        } else {
            $clean['sort'] = $query['sort'];
        }
    }

    return [$clean, $errors];
}