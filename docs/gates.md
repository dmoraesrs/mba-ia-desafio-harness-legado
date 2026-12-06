# Gates do Balcão

`./scripts/gates.sh` roda todas as verificações, uma depois da outra, sem parar na primeira
falha. Cada ferramenta imprime a própria saída numa seção (`=== G1 tipos (api)` etc.) e, no fim,
vem a lista de violações, uma por linha:

```
G4 api/src/http/routes/stats.ts
G5 web/src/api/client.ts
G10 api/package.json left-pad
G10 api/src/services/arredonda.ts (exports: truncar)
```

O comando sai com 0 quando a lista está vazia e com 1 quando há qualquer violação (ou quando uma
ferramenta não conseguiu rodar, o que também vira linha com o ID da regra). Com IDs como
argumento, roda só aquelas regras: `./scripts/gates.sh G1 G2`.

O orquestrador é `harness/gates.mjs`; as ferramentas ficam em `harness/package.json` (instaladas
pelo `up.sh`), menos `tsc` e `vitest`, que são os da própria `api/` e `web/`.

## Regras

| ID | Regra | Ferramenta |
|---|---|---|
| G1 | Zero erro de tipo em `api/` e `web/` | `tsc --noEmit` com o `tsconfig.json` de cada pasta |
| G2 | Lint sem erro e sem warning em `api/` e `web/` (variável, import ou parâmetro sem uso, `any` explícito) | ESLint 10 + typescript-eslint, `--max-warnings 0`, `noInlineConfig` (`harness/eslint.config.mjs`) |
| G3 | Testes unitários da API (`api/src/**/*.test.ts`) passam | vitest da `api/` (relatório JSON) |
| G4 | Nada em `api/src/http/` importa `@prisma/client` nem `api/src/repositories/` | dependency-cruiser (`harness/dependency-cruiser.cjs`) |
| G5 | `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` | verificador próprio sobre a árvore sintática do TypeScript (`harness/g5-env.mjs`) |
| G6 | Nada em `api/src/services/` importa express, multer nem `api/src/http/`, inclusive só tipo | dependency-cruiser |
| G7 | O pacote `openai` só é importado em `api/src/integrations/` | dependency-cruiser |
| G8 | Nada em `web/` importa arquivos de `api/`, inclusive só tipo | dependency-cruiser |
| G9 | Nenhum import circular em `api/src/` nem em `web/src/` | dependency-cruiser (`circular: true`) |
| G10 | Nenhum arquivo, export (inclusive de tipo) ou dependência declarada sem uso em `api/` e `web/` | knip (`api/knip.json` e `web/knip.json`) |
| G11 | Seed idempotente: nenhum arquivo de `api/prisma/` chama `create`, `createMany` ou `createManyAndReturn` | verificador próprio (`harness/g11-seed.mjs`) |
| G12 | Nenhum endereço fixo fora de `config/` em `api/src/` e `web/src/`: host local (`localhost`, `127.0.0.1`, `0.0.0.0`), porta em URL, pasta em `/tmp` ou `listen(<número>)` | verificador próprio (`harness/g12-endereco.mjs`) |

### Imports só de tipo (G6 e G8, e também G4, G7 e G9)

O TypeScript apaga `import type` na compilação, então uma ferramenta que olha só o JavaScript
gerado não vê esses imports. O dependency-cruiser roda com `tsPreCompilationDeps: true`, que lê
o código antes da compilação e conta `import type`, `import { type X }`, `export type ... from`
e o tipo `import('express').Request`. `require()` e `import()` dinâmico também contam.

### Outras grafias de `process.env` e `import.meta.env` (G5)

Uma busca de texto pegaria comentários e deixaria passar outras formas do mesmo acesso. O
verificador lê a árvore sintática e barra `process.env`, `process['env']`,
`globalThis.process.env`, `const { env } = process`, `import { env } from 'node:process'`, alias
de `process`, `import.meta.env`, `import.meta['env']` e `const { env } = import.meta`. A exceção é
só a que define a regra: `api/src/config/` e `web/src/config/`.

### Nada escondido

Não há exclusão de arquivo de `api/src/` ou `web/src/` em nenhuma ferramenta. O ESLint roda com
`noInlineConfig`, então um `eslint-disable` não desliga nada, e `reportUnusedDisableDirectives`
acusa a diretiva. A única configuração que relaxa o lint é `argsIgnorePattern: '^_'`, para o
parâmetro obrigatório e não usado do tratador de erro do Express (`_next`).

## Regras próprias

### G11: a seed aguenta a segunda subida

**Motivação.** A seed original usava `prisma.user.create` e quebrava com "Unique constraint
failed" na segunda execução; o README mandava apagar o banco (`docker compose down -v`). Como a
subida roda a seed toda vez, um `create` solto em `api/prisma/` derruba o `up.sh` na segunda
rodada. A seed agora só usa `upsert` com chave fixa (e-mail das contas, UUID fixo dos chamados de
exemplo).

**Exemplo de violação:** `harness/regras-proprias/violacoes/G11-seed-com-create/` (cria
`api/prisma/seed-demo.ts` com `prisma.user.create`).

### G12: nenhuma cópia é a única no mundo

**Motivação.** O Balcão tinha endereço fixo dos dois lados: CORS preso em
`http://localhost:5173`, front chamando `http://localhost:4000` em três lugares (inclusive no
download de anexo, dentro de uma página), anexos em `/tmp/balcao/uploads` e Vite com porta fixa.
Com duas worktrees no ar, qualquer um desses vira conflito ou, pior, uma cópia falando com a API
ou gravando na pasta da outra. Endereço, porta e pasta vêm da configuração, que o `up.sh`
preenche por cópia.

**Exemplos de violação:** `harness/regras-proprias/violacoes/G12-porta-fixa-no-front/`
(`fetch('http://localhost:4000/...')` em `web/src/api/`) e
`harness/regras-proprias/violacoes/G12-pasta-tmp-na-api/` (`/tmp/balcao/relatorios` num serviço).

### Como aplicar os exemplos

Os exemplos usam o mesmo formato e o mesmo script do `kit-gates/` (cópia em
`harness/regras-proprias/verificar.sh`): cada um planta os arquivos, roda os gates, confere a
linha com o ID e o arquivo e desfaz tudo. Com o `git status` limpo:

```bash
bash harness/regras-proprias/verificar.sh . ./scripts/gates.sh          # G11 e G12
bash harness/regras-proprias/verificar.sh . ./scripts/gates.sh G12      # só G12
```

Para ver a falha à mão, copie o arquivo `.modelo` para o caminho sem a extensão (por exemplo
`cp harness/regras-proprias/violacoes/G11-seed-com-create/arquivos/api/prisma/seed-demo.ts.modelo api/prisma/seed-demo.ts`),
rode `./scripts/gates.sh` e apague o arquivo.

## Testar os gates

```bash
bash kit-gates/verificar.sh . ./scripts/gates.sh                       # G1 a G10
bash harness/regras-proprias/verificar.sh . ./scripts/gates.sh         # G11 e G12
```

Rode de novo sempre que mexer em `harness/` ou na configuração de uma ferramenta: uma opção
errada pode desligar uma regra sem aviso, e os gates continuam passando.

## Hook

O `up.sh` faz `git config core.hooksPath .githooks`. O `.githooks/pre-commit` roda os gates
(no mínimo G1, tipos, e G2, lint; na prática todos, em poucos segundos) e bloqueia o commit se
qualquer um falhar. O log fica em `.balcao/pre-commit.log`.
