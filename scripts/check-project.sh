#!/bin/sh
# Project-specific hygiene. Product tests run separately.
set -eu
cd "$(git rev-parse --show-toplevel)"
for p in README.md AGENTS.md CHANGELOG.md .github/workflows/check.yml docs/install.md docs/release.md scripts/package.py src/modelo.html Painel.html; do
  test -s "$p"
done
git diff --check
git diff --cached --check
test -z "$(git ls-files | grep -E '(^|/)(node_modules|progresso\.json|estado-local\.json|PROMPT-DOT\.md|\.env)(/|$)' || true)"
printf 'Repository hygiene passed.\n'
