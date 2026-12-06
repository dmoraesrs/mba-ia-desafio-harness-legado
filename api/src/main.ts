import { env } from './config/env'
import { buildServices } from './composition'
import { createApp } from './http/app'

const app = createApp(buildServices(), env.CORS_ORIGIN)

app.listen(env.PORT, () => {
  console.log(`API rodando na porta ${env.PORT}`)
})
