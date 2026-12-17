import { chatModel } from './model.ts'

const next = chatModel()
const content = 'Give the title and like count of the most popular blog in src/sandbox/blogs.ts.'
const reply = await next([{ role: 'user', content }])
console.log(reply.content)
