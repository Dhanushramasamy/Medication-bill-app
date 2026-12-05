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
  fetchMedicineCatalog,
  saveMedicine,
  deleteMedicine,
  fetchStockSummaryForDate,
} from './src/server/stockService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = 3000;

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

  app.get('/api/medicines', async (_req, res) => {
    try { res.json({ medicines: await fetchMedicineCatalog() }); }
    catch (err) { res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to load medicines.' }); }
  });

  app.get('/api/summary', async (req, res) => {
    try { res.json(await fetchStockSummaryForDate(String(req.query.date ?? ''))); }
    catch (err) { res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load report.' }); }
  });

  app.post('/api/medicines', async (req, res) => {
    try { res.json({ medicines: await saveMedicine(String(req.body?.oldName ?? ''), String(req.body?.name ?? ''), req.body?.uom === 'lit' ? 'lit' : 'kg') }); }
    catch (err) { res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save medicine.' }); }
  });

  app.delete('/api/medicines/:id', async (req, res) => {
    try { res.json({ medicines: await deleteMedicine(decodeURIComponent(req.params.id)) }); }
    catch (err) { res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete medicine.' }); }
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

startServer();
