"""Pack only preview host files and the validated static build, no credentials."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root = Path(__file__).resolve().parents[1]
with ZipFile(root / 'genesi-preview.zip', 'w', ZIP_DEFLATED) as z:
    for folder,prefix in [('host',''),('dist','site/')]:
        for f in (root/folder).rglob('*'):
            if f.is_file() and not f.is_symlink() and (f.suffix in ('.html','.css','.js','.jpg','.webp','.svg','.mp4') or f.relative_to(root).as_posix() in ('host/index.php','host/api/index.php','host/studio/index.php')):
                z.write(f,prefix+f.relative_to(root/folder).as_posix())
    z.writestr('site/preview-target.txt','preview.genesimusic.com\n')
