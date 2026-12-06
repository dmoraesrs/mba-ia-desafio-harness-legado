# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem (categoria e prioridade) em
segundo plano, atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

- `api/`: API em Express + Prisma + Postgres e o worker de triagem (processo separado).
- `web/`: front em React + Vite.
- `blackbox/`: testes caixa-preta da API (o contrato que não pode mudar).
- `harness/`, `scripts/`, `.githooks/`: o harness (gates, subida por cópia, hook).

## Como rodar

**Pré-requisitos:** Linux ou macOS (no Windows, WSL) com Docker (Compose v2), Git e Node.js LTS
(22 ou superior). Nada mais: banco, API, worker e front rodam em containers; o Node do host só
instala as ferramentas dos gates e do hook.

| Para | Comando |
|---|---|
| Subir tudo | `./scripts/up.sh` |
| Derrubar o que a subida desta cópia iniciou | `./scripts/down.sh` (com `--volumes`, apaga também o banco desta cópia) |
| Rodar os gates | `./scripts/gates.sh` (ou só alguns: `./scripts/gates.sh G1 G2`) |

A subida, a partir de um clone limpo, sem nenhum outro passo:

1. instala as dependências de `api/`, `web/` e `harness/` com `npm ci --ignore-scripts`, que
   respeita o `package-lock.json` como está (só reinstala quando o lockfile muda);
2. ativa o hook do Git (`git config core.hooksPath .githooks`);
3. escolhe portas livres para API, front e banco desta cópia (e as reaproveita nas próximas
   subidas, em `.balcao/portas.env`);
4. sobe o Postgres da cópia, roda as migrations e a seed, e sobe API, worker e front.

No fim, ela informa:

```
Balcão no ar (cópia balcao, projeto compose balcao-balcao-913856)
  Front:   http://localhost:5173
  API:     http://localhost:4000   (saúde: http://localhost:4000/api/health)
  Banco:   postgresql://balcao:balcao@localhost:5432/balcao   (Postgres só desta cópia)
  Anexos:  /caminho/da/copia/.balcao/uploads
  Worker:  container balcao-balcao-913856-worker-1, IA em modo fake
```

Rodar `./scripts/up.sh` de novo, sem derrubar antes, funciona: mantém as portas e a seed não
duplica nada. Uma segunda cópia (outro clone ou `git worktree add ../copia-b`) sobe ao mesmo
tempo com outras portas, outro banco, outra pasta de anexos e outro worker.

A IA roda em modo fake por padrão (classifica por palavras-chave, sem chave nenhuma). Para usar a
OpenAI: `AI_MODE=openai OPENAI_API_KEY=... ./scripts/up.sh`.

**Caixa-preta contra uma cópia:** `cd blackbox && npm ci && API_URL=<API da cópia> npm test`.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

São contas de desenvolvimento local, recriadas (sem duplicar) a cada subida.

## Gates

`./scripts/gates.sh` roda tudo sem parar na primeira falha e termina com uma linha por violação,
`<ID> <arquivo>` (dependência sem uso: `G10 api/package.json <dependência>`), saindo com código
diferente de zero se houver qualquer uma. O detalhe de cada regra está em
[docs/gates.md](docs/gates.md).

| ID | Regra | Ferramenta |
|---|---|---|
| G1 | Zero erro de tipo em `api/` e `web/` | `tsc --noEmit` |
| G2 | Lint sem erro e sem warning (sem uso, `any` explícito) em `api/` e `web/` | ESLint + typescript-eslint, `--max-warnings 0` |
| G3 | Testes unitários da API passam | vitest |
| G4 | `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/` | dependency-cruiser |
| G5 | `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` | verificador próprio na árvore sintática do TypeScript |
| G6 | `api/src/services/` não importa express, multer nem `api/src/http/` (inclusive só tipo) | dependency-cruiser com `tsPreCompilationDeps` |
| G7 | `openai` só em `api/src/integrations/` | dependency-cruiser |
| G8 | `web/` não importa nada de `api/` (inclusive só tipo) | dependency-cruiser com `tsPreCompilationDeps` |
| G9 | Nenhum import circular em `api/src/` e `web/src/` | dependency-cruiser |
| G10 | Nenhum arquivo, export (inclusive de tipo) ou dependência sem uso | knip |
| G11 | **Própria:** a seed só usa `upsert` (nenhum `create`/`createMany` em `api/prisma/`) | verificador próprio |
| G12 | **Própria:** nenhum endereço fixo (host local, porta em URL, `/tmp`, `listen(<número>)`) fora de `config/` | verificador próprio |

**Regras próprias.** G11 existe porque a seed original quebrava na segunda subida; G12, porque o
Balcão tinha endereço fixo dos dois lados (CORS, URL da API em três lugares do front, pasta de
anexos em `/tmp`), o que impede duas cópias no ar. A motivação completa está em
[docs/gates.md](docs/gates.md#regras-próprias). Os exemplos de violação ficam versionados em
`harness/regras-proprias/violacoes/`, no formato do `kit-gates/`, e se aplicam com o `git status`
limpo:

```bash
bash harness/regras-proprias/verificar.sh . ./scripts/gates.sh       # planta, roda os gates, confere e desfaz
```

Para ver a falha à mão: `cp harness/regras-proprias/violacoes/G11-seed-com-create/arquivos/api/prisma/seed-demo.ts.modelo api/prisma/seed-demo.ts`,
rode `./scripts/gates.sh` (aparece `G11 api/prisma/seed-demo.ts`) e apague o arquivo. O mesmo vale
para `G12-porta-fixa-no-front` e `G12-pasta-tmp-na-api`.

**Testar os gates:** `bash kit-gates/verificar.sh . ./scripts/gates.sh` (19 de 19 barradas).

**Hook:** `.githooks/pre-commit`, ativado pela subida, roda os gates (no mínimo G1, tipos, e G2,
lint) e bloqueia o commit se algum falhar.

## Decisões

### Como as cópias foram isoladas

- **Nome por cópia.** `scripts/lib/copia.sh` deriva o nome do projeto compose do nome da pasta e
  de um hash do caminho absoluto (`balcao-<pasta>-<hash>`). Duas worktrees nunca têm o mesmo
  nome, então containers, rede e volume do banco são separados, e `down.sh` só derruba o projeto
  da própria cópia.
- **Banco.** Um Postgres por cópia (container e volume próprios), em vez de várias bases num
  Postgres compartilhado: derrubar ou apagar uma cópia não encosta na outra.
- **Portas.** `scripts/lib/porta-livre.mjs` escolhe a primeira porta livre a partir de 4000 (API),
  5173 (front) e 5432 (banco). A escolha fica em `.balcao/portas.env` e é reaproveitada; se a
  porta foi tomada enquanto a cópia estava parada, a subida escolhe outra.
- **Anexos.** `.balcao/uploads` dentro da própria cópia (ignorado pelo Git), montada no container
  da API. O container roda com o UID do usuário, então os arquivos aparecem no host com o dono
  certo.
- **Worker.** Um container de worker por projeto compose, ligado ao banco da cópia: cada cópia
  tria só os próprios chamados.
- **Front e API se acham pela cópia.** A subida passa `VITE_API_URL` (API desta cópia) para o
  front e `CORS_ORIGIN` (front desta cópia) para a API. Antes, os dois lados tinham
  `localhost:4000` e `localhost:5173` fixos no código.
- **Seed na subida.** A seed roda a cada subida e é idempotente (`upsert` com chave fixa), então
  subir de novo nunca quebra nem duplica.

### Como as violações que já existiam foram corrigidas

As regras foram escritas primeiro (63 violações no código original) e o código foi corrigido
guiado pela saída dos gates, sem supressão nem exclusão:

- **G4 e G6:** as rotas viraram fábricas que recebem os serviços prontos de uma raiz de composição
  (`api/src/composition.ts`), que liga repositórios, integrações e serviços. As consultas que as
  rotas faziam direto no Prisma (saúde, estatísticas, `/me`, sugestão de resposta) foram para
  serviços e repositórios. Os serviços lançam `AppError` (`api/src/domain/errors.ts`) no lugar do
  `HttpError` de `http/`, e o upload recebe o arquivo como um tipo próprio, não a `Request` do
  Express.
- **G5:** toda a configuração da API sai de `api/src/config/env.ts` (validada com zod) e a do front
  de `web/src/config/env.ts`.
- **G7:** a sugestão de resposta usa a integração (`api/src/integrations/ai-client.ts`); a rota
  não instancia mais o cliente da OpenAI. No modo fake o texto é o mesmo de antes; no modo openai
  vale o prompt da integração.
- **G8:** os tipos do front ficam em `web/src/types/`, sem importar de `api/`.
- **G9:** `formatTicketRef` foi para o domínio, quebrando o ciclo entre `ticket-service` e
  `notification-service`.
- **G10:** saíram `utils/legacy-sla.ts`, `calculateSlaDeadline`, `formatCurrency`, `lodash` e
  `axios`; exports usados só no próprio arquivo deixaram de ser exportados.
- **G2:** os `any` viraram tipos de verdade, inclusive nos testes.

A suíte caixa-preta do repositório base passou (51 de 51) contra as duas cópias depois da
refatoração.

### O que mudou na documentação para agentes

O `CLAUDE.md` antigo mentia: mandava rodar `npm run migrate` (não existe), citava pastas que não
existem (`api/src/controllers`, `api/tests`, `web/src/store`), mandava pôr teste fora de `src/`
(o contrário da convenção), usar `any`, `kill -9` na porta e "nunca rodar a seed duas vezes".
Ele agora só aponta para o [AGENTS.md](AGENTS.md), um índice com menos de 60 linhas: comandos de
subir, derrubar e gates, contas da seed, regras de camada e onde está o detalhe (este README,
[docs/gates.md](docs/gates.md) e o registro de incidentes). O detalhe que muda com frequência mora
nos documentos apontados, não no índice.

## Registro de incidentes

Erros reais dos agentes usados neste trabalho e a mudança no harness que impede a repetição:
[docs/incidentes.md](docs/incidentes.md).
