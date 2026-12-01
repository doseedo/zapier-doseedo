'use strict';

const { submit, resume, finishNow, drop, WAIT_FIELD, IDEMPOTENCY_FIELD, JOB_OUTPUT_FIELDS } = require('../lib');
const hydrators = require('../hydrators');

module.exports = {
  key: 'generate_sound',
  noun: 'Sound',
  display: {
    label: 'Generate a Sound',
    description: 'A sound effect, foley or ambience from words: a hit, a loop or a texture.',
  },
  operation: {
    inputFields: [
      { key: 'prompt', label: 'Prompt', required: true, helpText: 'What it sounds like, e.g. "heavy wooden door slam in a stone hall" (≤ 300 characters).' },
      { key: 'kind', label: 'Type', required: false, choices: { hit: 'Hit (one sound)', loop: 'Loop', texture: 'Texture (a bed)' }, helpText: 'Empty: read off the prompt.' },
      { key: 'duration_seconds', label: 'Duration (Seconds)', type: 'number', required: false },
      { key: 'seed', label: 'Seed', type: 'integer', required: false, helpText: 'Another seed = another take of the same prompt.' },
      WAIT_FIELD,
      IDEMPOTENCY_FIELD,
    ],
    perform: async (z, bundle) => {
      const d = bundle.inputData;
      const input = drop({
        prompt: d.prompt,
        kind: d.kind,
        duration_seconds: d.duration_seconds === undefined ? undefined : Number(d.duration_seconds),
        seed: d.seed === undefined ? undefined : Number(d.seed),
      });
      const job = await submit(z, bundle, 'generate_sound', input);
      return finishNow(z, job, job.status === 'succeeded' ? hydrators : null);
    },
    performResume: async (z, bundle) => resume(z, bundle, hydrators),
    sample: {
      id: 'job_01JCSAMPLE0000000000000003',
      kind: 'generate_sound',
      status: 'succeeded',
      output: { files: ['https://api.doseedo.com/api/files/sample/door_slam.wav'] },
      artifacts: [],
      main_url: 'https://api.doseedo.com/api/files/sample/door_slam.wav',
    },
    outputFields: JOB_OUTPUT_FIELDS,
  },
};
