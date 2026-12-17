const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const pool = require('../db');
const service = require('../services/mediaInteractionService');
const router = require('../routes/mediaInteractionRoutes');

test('ratings query is scoped to the user and all media ratings', async t => {
  const rows = [1, 2, 3, 4, 5].map(rating => ({ id: rating, title: 'Example', rating }));
  const query = t.mock.method(pool, 'query', async () => ({ rows }));
  assert.deepEqual(await service.listRatings(42), rows);
  const [sql, params] = query.mock.calls[0].arguments;
  assert.deepEqual(params, [42]);
  assert.match(sql, /umi\.user_id = \$1/);
  assert.match(sql, /interaction_type = 'rated'/);
  assert.match(sql, /rating BETWEEN 1 AND 5/);
  assert.match(sql, /m\.media_type/);
  assert.doesNotMatch(sql, /media_type\s*=/);
  await assert.rejects(service.listRatings(0), /Invalid user ID/);
});

test('ratings endpoint requires authentication and ignores supplied user IDs', async t => {
  const secret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'profile-test-secret-at-least-32-characters';
  t.after(() => { if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret; });
  const list = t.mock.method(service, 'listRatings', async () => []);
  const app = express();
  app.use('/api/media-interactions', router);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/media-interactions/ratings?userId=99`;
  assert.equal((await fetch(url)).status, 401);
  assert.equal(list.mock.callCount(), 0);
  const token = jwt.sign({ userId: 42 }, process.env.JWT_SECRET, { algorithm: 'HS256' });
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, ratings: [] });
  assert.deepEqual(list.mock.calls[0].arguments, [42]);
});
