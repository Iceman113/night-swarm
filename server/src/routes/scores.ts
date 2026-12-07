import { Router } from 'express';
import { validateScoreSubmission, type ScoreCreatedResponse } from '@night-swarm/shared';
import { currentUser, requireAdmin, requireAuth } from '../auth';
import type { AppContext } from '../context';
import {
  deleteSavedRun,
  deleteScore,
  getLeaderboard,
  getPersonalBest,
  insertScore,
} from '../repositories';

export function scoresRouter(ctx: AppContext): Router {
  const router = Router();

  // AC6: public top-10 leaderboard
  router.get('/leaderboard', (_req, res) => {
    res.json(getLeaderboard(ctx.db));
  });

  // AC4/AC5: submit the score of a finished run
  router.post('/scores', requireAuth(ctx), (req, res) => {
    const result = validateScoreSubmission(req.body);
    if (!result.ok) {
      res.status(400).json({ error: 'Invalid score', details: result.errors });
      return;
    }
    const user = currentUser(res);

    const created = ctx.db.transaction(() => {
      const previousBest = getPersonalBest(ctx.db, user.id);
      const id = insertScore(ctx.db, user.id, result.value, ctx.clock);
      // AC7: finishing a run deletes the saved run
      deleteSavedRun(ctx.db, user.id);
      return { id, previousBest };
    })();

    const personalBest = getPersonalBest(ctx.db, user.id)!;
    const rankIndex = getLeaderboard(ctx.db).findIndex((e) => e.id === created.id);
    const body: ScoreCreatedResponse = {
      id: created.id,
      score: result.value.score,
      personalBest,
      // AC6: only a strictly higher score is a new personal best
      isNewPersonalBest: created.previousBest === null || result.value.score > created.previousBest,
      rank: rankIndex === -1 ? null : rankIndex + 1,
    };
    res.status(201).json(body);
  });

  // AC8: admin removes an invalid entry; players get 403
  router.delete('/scores/:id', requireAuth(ctx), requireAdmin, (req, res) => {
    // Only plain decimal digits: Number() would also accept "1e2" (100), "0x10" (16) and " 7" (7).
    const raw = String(req.params.id);
    const id = /^[1-9][0-9]*$/.test(raw) ? Number(raw) : NaN;
    if (!Number.isSafeInteger(id)) {
      res.status(400).json({ error: 'Score id must be a positive integer' });
      return;
    }
    if (!deleteScore(ctx.db, id)) {
      res.status(404).json({ error: 'Score not found' });
      return;
    }
    res.status(204).end();
  });

  return router;
}
