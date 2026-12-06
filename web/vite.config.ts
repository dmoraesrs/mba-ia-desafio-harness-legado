import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// A porta vem da subida (scripts/up.sh passa --port por cópia); 5173 é só o padrão para rodar à mão.
export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.WEB_PORT) || 5173,
    strictPort: true,
  },
})
