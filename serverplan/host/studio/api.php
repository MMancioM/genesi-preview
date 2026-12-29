<?php
declare(strict_types=1);
$private=dirname(__DIR__,2).'/genesi-control';
require $private.'/core.php';
guard(true);
require $private.'/auth.php';
require $private.'/catalog.php';
require $private.'/sync.php';
require $private.'/media.php';
require $private.'/recovery.php';
$action=(string)($_GET['action']??'');
$cfg=config();
$db=connectDb($cfg);
if($action==='session') reply(['signedIn'=>signedIn($db),'setup'=>!isset(state($db,'owner')['password'])]);
if(in_array($action,['login','activate','enrol'],true)){
    try { $result=authenticate($db,input(2048),$action,$cfg); }
    catch(Problem $e){
        if($e->getCode()===429)recordSecurity('blocked');
        if($e->getCode()===401)recordSecurity($action==='login' && str_starts_with($e->getMessage(),'Codice errato')?'factor':'failed');
        throw $e;
    }
    if(!empty($result['signedIn']))recordSecurity('login');
    reply($result);
}
if($action==='logout'){
    sql($db,'DELETE FROM genesi_sessions WHERE digest=?',[sessionDigest()]);
    cookieForStudio('',1);
    reply(['signedIn'=>false]);
}
check(signedIn($db),'Sessione scaduta. Accedi di nuovo.',401);
if($action==='security')reply(securityJournal());
if(in_array($action,['ga-start','ga-report','ga-status','gsc-report','gsc-inspect','gsc-start','gsc-finish','gsc-status'],true)){
    require $private.'/search-console.php';
    require $private.'/seo.php';
    if($action==='ga-start')reply(googleStart([],true));
    if($action==='ga-status')reply(['connected'=>is_file(GA_STORE)]);
    if($action==='ga-report')reply(gaReport((int)(input(1024)['days']??0)));
    if($action==='gsc-status')reply(['configured'=>is_file(GOOGLE_STORE),'connected'=>is_file(GOOGLE_STORE)&&isset(googleClient()['refresh_token'])]);
    if($action==='gsc-start')reply(googleStart(input(1024)));
    if($action==='gsc-finish')reply(googleFinish(input(4096)));
    $payload=input(1024);
    if($action==='gsc-report')reply(gscReport((int)($payload['days']??0)));
    reply(gscInspect($payload,state($db,'catalog')));
}
if($action==='audience'){
    require $private.'/audience.php';
    reply(audience($db,time()));
}
if($action==='slug')reply(changeCatalog($db,'slug',input(1200)));
if($action==='library'){
    require $private.'/seo.php';
    $app=is_file(APP_KEY) && is_readable(APP_KEY);
    $catalog=state($db,'catalog');
    reply(library($catalog,true)+['seo'=>seoStudio($catalog),'appReady'=>$app,'syncEnabled'=>$app,'sync'=>state($db,'sync'),'backup'=>lastBackup()]);
}
if($action==='backup'){
    $backup=createBackup($db,$cfg['secret']);
    recordSecurity('backup');
    reply($backup);
}
if($action==='logout-others'){
    sql($db,'DELETE FROM genesi_sessions WHERE digest<>?',[sessionDigest()]);
    recordSecurity('logout-others');
    reply(['ok'=>true]);
}
if(in_array($action,['music','tour'],true)){
    reply(syncNow($db,$action,(string)($_GET['run']??'')));
}
if(in_array($action,['live-sets','presaves','delete-presave'],true))reply(changeCatalog($db,$action,input()));
if($action==='upload'){
    $data=decode(rawurldecode($_SERVER['HTTP_X_MEDIA_DETAILS']??''));
    $file=null;
    if((int)($_SERVER['CONTENT_LENGTH']??0)>0) $file=mediaUpload($data['kind']??'track');
    try { $result=changeCatalog($db,$action,$data,$file); }
    catch(Throwable $e){if($file)unlink(FILES.'/'.$file['id']);throw $e;}
    recordSecurity('upload');
    reply($result);
}
throw new Problem('Funzione non disponibile.',404);
