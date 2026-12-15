<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store, max-age=0');
header('X-Content-Type-Options: nosniff');
function reply($value, $status=200) {
    http_response_code($status);
    echo json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
$action=$_GET['action']??'gallery';
$file=__DIR__.'/content.php';
$prefix="<?php exit; ?>\n";
function records(){
    global $file,$prefix;
    $json=is_file($file)?substr(file_get_contents($file),strlen($prefix)):file_get_contents(__DIR__.'/initial.json');
    $data=json_decode($json,true);
    if(!is_array($data))reply('Storage error',500);
    return $data;
}
if($action==='gallery'){
    $data=records();
    $data['works']=array_values(array_filter($data['works'],fn($w)=>$w['published'] && in_array($w['id'],$data['featured'],true)));
    reply($data);
}
$local=in_array($_SERVER['HTTP_HOST'],['localhost:3188','127.0.0.1:3188'],true);
if(!$local && empty($_SERVER['HTTPS']))reply('HTTPS required',403);
if (PHP_SAPI==='cli-server' && $local) session_save_path(dirname(__DIR__,2).'/php-test/sessions');
session_name('wilczekOwner');
session_set_cookie_params(['path'=>rtrim(dirname($_SERVER['SCRIPT_NAME']),'/').'/','secure'=>!$local,'httponly'=>true,'samesite'=>'Strict']);
session_start();
if($action!=='state' && ($_SERVER['REQUEST_METHOD']!=='POST'||($_SERVER['HTTP_X_WILCZEK']??'')!=='settings'))reply('Invalid request',403);
// The original credential is valid only until the first password change.
$credential=__DIR__.'/private-password.php';
function readCredential(){
    global $credential,$prefix;
    if(!is_file($credential))return null;
    $raw=@file_get_contents($credential);
    if(!$raw||strncmp($raw,$prefix,strlen($prefix))!==0)reply('Storage error',500);
    return substr($raw,strlen($prefix));
}
function correctPassword($pass,$hash){
    if(!is_string($pass)||strlen($pass)>1024)return false;
    return $hash===null ? hash_equals('335dd5924ac5b76127d7d750f23ddebfdd74bb0dce2d439534555c9fc1d9ac6c',hash('sha256',$pass)) : password_verify(hash('sha256',$pass),$hash);
}
function renewOwner($hash){
    session_regenerate_id(true);
    $_SESSION['until']=time()+28800;
    $_SESSION['revision']=hash('sha256',$hash??'initial');
}
$hash=readCredential();
if($action==='login'){
    $pass=json_decode(file_get_contents('php://input'),true)['password']??'';
    if(!correctPassword($pass,$hash)){usleep(500000);reply('Invalid password',401);}
    renewOwner($hash);
    reply(true);
}
if(($_SESSION['until']??0)<time()||($_SESSION['revision']??hash('sha256','initial'))!==hash('sha256',$hash??'initial'))reply('Sign in',401);
if($action==='password'){
    $input=json_decode(file_get_contents('php://input',false,null,0,8192),true);
    $new=$input['next']??null;
    if(!is_string($new)||strlen($new)>1024||!trim($new)||preg_match_all('/./us',$new)<12||$new!==($input['confirm']??null))reply('Invalid new password',400);
    if(!correctPassword($input['current']??null,$hash)){usleep(500000);reply('Incorrect password',403);}
    if($new===$input['current'])reply('Unchanged',400);
    // Prehash to avoid truncating long UTF-8 passphrases with bcrypt.
    $next=password_hash(hash('sha256',$new),PASSWORD_DEFAULT);
    if(!$next)reply('Hash error',500);
    umask(0077);
    $lock=fopen(__DIR__.'/private-password-lock.php','c');
    if(!$lock||!flock($lock,LOCK_EX))reply('Storage error',500);
    clearstatcache();
    if(readCredential()!==$hash)reply('Sign in',401);
    $tmp=__DIR__.'/private-'.bin2hex(random_bytes(16)).'.php';
    $payload=$prefix.$next;
    if(file_put_contents($tmp,$payload)!==strlen($payload)||!rename($tmp,$credential))reply('Storage error',500);
    fclose($lock);
    renewOwner($next);
    reply(true);
}
if($action==='logout'){session_destroy();reply(true);}
if($action==='state')reply(records());
if(in_array($action,['chat','connect','configured'],true))require __DIR__.'/assistant.php';
if($action==='upload'){
    $buf=file_get_contents('php://input',false,null,0,59000001);
    if(strlen($buf)>59000000||strlen($buf)<20)reply('File size',413);
    if(substr($buf,0,4)==='glTF'){
        $meta=unpack('Vversion/Vlength/Vjson',substr($buf,4,12));
        $doc=json_decode(substr($buf,20,$meta['json']),true);
        if($meta['version']!==2||$meta['length']!==strlen($buf)||empty($doc['meshes']))reply('Invalid GLB',400);
        foreach(array_merge($doc['images']??[],$doc['buffers']??[]) as $item)if(isset($item['uri']))reply('Embedded GLB only',400);
        $ext='glb';
    }else{
        $info=@getimagesizefromstring($buf);
        $ext=['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'][$info['mime']??'']??null;
        if(!$ext||$info[0]*$info[1]>50000000)reply('Invalid image',400);
    }
    $name='media-'.bin2hex(random_bytes(16)).'.'.$ext;
    if(file_put_contents(__DIR__.'/'.$name,$buf,LOCK_EX)!==strlen($buf))reply('Upload failed',500);
    reply($name);
}
if($action==='save'){
    $d=json_decode(file_get_contents('php://input'),true);
    if(empty($d['works'])||empty($d['featured'])||!in_array('pl',$d['enabled']??[],true)||array_diff($d['enabled'],['pl','en','es','zh','ja']))reply('Invalid gallery',400);
    $count=0;
    foreach($d['works'] as $w){
        if(!trim($w['title']['pl']??'')||!trim($w['description']['pl']??''))reply('PL required',400);
        foreach(['width','height','depth'] as $k)if(isset($w[$k])&&(!is_numeric($w[$k])||$w[$k]<=0))reply('Dimensions',400);
        foreach(array_merge([$w['model']],$w['images']) as $path)if($path!==''&&!preg_match('/^[a-zA-Z0-9_-]+\.(glb|png|webp|jpg)$/D',$path))reply('Invalid file',400);
        if($w['published']&&in_array($w['id'],$d['featured'],true)){
            if(empty($w['interactive']?$w['model']:($w['images'][0]??'')))reply('Missing media',400);
            $count++;
        }
    }
    if(!$count)reply('Empty gallery',400);
    $tmp=$file.'.'.bin2hex(random_bytes(8)).'.php';
    $payload=$prefix.json_encode($d,JSON_HEX_TAG|JSON_UNESCAPED_UNICODE);
    if(file_put_contents($tmp,$payload,LOCK_EX)!==strlen($payload)||!rename($tmp,$file))reply('Save failed',500);
    reply(true);
}
reply('Unknown action',404);
