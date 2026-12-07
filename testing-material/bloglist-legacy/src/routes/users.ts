import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { hashPassword } from '../db.ts';

export function createUsersRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const users = db.prepare('SELECT id, username, name, role FROM users').all();
    res.json(users);
  });

  router.post('/', (req, res) => {
    const { username, name, password } = req.body as {
      username?: string;
      name?: string;
      password?: string;
    };

    if (!username || !name || !password || password.length < 3) {
      res.status(400).json({ error: 'username, name, and password (min 3 chars) required' });
      return;
    }

    try {
      const result = db
        .prepare('INSERT INTO users (username, name, passwordHash, role) VALUES (?, ?, ?, ?)')
        .run(username, name, hashPassword(password), 'user');

      res.status(201).json({
        id: Number(result.lastInsertRowid),
        username,
        name,
        role: 'user',
      });
    } catch {
      res.status(400).json({ error: 'username must be unique' });
    }
  });

  return router;
}
