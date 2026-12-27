<?php
declare(strict_types=1);
require_once __DIR__.'/routes.php';

function seoUrl(string $path,string $lang): string {
    return ORIGIN.($lang?'/'.$lang:'').'/'.($path?$path.'/':'');
}
function seoCover(array $row): string {
    $img=$row['cover']??'';
    if(str_starts_with($img,'data:image/jpeg;base64,'))return ORIGIN.'/artwork/'.$row['id'].'.jpg';
    if(str_starts_with($img,'https://'))return $img;
    if(!empty($row['youtube']))return 'https://i.ytimg.com/vi/'.$row['youtube'].'/hqdefault.jpg';
    return ORIGIN.'/site/assets/hero.jpg';
}
function seoMeta(array $r,string $path,string $lang): array {
    $it=$lang==='it';
    $type=$r['kind'];
    $image=seoCover($r);
    $url=seoUrl($path,$lang);
    $artist=['@type'=>'Person','@id'=>seoUrl('','').'#genesi','name'=>'GENESI','jobTitle'=>'DJ & Producer'];
    $info=[];
    if($type==='section'){
        [$name,$description]=match($path){
            'music'=>[$it?'Musica':'Music',$it?'Scopri le uscite di GENESI, ascolta le anteprime e salva i prossimi singoli.':'Explore GENESI’s releases, play previews and pre-save upcoming tracks.'],
            'shows'=>[$it?'Date del tour':'Tour Dates',$it?'Scopri dove suonerà GENESI e trova i biglietti per le prossime date.':'Explore upcoming GENESI shows, venues and ticket links.'],
            'live-sets'=>['Live Sets',$it?'Guarda i DJ set di GENESI e consulta le tracklist disponibili.':'Watch GENESI live sets and explore available tracklists.'],
            'contact'=>[$it?'Contatti':'Contact',$it?'Contatta il team di GENESI per booking, management e stampa.':'Get in touch with GENESI’s booking, management and press teams.'],
            default=>[$it?'GENESI – Sito ufficiale | Musica, date e live set':'GENESI – Official Website | Music, Tour Dates & Live Sets',$it?'Sito ufficiale di GENESI, DJ e producer. Ascolta le ultime uscite, guarda i live set e trova i biglietti per i prossimi show.':'Discover DJ and producer GENESI’s latest releases, watch live sets and find tickets for upcoming shows.']
        };
        $title=$path?$name.' | GENESI':$name;
        $schema=$path?($path==='contact'?'ContactPage':'CollectionPage'):'WebSite';
        $info=['about'=>$artist,'inLanguage'=>$lang];
    }elseif($type==='show'){
        $past=seoPast($r['date']);
        $name='GENESI · '.$r['city'].' · '.$r['venue'];
        $title=$name.' | '.$r['date'];
        $description=$name.' · '.str_replace('T',' ',substr($r['datetime'],0,16)).' · '.($past?($it?'Evento concluso':'Past show'):($it?'Informazioni e biglietti':'Show details and tickets'));
        $schema='MusicEvent';
        $info=['startDate'=>$r['datetime'],'performer'=>$artist,'location'=>['@type'=>'Place','name'=>$r['venue']?:$r['city'],'address'=>['@type'=>'PostalAddress','addressLocality'=>$r['city']]]];
        if(!$past && $r['action']==='ticket')$info['offers']=['@type'=>'Offer','url'=>$r['url']];
    }elseif($type==='film'){
        $name=$r['title'];
        $title=$name.' | GENESI Live Sets';
        $description=($it?'Guarda ':'Watch ').$name.' · '.($it?($r['caption']??''):($r['captionEn']??$r['caption']??'')).(!empty($r['url'])?' · Tracklist':'');
        $schema='VideoObject';
        $info=['thumbnailUrl'=>$image,'creator'=>$artist];
        if(!empty($r['youtube']))$info['embedUrl']='https://www.youtube-nocookie.com/embed/'.$r['youtube'];
        elseif(!empty($r['src']))$info['contentUrl']=ORIGIN.$r['src'];
    }else{
        $pre=$type==='presave';
        $name=$r['title'];
        $title=$name.' – '.$r['artist'].($pre?' | Pre Save':'');
        $description=($pre?($it?'Pre-salva ':'Pre-save '):($it?'Ascolta ':'Listen to ')).implode(' · ',array_filter([$name,$r['artist'],$r['label']??'',$r['releaseDate']??'',$r['genre']??'']));
        $schema='MusicRecording';
        $info=array_filter(['byArtist'=>$artist,'creditText'=>$r['artist'],'genre'=>$r['genre']??'','datePublished'=>$pre?'':($r['releaseDate']??''),'sameAs'=>$pre?'':$r['url']]);
    }
    $json=['@context'=>'https://schema.org','@type'=>$schema,'name'=>$name,'url'=>$url,'description'=>$description,'image'=>$image]+$info;
    return compact('title','description','image','url','json');
}
function seoPages(array &$c,bool $admin=false): array {
    seoInit($c);
    $pages=[];
    foreach(['','music','shows','live-sets','contact'] as $path)$pages[$path]=['kind'=>'section','id'=>'page-'.$path,'published'=>true];
    foreach(seoItems($c) as $id=>$row){
        if(!$admin && !$row['published'])continue;
        $pages[$c['seo']['paths'][$id]]=$row;
    }
    return $pages;
}
function seoStudio(array $c): array {
    $out=[];
    foreach(seoPages($c,true) as $path=>$row){
        $id=$row['id'];
        $out[]=['id'=>$id,'path'=>$path,'kind'=>$row['kind'],'published'=>$row['published'],
            'history'=>$c['seo']['history'][$id]??[],'it'=>seoMeta($row,$path,'it'),'en'=>seoMeta($row,$path,'en')];
    }
    return ['pages'=>$out,'version'=>$c['seo']['version']];
}
function seoEscape(string $s): string {return htmlspecialchars($s,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
function seoHead(array $m,string $path,string $lang): string {
    $out='<title>'.seoEscape($m['title']).'</title><link rel="canonical" href="'.$m['url'].'">';
    foreach(['it','en','x-default'] as $l)$out.='<link rel="alternate" hreflang="'.$l.'" href="'.seoUrl($path,$l==='x-default'?'':$l).'">';
    foreach(['description'=>$m['description'],'twitter:card'=>'summary_large_image','twitter:title'=>$m['title'],'twitter:description'=>$m['description'],'twitter:image'=>$m['image']] as $k=>$v)$out.='<meta name="'.$k.'" content="'.seoEscape($v).'">';
    foreach(['title'=>$m['title'],'description'=>$m['description'],'url'=>$m['url'],'image'=>$m['image'],'type'=>'website','site_name'=>'GENESI','locale'=>$lang==='it'?'it_IT':'en_US'] as $k=>$v)$out.='<meta property="og:'.$k.'" content="'.seoEscape($v).'">';
    return $out.'<script type="application/ld+json">'.str_replace('<','\\u003c',encode($m['json'])).'</script>';
}
function seoMap(array $pages): string {
    $s='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
    foreach($pages as $p=>$r)foreach(['it','en'] as $l)$s.='<url><loc>'.seoUrl($p,$l).'</loc></url>';
    return $s.'</urlset>';
}
function seoBody(array $pages,string $path,string $lang,array $m): string {
    $r=$pages[$path];
    $body='<article id="server-page"><h1>'.seoEscape($m['title']).'</h1><p>'.seoEscape($m['description']).'</p>';
    if($r['kind']==='section'){
        foreach($pages as $p=>$item){
            if($p===$path || ($path && dirname($p)!==$path))continue;
            $body.='<p><a href="'.seoUrl($p,$lang).'">'.seoEscape(seoMeta($item,$p,$lang)['title']).'</a></p>';
        }
    }else{
        if(!empty($r['url']) && ($r['kind']!=='show'||!seoPast($r['date'])))
            $body.='<a href="'.seoEscape($r['url']).'">'.match($r['kind']){'show'=>'Event','presave'=>'Pre Save','film'=>'Tracklist',default=>'Spotify'}.'</a>';
        $body.='<p><a href="'.seoUrl(dirname($path),$lang).'">GENESI · '.dirname($path).'</a></p>';
    }
    return $body.'</article>';
}
function seoPublic(array $c,string $lang): array {
    $out=[];
    foreach(seoPages($c) as $path=>$r){
        $m=seoMeta($r,$path,$lang);
        $past=$r['kind']==='show' && seoPast($r['date']);
        $stats=$r['kind']==='show'?['countId'=>implode('|',[$r['date'],$r['city'],$r['venue']]),'action'=>$r['action']]:[];
        $out[$path]=$stats+['id'=>$r['id'],'kind'=>$r['kind'],'link'=>$past?'':($r['url']??''),'past'=>$past]+$m;
    }
    return $out;
}
