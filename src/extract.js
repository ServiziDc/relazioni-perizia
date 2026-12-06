'use strict';
const fs = require('fs');
const path = require('path');
const { nativeImage } = require('electron');

const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];

const IMG = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };
const TESTO = ['.txt', '.eml', '.md', '.csv'];
const LATO_MAX = 1568;            // lato massimo utile alla lettura delle foto
const PDF_MAX = 28 * 1024 * 1024;

/* ---------- metadati delle foto (EXIF) ---------- */
/**
 * Data di scatto, coordinate e apparecchio, letti dai metadati della foto.
 * La data arriva dalla macchina nel formato "2026:10:26 10:14:03": si usa
 * così com'è, senza conversioni di fuso, perché è l'ora dell'orologio della
 * fotocamera, cioè quella del sopralluogo.
 */
async function metadati(buffer) {
  try {
    const exifr = require('exifr');
    const g = await exifr.parse(buffer, { reviveValues: false, tiff: true, exif: true, gps: true });
    if (!g) return null;
    const grezza = g.DateTimeOriginal || g.CreateDate || g.ModifyDate || '';
    const m = String(grezza).match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})/);
    const out = { apparecchio: [g.Make, g.Model].filter(Boolean).join(' ').trim() };
    if (m) {
      out.anno = Number(m[1]); out.mese = Number(m[2]); out.giorno = Number(m[3]);
      out.ora = `${m[4]}:${m[5]}`;
      out.iso = `${m[1]}-${m[2]}-${m[3]}`;
      out.data = `${out.giorno} ${MESI[out.mese - 1]} ${out.anno}`;
    }
    const pos = await require('exifr').gps(buffer).catch(() => null);
    if (pos && typeof pos.latitude === 'number') {
      out.lat = Number(pos.latitude.toFixed(5));
      out.lon = Number(pos.longitude.toFixed(5));
    }
    return (out.data || out.lat !== undefined) ? out : null;
  } catch {
    return null;
  }
}

/* ---------- foto ---------- */
function fotoRidotta(buffer, ext) {
  if (ext === '.gif' || ext === '.webp') return { base64: buffer.toString('base64'), mime: MIME[ext] };
  try {
    let img = nativeImage.createFromBuffer(buffer);
    if (img.isEmpty()) return { base64: buffer.toString('base64'), mime: MIME[ext] || 'image/jpeg' };
    const { width, height } = img.getSize();
    const lato = Math.max(width, height);
    if (lato > LATO_MAX) {
      const f = LATO_MAX / lato;
      img = img.resize({ width: Math.round(width * f), height: Math.round(height * f), quality: 'good' });
    }
    return { base64: img.toJPEG(82).toString('base64'), mime: 'image/jpeg' };
  } catch {
    return { base64: buffer.toString('base64'), mime: MIME[ext] || 'image/jpeg' };
  }
}

/* ---------- messaggi di Outlook (.msg) ---------- */
function leggiMsg(buffer) {
  const CFB = require('cfb');
  const c = CFB.read(buffer, { type: 'buffer' });
  const prendi = sigla => {
    const i = c.FullPaths.findIndex(p => p.endsWith(sigla));
    if (i < 0) return null;
    const b = Buffer.from(c.FileIndex[i].content);
    return sigla.endsWith('001F') ? b.toString('utf16le') : b.toString('latin1');
  };
  const oggetto = prendi('__substg1.0_0037001F') || prendi('__substg1.0_0037001E') || '';
  const mittente = prendi('__substg1.0_0C1A001F') || prendi('__substg1.0_0C1A001E') || '';
  const corpo = prendi('__substg1.0_1000001F') || prendi('__substg1.0_1000001E') || '';

  // allegati del messaggio, con il loro nome
  const allegati = [];
  const cartelle = new Set();
  c.FullPaths.forEach(p => { const m = p.match(/(__attach_version1\.0_#[0-9A-F]+)\//); if (m) cartelle.add(m[1]); });
  for (const cart of cartelle) {
    const indiceNome = c.FullPaths.findIndex(p => p.includes(cart) && (p.endsWith('__substg1.0_3707001F') || p.endsWith('__substg1.0_3704001F')));
    const indiceDati = c.FullPaths.findIndex(p => p.includes(cart) && p.endsWith('__substg1.0_37010102'));
    if (indiceDati < 0) continue;
    const nome = indiceNome >= 0 ? Buffer.from(c.FileIndex[indiceNome].content).toString('utf16le') : 'allegato';
    allegati.push({ nome, buffer: Buffer.from(c.FileIndex[indiceDati].content) });
  }
  return { oggetto, mittente, corpo, allegati };
}

/* ---------- un singolo file, già in memoria ---------- */
async function daBuffer(nome, buffer, etichetta, out, conta) {
  const ext = path.extname(nome).toLowerCase();
  const titolo = etichetta ? `${etichetta} › ${nome}` : nome;

  if (IMG.includes(ext)) {
    if (conta.foto >= conta.maxFoto) { conta.saltate.push(nome); return; }
    conta.foto += 1;
    const meta = await metadati(buffer);
    if (meta) {
      conta.scatti.push({ nome, ...meta });
      const pezzi = [];
      if (meta.data) pezzi.push(`scattata il ${meta.data} alle ${meta.ora}`);
      if (meta.lat !== undefined) pezzi.push(`coordinate ${meta.lat}, ${meta.lon}`);
      if (meta.apparecchio) pezzi.push(meta.apparecchio);
      out.push({ nome: titolo, tipo: 'nota', testo: `Foto "${nome}" — ${pezzi.join(' · ')}` });
    }
    const { base64, mime } = fotoRidotta(buffer, ext);
    out.push({ nome: titolo, tipo: 'foto', mime, base64 });
    return;
  }
  if (ext === '.pdf') {
    if (buffer.length > PDF_MAX) { out.push({ nome: titolo, tipo: 'nota', testo: `Il PDF "${nome}" supera i 28 MB e non è stato analizzato.` }); return; }
    out.push({ nome: titolo, tipo: 'pdf', base64: buffer.toString('base64') });
    return;
  }
  if (ext === '.docx') {
    const mammoth = require('mammoth');
    const { value } = await mammoth.extractRawText({ buffer });
    out.push({ nome: titolo, tipo: 'testo', testo: value.trim() });
    return;
  }
  if (ext === '.msg') {
    const m = leggiMsg(buffer);
    out.push({
      nome: titolo, tipo: 'testo',
      testo: `Messaggio di posta\nDa: ${m.mittente}\nOggetto: ${m.oggetto}\n\n${m.corpo.trim()}`
    });
    for (const a of m.allegati) await daBuffer(a.nome, a.buffer, `${nome} (allegato)`, out, conta);
    return;
  }
  if (ext === '.zip') {
    const JSZip = require('jszip');
    const zip = await JSZip.loadAsync(buffer);
    const nomi = Object.keys(zip.files).filter(n => !zip.files[n].dir);
    for (const n of nomi) {
      const e = path.extname(n).toLowerCase();
      if (![...IMG, '.pdf', '.docx', '.txt', '.eml', '.msg'].includes(e)) continue;
      const b = await zip.files[n].async('nodebuffer');
      await daBuffer(path.basename(n), b, `${nome}`, out, conta);
    }
    return;
  }
  if (TESTO.includes(ext)) {
    out.push({ nome: titolo, tipo: 'testo', testo: buffer.toString('utf8').slice(0, 200000) });
    return;
  }
  out.push({ nome: titolo, tipo: 'nota', testo: `Formato di "${nome}" non analizzabile.` });
}

/**
 * Prepara i materiali per l'analisi.
 * Legge foto, PDF (anche scansionati), Word, messaggi di Outlook con i loro
 * allegati e archivi .zip, guardandoci dentro.
 */
async function estraiContenuti(percorsi, avanzamento = () => {}, maxFoto = 40) {
  const out = [];
  const conta = { foto: 0, maxFoto, saltate: [], scatti: [] };
  for (const p of percorsi) {
    const nome = path.basename(p);
    avanzamento(`Lettura di ${nome}…`);
    try {
      if (path.extname(p).toLowerCase() === '.doc') {
        out.push({ nome, tipo: 'nota', testo: `Il file "${nome}" è in vecchio formato .doc: convertilo in .docx o PDF.` });
        continue;
      }
      await daBuffer(nome, fs.readFileSync(p), '', out, conta);
    } catch (e) {
      out.push({ nome, tipo: 'nota', testo: `Errore nella lettura di "${nome}": ${e.message}` });
    }
  }
  if (conta.saltate.length) {
    out.push({
      nome: 'avviso', tipo: 'nota',
      testo: `Analizzate le prime ${conta.maxFoto} foto; non analizzate: ${conta.saltate.join(', ')}.`
    });
  }
  out.scatti = conta.scatti;
  return out;
}

/**
 * Il giorno in cui è stato fatto il sopralluogo, dedotto dalle foto:
 * si prende la data che ricorre su più scatti.
 */
function giornoDelSopralluogo(scatti) {
  const conteggio = new Map();
  for (const s of (scatti || [])) {
    if (!s.iso) continue;
    const v = conteggio.get(s.iso) || { iso: s.iso, data: s.data, quante: 0, ore: [] };
    v.quante += 1;
    v.ore.push(s.ora);
    conteggio.set(s.iso, v);
  }
  if (!conteggio.size) return null;
  const giorni = [...conteggio.values()].sort((a, b) => b.quante - a.quante || (a.iso < b.iso ? -1 : 1));
  return { ...giorni[0], altriGiorni: giorni.slice(1).map(g => g.data) };
}

/** le posizioni rilevate, per capire dove sono state scattate le foto */
function posizioni(scatti) {
  return (scatti || []).filter(s => s.lat !== undefined)
    .map(s => ({ nome: s.nome, lat: s.lat, lon: s.lon }));
}

module.exports = { estraiContenuti, giornoDelSopralluogo, posizioni };
