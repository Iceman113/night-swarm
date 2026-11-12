import { Router } from 'express';
import { validateSnapshot, type SavedRunResponse } from '@night-swarm/shared';
import { currentUser, requireAuth } from '../auth';
import type { AppContext } from '../context';
import { deleteSavedRun, getSavedRun, upsertSavedRun } from '../repositories';

/** AC7: one saved run per player, used by "Continue run" after a reload. */
export function runsRouter(ctx: AppContext): Router {
  const router = Router();
  router.use('/runs', requireAuth(ctx));

  router.get('/runs/current', (_req, res) => {
    const saved = getSavedRun(ctx.db, currentUser(res).id);
    if (!saved) {
      res.status(404).json({ error: 'No saved run' });
      return;
    }
    const body: SavedRunResponse = saved;
    res.json(body);
  });

  router.put('/runs/current', (req, res) => {
    const result = validateSnapshot(req.body);
    if (!result.ok) {
      res.status(400).json({ error: 'Invalid run snapshot', details: result.errors });
      return;
    }
    const updatedAt = upsertSavedRun(ctx.db, currentUser(res).id, result.value, ctx.clock);
    const body: SavedRunResponse = { snapshot: result.value, updatedAt };
    res.json(body);
  });

  router.delete('/runs/current', (_req, res) => {
    deleteSavedRun(ctx.db, currentUser(res).id);
    res.status(204).end();
  });

  return router;
}
