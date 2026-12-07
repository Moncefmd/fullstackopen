import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Blog } from '../../shared/schemas.ts';
import App from './App.tsx';
import { BlogCard } from './components/BlogCard.tsx';

const sampleBlogs: Blog[] = [
  {
    id: 1,
    title: 'React patterns',
    author: 'Michael Chan',
    url: 'https://reactpatterns.com/',
    likes: 7,
    userId: 1,
    tags: 'react,frontend',
    username: 'alice',
    userName: 'Alice Ada',
  },
  {
    id: 2,
    title: 'Signals in Preact',
    author: 'Jason Miller',
    url: 'https://preactjs.com/guide/v10/signals/',
    likes: 8,
    userId: 2,
    tags: 'preact,ui',
    username: 'bob',
    userName: 'Bob Builder',
  },
];

describe('Bloglist frontend', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders blogs fetched from the API', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        if (url.includes('/comments')) {
          return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
        }
        return Promise.resolve(new Response(JSON.stringify(sampleBlogs), { status: 200 }));
      }),
    );

    render(<App />);

    expect(await screen.findByText('React patterns')).toBeInTheDocument();
    expect(screen.getByText('Signals in Preact')).toBeInTheDocument();
    expect(screen.getByText('react')).toBeInTheDocument();
  });

  it('toggles blog details visibility when clicking Hide/Show details', async () => {
    const user = userEvent.setup();
    render(
      <BlogCard
        blog={sampleBlogs[0]}
        currentUser={null}
        onLike={vi.fn()}
        onDelete={vi.fn()}
        initialComments={[]}
      />,
    );

    expect(screen.getByText('https://reactpatterns.com/')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Hide details' }));
    expect(screen.queryByText('https://reactpatterns.com/')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show details' }));
    expect(screen.getByText('https://reactpatterns.com/')).toBeInTheDocument();
  });
});
