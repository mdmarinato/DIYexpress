"""Build the versioned Windows ZIP with runtime files and pinned dependencies."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import argparse, hashlib, json, os
root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('destination',nargs='?',type=Path,default=root/'dist')
parser.add_argument('--platform',choices=('windows','linux'),default='windows' if os.name=='nt' else 'linux')
args=parser.parse_args()
dest=args.destination.resolve()
dest.mkdir(parents=True,exist_ok=True)
version=json.loads((root/'src/package.json').read_text())['version']
name=f'DIYexpress-{version}.zip'
files=[root/'start DIYexpress.cmd',root/'Install optional tools.cmd',root/'README.md',root/'AGENTS.md',root/'Dashboard.html',root/'CHANGELOG.md',root/'LICENSE',root/'THIRD_PARTY_NOTICES.md']
# Only published guides, credits and linked screenshots belong in the ZIP.
# Exclude development plans, generated fixtures and untracked local material.
guides = (
 'circuit2dsp-integration.md','circuits.txt','deep-study.md','install.md',
 'kicad-inventree-interchange.md','mcp-sdk.md','mcp.md','mobile-access.md',
 'projects.txt','release.md','supplier-research.md','test-checklist.md',
 'visual-evidence.md','visual-triage.md','screens/quick-home.png','screens/windows-r2.png',
 'screens/quick-progress.png','screens/quick-attention.png','screens/mobile-remote.png',
 'licenses/AliSearcher.txt','licenses/Circuit2DSP.txt','licenses/parts-finder-mcp.txt','licenses/validator.js.txt','quality-research.md',
 'references/README.txt','references/SOURCES.md','references/assembly-3.4.md',
 'references/catalog-3.3.md'
)
files += [root/'docs'/name for name in guides]
for part in ('MAX9744','MCP4725'):
 files += [root/'docs/references'/part/file for file in ('LICENSE','ORIGIN.txt','adafruit_'+part.lower()+'.py')]
for guide in ('vision-research.md','browser-stability.md','checkout.md'):
 p=root/'docs'/guide
 if p.is_file(): files.append(p)
files += [p for p in (root/'src').iterdir() if p.is_file() and p.name in ('launcher.cjs','phone-check.cjs','offer-check.cjs','checkout.cjs','checkout-ui.js','quote-review.js','checkout-summary.cjs','coupons.cjs','coupon-rules.js','optional-store.cjs','browser.cjs','crawler.cjs','cart.cjs','search-cli.cjs','report.cjs','server.cjs','agent.cjs','mcp.cjs','visual-service.cjs','visual-evidence.cjs','visual-triage.cjs','install-optional.cjs','optional-diagnostics.cjs','mobile-host.cjs','offer-crop.cjs','dashboard-template.html','optimizer.js','bom.js','sourcing.js','providers.js','circuit.js','kit.js','offer-data.cjs','postal-format.js','market-locale.cjs','reader-diagnostics.cjs','sku-target.cjs','search-url.js','search-queries.txt','links.json','listing-history.txt','package.json','package-lock.json')]
for folder,names in {
 'visual-tools':('package.json','package-lock.json','assets-manifest.json','prepare-assets.cjs'),
 'vision-tools':('package.json','package-lock.json','model-manifest.json','setup-model.cjs'),
 'mcp-sdk':('package.json','package-lock.json','server.mjs'),
}.items():
 for entry_name in names:
  p=root/folder/entry_name
  if not p.is_file(): raise SystemExit('Missing optional setup source: '+str(p))
  files.append(p)
files += [root/'mobile-assets'/file for file in ('icon-192.png','icon-512.png','manifest.webmanifest','offline.html','sw.js')]
files += [root/'mobile-gateway'/p for p in ('THIRD_PARTY_NOTICES.txt',)]
binary=root/'mobile-gateway/bin'/('diyexpress-mobile.exe' if args.platform=='windows' else 'diyexpress-mobile')
if not binary.is_file(): raise SystemExit('Missing platform gateway binary: '+str(binary))
files.append(binary)
for dep in ('playwright-core','yazl','buffer-crc32'):
 folder=root/'src/node_modules'/dep
 if not (folder/'package.json').is_file():raise SystemExit(f'Missing dependency: {dep}')
 for p in folder.rglob('*'):
  if not p.is_file(): continue
  # Trace viewers, recorder pages, HTML test reports and TypeScript
  # declarations are not used by the collector or the offline dashboard.
  if dep=='playwright-core' and p.relative_to(folder).as_posix().startswith(('types/','lib/vite/')): continue
  files.append(p)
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
 assert sorted(p for p in z.namelist() if p.lower().endswith('.cmd'))==['Install optional tools.cmd','start DIYexpress.cmd']
 assert 'src/launcher.cjs' in z.namelist()
 assert 'src/optional-store.cjs' in z.namelist()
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
