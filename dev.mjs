import { spawn, spawnSync } from 'node:child_process';
import { watch } from 'node:fs';
import { build } from './build.mjs';

const PORT = process.env.PORT ?? '8000';

function rebuild() {
  try {
    build();
  } catch (error) {
    console.error(error.message);
  }
}

rebuild();

// A save often fires several events. Wait for them to settle before rebuilding.
let pending;
for (const dir of ['content', 'src', 'public']) {
  watch(dir, { recursive: true }, () => {
    clearTimeout(pending);
    pending = setTimeout(rebuild, 50);
  });
}

// The local database lives in .wrangler/. CI=1 skips the confirmation prompt.
spawnSync('wrangler', ['d1', 'migrations', 'apply', 'typebar-site', '--local'], {
  stdio: 'inherit',
  env: { ...process.env, CI: '1' },
});
spawn('wrangler', ['dev', '--port', PORT, '--assets', 'dist-dev'], { stdio: 'inherit' });
