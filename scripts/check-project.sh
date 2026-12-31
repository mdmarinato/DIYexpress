#!/bin/sh
# Project-specific hygiene. Product tests run separately.
set -eu
cd "$(git rev-parse --show-toplevel)"
for p in 'start DIYexpress.cmd' 'Install optional tools.cmd' src/launcher.cjs src/launcher.test.cjs mobile-gateway/Cargo.lock mobile-gateway/Cargo.toml mobile-gateway/THIRD_PARTY_NOTICES.txt mobile-assets/manifest.webmanifest mobile-assets/sw.js docs/mobile-access.md src/mobile-host.cjs src/mobile-gateway.test.cjs src/offer-crop.cjs src/offer-crop.test.cjs src/shared-dashboard.test.cjs src/runtime-smoke.cjs src/unified-runtime.test.cjs README.md AGENTS.md CHANGELOG.md LICENSE THIRD_PARTY_NOTICES.md .github/workflows/check.yml docs/install.md docs/release.md docs/test-checklist.md scripts/package.py src/install-optional.cjs src/optional-diagnostics.cjs src/dashboard-template.html Dashboard.html; do
  test -s "$p"
done
git diff --check
git diff --cached --check
test -z "$(git ls-files | grep -E '(^|/)(node_modules|target|progress\.json|app-state\.json|progresso\.json|estado-local\.json|PROMPT-DOT\.md|DIYexpress-optional-diagnostics\.json|\.env)(/|$)' || true)"
printf 'Repository hygiene passed.\n'
