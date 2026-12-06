// G12 (regra própria): nenhuma cópia do Balcão é a única no mundo. Em api/src/ e web/src/, fora de
// config/, não há endereço fixo: host local com porta (localhost:4000, 127.0.0.1:5173), porta solta
// em URL (":5432"), pasta fixa em /tmp nem listen(<número>). Endereço, porta e pasta vêm da config,
// que a subida preenche por cópia.
// Uso: node g12-endereco.mjs <raiz>  -> "G12 <arquivo>:<linha> <trecho>"
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const root = path.resolve(process.argv[2] || '.')
const AREAS = [
  ['api/src', 'api/src/config/'],
  ['web/src', 'web/src/config/'],
]
const PATTERN = /\b(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])\b|:\/\/[^/\s'"`]*:\d{2,5}\b|^:\d{2,5}$|(^|[\s'"`])\/tmp(\/|$)/
let found = 0
const walk = (d) =>
  fs.existsSync(d)
    ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(path.join(d, e.name)) : /\.(c|m)?[jt]sx?$/.test(e.name) ? [path.join(d, e.name)] : [],
      )
    : []
for (const [dir, allowed] of AREAS) {
  for (const file of walk(path.join(root, dir))) {
    const rel = path.relative(root, file).split(path.sep).join('/')
    if (rel.startsWith(allowed) || /\.test\.[jt]sx?$/.test(rel)) continue
    const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
    const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, kind)
    const report = (node, why) => {
      const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
      console.log(`G12 ${rel}:${line} ${why}`)
      found++
    }
    const visit = (node) => {
      let text
      if (ts.isStringLiteralLike(node)) text = node.text
      else if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) text = node.text
      else if (ts.isJsxText(node)) text = undefined
      if (text !== undefined && PATTERN.test(text)) report(node, `endereço fixo "${text.slice(0, 60)}"`)
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === 'listen' &&
        node.arguments[0] &&
        ts.isNumericLiteral(node.arguments[0])
      ) {
        report(node, `listen(${node.arguments[0].text}) com porta fixa`)
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
  }
}
process.exit(found ? 1 : 0)
