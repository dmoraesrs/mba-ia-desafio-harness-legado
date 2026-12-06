#!/usr/bin/env bash
# Derruba tudo que a subida desta cópia iniciou (e só isso). Os dados ficam para a próxima subida;
# com --volumes, apaga também o banco desta cópia.
# Uso: ./scripts/down.sh [--volumes]
set -euo pipefail
trap 'echo "down.sh falhou na linha $LINENO: $BASH_COMMAND" >&2' ERR
source "$(dirname "$0")/lib/copia.sh"
cd "$ROOT"
volumes=""
if [ "${1:-}" = "--volumes" ]; then volumes="--volumes"; fi
if [ -f "$STATE/portas.env" ]; then source "$STATE/portas.env"; fi
export API_PORT=${API_PORT:-0} WEB_PORT=${WEB_PORT:-0} DB_PORT=${DB_PORT:-0}
export UPLOAD_DIR_HOST="$STATE/uploads" HOST_UID=$(id -u) HOST_GID=$(id -g)
# Sem array vazio: com set -u, "${vazio[@]}" quebra no bash 3.2 do macOS.
"${COMPOSE[@]}" --profile setup down --remove-orphans $volumes
echo "Cópia $SLUG derrubada (projeto compose $PROJECT)."
