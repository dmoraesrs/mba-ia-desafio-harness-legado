#!/usr/bin/env bash
# Roda todos os gates (G1 a G12) sem parar na primeira falha e lista as violações no fim.
# Uso: ./scripts/gates.sh [G1 G2 ...]
set -u
cd "$(dirname "$0")/.." || exit 2
exec node harness/gates.mjs "$@"
