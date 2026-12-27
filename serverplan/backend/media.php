<?php
declare(strict_types=1);

function mediaUpload(string $kind): array {
    $size=(int)($_SERVER['CONTENT_LENGTH']??0);
    check($size>0 && $size<=LIMIT_BYTES,'Dimensione file non valida. Massimo 90 MiB.',413);
    check(in_array($kind,['track','film','hero'],true));
    $id=bin2hex(random_bytes(16));
    $path=FILES.'/'.$id;
    $in=fopen('php://input','rb');
    $out=fopen($path,'xb');
    try {
        $bytes=stream_copy_to_stream($in,$out,LIMIT_BYTES+1);
        fclose($out);
        check($bytes===$size,'Caricamento incompleto.',400);
        $mime=(new finfo(FILEINFO_MIME_TYPE))->file($path);
        check($kind==='track'?$mime==='audio/mpeg':in_array($mime,['video/mp4','video/webm'],true),'Usa MP3 per le tracce, MP4 o WebM per i video.',415);
        return ['id'=>$id,'kind'=>$kind];
    } catch(Throwable $e) {if(is_file($path))unlink($path); throw $e;}
}
function byteRange(string $range,int $size): array {
    if($range==='')return [0,$size-1];
    check(preg_match('/^bytes=(\d*)-(\d*)$/D',$range,$match)===1 && ($match[1]!==''||$match[2]!==''),'Range non valido.',416);
    $begin=$match[1]===''?max(0,$size-(int)$match[2]):(int)$match[1];
    $end=$match[1]===''||$match[2]===''?$size-1:min($size-1,(int)$match[2]);
    check($begin<=$end,'Range non valido.',416);
    return [$begin,$end];
}
function deliver(PDO $db,string $id): never {
    check(in_array($_SERVER['REQUEST_METHOD'],['GET','HEAD'],true),'Metodo non consentito.',405);
    check(preg_match('/^[a-f0-9]{32}$/D',$id)===1,'File assente.',404);
    $catalog=state($db,'catalog');
    $visible=false;
    foreach($catalog['records'] as $r){
        if(($r['src']??'')==='/api/media.php?id='.$id && ($r['published'] || signedIn($db))){$visible=true;break;}
    }
    $path=FILES.'/'.$id;
    check($visible && is_file($path),'File assente.',404);
    $size=filesize($path);
    $range=$_SERVER['HTTP_RANGE']??'';
    try{[$begin,$end]=byteRange($range,$size);}
    catch(Problem $e){header('Content-Range: bytes */'.$size);throw $e;}
    $mime=(new finfo(FILEINFO_MIME_TYPE))->file($path);
    check(in_array($mime,['audio/mpeg','video/webm','video/mp4'],true),'File non valido.',415);
    header('Content-Type: '.$mime);
    header('Cross-Origin-Resource-Policy: same-origin');
    header('Content-Security-Policy: sandbox; default-src \'none\'');
    header('Accept-Ranges: bytes');
    if($range!==''){http_response_code(206);header("Content-Range: bytes $begin-$end/$size");}
    $length=$end-$begin+1;
    header('Content-Length: '.$length);
    if($_SERVER['REQUEST_METHOD']==='GET'){
        $fp=fopen($path,'rb');fseek($fp,$begin);
        while($length>0 && !feof($fp) && !connection_aborted()){
            $block=fread($fp,min(65536,$length));
            if($block===false||$block==='')break;
            echo $block;
            $length-=strlen($block);
        }
    }
    exit;
}
