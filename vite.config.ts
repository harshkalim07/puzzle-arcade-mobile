import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function portalSdkPlugin(): Plugin {
  return {
    name: 'inject-web-portal-sdk',
    transformIndexHtml(html) {
      const portal = process.env.VITE_WEB_PORTAL;
      if (portal === 'crazygames') {
        return html.replace(
          '<meta charset="UTF-8" />',
          '<meta charset="UTF-8" />\n    <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>',
        );
      }
      if (portal === 'poki') {
        return html.replace(
          '<meta charset="UTF-8" />',
          '<meta charset="UTF-8" />\n    <script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>',
        );
      }
      return html;
    },
  };
}

const isSingleFile = process.env.VITE_SINGLEFILE === 'true';

export default defineConfig({
  base: './',
  plugins: [react(), portalSdkPlugin()],
  build: isSingleFile
    ? {
        rollupOptions: {
          output: {
            inlineDynamicImports: true,
          },
        },
      }
    : undefined,
  server: {
    host: true,
    port: 5173,
  },
});
