// Copie dans app/bin le ffmpeg de la plateforme demandée (par défaut : celle de cette machine).
// Usage : node scripts/ffmpeg.mjs [darwin|win32] [arm64|x64] [dossier-de-destination]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function fetchFfmpeg(platform = process.platform, arch = process.arch, dest = path.join(root, 'app', 'bin')) {
  const exe = platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const out = path.join(dest, exe);
  if (fs.existsSync(out)) return out;
  const pkg = path.join(root, 'node_modules', 'ffmpeg-static');
  const tmp = fs.mkdtempSync(path.join(root, '.ffmpeg-'));
  try {
    // le script d'installation de ffmpeg-static télécharge le binaire de la plateforme indiquée par ces variables
    fs.cpSync(pkg, tmp, { recursive: true });
    for (const f of ['ffmpeg', 'ffmpeg.exe']) fs.rmSync(path.join(tmp, f), { force: true });
    execFileSync(process.execPath, ['install.js'], { cwd: tmp, stdio: 'inherit',
      env: { ...process.env, npm_config_platform: platform, npm_config_arch: arch } });
    fs.mkdirSync(dest, { recursive: true });
    fs.copyFileSync(path.join(tmp, exe), out); fs.chmodSync(out, 0o755);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return out;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [p, a, d] = process.argv.slice(2);
  console.log('ffmpeg :', fetchFfmpeg(p, a, d));
}
