"""Publish static assets via explicit FTPS to the selected, marker-checked site."""
from ftplib import FTP_TLS, FTP
from pathlib import Path
from io import BytesIO
import os, re, ssl, socket

HOST = "cms017.cmshigh.com"
USER = "deploy-preview@preview.genesimusic.com"
TARGET = b"preview.genesimusic.com"

class SecurePreview(FTP_TLS):
    # Reuse the control session for servers requiring TLS session binding.
    def ntransfercmd(self, cmd, rest=None):
        if not self._prot_p:
            raise RuntimeError("Encrypted data channel required")
        data, size = FTP.ntransfercmd(self, cmd, rest)
        return self.context.wrap_socket(data,server_hostname=self.host,session=self.sock.session),size

def read(ftp, path):
    f = BytesIO()
    ftp.retrbinary("RETR " + path, f.write)
    return f.getvalue()

def files(root):
    paths = []
    for path in sorted(root.rglob('*')):
        if path.is_symlink(): raise ValueError('Symlink rejected')
        if path.is_dir(): continue
        name = path.relative_to(root).as_posix()
        if not re.fullmatch(r'(?:index|studio-privacy)\.html|build/[\w-]+\.(?:css|js)|assets/[\w-]+\.(?:mp4|svg|webp|jpg)',name):
            raise ValueError('Unexpected build file: '+name)
        paths.append(name)
    if 'index.html' not in paths or not any(p.endswith('.js') for p in paths):
        raise ValueError('Incomplete preview')
    return sorted(paths,key=lambda p: p == 'index.html')

def deploy():
    live=os.environ.get('DEPLOY_TARGET')=='production'
    login='deploy-live@genesimusic.com' if live else USER
    marker='live-target.txt' if live else 'preview-target.txt'
    expected=b'genesimusic.com' if live else TARGET
    if os.environ.get('GITHUB_REF') != 'refs/heads/develop': raise ValueError('Wrong branch')
    root=Path('dist')
    names=files(root)
    with SecurePreview(context=ssl.create_default_context(), timeout=30) as ftp:
        ftp.connect(HOST,21)
        # Verify that the certified Serverplan host corresponds to our FTP endpoint.
        if ftp.sock.getpeername()[0] not in socket.gethostbyname_ex("ftp.genesimusic.com")[2]:
            raise RuntimeError("Serverplan endpoint changed")
        ftp.auth()
        ftp.login(login,os.environ.pop('DEPLOY_PASSWORD'))
        ftp.prot_p()
        if read(ftp,marker).strip()!=expected:
            raise RuntimeError('Deployment marker not found')
        for name in names:
            data=(root/name).read_bytes()
            tmp=name+'.upload'
            ftp.storbinary('STOR '+tmp,BytesIO(data),65536)
            if ftp.size(tmp)!=len(data): raise RuntimeError('Incomplete upload')
            ftp.rename(tmp,name)
        if read(ftp,'index.html')!=(root/'index.html').read_bytes():
            raise RuntimeError('Published index does not match')
        print('Deployment verified via FTPS:',len(names),'files')
if __name__=='__main__': deploy()
