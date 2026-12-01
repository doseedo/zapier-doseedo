'use strict';

// A result link (pre-signed, no credential) → a file Zapier keeps, for the next step to upload.
const downloadFile = async (z, bundle) => {
  const response = await z.request({ url: bundle.inputData.url, raw: true });
  return z.stashFile(response);
};

module.exports = { downloadFile };
