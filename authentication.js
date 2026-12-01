'use strict';

const { API } = require('./lib');

module.exports = {
  type: 'custom',
  fields: [
    {
      key: 'api_key',
      label: 'API Key',
      type: 'password',
      required: true,
      helpText: 'A `dsk_live_…` key from [doseedo.com/settings/api-keys](https://doseedo.com/settings/api-keys).',
    },
  ],
  // Any authenticated read proves the key: the account's most recent job.
  test: { url: `${API}/api/jobs`, params: { limit: 1 } },
  connectionLabel: 'doseedo',
};
