// Pont minimal et sûr entre la page et Windows : enregistrer / ouvrir un projet sur le disque
const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('rsNative', {
  saveProject: (path, data, suggested) => ipcRenderer.invoke('rs:save-project', path, data, suggested),
  openProject: () => ipcRenderer.invoke('rs:open-project'),
  openProjectPath: (p) => ipcRenderer.invoke('rs:open-project-path', p),
  saveFiles: (files) => ipcRenderer.invoke('rs:save-files', files),
  readAsset: (name) => ipcRenderer.invoke('rs:read-asset', name),
  // copie de lecture (ProRes…) : chemin du fichier choisi, conversion, progression, annulation
  pathOf: (file) => { try { if (file && file.__path) return file.__path; return webUtils.getPathForFile(file); } catch (e) { return ''; } },
  statFile: (p) => ipcRenderer.invoke('rs:stat-file', p),
  audioStart: (p, i) => ipcRenderer.invoke('rs:audio-start', p, i),
  readRange: (p, a, b) => ipcRenderer.invoke('rs:read-range', p, a, b),
  makeProxy: (p) => ipcRenderer.invoke('rs:make-proxy', p),
  cancelProxy: () => ipcRenderer.invoke('rs:cancel-proxy'),
  readCopy: (p) => ipcRenderer.invoke('rs:read-copy', p),
  clipWrite: (t) => { try { ipcRenderer.send('rs:clip-write', String(t || '')); return true; } catch (e) { return false; } },
  clipRead: () => { try { return ipcRenderer.sendSync('rs:clip-read') || ''; } catch (e) { return ''; } },
  extractAudio: (src, idx) => ipcRenderer.invoke('rs:extract-audio', src, idx),
  probeAudio: (p) => ipcRenderer.invoke('rs:probe-audio', p),
  fixAudio: (p) => ipcRenderer.invoke('rs:fix-audio', p),
  reveal: (p) => ipcRenderer.invoke('rs:reveal', p),
  onProxyProgress: (cb) => { const f = (e, v) => cb(v); ipcRenderer.on('rs:proxy-progress', f); return () => ipcRenderer.removeListener('rs:proxy-progress', f); },
  micAccess: () => ipcRenderer.invoke('rs:mic-access'),
  quit: () => ipcRenderer.invoke('rs:quit'),
  setLang: (v) => ipcRenderer.invoke('rs:set-lang', v),
  platform: process.platform
});
