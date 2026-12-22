import type { IncomingMessage, ServerResponse } from 'node:http';
import { BATCH_FIELDS } from '../lib/sheetSchema.ts';
import { deleteInventoryGroup, deleteInventoryGroupItem } from './stockService.ts';

// Use the same routes in Express and the two explicit Vercel functions.
// Never interpret a missing or invalid item index as a request to delete a set.
export function groupDeleteHandler(target: 'group' | 'item') {
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    function fail(status: number, error: string) {
      res.statusCode = status;
      res.end(JSON.stringify({ ok: false, error }));
    }
    if (req.method !== 'DELETE') {
      res.setHeader('Allow', 'DELETE');
      return fail(405, 'Method not allowed.');
    }

    const path = req.url?.split('?')[0] ?? '';
    const match = /^\/api\/entries\/([^/]+)\/groups\/([^/]+)(?:\/items\/(\d+))?\/?$/.exec(path);
    if (!match || (target === 'item') !== (match[3] !== undefined)) {
      return fail(400, 'Invalid set or medicine.');
    }

    try {
      const [, id, rawGroup, index] = match;
      const label = decodeURIComponent(rawGroup);
      const group = BATCH_FIELDS.find(field => field.label === label);
      if (!group) return fail(400, 'Invalid set.');
      const updatedStock = target === 'item'
        ? await deleteInventoryGroupItem(id, group.label, Number(index))
        : await deleteInventoryGroup(id, group.label);
      res.end(JSON.stringify({ ok: true, updatedStock }));
    } catch (error) {
      if (error instanceof URIError) return fail(400, 'Invalid set.');
      const message = error instanceof Error ? error.message : 'Could not delete this entry.';
      fail(message.startsWith('Invalid') ? 400 : 502, message);
    }
  };
}
