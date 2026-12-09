import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// 开发环境动态转发代理：解决电脑/局域网浏览器预览直连 Azure API 的 CORS 跨域问题
function devApiProxyPlugin(): Plugin {
  return {
    name: 'dev-api-proxy',
    configureServer(server) {
      server.middlewares.use('/__proxy__', async (req, res) => {
        if (req.method === 'OPTIONS') {
          res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
            'Access-Control-Allow-Headers': '*',
          });
          res.end();
          return;
        }

        const targetUrl = req.headers['x-target-url'];
        if (!targetUrl || typeof targetUrl !== 'string') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: '缺少 x-target-url 请求头' }));
          return;
        }

        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;

          const forwardHeaders: Record<string, string> = {};
          if (req.headers['authorization']) {
            forwardHeaders['authorization'] = String(req.headers['authorization']);
          }
          if (req.headers['api-key']) {
            forwardHeaders['api-key'] = String(req.headers['api-key']);
          }
          if (req.headers['content-type']) {
            forwardHeaders['content-type'] = String(req.headers['content-type']);
          }

          const upstream = await fetch(targetUrl, {
            method: req.method || 'POST',
            headers: forwardHeaders,
            body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
          });

          const contentType = upstream.headers.get('content-type') || 'application/json';
          res.writeHead(upstream.status, {
            'Content-Type': contentType,
            'Cache-Control': 'no-cache',
            'Access-Control-Allow-Origin': '*',
          });

          if (!upstream.body) {
            res.end();
            return;
          }

          const reader = upstream.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            res.write(Buffer.from(value));
          }
          res.end();
        } catch (err) {
          res.writeHead(502, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : '上游代理请求失败',
            })
          );
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), devApiProxyPlugin()],
  server: {
    port: 5173,
    host: true,
  },
});
