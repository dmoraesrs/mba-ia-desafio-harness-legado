# Registro de incidentes

Erros reais dos agentes usados neste trabalho (Claude Code: a sessão principal e subagentes de
contexto vazio) e a mudança no harness que impede a repetição. Cada entrada traz o commit da
mudança; `git show --stat <hash>` mostra o que mudou.

## 1. Refatorar a API quebrou a compilação do front

- **Agente:** sessão principal, refatorando `api/`.
- **O que aconteceu:** ao deixar de exportar o tipo `TriageStatus` em `api/src/domain/ticket.ts`
  (o knip acusava export sem uso), o G1 acusou `web/src/api/tickets.ts` e
  `web/src/pages/TicketDetailPage.tsx`: o front importava tipos direto de `api/` (o que a G8
  proíbe), então uma mudança interna da API quebrava o front sem ninguém perceber pelo diff.
- **Mudança no harness:** a G8 já barrava o import; o que faltava era o próximo agente saber onde
  pôr os tipos. O AGENTS.md passou a dizer que os tipos do front ficam em `web/src/types/` e
  nunca vêm de `api/`.
- **Commit:** `ee8f415`

## 2. A subida morreu calada

- **Agente:** sessão principal, escrevendo `scripts/up.sh`.
- **O que aconteceu:** a primeira execução do `up.sh` terminou sem mensagem nenhuma, depois de
  instalar as dependências. Com `set -euo pipefail`, o `docker compose ps` falhava (as variáveis de
  porta ainda não estavam definidas e o compose recusava o arquivo) e o script saía. Foi preciso
  rodar com `bash -x` para achar a linha.
- **Mudança no harness:** `up.sh` e `down.sh` ganharam um `trap ... ERR` que informa a linha e o
  comando que falhou; a contagem de containers passou a usar `docker ps --filter` em vez do compose.
- **Commit:** `92fb14d`

## 3. O documento dos gates citava arquivos que não existiam

- **Agente:** sessão principal, escrevendo `docs/gates.md`.
- **O que aconteceu:** o documento dizia que o knip usava `api/knip.json` e `web/knip.json`, mas
  eles não existiam: o knip rodava com a detecção automática, dependente dos scripts do
  `package.json`. Exatamente o tipo de mentira que o CLAUDE.md antigo tinha.
- **Mudança no harness:** os dois arquivos foram criados com as entradas explícitas
  (`src/main.ts`, `src/jobs/triage-worker.ts`, `prisma/seed.ts`, `src/main.tsx`), e o kit da G10
  foi rodado de novo depois da mudança.
- **Commit:** `142d8a2`

## 4. `down.sh` sem argumento quebrava no macOS

- **Agente:** subagente de contexto vazio que conferiu cada comando do AGENTS.md na segunda cópia.
- **O que aconteceu:** `./scripts/down.sh` saiu com
  `./scripts/down.sh: line 14: extra[@]: unbound variable`. O bash do macOS é o 3.2, e com `set -u`
  a expansão de array vazio é erro. O único jeito de derrubar a cópia virou `--volumes`, e o
  subagente apagou o banco da própria cópia para conseguir. Além disso, um `| tail` no comando dele
  escondeu o código de saída e ele leu "EXIT=0" na primeira tentativa.
- **Mudança no harness:** o `down.sh` não usa mais array vazio, com um comentário explicando o
  porquê; testado com `/bin/bash` 3.2.
- **Commit:** `b2ae179`

## 5. O AGENTS.md apontava para um README que contradizia as regras

- **Agente:** o mesmo subagente.
- **O que aconteceu:** o AGENTS.md já estava na `main` dizendo que o README trazia "como rodar,
  decisões e isolamento", mas o README ainda era o antigo: `docker compose up -d` direto, portas
  fixas e `kill -9` no processo da porta, que mataria a outra cópia. O registro de incidentes
  citado também não existia. O subagente percebeu e seguiu só o AGENTS.md; um agente menos
  desconfiado teria seguido o README.
- **Mudança no harness:** README reescrito para humanos, sem nenhum passo que afete outra cópia, e
  este registro criado. Lição: o índice (AGENTS.md) e o que ele aponta entram juntos.
- **Commit:** `49fca42`

## 6. A caixa-preta sem `API_URL` cai em outra cópia

- **Agente:** o mesmo subagente.
- **O que aconteceu:** o padrão da suíte caixa-preta (`blackbox/tests/helpers.ts`) é
  `http://localhost:4000`, que nesta máquina era a API da outra cópia. O subagente passou
  `API_URL` porque o AGENTS.md mandava, mas notou que nada avisava do risco de rodar a suíte (que
  cria chamados e contas) contra a cópia errada. A suíte é o contrato do repositório base e não
  pode mudar.
- **Mudança no harness:** o AGENTS.md avisa que, sem `API_URL`, a caixa-preta usa
  `localhost:4000`, que pode ser outra cópia.
- **Commit:** `42e3835`
