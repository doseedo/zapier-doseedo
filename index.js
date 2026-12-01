'use strict';

const { version } = require('./package.json');
const { version: platformVersion } = require('zapier-platform-core');

const authentication = require('./authentication');
const { addApiKey, handleErrors } = require('./lib');
const hydrators = require('./hydrators');
const kindList = require('./triggers/kind_list');
const jobFinished = require('./triggers/job_finished');
const runJob = require('./creates/run_job');
const scoreVideo = require('./creates/score_video');
const generateSound = require('./creates/generate_sound');
const findJob = require('./searches/find_job');

module.exports = {
  version,
  platformVersion,
  authentication,
  beforeRequest: [addApiKey],
  afterResponse: [handleErrors],
  hydrators,
  triggers: { [kindList.key]: kindList, [jobFinished.key]: jobFinished },
  creates: { [runJob.key]: runJob, [scoreVideo.key]: scoreVideo, [generateSound.key]: generateSound },
  searches: { [findJob.key]: findJob },
};
