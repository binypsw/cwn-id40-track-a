import { readFileSync } from 'node:fs';

// Short commit: GIT_COMMIT, else the read-only .git mount, else "unknown".
function findCommit(dir = '/repo-git') {
  if (process.env.GIT_COMMIT) return process.env.GIT_COMMIT;
  const read = name => {
    try { return readFileSync(`${dir}/${name}`, 'utf8').trim(); } catch { return ''; }
  };
  const head = read('HEAD');
  if (!head.startsWith('ref: ')) return head;
  const ref = head.slice(5);
  return read(ref)
    || read('packed-refs').split('\n').find(line => line.endsWith(` ${ref}`))?.split(' ')[0]
    || '';
}

export function buildStamp() {
  const mode = process.env.AI_MODE || 'mock';
  return {
    tag: process.env.STUDENT_TAG || 'hw-40a-jfk4by',
    mode,
    commit: findCommit().slice(0, 7) || 'unknown',
    utc: new Date().toISOString(),
    instance: mode === 'gpu' ? process.env.VAST_INSTANCE_ID || 'unknown' : null,
  };
}
