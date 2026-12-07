import { z } from 'zod';

export const BlogSchema = z.object({
  id: z.number(),
  title: z.string(),
  author: z.string(),
  url: z.string(),
  likes: z.number(),
  userId: z.number(),
  tags: z.string(),
  username: z.string().optional(),
  userName: z.string().optional(),
  commentCount: z.number().optional(),
});

export const CreateBlogInputSchema = z.object({
  title: z.string().min(1),
  author: z.string().optional(),
  url: z.string().min(1),
  likes: z.number().int().nonnegative().optional(),
  tags: z.string().optional(),
});

export const CommentSchema = z.object({
  id: z.number(),
  blogId: z.number(),
  content: z.string(),
  createdAt: z.string(),
});

export const LoginResponseSchema = z.object({
  token: z.string(),
  username: z.string(),
  name: z.string(),
  role: z.string(),
});

export type Blog = z.infer<typeof BlogSchema>;
export type CreateBlogInput = z.infer<typeof CreateBlogInputSchema>;
export type Comment = z.infer<typeof CommentSchema>;
export type LoginResponse = z.infer<typeof LoginResponseSchema>;
