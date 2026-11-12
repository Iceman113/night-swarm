import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { AppContext } from './context';
import { authRouter } from './routes/auth';
import { runsRouter } from './routes/runs';
import { scoresRouter } from './routes/scores';

export interface AppOptions {
  /** If set and it exists, the built React app is served from here. */
  staticDir?: string;
}

export function createApp(ctx: AppContext, options: AppOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use('/api', authRouter(ctx));
  app.use('/api', scoresRouter(ctx));
  app.use('/api', runsRouter(ctx));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  if (options.staticDir && fs.existsSync(options.staticDir)) {
    const dir = options.staticDir;
    app.use(express.static(dir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(dir, 'index.html'));
    });
  }

  // Malformed JSON → 400 instead of an HTML stack trace.
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    const e = err as { type?: string; status?: number };
    if (e?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Malformed JSON body' });
      return;
    }
    if (e?.type === 'entity.too.large') {
      res.status(413).json({ error: 'Request body too large' });
      return;
    }
    if (res.headersSent) {
      next(err);
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
