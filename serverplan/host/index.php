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
$private=dirname(__DIR__).'/genesi-control';
require $private.'/core.php';
require $private.'/catalog.php';
require $private.'/seo.php';
$uri=explode('?',$_SERVER['REQUEST_URI'])[0];
if($uri==='/robots.txt'){
    header('Content-Type: text/plain; charset=utf-8');
    echo "User-agent: *\nDisallow: /studio/\nDisallow: /api/\nDisallow: /site/\n";
    exit;
}
try{
    $catalog=state(connectDb(config()),'catalog');
    $pages=seoPages($catalog);
}catch(Throwable $e){
    http_response_code(503);
    header('Retry-After: 60');
    exit($page);
}
if($uri==='/sitemap.xml'){
    header('Content-Type: application/xml; charset=utf-8');
    exit(seoMap($pages));
}
if(preg_match('~^/artwork/([a-z0-9-]+)\.jpg$~D',$uri,$matches)){
    foreach($pages as $row)if($row['id']===$matches[1] && str_starts_with($row['cover']??'','data:image/jpeg;base64,')){
        header('Content-Type: image/jpeg');
        exit(base64_decode(substr($row['cover'],23),true));
    }
    http_response_code(404);exit;
}
$path=trim($uri,'/');
$prefix='';
if(preg_match('~^(it|en)(?:/|$)~',$path,$matches)){
    $prefix=$matches[1];
    $path=substr($path,3);
}
$country=$_SERVER['GEOIP_COUNTRY_CODE']??$_SERVER['GEOIP2_COUNTRY_CODE']??'';
$lang=$prefix?:($country==='IT'?'it':'en');
if(!isset($pages[$path])){
    $owner=$catalog['seo']['aliases'][$path]??'';
    $next=$catalog['seo']['paths'][$owner]??null;
    if($next && isset($pages[$next])){
        header('Location: '.seoUrl($next,$prefix),true,302);
        exit;
    }
    http_response_code(404);
    exit('<title>404 | GENESI</title><a href="/">GENESI · Home</a>');
}
if($uri!=='/' && !str_ends_with($uri,'/')){
    header('Location: '.seoUrl($path,$prefix),true,302);exit;
}
$meta=seoMeta($pages[$path],$path,$lang);
$page=preg_replace('~<meta name="description"[^>]*>|<title>.*?</title>~s','',$page);
$forced=$prefix || ($country && $country!=='XX');
$page=str_replace('<html lang="it">','<html lang="'.$lang.'"'.($forced?' data-default-language="'.$lang.'"':'').'>',$page);
$page=str_replace('</head>',seoHead($meta,$path,$lang).'<style>#server-page{background:#101010;color:white;padding:2rem}#server-page a{color:inherit}</style></head>',$page);
echo str_replace('<body>','<body>'.seoBody($pages,$path,$lang,$meta),$page);
