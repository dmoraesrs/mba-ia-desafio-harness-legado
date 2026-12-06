#!/usr/bin/env bash
# Sobe o Balcão desta cópia: Postgres próprio, migrations, seed, API, worker de triagem e front.
# Pode rodar de novo sem derrubar antes. Uso: ./scripts/up.sh
set -euo pipefail
# Com set -e, um comando que falha encerra o script sem explicar nada: diga onde parou.
trap 'echo "up.sh falhou na linha $LINENO: $BASH_COMMAND" >&2' ERR
source "$(dirname "$0")/lib/copia.sh"
cd "$ROOT"

for cmd in docker node npm git; do
  command -v "$cmd" >/dev/null || { echo "Falta '$cmd' no PATH." >&2; exit 1; }
done
docker info >/dev/null 2>&1 || { echo "O Docker não está respondendo. Inicie o Docker e rode de novo." >&2; exit 1; }

mkdir -p "$STATE/uploads"

# 1. Dependências no host (gates e hook rodam fora do container). npm ci respeita o lockfile;
#    só reinstala quando o package-lock.json muda.
for dir in api web harness; do
  stamp="$STATE/deps-$dir.sha"
  sum=$(cksum "$dir/package-lock.json" | cut -d' ' -f1)
  if [ ! -d "$dir/node_modules" ] || [ "$(cat "$stamp" 2>/dev/null)" != "$sum" ]; then
    echo "Instalando dependências de $dir/ (npm ci --ignore-scripts)..."
    (cd "$dir" && npm ci --ignore-scripts --no-audit --no-fund --loglevel=error)
    [ "$dir" = api ] && (cd api && npx prisma generate >/dev/null)
    echo "$sum" > "$stamp"
  fi
done

# 2. Hook do Git (pre-commit roda os gates). Vale para todas as worktrees deste repositório.
git config core.hooksPath .githooks

# 3. Portas desta cópia: reaproveita as da subida anterior; se alguma foi tomada por outro
#    processo com a pilha desta cópia parada, escolhe outra livre.
running=$(docker ps -q --filter "label=com.docker.compose.project=$PROJECT" | wc -l | tr -d ' ')
if [ -f "$STATE/portas.env" ]; then source "$STATE/portas.env"; fi
free() { node scripts/lib/porta-livre.mjs "$@"; }
is_free() { [ "$(free "$1" 2>/dev/null)" = "$1" ]; }
if [ "$running" = 0 ]; then
  for var in API_PORT WEB_PORT DB_PORT; do
    if [ -n "${!var:-}" ] && ! is_free "${!var}"; then unset "$var"; fi
  done
fi
API_PORT=${API_PORT:-$(free 4000)}
WEB_PORT=${WEB_PORT:-$(free 5173 "$API_PORT")}
DB_PORT=${DB_PORT:-$(free 5432 "$API_PORT" "$WEB_PORT")}
printf 'API_PORT=%s\nWEB_PORT=%s\nDB_PORT=%s\n' "$API_PORT" "$WEB_PORT" "$DB_PORT" > "$STATE/portas.env"

export API_PORT WEB_PORT DB_PORT
export UPLOAD_DIR_HOST="$STATE/uploads" HOST_UID=$(id -u) HOST_GID=$(id -g)

# 4. Pilha desta cópia.
echo "Subindo o projeto compose $PROJECT..."
"${COMPOSE[@]}" build --quiet
"${COMPOSE[@]}" up -d --wait db
"${COMPOSE[@]}" run --rm --quiet-pull migrate
"${COMPOSE[@]}" up -d --wait --remove-orphans api worker web

cat <<INFO

Balcão no ar (cópia $SLUG, projeto compose $PROJECT)
  Front:   http://localhost:$WEB_PORT
  API:     http://localhost:$API_PORT   (saúde: http://localhost:$API_PORT/api/health)
  Banco:   postgresql://balcao:balcao@localhost:$DB_PORT/balcao   (Postgres só desta cópia)
  Anexos:  $STATE/uploads
  Worker:  container ${PROJECT}-worker-1, IA em modo ${AI_MODE:-fake}
Derrubar: ./scripts/down.sh    Gates: ./scripts/gates.sh
INFO
