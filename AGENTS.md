# AGENTS.md: porta de entrada dos agentes no Balcão

Central de chamados: API Express + Prisma + Postgres (`api/`), worker de triagem (processo
separado, `api/src/jobs/triage-worker.ts`) e front React + Vite (`web/`). Cada cópia do
repositório (clone ou worktree) sobe isolada: portas, banco, anexos e worker próprios.

## Comandos (na raiz da cópia)

| Para | Comando |
|---|---|
| Subir tudo (instala dependências, migra, roda a seed, ativa o hook) | `./scripts/up.sh` |
| Derrubar o que a subida desta cópia iniciou | `./scripts/down.sh` (`--volumes` apaga o banco) |
| Rodar todos os gates | `./scripts/gates.sh` |
| Rodar só alguns gates | `./scripts/gates.sh G1 G2` (IDs de G1 a G12) |
| Testes unitários da API | `cd api && npx vitest run` |
| Caixa-preta contra esta cópia | `cd blackbox && npm ci && API_URL=<API> npm test` |

`<API>` é o endereço "API:" que o `up.sh` imprime (também em `.balcao/portas.env`). Sem
`API_URL`, a caixa-preta usa `localhost:4000`, que pode ser a API de outra cópia. Rodar o
`up.sh` de novo é seguro: reaproveita portas e a seed não duplica. Nunca fixe porta, nunca mate
processo de outra cópia e nunca rode `docker compose` direto: use os scripts.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

A IA roda em modo fake (palavras-chave, sem chave). `[falha-ia]` no título força falha de triagem.

## Regras de camada (os gates barram)

- `api/src/http/`: rotas e middlewares; recebem os serviços prontos. Não importam `@prisma/client`
  nem `api/src/repositories/` (G4).
- `api/src/services/`: regras de negócio; lançam `AppError` (`api/src/domain/errors.ts`). Não
  importam express, multer nem `api/src/http/`, nem só tipo (G6).
- `api/src/repositories/`: único lugar com Prisma. `api/src/integrations/`: único com `openai` (G7).
- `api/src/composition.ts`: liga repositórios, integrações e serviços (raiz de composição).
- Configuração: `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` (G5).
- `web/` não importa nada de `api/`, nem tipo (G8): os tipos do front ficam em `web/src/types/`.
- Sem import circular (G9), sem código ou dependência sem uso (G10), seed só com upsert (G11),
  sem endereço fixo fora de `config/` (G12).
- Proibido esconder violação: nada de `eslint-disable`, `@ts-ignore`, `@ts-expect-error`,
  `@ts-nocheck` nem exclusão de arquivo nas ferramentas. Corrija o código.
- Teste unitário fica ao lado do código (`api/src/**/*.test.ts`) e não usa banco.
- O comportamento da API (rotas, corpos, status, códigos de erro) não muda: a suíte caixa-preta
  em `blackbox/` é o contrato.

## Onde está o detalhe

- `README.md`: como rodar, decisões e isolamento das cópias.
- `docs/gates.md`: cada regra, a ferramenta, a saída e como testar com `kit-gates/` e com os
  exemplos das regras próprias em `harness/regras-proprias/`.
- `docs/incidentes.md`: erros de agentes e a mudança no harness que impede a repetição.
- Commits: Conventional Commits em pt-BR; o hook `.githooks/pre-commit` roda os gates.
