import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// 백엔드 CORS 기본값이 http://localhost:5173 하나라서 포트를 고정한다.
export default defineConfig({
  plugins: [react()],
  server: { host: 'localhost', port: 5173, strictPort: true },
})
