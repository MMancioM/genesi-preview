<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('zend.exception_ignore_args','1');
umask(0077);
const ORIGIN = 'https://preview.genesimusic.com';
const CONFIG = __DIR__.'/credentials.json';
const FILES = __DIR__.'/uploads';
const SESSION_NAME = '__Host-genesi';
const LIMIT_BYTES = 90 * 1024 * 1024;

final class Problem extends RuntimeException {}
function check(bool $ok, string $msg='Dati non validi.', int $status=400): void {
    if (!$ok) throw new Problem($msg,$status);
}
function encode(mixed $v): string {
    return json_encode($v,JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
}
function decode(string $text): array {
    $data=json_decode($text,true,32);
    check(is_array($data),'Formato non valido.');
    return $data;
}
function reply(array $result,int $status=200): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo encode($result);
    exit;
}
function guard(bool $api=false): void {
    header('Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()');
    header('Strict-Transport-Security: max-age=86400');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
    header('X-Robots-Tag: noindex, nofollow');
    header('Cache-Control: private, no-store');
    header('X-Frame-Options: DENY');
    header("Content-Security-Policy: default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self' data: blob: https://i.scdn.co https://image-cdn-ak.spotifycdn.com https://image-cdn-fa.spotifycdn.com https://i.ytimg.com https://www.beatstats.com https://linkstorage.linkfire.com; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
    set_exception_handler(function(Throwable $e){
        if($e instanceof Problem) reply(['error'=>$e->getMessage()],$e->getCode());
        error_log('[GENESI] '.get_class($e).' '.basename($e->getFile()).':'.$e->getLine());
        reply(['error'=>'Servizio temporaneamente non disponibile.'],503);
    });
    check(!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS']!=='off' &&
        'https://'.($_SERVER['HTTP_HOST']??'')===ORIGIN,'Usa il dominio HTTPS di Studio.',403);
    if ($api) {
        check(($_SERVER['HTTP_X_GENESI_STUDIO']??'')==='1' &&
            ($_SERVER['HTTP_SEC_FETCH_SITE']??'same-origin')==='same-origin' &&
            ($_SERVER['HTTP_ORIGIN']??'')===ORIGIN,'Richiesta non autorizzata.',403);
        check($_SERVER['REQUEST_METHOD']==='POST','Metodo non consentito.',405);
    }
}
function input(int $max=65536): array {
    check(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]==='application/json','Formato non valido.',415);
    $s=file_get_contents('php://input',false,null,0,$max+1);
    check(is_string($s) && strlen($s)<=$max,'Richiesta troppo grande.',413);
    return decode($s);
}
function config(): array {
    static $data;
    check(is_file(CONFIG),'Configurazione in corso.',503);
    return $data??=decode(file_get_contents(CONFIG));
}
function connectDb(array $c): PDO {
    return new PDO('mysql:host=localhost;dbname='.$c['db'].';charset=utf8mb4',$c['user'],$c['password'],[
        PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,
        PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC
    ]);
}
function sql(PDO $db,string $q,array $args=[]): PDOStatement {
    $s=$db->prepare($q);
    $s->execute($args);
    return $s;
}
function locked(PDO $db): string {
    return $db->inTransaction() && $db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' FOR UPDATE':'';
}
function transaction(PDO $db, callable $fn): mixed {
    $db->beginTransaction();
    try { $value=$fn(); $db->commit(); return $value; }
    catch (Throwable $e) { if($db->inTransaction()) $db->rollBack(); throw $e; }
}
function state(PDO $db,string $name): array {
    $data=sql($db,'SELECT payload FROM genesi_state WHERE name=?'.locked($db),[$name])->fetchColumn();
    check($data!==false,'Archivio non inizializzato.',503);
    return decode($data);
}
function saveState(PDO $db,string $name,array $data): void {
    sql($db,'UPDATE genesi_state SET payload=? WHERE name=?',[encode($data),$name]);
}
function nowMs(): int { return (int)floor(microtime(true)*1000); }
function nextRevision(int $old): int {return max($old+1,nowMs());}
function writePrivate(string $path,string $s): void {
    $temp=$path.'.'.bin2hex(random_bytes(12));
    try {
        check(file_put_contents($temp,$s,LOCK_EX)===strlen($s) && rename($temp,$path),'Salvataggio non riuscito.',503);
    } finally { if(is_file($temp)) unlink($temp); }
}

if(PHP_SAPI!=='cli'){
    require_once __DIR__.'/security.php';
    register_shutdown_function('monitorSecurity');
}
