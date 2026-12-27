"""Static preview only. Never replace the separately installed API, Studio or private files."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root = Path(__file__).resolve().parents[1]
with ZipFile(root / 'genesi-preview.zip', 'w', ZIP_DEFLATED) as z:
    z.write(root/'host/index.php','index.php')
    for f in (root/'dist').rglob('*'):
        if f.is_file() and not f.is_symlink() and f.suffix in ('.html','.css','.js','.jpg','.webp','.svg','.mp4'):
            z.write(f,'site/'+f.relative_to(root/'dist').as_posix())
    z.writestr('site/preview-target.txt','preview.genesimusic.com\n')
