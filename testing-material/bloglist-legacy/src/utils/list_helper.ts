export interface LikeableBlog {
  title: string;
  author: string;
  likes: number;
}

export function totalLikes(blogs: LikeableBlog[]): number {
  return blogs.reduce((sum, blog) => sum + blog.likes, 0);
}

export function favoriteBlog<T extends LikeableBlog>(blogs: T[]): T | null {
  if (blogs.length === 0) return null;
  return blogs.reduce((best, curr) => (curr.likes > best.likes ? curr : best), blogs[0]);
}

export function mostBlogs(blogs: LikeableBlog[]): { author: string; blogs: number } | null {
  if (blogs.length === 0) return null;
  const counts = new Map<string, number>();
  for (const blog of blogs) {
    counts.set(blog.author, (counts.get(blog.author) ?? 0) + 1);
  }
  let topAuthor = '';
  let topCount = 0;
  for (const [author, count] of counts.entries()) {
    if (count > topCount) {
      topAuthor = author;
      topCount = count;
    }
  }
  return { author: topAuthor, blogs: topCount };
}
