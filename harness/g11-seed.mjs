// G11 (regra própria): a seed precisa aguentar a segunda subida. Nenhum arquivo de api/prisma/
// chama create/createMany/createManyAndReturn do Prisma: a seed grava com upsert (chave única fixa),
// então rodar de novo não duplica nem quebra com "Unique constraint failed".
// Uso: node g11-seed.mjs <raiz>  -> "G11 <arquivo>:<linha> <chamada>"
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const root = path.resolve(process.argv[2] || '.')
const dir = path.join(root, 'api/prisma')
const FORBIDDEN = new Set(['create', 'createMany', 'createManyAndReturn'])
let found = 0
const walk = (d) =>
  fs.existsSync(d)
    ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(path.join(d, e.name)) : /\.(c|m)?[jt]s$/.test(e.name) ? [path.join(d, e.name)] : [],
      )
    : []
for (const file of walk(dir)) {
  const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression
      const name = ts.isPropertyAccessExpression(callee)
        ? callee.name.text
        : ts.isElementAccessExpression(callee) && ts.isStringLiteralLike(callee.argumentExpression)
          ? callee.argumentExpression.text
          : undefined
      if (name && FORBIDDEN.has(name)) {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
        console.log(`G11 ${path.relative(root, file).split(path.sep).join('/')}:${line} ${name}() na seed: use upsert`)
        found++
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
}
process.exit(found ? 1 : 0)
