<?php
declare(strict_types=1);
chdir(dirname(__DIR__));
require 'backend/core.php';
require 'backend/search-console.php';
ini_set('display_errors','1');
function verifySearch(bool $ok): void {
    if(!$ok)throw new RuntimeException('Search test failed on line '.debug_backtrace()[0]['line']);
}
foreach([7,28,90] as $days){
    $p=gscPeriod($days);
    verifySearch((strtotime($p['endDate'])-strtotime($p['startDate']))/86400===$days-1);
    $query=gscQuery($p,'date');
    $regex='~'.$query['dimensionFilterGroups'][0]['filters'][0]['expression'].'~';
    verifySearch(!preg_match($regex,'https://preview.genesimusic.com/'));
    verifySearch(!preg_match($regex,'https://genesimusic.com.test/'));
    verifySearch((bool)preg_match($regex,'https://www.genesimusic.com/en/'));
    verifySearch((bool)preg_match($regex,'https://genesimusic.com/it/music/'));
}
$pages=[''=>true,'music/test'=>true];
verifySearch(gscPage(['lang'=>'it','path'=>'music/test'],$pages)==='https://genesimusic.com/it/music/test/');
verifySearch(gscPage(['lang'=>'','path'=>''],$pages)==='https://genesimusic.com/');
foreach(['studio','../','music/fake'] as $path){
    try{gscPage(['lang'=>'en','path'=>$path],$pages);throw new Exception('Unexpected URL');}catch(Problem $e){}
}
verifySearch(GSC_SCOPE==='https://www.googleapis.com/auth/webmasters.readonly');
echo "Search filters, periods and inspection targets OK\n";
$key=bin2hex(random_bytes(32));
$sample=['refresh_token'=>bin2hex(random_bytes(32))];
$blob=googleSeal($sample,$key);
verifySearch(googleOpen($blob,$key)===$sample);
verifySearch(!str_contains($blob,$sample['refresh_token']));
try{googleOpen($blob,bin2hex(random_bytes(32)));throw new Exception('Unexpected key');}catch(Problem $e){}
verifySearch(GOOGLE_RETURN==='https://preview.genesimusic.com/studio/google.php');
echo "OAuth storage and callback OK\n";
foreach([7,28,90] as $days){
    $q=gaQuery($days);
    verifySearch($q['dateRanges'][0]['startDate']===$days.'daysAgo');
    verifySearch($q['dimensionFilter']['filter']['inListFilter']['values']===['genesimusic.com','www.genesimusic.com']);
}
verifySearch(gaQuery(7,'eventName')['metrics'][0]['name']==='eventCount');
verifySearch(GA_SCOPE==='https://www.googleapis.com/auth/analytics.readonly');
try{gaQuery(100);throw new Exception('Invalid period');}catch(Problem $e){}
echo "Analytics report filters OK\n";
