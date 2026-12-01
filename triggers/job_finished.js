'use strict';

const { API, present, JOB_OUTPUT_FIELDS } = require('../lib');
const hydrators = require('../hydrators');

// Polls the account's jobs: each one that ends (as chosen) triggers once (Zapier dedupes on the job id).
// doseedo delivers a job's webhook to the URL the job names, so a Zap that started the job itself should use
// "Wait for the Result" on the action instead; this trigger catches jobs started anywhere (the API, the MCP, n8n…).
const perform = async (z, bundle) => {
  const params = { limit: 50, status: bundle.inputData.status || 'succeeded' };
  if (bundle.inputData.kind) params.kind = bundle.inputData.kind;
  const r = await z.request({ url: `${API}/api/jobs`, params });
  return (r.data.data || []).map((job) => present(z, job, hydrators));
};

module.exports = {
  key: 'job_finished',
  noun: 'Job',
  display: {
    label: 'Job Finished',
    description: 'Triggers when a doseedo job in your account succeeds (or fails, or is canceled).',
  },
  operation: {
    inputFields: [
      { key: 'kind', label: 'Kind', dynamic: 'kind_list.kind.title', required: false, helpText: 'Only jobs of this kind. Empty: every kind.' },
      {
        key: 'status',
        label: 'Ended As',
        choices: { succeeded: 'Succeeded', failed: 'Failed', canceled: 'Canceled' },
        default: 'succeeded',
        required: true,
      },
    ],
    perform,
    sample: {
      id: 'job_01JCSAMPLE0000000000000000',
      kind: 'score_video',
      status: 'succeeded',
      output: { scored_video: 'https://api.doseedo.com/api/files/sample/ad_scored.mp4', cues: [{ cue: '1M1', start_seconds: 0 }], credits_spent: 120 },
      artifacts: [],
      main_url: 'https://api.doseedo.com/api/files/sample/ad_scored.mp4',
    },
    outputFields: JOB_OUTPUT_FIELDS,
  },
};
