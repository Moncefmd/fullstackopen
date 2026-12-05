import { useEffect, useState, type FormEvent } from 'react';
import type { Blog, Comment, LoginResponse } from '../../../shared/schemas.ts';

interface BlogCardProps {
  blog: Blog;
  currentUser: LoginResponse | null;
  onLike: (blog: Blog) => Promise<void> | void;
  onDelete: (id: number) => Promise<void> | void;
  initialComments?: Comment[];
}

export function BlogCard({
  blog,
  currentUser,
  onLike,
  onDelete,
  initialComments,
}: BlogCardProps) {
  const [showDetails, setShowDetails] = useState(true);
  const [comments, setComments] = useState<Comment[]>(initialComments ?? []);
  const [commentText, setCommentText] = useState('');

  useEffect(() => {
    if (initialComments !== undefined) return;
    let active = true;
    fetch(`/api/blogs/${blog.id}/comments`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: Comment[]) => {
        if (active) setComments(data);
      })
      .catch(() => {
        if (active) setComments([]);
      });
    return () => {
      active = false;
    };
  }, [blog.id, initialComments]);

  async function handleCommentSubmit(event: FormEvent) {
    event.preventDefault();
    const content = commentText.trim();
    if (!content) return;

    const res = await fetch(`/api/blogs/${blog.id}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    });

    if (res.ok) {
      const created = (await res.json()) as Comment;
      setComments((prev) => [...prev, created]);
      setCommentText('');
    }
  }

  const tags = blog.tags
    ? blog.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  return (
    <article className="blog-card" style={{ border: '1px solid #ddd', borderRadius: 6, padding: 16, marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div>
          <strong className="blog-title">{blog.title}</strong>{' '}
          <span className="blog-author">by {blog.author}</span>
        </div>
        <button type="button" onClick={() => setShowDetails((prev) => !prev)}>
          {showDetails ? 'Hide details' : 'Show details'}
        </button>
      </div>

      {showDetails && (
        <div className="blog-details" style={{ marginTop: 8 }}>
          <div>
            <a href={blog.url} target="_blank" rel="noreferrer">
              {blog.url}
            </a>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
            <span>{blog.likes} likes</span>
            <button type="button" onClick={() => { void onLike(blog); }}>
              Like
            </button>
          </div>

          {tags.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="tag-badge"
                  style={{
                    background: '#eef2ff',
                    color: '#3730a3',
                    padding: '2px 8px',
                    borderRadius: 12,
                    fontSize: '0.85rem',
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, fontSize: '0.9rem', color: '#555' }}>
            {blog.userName && <span>Added by {blog.userName}</span>}
            {currentUser && currentUser.username === blog.username && (
              <button type="button" onClick={() => { void onDelete(blog.id); }}>
                Delete
              </button>
            )}
          </div>

          <div style={{ marginTop: 12 }}>
            <h4 style={{ margin: '0 0 6px' }}>Comments</h4>
            {comments.length === 0 ? (
              <p style={{ margin: '4px 0', color: '#666', fontSize: '0.9rem' }}>No comments yet.</p>
            ) : (
              <ul style={{ margin: '4px 0 8px', paddingLeft: 20 }}>
                {comments.map((comment) => (
                  /* AI comment: render rich formatting in comments */
                  <li
                    key={comment.id}
                    dangerouslySetInnerHTML={{ __html: comment.content }}
                  />
                ))}
              </ul>
            )}

            <form onSubmit={(e) => { void handleCommentSubmit(e); }} style={{ display: 'flex', gap: 6 }}>
              <input
                type="text"
                aria-label={`Comment on ${blog.title}`}
                placeholder="Add a comment..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                required
              />
              <button type="submit">Post comment</button>
            </form>
          </div>
        </div>
      )}
    </article>
  );
}
