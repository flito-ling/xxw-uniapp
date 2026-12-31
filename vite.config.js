import { defineConfig, loadEnv } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'
import { join } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { promisify } from 'node:util'

// 校徽最大显示宽度 104rpx。只优化微信包的静态副本，保留透明背景与原始比例。
const weixinCrest = {
  name: 'weixin-crest',
  apply: 'build',
  writeBundle: {
    order: 'post',
    sequential: true, // 等 uni:copy 完成
    async handler({ dir }) {
      if (process.env.UNI_PLATFORM !== 'mp-weixin' || process.env.NODE_ENV !== 'production') return
      const { default: Jimp } = await import('jimp')
      const file = join(dir, 'static/school.png')
      const crest = await Jimp.read(file)
      if (crest.bitmap.width <= 384) return
      crest.resize(384, Jimp.AUTO)
      await writeFile(file, await promisify(crest.getBuffer.bind(crest))(Jimp.MIME_PNG))
    }
  }
}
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
    plugins: [compactMathFonts, uni(), weixinCrest],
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
