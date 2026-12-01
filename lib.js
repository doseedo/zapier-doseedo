'use strict';

const { createHash } = require('crypto');

// Shared pieces of the doseedo Zapier app: the API base, the error envelope, the job helpers.
const API = 'https://api.doseedo.com';
const TERMINAL = ['succeeded', 'failed', 'canceled'];

const isApi = (url) => {
  try {
    return new URL(url).origin === API;
  } catch {
    return false;
  }
};

// The key goes ONLY to the doseedo API: result links and uploads are pre-signed and take no credential.
const addApiKey = (request, z, bundle) => {
  if (isApi(request.url) && bundle.authData && bundle.authData.api_key) {
    request.headers = request.headers || {};
    request.headers['X-API-Key'] = bundle.authData.api_key;
    request.headers.Accept = request.headers.Accept || 'application/json';
    // doseedo's own 429s say which they are: a rate limit (retry later) or credits_exhausted (never retried).
    request.throwForThrottlingEarly = false;
  }
  return request;
};

const nextText = (next) => {
  if (!next) return '';
  if (typeof next === 'string') return next;
  return [next.message, next.url].filter(Boolean).join(' ');
};

// doseedo's error envelope {error: {type, code, message, retryable, next?, request_id}} → a Zapier error in its words.
const handleErrors = (response, z) => {
  if (!isApi(response.request.url) || response.status < 400) return response;
  let env = {};
  try {
    env = (response.data || JSON.parse(response.content || '{}')).error || {};
  } catch {
    env = {};
  }
  const message = [env.message || `doseedo answered HTTP ${response.status}`, nextText(env.next), env.request_id ? `(request_id ${env.request_id})` : '']
    .filter(Boolean)
    .join(' ');
  if (response.status === 401) throw new z.errors.Error(`${message} Check your doseedo API key.`, 'AuthenticationError', 401);
  if (response.status === 429 && env.type !== 'insufficient_credits') {
    const after = Number(response.getHeader('retry-after')) || 30;
    throw new z.errors.ThrottledError(message, after);
  }
  throw new z.errors.Error(message, env.code || env.type || 'doseedo_error', response.status);
};

// The main file of a finished job: its first take, else output.files[0] / scored_video / file / mix_url, else the first artifact.
const mainUrl = (job) => {
  const o = (job && job.output) || {};
  if (Array.isArray(o.takes) && o.takes.length) {
    const t = o.takes[0];
    const u = typeof t === 'string' ? t : t && t.url;
    if (u) return u;
  }
  if (Array.isArray(o.files) && typeof o.files[0] === 'string') return o.files[0];
  for (const k of ['scored_video', 'file', 'url', 'mix_url', 'score']) if (typeof o[k] === 'string') return o[k];
  const a = Array.isArray(job && job.artifacts) ? job.artifacts[0] : null;
  return a && typeof a.url === 'string' ? a.url : null;
};

// A job's Idempotency-Key: yours, else one drawn from the Zap and the job's input, so a Zapier replay of the same
// step (same Zap, same input) within 24 h returns the job it already started instead of starting (and charging) a second.
const idempotencyKey = (bundle, kind, input) => {
  const given = bundle.inputData && bundle.inputData.idempotency_key;
  if (given) return String(given);
  const zap = (bundle.meta && bundle.meta.zap && bundle.meta.zap.id) || 'zap';
  const digest = createHash('sha256').update(JSON.stringify([zap, kind, input])).digest('hex').slice(0, 32);
  return `zapier-${digest}`;
};

// What a Zap reads: the job as the API returns it, plus its main file as a link and as a file the next step can upload.
const present = (z, job, hydrators) => {
  const url = mainUrl(job);
  const out = { ...job, main_url: url };
  if (url && hydrators) out.main_file = z.dehydrateFile(hydrators.downloadFile, { url });
  if (job.status === 'failed' && job.error) out.error_message = job.error.message;
  return out;
};

const readJob = async (z, id) => {
  const r = await z.request({ url: `${API}/api/jobs/${encodeURIComponent(id)}` });
  return r.data;
};

const isSyncKind = async (z, kind) => {
  try {
    const r = await z.request({ url: `${API}/api/jobs/kinds/${encodeURIComponent(kind)}` });
    return Boolean(r.data && r.data.sync);
  } catch {
    return false;
  }
};

/**
 * Submit a job. When the Zap should wait and the kind runs in the background, the job is given Zapier's
 * callback URL as its webhook and the Zap pauses until doseedo POSTs the finished job (performResume).
 */
const submit = async (z, bundle, kind, input) => {
  const wait = bundle.inputData.wait !== false && bundle.inputData.wait !== 'false';
  const body = { kind, input };
  const callback = wait && !(await isSyncKind(z, kind)) ? z.generateCallbackUrl() : null;
  if (callback) body.webhook = { url: callback };
  if (bundle.inputData.metadata && typeof bundle.inputData.metadata === 'object') body.metadata = bundle.inputData.metadata;
  const r = await z.request({
    url: `${API}/api/jobs`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey(bundle, kind, input) },
    body,
  });
  return r.data;
};

// doseedo's webhook {type, data: job} → the job read back with the key (it must be this account's, and fresh links).
const resume = async (z, bundle, hydrators) => {
  const delivered = (bundle.cleanedRequest && bundle.cleanedRequest.data) || {};
  const id = delivered.id || (bundle.outputData && bundle.outputData.id);
  const job = await readJob(z, id);
  if (job.status === 'failed' || job.status === 'canceled') {
    const e = job.error || {};
    throw new z.errors.Error(`doseedo job ${job.id} ${job.status}: ${e.message || ''} ${nextText(e.next)}`.trim(), e.code || job.status, 400);
  }
  return present(z, job, hydrators);
};

const finishNow = (z, job, hydrators) => {
  if (job.status === 'failed') {
    const e = job.error || {};
    throw new z.errors.Error(`doseedo job ${job.id} failed: ${e.message || ''} ${nextText(e.next)}`.trim(), e.code || 'job_failed', 400);
  }
  return present(z, job, hydrators);
};

const parseJson = (z, value, field) => {
  if (value === undefined || value === null || value === '') return {};
  if (typeof value === 'object') return value;
  try {
    const v = JSON.parse(value);
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch {
    // fall through
  }
  throw new z.errors.Error(`${field} must be a JSON object`, 'invalid_input', 400);
};

const drop = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

const WAIT_FIELD = {
  key: 'wait',
  label: 'Wait for the Result',
  type: 'boolean',
  default: 'true',
  helpText: 'Yes: the Zap pauses until doseedo finishes and the next steps get the result. No: the next steps get the submitted job at once.',
};
const IDEMPOTENCY_FIELD = {
  key: 'idempotency_key',
  label: 'Idempotency Key',
  required: false,
  helpText: 'Optional. The same key and input return the same job (charged once) for 24 h. Default: drawn from this Zap and the input, so the same input in this Zap within 24 h is one job.',
};

const JOB_OUTPUT_FIELDS = [
  { key: 'id', label: 'Job ID' },
  { key: 'kind', label: 'Kind' },
  { key: 'status', label: 'Status' },
  { key: 'main_url', label: 'Result File URL (pre-signed, 24 h)' },
  { key: 'main_file', label: 'Result File', type: 'file' },
];

module.exports = {
  API,
  TERMINAL,
  addApiKey,
  handleErrors,
  mainUrl,
  present,
  readJob,
  submit,
  idempotencyKey,
  resume,
  finishNow,
  parseJson,
  drop,
  WAIT_FIELD,
  IDEMPOTENCY_FIELD,
  JOB_OUTPUT_FIELDS,
};
