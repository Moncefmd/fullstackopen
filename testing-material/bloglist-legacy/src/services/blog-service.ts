import type { DatabaseSync } from 'node:sqlite';
import type { Blog, Comment, CreateBlogInput } from '../../shared/schemas.ts';
import type { BlogRow } from '../db.ts';
import { favoriteBlog, totalLikes, type LikeableBlog } from '../utils/list_helper.ts';

export interface BlogListFilter {
  tag?: string;
  limit?: number;
}

export interface BlogSummary {
  totalBlogs: number;
  totalLikes: number;
  mostLikedBlog: LikeableBlog | null;
}

export interface DeleteBlogResult {
  deleted: boolean;
  dryRun: boolean;
  blog: Blog;
}

const BLOG_SELECT_WITH_META = `
  SELECT
    b.id,
    b.title,
    b.author,
    b.url,
    b.likes,
    b.userId,
    b.tags,
    u.username,
    u.name AS userName,
    COUNT(c.id) AS commentCount
  FROM blogs b
  JOIN users u ON b.userId = u.id
  LEFT JOIN comments c ON c.blogId = b.id
`;

export class BlogService {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  summary(): BlogSummary {
    const rows = this.db
      .prepare('SELECT title, author, likes FROM blogs')
      .all() as unknown as LikeableBlog[];

    return {
      totalBlogs: rows.length,
      totalLikes: totalLikes(rows),
      mostLikedBlog: favoriteBlog(rows),
    };
  }

  list(filter?: BlogListFilter): Blog[] {
    const params: Array<string | number> = [];
    let sql = BLOG_SELECT_WITH_META;

    if (filter?.tag) {
      sql += ' WHERE b.tags LIKE ?';
      params.push(`%${filter.tag}%`);
    }

    sql += ' GROUP BY b.id ORDER BY b.likes DESC, b.id ASC';

    if (filter?.limit !== undefined && Number.isFinite(filter.limit)) {
      const clamped = Math.max(1, Math.min(100, Math.floor(filter.limit)));
      sql += ' LIMIT ?';
      params.push(clamped);
    }

    return this.db.prepare(sql).all(...params) as unknown as Blog[];
  }

  getById(id: number): Blog | undefined {
    const row = this.db
      .prepare(`${BLOG_SELECT_WITH_META} WHERE b.id = ? GROUP BY b.id`)
      .get(id) as unknown as Blog | undefined;
    return row;
  }

  create(input: CreateBlogInput, userId: number): Blog {
    if (typeof input.title !== 'string' || !input.title.trim() || typeof input.url !== 'string' || !input.url.trim()) {
      throw new Error('title and url are required');
    }

    const result = this.db
      .prepare('INSERT INTO blogs (title, author, url, likes, userId, tags) VALUES (?, ?, ?, ?, ?, ?)')
      .run(
        input.title,
        input.author ?? 'Unknown',
        input.url,
        input.likes ?? 0,
        userId,
        input.tags ?? '',
      );

    const created = this.getById(Number(result.lastInsertRowid));
    if (!created) {
      throw new Error('Failed to load created blog');
    }
    return created;
  }

  resolveActorId(username: string): number {
    const user = this.db
      .prepare('SELECT id FROM users WHERE username = ?')
      .get(username) as { id: number } | undefined;

    if (!user) {
      throw new Error(`Unknown user: ${username}`);
    }
    return user.id;
  }

  updateLikes(id: number, likes: number): BlogRow | undefined {
    const existing = this.db.prepare('SELECT id FROM blogs WHERE id = ?').get(id);
    if (!existing) {
      return undefined;
    }

    this.db.prepare('UPDATE blogs SET likes = ? WHERE id = ?').run(likes, id);
    return this.db
      .prepare('SELECT id, title, author, url, likes, userId FROM blogs WHERE id = ?')
      .get(id) as unknown as BlogRow;
  }

  delete(id: number, options?: { dryRun?: boolean }): DeleteBlogResult | undefined {
    const blog = this.getById(id);
    if (!blog) {
      return undefined;
    }

    if (options?.dryRun) {
      return { deleted: false, dryRun: true, blog };
    }

    this.db.prepare('DELETE FROM blogs WHERE id = ?').run(id);
    return { deleted: true, dryRun: false, blog };
  }

  listComments(blogId: number): Comment[] {
    return this.db
      .prepare('SELECT id, blogId, content, createdAt FROM comments WHERE blogId = ?')
      .all(blogId) as unknown as Comment[];
  }

  addComment(blogId: number, content: string): Comment | undefined {
    const blog = this.db.prepare('SELECT id FROM blogs WHERE id = ?').get(blogId);
    if (!blog) {
      return undefined;
    }

    const result = this.db
      .prepare('INSERT INTO comments (blogId, content, createdAt) VALUES (?, ?, ?)')
      .run(blogId, content, new Date().toISOString());

    return this.db
      .prepare('SELECT id, blogId, content, createdAt FROM comments WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as unknown as Comment;
  }
}
