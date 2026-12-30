#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export PYTHONDONTWRITEBYTECODE=1
sh scripts/check-repository.sh "$@"
sh scripts/check-project.sh
python3 scripts/check-links.py
python3 scripts/check-secrets.py
sh tests/test-repository-check.sh
python3 tests/test-secret-check.py
