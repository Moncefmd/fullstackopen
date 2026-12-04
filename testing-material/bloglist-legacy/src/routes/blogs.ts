import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type { BlogRow } from '../db.ts';
import { userExtractor, type AuthenticatedRequest } from '../utils/middleware.ts';

export function createBlogsRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/summary', (req, res) => {
    const totalBlogs = (db.prepare('SELECT COUNT(*) as count FROM blogs').get() as { count: number }).count;
    const totalLikes = (db.prepare('SELECT SUM(likes) as total FROM blogs').get() as { total: number | null }).total ?? 0;
    const mostLiked = db.prepare('SELECT title, author, likes FROM blogs ORDER BY likes DESC LIMIT 1').get();
    res.json({
      totalBlogs,
      totalLikes,
      mostLikedBlog: mostLiked ?? null,
    });
  });

  router.post('/bulk', userExtractor, (req: AuthenticatedRequest, res) => {
    const { ids } = req.body as { ids?: number[] };
    if (!Array.isArray(ids)) {
      res.status(400).json({ error: 'ids array required' });
      return;
    }
    for (const id of ids) {
      const blog = db.prepare('SELECT userId FROM blogs WHERE id = ?').get(Number(id)) as { userId: number } | undefined;
      if (blog && (blog.userId === req.user!.id || req.user!.role === 'admin')) {
        db.prepare('DELETE FROM blogs WHERE id = ?').run(Number(id));
      }
    }
    res.status(204).end();
  });

  router.get('/:id/comments', (req, res) => {
    const id = Number(req.params.id);
    const comments = db.prepare('SELECT id, blogId, content, createdAt FROM comments WHERE blogId = ?').all(id);
    res.json(comments);
  });

  router.post('/:id/comments', (req, res) => {
    const id = Number(req.params.id);
    const { content } = req.body as { content?: string };
    if (!content) {
      res.status(400).json({ error: 'content is required' });
      return;
    }
    const blog = db.prepare('SELECT id FROM blogs WHERE id = ?').get(id);
    if (!blog) {
      res.status(404).json({ error: 'blog not found' });
      return;
    }
    const result = db.prepare('INSERT INTO comments (blogId, content, createdAt) VALUES (?, ?, ?)').run(id, content, new Date().toISOString());
    const created = db.prepare('SELECT id, blogId, content, createdAt FROM comments WHERE id = ?').get(Number(result.lastInsertRowid));
    res.status(201).json(created);
  });

  router.get('/', (req, res) => {
    const tag = req.query.tag as string | undefined;
    type BlogListRow = BlogRow & {
      tags: string;
      username: string;
      userName: string;
      commentCount?: number;
    };
    let blogs: BlogListRow[];
    if (tag) {
      blogs = db
        .prepare(
          `SELECT b.id, b.title, b.author, b.url, b.likes, b.userId, b.tags, u.username, u.name as userName
           FROM blogs b
           JOIN users u ON b.userId = u.id
           WHERE b.tags LIKE ?
           ORDER BY b.likes DESC, b.id ASC`,
        )
        .all(`%${tag}%`) as unknown as BlogListRow[];
    } else {
      blogs = db
        .prepare(
          `SELECT b.id, b.title, b.author, b.url, b.likes, b.userId, b.tags, u.username, u.name as userName
           FROM blogs b
           JOIN users u ON b.userId = u.id
           ORDER BY b.likes DESC, b.id ASC`,
        )
        .all() as unknown as BlogListRow[];
    }
    for (const blog of blogs) {
      const commentRow = db
        .prepare('SELECT COUNT(*) as count FROM comments WHERE blogId = ?')
        .get(blog.id) as { count: number };
      blog.commentCount = commentRow.count;
    }
    res.json(blogs);
  });

  router.post('/', userExtractor, (req: AuthenticatedRequest, res) => {
    const { title, author, url, likes } = req.body as {
      title?: string;
      author?: string;
      url?: string;
      likes?: number;
    };

    if (!title || !url) {
      res.status(400).json({ error: 'title and url are required' });
      return;
    }

    const result = db
      .prepare('INSERT INTO blogs (title, author, url, likes, userId, tags) VALUES (?, ?, ?, ?, ?, ?)')
      .run(title, author ?? 'Unknown', url, likes ?? 0, req.user!.id, req.body.tags ?? '');

    const created = db
      .prepare(
        `SELECT b.id, b.title, b.author, b.url, b.likes, b.userId, b.tags, u.username, u.name as userName
         FROM blogs b
         JOIN users u ON b.userId = u.id
         WHERE b.id = ?`,
      )
      .get(Number(result.lastInsertRowid));

    res.status(201).json(created);
  });

  router.put('/:id', (req, res) => {
    const id = Number(req.params.id);
    const { likes } = req.body as { likes?: number };
    if (typeof likes !== 'number' || Number.isNaN(likes)) {
      res.status(400).json({ error: 'likes must be a number' });
      return;
    }

    const existing = db.prepare('SELECT id FROM blogs WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'blog not found' });
      return;
    }

    db.prepare('UPDATE blogs SET likes = ? WHERE id = ?').run(likes, id);
    const updated = db
      .prepare('SELECT id, title, author, url, likes, userId FROM blogs WHERE id = ?')
      .get(id);
    res.json(updated);
  });

  router.delete('/:id', userExtractor, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const blog = db.prepare('SELECT id, userId FROM blogs WHERE id = ?').get(id) as
      | Pick<BlogRow, 'id' | 'userId'>
      | undefined;

    if (!blog) {
      res.status(404).json({ error: 'blog not found' });
      return;
    }

    if (blog.userId !== req.user!.id) {
      res.status(403).json({ error: 'only the creator can delete a blog' });
      return;
    }

    db.prepare('DELETE FROM blogs WHERE id = ?').run(id);
    res.status(204).end();
  });

  return router;
}
