<?php
declare(strict_types=1);

const STUDIO_APP_CLIENT = 'Iv23lic0q6CGSpR9t3QE';
const STUDIO_INSTALL = 197922398;
const APP_KEY = __DIR__.'/github-app.pem';
const APP_CACHE = __DIR__.'/github-session.secret';

function url64(string $bytes): string {
    return rtrim(strtr(base64_encode($bytes),'+/','-_'),'=');
}
function appJwt(#[SensitiveParameter] string $key,int $now): string {
    $payload=url64(encode(['alg'=>'RS256','typ'=>'JWT'])).'.'.
        url64(encode(['iat'=>$now-60,'exp'=>$now+480,'iss'=>STUDIO_APP_CLIENT]));
    check(openssl_sign($payload,$signature,$key,OPENSSL_ALGO_SHA256),'Firma GitHub non disponibile.',503);
    return $payload.'.'.url64($signature);
}
function mintGrant(string $path): array {
    $jwt=appJwt(file_get_contents($path),time());
    $data=github('/app/installations/'.STUDIO_INSTALL.'/access_tokens',$jwt,[
        'repositories'=>['genesi-preview'],'permissions'=>['actions'=>'write']
    ]);
    $expires=strtotime($data['expires_at']??'');
    check(($data['permissions']['actions']??'')==='write' && $expires>time()+120 &&
          is_string($data['token']??null) && $data['token']!=='' &&
          !preg_match('/\s/',$data['token']),'Permessi GitHub non validi.',502);
    return ['token'=>$data['token'],'expires'=>$expires];
}
function freshGrant(array $cached,int $now): bool {
    return is_string($cached['token']??null) && $cached['token']!=='' && ($cached['expires']??0)>$now+120;
}
function installationToken(#[SensitiveParameter] string $rejected=''): string {
    $lock=fopen(__DIR__.'/github.lock','c');
    check($lock && flock($lock,LOCK_EX),'Autenticazione GitHub occupata.',503);
    try {
        $current=is_file(APP_CACHE)?json_decode(file_get_contents(APP_CACHE),true):null;
        if(!is_array($current)||!freshGrant($current,time())||$current['token']===$rejected){
            $current=mintGrant(APP_KEY);
            writePrivate(APP_CACHE,encode($current));
        }
        return $current['token'];
    } finally {fclose($lock);}
}
function studioAction(string $path,?array $body=null): array {
    if(!is_file(APP_KEY))return github($path,config()['github'],$body);
    $token=installationToken();
    try {return github($path,$token,$body);}
    catch(GitHubUnauthorized $e){
        // Retry only an explicit 401. Never replay a dispatch on timeout.
        return github($path,installationToken($token),$body);
    }
}
final class GitHubUnauthorized extends RuntimeException {}

// Only called by the signed-in owner. Provision from a private cPanel upload once.
function connectStudioApp(array $cfg): bool {
    if(is_file(APP_KEY))return true;
    $keys=glob(__DIR__.'/genesi-studio-mmanciom*.pem');
    if(count($keys)!==1 || is_link($keys[0]))return false;
    $candidate=$keys[0];
    $grant=mintGrant($candidate);
    foreach(['music','tour'] as $name){
        $workflow=github('/actions/workflows/'.$name.'.yml',$grant['token']);
        check(($workflow['state']??'')==='active' && ($workflow['path']??'')==='.github/workflows/'.$name.'.yml',
            'Workflow GitHub non disponibile.',502);
    }
    writePrivate(APP_CACHE,encode($grant));
    writePrivate(APP_KEY,file_get_contents($candidate));
    unset($cfg['github']);
    writePrivate(CONFIG,encode($cfg));
    unlink($candidate);
    return true;
}
