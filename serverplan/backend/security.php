<?php
declare(strict_types=1);

// Aggregate by minute, without request data, identities, IP addresses or exception details.
const SECURITY_EVENTS = [
    'login'=>'Accesso riuscito', 'failed'=>'Accesso fallito', 'factor'=>'Secondo fattore respinto',
    'blocked'=>'Limite accessi raggiunto', 'denied'=>'Richiesta a Studio rifiutata',
    'logout-others'=>'Altre sessioni revocate', 'backup'=>'Backup creato',
    'upload'=>'Media modificati', 'studio'=>'Errore server di Studio',
    'public'=>'Errore server del sito', 'api'=>'Errore API pubblica',
    'sync'=>'Errore aggiornamento catalogo'
];
function securityJournal(?string $event=null, ?int $clock=null, string $dir=__DIR__): array {
    $minute=intdiv($clock??time(),60);
    $lock=fopen($dir.'/.events.lock','c');
    if(!$lock)throw new RuntimeException('journal');
    try {
        if(!flock($lock,LOCK_EX))throw new RuntimeException('journal');
        $file=$dir.'/.events.json';
        $rows=is_file($file)?decode(file_get_contents($file)):[];
        $recent=array_filter($rows,fn($k)=>$k>$minute-10080,ARRAY_FILTER_USE_KEY);
        if($event!==null && isset(SECURITY_EVENTS[$event])){
            $recent[$minute][$event]=min(999999,1+($recent[$minute][$event]??0));
        }
        while(count($recent)>512)unset($recent[array_key_first($recent)]);
        if($recent!==$rows)writePrivate($file,encode($recent));
    } finally {fclose($lock);}
    if($event!==null)return [];
    $items=[]; $fails=[]; $warnings=[];
    foreach($recent as $at=>$counts){
        $fails[$at]=($counts['failed']??0)+($counts['factor']??0);
        $sum=0;
        for($i=0;$i<15;$i++)$sum+=$fails[$at-$i]??0;
        if($at>$minute-1440){
            if($sum>=5)$warnings['failed']='Almeno 5 accessi falliti in 15 minuti';
            if(isset($counts['factor']))$warnings['factor']='Secondo fattore respinto dopo la password';
            if(isset($counts['blocked']))$warnings['blocked']='Limite di accessi raggiunto';
            if(array_intersect_key($counts,array_flip(['studio','public','api','sync'])))$warnings['error']='Errori del servizio';
        }
        foreach($counts as $key=>$count)$items[]=['time'=>$at*60,'label'=>SECURITY_EVENTS[$key],'count'=>$count];
    }
    return ['alerts'=>array_values($warnings),'events'=>array_slice(array_reverse($items),0,100)];
}
function recordSecurity(string $event): void {
    try {securityJournal($event);}
    catch(Throwable $e){error_log('[GENESI] Registro eventi non disponibile');}
}
function monitorSecurity(): void {
    $code=(int)http_response_code();
    $path=$_SERVER['SCRIPT_NAME']??'';
    $studio=str_starts_with($path,'/studio/');
    if($code>=500 || in_array(error_get_last()['type']??0,[E_ERROR,E_PARSE,E_COMPILE_ERROR,E_USER_ERROR],true)){
        recordSecurity($studio?'studio':(str_starts_with($path,'/api/')?'api':'public'));
    }elseif($studio && $code===403)recordSecurity('denied');
}
