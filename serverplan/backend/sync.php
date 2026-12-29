<?php
declare(strict_types=1);

require_once __DIR__.'/github-app.php';
const PROJECT_API='https://api.github.com/repos/MMancioM/genesi-preview';
function github(string $endpoint,#[SensitiveParameter] ?string $token,?array $payload=null): array {
    $headers=['Accept: application/vnd.github+json','X-GitHub-Api-Version: 2026-03-10','User-Agent: GENESI-Studio'];
    if($token!==null) $headers[]='Authorization: Bearer '.$token;
    $base=$endpoint==='/app/installations/'.STUDIO_INSTALL.'/access_tokens'?'https://api.github.com':PROJECT_API;
    $curl=curl_init($base.$endpoint);
    $body='';
    if($payload!==null){
        $headers[]='Content-Type: application/json';
        curl_setopt($curl,CURLOPT_POSTFIELDS,encode($payload));
    }
    curl_setopt_array($curl,[CURLOPT_HTTPHEADER=>$headers,CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>14,
        CURLOPT_FOLLOWLOCATION=>false,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_SSL_VERIFYPEER=>true,
        CURLOPT_WRITEFUNCTION=>static function($ch,$part)use(&$body){
            if(strlen($body)+strlen($part)>4194304)return 0;
            $body.=$part;
            return strlen($part);
        }]);
    $ok=curl_exec($curl);
    $code=curl_getinfo($curl,CURLINFO_HTTP_CODE);
    if($code===401)throw new GitHubUnauthorized('GitHub HTTP 401');
    check($ok && $code>=200 && $code<300,'GitHub HTTP '.$code.'. Verifica l’app e lo stato delle Actions.',502);
    return $body===''?[]:decode($body);
}
function checkedFeed(string $kind,array $feed,array $old): array {
    $music=$kind==='music';
    $rows=$feed[$music?'releases':'shows']??null;
    check(($feed['source']??null)===($music?'spotify':'bandsintown') && is_array($rows) && array_is_list($rows) && count($rows)<=3000);
    $ids=[];$urls=[];$out=[];
    foreach($rows as $t){
        $url=linkField($t,'url',true);
        if($music){
            $id=field($t,'id',100,true);
            $cover=linkField($t,'cover',true);
            $releaseDate=field($t,'releaseDate',10,true);
            $year=$t['year']??null;
            $title=field($t,'title',300,true);
            $label=field($t,'label',300,true);
            $artist=field($t,'artist',300,true);
            $genre=field($t,'genre',100);
            check(mediaID($id) && !isset($ids[$id]) && !isset($urls[$url]) &&
                preg_match('~^https://open\.spotify\.com/track/[a-zA-Z0-9]{22}$~D',$url)===1 &&
                preg_match('~^https://(image-cdn-(ak|fa)\.spotifycdn\.com|i\.scdn\.co)/image/[a-f0-9]+$~D',$cover)===1 &&
                dateValid($releaseDate) && $year===(int)substr($releaseDate,0,4) && $year>=2023 && !preg_match('/\bextended\b/i',$title));
            $ids[$id]=$urls[$url]=true;
            $out[]=compact('id','cover','releaseDate','year','title','label','artist','genre','url');
        } else {
            $date=field($t,'date',10,true);
            $datetime=field($t,'datetime',80,true);
            $city=field($t,'city',250,true);
            $venue=field($t,'venue',300);
            $action=field($t,'action');
            parse_str(parse_url($url,PHP_URL_QUERY)??'',$query);
            check(dateValid($date) && str_starts_with($datetime,$date.'T') && in_array($action,['ticket','event'],true) && !isset($query['app_id']));
            $out[]=compact('date','datetime','city','venue','action','url');
        }
    }
    if($music)check($out && !array_diff(array_column($old,'id'),array_keys($ids)),'Catalogo incompleto. Mantengo i dati precedenti.',502);
    return $out;
}
function applyFeed(array &$c,string $kind,array $feed): void {
    if($kind==='tour'){$c['shows']=checkedFeed($kind,$feed,$c['shows']);return;}
    $before=array_column($c['releases'],null,'id');
    $rows=checkedFeed($kind,$feed,$c['releases']);
    foreach($rows as $row){
        $id=$row['id'];
        if(!isset($c['records'][$id]))continue;
        check(isset($before[$id]) && $c['records'][$id]['kind']==='track');
        // Update fields that still follow Spotify. Keep editorial overrides and clip references.
        foreach($row as $k=>$value){
            if(($c['records'][$id][$k]??'')===($before[$id][$k]??''))$c['records'][$id][$k]=$value;
        }
        $c['records'][$id]['updated_at']=nextRevision($c['records'][$id]['updated_at']);
    }
    $c['releases']=$rows;
}
function syncNow(PDO $db,string $kind,string $run): array {
    $time=nowMs();
    $flow=$kind.'.yml';
    if($run===''){
        transaction($db,function()use($db,$kind,$time){
            $s=state($db,'sync');
            $old=$s[$kind]??[];
            $wait=in_array($old['status']??'',['starting','queued'],true)?720000:60000;
            check(($old['startedAt']??0)<=$time-$wait,'Aggiornamento già richiesto. Riprova più tardi.',429);
            $s[$kind]=['startedAt'=>$time,'status'=>'starting'];
            saveState($db,'sync',$s);
        });
        try{
            // Preview changes (including draft genres) never get pushed to the main catalogue.
            $dispatch=studioAction('/actions/workflows/'.$flow.'/dispatches',['ref'=>'main']);
            $id=(string)($dispatch['workflow_run_id']??'');
            check(preg_match('/^[0-9]{1,20}$/D',$id)===1,'Verifica la richiesta su GitHub.',502);
        } catch(Throwable $e){
            transaction($db,function()use($db,$kind,$time){
                $s=state($db,'sync');
                if($s[$kind]['startedAt']===$time)$s[$kind]['status']='failed';
                saveState($db,'sync',$s);
            });
            throw $e;
        }
        transaction($db,function()use($db,$kind,$id,$time){
            $s=state($db,'sync');
            check($s[$kind]['startedAt']===$time,'Richiesta superata.',409);
            $s[$kind]=['startedAt'=>$time,'status'=>'queued','id'=>$id];
            saveState($db,'sync',$s);
        });
        return ['id'=>$id,'queued'=>true];
    }
    $prev=state($db,'sync')[$kind]??[];
    check(preg_match('/^[0-9]{1,20}$/D',$run)===1 && ($prev['id']??null)===$run,'Richiesta sconosciuta.',404);
    if($prev['status']!=='queued')return ['id'=>$run,'status'=>'completed','conclusion'=>$prev['status'],'at'=>$prev['at']??$time];
    $job=studioAction('/actions/runs/'.$run);
    check((string)$job['id']===$run && explode('@',$job['path'])[0]==='.github/workflows/'.$flow && $job['head_branch']==='main' && $job['event']==='workflow_dispatch');
    if($job['status']!=='completed')return ['id'=>$run,'status'=>$job['status']];
    $data=[];
    $ok=$job['conclusion']==='success';
    if($ok){
        $path=$kind==='music'?'releases.json':'shows.json';
        $file=github('/contents/'.$path.'?ref=main',null);
        $data=decode(base64_decode($file['content'],true));
    }
    transaction($db,function()use($db,$kind,$run,$time,$ok,$data){
        $s=state($db,'sync');
        if($s[$kind]['id']!==$run||$s[$kind]['status']!=='queued')return;
        if($ok){
            $c=state($db,'catalog');
            seoInit($c);
            $previous=$c;
            applyFeed($c,$kind,$data);
            seoSync($c,$previous,$kind);
            saveState($db,'catalog',$c);
        }
        $s[$kind]['status']=$ok?'success':'failed';
        $s[$kind]['at']=$time;
        saveState($db,'sync',$s);
    });
    if(!$ok)recordSecurity('sync');
    return ['id'=>$run,'status'=>'completed','conclusion'=>$job['conclusion'],'at'=>$time];
}
