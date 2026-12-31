import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath, URL} from 'node:url';

export default defineConfig({
    plugins: [react(), {
        name: 'admin-ui-boundary',
        enforce: 'pre',
        resolveId(source, importer) {
            // 类型导入会在解析前擦除；运行时控件统一由 UI 层提供。
            const path = importer?.replaceAll('\\', '/');
            if (path?.startsWith(fileURLToPath(new URL('./src/', import.meta.url)).replaceAll('\\', '/'))
                && !path.includes('/src/ui/') && /^antd(?:\/|$)/.test(source)) {
                this.error('请从 @/ui 引入后台控件：' + path);
            }
            return null;
        },
    }],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('echarts') || id.includes('zrender')) return 'echarts';
          if (
            id.includes('antd') ||
            id.includes('@ant-design') ||
            id.includes('@rc-component') ||
            id.includes('rc-')
          ) {
            return 'antd';
          }
          if (id.includes('react-dom') || id.includes('react-router') || id.includes('/react/')) {
            return 'react-vendor';
          }
          if (id.includes('axios') || id.includes('zustand')) return 'vendor';
        },
      },
    },
    chunkSizeWarningLimit: 900,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/r': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
});
