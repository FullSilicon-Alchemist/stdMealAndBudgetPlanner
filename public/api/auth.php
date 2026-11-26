<?php
declare(strict_types=1);

/**
 * POST /api/auth.php   body: { "action": "register" | "login" | "logout", ... }
 */
require __DIR__ . '/../../src/bootstrap.php';

route([
    'POST' => static function (): void {
        require_csrf();
        $body   = read_json_body();
        $action = $body['action'] ?? null;
        $pdo    = db();

        if ($action === 'register') {
            [$clean, $errors] = validate_registration($body);
            if ($errors !== []) {
                fail(422, 'validation_failed', 'Please fix the highlighted fields.', $errors);
            }
            if (find_user_by_email($pdo, $clean['email']) !== null) {
                fail(409, 'email_taken', 'That email is already registered.', ['email' => 'That email is already registered.']);
            }
            try {
                $id = create_user($pdo, $clean['email'], $clean['display_name'], $clean['password']);
            } catch (PDOException $e) {
                if ($e->getCode() === '23000') { // lost a race with another registration
                    fail(409, 'email_taken', 'That email is already registered.', ['email' => 'That email is already registered.']);
                }
                throw $e;
            }
            login_user($id);
            ok(['user' => public_user(find_user($pdo, $id)), 'csrf' => csrf_token()], 201);
        }

        if ($action === 'login') {
            login_throttle_check();
            $email    = is_string($body['email'] ?? null) ? strtolower(trim($body['email'])) : '';
            $password = is_string($body['password'] ?? null) ? $body['password'] : '';
            if ($email === '' || $password === '') {
                $missing = [];
                if ($email === '') {
                    $missing['email'] = 'Email is required.';
                }
                if ($password === '') {
                    $missing['password'] = 'Password is required.';
                }
                fail(422, 'validation_failed', 'Enter your email and password.', $missing);
            }

            $user = find_user_by_email($pdo, $email);
            // Always run password_verify so response time does not reveal whether the email exists.
            $hash = $user['password_hash'] ?? '$2y$10$pZ0zP8RSvgMazfyPKmaVQO4xpTlqmY0TEQt6pXlVPNBmqDg/GDDuq';
            $valid = password_verify($password, $hash) && $user !== null;

            login_throttle_record($valid);
            if (!$valid) {
                fail(401, 'invalid_credentials', 'Email or password is incorrect.');
            }
            login_user((int) $user['id']);
            ok(['user' => public_user($user), 'csrf' => csrf_token()]);
        }

        if ($action === 'logout') {
            logout_user();
            ok(['user' => null, 'csrf' => csrf_token()]);
        }

        fail(422, 'unknown_action', 'Unknown action.');
    },
]);
