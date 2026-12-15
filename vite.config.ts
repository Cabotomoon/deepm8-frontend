import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { classifyBuildContext } from './src/utils/backendResolver'

// 从环境变量读取端口配置
const BACKEND_PORT = process.env.BACKEND_PORT || '9000';
const FRONTEND_PORT = process.env.FRONTEND_PORT || '9001';

/**
 * Vite 插件：包裹内联模块脚本
 * 解决 AI 生成代码中变量重复声明的问题
 *
 * 问题：当 HTML 中有多个 <script type="module"> 块时，Dev 模式正常，
 * 但 Build 时 Rollup 会合并脚本，导致同名变量冲突报错。
 *
 * 方案：用 IIFE 包裹内联脚本内容，隔离各自作用域。
 */
function wrapInlineModuleScripts() {
  return {
    name: 'wrap-inline-module-scripts',
    apply: 'build' as any, // 仅在构建时生效
    transformIndexHtml: {
      order: 'pre' as any, // 在其他插件之前执行
      handler(html: string) {
        // 匹配内联的 <script type="module">（不包含 src 属性的）
        return html.replace(
          /<script\s+type=["']module["'](?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/gi,
          (match, attrs, content) => {
            // 跳过空脚本
            if (!content.trim()) {
              return match;
            }
            // 检查是否有顶级 import/export 语句（这些不能放在 IIFE 中）
            if (/^\s*(import|export)\s/m.test(content)) {
              return match;
            }
            // 用 IIFE 包裹内容以隔离作用域
            const wrappedContent = `(function() {\n"use strict";\n${content}\n})();`;
            return `<script type="module"${attrs}>${wrappedContent}</script>`;
          }
        );
      }
    }
  };
}

// https://vite.dev/config/
//
// Build context (63.8.8): the config is a function so it can see Vite's command
// and the build process signals (VERCEL, VERCEL_ENV). ONLY one normalized string
// (__DEEPM8_BUILD_CONTEXT__) is injected through `define`: never process.env and
// never any other variable. The app cross-checks it against the declared
// VITE_APP_ENV (see src/utils/backendResolver.ts).
// LIMITATION: this is not a cryptographic proof. Whoever controls the build
// process can set VERCEL / VERCEL_ENV. It prevents accidental misconfiguration.
export default defineConfig(({ command, isPreview }) => ({
  define: {
    __DEEPM8_BUILD_CONTEXT__: JSON.stringify(
      classifyBuildContext({
        command,
        isPreview,
        vercel: process.env.VERCEL,
        vercelEnv: process.env.VERCEL_ENV,
      })
    ),
  },
  plugins: [
    react(),
    tailwindcss(),
    wrapInlineModuleScripts()
  ],
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util']
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    minify: 'esbuild',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('@ffmpeg')) {
            return 'ffmpeg';
          }
        }
      }
    }
  },
  server: {
    headers: {
      'Cross-Origin-Embedder-Policy': 'credentialless',
      'Cross-Origin-Opener-Policy': 'same-origin',
    }
  },
  worker: {
    format: 'es'
  }
}))
