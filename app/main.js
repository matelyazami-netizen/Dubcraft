const { app, BrowserWindow, Menu, shell, dialog, ipcMain, systemPreferences, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
// DubCraft (anciennement Rythmo Simple) : on garde le dossier de données et les copies de lecture déjà faites
try { const old = path.join(app.getPath('appData'), 'Rythmo Simple'); if (fs.existsSync(old)) app.setPath('userData', old); } catch (e) {}
function copiesDir() { const nd = path.join(app.getPath('videos'), 'DubCraft - copies'), od = path.join(app.getPath('videos'), 'Rythmo Simple - copies'); try { if (!fs.existsSync(nd) && fs.existsSync(od)) fs.renameSync(od, nd); } catch (e) {} return fs.existsSync(od) && !fs.existsSync(nd) ? od : nd; }

ipcMain.handle('rs:quit', () => { app.quit(); });

// pistes audio multiples (VO, VI, M&E…) : sélection de la piste lue par le lecteur
app.commandLine.appendSwitch('enable-blink-features', 'AudioVideoTracks');

// Enregistrer le projet : boîte « Enregistrer sous » la première fois, puis écrasement direct (Ctrl+S)
ipcMain.handle('rs:save-project', async (e, filePath, data, suggested) => {
  if (!filePath) {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showSaveDialog(win, {
      title: L('save'), defaultPath: suggested || L('projFile'),
      filters: [{ name: L('project'), extensions: ['json'] }]
    });
    if (r.canceled || !r.filePath) return null;
    filePath = r.filePath;
  }
  const tmp = filePath + '.tmp';
  await fs.promises.writeFile(tmp, data, 'utf8');      // écriture atomique : pas de fichier à moitié écrit
  await fs.promises.rename(tmp, filePath);
  return filePath;
});
ipcMain.handle('rs:open-project', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { title: L('open'), properties: ['openFile'],
    filters: [{ name: L('project'), extensions: ['json'] }] });
  if (r.canceled || !r.filePaths.length) return null;
  return { path: r.filePaths[0], data: await fs.promises.readFile(r.filePaths[0], 'utf8') };
});

// rouvrir la vidéo d'un projet par son chemin : infos du fichier, puis lecture par morceaux
ipcMain.handle('rs:stat-file', async (e, p) => {
  try { if (!p) return { ok: false }; const st = await fs.promises.stat(p); if (!st.isFile()) return { ok: false };
    return { ok: true, size: st.size, mtime: st.mtimeMs, name: path.basename(p), url: pathToFileURL(p).href }; } catch (er) { return { ok: false }; }
});
ipcMain.handle('rs:read-range', async (e, p, a, b) => {
  const n = Math.max(0, Math.min(64 * 1024 * 1024, (b | 0) - (a | 0) || (b - a))); const buf = Buffer.alloc(n);
  const fh = await fs.promises.open(p, 'r'); try { const { bytesRead } = await fh.read(buf, 0, n, a); return new Uint8Array(buf.buffer, buf.byteOffset, bytesRead); } finally { await fh.close(); }
});
// début du son par rapport à l'image (s), pour caler la forme d'onde quand la page décode elle-même le fichier
ipcMain.handle('rs:audio-start', async (e, src, idx) => { try { const ff = findFfmpeg() || (process.platform === 'win32' ? 'ffmpeg' : null); if (!ff || !src) return 0; return await audioStart(ff, src, idx | 0); } catch (er) { return 0; } });
// presse-papiers du système : la page (bac à sable) ne peut pas y toucher elle-même
ipcMain.on('rs:clip-write', (e, t) => { try { clipboard.writeText(String(t || '')); } catch (er) {} });
ipcMain.on('rs:clip-read', (e) => { try { e.returnValue = clipboard.readText() || ''; } catch (er) { e.returnValue = ''; } });
// projets récents : rouvrir un projet par son chemin
ipcMain.handle('rs:open-project-path', async (e, p) => {
  try { if (!p || !fs.existsSync(p)) return { missing: true }; return { path: p, data: await fs.promises.readFile(p, 'utf8') }; } catch (er) { return null; }
});
// Fichiers du moteur de détection des voix (Silero VAD + ONNX Runtime), lus depuis le dossier « vad » de l'application
const VAD_FILES = ['ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm', 'silero_vad.onnx'];
ipcMain.handle('rs:read-asset', async (e, name) => {
  if (!VAD_FILES.includes(name)) return null;
  return fs.promises.readFile(path.join(__dirname, 'vad', name));
});

// ---------- Copie de lecture pour les vidéos que le moteur ne sait pas décoder (ProRes, DNxHD…) ----------
// Mac : encodeur intégré à macOS (avconvert, accélération matérielle), ou ffmpeg s'il est installé.
// La copie (H.264 + AAC, même cadence, même durée) est rangée dans Vidéos/DubCraft - copies et réutilisée.
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
let proxyJob = null;
// ffmpeg est embarqué dans l'application (dossier bin) : MJPEG, AVI, MXF, DNxHD… sans rien installer
function bundledFfmpeg() {
  const p = path.join(__dirname, 'bin', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  try { if (process.platform !== 'win32') { try { fs.chmodSync(p, 0o755); } catch (_) {} } fs.accessSync(p, process.platform === 'win32' ? fs.constants.F_OK : fs.constants.X_OK); return p; } catch (e) { return null; }
}
function findFfmpeg() {
  const b = bundledFfmpeg(); if (b) return b;
  for (const p of ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg']) { try { fs.accessSync(p, fs.constants.X_OK); return p; } catch (e) {} }
  return null;
}
// son de l'original en WAV (mono 16 kHz) : forme d'onde et détection des voix quand le format n'est pas lisible par la page
/* début réel de la piste son par rapport au zéro de la vidéo (en s). Dans les MOV de montage (ProRes…), le son commence souvent
   quelques images avant ou après l'image : le lecteur en tient compte, l'extraction du son doit le faire aussi. */
function audioStart(ff, src, aIdx) {
  return new Promise((resolve) => {
    let out = '', ch; const args = ['-v', 'error', '-copyts', '-i', src, '-map', '0:a:' + (aIdx | 0), '-c', 'copy', '-t', '1', '-f', 'framemd5', '-'];
    try { ch = spawn(ff, args); } catch (e) { return resolve(0); }
    ch.stdout.on('data', b => { out += b.toString(); if (out.length > 200000) { try { ch.kill(); } catch (_) {} } });
    ch.on('error', () => resolve(0));
    ch.on('close', () => { const tb = out.match(/^#tb 0: (\d+)\/(\d+)/m), ln = out.match(/^\s*0,\s*(-?\d+),\s*(-?\d+),/m);
      if (!tb || !ln) return resolve(0); const v = Number(ln[2]) * Number(tb[1]) / Number(tb[2]); resolve(isFinite(v) && Math.abs(v) < 30 ? v : 0); });
  });
}
function alignArgs(a0) { /* a0 < 0 : le son commence avant l'image → on coupe ce qui dépasse ; a0 > 0 : il commence après → on ajoute du silence devant */
  if (Math.abs(a0) < 0.0005) return [];
  return a0 < 0 ? ['-af', 'atrim=start=0,asetpts=PTS-STARTPTS'] : ['-af', 'adelay=' + Math.round(a0 * 1000) + ':all=1'];   /* avec -copyts, le filtre voit les instants réels */
}
async function extractWav(ff, src, wav) {
  if (!ff) return null;
  wav = wav.replace(/\.wav$/, '.cal.wav');   // nouvelle extraction calée (les anciennes pouvaient être décalées)
  if (fs.existsSync(wav) && fs.statSync(wav).size > 100) return wav;
  const tmp = wav.replace(/\.wav$/, '.partiel.wav');
  const a0 = await audioStart(ff, src, 0);
  const r = await runTool(ff, ['-y', ...(a0 ? ['-copyts'] : []), '-i', src, '-map', '0:a:0', '-vn', ...alignArgs(a0), '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', tmp], () => {});
  if (r.ok && fs.existsSync(tmp) && fs.statSync(tmp).size > 100) { await fs.promises.rename(tmp, wav); return wav; }
  try { fs.unlinkSync(tmp); } catch (_) {}
  return null;
}
function runTool(cmd, args, onPct) {
  return new Promise((resolve) => {
    let out = '', ch;
    try { ch = spawn(cmd, args); } catch (e) { return resolve({ ok: false, log: String(e) }); }
    proxyJob = ch;
    const feed = (b) => { const t = b.toString(); out = (out + t).slice(-4000);
      const m = t.match(/(\d{1,3}(?:\.\d+)?)\s*%/g); if (m) { const v = parseFloat(m[m.length - 1]); if (v >= 0 && v <= 100) onPct(v); }
      const tm = t.match(/time=(\d+):(\d+):(\d+\.\d+)/); if (tm) onPct(-((+tm[1]) * 3600 + (+tm[2]) * 60 + (+tm[3]))); };
    ch.stdout.on('data', feed); ch.stderr.on('data', feed);
    ch.on('error', (e) => resolve({ ok: false, log: out + '\n' + e }));
    ch.on('close', (code, sig) => { if (proxyJob === ch) proxyJob = null; resolve({ ok: code === 0, cancelled: !!sig, log: out }); });
  });
}
ipcMain.handle('rs:make-proxy', async (e, src) => {
  if (!src || !fs.existsSync(src)) return { ok: false, err: 'fichier introuvable' };
  const st = fs.statSync(src);
  const dir = copiesDir();
  await fs.promises.mkdir(dir, { recursive: true });
  const base = path.basename(src).replace(/\.[^.]+$/, '');
  const tag = (st.size.toString(36) + Math.round(st.mtimeMs).toString(36)).slice(-10);
  const out = path.join(dir, base + '_lecture_' + tag + '.mp4'), wav = path.join(dir, base + '_son_' + tag + '.wav');
  const ff = findFfmpeg() || (process.platform === 'win32' ? 'ffmpeg' : null);
  if (fs.existsSync(out) && fs.statSync(out).size > 2000) return { ok: true, out, url: pathToFileURL(out).href, cached: true, wav: await extractWav(ff, out, wav) };
  const tmp = out.replace(/\.mp4$/, '.partiel.mp4');
  const send = (v) => { try { e.sender.send('rs:proxy-progress', v); } catch (_) {} };
  const tries = [];
  if (process.platform === 'darwin' && fs.existsSync('/usr/bin/avconvert')) {
    for (const preset of ['Preset1920x1080', 'Preset1280x720'])
      tries.push(['/usr/bin/avconvert', ['--source', src, '--output', tmp, '--preset', preset, '--progress', '--replace']]);
  }
  if (ff) {
    const common = ['-y', '-i', src, '-map', '0:v:0', '-map', '0:a:0?'];
    const tail = ['-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(min(iw\\,1920)/2)*2:-2', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', tmp];
    if (process.platform === 'darwin') tries.push([ff, [...common, '-c:v', 'h264_videotoolbox', '-b:v', '8M', '-g', '25', ...tail]]);   // encodeur matériel du Mac
    tries.push([ff, [...common, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-g', '25', ...tail]]);
  }
  if (!tries.length) return { ok: false, err: 'aucun encodeur disponible sur cet ordinateur' };
  let last = '';
  for (const [cmd, args] of tries) {
    try { fs.unlinkSync(tmp); } catch (_) {}
    const r = await runTool(cmd, args, send);
    if (r.cancelled) { try { fs.unlinkSync(tmp); } catch (_) {} return { ok: false, cancelled: true }; }
    if (r.ok && fs.existsSync(tmp) && fs.statSync(tmp).size > 2000) {
      await fs.promises.rename(tmp, out);
      return { ok: true, out, url: pathToFileURL(out).href, wav: await extractWav(ff, out, wav) };
    }
    last = path.basename(cmd) + ' : ' + (r.log || '').trim().split('\n').slice(-3).join(' | ');
  }
  try { fs.unlinkSync(tmp); } catch (_) {}
  return { ok: false, err: last || 'conversion impossible' };
});
// codecs des pistes son (ffmpeg -i) : savoir si la page pourra les lire
ipcMain.handle('rs:probe-audio', async (e, src) => {
  const ff = findFfmpeg() || (process.platform === 'win32' ? 'ffmpeg' : null); if (!ff || !src) return { ok: false };
  const r = await new Promise((resolve) => { let out = ''; let ch; try { ch = spawn(ff, ['-hide_banner', '-i', src]); } catch (er) { return resolve(''); }
    ch.stderr.on('data', b => { out = (out + b.toString()).slice(-20000); }); ch.on('error', () => resolve(out)); ch.on('close', () => resolve(out)); });
  const audio = [...r.matchAll(/Stream #\d+:\d+[^:]*: Audio: ([a-z0-9_]+)/gi)].map(m => m[1].toLowerCase());
  const vm = r.match(/Stream #\d+:\d+[^:]*: Video: ([a-z0-9_]+)/i);
  return { ok: true, audio, video: vm ? vm[1].toLowerCase() : '' };
});
// son illisible (AC3, E-AC3, DTS, PCM dans un MKV…) : copie où l'image est recopiée telle quelle et le son converti en AAC
ipcMain.handle('rs:fix-audio', async (e, src) => {
  if (!src || !fs.existsSync(src)) return { ok: false, err: 'fichier introuvable' };
  const ff = findFfmpeg() || (process.platform === 'win32' ? 'ffmpeg' : null); if (!ff) return { ok: false, err: 'ffmpeg introuvable' };
  const st = fs.statSync(src), dir = copiesDir(); await fs.promises.mkdir(dir, { recursive: true });
  const base = path.basename(src).replace(/\.[^.]+$/, ''), tag = (st.size.toString(36) + Math.round(st.mtimeMs).toString(36)).slice(-10);
  const out = path.join(dir, base + '_son-aac2_' + tag + '.mp4'), wav = path.join(dir, base + '_son_' + tag + '.wav');
  if (fs.existsSync(out) && fs.statSync(out).size > 2000) return { ok: true, out, url: pathToFileURL(out).href, cached: true, wav: await extractWav(ff, out, wav) };
  const tmp = out.replace(/\.mp4$/, '.partiel.mp4'), send = (v) => { try { e.sender.send('rs:proxy-progress', v); } catch (_) {} };
  // noms des pistes (VO, VF, M&E…) gardés : le MP4 les porte dans handler_name, que le lecteur affiche
  const info = await new Promise((resolve) => { let o = ''; let ch; try { ch = spawn(ff, ['-hide_banner', '-i', src]); } catch (er) { return resolve(''); }
    ch.stderr.on('data', b => { o = (o + b.toString()).slice(-40000); }); ch.on('error', () => resolve(o)); ch.on('close', () => resolve(o)); });
  const names = [], lines = info.split(/\r?\n/); let cur = null;
  for (const ln of lines) {
    const m = ln.match(/^\s*Stream #\d+:\d+(?:\[[^\]]*\])?(?:\(([a-z]{2,3})\))?[^:]*: (\w+):/i);
    if (m) { cur = m[2].toLowerCase() === 'audio' ? { lang: m[1] || '', title: '' } : null; if (cur) names.push(cur); continue; }
    const t = ln.match(/^\s+title\s*:\s*(.+)$/i); if (t && cur && !cur.title) cur.title = t[1].trim();
  }
  const meta = []; names.forEach((n, i) => { const lb = n.title || ''; if (lb) meta.push('-metadata:s:a:' + i, 'handler_name=' + lb, '-metadata:s:a:' + i, 'title=' + lb); if (n.lang) meta.push('-metadata:s:a:' + i, 'language=' + n.lang); });
  const tail = ['-c:a', 'aac', '-b:a', '192k', '-ac', '2', ...meta, '-movflags', '+faststart', tmp];
  const tries = [['-y', '-i', src, '-map', '0:v:0', '-map', '0:a', '-c:v', 'copy', ...tail],                       // image recopiée : rapide
                 ['-y', '-i', src, '-map', '0:v:0', '-map', '0:a', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-g', '25', '-pix_fmt', 'yuv420p', ...tail]];
  let last = '';
  for (const args of tries) {
    try { fs.unlinkSync(tmp); } catch (_) {}
    const r = await runTool(ff, args, send);
    if (r.cancelled) { try { fs.unlinkSync(tmp); } catch (_) {} return { ok: false, cancelled: true }; }
    if (r.ok && fs.existsSync(tmp) && fs.statSync(tmp).size > 2000) { await fs.promises.rename(tmp, out); return { ok: true, out, url: pathToFileURL(out).href, wav: await extractWav(ff, out, wav) }; }
    last = (r.log || '').trim().split('\n').slice(-2).join(' | ');
  }
  try { fs.unlinkSync(tmp); } catch (_) {}
  return { ok: false, err: last || 'conversion impossible' };
});
// Exports : plusieurs fichiers d'un coup, dans un dossier choisi une seule fois
ipcMain.handle('rs:save-files', async (e, files) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { title: L('exportDir'), properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths || !r.filePaths[0]) return null;
  const dir = r.filePaths[0];
  for (const f of files) await fs.promises.writeFile(path.join(dir, path.basename(String(f.name))), Buffer.from(f.data));
  return { dir };
});
// Micro (prises de voix) : sur Mac, macOS demande l'autorisation une fois
ipcMain.handle('rs:mic-access', async () => {
  if (process.platform !== 'darwin') return true;
  try { if (systemPreferences.getMediaAccessStatus('microphone') === 'granted') return true; return await systemPreferences.askForMediaAccess('microphone'); }
  catch (e) { return true; }
});
// son d'une piste audio donnée (forme d'onde et détection quand on change de piste)
ipcMain.handle('rs:extract-audio', async (e, src, idx) => {
  try {
    const ff = findFfmpeg() || (process.platform === 'win32' ? 'ffmpeg' : null); if (!ff) return { ok: false, err: 'ffmpeg introuvable' };
    const st = fs.statSync(src), dir = copiesDir(); fs.mkdirSync(dir, { recursive: true });
    const tag = (st.size.toString(36) + Math.round(st.mtimeMs).toString(36)).slice(-10), base = path.basename(src).replace(/\.[^.]+$/, '').replace(/[^\w\-]+/g, '_').slice(0, 60);
    const wav = path.join(dir, base + '_piste' + (Number(idx) + 1) + '_' + tag + '.cal.wav');
    if (fs.existsSync(wav) && fs.statSync(wav).size > 100) return { ok: true, wav };
    const tmp = wav.replace(/\.wav$/, '.partiel.wav');
    const a0 = await audioStart(ff, src, Number(idx));
    const r = await runTool(ff, ['-y', ...(a0 ? ['-copyts'] : []), '-i', src, '-map', '0:a:' + Number(idx), '-vn', ...alignArgs(a0), '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', tmp], () => {});
    if (r.ok && fs.existsSync(tmp)) { await fs.promises.rename(tmp, wav); return { ok: true, wav }; }
    try { fs.unlinkSync(tmp); } catch (_) {}
    return { ok: false, err: r.err || 'extraction impossible' };
  } catch (err) { return { ok: false, err: String(err && err.message || err) }; }
});
// lecture d'un fichier rangé dans le dossier des copies (son extrait)
ipcMain.handle('rs:read-copy', async (e, p) => {
  const dir = copiesDir();
  const r = path.resolve(String(p || ''));
  if (!r.startsWith(dir + path.sep) || !fs.existsSync(r)) return null;
  return await fs.promises.readFile(r);
});
ipcMain.handle('rs:cancel-proxy', () => { if (proxyJob) { try { proxyJob.kill('SIGTERM'); } catch (_) {} } return true; });
ipcMain.handle('rs:reveal', (e, p) => { if (p) shell.showItemInFolder(p); return true; });

// Windows : pas de barre de menus (sinon Alt active le menu et gêne Alt+↑ / Alt+↓).
// Mac : un menu minimal est obligatoire pour copier/coller dans les champs (Cmd+C / Cmd+V).
// Pas d'« Annuler » natif dans ce menu : Cmd+Z / Cmd+S / Cmd+O restent gérés par la page.
const isMac = process.platform === 'darwin';
/* langue de l'interface : choisie dans DubCraft (Réglages › Langue), sinon celle du système */
const langFile = () => path.join(app.getPath('userData'), 'dubcraft-lang.txt');
function uiLang() { try { const v = fs.readFileSync(langFile(), 'utf8').trim(); if (v === 'fr' || v === 'en') return v; } catch (e) {}
  try { return /^fr/i.test((app.getPreferredSystemLanguages() || [])[0] || app.getLocale()) ? 'fr' : 'en'; } catch (e) { return 'fr'; } }
const TXT = {
  fr: { about: 'À propos de DubCraft', hide: 'Masquer DubCraft', hideOthers: 'Masquer les autres', quit: 'Quitter DubCraft', edit: 'Édition', cut: 'Couper', copy: 'Copier', paste: 'Coller', selectAll: 'Tout sélectionner', window: 'Fenêtre', minimize: 'Réduire', zoom: 'Agrandir', full: 'Plein écran',
    save: 'Enregistrer le projet', open: 'Ouvrir un projet', project: 'Projet DubCraft', projFile: 'projet.rythmo.json', exportDir: 'Dossier où enregistrer les exports' },
  en: { about: 'About DubCraft', hide: 'Hide DubCraft', hideOthers: 'Hide Others', quit: 'Quit DubCraft', edit: 'Edit', cut: 'Cut', copy: 'Copy', paste: 'Paste', selectAll: 'Select All', window: 'Window', minimize: 'Minimize', zoom: 'Zoom', full: 'Full Screen',
    save: 'Save project', open: 'Open a project', project: 'DubCraft project', projFile: 'project.rythmo.json', exportDir: 'Folder to save the exports in' } };
const L = k => (TXT[uiLang()] || TXT.fr)[k];
function buildMenu() {
  Menu.setApplicationMenu(isMac ? Menu.buildFromTemplate([
    { label: 'DubCraft', submenu: [{ role: 'about', label: L('about') }, { type: 'separator' }, { role: 'hide', label: L('hide') }, { role: 'hideOthers', label: L('hideOthers') }, { type: 'separator' }, { role: 'quit', label: L('quit') }] },
    { label: L('edit'), submenu: [{ role: 'cut', label: L('cut') }, { role: 'copy', label: L('copy') }, { role: 'paste', label: L('paste') }, { role: 'selectAll', label: L('selectAll') }] },
    { label: L('window'), submenu: [{ role: 'minimize', label: L('minimize') }, { role: 'zoom', label: L('zoom') }, { role: 'togglefullscreen', label: L('full') }] }
  ]) : null);
}
ipcMain.handle('rs:set-lang', (e, v) => { if (v !== 'fr' && v !== 'en') return false; try { fs.writeFileSync(langFile(), v); } catch (e2) {} buildMenu(); return true; });
// la rythmo doit rester fluide même quand une de ses fenêtres est en arrière-plan
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

function wireKeys(win) {
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.key === 'F12') { win.webContents.toggleDevTools(); e.preventDefault(); }
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1000, minHeight: 650,
    backgroundColor: '#13151a', title: 'DubCraft', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false, preload: path.join(__dirname, 'preload.js') }
  });
  win.maximize();
  win.loadFile(path.join(__dirname, 'index.html'));
  // Fenêtres détachées (image, rythmo, continuité) : vraies fenêtres Windows, déplaçables sur n'importe quel écran
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url === 'about:blank' || url === '') {
      return { action: 'allow', overrideBrowserWindowOptions: {
        backgroundColor: '#0b0d11', autoHideMenuBar: true, minWidth: 320, minHeight: 160,
        webPreferences: { backgroundThrottling: false, spellcheck: false } } };
    }
    shell.openExternal(url); return { action: 'deny' };
  });
  win.webContents.on('did-create-window', child => { child.setMenu(null); wireKeys(child); });
  wireKeys(win);
}
app.setAboutPanelOptions({ applicationName: app.getName(), applicationVersion: app.getVersion(), version: '', copyright: '© 2026 Mathias-Yacine El Yazami El Hassani', credits: 'Bande rythmo & détection\nConception : Mathias-Yacine El Yazami El Hassani', authors: ['Mathias-Yacine El Yazami El Hassani'] });
app.whenReady().then(() => { buildMenu(); createWindow(); });
app.on('window-all-closed', () => app.quit());
