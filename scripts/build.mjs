// Construit DubCraft pour Mac (Apple Silicon) et/ou Windows 64 bits dans dist/.
// Usage : npm run build        (les deux)
//         npm run build:mac    /    npm run build:win
import { packager } from '@electron/packager';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchFfmpeg } from './ffmpeg.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = JSON.parse(fs.readFileSync(path.join(root, 'app', 'package.json'), 'utf8'));
const electronVersion = JSON.parse(fs.readFileSync(path.join(root, 'node_modules', 'electron', 'package.json'), 'utf8')).version;
const out = path.join(root, 'dist', `DubCraft ${app.version}`);
const targets = process.argv.slice(2).length ? process.argv.slice(2) : ['mac', 'win'];
const T = { mac: { platform: 'darwin', arch: 'arm64', dir: 'Mac' }, win: { platform: 'win32', arch: 'x64', dir: 'Windows' } };

for (const k of targets) {
  const t = T[k]; if (!t) throw new Error('Cible inconnue : ' + k + ' (mac ou win)');
  const stage = fs.mkdtempSync(path.join(root, '.stage-'));
  try {
    // copie de app/ sans le ffmpeg de cette machine, puis le ffmpeg de la cible
    fs.cpSync(path.join(root, 'app'), stage, { recursive: true, filter: s => !/[\\/]bin[\\/]ffmpeg(\.exe)?$/.test(s) });
    fetchFfmpeg(t.platform, t.arch, path.join(stage, 'bin'));
    const dest = path.join(out, t.dir); fs.mkdirSync(dest, { recursive: true });
    const [p] = await packager({
      dir: stage, out: dest, overwrite: true, asar: false, prune: false,
      platform: t.platform, arch: t.arch, electronVersion,
      name: 'DubCraft', executableName: 'DubCraft', appVersion: app.version, buildVersion: app.version,
      appBundleId: 'fr.rythmosimple.app',          // identifiant d'origine : macOS garde l'autorisation du micro
      appCopyright: `© 2026 ${app.author}`,
      extendInfo: { NSMicrophoneUsageDescription: 'DubCraft utilise le micro pour enregistrer des prises de voix test et lire le timecode LTC.' },
      win32metadata: { CompanyName: app.author, ProductName: 'DubCraft', FileDescription: 'DubCraft — bande rythmo & détection' }
    });
    if (k === 'mac') {
      fs.renameSync(path.join(p, 'DubCraft.app'), path.join(dest, 'DubCraft.app')); fs.rmSync(p, { recursive: true, force: true });
      const inst = fs.readFileSync(path.join(root, 'packaging', 'mac', 'Installer-Mac.command'), 'utf8').replaceAll('{{VERSION}}', app.version);
      fs.writeFileSync(path.join(dest, 'Installer-Mac.command'), inst, { mode: 0o755 });
    }
    console.log('OK', k, '→', dest);
  } finally { fs.rmSync(stage, { recursive: true, force: true }); }
}
fs.copyFileSync(path.join(root, 'docs', 'raccourcis.pdf'), path.join(out, 'Raccourcis DubCraft.pdf'));
fs.copyFileSync(path.join(root, 'docs', 'shortcuts.pdf'), path.join(out, 'DubCraft shortcuts.pdf'));
fs.writeFileSync(path.join(out, 'README.txt'), fs.readFileSync(path.join(root, 'packaging', 'README.txt'), 'utf8').replaceAll('{{VERSION}}', app.version));
fs.writeFileSync(path.join(out, 'LISEZ-MOI.txt'), fs.readFileSync(path.join(root, 'packaging', 'LISEZ-MOI.txt'), 'utf8').replaceAll('{{VERSION}}', app.version));
console.log('Terminé :', out);
