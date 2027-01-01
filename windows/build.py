"""Build a per-user Windows launcher from the already verified platform archive."""
from pathlib import Path
import hashlib, os, shutil, struct, subprocess, sys, tempfile, urllib.request, zipfile

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'dist'
VERSION = '22.24.0'
NODE_SHA256 = '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366'
APP = OUT / 'DIYexpress-4.0.2.zip'
EXE = OUT / 'DIYexpress-4.0.2-R6-Portable-x64.exe'


def payload(app, node, dest):
    if hashlib.sha256(node.read_bytes()).hexdigest() != NODE_SHA256:
        raise ValueError('Unexpected Node.js distribution')
    with zipfile.ZipFile(dest, 'w', zipfile.ZIP_DEFLATED, compresslevel=7) as target:
        with zipfile.ZipFile(app) as source:
            for name in source.namelist():
                target.writestr(name, source.read(name))
        with zipfile.ZipFile(node) as source:
            for name, member in [('node.exe', 'node.exe'), ('NODE-LICENSE.txt', 'LICENSE')]:
                target.writestr(name, source.read(f'node-v{VERSION}-win-x64/{member}'))
        for name in ('index.html', 'ui.css', 'ui.js', 'start.cjs', 'network.cjs', 'updates.cjs', 'self-test.cjs',
                     'QR-LICENSE.txt', 'package.json', 'package-lock.json',
                     'node_modules/qrcode-generator/package.json', 'node_modules/qrcode-generator/dist/qrcode.js'):
            target.write(HERE / name, 'windows/' + name)


def main():
    subprocess.run([sys.executable, 'scripts/verify-package.py', str(APP), '--platform', 'windows'],
                   check=True, cwd=HERE.parent)
    csc = Path(os.environ['SystemRoot']) / 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    with tempfile.TemporaryDirectory() as work:
        temp = Path(work)
        node = temp / 'node.zip'
        url = f'https://nodejs.org/dist/v{VERSION}/node-v{VERSION}-win-x64.zip'
        with urllib.request.urlopen(url, timeout=90) as source, node.open('wb') as out:
            shutil.copyfileobj(source, out)
        payload(APP, node, temp / 'app.zip')
        # Package the existing 192px PWA icon as a single-image ICO.
        png = (HERE.parent / 'mobile-assets/icon-192.png').read_bytes()
        icon = struct.pack('<HHHBBBBHHII', 0, 1, 1, 192, 192, 0, 0, 1, 32, len(png), 22)
        (OUT / 'setup.ico').write_bytes(icon + png)
        subprocess.run([str(csc), '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001',
                        '/reference:System.IO.Compression.dll', '/reference:System.Windows.Forms.dll',
                        '/reference:System.Drawing.dll', '/resource:app.zip,app.zip',
                        '/win32icon:' + str(OUT/'setup.ico'), '/out:' + str(EXE), str(HERE/'Launcher.cs')],
                       cwd=temp, check=True)
        folder = temp / 'Instalação com espaços'
        folder.mkdir()
        copy = folder / EXE.name
        shutil.copyfile(EXE, copy)
        env = dict(os.environ, PATH=os.environ['SystemRoot'] + r'\System32', TEMP=str(folder), TMP=str(folder))
        result = subprocess.run([str(copy), '--self-test'], env=env, timeout=130, cwd=folder)
        if result.returncode:
            raise RuntimeError(f'Windows EXE self-test failed at stage {result.returncode}')
        if list(folder.iterdir()) != [copy]:
            raise RuntimeError('Unexpected leftover files after launcher shutdown')
        print('PASS Windows x64 single-file startup, embedded Node, private pairing, offline quote and native tray Quit')
    digest = hashlib.sha256(EXE.read_bytes()).hexdigest()
    (OUT/'Portable-R6-SHA256.txt').write_bytes(f'{digest}  {EXE.name}\n'.encode())
    print(digest, EXE.name)


if __name__ == '__main__':
    main()
