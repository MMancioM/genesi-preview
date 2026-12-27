"""Build the preview-only cPanel patch. No config, database, uploads or credentials."""
import pathlib,zipfile,time
root=pathlib.Path(__file__).resolve().parents[1]
private=['routes.php','seo.php','core.php','catalog.php','sync.php','dashboard.html']
public=['studio/seo.js','studio/studio.css','studio/studio.js','studio/api.php','api/index.php','index.php']
with zipfile.ZipFile(root/'studio-seo51.zip','w') as archive:
    for folder,prefix,names,mode in [('backend','genesi-control',private,0o600),('host','preview.genesimusic.com',public,0o644)]:
        for name in names:
            info=zipfile.ZipInfo(prefix+'/'+name,time.localtime()[:6])
            info.external_attr=(0o100000|mode)<<16
            info.compress_type=zipfile.ZIP_DEFLATED
            archive.writestr(info,(root/folder/name).read_bytes())
