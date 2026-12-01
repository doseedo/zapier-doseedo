'use strict';

const { submit, resume, finishNow, parseJson, drop, WAIT_FIELD, IDEMPOTENCY_FIELD, JOB_OUTPUT_FIELDS } = require('../lib');
const hydrators = require('../hydrators');

// The video goes to doseedo as a URL: a public link, or the file of an earlier step (Zapier hands it over as a link).
const video = (v) => (String(v).startsWith('ingest/') ? { video_key: String(v) } : { video_url: String(v) });
const num = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v));
// Loudness is a preset name or a LUFS number: "-18" goes as the number -18.
const loudness = (v) => (v === undefined || v === null || String(v).trim() === '' ? undefined : /^-?\d+(\.\d+)?$/.test(String(v).trim()) ? Number(v) : String(v).trim());

// The scorer's own ids (GET /api/jobs/kinds/score_video): anything else is refused as invalid_input.
const STYLES = ['orchestral', 'ad', 'animation', 'fantasy', 'thriller', 'horror', 'scifi', 'action', 'drama', 'documentary', 'comedy', 'western', 'noir', 'silent', 'trailer'];
const COVERAGE = { auto: 'Auto: music through, quieter under speech', sparse: 'Sparse: about a third', balanced: 'Balanced: about half', wall: 'Wall to wall' };
const FILM_MUSIC = { replace: 'Replace it (dialogue and effects kept)', recreate: 'Recreate its tune', remix: 'Remix it', keep: 'Keep it (score only where silent)' };

module.exports = {
  key: 'score_video',
  noun: 'Score',
  display: {
    label: 'Score a Video',
    description: 'Writes an original score for a finished video, plays it and mixes it to the picture: the scored video, the score alone and the cue list back.',
  },
  operation: {
    inputFields: [
      { key: 'video', label: 'Video', type: 'file', required: true, helpText: 'The video (mp4, mov): a file from an earlier step, or a public link.' },
      { key: 'direction', label: 'Direction', type: 'text', required: false, helpText: 'What the music should do, in your words, e.g. "warm and hopeful, builds to the logo".' },
      { key: 'style', label: 'Style', required: false, choices: STYLES, helpText: 'A sound to start from; say the rest in the direction.' },
      { key: 'coverage', label: 'Coverage', required: false, choices: COVERAGE, helpText: 'How much of the video gets music (default auto).' },
      { key: 'film_music', label: 'Music Already on the Video', required: false, choices: FILM_MUSIC, helpText: 'Default: replace.' },
      { key: 'loudness', label: 'Loudness', required: false, helpText: 'web (−16 LUFS, default), streaming (−14), broadcast or ebu (−23), atsc (−24), or a LUFS number from −40 to −5.' },
      { key: 'max_credits', label: 'Max Credits', type: 'integer', required: false, default: '800', helpText: 'The most this video may spend; refused up front when the estimate is above it (a 60 s video is about 310–750 credits).' },
      { key: 'duration_seconds', label: 'Video Length (Seconds)', type: 'number', required: false, helpText: 'When known: with Max Credits, a video the cap cannot score is refused before anything runs.' },
      { key: 'marks', label: 'Marks (JSON)', type: 'text', required: false, helpText: 'Moments the music answers: `[{"seconds": 12.5, "note": "hit the door slam"}]`.' },
      { key: 'more', label: 'Other Fields (JSON)', type: 'text', required: false, helpText: 'Any other score_video field, passed through as given.' },
      WAIT_FIELD,
      IDEMPOTENCY_FIELD,
    ],
    perform: async (z, bundle) => {
      const d = bundle.inputData;
      let marks;
      if (d.marks) {
        try {
          marks = typeof d.marks === 'string' ? JSON.parse(d.marks) : d.marks;
        } catch {
          throw new z.errors.Error('Marks must be a JSON array of {seconds, note}', 'invalid_input', 400);
        }
      }
      const input = {
        ...video(d.video),
        ...drop({
          direction: d.direction,
          style: d.style,
          coverage: d.coverage,
          film_music: d.film_music,
          loudness: loudness(d.loudness),
          max_credits: num(d.max_credits),
          duration_seconds: num(d.duration_seconds),
          marks,
        }),
        ...parseJson(z, d.more, 'Other Fields'),
      };
      const job = await submit(z, bundle, 'score_video', input);
      return finishNow(z, job, job.status === 'succeeded' ? hydrators : null);
    },
    performResume: async (z, bundle) => resume(z, bundle, hydrators),
    sample: {
      id: 'job_01JCSAMPLE0000000000000002',
      kind: 'score_video',
      status: 'succeeded',
      output: {
        scored_video: 'https://api.doseedo.com/api/files/sample/ad_scored.mp4',
        score: 'https://api.doseedo.com/api/files/sample/ad_score.wav',
        cues: [{ cue: '1M1', start_seconds: 0 }],
        credits_spent: 120,
      },
      artifacts: [],
      main_url: 'https://api.doseedo.com/api/files/sample/ad_scored.mp4',
    },
    outputFields: [
      ...JOB_OUTPUT_FIELDS,
      { key: 'output__scored_video', label: 'Scored Video URL' },
      { key: 'output__score', label: 'Score (Music Alone) URL' },
      { key: 'output__credits_spent', label: 'Credits Spent', type: 'number' },
    ],
  },
};
