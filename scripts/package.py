"""Build the versioned Windows ZIP with runtime files and pinned dependencies."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import hashlib, json, sys, os
root=Path(__file__).resolve().parents[1]
dest=Path(sys.argv[1] if len(sys.argv)>1 else root/'dist').resolve()
dest.mkdir(parents=True,exist_ok=True)
version=json.loads((root/'src/package.json').read_text())['version']
name=f'DIYexpress-{version}.zip'
files=[root/'start mobile access.cmd',root/'start DIYexpress.cmd',root/'Install optional tools.cmd',root/'README.md',root/'Dashboard.html',root/'CHANGELOG.md',root/'AGENTS.md',root/'LICENSE',root/'THIRD_PARTY_NOTICES.md']
files += [p for p in (root/'docs').rglob('*') if p.is_file() and p.suffix!='.cjs']
files += [p for p in (root/'src').iterdir() if p.is_file() and p.name in ('browser.cjs','crawler.cjs','cart.cjs','search-cli.cjs','report.cjs','server.cjs','agent.cjs','mcp.cjs','visual-service.cjs','visual-evidence.cjs','visual-triage.cjs','install-optional.cjs','optional-diagnostics.cjs','mobile-host.cjs','offer-crop.cjs','dashboard-template.html','optimizer.js','bom.js','sourcing.js','providers.js','circuit.js','kit.js','offer-data.cjs','market-locale.cjs','sku-target.cjs','search-url.js','search-queries.txt','links.json','listing-history.txt','package.json','package-lock.json')]
for folder,names in {
 'visual-tools':('package.json','package-lock.json','assets-manifest.json','prepare-assets.cjs','install.cmd'),
 'vision-tools':('package.json','package-lock.json','model-manifest.json','setup-model.cjs'),
 'mcp-sdk':('package.json','package-lock.json','server.mjs'),
}.items():
 for entry_name in names:
  p=root/folder/entry_name
  if not p.is_file(): raise SystemExit('Missing optional setup source: '+str(p))
  files.append(p)
files += [p for p in (root/'mobile-assets').rglob('*') if p.is_file()]
files += [root/'mobile-gateway'/p for p in ('Cargo.toml','Cargo.lock','rust-toolchain.toml','THIRD_PARTY_NOTICES.txt','src/main.rs','src/lib.rs','tests/contract.rs')]
binary=root/'mobile-gateway/bin'/('diyexpress-mobile.exe' if os.name=='nt' else 'diyexpress-mobile')
if not binary.is_file(): raise SystemExit('Missing platform gateway binary: '+str(binary))
files.append(binary)
for dep in ('playwright-core','yazl','buffer-crc32'):
 folder=root/'src/node_modules'/dep
 if not (folder/'package.json').is_file():raise SystemExit(f'Missing dependency: {dep}')
 files += [p for p in folder.rglob('*') if p.is_file()]
out=dest/name
with ZipFile(out,'w',ZIP_DEFLATED,compresslevel=8) as z:
 for p in sorted(set(files)):
  if p.is_symlink(): continue
  member=ZipInfo(p.relative_to(root).as_posix(),date_time=(2020,1,1,0,0,0))
  member.compress_type=ZIP_DEFLATED
  member.external_attr=(0o100755 if p==binary else 0o100644)<<16
  data=p.read_bytes()
  if p.suffix.lower()=='.cmd':data=data.replace(b'\r\n',b'\n').replace(b'\n',b'\r\n')
  z.writestr(member,data,compress_type=ZIP_DEFLATED,compresslevel=8)
with ZipFile(out) as z:
 assert z.testzip() is None
 assert 'start DIYexpress.cmd' in z.namelist()
 assert 'start mobile access.cmd' in z.namelist()
 assert binary.relative_to(root).as_posix() in z.namelist()
 assert 'mobile-gateway/THIRD_PARTY_NOTICES.txt' in z.namelist()
 assert 'Install optional tools.cmd' in z.namelist()
 assert 'LICENSE' in z.namelist()
 assert 'THIRD_PARTY_NOTICES.md' in z.namelist()
 assert 'src/install-optional.cjs' in z.namelist()
 assert 'src/optional-diagnostics.cjs' in z.namelist()
 assert 'DIYexpress-optional-diagnostics.json' not in z.namelist()
 assert not any(p.startswith(('visual-tools/node_modules/','visual-tools/assets/','vision-tools/node_modules/','vision-tools/models/','mcp-sdk/node_modules/')) for p in z.namelist())
 assert not any(any(n in p for n in ('progress.json','app-state.json','progresso.json','estado-local.json')) or 'PROMPT-DOT' in p for p in z.namelist())
digest=hashlib.sha256(out.read_bytes()).hexdigest()
(dest/'SHA256SUMS.txt').write_text(f'{digest}  {name}\n')
print(digest,name)
