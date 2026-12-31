"""Audit a CI ZIP without executing or extracting it (Python 3.11+).

Run at the release commit after npm ci --ignore-scripts in src:
    python scripts/verify-package.py dist/DIYexpress-4.0.2.zip
    python scripts/verify-package.py dist/DIYexpress-4.0.2.zip --platform linux

Compare the printed digest to the trusted CI result. A matching local manifest
alone cannot authenticate an archive. Platform smoke tests are still required.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import stat
import subprocess
import tomllib
from zipfile import BadZipFile, ZipFile

ROOT = Path(__file__).resolve().parents[1]
COMMANDS = {'Install optional tools.cmd', 'start DIYexpress.cmd'}
CHECKOUT = {'src/checkout.cjs', 'src/checkout-ui.js', 'src/checkout-summary.cjs', 'src/coupons.cjs', 'docs/checkout.md'}


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def source_files():
    # Use the committed snapshot, never the dashboard of a local shopping session.
    data = subprocess.check_output(['git', 'archive', '--format=zip', 'HEAD'], cwd=ROOT)
    with ZipFile(io.BytesIO(data)) as snapshot:
        return {n: snapshot.read(n) for n in snapshot.namelist() if not n.endswith('/')}


def inputs(source):
    names = COMMANDS | {'AGENTS.md', 'README.md', 'Dashboard.html', 'CHANGELOG.md',
                        'LICENSE', 'THIRD_PARTY_NOTICES.md', 'mobile-gateway/THIRD_PARTY_NOTICES.txt'}
    names.update(n for n in source if n.startswith(('src/', 'mobile-assets/', 'docs/', 'mcp-sdk/',
                                                    'visual-tools/', 'vision-tools/'))
                 and not n.endswith(('.gitignore', '.test.cjs', '.test.mjs'))
                 and not n.startswith(('docs/screens/', 'docs/superpowers/')))
    names.difference_update({'docs/references/audio-audit.cjs', 'visual-tools/install.cmd',
                             'src/run-tests.cjs', 'src/runtime-smoke.cjs'})
    names.update('docs/screens/' + image + '.png' for image in
                 ('windows-r2', 'quick-home', 'quick-progress', 'quick-attention', 'mobile-remote'))
    require(CHECKOUT <= names, 'Checkout sources or instructions missing at HEAD')
    expected = {name: source[name] for name in names}
    lock = json.loads(source['src/package-lock.json'])
    for dep in ('playwright-core', 'buffer-crc32', 'yazl'):
        module = 'node_modules/' + dep
        folder = ROOT / 'src' / module
        actual = json.loads((folder / 'package.json').read_bytes())
        require(actual['name'] == dep and actual['version'] == lock['packages'][module]['version'],
                f'Run npm ci in src to restore {dep}')
        for file in folder.rglob('*'):
            relative = file.relative_to(folder).as_posix()
            if dep == 'playwright-core' and relative.startswith(('types/', 'lib/vite/')):
                continue
            if file.is_file():
                expected[file.relative_to(ROOT).as_posix()] = file.read_bytes()
        require('src/' + module + '/LICENSE' in expected, f'Missing {dep} license')
    for notice in ('NOTICE', 'ThirdPartyNotices.txt'):
        require('src/node_modules/playwright-core/' + notice in expected, 'Missing Playwright notice')
    return expected


def architecture(data, platform):
    if platform == 'windows':
        offset = int.from_bytes(data[60:64], 'little')
        require(data[:2] == b'MZ' and offset >= 64 and
                data[offset:offset+6] == b'PE\0\0\x64\x86' and
                data[offset+24:offset+26] == b'\x0b\x02', 'Expected a Windows x64 PE32+ gateway')
    else:
        require(data[:6] == b'\x7fELF\x02\x01' and data[18:20] == b'\x3e\0',
                'Expected a Linux x64 ELF gateway')


def verify(archive, platform, draft):
    source = source_files()
    version = json.loads(source['src/package.json'])['version']
    require(archive.name == f'DIYexpress-{version}.zip', 'Unexpected ZIP filename')
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    manifest = archive.with_name('SHA256SUMS.txt').read_text(encoding='ascii').splitlines()
    require(manifest == [f'{digest}  {archive.name}'], 'SHA-256 manifest mismatch')
    expected = inputs(source)
    binary = 'mobile-gateway/bin/diyexpress-mobile' + ('.exe' if platform == 'windows' else '')
    with ZipFile(archive) as z:
        names = z.namelist()
        require(len(names) == len(set(n.casefold() for n in names)), 'Duplicate or case-colliding paths')
        require(set(names) == set(expected) | {binary}, 'Unexpected or missing package files')
        require({n for n in names if n.lower().endswith('.cmd')} == COMMANDS, 'Unexpected launchers')
        private = r'(^|/)(\.env|\.git|app-state|progress\.json|progresso\.json|estado-local|optional-tools|uninstall|desinstal|cookies|login data|review-|plan\.json|diyexpress-.*diagnostics|prompt-dot)'
        for entry in z.infolist():
            name = entry.filename
            require(not re.search(private, name, re.I), 'Private material in package')
            require(stat.S_ISREG(entry.external_attr >> 16), 'Only regular files allowed')
            limit = 16 * 1024**2 if name == binary else 2 * len(expected[name])
            require(0 < entry.file_size <= limit, 'Unexpected package member size')
            data = z.read(entry)  # also validates the per-file CRC
            if name == binary:
                architecture(data, platform)
                continue
            original = expected[name]
            if name in COMMANDS:
                require(data == original.replace(b'\r\n', b'\n').replace(b'\n', b'\r\n'),
                        f'Incorrect Windows command contents or line endings in {name}')
            elif not name.startswith('src/node_modules/') and not name.endswith('.png'):
                require(data.replace(b'\r\n', b'\n') == original.replace(b'\r\n', b'\n'),
                        f'Package differs from release commit in {name}')
            else:
                require(data == original, f'Content mismatch in {name}')
        lock = json.loads(z.read('src/package-lock.json'))
        require(lock['version'] == lock['packages']['']['version'] == version, 'Lock version mismatch')
        for name in ('Dashboard.html', 'src/dashboard-template.html', 'start DIYexpress.cmd'):
            require(f'DIYexpress {version}'.encode() in z.read(name), f'Version mismatch in {name}')
        for name in ('CHANGELOG.md', 'docs/release.md'):
            require(version in z.read(name).decode('utf8')[:160], f'Stale version in {name}')
        candidate = f'## {version} (unreleased)' in z.read('CHANGELOG.md').decode('utf8').splitlines()
        require(candidate == draft, 'Use --draft only for an explicitly unreleased candidate')
        if draft:
            require(f'{version} candidate (unreleased)'.encode() in z.read('README.md'),
                    'Missing draft notice in README')
            require(f'/releases/download/v{version}/'.encode() not in z.read('README.md'),
                    'An unreleased candidate must not advertise a stable download')
        else:
            require(f'## {version}' in z.read('CHANGELOG.md').decode('utf8').splitlines(),
                    'Missing stable changelog entry')
            require(z.read('docs/release.md').decode('utf8').splitlines()[0] == f'# DIYexpress {version}',
                    'Stable notes must match the version')
            require(f'{version} RC'.encode() not in z.read('Dashboard.html') and
                    f'{version} candidate'.encode() not in z.read('README.md'), 'Leftover release candidate label')
            require(f'/releases/download/v{version}/{archive.name}'.encode() in z.read('README.md'),
                    'Missing exact download URL in README')
        notices = z.read('mobile-gateway/THIRD_PARTY_NOTICES.txt').decode('utf8')
        for crate in tomllib.loads(source['mobile-gateway/Cargo.lock'].decode('utf8'))['package']:
            if 'source' in crate:
                require(f"- {crate['name']} {crate['version']} " in notices,
                        f"Missing attribution for {crate['name']}")
    print('DRAFT' if draft else 'PASS', platform, 'x64', len(names), 'files', archive.name, digest)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('zip', type=Path)
    parser.add_argument('--platform', choices=('windows', 'linux'), default='windows')
    parser.add_argument('--draft', action='store_true', help='Verify an explicitly unreleased candidate')
    args = parser.parse_args()
    try:
        verify(args.zip, args.platform, args.draft)
    except (BadZipFile, KeyError, OSError, ValueError) as exc:
        parser.exit(1, f'Package verification failed: {exc}\n')
