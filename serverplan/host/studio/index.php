<?php
declare(strict_types=1);
$private=dirname(__DIR__,2).'/genesi-control';
require $private.'/core.php';
guard();
readfile($private.'/dashboard.html');
