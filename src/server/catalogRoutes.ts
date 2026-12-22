import express, { type Request, type RequestHandler } from 'express';
import { deleteMedicine, fetchMedicineCatalog, saveMedicine } from './stockService.ts';
import { addGrinding, addLoad, saveMaterial, removeMaterial, fetchMaterials } from './materialService.ts';

// The local server and the explicit Vercel entry points use the same paths and methods.
const app = express();
app.disable('etag');
app.use(['/api/medicines', '/api/materials'], express.json({ limit: '1mb' }));

function handle(action: (req: Request) => Promise<unknown>): RequestHandler {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      res.json(await action(req));
    } catch (error) {
      res.status(req.method === 'GET' ? 502 : 400).json({
        error: error instanceof Error ? error.message : 'Could not complete this action.',
      });
    }
  };
}

app.get('/api/medicines', handle(async () => ({ medicines: await fetchMedicineCatalog() })));
app.post('/api/medicines', handle(async ({ body }) => ({
  medicines: await saveMedicine(String(body?.oldName ?? ''), String(body?.name ?? ''), body?.uom === 'lit' ? 'lit' : 'kg'),
})));
app.delete('/api/medicines/:id', handle(async ({ params }) => ({ medicines: await deleteMedicine(params.id) })));

app.get('/api/materials', handle(fetchMaterials));
app.post('/api/materials/catalog', handle(async req => ({ material: await saveMaterial(req.body?.name) })));
app.patch('/api/materials/catalog/:id', handle(async req => ({ material: await saveMaterial(req.body?.name, req.params.id) })));
app.delete('/api/materials/catalog/:id', handle(async req => ({ material: await removeMaterial(req.params.id) })));
app.post('/api/materials/loads', handle(req => addLoad(req.body)));
app.post('/api/materials/grinding', handle(req => addGrinding(req.body)));

app.use(['/api/medicines', '/api/materials'], (_req, res) => {
  res.status(405).json({ error: 'This action is not available.' });
});

export default app;
