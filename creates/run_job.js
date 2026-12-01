'use strict';

const { submit, resume, finishNow, parseJson, WAIT_FIELD, IDEMPOTENCY_FIELD, JOB_OUTPUT_FIELDS } = require('../lib');
const hydrators = require('../hydrators');

module.exports = {
  key: 'run_job',
  noun: 'Job',
  display: {
    label: 'Run a Job',
    description: 'Runs any doseedo job (render MIDI, separate stems, transcribe, mix, spot a video…) with its input as JSON.',
  },
  operation: {
    inputFields: [
      { key: 'kind', label: 'Kind', dynamic: 'kind_list.kind.title', required: true, altersDynamicFields: false },
      {
        key: 'input',
        label: 'Input (JSON)',
        type: 'text',
        required: true,
        helpText: 'The job input exactly as the API takes it. [Every kind and its fields](https://api.doseedo.com/api/jobs/kinds).',
      },
      WAIT_FIELD,
      IDEMPOTENCY_FIELD,
    ],
    perform: async (z, bundle) => {
      const job = await submit(z, bundle, bundle.inputData.kind, parseJson(z, bundle.inputData.input, 'Input'));
      return finishNow(z, job, job.status === 'succeeded' ? hydrators : null);
    },
    performResume: async (z, bundle) => resume(z, bundle, hydrators),
    sample: { id: 'job_01JCSAMPLE0000000000000001', kind: 'beat_grid', status: 'succeeded', output: { bpm: 120 }, artifacts: [], main_url: null },
    outputFields: JOB_OUTPUT_FIELDS,
  },
};
