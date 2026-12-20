import { defineConfig, loadEnv } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'
// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const { API_PROXY_TARGET } = loadEnv(mode, process.cwd(), 'API_PROXY_TARGET')
  return {
    plugins: [uni()],
    server: {
      proxy: API_PROXY_TARGET ? {
        '^/api/': {
          target: API_PROXY_TARGET,
          changeOrigin: true,
          rewrite: path => path.slice(4)
        }
      } : {}
    }
  }
})
