<?php
declare(strict_types=1);

require_once __DIR__.'/analytics.php';
const GOOGLE_RETURN=ORIGIN.'/studio/google.php';
const GOOGLE_STORE=__DIR__.'/gsc-oauth.secret';
const GOOGLE_FLOW=__DIR__.'/gsc-flow.secret';

function googleSeal(#[SensitiveParameter] array $data,#[SensitiveParameter] string $key):string {
    $iv=random_bytes(12);
    $payload=openssl_encrypt(encode($data),'aes-256-gcm',hex2bin($key),OPENSSL_RAW_DATA,$iv,$tag,'Studio.Search');
    check(is_string($payload),'Cifratura non disponibile.',503);
    return base64_encode($iv.$tag.$payload);
}
function googleOpen(string $blob,#[SensitiveParameter] string $key):array {
    $b=base64_decode($blob,true);
    check(is_string($b)&&strlen($b)>28);
    $plain=openssl_decrypt(substr($b,28),'aes-256-gcm',hex2bin($key),OPENSSL_RAW_DATA,substr($b,0,12),substr($b,12,16),'Studio.Search');
    check(is_string($plain),'Configurazione Google non leggibile.',503);
    return decode($plain);
}
function googleClient():array {
    check(is_file(GOOGLE_STORE),'Configura il client OAuth.',409);
    return googleOpen(file_get_contents(GOOGLE_STORE),config()['secret']);
}
function googleSave(#[SensitiveParameter] array $client):void {
    writePrivate(GOOGLE_STORE,googleSeal($client,config()['secret']));
}
function googleStart(#[SensitiveParameter] array $data,bool $ga=false):array {
    if(!is_file(GOOGLE_STORE)){
        $id=field($data,'client_id',240,true);
        $secret=field($data,'client_secret',256,true);
        check(preg_match('/^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/D',$id)===1 &&
              preg_match('/^[a-zA-Z0-9_-]{20,}$/D',$secret)===1,'Verifica ID e segreto Google.');
        googleSave(['client_id'=>$id,'client_secret'=>$secret]);
    }
    $client=googleClient();
    $state=bin2hex(random_bytes(32));
    $verifier=url64(random_bytes(48));
    writePrivate(GOOGLE_FLOW,encode(compact('state','verifier','ga')+['session'=>sessionDigest(),'exp'=>time()+600]));
    return ['url'=>'https://accounts.google.com/o/oauth2/v2/auth?'.http_build_query([
        'client_id'=>$client['client_id'],'redirect_uri'=>GOOGLE_RETURN,'response_type'=>'code',
        'scope'=>$ga?GA_SCOPE:GSC_SCOPE,'access_type'=>'offline','prompt'=>'consent select_account','state'=>$state,
        'code_challenge'=>url64(hash('sha256',$verifier,true)),'code_challenge_method'=>'S256'
    ],'','&',PHP_QUERY_RFC3986)];
}
function googleExchange(#[SensitiveParameter] array $client,#[SensitiveParameter] array $params,string $scope=GSC_SCOPE):array {
    $pair=array_intersect_key($client,array_flip(['client_id','client_secret']));
    $result=gscPost(GSC_TOKEN_URL,http_build_query($pair+$params));
    check(!empty($result['access_token']) && ($result['scope']??$scope)===$scope,'Verifica i permessi di lettura.',403);
    return $result;
}
function googleFinish(#[SensitiveParameter] array $data):array {
    $state=field($data,'state',64,true);
    $code=field($data,'code',2048,true);
    $handle=fopen(GOOGLE_FLOW,'c+');
    check($handle && flock($handle,LOCK_EX));
    try{
        $flow=json_decode(stream_get_contents($handle),true);
        check(($flow['exp']??0)>time() && hash_equals($flow['state'],$state) &&
              hash_equals($flow['session'],sessionDigest()),'Autorizzazione scaduta. Riprova da Studio.',403);
        check(ftruncate($handle,0));
    }finally{fclose($handle);}
    $client=googleClient();
    $result=googleExchange($client,['grant_type'=>'authorization_code','code'=>$code,
        'redirect_uri'=>GOOGLE_RETURN,'code_verifier'=>$flow['verifier']],!empty($flow['ga'])?GA_SCOPE:GSC_SCOPE);
    check(!empty($result['refresh_token']),'Ricollega Google per autorizzare il rinnovo.',409);
    if(!empty($flow['ga'])){
        gaRead($result['access_token'],7);
        gaSave(['refresh_token'=>$result['refresh_token'],'connection'=>bin2hex(random_bytes(16))]);
        return ['connected'=>true,'analytics'=>true];
    }
    gscPost('https://www.googleapis.com/webmasters/v3/sites/'.rawurlencode(GSC_PROPERTY).'/searchAnalytics/query',
        encode(gscQuery(gscPeriod(7),'')),$result['access_token']);
    $client['refresh_token']=$result['refresh_token'];
    $client['connection']=bin2hex(random_bytes(16));
    googleSave($client);
    return ['connected'=>true];
}
function gscToken():string {
    $client=googleClient();
    check(isset($client['refresh_token']),'Premi Collega Google.',409);
    $result=googleExchange($client,['grant_type'=>'refresh_token','refresh_token'=>$client['refresh_token']]);
    if(isset($result['refresh_token'])){
        $client['refresh_token']=$result['refresh_token'];
        googleSave($client);
    }
    return $result['access_token'];
}
