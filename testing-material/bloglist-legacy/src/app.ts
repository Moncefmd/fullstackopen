import express from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { seedDatabase } from './db.ts';
import { createBlogsRouter } from './routes/blogs.ts';
import { createLoginRouter } from './routes/login.ts';
import { createUsersRouter } from './routes/users.ts';
import { errorHandler, tokenExtractor } from './utils/middleware.ts';

export function createApp(db: DatabaseSync) {
  const app = express();
  app.use(express.json());

  const frontendDist = path.resolve(import.meta.dirname, '..', 'frontend', 'dist');
  if (existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
  }

  app.use(tokenExtractor);

  app.use('/api/login', createLoginRouter(db));
  app.use('/api/users', createUsersRouter(db));
  app.use('/api/blogs', createBlogsRouter(db));

  if (process.env.NODE_ENV === 'test') {
    app.post('/api/testing/reset', (_req, res) => {
      db.exec(
        `DELETE FROM comments;
         DELETE FROM blogs;
         DELETE FROM users;
         DELETE FROM sqlite_sequence;`,
      );
      seedDatabase(db);
      res.status(204).end();
    });
  }

  app.use(errorHandler);
  return app;
}
