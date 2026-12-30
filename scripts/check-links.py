#!/usr/bin/env python3
"""Check repository-relative targets in inline Markdown links; no network I/O."""
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit

LINK = re.compile(r'(?<!!)\]\(([^()\s]+)(?:\s+"[^"]*")?\)')
HEADING = re.compile(r"^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$")
ANCHOR = re.compile(r'\b(?:id|name)=["\']([^"\']+)["\']')
FENCE = re.compile(r"^ {0,3}(\x60{3,}|~{3,})")


def prose(text):
    """Skip fenced blocks while retaining original line numbers."""
    fence = None
    for number, line in enumerate(text.splitlines(), 1):
        mark = FENCE.match(line)
        if mark:
            token = mark.group(1)
            if fence is None:
                fence = token
                continue
            if token[0] == fence[0] and len(token) >= len(fence) and not line[mark.end():].strip():
                fence = None
                continue
        if fence is None:
            yield number, line


def anchors(text):
    names = set()
    for _, line in prose(text):
        names.update(ANCHOR.findall(line))
        match = HEADING.match(line)
        if not match:
            continue
        base = re.sub(r"[^\w\- ]", "", match.group(1).lower()).replace(" ", "-")
        name = base
        counter = 1
        while name in names:
            name = f"{base}-{counter}"
            counter += 1
        names.add(name)
    return names


def check(root, files):
    problems = []
    anchor_cache = {}
    path_set = set(files)
    for name in sorted(path_set):
        if name.suffix.lower() != ".md":
            continue
        source = root / name
        for number, line in prose(source.read_text(encoding="utf-8")):
            for match in LINK.finditer(line):
                href = match.group(1)
                url = urlsplit(href.strip("<>"))
                if url.scheme or url.netloc or href.startswith("//"):
                    continue
                raw_path = unquote(url.path)
                target = (source.parent / raw_path).resolve() if raw_path else source.resolve()
                if not target.is_relative_to(root):
                    problems.append(f"{name}:{number}: outside the repository: {href}")
                    continue
                rel = target.relative_to(root)
                if rel not in path_set and not any(rel in f.parents for f in path_set):
                    problems.append(f"{name}:{number}: missing tracked target: {href}")
                    continue
                if url.fragment and target.suffix.lower() == ".md":
                    if target not in anchor_cache:
                        anchor_cache[target] = anchors(target.read_text(encoding="utf-8"))
                    if unquote(url.fragment) not in anchor_cache[target]:
                        problems.append(f"{name}:{number}: missing Markdown anchor: {href}")
    return problems


def main():
    root = Path(subprocess.check_output(["git", "rev-parse", "--show-toplevel"], text=True).strip()).resolve()
    paths = subprocess.check_output(["git", "ls-files", "-z"], cwd=root, text=True).split("\0")
    problems = check(root, [Path(name) for name in paths if name])
    if problems:
        print("\n".join(problems), file=sys.stderr)
        return 1
    print("Inline Markdown links passed (tracked local targets and Markdown anchors).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
