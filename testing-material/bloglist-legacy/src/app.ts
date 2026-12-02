import express from 'express';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { createBlogsRouter } from './routes/blogs.ts';
import { createLoginRouter } from './routes/login.ts';
import { createUsersRouter } from './routes/users.ts';
import { errorHandler, tokenExtractor } from './utils/middleware.ts';

export function createApp(db: DatabaseSync) {
  const app = express();
  app.use(express.json());
  app.use(express.static(path.resolve(import.meta.dirname, '..', 'public')));
  app.use(tokenExtractor);

  app.use('/api/login', createLoginRouter(db));
  app.use('/api/users', createUsersRouter(db));
  app.use('/api/blogs', createBlogsRouter(db));

  app.use(errorHandler);
  return app;
}
