// G4, G6, G7, G8 e G9. tsPreCompilationDeps conta também os imports só de tipo
// (import type, import { type X }, import('x').T), que o TypeScript apaga na compilação.
const PRISMA = '(^|node_modules/)(@prisma/client|\\.prisma)(/|$)'
const EXPRESS_MULTER = '(^|node_modules/)(@types/)?(express|multer)(/|$)'
const OPENAI = '(^|node_modules/)openai(/|$)'

module.exports = {
  forbidden: [
    {
      name: 'G4',
      comment: 'api/src/http/ não importa @prisma/client nem api/src/repositories/',
      severity: 'error',
      from: { path: '^api/src/http/' },
      to: { path: [`^api/src/repositories/`, PRISMA] },
    },
    {
      name: 'G6',
      comment: 'api/src/services/ não importa express, multer nem api/src/http/ (inclusive só tipo)',
      severity: 'error',
      from: { path: '^api/src/services/' },
      to: { path: ['^api/src/http/', EXPRESS_MULTER] },
    },
    {
      name: 'G7',
      comment: 'o pacote openai só é importado em api/src/integrations/',
      severity: 'error',
      from: { path: '^(api|web)/', pathNot: '^api/src/integrations/' },
      to: { path: OPENAI },
    },
    {
      name: 'G8',
      comment: 'web/ não importa nada de api/ (inclusive só tipo)',
      severity: 'error',
      from: { path: '^web/' },
      to: { path: '^api/' },
    },
    {
      name: 'G9',
      comment: 'nenhum import circular em api/src/ nem em web/src/',
      severity: 'error',
      from: { path: '^(api|web)/src/' },
      to: { circular: true },
    },
  ],
  options: {
    tsPreCompilationDeps: true,
    moduleSystems: ['es6', 'cjs', 'tsd', 'amd'],
    doNotFollow: { path: 'node_modules' },
    detectJSDocImports: true,
    enhancedResolveOptions: {
      extensions: ['.ts', '.tsx', '.d.ts', '.js', '.jsx', '.mjs', '.cjs', '.json'],
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
    },
  },
}
