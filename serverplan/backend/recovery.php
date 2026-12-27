<?php
declare(strict_types=1);

// No HTTP route for restoring, downloading or choosing paths.
const RECOVERY = __DIR__.'/recovery';
function backupPassword(#[SensitiveParameter] string $key): string {
    return bin2hex(hash_hkdf('sha256',hex2bin($key),32,'GENESI.Studio.backup.v1'));
}
function snapshotState(PDO $db): array {
    $out=[];
    foreach(sql($db,'SELECT name,payload FROM genesi_state') as $row){
        $n=$row['name'];
        if(in_array($n,['catalog','owner','sync'],true))$out[$n]=decode($row['payload']);
        // Save daily totals only. Never copy visitor codes or activity timestamps.
        if(preg_match('/^stats_(preview|live):\d{4}-\d{2}-\d{2}$/D',$n) && substr($n,-10)>=gmdate('Y-m-d',time()-89*86400)){
            $daily=decode($row['payload']);
            $out[$n]=['rows'=>$daily['rows'],'seen'=>[],'minute'=>0,'hits'=>0,'uniqueCount'=>count($daily['seen']??[])];
        }
    }
    check(isset($out['owner']['password'],$out['catalog']['records'],$out['sync']),'Attivazione incompleta.',409);
    return $out;
}
function mediaManifest(array $catalog,string $root): array {
    $files=[];
    foreach($catalog['records'] as $entry){
        if(empty($entry['src']))continue;
        check(preg_match('~^/api/media\.php\?id=([0-9a-f]{32})$~D',$entry['src'],$m)===1,'Media non locale.',409);
        $path=$root.'/'.$m[1];
        check(!is_link($path)&&is_file($path)&&filesize($path)>0,'Media mancante.',409);
        $files[$m[1]]=hash_file('sha256',$path);
    }
    return $files;
}
function restoreTest(array $snapshot,#[SensitiveParameter] string $secret): array {
    $rows=$snapshot['state'];
    check(strlen(getSeed($rows['owner']['totp'],$secret))===20);
    $mode='memoria';
    if(in_array('sqlite',PDO::getAvailableDrivers(),true)){
        $test=new PDO('sqlite::memory:');
        $test->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
        $test->exec(file_get_contents(__DIR__.'/schema.sql'));
        foreach($rows as $name=>$value){
            sql($test,'INSERT INTO genesi_state(name,payload) VALUES (?,?)',[$name,encode($value)]);
            check(state($test,$name)===$value);
        }
        $rows['catalog']=state($test,'catalog');
        $mode='SQLite in memoria';
    }
    $public=library($rows['catalog'],false);
    return ['mode'=>$mode,'tracks'=>count($public['releases']),'sets'=>count($public['liveSets']),
        'presaves'=>count($public['presaves']),'shows'=>count($public['shows']),'files'=>count($snapshot['files'])];
}
function verifyArchive(string $path,#[SensitiveParameter] string $secret): array {
    $zip=new ZipArchive();
    check($zip->open($path,ZipArchive::RDONLY)===true,'Archivio non leggibile.',503);
    try {
        $zip->setPassword(backupPassword($secret));
        $snapshot=decode($zip->getFromName('studio.json'));
        check($snapshot['version']===1 && $zip->numFiles===1+count($snapshot['files']));
        $result=restoreTest($snapshot,$secret);
        foreach($snapshot['files'] as $id=>$hash){
            check(preg_match('/^[a-f0-9]{32}$/D',(string)$id)===1);
            $stream=$zip->getStream('uploads/'.$id);
            check($stream!==false,'File non leggibile.',503);
            $ctx=hash_init('sha256');
            hash_update_stream($ctx,$stream);
            fclose($stream);
            check(hash_equals($hash,hash_final($ctx)),'Copia media incompleta.',503);
        }
        return $result;
    }finally{$zip->close();}
}
function lastBackup(): ?array {
    if(!is_file(RECOVERY.'/report.json'))return null;
    $report=decode(file_get_contents(RECOVERY.'/report.json'));
    return is_file(RECOVERY.'/'.$report['name'])?$report:null;
}
function createBackup(PDO $db,#[SensitiveParameter] string $secret): array {
    check(class_exists(ZipArchive::class) && method_exists(ZipArchive::class,'isEncryptionMethodSupported')
        && ZipArchive::isEncryptionMethodSupported(ZipArchive::EM_AES_256),'ZIP AES non disponibile sul server.',503);
    if(!is_dir(RECOVERY))check(mkdir(RECOVERY,0700),'Cartella non disponibile.',503);
    $lock=fopen(RECOVERY.'/backup.lock','c');
    check($lock && flock($lock,LOCK_EX|LOCK_NB),'Copia già in corso.',409);
    $name='studio-'.gmdate('Ymd-His').'-'.bin2hex(random_bytes(5)).'.zip';
    $tmp=RECOVERY.'/'.$name.'.part';
    try {
        $last=lastBackup();
        check(!$last||$last['time']<time()-60,'Attendi un minuto prima di creare una nuova copia.',409);
        check(count(glob(RECOVERY.'/studio-*.zip'))<3,'Tre copie presenti. Archivia una copia fuori dal server prima di continuare.',409);
        $rows=snapshotState($db);
        $files=mediaManifest($rows['catalog'],FILES);
        $zip=new ZipArchive();
        check($zip->open($tmp,ZipArchive::CREATE|ZipArchive::EXCL)===true,'Creazione archivio non riuscita.',503);
        try {
            $password=backupPassword($secret);
            check($zip->addFromString('studio.json',encode(['version'=>1,'state'=>$rows,'files'=>$files])));
            check($zip->setEncryptionName('studio.json',ZipArchive::EM_AES_256,$password));
            foreach($files as $id=>$hash){
                $entry='uploads/'.$id;
                check($zip->addFile(FILES.'/'.$id,$entry));
                check($zip->setCompressionName($entry,ZipArchive::CM_STORE));
                check($zip->setEncryptionName($entry,ZipArchive::EM_AES_256,$password));
            }
        }finally{check($zip->close(),'Salvataggio non riuscito.',503);}
        $report=verifyArchive($tmp,$secret)+['name'=>$name,'time'=>time(),'bytes'=>filesize($tmp)];
        check(rename($tmp,RECOVERY.'/'.$name),'Salvataggio non riuscito.',503);
        writePrivate(RECOVERY.'/report.json',encode($report));
        return $report;
    }finally{if(is_file($tmp))unlink($tmp);fclose($lock);}
}
