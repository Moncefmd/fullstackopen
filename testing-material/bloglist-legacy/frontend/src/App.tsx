import { useEffect, useState, type FormEvent } from 'react';
import type { Blog, LoginResponse } from '../../shared/schemas.ts';
import { BlogCard } from './components/BlogCard.tsx';

const STORAGE_KEY = 'bloglistUser';

export default function App() {
  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [user, setUser] = useState<LoginResponse | null>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return null;
    try {
      return JSON.parse(saved) as LoginResponse;
    } catch {
      return null;
    }
  });
  const [tagFilter, setTagFilter] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [url, setUrl] = useState('');
  const [tags, setTags] = useState('');

  useEffect(() => {
    let active = true;
    const query = tagFilter.trim()
      ? `/api/blogs?tag=${encodeURIComponent(tagFilter.trim())}`
      : '/api/blogs';

    fetch(query)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: Blog[]) => {
        if (active) setBlogs(data);
      })
      .catch(() => {
        if (active) setErrorMessage('Failed to load blogs');
      });

    return () => {
      active = false;
    };
  }, [tagFilter]);

  async function handleLogin(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });

    if (!res.ok) {
      setErrorMessage('Invalid username or password');
      return;
    }

    const loggedUser = (await res.json()) as LoginResponse;
    setUser(loggedUser);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(loggedUser));
    setUsername('');
    setPassword('');
  }

  function handleLogout() {
    setUser(null);
    localStorage.removeItem(STORAGE_KEY);
  }

  async function handleCreateBlog(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    setErrorMessage(null);

    const res = await fetch('/api/blogs', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user.token}`,
      },
      body: JSON.stringify({ title, author, url, tags }),
    });

    if (!res.ok) {
      setErrorMessage('Failed to create blog');
      return;
    }

    const created = (await res.json()) as Blog;
    setBlogs((prev) => [...prev, created]);
    setTitle('');
    setAuthor('');
    setUrl('');
    setTags('');
  }

  async function handleLike(blog: Blog) {
    const res = await fetch(`/api/blogs/${blog.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ likes: blog.likes + 1 }),
    });
    if (!res.ok) return;

    const updated = (await res.json()) as Blog;
    setBlogs((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  }

  async function handleDelete(id: number) {
    if (!user) return;
    const res = await fetch(`/api/blogs/${id}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${user.token}`,
      },
    });
    if (res.ok) {
      setBlogs((prev) => prev.filter((b) => b.id !== id));
    }
  }

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 760, margin: '2rem auto', padding: '0 1rem' }}>
      <h1>Bloglist</h1>

      {errorMessage && (
        <p role="alert" style={{ color: '#b91c1c', background: '#fef2f2', padding: 8, borderRadius: 4 }}>
          {errorMessage}
        </p>
      )}

      {!user ? (
        <section style={{ marginBottom: 24, padding: 16, border: '1px solid #e5e7eb', borderRadius: 6 }}>
          <h2>Log in</h2>
          <form onSubmit={(e) => { void handleLogin(e); }} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="text"
              name="username"
              aria-label="Username"
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
            <input
              type="password"
              name="password"
              aria-label="Password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button type="submit">Log in</button>
          </form>
        </section>
      ) : (
        <section style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <span>
              Logged in as <strong>{user.name}</strong> ({user.username})
            </span>
            <button type="button" onClick={handleLogout}>
              Log out
            </button>
          </div>

          <form
            onSubmit={(e) => { void handleCreateBlog(e); }}
            style={{
              display: 'grid',
              gap: 8,
              padding: 16,
              border: '1px solid #e5e7eb',
              borderRadius: 6,
            }}
          >
            <h2 style={{ margin: 0 }}>Create new blog</h2>
            <input
              type="text"
              name="title"
              aria-label="Title"
              placeholder="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <input
              type="text"
              name="author"
              aria-label="Author"
              placeholder="Author"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
            />
            <input
              type="url"
              name="url"
              aria-label="URL"
              placeholder="https://example.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              required
            />
            <input
              type="text"
              name="tags"
              aria-label="Tags"
              placeholder="Tags (comma-separated, e.g. react,frontend)"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
            />
            <div>
              <button type="submit">Create blog</button>
            </div>
          </form>
        </section>
      )}

      <section style={{ marginBottom: 16 }}>
        <label htmlFor="tag-filter" style={{ marginRight: 8 }}>
          Filter by tag:
        </label>
        <input
          id="tag-filter"
          type="text"
          placeholder="e.g. react"
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
        />
      </section>

      <section aria-label="Blogs">
        {blogs.map((blog) => (
          <BlogCard
            key={blog.id}
            blog={blog}
            currentUser={user}
            onLike={handleLike}
            onDelete={handleDelete}
          />
        ))}
      </section>
    </main>
  );
}
