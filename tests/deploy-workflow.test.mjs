import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('only main can be published to Pages, including by a manual run', () => {
  const workflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const jobs = workflow.split(/^jobs:$/m)[1].split(/^ {2}(?=\w[\w-]*:$)/m).filter((job) => job.trim());
  assert.equal(jobs.length, 2);
  for (const job of jobs) assert.match(job, /^ {4}if: github\.ref == 'refs\/heads\/main'$/m, job.split(':')[0]);
});
