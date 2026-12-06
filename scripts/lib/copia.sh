# Identidade desta cópia (clone ou worktree): nome do projeto compose e pasta de estado.
# Duas cópias em pastas diferentes nunca têm o mesmo nome, então nada é dividido entre elas.
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)
SLUG=$(basename "$ROOT" | tr 'A-Z' 'a-z' | tr -c 'a-z0-9\n' '-' | sed 's/--*/-/g; s/^-//; s/-$//' | cut -c1-20)
HASH=$(printf '%s' "$ROOT" | cksum | cut -d' ' -f1 | cut -c1-6)
PROJECT="balcao-${SLUG:-copia}-${HASH}"
STATE="$ROOT/.balcao"
COMPOSE=(docker compose -p "$PROJECT" -f "$ROOT/docker-compose.yml")
