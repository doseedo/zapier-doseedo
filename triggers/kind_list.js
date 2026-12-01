'use strict';

const { API } = require('../lib');

// Hidden: the live job catalog, for the "Kind" dropdown of Run a Job and Job Finished.
module.exports = {
  key: 'kind_list',
  noun: 'Job Kind',
  display: { label: 'Job Kinds', description: 'Every job kind doseedo runs.', hidden: true },
  operation: {
    perform: async (z) => {
      const r = await z.request({ url: `${API}/api/jobs/kinds` });
      return (r.data.data || []).map((k) => ({ id: k.kind, kind: k.kind, title: `${k.title || k.kind} (${k.kind})`, summary: k.summary }));
    },
    sample: { id: 'mix', kind: 'mix', title: 'Mix stems (mix)', summary: 'Stems → a balanced mix' },
  },
};
