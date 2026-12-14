// Copy this file to bloglist-legacy/src and start the development backend.
import { BlogSchema } from '../shared/schemas.ts'

const response = await fetch('http://localhost:3003/api/blogs?tag=classic&limit=1')
if (!response.ok) throw new Error(`Bloglist returned HTTP ${response.status}`)

const [blog] = BlogSchema.array().parse(await response.json())
if (blog) {
  console.log(`${blog.title} by ${blog.author}\n${blog.url}`)
} else {
  console.log('No reading suggestion this week.')
}
