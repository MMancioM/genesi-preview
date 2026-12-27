<?php
declare(strict_types=1);
chdir(dirname(__DIR__));
require 'backend/core.php';
require 'backend/catalog.php';
require 'backend/seo.php';
require 'backend/sync.php';
ini_set('display_errors','1');
set_error_handler(function($level,$message,$file,$line){throw new ErrorException($message,0,$level,$file,$line);});
function testSeo(bool $ok): void {if(!$ok)throw new RuntimeException('Failed '.debug_backtrace()[0]['line']);}
$c=fromSnapshot(['items'=>[],'presaves'=>[],'liveSets'=>[],'releases'=>decode(file_get_contents('../releases.json'))['releases'],'shows'=>decode(file_get_contents('../shows.json'))['shows']]);
$pages=seoPages($c);
testSeo(count($pages)===count($c['shows'])+count($c['releases'])+5);
testSeo(substr_count(seoMap($pages),'<loc>')===count($pages)*2);
foreach($pages as $path=>$r)foreach(['it','en'] as $lang){
    $m=seoMeta($r,$path,$lang);
    testSeo(str_contains(seoHead($m,$path,$lang),'hreflang="x-default"'));
    testSeo(str_contains(seoBody($pages,$path,$lang,$m),'<h1>'));
}
function change(array &$c,string $id,string $slug,bool $reuse=false): array {
    return seoChange($c,['id'=>$id,'before'=>$c['seo']['paths'][$id],'version'=>$c['seo']['version'],'slug'=>$slug,'reuse'=>$reuse]);
}
[$a,$b]=array_column($c['releases'],'id');
$old=$c['seo']['paths'][$a];
change($c,$a,'test-one');
change($c,$a,'test-two');
testSeo($c['seo']['aliases'][$old]===$a);
testSeo(change($c,$b,basename($old))['confirm']);
change($c,$b,basename($old),true);
testSeo(!isset($c['seo']['aliases'][$old]) && $c['seo']['paths'][$b]===$old);
foreach(['test-two','../path','a/b','a--b','A','a?x'] as $bad){
    try{change($c,$b,$bad);throw new Exception('accepted '.$bad);}catch(Problem $e){}
}
$c['records']['pre']=['kind'=>'presave','id'=>'pre','title'=>'New Song','artist'=>'GENESI, Kevo','published'=>true,'releaseDate'=>'2027-01-15','updated_at'=>1,'url'=>'https://example.org'];
seoInit($c);
change($c,'pre','new-song-custom');
$before=$c;
$c['releases'][]=['id'=>'new-song','artist'=>'GENESI & Kevo','title'=>'New Song','releaseDate'=>'2027-01-15','url'=>'https://example.org'];
seoSync($c,$before,'music');
testSeo(!isset($c['records']['pre']) && $c['seo']['paths']['new-song']==='music/new-song-custom');
$c['shows'][0]['date']='2000-01-01';
$before=$c;
array_shift($c['shows']);
seoSync($c,$before,'tour');
testSeo(count($c['seo']['archive'])>=1);
testSeo(count(array_filter(seoPublic($c,'en'),fn($r)=>$r['past'] && !$r['link']))>=1);
$c['records'][$a]=['kind'=>'track','published'=>false];
testSeo(!isset(seoPublic($c,'it')['music/test-two']));
testSeo(!str_contains(seoMap(seoPages($c)),'test-two'));
if(is_file('tests/seed.json')){
    $c=fromSnapshot(decode(file_get_contents('tests/seed.json')));
    echo count(seoStudio($c)['pages'])." pages incl. sections\n";
    testSeo(count(seoPublic($c,'en'))===count(seoStudio($c)['pages']));
}
echo "SEO checks passed\n";
