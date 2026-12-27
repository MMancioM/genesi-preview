<?php
declare(strict_types=1);

// All addresses and former owners live in the same locked snapshot as the catalog.
function seoSlug(string $text): string {
    $text=strtr(mb_strtolower($text),['à'=>'a','á'=>'a','â'=>'a','ã'=>'a','ä'=>'a','é'=>'e','è'=>'e','ë'=>'e','ì'=>'i','í'=>'i','ï'=>'i','ò'=>'o','ó'=>'o','ö'=>'o','ù'=>'u','ú'=>'u','ü'=>'u','ç'=>'c','ñ'=>'n','ø'=>'o']);
    return trim(substr(preg_replace('/[^a-z0-9]+/','-',$text),0,90),'-')?:'genesi';
}
function seoPast(string $day): bool {return $day<gmdate('Y-m-d',time()-43200);}
function seoEvent(array $r): string {
    if(preg_match('~^https://(?:www\.)?bandsintown\.com/(?:t|e|event)/([0-9]+)~',$r['url'],$m))return 'bit-'.$m[1];
    return 'event-'.substr(hash('sha256',$r['datetime'].'|'.$r['city'].'|'.$r['venue']),0,24);
}
function seoItems(array $c): array {
    $rows=tracks($c);
    foreach(['presave','film'] as $kind)foreach(ordered($c,$kind) as $row)$rows[$row['id']]=$row;
    foreach(array_merge($c['seo']['archive']??[],$c['shows']) as $row){
        $id=$row['_key']??seoEvent($row);
        $rows[$id]=$row+['kind'=>'show','published'=>true,'id'=>$id];
    }
    return $rows;
}
function seoSection(string $kind): string {
    return match($kind){'film'=>'live-sets','show'=>'shows',default=>'music'};
}
function seoInit(array &$c): void {
    $s=&$c['seo'];
    $s??=['paths'=>[],'aliases'=>[],'history'=>[],'archive'=>[],'pending'=>[],'version'=>0];
    $items=seoItems($c);
    foreach($s['paths'] as $id=>$p)if(!isset($items[$id])){
        $s['history'][$id][]=['path'=>$p,'at'=>time()];
        $s['aliases'][$p]=$id;
        unset($s['paths'][$id]);
    }
    $taken=array_flip($s['paths']);
    foreach($items as $id=>$row){
        if(isset($s['paths'][$id]))continue;
        $stem=seoSection($row['kind']).'/'.seoSlug($row['title']??$row['date'].'-'.$row['city']);
        $path=$stem;
        for($n=2;isset($taken[$path])||isset($s['aliases'][$path]);$n++)$path=$stem.'-'.$n;
        $s['paths'][$id]=$path;
        $taken[$path]=$id;
    }
}
function seoChange(array &$c,array $input): array {
    seoInit($c);
    $s=&$c['seo'];
    $id=field($input,'id',120,true);
    $slug=field($input,'slug',100,true);
    check(preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D',$slug)===1,'Usa lettere minuscole, numeri e trattini singoli.');
    $old=$s['paths'][$id]??null;
    check($old && ($input['before']??null)===$old && ($input['version']??null)===$s['version'],'Catalogo cambiato. Ricarica Studio.',409);
    $new=dirname($old).'/'.$slug;
    if($old===$new)return ['path'=>$old];
    check(!in_array($new,$s['paths'],true),'URL già assegnato. Scegline un altro.',409);
    $owner=$s['aliases'][$new]??null;
    if($owner && $owner!==$id && ($input['reuse']??false)!==true)return ['confirm'=>true];
    unset($s['aliases'][$new]);
    $s['aliases'][$old]=$id;
    $s['history'][$id][]=['path'=>$old,'at'=>time()];
    $s['paths'][$id]=$new;
    ++$s['version'];
    return ['path'=>$new];
}
function seoRemember(array &$c,string $id): void {
    $r=$c['records'][$id]??null;
    if(!$r || !$r['published'])return;
    $c['seo']['pending'][$id]=array_intersect_key($r,array_flip(['title','artist','releaseDate']))+['path'=>$c['seo']['paths'][$id]];
}
function seoSync(array &$c,array $old,string $kind): void {
    $s=&$c['seo'];
    if($kind==='tour'){
        $previous=[];
        foreach($old['shows'] as $r){
            $id=$r['_key']??seoEvent($r);
            if(seoPast($r['date']))$s['archive'][$id]=$r;
            $previous[$id]=$r;
        }
        foreach($c['shows'] as &$r){
            $id=seoEvent($r);
            if(!isset($previous[$id])){
                $same=array_filter($previous,fn($p)=>$p['city']===$r['city'] && $p['datetime']===$r['datetime']);
                if(count($same)===1)$id=array_key_first($same);
            }
            $r['_key']=$id;
            unset($previous[$id],$s['archive'][$id]);
        }
        unset($r);
    }else{
        $known=array_column($old['releases'],null,'id');
        $incoming=array_filter($c['releases'],fn($r)=>!isset($known[$r['id']]));
        foreach(ordered($c,'presave') as $pre)seoRemember($c,$pre['id']);
        // Never merge by title alone. Ambiguous matches remain separate.
        $pairs=[];
        foreach($s['pending'] as $pid=>$p)foreach($incoming as $r){
            $artists=fn($v)=>array_diff(explode('-',seoSlug($v)),['genesi','and','feat','featuring']);
            if(mb_strtolower($r['title'])!==mb_strtolower($p['title']) ||
                (!empty($p['releaseDate']) && $p['releaseDate']!==$r['releaseDate']) ||
                array_diff($artists($p['artist']),$artists($r['artist'])) ||
                array_diff($artists($r['artist']),$artists($p['artist'])))continue;
            $pairs[$pid][]=$r['id'];
        }
        $counts=array_count_values(array_merge(...array_values($pairs)));
        foreach($pairs as $pid=>$ids){
            $id=$ids[0];
            if(count($ids)!==1 || $counts[$id]!==1)continue;
            $path=$s['paths'][$pid]??$s['pending'][$pid]['path'];
            unset($s['paths'][$pid],$s['pending'][$pid],$c['records'][$pid]);
            if(in_array($path,$s['paths'],true)|| (($s['aliases'][$path]??$pid)!==$pid))continue;
            unset($s['aliases'][$path]);
            $s['paths'][$id]=$path;
            foreach($s['aliases'] as $a=>$owner)if($owner===$pid)$s['aliases'][$a]=$id;
            $s['history'][$id]=$s['history'][$pid]??[];
        }
    }
    ++$s['version'];
    seoInit($c);
}
