import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

export const JWT_SECRET = process.env.JWT_SECRET ?? 'fso-part15-dev-secret';

export interface AuthUser {
  id: number;
  username: string;
  role: string;
}

export interface AuthenticatedRequest extends Request {
  token?: string;
  user?: AuthUser;
}

export function tokenExtractor(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  const auth = req.get('authorization');
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    req.token = auth.slice(7).trim();
  }
  next();
}

export function userExtractor(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.token) {
    res.status(401).json({ error: 'token missing' });
    return;
  }
  try {
    const decoded = jwt.verify(req.token, JWT_SECRET) as AuthUser;
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'token invalid' });
  }
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  console.error(err.message);
  res.status(500).json({ error: 'internal server error' });
}
