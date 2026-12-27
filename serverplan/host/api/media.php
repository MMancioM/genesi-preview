<?php
declare(strict_types=1);
$private=dirname(__DIR__,2).'/genesi-control';
require $private.'/core.php';
guard();
require $private.'/auth.php';
require $private.'/media.php';
deliver(connectDb(config()),(string)($_GET['id']??''));
