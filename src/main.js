'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');

const { analizzaDocumenti, testConnessione } = require('./ai');
const { estraiContenuti, giornoDelSopralluogo, posizioni } = require('./extract');
const archivio = require('./archivio');
const archivi = require('./archivi');
const { generaRelazione } = require('./docfill');

const CONFIG_PATH = () => path.join(app.getPath('userData'), 'config.json');
const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
let win = null;

/* ---------- impostazioni ---------- */
function leggiConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH(), 'utf8'));
    if (raw.apiKeyCifrata && safeStorage.isEncryptionAvailable()) {
      try { raw.apiKey = safeStorage.decryptString(Buffer.from(raw.apiKeyCifrata, 'base64')); }
      catch { raw.apiKey = ''; }
    }
    if (!raw.apiKey && raw.apiKeyChiaro) raw.apiKey = raw.apiKeyChiaro;
    delete raw.apiKeyCifrata;
    delete raw.apiKeyChiaro;
    return raw;
  } catch { return {}; }
}

function scriviConfig(cfg) {
  const precedente = leggiConfig();
  const out = { ...precedente, ...cfg };

  // la chiave non si perde mai per sbaglio: se chi salva non la manda,
  // resta quella gia' registrata. Si cancella solo svuotando il campo apposta.
  const chiave = cfg.apiKey === undefined ? (precedente.apiKey || '') : String(cfg.apiKey || '');
  delete out.apiKey;
  delete out.apiKeyCifrata;
  delete out.apiKeyChiaro;
  if (chiave) {
    if (safeStorage.isEncryptionAvailable()) {
      out.apiKeyCifrata = safeStorage.encryptString(chiave).toString('base64');
    } else {
      out.apiKeyChiaro = chiave;
    }
  }
  fs.mkdirSync(path.dirname(CONFIG_PATH()), { recursive: true });
  fs.writeFileSync(CONFIG_PATH(), JSON.stringify(out, null, 2), 'utf8');
}

function configCompleta() {
  const c = leggiConfig();
  if (!c.apiKey && c.apiKeyChiaro) c.apiKey = c.apiKeyChiaro;
  // se la chiave non e' ancora stata inserita, si prende da una variabile
  // d'ambiente di Windows: serve a preparare i computer dello studio senza
  // ribattere la chiave, e senza scriverla mai nei file del progetto
  if (!c.apiKey && process.env.ANTHROPIC_API_KEY) c.apiKey = process.env.ANTHROPIC_API_KEY.trim();
  return {
    apiKey: c.apiKey || '',
    modello: c.modello || 'claude-sonnet-5-5',
    cartellaOutput: c.cartellaOutput || app.getPath('documents'),
    perito: c.perito || 'Consorti Bianucci Matteo',
    verificatore: c.verificatore || 'Ing. Fulvio Bianucci',
    citta: c.citta || 'Bergamo',
    iniziali: c.iniziali || 'M.C.B.',
    tema: c.tema || 'scuro',
    salvaDocumentazione: c.salvaDocumentazione !== false,
    modalitaSalvataggio: c.modalitaSalvataggio || 'chiedi',
    schemaCartella: c.schemaCartella || '{contraenteBreve} - {sinistroCompatto}{riapertura}',
    sottocartellaMateriali: c.sottocartellaMateriali === undefined ? '' : c.sottocartellaMateriali,
    creaZipCompagnia: c.creaZipCompagnia !== false,
    maxFoto: Number(c.maxFoto) > 0 ? Number(c.maxFoto) : 40,
    ricercaWeb: c.ricercaWeb !== false,
    maxRicerche: Number(c.maxRicerche) > 0 ? Number(c.maxRicerche) : 5,
    cartellaArchivio: c.cartellaArchivio || '',
    casiSimili: Number(c.casiSimili) > 0 ? Number(c.casiSimili) : 3
  };
}

/* ---------- finestra ---------- */
function creaFinestra() {
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 1024, minHeight: 700,
    backgroundColor: '#13161c',
    title: 'Relazioni Perizia',
    icon: path.join(__dirname, '..', 'assets', 'icona.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

app.whenReady().then(() => {
  creaFinestra();
  if (app.isPackaged) {
    autoUpdater.autoDownload = true;
    autoUpdater.checkForUpdatesAndNotify().catch(() => {});
  }
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) creaFinestra(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

/* ---------- aggiornamenti ---------- */
function stato(canale, dati) { if (win && !win.isDestroyed()) win.webContents.send(canale, dati); }
autoUpdater.on('checking-for-update', () => stato('aggiornamento', { fase: 'controllo' }));
autoUpdater.on('update-available', i => stato('aggiornamento', { fase: 'disponibile', versione: i.version }));
autoUpdater.on('update-not-available', () => stato('aggiornamento', { fase: 'aggiornato' }));
autoUpdater.on('download-progress', p => stato('aggiornamento', { fase: 'download', percento: Math.round(p.percent) }));
autoUpdater.on('update-downloaded', i => stato('aggiornamento', { fase: 'pronto', versione: i.version }));
autoUpdater.on('error', e => stato('aggiornamento', { fase: 'errore', messaggio: String(e && e.message || e) }));

ipcMain.handle('agg:controlla', async () => {
  if (!app.isPackaged) return { ok: false, messaggio: 'Controllo disponibile solo nella versione installata.' };
  try { await autoUpdater.checkForUpdates(); return { ok: true }; }
  catch (e) { return { ok: false, messaggio: String(e.message || e) }; }
});
ipcMain.handle('agg:installa', () => { autoUpdater.quitAndInstall(); });

/* ---------- IPC ---------- */
ipcMain.handle('app:versione', () => app.getVersion());
ipcMain.handle('cfg:leggi', () => configCompleta());
ipcMain.handle('cfg:salva', (_e, cfg) => { scriviConfig(cfg); return configCompleta(); });

ipcMain.handle('cfg:test', async (_e, { apiKey, modello }) => testConnessione(apiKey, modello));

ipcMain.handle('file:scegli', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Seleziona foto e documenti del sinistro',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Foto e documenti', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf', 'docx', 'doc', 'txt', 'eml', 'msg', 'zip'] },
      { name: 'Tutti i file', extensions: ['*'] }
    ]
  });
  if (r.canceled) return [];
  return r.filePaths.map(p => ({ path: p, nome: path.basename(p), dimensione: fs.statSync(p).size }));
});

ipcMain.handle('file:cartella', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});

/** elenca i file di una cartella, scendendo nelle sottocartelle */
function dentroCartella(radice, limite = 500) {
  const trovati = [];
  (function scendi(d, livello) {
    if (trovati.length >= limite || livello > 4) return;
    let voci = [];
    try { voci = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const v of voci) {
      if (trovati.length >= limite) return;
      const p = path.join(d, v.name);
      if (v.isDirectory()) scendi(p, livello + 1);
      else if (v.isFile() && !v.name.startsWith('~$') && v.name !== '.DS_Store') trovati.push(p);
    }
  })(radice, 0);
  return trovati;
}

function schedaFile(p, daArchivio) {
  const s = { path: p, nome: path.basename(p), dimensione: fs.statSync(p).size };
  if (daArchivio) s.daArchivio = daArchivio;
  return s;
}

/** cartella di lavoro dove finiscono i file tirati fuori dagli archivi */
const CARTELLA_ESTRATTI = () => {
  const d = path.join(app.getPath('userData'), 'estratti');
  fs.mkdirSync(d, { recursive: true });
  return d;
};

/**
 * Accetta file, cartelle e archivi compressi.
 * Le cartelle vengono aperte; gli archivi .zip .7z .rar vengono estratti e al
 * loro posto entrano nell'elenco i file che contenevano.
 */
ipcMain.handle('file:info', async (_e, percorsi) => {
  const out = [];
  const problemi = [];
  for (const p of percorsi) {
    try {
      const st = fs.statSync(p);
      if (st.isDirectory()) { dentroCartella(p).forEach(f => out.push(schedaFile(f))); continue; }
      if (!st.isFile()) continue;
      if (archivi.eArchivio(p)) {
        stato('avanzamento', `Apro ${path.basename(p)}…`);
        const r = await archivi.apri(p, CARTELLA_ESTRATTI());
        if (r.ok) r.file.forEach(f => out.push(schedaFile(f, path.basename(p))));
        else problemi.push(r.messaggio);
        continue;
      }
      out.push(schedaFile(p));
    } catch { /* ignorato */ }
  }
  if (problemi.length) stato('archivi', problemi);
  return out;
});

ipcMain.handle('file:cartellaMateriali', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Scegli la cartella con i materiali del sinistro',
    properties: ['openDirectory']
  });
  if (r.canceled) return [];
  return dentroCartella(r.filePaths[0]).map(schedaFile);
});

/* ---------- archivio delle perizie già fatte ---------- */
const INDICE_PATH = () => path.join(app.getPath('userData'), 'archivio.json');

function leggiIndice() {
  try { return JSON.parse(fs.readFileSync(INDICE_PATH(), 'utf8')); } catch { return null; }
}

ipcMain.handle('arch:stato', () => {
  const i = leggiIndice();
  if (!i) return { presente: false };
  return { presente: true, cartella: i.cartella, quante: i.perizie.length, aggiornato: i.aggiornato };
});

ipcMain.handle('arch:indicizza', async (_e, cartella) => {
  try {
    let scelta = cartella;
    if (!scelta) {
      const r = await dialog.showOpenDialog(win, {
        title: 'Scegli la cartella con le perizie già fatte',
        properties: ['openDirectory']
      });
      if (r.canceled) return { annullato: true };
      scelta = r.filePaths[0];
    }
    const indice = await archivio.indicizza(scelta, m => stato('avanzamento', m));
    fs.writeFileSync(INDICE_PATH(), JSON.stringify(indice), 'utf8');
    const cfg = leggiConfig();
    scriviConfig({ ...cfg, cartellaArchivio: scelta });
    return { ok: true, cartella: scelta, quante: indice.perizie.length };
  } catch (e) {
    return { ok: false, messaggio: String(e && e.message || e) };
  }
});

ipcMain.handle('ai:analizza', async (_e, { percorsi, note }) => {
  const cfg = configCompleta();
  if (!cfg.apiKey) {
    return { ok: false, senzaChiave: true, messaggio: 'Chiave API non ancora salvata: aprila in Impostazioni, incollala e premi Salva impostazioni.' };
  }
  try {
    const contenuti = await estraiContenuti(percorsi, m => stato('avanzamento', m), cfg.maxFoto);

    // data e luogo dello scatto, letti dai metadati delle foto
    const sopralluogo = giornoDelSopralluogo(contenuti.scatti);
    const luoghi = posizioni(contenuti.scatti);
    let notaScatti = '';
    if (sopralluogo) {
      notaScatti = `Dai metadati delle foto risulta che sono state scattate il ${sopralluogo.data}` +
        (sopralluogo.ore.length > 1 ? `, fra le ${sopralluogo.ore.sort()[0]} e le ${sopralluogo.ore.sort().slice(-1)[0]}` : ` alle ${sopralluogo.ore[0]}`) +
        ` (${sopralluogo.quante} scatti).` +
        (sopralluogo.altriGiorni.length ? ` Altre foto sono di: ${sopralluogo.altriGiorni.join(', ')}.` : '') +
        ` Se dai documenti non risulta una data diversa, questa è la Data 1° Sopralluogo.`;
    }
    if (luoghi.length) {
      notaScatti += `\nCoordinate rilevate dalle foto: ` +
        luoghi.slice(0, 6).map(l => `${l.lat}, ${l.lon}`).join(' · ') +
        `. Servono a confermare il luogo del sinistro: non inventare un indirizzo, usale solo se combaciano con quanto dichiarato.`;
    }

    // casi simili fra le perizie già fatte: servono da riferimento al modello
    let testoArchivio = '';
    let casiUsati = [];
    const indice = leggiIndice();
    if (indice && indice.perizie && indice.perizie.length) {
      stato('avanzamento', 'Cerco fra le perizie già fatte…');
      const accenno = {
        garanzia: /r\.?c\.?t/i.test(note || '') ? 'R.C.T.' : '',
        dinamica: `${note || ''} ${contenuti.filter(c => c.tipo === 'testo').map(c => c.testo).join(' ').slice(0, 4000)}`,
        premessaStima: '', descrizioneRischio: '', voci: []
      };
      casiUsati = archivio.simili(indice, accenno, cfg.casiSimili);
      testoArchivio = archivio.perIlModello(casiUsati);
    }

    stato('avanzamento', cfg.ricercaWeb ? 'Analisi in corso, con ricerca su internet dove serve…' : 'Analisi AI dei materiali in corso…');
    const dati = await analizzaDocumenti({
      apiKey: cfg.apiKey, modello: cfg.modello, contenuti, note, cfg,
      archivio: testoArchivio, scatti: notaScatti,
      ricercaWeb: cfg.ricercaWeb, maxRicerche: cfg.maxRicerche
    });

    // la data di restituzione e' il giorno in cui si redige il rapporto
    dati.dataRestituzione = oggiInLettere();

    // se il sopralluogo non risulta dai documenti, vale la data delle foto
    if (sopralluogo && !String(dati.dataSopralluogo || '').trim()) {
      dati.dataSopralluogo = sopralluogo.data;
      dati.daVerificare = [...(dati.daVerificare || []),
        `Data 1° Sopralluogo presa dai metadati delle foto (${sopralluogo.data}): controllala`];
    }
    return {
      ok: true, dati,
      allegatiLetti: contenuti.map(c => ({ nome: c.nome, tipo: c.tipo })),
      casiSimili: casiUsati.map(c => `${c.garanzia} — ${c.file.replace(/\.docx$/i, '')}`),
      sopralluogo: sopralluogo ? `${sopralluogo.data} (${sopralluogo.quante} foto)` : '',
      geolocalizzate: luoghi.length,
      ricerche: dati._ricerche || 0,
      metodo: dati._metodo || ''
    };
  } catch (e) {
    return { ok: false, messaggio: String(e && e.message || e) };
  }
});

/* ---------- nomi di file e cartelle ---------- */
/** la data di oggi, scritta come nei rapporti: 6 Dicembre 2026 */
function oggiInLettere() {
  const d = new Date();
  return `${d.getDate()} ${MESI[d.getMonth()]} ${d.getFullYear()}`;
}

/** toglie dal nome i caratteri che Windows non accetta */
function pulisci(nome) {
  return String(nome || '')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/, '')
    .trim()
    .slice(0, 120);
}

/** "Ciemme S.r.l." -> "Ciemme Srl", come nelle cartelle dello studio */
function formaBreve(nome) {
  return String(nome || '')
    .replace(/S\.r\.l\.s\./gi, 'Srls').replace(/S\.r\.l\./gi, 'Srl')
    .replace(/S\.p\.A\./gi, 'SpA').replace(/S\.n\.c\./gi, 'Snc')
    .replace(/S\.a\.s\./gi, 'Sas').replace(/S\.s\./gi, 'Ss')
    .replace(/\s+/g, ' ').trim();
}

function nomeDaSchema(schema, dati) {
  const oggi = new Date();
  const aaaammgg = `${oggi.getFullYear()}-${String(oggi.getMonth() + 1).padStart(2, '0')}-${String(oggi.getDate()).padStart(2, '0')}`;
  const valori = {
    data: aaaammgg,
    anno: String(oggi.getFullYear()),
    mese: MESI[oggi.getMonth()],
    sinistro: dati.sinistro || 'senza numero',
    sinistroCompatto: String(dati.sinistro || '').replace(/\D/g, '') || 'senza numero',
    contraenteBreve: formaBreve(dati.contraente) || 'senza contraente',
    riapertura: dati.riapertura ? '_riapertura' : '',
    polizza: dati.polizza || '',
    contraente: dati.contraente || 'senza contraente',
    controparte: dati.controparte || '',
    compagnia: dati.compagnia || '',
    garanzia: dati.garanzia || '',
    perito: configCompleta().perito
  };
  const testo = String(schema).replace(/\{(\w+)\}/g, (_, k) => valori[k] !== undefined ? valori[k] : '');
  return pulisci(testo) || 'Perizia';
}

/** se la cartella esiste gia', aggiunge (2), (3)... invece di sovrascrivere */
function cartellaLibera(padre, nome) {
  let tentativo = path.join(padre, nome);
  let i = 2;
  while (fs.existsSync(tentativo)) {
    tentativo = path.join(padre, `${nome} (${i})`);
    i += 1;
  }
  return tentativo;
}

ipcMain.handle('doc:proponiNome', (_e, dati) => {
  const cfg = configCompleta();
  return {
    cartellaPadre: cfg.cartellaOutput,
    nomeCartella: nomeDaSchema(cfg.schemaCartella, dati),
    nomeFile: nomeDaSchema(cfg.schemaCartella, dati) + '.docx',
    copiaMateriali: cfg.salvaDocumentazione,
    modalita: cfg.modalitaSalvataggio,
    creaZip: cfg.creaZipCompagnia
  };
});

/** crea la cartella del fascicolo, vi scrive la relazione e copia i materiali */
ipcMain.handle('doc:salvaDossier', async (_e, { dati, cartellaPadre, nomeCartella, nomeFile, percorsi, copiaMateriali, allegatiZip, creaZip }) => {
  const cfg = configCompleta();
  try {
    if (!fs.existsSync(cartellaPadre)) {
      return { ok: false, messaggio: `La cartella "${cartellaPadre}" non esiste piu'. Scegline un'altra.` };
    }
    const cartella = cartellaLibera(cartellaPadre, pulisci(nomeCartella) || 'Perizia');
    fs.mkdirSync(cartella, { recursive: true });

    const nome = pulisci(nomeFile || 'Rapporto di perizia');
    const percorsoDocx = path.join(cartella, nome.toLowerCase().endsWith('.docx') ? nome : nome + '.docx');
    const buffer = await generaRelazione(dati, cfg, path.join(__dirname, '..', 'templates'));
    fs.writeFileSync(percorsoDocx, buffer);

    let copiati = 0;
    const nonCopiati = [];
    if (copiaMateriali && Array.isArray(percorsi) && percorsi.length) {
      // sottocartella vuota: i materiali stanno accanto al Word, come nei fascicoli dello studio
      const sotto = pulisci(cfg.sottocartellaMateriali);
      const dentro = sotto ? path.join(cartella, sotto) : cartella;
      if (sotto) fs.mkdirSync(dentro, { recursive: true });
      // il Word e lo ZIP del fascicolo non devono mai essere sovrascritti da un materiale
      const usati = new Set([
        path.basename(percorsoDocx).toLowerCase(),
        (path.basename(cartella) + '.zip').toLowerCase()
      ]);
      for (const p of percorsi) {
        try {
          let base = path.basename(p);
          if (usati.has(base.toLowerCase())) {
            const est = path.extname(base);
            const radice = path.basename(base, est);
            let i = 2;
            while (usati.has(`${radice} (${i})${est}`.toLowerCase())) i += 1;
            base = `${radice} (${i})${est}`;
          }
          usati.add(base.toLowerCase());
          fs.copyFileSync(p, path.join(dentro, base));
          copiati += 1;
        } catch (e) {
          nonCopiati.push(`${path.basename(p)}: ${e.message}`);
        }
      }
    }
    /* pacchetto da inviare alla compagnia: il Word piu' gli allegati scelti,
       con lo stesso nome della cartella, come nei fascicoli dello studio */
    let percorsoZip = null;
    if (creaZip) {
      try {
        const JSZip = require('jszip');
        const zip = new JSZip();
        zip.file(path.basename(percorsoDocx), fs.readFileSync(percorsoDocx));
        for (const a of (allegatiZip || [])) {
          try { zip.file(path.basename(a), fs.readFileSync(a)); } catch { /* saltato */ }
        }
        percorsoZip = path.join(cartella, path.basename(cartella) + '.zip');
        fs.writeFileSync(percorsoZip, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
      } catch (e) {
        percorsoZip = null;
      }
    }

    return { ok: true, cartella, percorsoDocx, percorsoZip, copiati, nonCopiati };
  } catch (e) {
    return { ok: false, messaggio: `${String(e && e.message || e)} (modello: ${cfg.modello})` };
  }
});

ipcMain.handle('doc:genera', async (_e, dati) => {
  const cfg = configCompleta();
  try {
    const nomeFile = (dati.nomeFile || `Perizia_${(dati.contraente || 'relazione').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_')}_${(dati.sinistro || '').replace(/[^\w-]/g, '')}`) + '.docx';
    const predefinito = path.join(cfg.cartellaOutput, nomeFile);
    const r = await dialog.showSaveDialog(win, {
      title: 'Salva la relazione',
      defaultPath: predefinito,
      filters: [{ name: 'Documento Word', extensions: ['docx'] }]
    });
    if (r.canceled) return { ok: false, annullato: true };
    const buffer = await generaRelazione(dati, cfg, path.join(__dirname, '..', 'templates'));
    fs.writeFileSync(r.filePath, buffer);
    return { ok: true, percorso: r.filePath };
  } catch (e) {
    return { ok: false, messaggio: String(e && e.message || e) };
  }
});

ipcMain.handle('doc:apri', (_e, percorso) => shell.openPath(percorso));
ipcMain.handle('doc:mostra', (_e, percorso) => shell.showItemInFolder(percorso));
