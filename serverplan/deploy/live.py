"""Package the public entry points only. Keep the existing private catalog and credentials."""
from pathlib import Path
from zipfile import ZipFile as Archive,ZipInfo,ZIP_DEFLATED
class ZipFile(Archive):
    def writestr(self,name,data):
        info=ZipInfo(name)
        info.external_attr=(0o100600 if name.startswith('genesi-control/') else 0o100644)<<16
        info.compress_type=ZIP_DEFLATED
        super().writestr(info,data)
root=Path(__file__).resolve().parents[1]
def read(name):return (root/name).read_text()
handler="""# SP BEGIN php handler
<IfModule mod_fcgid.c>
 AddHandler fcgid-script .php .php5 .php7 .phtml
 FcgidWrapper /usr/local/cpanel/cgi-sys/sp-ea-php85 .php
 FcgidWrapper /usr/local/cpanel/cgi-sys/sp-ea-php85 .php5
 FcgidWrapper /usr/local/cpanel/cgi-sys/sp-ea-php85 .php7
 FcgidWrapper /usr/local/cpanel/cgi-sys/sp-ea-php85 .phtml
</IfModule>
# SP END php handler
"""
rules=handler+r"""Options -Indexes
DirectoryIndex index.php index.html
RewriteEngine On
RewriteRule ^\.well-known/ - [L]
RewriteCond %{HTTPS} !=on [OR]
RewriteCond %{HTTP_HOST} !^genesimusic\.com$ [NC]
RewriteRule ^ https://genesimusic.com%{REQUEST_URI} [R=301,L]
RewriteRule ^index\.html$ / [R=301,L]
"""+read('host/seo.htaccess')
with ZipFile(root/'genesi-live55.zip','w',ZIP_DEFLATED) as z:
    z.writestr('genesi-control/core-live.php',read('backend/core.php').replace('https://preview.genesimusic.com','https://genesimusic.com'))
    z.writestr('genesi-control/dashboard-live.html',read('backend/dashboard.html').replace('Apri l’anteprima','Apri il sito').replace(' La nuova versione è ancora in anteprima.','').replace('Anteprima esclusa dai motori di ricerca. ',''))
    for f in (root/'dist').rglob('*'):
        if f.is_file():z.write(f,'public_html/site/'+f.relative_to(root/'dist').as_posix())
    z.writestr('public_html/site/live-target.txt','genesimusic.com')
    z.writestr('public_html/site/.htaccess','Options -Indexes\n<FilesMatch "(?i)\\.(php[0-9]*|phtml|phar|cgi|pl|py|shtml|upload)$">\nRequire all denied\n</FilesMatch>\n')
    for f in (root/'host').rglob('*'):
        if f.suffix not in ['.js','.css','.php'] or f.stem=='install':continue
        s=f.read_text().replace('/core.php','/core-live.php').replace('/dashboard.html','/dashboard-live.html')
        if f.name=='seo.js':s=s.replace('Anteprima esclusa · noindex','Sito ufficiale')
        if f==root/'host/index.php':
            s=s.replace("header('X-Robots-Tag: noindex, nofollow');","").replace('Disallow: /site/','Disallow: /site/index.html\\nSitemap: https://genesimusic.com/sitemap.xml')
            s=s.replace("$path=trim($uri,'/');",'''if($uri==='/index.php')$uri='/';
$page=str_replace('<meta name="robots" content="noindex,nofollow">','',$page);
$path=trim($uri,'/');''')
            assert 'noindex,nofollow' in read('dist/index.html')
        z.writestr('public_html/'+f.relative_to(root/'host').as_posix(),s)
with ZipFile(root/'genesi-switch55.zip','w',ZIP_DEFLATED) as z:z.writestr('public_html/.htaccess',rules)
with ZipFile(root/'genesi-fallback55.zip','w',ZIP_DEFLATED) as z:z.writestr('public_html/.htaccess',handler+'DirectoryIndex index.html index.php\n')
