<?php
declare(strict_types=1);
chdir(dirname(__DIR__));
foreach(glob('backend/*.php') as $f)require_once $f;
ini_set('display_errors','1');
error_reporting(E_ALL);
set_error_handler(function($level,$message,$file,$line){throw new ErrorException($message,0,$level,$file,$line);});
$checks=0;
function expect(bool $b): void {
    global $checks; ++$checks;
    if(!$b)throw new RuntimeException("Assertion $checks");
}
function denied(callable $fn,int $code): void {
    try{$fn();}catch(Problem $ex){expect($ex->getCode()===$code);return;}
    throw new Exception('Expected rejection');
}
foreach(array_merge(glob('host/api/*.php'),glob('host/studio/*.php')) as $file){
    token_get_all(file_get_contents($file),TOKEN_PARSE);
}
$pdo=new PDO("sqlite::memory:");
$pdo->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
$pdo->exec(file_get_contents('backend/schema.sql'));
$feed=is_file('tests/seed.json')?decode(file_get_contents('tests/seed.json')):[
    'releases'=>decode(file_get_contents('../releases.json'))['releases'],
    'shows'=>decode(file_get_contents('../shows.json'))['shows'],
    'items'=>[], 'presaves'=>[], 'liveSets'=>[]];
$initial=fromSnapshot($feed);
$cfg=['email'=>'test@example.org','secret'=>bin2hex(random_bytes(32))];
$secret=random_bytes(20);
$activation=bin2hex(random_bytes(10));
$owner=['totp'=>protectSeed($secret,$cfg['secret']),'activation'=>hash('sha256',strtoupper($activation)),'expires'=>time()+180];
foreach(['owner'=>$owner,'catalog'=>$initial,'sync'=>[]] as $n=>$value)sql($pdo,'INSERT INTO genesi_state VALUES (?,?)',[$n,encode($value)]);
expect(state($pdo,'catalog')===$initial);
expect(totp('12345678901234567890',1)==='287082');
expect(base32Key('foobar')==='MZXW6YTBOI');
expect(!signedIn($pdo));
$auth=['email'=>$cfg['email'],'password'=>bin2hex(random_bytes(16)),'activation'=>$activation,'pin'=>totp($secret,intdiv(time(),30))];
denied(fn()=>authenticate($pdo,array_replace($auth,['activation'=>'bad']),'enrol',$cfg),401);
expect(authenticate($pdo,$auth,'enrol',$cfg)['key']===base32Key($secret));
denied(fn()=>authenticate($pdo,array_replace($auth,['pin'=>'']),'activate',$cfg),401);
expect(!isset(state($pdo,'owner')['password']));
expect(authenticate($pdo,$auth,'activate',$cfg)['signedIn']);
expect(!isset(state($pdo,'owner')['activation']));
denied(fn()=>authenticate($pdo,$auth,'activate',$cfg),401);
denied(fn()=>authenticate($pdo,$auth,'login',$cfg),401);
$auth['pin']=totp($secret,intdiv(time(),30)+1);
expect(authenticate($pdo,$auth,'login',$cfg)['signedIn']);
expect((int)$pdo->query('SELECT COUNT(*) FROM genesi_sessions')->fetchColumn()===2);
for($x=0;$x<12;$x++)limitLogin($pdo,'another',$cfg['secret']);
denied(fn()=>limitLogin($pdo,'another',$cfg['secret']),429);
$lib=library($initial,false);
expect(count($lib['liveSets'])===count($feed['liveSets']));
expect(count($lib['releases'])===count($feed['releases']));
expect(count($lib['presaves'])===count($feed['presaves']));
expect(!isset($lib['sync']) && $lib['analytics']);
expect(count(array_filter($lib['items'],fn($i)=>!empty($i['src'])))===count(array_filter($feed['items'],fn($i)=>!empty($i['src']))));
$copy=$initial;
applyFeed($copy,'music',['source'=>'spotify','releases'=>$feed['releases']]);
applyFeed($copy,'tour',['source'=>'bandsintown','shows'=>$feed['shows']]);
applyFeed($copy,'music',decode(file_get_contents('../releases.json')));
applyFeed($copy,'tour',decode(file_get_contents('../shows.json')));
denied(fn()=>checkedFeed('music',['source'=>'spotify','releases'=>[]],$initial['releases']),502);
$first=$lib['items'][0];
$mut=['id'=>$first['id'],'kind'=>'track','revision'=>$first['updated_at']];
changeCatalog($pdo,'upload',$mut,['id'=>str_repeat('f',32),'kind'=>'track']);
denied(fn()=>changeCatalog($pdo,'upload',$mut),409);
$edited=state($pdo,'catalog')['records'][$first['id']];
expect(str_starts_with($edited['src'],'/api/media.php?id='));
$mut['revision']=$edited['updated_at'];
changeCatalog($pdo,'upload',$mut+['detachPreview'=>true,'published'=>false]);
expect(in_array($first['id'],library(state($pdo,'catalog'),false)['hiddenIds'],true));
denied(fn()=>changeCatalog($pdo,'upload',['id'=>'custom','kind'=>'track','title'=>'Test']),400);
$id='aaaa0000-0000-0000-0000-000000000001';
$video=['id'=>$id,'kind'=>'film','youtube'=>'12345678901','url'=>'https://example.org/tracklist','title'=>'Test'];
changeCatalog($pdo,'upload',$video);
$lib=library(state($pdo,'catalog'),false);
expect($lib['liveSets'][0]['tracklist']===$video['url']);
$ids=array_reverse(state($pdo,'catalog')['order']);
$order=['ids'=>$ids,'revision'=>2];
expect(changeCatalog($pdo,'live-sets',$order)['revision']===3);
denied(fn()=>changeCatalog($pdo,'live-sets',$order),409);
$ps=['id'=>'presave-'.$id,'title'=>'Test','artist'=>'GENESI','url'=>'https://example.org/','published'=>false];
denied(fn()=>changeCatalog($pdo,'presaves',array_replace($ps,['url'=>'http://example.org/'])),400);
changeCatalog($pdo,'presaves',$ps);
expect(count(library(state($pdo,'catalog'),false)['presaves'])===count($feed['presaves']));
$ps['revision']=state($pdo,'catalog')['records'][$ps['id']]['updated_at'];
$ps['published']=true;
changeCatalog($pdo,'presaves',$ps);
expect(library(state($pdo,'catalog'),false)['presaves'][0]['title']==='Test');
$ps['revision']=state($pdo,'catalog')['records'][$ps['id']]['updated_at'];
changeCatalog($pdo,'delete-presave',$ps);
expect(!isset(state($pdo,'catalog')['records'][$ps['id']]));
expect(byteRange('bytes=-2',10)===[8,9]);
expect(byteRange('bytes=4-5',10)===[4,5]);
denied(fn()=>byteRange('bytes=10-',10),416);
echo "$checks checks passed\n";
$cnf=tempnam(__DIR__,'test');
file_put_contents($cnf,"[req]\ndistinguished_name = dn\n[dn]\n");
$testKey=openssl_pkey_new(['config'=>$cnf,'private_key_bits'=>2048,'private_key_type'=>OPENSSL_KEYTYPE_RSA]);
openssl_pkey_export($testKey,$testPem,null,['config'=>$cnf]);
unlink($cnf);
$jwt=appJwt($testPem,1700000000);
[$header,$claims,$sig]=explode('.',$jwt);
$decode64=fn($s)=>base64_decode(strtr($s,'-_','+/'),true);
expect(openssl_verify("$header.$claims",$decode64($sig),openssl_pkey_get_details($testKey)['key'],OPENSSL_ALGO_SHA256)===1);
expect(decode($decode64($claims))===['iat'=>1699999940,'exp'=>1700000480,'iss'=>STUDIO_APP_CLIENT]);
expect(!freshGrant(['token'=>'test','expires'=>1120],1000));
expect(freshGrant(['token'=>'test','expires'=>1121],1000));
expect(!freshGrant([],1000));
echo "GitHub App checks passed\n";

$t=1700000000;
expect(statsConsent("v3.$t.1000",'',$t));
foreach(["v2.$t.1111","v3.$t.0111",''] as $c)expect(!statsConsent($c,'',$t));
expect(!statsConsent("v3.$t.1111",'1',$t));
expect(!statsConsent("v3.$t.1111",'',$t+90*86400));
$b=['browser'=>str_repeat('a',32),'event'=>'visit','item'=>'page'];
denied(fn()=>measure($pdo,['event'=>'other']+$b,'test',$t),400);
denied(fn()=>measure($pdo,['item'=>'unknown']+$b,'test',$t),400);
foreach([0,5,1805,86400] as $dt)measure($pdo,$b,'test',$t+$dt);
measure($pdo,['browser'=>str_repeat('b',32)]+$b,'test',$t+86401);
$r=audience($pdo,$t+86402);
expect($r['unique'][7]===2 && !str_contains(encode($r),'seen'));
foreach(['session'=>4,'visit'=>5,'unique'=>3,'country'=>5] as $e=>$n)
    expect(array_sum(array_column(array_filter($r['rows'],fn($v)=>$v['event']===$e),'total'))===$n);
expect(audience($pdo,$t+91*86400)['rows']===[]);
echo "Audience checks passed\n";

$_COOKIE[SESSION_NAME]=bin2hex(random_bytes(32));
sql($pdo,'INSERT INTO genesi_sessions VALUES (?,?)',[sessionDigest(),time()+3600]);
expect(signedIn($pdo));
$clock=hash('sha256','idle:'.sessionDigest());
sql($pdo,'UPDATE genesi_limits SET attempts=? WHERE digest=?',[time()-IDLE_SECONDS,$clock]);
expect(!signedIn($pdo) && !signedIn($pdo));
unset($_COOKIE[SESSION_NAME]);
$state=snapshotState($pdo);
expect(!isset($state['sessions'],$state['limits']) && isset($state['owner']['password']));
$test=restoreTest(['state'=>$state,'files'=>[]],$cfg['secret']);
expect($test['mode']==='SQLite in memoria' && $test['tracks']===count($state['catalog']['releases']));
expect(backupPassword($cfg['secret'])!==$cfg['secret']);
denied(fn()=>mediaManifest(['records'=>[['src'=>'/other']]],__DIR__),409);
echo "Session and isolated restore checks passed\n";
