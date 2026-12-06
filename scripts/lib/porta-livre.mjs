// Imprime a primeira porta TCP livre a partir de <inicio>, pulando as portas passadas depois.
// Uso: node porta-livre.mjs <inicio> [ocupada...]
import net from 'node:net'

const start = Number(process.argv[2])
const skip = new Set(process.argv.slice(3).map(Number))
const tryPort = (port, host) =>
  new Promise((resolve) => {
    const srv = net.createServer()
    srv.once('error', () => resolve(false))
    srv.listen({ port, host, exclusive: true }, () => srv.close(() => resolve(true)))
  })
for (let port = start; port < start + 500; port++) {
  if (skip.has(port)) continue
  if ((await tryPort(port, '0.0.0.0')) && (await tryPort(port, '127.0.0.1'))) {
    console.log(port)
    process.exit(0)
  }
}
console.error(`nenhuma porta livre entre ${start} e ${start + 499}`)
process.exit(1)
