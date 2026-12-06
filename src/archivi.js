'use strict';
/**
 * Archivi compressi fra i materiali.
 * Quando si trascina uno .zip, .7z o .rar il programma lo apre, ne tira fuori
 * i file in una cartella temporanea e li mette nell'elenco dei materiali come
 * se fossero stati trascinati uno per uno: così finiscono nell'analisi, nella
 * copia dentro il fascicolo e nella scelta degli allegati per la compagnia.
 */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const ESTENSIONI = ['.zip', '.7z', '.rar', '.tar', '.gz', '.tgz'];
const SCARTA = /^(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini|~\$)/i;
const LIMITE_FILE = 300;
const LIMITE_BYTE = 600 * 1024 * 1024;

const eArchivio = p => ESTENSIONI.includes(path.extname(p).toLowerCase());

/** il 7za che arriva con electron-builder: apre 7z, rar e tutto il resto */
function percorso7za() {
  try {
    const p = require('7zip-bin').path7za;
    // dentro il pacchetto installato i binari stanno fuori dall'asar
    const reale = p.replace('app.asar', 'app.asar.unpacked');
    if (fs.existsSync(reale)) return reale;
    if (fs.existsSync(p)) return p;
  } catch { /* non disponibile */ }
  return null;
}

function elencaFile(radice) {
  const out = [];
  (function scendi(d, liv) {
    if (liv > 6 || out.length >= LIMITE_FILE) return;
    let voci = [];
    try { voci = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const v of voci) {
      if (SCARTA.test(v.name)) continue;
      const p = path.join(d, v.name);
      if (v.isDirectory()) scendi(p, liv + 1);
      else if (v.isFile()) out.push(p);
      if (out.length >= LIMITE_FILE) return;
    }
  })(radice, 0);
  return out;
}

/** estrae con JSZip: va bene per gli .zip, che sono il caso normale */
async function estraiZip(archivio, destinazione) {
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(fs.readFileSync(archivio));
  let byte = 0;
  const nomi = Object.keys(zip.files).filter(n => !zip.files[n].dir && !SCARTA.test(path.basename(n)));
  for (const n of nomi.slice(0, LIMITE_FILE)) {
    const dati = await zip.files[n].async('nodebuffer');
    byte += dati.length;
    if (byte > LIMITE_BYTE) break;
    // niente percorsi che escono dalla cartella di destinazione
    const sicuro = path.join(destinazione, n.split(/[\\/]/).filter(x => x && x !== '..').join(path.sep));
    fs.mkdirSync(path.dirname(sicuro), { recursive: true });
    fs.writeFileSync(sicuro, dati);
  }
}

/** estrae con 7za: serve per 7z, rar e gli archivi che JSZip non apre */
function estrai7z(archivio, destinazione) {
  const bin = percorso7za();
  if (!bin) return Promise.reject(new Error('formato non supportato su questo computer'));
  return new Promise((risolvi, rifiuta) => {
    execFile(bin, ['x', archivio, '-o' + destinazione, '-y', '-bso0', '-bsp0'], { timeout: 180000 }, err => {
      if (err && !fs.existsSync(destinazione)) rifiuta(new Error('archivio non apribile o protetto da password'));
      else risolvi();
    });
  });
}

/**
 * Apre un archivio e restituisce i file che conteneva.
 * @returns {Promise<{ok:boolean, file?:string[], messaggio?:string}>}
 */
async function apri(archivio, cartellaLavoro) {
  const base = path.basename(archivio, path.extname(archivio)).replace(/[^\w\s-]/g, '').trim() || 'archivio';
  const destinazione = path.join(cartellaLavoro, `${base}-${Date.now()}`);
  fs.mkdirSync(destinazione, { recursive: true });
  const ext = path.extname(archivio).toLowerCase();
  try {
    if (ext === '.zip') {
      try { await estraiZip(archivio, destinazione); }
      catch { await estrai7z(archivio, destinazione); }   // zip strani o cifrati
    } else {
      await estrai7z(archivio, destinazione);
    }
    const file = elencaFile(destinazione);
    if (!file.length) return { ok: false, messaggio: `"${path.basename(archivio)}" non contiene file leggibili.` };
    return { ok: true, file, destinazione };
  } catch (e) {
    return { ok: false, messaggio: `"${path.basename(archivio)}": ${e.message}` };
  }
}

module.exports = { eArchivio, apri, ESTENSIONI };
