"""Private cPanel patch, no access tokens, private keys or public site files."""
import pathlib,zipfile,time
root=pathlib.Path(__file__).resolve().parents[1]
private=['search-console.php','google-auth.php','dashboard.html']
public=['studio/google.php','studio/google.js','studio/search.js','studio/seo.js','studio/studio.css','studio/studio.js','studio/api.php']
with zipfile.ZipFile(root/'studio-oauth52.zip','w') as archive:
    for folder,prefix,names,mode in [('backend','genesi-control',private,0o600),('host','preview.genesimusic.com',public,0o644)]:
        for name in names:
            info=zipfile.ZipInfo(prefix+'/'+name,time.localtime()[:6])
            info.external_attr=(0o100000|mode)<<16
            info.compress_type=zipfile.ZIP_DEFLATED
            archive.writestr(info,(root/folder/name).read_bytes())
