<?php
declare(strict_types=1);
const GA_SCOPE='https://www.googleapis.com/auth/analytics.readonly';
const GA_STORE=__DIR__.'/analytics-oauth.secret';
const GA_API='https://analyticsdata.googleapis.com/v1beta/properties/571794685:runReport';

function gaQuery(int $days,string $dimension=''):array {
    check(in_array($days,[7,28,90],true));
    check(in_array($dimension,['','sessionDefaultChannelGroup','country','deviceCategory','eventName'],true));
    $metrics=$dimension==='eventName'?['eventCount']:['activeUsers','sessions','screenPageViews','engagementRate'];
    return [
        'dateRanges'=>[['startDate'=>$days.'daysAgo','endDate'=>'yesterday']],
        'dimensionFilter'=>['filter'=>['fieldName'=>'hostName','inListFilter'=>['values'=>['genesimusic.com','www.genesimusic.com']]]],
        'dimensions'=>$dimension===''?[]:[['name'=>$dimension]],
        'metrics'=>array_map(fn($name)=>['name'=>$name],$metrics),
        'orderBys'=>[['metric'=>['metricName'=>$metrics[0]],'desc'=>true]],'limit'=>'10'
    ];
}
function gaRead(string $token,int $days,string $dimension=''):array {
    $result=gscPost(GA_API,encode(gaQuery($days,$dimension)),$token);
    return array_map(fn($row)=>['name'=>$row['dimensionValues'][0]['value']??'',
        'values'=>array_map('floatval',array_column($row['metricValues'],'value'))],$result['rows']??[]);
}
function gaSave(#[SensitiveParameter] array $tokens):void {
    writePrivate(GA_STORE,googleSeal($tokens,config()['secret']));
}
function gaReport(int $days):array {
    gaQuery($days);
    check(is_file(GA_STORE),'Collega prima Google Analytics.',409);
    $tokens=googleOpen(file_get_contents(GA_STORE),config()['secret']);
    $file=__DIR__.'/analytics-'.$days.'.secret';
    $date=date_create_immutable('now',new DateTimeZone('Europe/Rome'))->format('Y-m-d');
    if(is_file($file)&&filemtime($file)>time()-900){
        $cache=decode(file_get_contents($file));
        if($cache['date']===$date && $cache['connection']===$tokens['connection'])return $cache['report'];
    }
    $result=googleExchange(googleClient(),['grant_type'=>'refresh_token','refresh_token'=>$tokens['refresh_token']],GA_SCOPE);
    if(isset($result['refresh_token']))gaSave(array_replace($tokens,['refresh_token'=>$result['refresh_token']]));
    $token=$result['access_token'];
    $report=['totals'=>gaRead($token,$days)[0]['values']??[0,0,0,0],'timestamp'=>time()];
    if(array_sum($report['totals'])>0){
        foreach(['sessionDefaultChannelGroup','country','deviceCategory','eventName'] as $name)
            $report[$name]=gaRead($token,$days,$name);
    }
    writePrivate($file,encode(compact('report','date')+['connection'=>$tokens['connection']]));
    return $report;
}
