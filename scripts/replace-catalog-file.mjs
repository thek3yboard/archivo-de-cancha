import { execFile } from 'node:child_process';
import { rename } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);

export async function replacePublishedCatalog(pendingOutput, output, backup) {

  const env = {
    ...process.env,
    ARCHIVO_CANCHA_STAGED: fileURLToPath(pendingOutput),
    ARCHIVO_CANCHA_OUTPUT: fileURLToPath(output),
    ARCHIVO_CANCHA_BACKUP: fileURLToPath(backup),
  };
  for (const wait of [0, 150, 400, 1000, 2000]) {
    if (wait) await delay(wait);
    try {
      if (wait && process.platform === 'win32') {
        await run('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
          "$ErrorActionPreference = 'Stop'; [IO.File]::Replace($env:ARCHIVO_CANCHA_STAGED, $env:ARCHIVO_CANCHA_OUTPUT, $env:ARCHIVO_CANCHA_BACKUP)"],
        { env, windowsHide: true, timeout: 15000 });
      } else await rename(pendingOutput, output);
      return;
    } catch (error) {
      const retryable = ['EPERM', 'EBUSY', 'EACCES'].includes(error.code) || (wait && process.platform === 'win32');
      if (!retryable || wait === 2000) throw error;
    }
  }
}
