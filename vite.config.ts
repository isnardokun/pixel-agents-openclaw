import { defineConfig } from 'vite';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

const OPENCLAW_DIR = '/home/ram/.openclaw';

export default defineConfig({
  root: '.',
  build: { outDir: 'dist', emptyOutDir: true },
  server: { port: 5173, open: true },
  plugins: [
    {
      name: 'openclaw-api',
      configureServer(server) {

        // /api/cron — cron job states
        server.middlewares.use('/api/cron', (_req, res) => {
          try {
            const data = readFileSync(join(OPENCLAW_DIR, 'cron/jobs.json'), 'utf-8');
            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.end(data);
          } catch {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: 'Failed to read jobs.json', jobs: [] }));
          }
        });

        // /api/token — gateway auth token
        server.middlewares.use('/api/token', (_req, res) => {
          try {
            const cfg = JSON.parse(readFileSync(join(OPENCLAW_DIR, 'openclaw.json'), 'utf-8'));
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ token: cfg.gateway?.auth?.token ?? '' }));
          } catch {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: 'Failed to read config', token: '' }));
          }
        });

        // /api/agents — per-agent config: name, auth profiles, available models
        server.middlewares.use('/api/agents', (_req, res) => {
          try {
            const agentsDir = join(OPENCLAW_DIR, 'agents');
            const ids = readdirSync(agentsDir).filter(d => {
              try { return statSync(join(agentsDir, d)).isDirectory(); } catch { return false; }
            });

            const agents = ids.map(id => {
              const agentDir = join(agentsDir, id, 'agent');

              // Auth profiles → providers in use
              let authProfile = 'unknown';
              let provider = 'unknown';
              try {
                const ap = JSON.parse(readFileSync(join(agentDir, 'auth-profiles.json'), 'utf-8'));
                const profileKeys = Object.keys(ap.profiles ?? {});
                // prefer last-good from auth-state
                try {
                  const as = JSON.parse(readFileSync(join(agentDir, 'auth-state.json'), 'utf-8'));
                  const lastGood = as.lastGood ?? {};
                  // pick first available last-good
                  const preferredKey = Object.values(lastGood)[0] as string | undefined;
                  authProfile = preferredKey ?? profileKeys[0] ?? 'unknown';
                  provider = (ap.profiles[authProfile]?.provider) ?? authProfile.split(':')[0];
                } catch {
                  authProfile = profileKeys[0] ?? 'unknown';
                  provider = authProfile.split(':')[0];
                }
              } catch { /* no auth-profiles */ }

              // models.json → list available model IDs (first 6)
              let models: string[] = [];
              try {
                const mj = JSON.parse(readFileSync(join(agentDir, 'models.json'), 'utf-8'));
                for (const prov of Object.values(mj.providers ?? {}) as any[]) {
                  for (const m of prov.models ?? []) {
                    if (m.id) models.push(m.id);
                  }
                }
                models = models.slice(0, 8);
              } catch { /* no models.json */ }

              // Friendly name from dir basename
              const name = id.charAt(0).toUpperCase() + id.slice(1);

              return { id, name, authProfile, provider, models };
            });

            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.end(JSON.stringify({ agents }));
          } catch (e: any) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: e.message, agents: [] }));
          }
        });
      },
    },
  ],
});
