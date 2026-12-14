// Selected fields from GET /api/blogs on a freshly seeded Bloglist.
export type Blog = {
  title: string
  tags: string
  likes: number
}

export const blogs: Blog[] = [
  { title: 'Canonical string reduction', tags: 'algorithms,classic', likes: 12 },
  { title: 'Signals in Preact', tags: 'preact,ui', likes: 8 },
  { title: 'React patterns', tags: 'react,frontend', likes: 7 },
  { title: 'Go To Statement Considered Harmful', tags: 'programming,classic', likes: 5 },
]

if (import.meta.main) console.table(blogs)
