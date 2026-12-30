"""Create a versioned Windows ZIP with only runtime source + pinned dependencies."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib, json, sys
root=Path(__file__).resolve().parents[1]
dest=Path(sys.argv[1] if len(sys.argv)>1 else root/'dist').resolve()
dest.mkdir(parents=True,exist_ok=True)
version=json.loads((root/'src/package.json').read_text())['version']
name=f'DIYexpress-{version}.zip'
files=[root/'INICIAR.cmd',root/'README.md',root/'Painel.html',root/'CHANGELOG.md',root/'AGENTS.md']
files += [p for p in (root/'docs').rglob('*') if p.is_file() and p.suffix!='.cjs']
files += [p for p in (root/'src').iterdir() if p.is_file() and p.name in ('abrir.cjs','ali.cjs','carrinho.cjs','livre.cjs','registro.cjs','server.cjs','modelo.html','optimizer.js','bom.js','sourcing.js','providers.js','buscas.txt','links.json','historico.txt','package.json','package-lock.json')]
for dep in ('playwright-core','yazl','buffer-crc32'):
 folder=root/'src/node_modules'/dep
 if not (folder/'package.json').is_file():raise SystemExit(f'Missing dependency: {dep}')
 files += [p for p in folder.rglob('*') if p.is_file()]
out=dest/name
with ZipFile(out,'w',ZIP_DEFLATED,compresslevel=8) as z:
 for p in sorted(set(files)):
  if p.is_symlink(): continue
  z.write(p,p.relative_to(root).as_posix())
with ZipFile(out) as z:
 assert z.testzip() is None
 assert 'INICIAR.cmd' in z.namelist()
 assert not any('progresso.json' in p or 'estado-local.json' in p or 'PROMPT-DOT' in p for p in z.namelist())
digest=hashlib.sha256(out.read_bytes()).hexdigest()
(dest/'SHA256SUMS.txt').write_text(f'{digest}  {name}\n')
print(digest,name)
