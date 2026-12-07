import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function portalSdkPlugin(): Plugin {
  return {
    name: 'inject-web-portal-sdk',
    transformIndexHtml(html) {
      const portal = process.env.VITE_WEB_PORTAL;
      if (portal === 'crazygames') {
        return html.replace(
          '</head>',
          '  <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n  </head>',
        );
      }
      if (portal === 'poki') {
        return html.replace(
          '</head>',
          '  <script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>\n  </head>',
        );
      }
      return html;
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), portalSdkPlugin()],
  server: {
    host: true,
    port: 5173,
  },
});
