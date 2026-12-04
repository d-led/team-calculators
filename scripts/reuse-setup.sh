#!/bin/sh
# SPDX-FileCopyrightText: 2026 Team Calculators contributors
#
# SPDX-License-Identifier: Unlicense

# Add or update the project's REUSE metadata, then verify every covered file.
# Override these when the legal copyright holder or license changes:
#   REUSE_COPYRIGHT='Example Org' REUSE_YEAR=2026 REUSE_LICENSE=Unlicense
set -eu

LINT_ONLY=false
if [ "${1:-}" = '--lint-only' ]; then
  LINT_ONLY=true
elif [ "$#" -ne 0 ]; then
  printf 'Usage: %s [--lint-only]\n' "$0" >&2
  exit 2
fi

ROOT=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT"

COPYRIGHT=${REUSE_COPYRIGHT:-'Team Calculators contributors'}
YEAR=${REUSE_YEAR:-2026}
LICENSE=${REUSE_LICENSE:-Unlicense}

if command -v reuse >/dev/null 2>&1; then
  reuse_tool() {
    reuse "$@"
  }
elif command -v uvx >/dev/null 2>&1; then
  reuse_tool() {
    uvx --from 'reuse[charset-normalizer]' reuse "$@"
  }
elif command -v pipx >/dev/null 2>&1; then
  reuse_tool() {
    pipx run --spec 'reuse[charset-normalizer]' reuse "$@"
  }
else
  printf '%s\n' \
    'REUSE requires Python. Install one of these runners and try again:' \
    '  pipx install "reuse[charset-normalizer]"' \
    '  brew install uv  # the script can then use uvx automatically' >&2
  exit 1
fi

if [ "$LINT_ONLY" = false ]; then
  # Keep the canonical license text in the location required by REUSE.
  if [ ! -f "LICENSES/$LICENSE.txt" ]; then
    reuse_tool download "$LICENSE"
  fi

  # Existing headers and third-party notices are preserved. New commentable
  # files are annotated; uncommentable files use the REUSE.toml fallback.
  reuse_tool annotate \
    --copyright "$COPYRIGHT" \
    --year "$YEAR" \
    --license "$LICENSE" \
    --skip-existing \
    --skip-unrecognised \
    --skip-global \
    --recursive .

  # REUSE.toml covers the current uncommentable files. Discover additional
  # JSON, lockfiles, and images so newly added assets are handled as well.
  # Deliberately explicit paths keep this list stable and reviewable.
  extra_paths=''
  for path in .prettierrc deno.lock package.json package-lock.json \
    public/favicon.ico public/img/*; do
    if [ -f "$path" ]; then
      extra_paths="$extra_paths $path"
    fi
  done
  if [ -n "$extra_paths" ]; then
    # Paths are repository-controlled and contain no whitespace.
    # shellcheck disable=SC2086
    reuse_tool annotate \
      --copyright "$COPYRIGHT" \
      --year "$YEAR" \
      --license "$LICENSE" \
      --skip-existing \
      --force-dot-license \
      $extra_paths
  fi
fi

reuse_tool lint
