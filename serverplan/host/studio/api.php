<?php
declare(strict_types=1);
$private=dirname(__DIR__,2).'/genesi-control';
require $private.'/core.php';
guard(true);
require $private.'/auth.php';
require $private.'/catalog.php';
require $private.'/sync.php';
require $private.'/media.php';
$action=(string)($_GET['action']??'');
$cfg=config();
$db=connectDb($cfg);
if($action==='session') reply(['signedIn'=>signedIn($db),'setup'=>!isset(state($db,'owner')['password'])]);
if(in_array($action,['login','activate','enrol'],true))reply(authenticate($db,input(2048),$action,$cfg));
if($action==='logout'){
    sql($db,'DELETE FROM genesi_sessions WHERE digest=?',[sessionDigest()]);
    cookieForStudio('',1);
    reply(['signedIn'=>false]);
}
check(signedIn($db),'Sessione scaduta. Accedi di nuovo.',401);
if($action==='audience'){
    require $private.'/audience.php';
    reply(audience($db,time()));
}
if($action==='library'){
    try { $app=connectStudioApp($cfg); }
    catch(Throwable $e){ $app=false; error_log('[GENESI] GitHub App: '.get_class($e).' '.(int)$e->getCode()); }
    reply(library(state($db,'catalog'),true)+['appReady'=>$app,'syncEnabled'=>$app||!empty($cfg['github']),'sync'=>state($db,'sync')]);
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
    reply($result);
}
throw new Problem('Funzione non disponibile.',404);
