// Roda todos os gates do Balcão sem parar na primeira falha e termina com a lista de violações,
// uma por linha: "<ID> <arquivo>" (dependência sem uso: "G10 <package.json> <dependência>").
// Uso: node harness/gates.mjs [G1 G2 ...]   (sem argumentos roda todos)
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BIN = (pkgDir, name) => path.join(ROOT, pkgDir, 'node_modules', '.bin', name)
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-gates-'))
const rel = (p) => path.relative(ROOT, path.resolve(ROOT, p)).split(path.sep).join('/')

const violations = []
const add = (id, file, extra = '') => violations.push(`${id} ${file}${extra ? ' ' + extra : ''}`)

function run(title, cmd, args, opts = {}) {
  console.log(`\n=== ${title}\n$ ${[cmd, ...args].map((a) => rel(a).startsWith('..') ? a : a).join(' ')}`)
  const res = spawnSync(cmd, args, { cwd: opts.cwd || ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' } })
  const out = (res.stdout || '') + (res.stderr || '')
  if (!opts.quiet) process.stdout.write(out.length > 20000 ? out.slice(0, 20000) + '\n[saída cortada]\n' : out)
  if (res.error) console.log(`(não foi possível executar: ${res.error.message})`)
  return { code: res.status ?? 1, out, stdout: res.stdout || '', error: res.error }
}

function toolFailed(id, area, why) {
  add(id, area, `(ferramenta falhou: ${why})`)
}

// G1: zero erro de tipo em api/ e web/
function g1() {
  for (const area of ['api', 'web']) {
    const r = run(`G1 tipos (${area})`, BIN(area, 'tsc'), ['-p', `${area}/tsconfig.json`, '--noEmit', '--pretty', 'false'])
    const files = new Set()
    for (const line of r.out.split('\n')) {
      const m = line.match(/^(.+?)\(\d+,\d+\): error TS\d+/)
      if (m) files.add(rel(m[1]))
    }
    files.forEach((f) => add('G1', f))
    if (r.code !== 0 && files.size === 0) toolFailed('G1', area, r.error ? r.error.message : `tsc saiu com ${r.code}`)
  }
}

// G2: lint sem erro e sem warning em api/ e web/
function g2() {
  const report = path.join(TMP, 'eslint.json')
  const r = run('G2 lint (api e web)', BIN('harness', 'eslint'), [
    '--config', 'harness/eslint.config.mjs', '--max-warnings', '0', '--no-warn-ignored',
    '--format', 'json', '--output-file', report, 'api', 'web',
  ])
  let results = []
  try {
    results = JSON.parse(fs.readFileSync(report, 'utf8'))
  } catch {
    toolFailed('G2', 'api web', `eslint saiu com ${r.code} sem relatório`)
    return
  }
  for (const f of results) {
    for (const m of f.messages) {
      console.log(`${rel(f.filePath)}:${m.line ?? 0} ${m.ruleId ?? 'parse'} ${m.message}`)
    }
    if (f.messages.length) add('G2', rel(f.filePath))
  }
}

// G3: testes unitários da API
function g3() {
  const report = path.join(TMP, 'vitest.json')
  const r = run('G3 testes unitários (api)', BIN('api', 'vitest'), ['run', '--reporter=default', '--reporter=json', `--outputFile=${report}`], { cwd: path.join(ROOT, 'api') })
  let data
  try {
    data = JSON.parse(fs.readFileSync(report, 'utf8'))
  } catch {
    if (r.code !== 0) toolFailed('G3', 'api', `vitest saiu com ${r.code} sem relatório`)
    return
  }
  const failed = data.testResults.filter((t) => t.status !== 'passed')
  failed.forEach((t) => add('G3', rel(t.name)))
  if (r.code !== 0 && failed.length === 0) toolFailed('G3', 'api', `vitest saiu com ${r.code}`)
}

// G4, G6, G7, G8, G9: regras de dependência
function depcruise(ids) {
  const r = run(`${ids.join(', ')} dependências (dependency-cruiser)`, BIN('harness', 'depcruise'), [
    'api/src', 'web/src', '--config', 'harness/dependency-cruiser.cjs', '--output-type', 'json',
  ], { quiet: true })
  let data
  try {
    data = JSON.parse(r.stdout)
  } catch {
    console.log(r.out)
    ids.forEach((id) => toolFailed(id, 'api/src web/src', `dependency-cruiser saiu com ${r.code}`))
    return
  }
  const seen = new Set()
  for (const v of data.summary.violations) {
    const id = v.rule.name
    if (!ids.includes(id)) continue
    const files = id === 'G9' && v.cycle ? [v.from, ...v.cycle.map((c) => c.name ?? c)] : [v.from]
    console.log(`${id}: ${v.from} -> ${v.to}`)
    for (const f of files) {
      if (!/^(api|web)\//.test(f)) continue
      const key = `${id} ${f}`
      if (!seen.has(key)) {
        seen.add(key)
        add(id, f)
      }
    }
  }
  if (data.summary.violations.length === 0) console.log('nenhuma violação')
}

// G5: process.env / import.meta.env fora de config/
function g5() {
  const r = run('G5 variáveis de ambiente fora de config/', process.execPath, [path.join(ROOT, 'harness/g5-env.mjs'), ROOT])
  let n = 0
  for (const line of r.out.split('\n')) {
    const m = line.match(/^G5 (\S+?):\d+/)
    if (m) {
      add('G5', m[1])
      n++
    }
  }
  if (r.code !== 0 && n === 0) toolFailed('G5', 'api/src web/src', `verificador saiu com ${r.code}`)
}

// G10: arquivo, export (inclusive de tipo) e dependência sem uso, com knip
const KNIP_FILE_KEYS = ['exports', 'nsExports', 'types', 'nsTypes', 'enumMembers', 'duplicates']
function g10() {
  for (const area of ['api', 'web']) {
    const r = run(`G10 código e dependências sem uso (${area})`, BIN('harness', 'knip'), ['--reporter', 'json', '--no-progress', '--no-config-hints'], { cwd: path.join(ROOT, area), quiet: true })
    let data
    try {
      data = JSON.parse(r.stdout)
    } catch {
      console.log(r.out)
      toolFailed('G10', area, `knip saiu com ${r.code}`)
      continue
    }
    const before = violations.length
    for (const issue of data.issues || []) {
      const file = rel(path.join(area, issue.file))
      if (issue.files && (issue.files === true || issue.files.length)) add('G10', file, '(arquivo sem uso)')
      for (const key of ['dependencies', 'devDependencies', 'optionalPeerDependencies']) {
        for (const dep of issue[key] || []) add('G10', file, dep.name)
      }
      for (const key of KNIP_FILE_KEYS) {
        for (const item of issue[key] || []) {
          const name = Array.isArray(item) ? item.map((i) => i.name).join('|') : item.name
          add('G10', file, `(${key}: ${name})`)
        }
      }
    }
    for (const f of data.files || []) add('G10', rel(path.join(area, f)), '(arquivo sem uso)')
    violations.slice(before).forEach((v) => console.log(v))
    if (violations.length === before) console.log('nenhum achado')
    if (r.code !== 0 && violations.length === before) toolFailed('G10', area, `knip saiu com ${r.code}`)
  }
}

// Regras próprias (ver docs/gates.md)
function g11() {
  const r = run('G11 seed idempotente (sem create solto em prisma/seed.ts)', process.execPath, [path.join(ROOT, 'harness/g11-seed.mjs'), ROOT])
  for (const line of r.out.split('\n')) {
    const m = line.match(/^G11 (\S+?):\d+/)
    if (m) add('G11', m[1])
  }
}
function g12() {
  const r = run('G12 nenhum endereço fixo de porta ou host fora de config/', process.execPath, [path.join(ROOT, 'harness/g12-endereco.mjs'), ROOT])
  for (const line of r.out.split('\n')) {
    const m = line.match(/^G12 (\S+?):\d+/)
    if (m) add('G12', m[1])
  }
}

const ALL = ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8', 'G9', 'G10', 'G11', 'G12']
const wanted = process.argv.slice(2).length ? process.argv.slice(2).map((s) => s.toUpperCase()) : ALL
const unknown = wanted.filter((w) => !ALL.includes(w))
if (unknown.length) {
  console.error(`Regra desconhecida: ${unknown.join(', ')}. Válidas: ${ALL.join(' ')}`)
  process.exit(2)
}

for (const dir of ['api', 'web', 'harness']) {
  if (!fs.existsSync(path.join(ROOT, dir, 'node_modules'))) {
    console.error(`Faltam as dependências em ${dir}/. Rode ./scripts/up.sh (ou npm ci --ignore-scripts em ${dir}/).`)
    process.exit(2)
  }
}

const has = (id) => wanted.includes(id)
if (has('G1')) g1()
if (has('G2')) g2()
if (has('G3')) g3()
const depIds = ['G4', 'G6', 'G7', 'G8', 'G9'].filter(has)
if (depIds.length) depcruise(depIds)
if (has('G5')) g5()
if (has('G10')) g10()
if (has('G11')) g11()
if (has('G12')) g12()

fs.rmSync(TMP, { recursive: true, force: true })
const unique = [...new Set(violations)].sort((a, b) => {
  const na = Number(a.split(' ')[0].slice(1))
  const nb = Number(b.split(' ')[0].slice(1))
  return na - nb || a.localeCompare(b)
})
console.log(`\n=== Resultado (${wanted.join(' ')})`)
if (unique.length === 0) {
  console.log('Gates aprovados: nenhuma violação.')
  process.exit(0)
}
console.log(`${unique.length} violação(ões):`)
unique.forEach((v) => console.log(v))
process.exit(1)
