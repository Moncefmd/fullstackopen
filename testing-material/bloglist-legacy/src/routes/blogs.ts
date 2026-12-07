import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { BlogService } from '../services/blog-service.ts';
import { userExtractor, type AuthenticatedRequest } from '../utils/middleware.ts';

export function createBlogsRouter(db: DatabaseSync): Router {
  const router = Router();
  const service = new BlogService(db);

  router.get('/summary', (_req, res) => {
    res.json(service.summary());
  });

  router.post('/bulk', userExtractor, (req: AuthenticatedRequest, res) => {
    const { ids } = req.body as { ids?: number[] };
    if (!Array.isArray(ids)) {
      res.status(400).json({ error: 'ids array required' });
      return;
    }
    for (const id of ids) {
      const blog = service.getById(Number(id));
      if (blog && (blog.userId === req.user!.id || req.user!.role === 'admin')) {
        service.delete(Number(id));
      }
    }
    res.status(204).end();
  });

  router.get('/:id/comments', (req, res) => {
    const id = Number(req.params.id);
    res.json(service.listComments(id));
  });

  router.post('/:id/comments', (req, res) => {
    const id = Number(req.params.id);
    const { content } = req.body as { content?: string };
    if (!content) {
      res.status(400).json({ error: 'content is required' });
      return;
    }
    const created = service.addComment(id, content);
    if (!created) {
      res.status(404).json({ error: 'blog not found' });
      return;
    }
    res.status(201).json(created);
  });

  router.get('/', (req, res) => {
    const tag = typeof req.query.tag === 'string' ? req.query.tag : undefined;
    const rawLimit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    const limit = rawLimit !== undefined && !Number.isNaN(rawLimit) ? rawLimit : undefined;
    res.json(service.list({ tag, limit }));
  });

  router.post('/', userExtractor, (req: AuthenticatedRequest, res) => {
    const { title, author, url, likes, tags } = req.body as {
      title?: string;
      author?: string;
      url?: string;
      likes?: number;
      tags?: string;
    };

    if (!title || !url) {
      res.status(400).json({ error: 'title and url are required' });
      return;
    }

    const created = service.create(
      {
        title,
        author,
        url,
        likes,
        tags,
      },
      req.user!.id,
    );

    res.status(201).json(created);
  });

  router.put('/:id', (req, res) => {
    const id = Number(req.params.id);
    const { likes } = req.body as { likes?: number };
    if (typeof likes !== 'number' || Number.isNaN(likes)) {
      res.status(400).json({ error: 'likes must be a number' });
      return;
    }

    const updated = service.updateLikes(id, likes);
    if (!updated) {
      res.status(404).json({ error: 'blog not found' });
      return;
    }

    res.json(updated);
  });

  router.delete('/:id', userExtractor, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const blog = service.getById(id);

    if (!blog) {
      res.status(404).json({ error: 'blog not found' });
      return;
    }

    if (blog.userId !== req.user!.id) {
      res.status(403).json({ error: 'only the creator can delete a blog' });
      return;
    }

    service.delete(id);
    res.status(204).end();
  });

  return router;
}
