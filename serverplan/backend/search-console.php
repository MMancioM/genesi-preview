<?php
declare(strict_types=1);

require_once __DIR__.'/github-app.php';

const GSC_PROPERTY='sc-domain:genesimusic.com';
require_once __DIR__.'/google-auth.php';
const GSC_TOKEN_URL='https://oauth2.googleapis.com/token';
const GSC_SCOPE='https://www.googleapis.com/auth/webmasters.readonly';

function gscPost(string $url,#[SensitiveParameter]string $content,#[SensitiveParameter]string $token=''): array {
    $h=curl_init($url);
    $headers=$token===''?['Content-Type: application/x-www-form-urlencoded']:['Content-Type: application/json','Authorization: Bearer '.$token];
    curl_setopt_array($h,[CURLOPT_HTTPHEADER=>$headers,CURLOPT_POSTFIELDS=>$content,CURLOPT_RETURNTRANSFER=>true,
        CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>9,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2]);
    $body=curl_exec($h);
    $status=curl_getinfo($h,CURLINFO_HTTP_CODE);
    check(is_string($body) && strlen($body)<2000000,'Google non raggiungibile. Riprova.',502);
    check($status!==429,'Quota Google esaurita. Riprova più tardi.',429);
    check($status>=200 && $status<300,match(true){
        $url===GSC_TOKEN_URL=>'Autenticazione Google non riuscita. Ricollega Google in Studio.',
        $status===403 && $url===GA_API=>'Accedi con un account autorizzato per Analytics GENESI.',
        $status===403=>'Accesso negato da Google. Verifica i permessi di Search Console per genesimusic.com.',
        default=>'Richiesta a Google non riuscita (HTTP '.$status.').'
    },502);
    return decode($body);
}
function gscPeriod(int $days): array {
    check(in_array($days,[7,28,90],true));
    $end=new DateTimeImmutable('yesterday',new DateTimeZone('America/Los_Angeles'));
    return ['startDate'=>$end->modify('-'.($days-1).' days')->format('Y-m-d'),'endDate'=>$end->format('Y-m-d')];
}
function gscQuery(array $period,string $dimension): array {
    return $period+['type'=>'web','dataState'=>'final','aggregationType'=>'byPage',
        'dimensions'=>$dimension===''?[]:[$dimension],'rowLimit'=>$dimension==='date'?90:25,
        'dimensionFilterGroups'=>[['filters'=>[['dimension'=>'page','operator'=>'includingRegex',
            'expression'=>'^https?://(www[.])?genesimusic[.]com/']]]]];
}
function gscReport(int $days): array {
    $period=gscPeriod($days);
    $connection=googleClient()['connection']??'';
    check($connection!=='','Premi Collega Google.',409);
    $file=__DIR__.'/gsc-'.$days.'.secret';
    if(is_file($file) && filemtime($file)>time()-900){
        $cached=decode(file_get_contents($file));
        if(($cached['connection']??null)===$connection && $cached['endDate']===$period['endDate'])return $cached;
    }
    $token=gscToken();
    $url='https://www.googleapis.com/webmasters/v3/sites/'.rawurlencode(GSC_PROPERTY).'/searchAnalytics/query';
    $report=$period+['at'=>time(),'connection'=>$connection];
    foreach(['','date','query','page','country'] as $dimension){
        $rows=gscPost($url,encode(gscQuery($period,$dimension)),$token)['rows']??[];
        $report[$dimension?:'total']=$rows;
    }
    writePrivate($file,encode($report));
    return $report;
}
function gscPage(array $data,array $pages): string {
    $lang=$data['lang']??null;
    $path=$data['path']??null;
    check(is_string($path) && isset($pages[$path]) && in_array($lang,['it','en',''],true)
        && ($lang!=='' || $path===''),'Seleziona un URL pubblicato.');
    return 'https://genesimusic.com/'.($lang?$lang.'/':'').($path?$path.'/':'');
}
function gscInspect(array $data,array $catalog): array {
    $url=gscPage($data,seoPages($catalog));
    $r=gscPost('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',encode([
        'inspectionUrl'=>$url,'siteUrl'=>GSC_PROPERTY,'languageCode'=>'it-IT'
    ]),gscToken());
    $result=$r['inspectionResult']['indexStatusResult']??[];
    return ['url'=>$url]+array_intersect_key($result,array_flip(['verdict','coverageState','lastCrawlTime','googleCanonical','indexingState']));
}
