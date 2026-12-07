import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import jwt from 'jsonwebtoken';
import { verifyPassword, type UserRow } from '../db.ts';
import { JWT_SECRET } from '../utils/middleware.ts';

export function createLoginRouter(db: DatabaseSync): Router {
  const router = Router();

  router.post('/', (req, res) => {
    const { username, password } = req.body as { username?: string; password?: string };
    if (!username || !password) {
      res.status(400).json({ error: 'username and password required' });
      return;
    }

    const user = db
      .prepare('SELECT id, username, name, passwordHash, role FROM users WHERE username = ?')
      .get(username) as UserRow | undefined;

    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'invalid username or password' });
      return;
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      JWT_SECRET,
      { expiresIn: '2h' },
    );

    res.status(200).json({
      token,
      username: user.username,
      name: user.name,
      role: user.role,
    });
  });

  return router;
}
