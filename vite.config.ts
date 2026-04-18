import { defineConfig } from 'vite';
import { readFileSync } from 'fs';

export default defineConfig({
  root: '.',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    open: true,
  },
  plugins: [
    {
      name: 'cron-api',
      configureServer(server) {
        // Serve cron jobs data from local file
        server.middlewares.use('/api/cron', (_req, res) => {
          try {
            const data = readFileSync('/home/ram/.openclaw/cron/jobs.json', 'utf-8');
            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.end(data);
          } catch (e) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: 'Failed to read jobs.json' }));
          }
        });
        // Serve gateway token
        server.middlewares.use('/api/token', (_req, res) => {
          try {
            const config = JSON.parse(readFileSync('/home/ram/.openclaw/openclaw.json', 'utf-8'));
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ token: config.gateway?.auth?.token || '' }));
          } catch (e) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: 'Failed to read config' }));
          }
        });
      },
    },
  ],
});
