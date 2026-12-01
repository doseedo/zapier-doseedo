# zapier-doseedo

The [doseedo](https://doseedo.com) app for [Zapier](https://zapier.com), built with the [Zapier Platform CLI](https://github.com/zapier/zapier-platform).

| | Key | What it does |
| --- | --- | --- |
| Action | `score_video` | **Score a Video**: an original score written, played and mixed to a finished video; the scored video, the score alone and the cue list back |
| Action | `generate_sound` | **Generate a Sound**: a sound effect, foley or ambience from words |
| Action | `run_job` | **Run a Job**: any doseedo job kind (a dropdown from the live catalog) with its input as JSON |
| Search | `find_job` | **Find a Job**: a job by id, with fresh download links |
| Trigger | `job_finished` | **Job Finished**: polls the account's jobs that ended (succeeded, failed or canceled), optionally of one kind |

Authentication: an API key (`dsk_live_…` from [doseedo.com/settings/api-keys](https://doseedo.com/settings/api-keys)), sent as `X-API-Key` to `api.doseedo.com` only (result links are pre-signed and get no credential).

**Waiting for long jobs.** With *Wait for the Result* on, an action gives the job Zapier's callback URL as its webhook and the Zap pauses until doseedo POSTs the finished job; the job is then read back with your key (it must be yours, and the links are fresh) and the next steps get it, with its main file as a file field. Synchronous kinds (analyses) answer at once.

**Retries never pay twice.** Every job is sent with an Idempotency-Key: yours, or one drawn from the Zap and the job's input, so a Zapier replay of the same step within 24 h returns the job it already started.

**Errors** are doseedo's own words: the message, what to do next (for `credits_exhausted`, where to buy more) and the request id. A rate limit is a Zapier `ThrottledError` (retried later); running out of credits is not.

Why polling for the trigger: doseedo has no account-wide webhook subscription yet (a job names its own webhook URL), so there is nothing for a REST hook to subscribe to.

## Develop

```sh
npm install
npm test          # offline: a fake doseedo API (nock), Zapier's own schema validation
```

## Deploy

```sh
npm install -g zapier-platform-cli
zapier login
zapier register "doseedo"   # once: creates the integration and .zapierapprc
zapier push                 # uploads this version (private, for testing in your Zaps)
zapier promote 0.1.0        # when ready: makes it the public version (after Zapier's review for a public listing)
```

## License

MIT
