'use strict';

const { readJob, present, JOB_OUTPUT_FIELDS } = require('../lib');
const hydrators = require('../hydrators');

module.exports = {
  key: 'find_job',
  noun: 'Job',
  display: { label: 'Find a Job', description: 'Reads a job by its id: its status, output and fresh download links.' },
  operation: {
    inputFields: [{ key: 'id', label: 'Job ID', required: true }],
    perform: async (z, bundle) => {
      const job = await readJob(z, String(bundle.inputData.id).trim());
      return [present(z, job, job.status === 'succeeded' ? hydrators : null)];
    },
    sample: { id: 'job_01JCSAMPLE0000000000000004', kind: 'mix', status: 'running', output: null, artifacts: [], main_url: null },
    outputFields: JOB_OUTPUT_FIELDS,
  },
};
