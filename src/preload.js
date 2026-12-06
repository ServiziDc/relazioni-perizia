'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('api', {
  versione: () => ipcRenderer.invoke('app:versione'),
  cfgLeggi: () => ipcRenderer.invoke('cfg:leggi'),
  cfgSalva: c => ipcRenderer.invoke('cfg:salva', c),
  cfgTest: c => ipcRenderer.invoke('cfg:test', c),
  scegliFile: () => ipcRenderer.invoke('file:scegli'),
  scegliCartella: () => ipcRenderer.invoke('file:cartella'),
  scegliCartellaMateriali: () => ipcRenderer.invoke('file:cartellaMateriali'),
  infoFile: p => ipcRenderer.invoke('file:info', p),
  analizza: d => ipcRenderer.invoke('ai:analizza', d),
  archStato: () => ipcRenderer.invoke('arch:stato'),
  archIndicizza: c => ipcRenderer.invoke('arch:indicizza', c),
  genera: d => ipcRenderer.invoke('doc:genera', d),
  proponiNome: d => ipcRenderer.invoke('doc:proponiNome', d),
  salvaDossier: d => ipcRenderer.invoke('doc:salvaDossier', d),
  apri: p => ipcRenderer.invoke('doc:apri', p),
  mostra: p => ipcRenderer.invoke('doc:mostra', p),
  aggControlla: () => ipcRenderer.invoke('agg:controlla'),
  aggInstalla: () => ipcRenderer.invoke('agg:installa'),
  onAvanzamento: cb => ipcRenderer.on('avanzamento', (_e, m) => cb(m)),
  onArchivi: cb => ipcRenderer.on('archivi', (_e, m) => cb(m)),
  onAggiornamento: cb => ipcRenderer.on('aggiornamento', (_e, d) => cb(d))
});

// Electron 32+ non espone piu' File.path: serve webUtils per il trascinamento.
contextBridge.exposeInMainWorld('electronPath', f => {
  try { return webUtils.getPathForFile(f); } catch { return f.path || ''; }
});
