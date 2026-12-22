import { config as loadEnv } from 'dotenv';

// Load the local settings used by Vite and keep .env as a fallback.
loadEnv({ path: '.env.local' });
loadEnv();
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  fetchStockSummary,
  deleteInventoryEntry,
  deleteInventoryItem,
  submitInventoryEntries,
  fetchStockSummaryForDate,
} from './src/server/stockService.ts';
import { groupDeleteHandler } from './src/server/groupDeleteHandler.ts';
import catalogRoutes from './src/server/catalogRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/stock', async (_req, res) => {
    try {
      const summary = await fetchStockSummary();
      res.json(summary);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to load stock summary.';
      res.status(502).json({ ok: false, error: message });
    }
  });

  app.use(catalogRoutes);

  app.get('/api/summary', async (req, res) => {
    try { res.json(await fetchStockSummaryForDate(String(req.query.date ?? ''))); }
    catch (err) { res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load report.' }); }
  });

  app.get('/api/export/medication', async (_req, res) => {
    try {
      const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
      if (!url || !key) throw new Error('Supabase connection is missing.');
      const response = await fetch(`${url}/rest/v1/inventory_entries?select=*&order=entry_date.asc,created_at.asc`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
      if (!response.ok) throw new Error(`Medication export read failed with HTTP ${response.status}.`);
      res.json({ entries: await response.json() });
    } catch (err) { res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to export medication entries.' }); }
  });

  app.post('/api/submit', async (req, res) => {
    try {
      const result = await submitInventoryEntries(req.body);
      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to submit inventory entry.';
      const status =
        message.includes('cannot be negative') ||
        message.includes('Invalid') ||
        message.includes('required')
          ? 400
          : 502;
      res.status(status).json({ ok: false, error: message });
    }
  });

  app.delete('/api/entries/:id', async (req, res) => {
    try {
      const updatedStock = await deleteInventoryEntry(req.params.id);
      res.json({ ok: true, updatedStock });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete entry.';
      res.status(message.includes('Invalid') ? 400 : 502).json({ ok: false, error: message });
    }
  });

  app.delete('/api/entries/:id/items/:itemIndex', async (req, res) => {
    try {
      const updatedStock = await deleteInventoryItem(req.params.id, Number(req.params.itemIndex));
      res.json({ ok: true, updatedStock });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete medicine entry.';
      res.status(message.includes('Invalid') ? 400 : 502).json({ ok: false, error: message });
    }
  });

  app.delete('/api/entries/:id/groups/:group', groupDeleteHandler('group'));
  app.delete('/api/entries/:id/groups/:group/items/:itemIndex', groupDeleteHandler('item'));

  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }));

  return app;
}

async function startServer() {
  const app = createApp();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT ?? 3000);
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`NSR Poultry Farm Medicine Mill server listening on port ${PORT}`);
  });
}

if (process.argv[1] === __filename) void startServer();
