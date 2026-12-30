#!/bin/sh
# Check repository hygiene only; this does not build or test a product.
set -eu

if [ "$#" -gt 1 ]; then
    printf 'Usage: sh scripts/check-repository.sh [base-commit-sha]\n' >&2
    exit 2
fi

root=$(git rev-parse --show-toplevel)
cd "$root"

for path in README.md AGENTS.md .github/workflows/check.yml scripts/check-repository.sh tests/test-repository-check.sh; do
    if ! git ls-files --error-unmatch -- "$path" >/dev/null 2>&1 || [ ! -s "$path" ]; then
        printf 'Required file must be nonempty and tracked: %s\n' "$path" >&2
        exit 1
    fi
done

if git rev-parse --verify --quiet 'HEAD^{commit}' >/dev/null; then
    base=${1:-}
    case "$base" in
        *[!0123456789abcdefABCDEF]*)
            printf 'Expected a hexadecimal base commit SHA.\n' >&2
            exit 2 ;;
    esac
    if [ -n "$base" ] && git cat-file -e "$base^{commit}" 2>/dev/null; then
        git diff --check "$base" HEAD --
    else
        # No predecessor on a first push, or its object is unavailable after a
        # force-push. Check the complete current tree, not only its last commit.
        empty_tree=$(git hash-object -w -t tree --stdin </dev/null)
        git diff --check "$empty_tree" HEAD --
    fi
fi

# These also cover a local repository before its first commit.
git diff --cached --check --
git diff --check --
printf 'Repository hygiene passed (tracked files and Git diff checks).\n'
