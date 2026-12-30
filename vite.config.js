import { defineConfig, loadEnv } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'
// 微信构建会将字体嵌入 WXSS。只保留一套 WOFF2，避免同时嵌入 WOFF 和 TTF。
const compactMathFonts = {
  name: 'compact-math-fonts',
  enforce: 'pre',
  transform(code, id) {
    if (process.env.UNI_PLATFORM !== 'mp-weixin' || !id.endsWith('/katex/dist/katex.min.css')) return
    return code.replace(/,url\(fonts\/[^)]+\.(?:woff|ttf)\) format\("[^"]+"\)/g, '')
      .replace(/\.katex img\{[^}]*\}/g, '')
      // WXSS 不支持通配选择器。KaTeX 的这条规则仅设置高对比度与默认边框色。
      .replace(/\.katex\s+\*\{[^}]*\}/g, '')
  }
}
// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const { API_PROXY_TARGET } = loadEnv(mode, process.cwd(), 'API_PROXY_TARGET')
  return {
    plugins: [compactMathFonts, uni()],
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
