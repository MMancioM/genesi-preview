<?php
declare(strict_types=1);
require __DIR__.'/../backend/core.php';
require_once __DIR__.'/../backend/security.php';
ini_set("display_errors","1");error_reporting(E_ALL);
$dir=__DIR__.'/events-'.bin2hex(random_bytes(6));
mkdir($dir,0700);
function verifyEvent(bool $test):void{if(!$test)throw new RuntimeException('security test failed');}
try {
    $time=1700000000;
    $log=fn($event,$offset=0)=>securityJournal($event,$time+$offset*60,$dir);
    verifyEvent(!$log(null)['events']);
    for($i=0;$i<4;$i++)$log('failed');
    verifyEvent(!$log(null)['alerts']);
    $log('failed',14);
    verifyEvent(count($log(null,14)['alerts'])===1);
    $log('factor',16);
    $log('blocked',16);
    $log('public',17);
    $log('login',18);
    $log('arbitrary data',18);
    $report=$log(null,18);
    verifyEvent(count($report['alerts'])===4 && count($report['events'])===6);
    verifyEvent($report['events'][5]['count']===4);
    verifyEvent(!$log(null,1500)['alerts']);
    verifyEvent(!$log(null,10100)['events']);
    echo "Security journal checks passed\n";
} finally {
    foreach(glob($dir.'/.events.*') as $path)unlink($path);
    rmdir($dir);
}
