'use strict';

// The doseedo Zapier app against a fake doseedo API (nock) — offline, no Zapier account.
const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const nock = require('nock').default ?? require('nock');
const zapier = require('zapier-platform-core');

const App = require('../index');
const appTester = zapier.createAppTester(App);
const API = 'https://api.doseedo.com';
const FILE = (n) => `${API}/api/files/p.sig/${n}`;
const authData = { api_key: 'dsk_test_key' };
const job = (o = {}) => ({ object: 'job', id: 'job_01abc', kind: 'score_video', status: 'queued', output: null, artifacts: [], error: null, ...o });

beforeEach(() => {
  nock.disableNetConnect();
});
afterEach(() => {
  nock.cleanAll();
  nock.enableNetConnect();
});

test('the app definition passes Zapier\'s schema', async () => {
  const handler = require('zapier-platform-core/src/tools/create-lambda-handler')(App);
  const { results } = await handler({ command: 'validate' });
  assert.deepEqual(results, []);
});

test('authentication: the key goes in X-API-Key, tested against GET /api/jobs', async () => {
  const api = nock(API, { reqheaders: { 'x-api-key': 'dsk_test_key' } }).get('/api/jobs').query({ limit: 1 }).reply(200, { object: 'list', data: [] });
  await appTester(App.authentication.test, { authData });
  assert.ok(api.isDone());
});

test('a bad key surfaces doseedo\'s words as an authentication error', async () => {
  nock(API).get('/api/jobs').query(true).reply(401, { error: { type: 'authentication', code: 'invalid_api_key', message: 'That API key is not valid.', request_id: 'req_1' } });
  await assert.rejects(appTester(App.authentication.test, { authData }), (e) => /That API key is not valid\..*req_1.*Check your doseedo API key/.test(e.message));
});

test('Score a Video (wait): the job carries Zapier\'s callback as its webhook and an Idempotency-Key', async () => {
  let posted;
  const headers = {};
  nock(API).get('/api/jobs/kinds/score_video').reply(200, { kind: 'score_video', sync: false });
  nock(API)
    .post('/api/jobs', (b) => { posted = b; return true; })
    .matchHeader('x-api-key', (v) => { headers['x-api-key'] = v; return true; })
    .matchHeader('idempotency-key', (v) => { headers['idempotency-key'] = v; return true; })
    .reply(202, job());
  const out = await appTester(App.creates.score_video.operation.perform, {
    authData,
    inputData: { video: 'https://cdn.example/ad.mp4', direction: 'warm', style: 'orchestral', coverage: 'sparse', loudness: '-18', max_credits: '900', duration_seconds: '45', marks: '[{"seconds": 12.5, "note": "door slam"}]', more: '{"future_field": true}' },
    meta: { zap: { id: 42 } },
  });
  assert.deepEqual(posted, {
    kind: 'score_video',
    input: { video_url: 'https://cdn.example/ad.mp4', direction: 'warm', style: 'orchestral', coverage: 'sparse', loudness: -18, max_credits: 900, duration_seconds: 45, marks: [{ seconds: 12.5, note: 'door slam' }], future_field: true },
    webhook: { url: 'https://auth-json-server.zapier-staging.com/echo' },
  });
  assert.equal(headers['x-api-key'], 'dsk_test_key');
  assert.match(headers['idempotency-key'], /^zapier-[0-9a-f]{32}$/);
  assert.equal(out.status, 'queued');
});

test('the same input in the same Zap gets the same Idempotency-Key (a replay is the same job)', async () => {
  const keys = [];
  for (let i = 0; i < 2; i++) {
    nock(API).get('/api/jobs/kinds/generate_sound').reply(200, { sync: false });
    nock(API).post('/api/jobs').matchHeader('idempotency-key', (v) => { keys.push(v); return true; }).reply(202, job({ kind: 'generate_sound' }));
    await appTester(App.creates.generate_sound.operation.perform, { authData, inputData: { prompt: 'door slam', kind: 'hit' }, meta: { zap: { id: 7 } } });
  }
  assert.equal(keys[0], keys[1]);
  nock(API).get('/api/jobs/kinds/generate_sound').reply(200, { sync: false });
  nock(API).post('/api/jobs').matchHeader('idempotency-key', (v) => { keys.push(v); return true; }).reply(202, job());
  await appTester(App.creates.generate_sound.operation.perform, { authData, inputData: { prompt: 'door slam', kind: 'hit', seed: 2 }, meta: { zap: { id: 7 } } });
  assert.notEqual(keys[2], keys[0], 'another seed is another job');
});

test('performResume: the delivered job is read back with the key; the result file is handed on', async () => {
  nock(API).get('/api/jobs/job_01abc').reply(200, job({ status: 'succeeded', output: { scored_video: FILE('ad_scored.mp4'), credits_spent: 120 } }));
  const out = await appTester(App.creates.score_video.operation.performResume, {
    authData,
    outputData: job(),
    cleanedRequest: { type: 'job.succeeded', data: job({ status: 'succeeded', output: { scored_video: 'https://forged.example/x.mp4' } }) },
  });
  assert.equal(out.main_url, FILE('ad_scored.mp4'), 'the read-back wins over what was posted');
  assert.equal(out.output.credits_spent, 120);
  assert.match(out.main_file, /^hydrate\|\|\|/);
});

test('performResume of a failed job fails the step with its reason and next action', async () => {
  nock(API).get('/api/jobs/job_01abc').reply(200, job({ status: 'failed', error: { code: 'bad_input', message: 'The video has no picture', next: 'Send an mp4 or mov' } }));
  await assert.rejects(
    appTester(App.creates.score_video.operation.performResume, { authData, cleanedRequest: { type: 'job.failed', data: { id: 'job_01abc' } } }),
    /job_01abc failed: The video has no picture Send an mp4 or mov/,
  );
});

test('Run a Job: a synchronous kind answers at once — no callback, no wait', async () => {
  let posted;
  nock(API).get('/api/jobs/kinds/beat_grid').reply(200, { kind: 'beat_grid', sync: true });
  nock(API).post('/api/jobs', (b) => { posted = b; return true; }).reply(200, job({ kind: 'beat_grid', status: 'succeeded', output: { bpm: 120 } }));
  const out = await appTester(App.creates.run_job.operation.perform, { authData, inputData: { kind: 'beat_grid', input: '{"audio_url": "https://a.example/x.wav"}' } });
  assert.deepEqual(posted, { kind: 'beat_grid', input: { audio_url: 'https://a.example/x.wav' } });
  assert.equal(out.output.bpm, 120);
});

test('Wait = No: submitted job back at once, no webhook', async () => {
  let posted;
  nock(API).post('/api/jobs', (b) => { posted = b; return true; }).reply(202, job({ kind: 'render_midi' }));
  const out = await appTester(App.creates.run_job.operation.perform, { authData, inputData: { kind: 'render_midi', input: '{"instrument": "cello"}', wait: false } });
  assert.equal(posted.webhook, undefined);
  assert.equal(out.status, 'queued');
});

test('credits_exhausted: doseedo\'s message and where to buy more', async () => {
  nock(API).get('/api/jobs/kinds/generate_sound').reply(200, { sync: false });
  nock(API).post('/api/jobs').reply(429, { error: { type: 'insufficient_credits', code: 'credits_exhausted', message: 'Out of credits until 2026-12-01.', next: { action: 'buy_credits', url: 'https://doseedo.com/settings/billing', message: 'Buy extra usage' } } });
  await assert.rejects(appTester(App.creates.generate_sound.operation.perform, { authData, inputData: { prompt: 'x' } }), (e) => {
    assert.match(e.message, /Out of credits until 2026-12-01\. Buy extra usage https:\/\/doseedo\.com\/settings\/billing/);
    assert.doesNotMatch(e.name, /Throttled/);
    return true;
  });
});

test('a bare rate limit is a ThrottledError (Zapier retries later)', async () => {
  nock(API).get('/api/jobs/kinds/generate_sound').reply(200, { sync: false });
  nock(API).post('/api/jobs').reply(429, { error: { type: 'rate_limited', code: 'rate_limited', message: 'Slow down' } }, { 'Retry-After': '12' });
  await assert.rejects(appTester(App.creates.generate_sound.operation.perform, { authData, inputData: { prompt: 'x' } }), (e) => e.name === 'ThrottledError' && /Slow down/.test(e.message));
});

test('Job Finished polls finished jobs of a kind', async () => {
  nock(API).get('/api/jobs').query({ limit: 50, status: 'succeeded', kind: 'score_video' })
    .reply(200, { object: 'list', data: [job({ id: 'job_2', status: 'succeeded', output: { scored_video: FILE('b.mp4') } }), job({ id: 'job_1', status: 'succeeded', output: { scored_video: FILE('a.mp4') } })] });
  const out = await appTester(App.triggers.job_finished.operation.perform, { authData, inputData: { kind: 'score_video', status: 'succeeded' } });
  assert.deepEqual(out.map((j) => [j.id, j.main_url]), [['job_2', FILE('b.mp4')], ['job_1', FILE('a.mp4')]]);
});

test('the Kind dropdown reads the live catalog', async () => {
  nock(API).get('/api/jobs/kinds').reply(200, { object: 'list', data: [{ kind: 'mix', title: 'Mix stems' }, { kind: 'beat_grid', title: 'Beat grid' }] });
  const out = await appTester(App.triggers.kind_list.operation.perform, { authData });
  assert.deepEqual(out.map((k) => k.id), ['mix', 'beat_grid']);
});

test('the key never leaves for a result link (pre-signed downloads take no credential)', async () => {
  const file = nock('https://r2.example', { badheaders: ['x-api-key'] }).get('/take.wav').reply(200, 'RIFF');
  await appTester(async (z) => {
    const r = await z.request({ url: 'https://r2.example/take.wav', raw: true });
    return { status: r.status };
  }, { authData });
  assert.ok(file.isDone());
});

test('Find a Job reads one job', async () => {
  nock(API).get('/api/jobs/job_9').reply(200, job({ id: 'job_9', status: 'running' }));
  const [out] = await appTester(App.searches.find_job.operation.perform, { authData, inputData: { id: ' job_9 ' } });
  assert.equal(out.status, 'running');
});
