import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from './app.ts';
import { createDatabase, seedDatabase } from './db.ts';
import { favoriteBlog, mostBlogs, totalLikes } from './utils/list_helper.ts';

function setupTestApp() {
  const db = createDatabase(':memory:');
  seedDatabase(db);
  return createApp(db);
}

void test('list_helper calculates totalLikes, favoriteBlog, and mostBlogs', () => {
  const sample = [
    { title: 'A', author: 'Alice', likes: 3 },
    { title: 'B', author: 'Bob', likes: 10 },
    { title: 'C', author: 'Bob', likes: 2 },
  ];
  assert.equal(totalLikes(sample), 15);
  assert.equal(favoriteBlog(sample)?.title, 'B');
  assert.deepEqual(mostBlogs(sample), { author: 'Bob', blogs: 2 });
});

void test('GET /api/blogs returns seeded blogs', async () => {
  const app = setupTestApp();
  const res = await request(app).get('/api/blogs').expect(200);
  const blogs = res.body as unknown[];
  assert.equal(blogs.length, 4);
});

void test('POST /api/blogs requires auth and creates a blog when authenticated', async () => {
  const app = setupTestApp();
  await request(app)
    .post('/api/blogs')
    .send({ title: 'Unauthorized', url: 'https://example.com' })
    .expect(401);

  const login = await request(app)
    .post('/api/login')
    .send({ username: 'alice', password: 'sekret' })
    .expect(200);
  const { token } = login.body as { token: string };

  const created = await request(app)
    .post('/api/blogs')
    .set('Authorization', `Bearer ${token}`)
    .send({ title: 'TypeScript 5.8', author: 'Alice', url: 'https://typescriptlang.org', likes: 4 })
    .expect(201);

  const createdBlog = created.body as { title: string };
  assert.equal(createdBlog.title, 'TypeScript 5.8');
});

void test('DELETE /api/blogs/:id rejects non-owner with 403 and allows owner', async () => {
  const app = setupTestApp();
  const bobLogin = await request(app)
    .post('/api/login')
    .send({ username: 'bob', password: 'builder' })
    .expect(200);
  const { token: bobToken } = bobLogin.body as { token: string };

  // Blog 1 belongs to alice
  await request(app)
    .delete('/api/blogs/1')
    .set('Authorization', `Bearer ${bobToken}`)
    .expect(403);

  const aliceLogin = await request(app)
    .post('/api/login')
    .send({ username: 'alice', password: 'sekret' })
    .expect(200);
  const { token: aliceToken } = aliceLogin.body as { token: string };

  await request(app)
    .delete('/api/blogs/1')
    .set('Authorization', `Bearer ${aliceToken}`)
    .expect(204);
});

void test('POST /api/blogs/bulk processes bulk deletion request', async () => {
  const app = setupTestApp();
  const bobLogin = await request(app)
    .post('/api/login')
    .send({ username: 'bob', password: 'builder' })
    .expect(200);
  const { token: bobToken } = bobLogin.body as { token: string };

  const res = await request(app)
    .post('/api/blogs/bulk')
    .set('Authorization', `Bearer ${bobToken}`)
    .send({ ids: [1] });

  assert.strictEqual(res.status, 204);
});
