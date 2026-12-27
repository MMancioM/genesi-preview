<?php
declare(strict_types=1);
$private=dirname(__DIR__,2).'/genesi-control';
require $private.'/core.php';
guard();
require $private.'/catalog.php';
check(in_array($_SERVER['REQUEST_METHOD'],['GET','HEAD'],true),'Metodo non consentito.',405);
if(!is_file(CONFIG)) reply(decode(file_get_contents($private.'/seed.json')));
require $private.'/seo.php';
$c=state(connectDb(config()),'catalog');
seoInit($c);
$data=library($c,false);
foreach($data['shows'] as &$row)$row['_key']??=seoEvent($row);
unset($row);
reply($data+['routes'=>seoPublic($c,($_GET['lang']??'')==='it'?'it':'en')]);
