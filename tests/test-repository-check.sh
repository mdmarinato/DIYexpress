#!/bin/sh
set -eu

source_root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
scratch=$(mktemp -d "${TMPDIR:-/tmp}/repository-check.XXXXXX")
trap 'rm -rf "$scratch"' EXIT
trap 'exit 1' HUP INT TERM

git init -q "$scratch/repo"
cd "$scratch/repo"
git config user.name 'Repository checker'
git config user.email 'repository-check@example.invalid'
git config commit.gpgsign false
mkdir -p .github/workflows scripts tests
cp "$source_root/.github/workflows/check.yml" .github/workflows/check.yml
cp "$source_root/scripts/check-repository.sh" scripts/check-repository.sh
cp "$source_root/tests/test-repository-check.sh" tests/test-repository-check.sh
printf '# Example\n' > README.md
printf '# Contributor instructions\n' > AGENTS.md

expect_success() {
    name=$1
    shift
    sh scripts/check-repository.sh "$@" >"$scratch/output" 2>&1 || {
        cat "$scratch/output" >&2
        printf 'FAIL: %s\n' "$name" >&2
        exit 1
    }
    printf 'PASS: %s\n' "$name"
}

expect_failure() {
    name=$1
    diagnostic=$2
    shift 2
    if sh scripts/check-repository.sh "$@" >"$scratch/output" 2>&1; then
        printf 'FAIL: accepted %s\n' "$name" >&2
        exit 1
    fi
    if ! grep -F "$diagnostic" "$scratch/output" >/dev/null; then
        cat "$scratch/output" >&2
        printf 'FAIL: wrong reason for %s\n' "$name" >&2
        exit 1
    fi
    printf 'PASS: rejected %s\n' "$name"
}

git add .
expect_success 'staged files before the first commit'
git commit -qm 'Initial clean fixture'
base=$(git rev-parse HEAD)
expect_success 'clean initial commit' 0000000000000000000000000000000000000000

printf 'bad spacing \n' >> README.md
expect_failure 'unstaged trailing whitespace' 'trailing whitespace' "$base"
git add README.md
expect_failure 'staged trailing whitespace' 'trailing whitespace' "$base"
git commit -qm 'Whitespace fixture'
printf '\nClean second file.\n' >> AGENTS.md
git add AGENTS.md
git commit -qm 'Clean follow-up fixture'
expect_failure 'whitespace in an earlier pushed commit' 'trailing whitespace' "$base"
expect_failure 'first push with whitespace before its last commit' 'trailing whitespace' 0000000000000000000000000000000000000000
expect_failure 'unavailable base with whitespace in the resulting tree' 'trailing whitespace' 1111111111111111111111111111111111111111

git reset --hard -q "$base"
printf '\n<<<<<<< HEAD\nfirst\n=======\nsecond\n>>>>>>> other\n' >> README.md
git add README.md
expect_failure 'staged conflict markers' 'leftover conflict marker' "$base"

git reset --hard -q "$base"
: > AGENTS.md
expect_failure 'empty required file' 'Required file must be nonempty and tracked' "$base"
git checkout -- AGENTS.md
expect_success 'clean diff against a known base' "$base"
