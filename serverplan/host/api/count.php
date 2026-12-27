<?php
declare(strict_types=1);
$private=dirname(__DIR__,2).'/genesi-control';
require $private.'/core.php';
guard();
require $private.'/catalog.php';
require $private.'/audience.php';
check($_SERVER['REQUEST_METHOD']==='POST','Metodo non consentito.',405);
check(($_SERVER['HTTP_ORIGIN']??'')===ORIGIN && ($_SERVER['HTTP_SEC_FETCH_SITE']??'same-origin')==='same-origin'
    && statsConsent($_COOKIE['genesi_privacy']??'',$_SERVER['HTTP_SEC_GPC']??'',time()),'Statistiche disattivate.',403);
$data=input(2048);
$data['browser']=$_COOKIE['genesi_browser']??'';
$cfg=config();
measure(connectDb($cfg),$data,$cfg['secret'],time());
reply(['ok'=>true]);
