// G5: em api/src/, process.env só em api/src/config/; em web/src/, import.meta.env só em web/src/config/.
// Lê a árvore sintática do TypeScript, então pega também as outras grafias do mesmo acesso:
// process['env'], globalThis.process.env, const { env } = process, import { env } from 'node:process',
// const p = process; p.env, import.meta['env'], const { env } = import.meta.
// Uso: node g5-env.mjs <raiz-do-repo>  -> imprime "G5 <arquivo>:<linha> <motivo>" por achado.
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const root = path.resolve(process.argv[2] || '.')
const AREAS = [
  { dir: 'api/src', allowed: 'api/src/config/', kind: 'process' },
  { dir: 'web/src', allowed: 'web/src/config/', kind: 'meta' },
]
const PROCESS_MODULES = new Set(['process', 'node:process'])

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules') walk(full, out)
    } else if (/\.(c|m)?[jt]sx?$/.test(entry.name)) {
      out.push(full)
    }
  }
  return out
}

function propName(node) {
  if (ts.isPropertyAccessExpression(node)) return node.name.text
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    return node.argumentExpression.text
  }
  if (ts.isElementAccessExpression(node)) return '<dinâmico>'
  return undefined
}

function isAccess(node) {
  return ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)
}

function destructuresEnv(pattern) {
  return (
    ts.isObjectBindingPattern(pattern) &&
    pattern.elements.some((el) => {
      const key = el.propertyName ?? el.name
      return (ts.isIdentifier(key) || ts.isStringLiteralLike(key)) && key.text === 'env'
    })
  )
}

function checkProcess(sf, report) {
  // nomes locais que apontam para o objeto process (import default/namespace de 'process' e aliases)
  const processNames = new Set(['process'])
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && PROCESS_MODULES.has(node.moduleSpecifier.text)) {
      const clause = node.importClause
      if (clause?.name) processNames.add(clause.name.text)
      const nb = clause?.namedBindings
      if (nb && ts.isNamespaceImport(nb)) processNames.add(nb.name.text)
      if (nb && ts.isNamedImports(nb)) {
        for (const el of nb.elements) {
          if ((el.propertyName ?? el.name).text === 'env') report(node, `import de env de '${node.moduleSpecifier.text}'`)
        }
      }
    }
    if (
      ts.isCallExpression(node) &&
      node.arguments.length === 1 &&
      ts.isStringLiteralLike(node.arguments[0]) &&
      PROCESS_MODULES.has(node.arguments[0].text) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
    ) {
      report(node, `módulo '${node.arguments[0].text}' carregado fora de config/`)
    }
    if (ts.isIdentifier(node) && processNames.has(node.text) && isValueReference(node)) {
      const parent = node.parent
      if (isAccess(parent) && parent.expression === node) {
        const name = propName(parent)
        if (name === 'env' || name === '<dinâmico>') report(node, `${node.text}.${name}`)
      } else if (ts.isVariableDeclaration(parent) && parent.initializer === node) {
        if (destructuresEnv(parent.name)) report(node, `env desestruturado de ${node.text}`)
        else report(node, `alias de ${node.text}`)
      } else if (!ts.isImportClause(parent) && !ts.isNamespaceImport(parent)) {
        report(node, `${node.text} usado como valor`)
      }
    }
    // globalThis.process / global.process / globalThis['process']
    if (isAccess(node) && propName(node) === 'process' && ts.isIdentifier(node.expression)) {
      if (['globalThis', 'global', 'window', 'self'].includes(node.expression.text)) {
        report(node, `${node.expression.text}.process`)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
}

function isValueReference(id) {
  const p = id.parent
  if (!p) return false
  if (ts.isPropertyAccessExpression(p) && p.name === id) return false
  if ((ts.isPropertyAssignment(p) || ts.isPropertyDeclaration(p) || ts.isMethodDeclaration(p)) && p.name === id) return false
  if (ts.isBindingElement(p) && p.propertyName === id) return false
  if (ts.isImportSpecifier(p) || ts.isExportSpecifier(p)) return false
  if (ts.isTypeReferenceNode(p) || ts.isQualifiedName(p) || ts.isTypeQueryNode(p)) return false
  if ((ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isFunctionDeclaration(p)) && p.name === id) return false
  return true
}

function checkImportMeta(sf, report) {
  const visit = (node) => {
    if (ts.isMetaProperty(node) && node.keywordToken === ts.SyntaxKind.ImportKeyword) {
      const parent = node.parent
      if (isAccess(parent) && parent.expression === node) {
        const name = propName(parent)
        if (name === 'env' || name === '<dinâmico>') report(node, `import.meta.${name}`)
      } else if (ts.isVariableDeclaration(parent) && parent.initializer === node) {
        report(node, destructuresEnv(parent.name) ? 'env desestruturado de import.meta' : 'alias de import.meta')
      } else {
        report(node, 'import.meta usado como valor')
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
}

let found = 0
for (const area of AREAS) {
  for (const file of walk(path.join(root, area.dir))) {
    const rel = path.relative(root, file).split(path.sep).join('/')
    if (rel.startsWith(area.allowed)) continue
    const text = fs.readFileSync(file, 'utf8')
    const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)
    const report = (node, why) => {
      const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
      console.log(`G5 ${rel}:${line} ${why}`)
      found++
    }
    if (area.kind === 'process') checkProcess(sf, report)
    else checkImportMeta(sf, report)
  }
}
process.exit(found ? 1 : 0)
