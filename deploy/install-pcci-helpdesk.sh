#!/usr/bin/env bash
# Build a staging release only; no production changes.
set -euo pipefail
umask 022
if [[ "$(git branch --show-current)" != "improvement/helpdesk-search" ]]; then
  echo "Branche V2 requise." >&2; exit 1
fi
if [[ -n "$(git status --porcelain)" ]]; then
  echo "Le dépôt doit être propre." >&2; exit 1
fi
command -v npm >/dev/null
npm ci
npm run build
npx tsc --noEmit -p tsconfig.app.json
npm run lint
release="$(git rev-parse --short HEAD)"
target="$(mktemp -d "${TMPDIR:-/tmp}/pcci-helpdesk-${release}-XXXXXX")"
cp -a dist/. "$target/"
printf 'Recette compilée : %s\n' "$target"
printf 'Aucun changement Nginx ou Supabase effectué.\n'
