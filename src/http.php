<?php
declare(strict_types=1);

/**
 * HTTP helpers: JSON responses, request body parsing, method routing and
 * HTML output encoding. Every API endpoint answers with the same envelope:
 *
 *   success: { "ok": true,  "data": ... }
 *   failure: { "ok": false, "error": { "code": "...", "message": "...", "fields": { "name": "..." } } }
 */

function json_response(int $status, array $payload): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    // HEX flags keep <, >, & and quotes out of the raw JSON, which is a second
    // line of defence if a response is ever echoed into HTML by mistake.
    echo json_encode(
        $payload,
        JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_UNICODE
        | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
    );
    exit;
}

function ok(mixed $data, int $status = 200): never
{
    json_response($status, ['ok' => true, 'data' => $data]);
}

/** @param array<string,string> $fields field name => message */
function fail(int $status, string $code, string $message, array $fields = []): never
{
    $error = ['code' => $code, 'message' => $message];
    if ($fields !== []) {
        $error['fields'] = $fields;
    }
    json_response($status, ['ok' => false, 'error' => $error]);
}

/** Parse the JSON request body into an associative array or stop with an error. */
function read_json_body(): array
{
    $type = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
    if ($type !== 'application/json') {
        fail(415, 'unsupported_media_type', 'Send the request body as application/json.');
    }

    $raw = file_get_contents('php://input', false, null, 0, 20001);
    if ($raw === false || $raw === '') {
        fail(400, 'bad_json', 'The request body is empty.');
    }
    if (strlen($raw) > 20000) {
        fail(413, 'too_large', 'The request body is too large.');
    }

    try {
        $data = json_decode($raw, true, 8, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        fail(400, 'bad_json', 'The request body is not valid JSON.');
    }
    if (!is_array($data) || array_is_list($data)) {
        fail(400, 'bad_json', 'The request body must be a JSON object.');
    }
    return $data;
}

/** Dispatch on the HTTP method; anything not listed gets 405. */
function route(array $handlers): void
{
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if (!isset($handlers[$method])) {
        header('Allow: ' . implode(', ', array_keys($handlers)));
        fail(405, 'method_not_allowed', 'This endpoint does not support ' . $method . '.');
    }
    $handlers[$method]();
}

/** Encode text for safe output inside HTML element content or quoted attributes. */
function e(string $text): string
{
    return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
