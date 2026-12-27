<?php
declare(strict_types=1);
require_once __DIR__.'/routes.php';

function field(array $data,string $key,int $max=180,bool $required=false): string {
    $s=$data[$key]??'';
    check(is_string($s) && mb_strlen($s)<=$max && (!$required || trim($s)!==''),'Controlla il campo '.$key.'.');
    return trim($s);
}
function linkField(array $data,string $key,bool $required=false): string {
    $s=field($data,$key,1800,$required);
    if($s==='')return '';
    $url=parse_url($s);
    check(filter_var($s,FILTER_VALIDATE_URL)!==false && ($url['scheme']??'')==='https' &&
        !isset($url['user']) && !isset($url['pass']) && !str_contains($s,'\\'),'Inserisci un link HTTPS valido.');
    return $s;
}
function dateValid(string $s): bool {
    return preg_match('/^\d{4}-\d{2}-\d{2}$/D',$s)===1 && checkdate((int)substr($s,5,2),(int)substr($s,8,2),(int)$s);
}
function uuidValid(string $s): bool {
    return preg_match('/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/D',$s)===1;
}
function mediaID(string $id): bool {
    return preg_match('/^[a-z0-9][a-z0-9-]{0,99}$/D',$id)===1;
}
function fromSnapshot(array $feed): array {
    foreach(['releases','shows','items','liveSets','presaves'] as $name) check(is_array($feed[$name]??null));
    check(empty($feed['hiddenIds']),'Verificare i contenuti nascosti prima di procedere.');
    $catalog=['releases'=>$feed['releases'],'shows'=>$feed['shows'],'records'=>[],'order'=>[],'revision'=>1];
    $tracks=array_column($feed['releases'],'id');
    foreach($feed['items'] as $item) {
        check($item['kind']==='hero'||($item['kind']==='track' && in_array($item['id'],$tracks,true)));
        check(empty($item['src']) || (str_starts_with($item['src'],'/files/') && uuidValid(substr($item['src'],7))));
        $catalog['records'][$item['id']]=$item;
    }
    foreach($feed['liveSets'] as $set) {
        $set['url']=$set['tracklist']??'';
        unset($set['tracklist']);
        $catalog['records'][$set['id']]=$set+['published'=>true,'updated_at'=>1];
        $catalog['order'][]=$set['id'];
    }
    foreach($feed['presaves'] as $ps) $catalog['records'][$ps['id']]=$ps+['published'=>true,'updated_at'=>1];
    return $catalog;
}
function tracks(array $catalog): array {
    $list=[];
    foreach($catalog['releases'] as $row){
        $list[$row['id']]=array_replace($row+['kind'=>'track','published'=>true,'src'=>'','updated_at'=>null],
            $catalog['records'][$row['id']]??[]);
    }
    return $list;
}
function ordered(array $c,string $kind): array {
    if($kind==='film')return array_map(fn($id)=>$c['records'][$id],$c['order']);
    $arr=array_values(array_filter($c['records'],fn($v)=>$v['kind']===$kind));
    usort($arr,fn($a,$b)=>$b['updated_at']<=>$a['updated_at']);
    return $arr;
}
function library(array $c,bool $admin): array {
    $sets=ordered($c,'film');
    $ps=ordered($c,'presave');
    $hero=ordered($c,'hero');
    $music=tracks($c);
    if($admin){
        $all=array_merge($ps,$sets,array_values($music),$hero);
        return ['items'=>$all,'setRevision'=>$c['revision'],'analytics'=>true,'showCount'=>count($c['shows'])];
    }
    $public=fn($rows)=>array_values(array_filter($rows,fn($v)=>$v['published']));
    $live=[];
    foreach($public($sets) as $set){
        $set['tracklist']=$set['url']??'';
        unset($set['url']);
        $live[]=$set;
    }
    return ['items'=>$public(array_merge($hero,array_values($music))),'liveSets'=>$live,
        'analytics'=>true,'shows'=>$c['shows'],'releases'=>$c['releases'],'presaves'=>$public($ps),
        'hiddenIds'=>array_values(array_keys(array_filter($music,fn($v)=>!$v['published'])))];
}
function reorder(array &$c,array $data): array {
    $ids=$data['ids']??null;
    check(is_array($ids) && array_is_list($ids) && count(array_filter($ids,'is_string'))===count($ids));
    $a=$ids;$b=$c['order'];sort($a);sort($b);
    check($a===$b && ($data['revision']??null)===$c['revision'],'Ordine cambiato. Ricarica Studio.',409);
    $c['order']=$ids;
    return ['revision'=>++$c['revision']];
}
function saveItem(array &$c,array $data,string $action,?array $upload): array {
    $id=field($data,'id',100,true);
    check(mediaID($id));
    $old=$c['records'][$id]??tracks($c)[$id]??null;
    check(($data['revision']??null)===($old['updated_at']??null),'La scheda è cambiata. Ricarica Studio.',409);
    $pre=in_array($action,['presaves','delete-presave'],true);
    $kind=$pre?'presave':($data['kind']??$old['kind']??'');
    check($old ? $old['kind']===$kind : ($pre || (uuidValid($id)&&in_array($kind,['film','hero'],true))));
    $updated=nextRevision($old['updated_at']??0);
    $row=$old??['id'=>$id,'kind'=>$kind];
    if($pre){
        check(str_starts_with($id,'presave-') && uuidValid(substr($id,8)));
        if($action==='delete-presave'){
            check($old!==null,'Pre Save non trovato.',404);
            unset($c['records'][$id]);
            return ['removed'=>true];
        }
        $date=field($data,'releaseDate',10);
        check(!$date || (dateValid($date) && $date>='2023-01-01' && $date<='2099-12-31'));
        $row['releaseDate']=$date;
        $row['year']=$date?(int)substr($date,0,4):null;
        $art=field($data,'cover',54000);
        check($art==='' || preg_match('~^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+={0,2}$~D',$art)===1,'Copertina non valida.');
        $row['cover']=$art;
    }
    $row['published']=$data['published']??$old['published']??true;
    check(is_bool($row['published']));
    if(isset($data['title'])||$pre||!$old) {
        $row['title']=field($data,'title',180,true);
        if(!$pre)$row['cover']=linkField($data,'cover');
        if($kind!=='hero')$row['url']=linkField($data,'url',$kind!=='film');
        if($kind==='track'||$pre) {
            $row['artist']=field($data,'artist',180,true);
            $row['label']=field($data,'label');
            $row['genre']=field($data,'genre',100);
            if($row['genre']!=='') {
                $genres=decode(file_get_contents(__DIR__.'/genres.json'));
                check(in_array($row['genre'],$genres,true),'Seleziona un genere Beatport.');
            }
            if(!$pre) {
                $year=$data['year']??$row['year'];
                check(is_int($year)&&$year>=2023&&$year<=(int)date('Y')+1);
                $row['year']=$year;
            }
        } elseif($kind==='film') {
            $row['caption']=field($data,'caption');
            if(($old['caption']??'')!==$row['caption'])unset($row['captionEn']);
            $row['youtube']=field($data,'youtube',11);
            foreach($c['records'] as $other)if($row['youtube'] && $other['id']!==$id && ($other['youtube']??'')===$row['youtube'])
                throw new Problem('Live Set già presente in archivio.',409);
            check(!$row['youtube'] || preg_match('/^[a-zA-Z0-9_-]{11}$/D',$row['youtube'])===1);
        }
    }
    if(!empty($data['detachPreview'])) {
        check(!$upload && $kind==='track' && !empty($row['src']));
        $row['src']='';
    }
    if($upload) {
        check($kind===$upload['kind'],'File non compatibile.',415);
        $row['src']='/api/media.php?id='.$upload['id'];
        if($kind==='film')$row['youtube']='';
    }
    if(in_array($kind,['film','hero'],true))check(!empty($row['src'])||!empty($row['youtube']),'Carica un video o indica YouTube.');
    if($kind==='film' && !$old){array_unshift($c['order'],$id);++$c['revision'];}
    $row['updated_at']=$updated;
    $c['records'][$id]=$row;
    return ['id'=>$id,'src'=>$row['src']??''];
}
function changeCatalog(PDO $db,string $action,array $data,?array $upload=null): array {
    return transaction($db,function() use($db,$action,$data,$upload) {
        $c=state($db,'catalog');
        seoInit($c);
        if($action==='delete-presave')seoRemember($c,field($data,'id',100,true));
        if($action==='slug')$result=seoChange($c,$data);
        else $result=$action==='live-sets'?reorder($c,$data):saveItem($c,$data,$action,$upload);
        seoInit($c);
        if($action!=='slug')++$c['seo']['version'];
        saveState($db,'catalog',$c);
        return $result;
    });
}
