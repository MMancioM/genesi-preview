<?php
declare(strict_types=1);

// Separate the database from the key used to protect the second factor.
function protectSeed(string $raw,string $key): string {
    $iv=random_bytes(12);
    $cipher=openssl_encrypt($raw,'aes-256-gcm',hex2bin($key),OPENSSL_RAW_DATA,$iv,$tag,'GENESI.Studio');
    check($cipher!==false,'Configurazione non disponibile.',503);
    return base64_encode($iv.$tag.$cipher);
}
function getSeed(string $value,string $key): string {
    $v=base64_decode($value,true);
    $raw=openssl_decrypt(substr($v,28),'aes-256-gcm',hex2bin($key),OPENSSL_RAW_DATA,substr($v,0,12),substr($v,12,16),'GENESI.Studio');
    check(is_string($raw)&&strlen($raw)===20,'Configurazione non disponibile.',503);
    return $raw;
}
// A random 160-bit authenticator key. RFC 6238, 30 s, 6 digits.
function base32Key(string $bytes): string {
    $alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $bits='';
    foreach(str_split($bytes) as $ch) $bits.=sprintf('%08b',ord($ch));
    $result='';
    foreach(str_split($bits,5) as $chunk) $result.=$alphabet[bindec(str_pad($chunk,5,'0'))];
    return $result;
}
function totp(string $bytes,int $step): string {
    $mac=hash_hmac('sha1',pack('J',$step),$bytes,true);
    $n=unpack('N',substr($mac,ord($mac[19])&15,4))[1]&0x7fffffff;
    return sprintf('%06d',$n%1000000);
}
function validStep(string $secret,string $pin,int $last,int $time): int {
    $step=intdiv($time,30);
    foreach([$step,$step-1,$step+1] as $n)
        if ($n>$last && hash_equals(totp($secret,$n),$pin)) return $n;
    throw new Problem('Codice errato o già usato. Attendi il prossimo codice.',401);
}
// Both a short per-address window and a hard account cap. No raw IPs in storage.
function limitLogin(PDO $db,string $ip,string $key): void {
    $now=time();
    transaction($db,function() use($db,$now,$ip,$key) {
        sql($db,'DELETE FROM genesi_limits WHERE expires<=?',[$now]);
        sql($db,'DELETE FROM genesi_sessions WHERE expires<=?',[$now]);
        foreach([['global',60],['ip:'.$ip,12]] as [$scope,$limit]){
            $id=hash_hmac('sha256',$scope,$key);
            $n=sql($db,'SELECT attempts FROM genesi_limits WHERE digest=?'.locked($db),[$id])->fetchColumn();
            check((int)$n<$limit,'Troppi tentativi. Riprova tra 15 minuti.',429);
            if($n===false)sql($db,'INSERT INTO genesi_limits VALUES (?,?,?)',[$id,1,$now+900]);
            else sql($db,'UPDATE genesi_limits SET attempts=attempts+1 WHERE digest=?',[$id]);
        }
    });
}
function sessionDigest(): string {
    return hash('sha256',(string)($_COOKIE[SESSION_NAME]??''));
}
const IDLE_SECONDS=1800;
function signedIn(PDO $db): bool {
    if(!is_string($_COOKIE[SESSION_NAME]??null)||!preg_match('/^[a-f0-9]{64}$/D',$_COOKIE[SESSION_NAME]))return false;
    return transaction($db,function()use($db){
        $id=sessionDigest();
        $now=time();
        $end=sql($db,'SELECT expires FROM genesi_sessions WHERE digest=?'.locked($db),[$id])->fetchColumn();
        if(!$end||$end<=$now)return false;
        // A separate row expires at the absolute deadline. Existing sessions
        // get an idle clock on their first request following this upgrade.
        $clock=hash('sha256','idle:'.$id);
        $last=sql($db,'SELECT attempts FROM genesi_limits WHERE digest=?',[$clock])->fetchColumn();
        if($last!==false && $last+IDLE_SECONDS<=$now){
            sql($db,'DELETE FROM genesi_sessions WHERE digest=?',[$id]);
            return false;
        }
        if($last===false)sql($db,'INSERT INTO genesi_limits VALUES (?,?,?)',[$clock,$now,$end]);
        elseif($last<$now)sql($db,'UPDATE genesi_limits SET attempts=? WHERE digest=?',[$now,$clock]);
        return true;
    });
}
function cookieForStudio(string $value,int $expires): void {
    setcookie(SESSION_NAME,$value,['expires'=>$expires,'secure'=>true,'httponly'=>true,'path'=>'/','samesite'=>'Strict']);
}
function authenticate(PDO $db,array $data,string $action,array $cfg): array {
    limitLogin($db,$_SERVER['REMOTE_ADDR']??'unknown',$cfg['secret']);
    foreach(['email','password','pin','activation'] as $field)check(!isset($data[$field])||is_string($data[$field]));
    $email=strtolower(trim((string)($data['email']??'')));
    $pass=(string)($data['password']??'');
    check(!str_contains($pass,chr(0)));
    $pin=(string)($data['pin']??'');
    $activation=strtoupper(trim((string)($data['activation']??'')));
    $token=bin2hex(random_bytes(32));
    $end=time()+8*3600;
    $result=transaction($db,function() use($db,$cfg,$action,$email,$pass,$pin,$activation,$token,$end) {
        $a=state($db,'owner');
        $owner=hash_equals($cfg['email'],$email);
        if (!isset($a['password'])) {
            check($owner && $action!=='login' && $a['expires']>time() &&
                hash_equals($a['activation'],hash('sha256',$activation)),'Email o codice di attivazione non validi o scaduti.',401);
            if ($action==='enrol') return ['key'=>base32Key(getSeed($a['totp'],$cfg['secret']))];
            check($action==='activate' && strlen($pass)>=14 && strlen($pass)<=72,'Scegli una password da 14 a 72 byte.');
            $a=['password'=>password_hash($pass,PASSWORD_DEFAULT),'totp'=>$a['totp']];
        } else {
            check($action==='login' && strlen($pass)<=72 && password_verify($pass,$a['password']) && $owner,'Verifica email e password.',401);
        }
        $a['step']=validStep(getSeed($a['totp'],$cfg['secret']),$pin,$a['step']??0,time());
        saveState($db,'owner',$a);
        sql($db,'INSERT INTO genesi_sessions VALUES (?,?)',[hash('sha256',$token),$end]);
        sql($db,'INSERT INTO genesi_limits VALUES (?,?,?)',[hash('sha256','idle:'.hash('sha256',$token)),time(),$end]);
        return ['signedIn'=>true];
    });
    if(!empty($result['signedIn'])) cookieForStudio($token,$end);
    return $result;
}
