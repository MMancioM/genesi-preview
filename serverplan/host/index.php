<?php
declare(strict_types=1);
// Only render the static app uploaded by the preview workflow.
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: private, no-store');
header('Content-Type: text/html; charset=utf-8');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()');
header('Strict-Transport-Security: max-age=86400');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'");
header('X-Content-Type-Options: nosniff');
$page = @file_get_contents(__DIR__ . '/site/index.html');
if ($page === false) {
    http_response_code(503);
    header('Retry-After: 60');
    exit('GENESI');
}
$country = $_SERVER['GEOIP_COUNTRY_CODE'] ?? $_SERVER['GEOIP2_COUNTRY_CODE'] ?? '';
if (preg_match('/^[A-Z]{2}$/D', $country) && $country !== 'XX') {
    $language = $country === 'IT' ? 'it' : 'en';
    $page = str_replace('<html lang="it">', '<html lang="it" data-default-language="'.$language.'">', $page);
}
echo $page;
