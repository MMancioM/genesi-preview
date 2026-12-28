<?php
declare(strict_types=1);

// Keep preview measurements separate even when the same DB serves production.
function statsPrefix(): string {
    return ORIGIN==='https://preview.genesimusic.com'?'stats_preview:':'stats_live:';
}
function statsConsent(string $cookie,string $gpc,int $now): bool {
    return $gpc!=='1' && preg_match('/^v[34]\.(\d{10})\.1[01]{3}$/D',$cookie,$m)
        && $m[1]<=$now+60 && $m[1]>$now-90*86400;
}
function eventTitle(array $catalog,string $event,string $id): string {
    $choices=[
        'visit'=>['page'=>'Site'],
        'section'=>['home'=>'Home','musica'=>'Musica','show'=>'Show','media'=>'Live Sets','contatti'=>'Contatti'],
        'contact'=>['0'=>'Management','1'=>'Booking worldwide','2'=>'Booking Americhe','3'=>'Press']
    ];
    if(isset($choices[$event][$id])) return $choices[$event][$id];
    if(in_array($event,['ticket','details'],true)){
        foreach($catalog['shows'] as $s){
            if($s['date'].'|'.$s['city'].'|'.$s['venue']===$id &&
                ($s['action']==='event'?'details':'ticket')===$event)
                return $s['date'].' · '.$s['city'].' · '.$s['venue'];
        }
    }
    $kind=['play'=>'track','listen'=>'track','presave'=>'presave','set'=>'film','tracklist'=>'film'][$event]??null;
    if($kind){
        $item=$kind==='track'?(tracks($catalog)[$id]??null):($catalog['records'][$id]??null);
        if(($item['kind']??null)===$kind && $item['published'])return $item['title'];
    }
    throw new Problem('Evento non valido.',400);
}
function expireStats(PDO $db,int $now): void {
    $p=statsPrefix();
    sql($db,'DELETE FROM genesi_state WHERE name>=? AND name<?',[$p,$p.gmdate('Y-m-d',$now-89*86400)]);
}
function measure(PDO $db,array $data,string $secret,int $now): void {
    $event=$data['event']??null;
    $item=$data['item']??null;
    $browser=$data['browser']??null;
    check(is_string($event)&&is_string($item)&&is_string($browser)&&preg_match('/^[a-f0-9]{32}$/D',$browser));
    $title=eventTitle(state($db,'catalog'),$event,$item);
    $key=substr(hash_hmac('sha256','analytics:'.statsPrefix().$browser,$secret),0,32);
    $name=statsPrefix().gmdate('Y-m-d',$now);
    transaction($db,function()use($db,$name,$key,$now,$data,$event,$title,$item){
        $insert=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'INSERT IGNORE':'INSERT OR IGNORE';
        sql($db,"$insert INTO genesi_state(name,payload) VALUES (?,?)",[$name,'{}']);
        $day=state($db,$name);
        if(!$day)expireStats($db,$now);
        $previous=$day['seen'][$key]??0;
        if(!$previous && $now%86400<1800){
            $prior=sql($db,'SELECT payload FROM genesi_state WHERE name=?',[statsPrefix().gmdate('Y-m-d',$now-86400)])->fetchColumn();
            if($prior)$previous=decode($prior)['seen'][$key]??0;
        }
        check(count($day['seen']??[])<5000 || isset($day['seen'][$key]),'Limite giornaliero.',429);
        $minute=intdiv($now,60);
        if(($day['minute']??0)!==$minute){$day['minute']=$minute;$day['hits']=0;}
        check(++$day['hits']<=500,'Limite raggiunto.',429);
        $day['seen'][$key]=max($previous,$now);
        $add=function($type,$id,$label)use(&$day){
            $index=$type.':'.hash('sha256',$id);
            $day['rows'][$index]??=['event'=>$type,'item'=>$label,'total'=>0];
            ++$day['rows'][$index]['total'];
        };
        if(!$previous || $now-$previous>=1800)$add('session','start','Sessioni');
        $add($event,$item,$title);
        if($event==='visit'){
            $country=$_SERVER['GEOIP_COUNTRY_CODE']??$_SERVER['GEOIP2_COUNTRY_CODE']??'';
            if(!preg_match('/^[A-Z]{2}$/D',$country)||$country==='XX')$country='N/D';
            $add('country',$country,$country);
            $add('language',$lang=($data['lang']??'')==='it'?'Italiano':'Inglese',$lang);
            $add('screen',$size=($data['small']??false)===true?'Fino a 767 px':'Da 768 px',$size);
        }
        saveState($db,$name,$day);
    });
}
function audience(PDO $db,int $now): array {
    expireStats($db,$now);
    $p=statsPrefix();
    $rows=[];$unique=[7=>[],30=>[],90=>[]];
    $days=sql($db,'SELECT name,payload FROM genesi_state WHERE name>=? AND name<=? ORDER BY name DESC',[$p,$p.gmdate('Y-m-d',$now)]);
    while($record=$days->fetch()){
        $date=substr($record['name'],strlen($p));
        $day=decode($record['payload']);
        foreach([7,30,90] as $n)if($date>=gmdate('Y-m-d',$now-($n-1)*86400))$unique[$n]+=$day['seen'];
        $rows[]=['day'=>$date,'event'=>'unique','item'=>'Browser unici','total'=>count($day['seen'])+($day['uniqueCount']??0)];
        foreach($day['rows'] as $row)$rows[]=['day'=>$date]+$row;
    }
    return ['rows'=>$rows,'unique'=>array_map('count',$unique),'today'=>gmdate('Y-m-d',$now),'preview'=>$p==='stats_preview:'];
}
