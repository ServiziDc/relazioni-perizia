'use strict';
/**
 * Archivio delle perizie già fatte.
 * Legge i rapporti .docx che lo studio ha prodotto, ne ricava un indice
 * (dinamica, voci di stima con gli importi, osservazioni) e, davanti a un
 * sinistro nuovo, ritrova i casi più simili da dare in esempio al modello.
 * Tutto in locale: i rapporti non escono dal computer, viaggia solo
 * l'estratto dei casi somiglianti insieme alla richiesta di analisi.
 */
const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');

/* ---------- lettura del .docx ---------- */
const decodifica = t => t
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** paragrafi del documento, con le tabulazioni conservate */
async function paragrafi(percorso) {
  const zip = await JSZip.loadAsync(fs.readFileSync(percorso));
  const file = zip.file('word/document.xml');
  if (!file) return [];
  const xml = await file.async('string');
  const out = [];
  const re = /<w:p\b[^>]*\/>|<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
  let m;
  while ((m = re.exec(xml)) !== null) {
    const pezzo = m[0];
    let testo = '';
    pezzo.replace(/<w:tab\/>|<w:br\/>|<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g, (tutto, t) => {
      testo += tutto.startsWith('<w:tab') ? '\t' : (tutto.startsWith('<w:br') ? '\n' : decodifica(t));
      return '';
    });
    out.push(testo);
  }
  return out;
}

/* ---------- estrazione dei campi ---------- */
const valore = (ps, etichetta) => {
  const r = ps.find(p => p.replace(/^\s+/, '').startsWith(etichetta));
  return r ? r.split(':').slice(1).join(':').trim() : '';
};

function sezione(ps, titolo, fine) {
  const i = ps.findIndex(p => new RegExp(`^\\s*\\d+\\)\\s*[–-]?\\s*${titolo}`, 'i').test(p.trim()));
  if (i < 0) return [];
  const out = [];
  for (let j = i + 1; j < ps.length; j++) {
    const t = ps[j].trim();
    if (new RegExp(`^\\d+\\)\\s*[–-]?\\s*${fine}`, 'i').test(t)) break;
    if (/^\d+\)\s/.test(t) && !/^\d+\)\s*[–-]/.test(t)) break;
    if (t) out.push(ps[j]);
  }
  return out;
}

const IMPORTO = /^(.*?)\t+[€“"]\t+(-?[\d.]+,\d\d)\s*$/;

function stima(ps) {
  const righe = sezione(ps, 'Stima del danno', 'Osservazioni');
  const voci = [];
  let totale = null, etichetta = '';
  let sospeso = [], lavorazione = '';
  for (const r of righe) {
    const m = r.match(IMPORTO);
    if (!m) {
      const t = r.trim();
      // la riga numerata "1) – ..." e' la lavorazione introduttiva, non una voce
      if (/^\d+\)/.test(t)) { lavorazione = (lavorazione ? lavorazione + ' ' : '') + t; continue; }
      if (t && !/^[-=]/.test(t)) sospeso.push(t);
      continue;
    }
    const testa = (sospeso.join(' ') + ' ' + m[1]).replace(/\s+/g, ' ').trim();
    sospeso = [];
    const importo = Number(m[2].replace(/\./g, '').replace(',', '.'));
    if (/danno (risarcibile|conservativo)/i.test(testa)) { totale = importo; etichetta = testa; }
    else if (testa) voci.push({ descrizione: testa, importo });
  }
  return { voci, totale, etichetta, lavorazione };
}

async function leggiPerizia(percorso) {
  const ps = await paragrafi(percorso);
  if (!ps.length) return null;
  const garanzia = valore(ps, 'Garanzia');
  if (!garanzia) return null;
  const { voci, totale, etichetta, lavorazione } = stima(ps);
  return {
    file: path.basename(percorso),
    garanzia,
    contraente: valore(ps, 'Contraente'),
    controparte: valore(ps, 'Controparte'),
    dataSinistro: valore(ps, 'Data sinistro'),
    luogo: (sezione(ps, 'Luogo del sinistro', 'Valore|Descrizione')[0] || '').trim(),
    descrizioneRischio: (sezione(ps, 'Descrizione del rischio', 'Valore')[0] || '').trim(),
    garanzieInteressate: (sezione(ps, 'Garanzie di polizza', 'Franchigie')[0] || '').trim(),
    dinamica: sezione(ps, 'Modalit', 'Compatibilit|Stima|Dati veicolo').join(' ').replace(/\s+/g, ' ').trim(),
    compatibilita: sezione(ps, 'Compatibilit', 'Dati veicolo|Stima').join(' ').replace(/\s+/g, ' ').trim(),
    premessaStima: (sezione(ps, 'Stima del danno', 'Osservazioni')[0] || '').trim(),
    voci, totale, etichetta, lavorazione,
    osservazioni: sezione(ps, 'Osservazioni', 'Allegati').map(x => x.trim()).filter(Boolean)
  };
}

/* ---------- indice ---------- */
async function indicizza(cartella, avanzamento = () => {}) {
  const trovati = [];
  (function scendi(d, liv) {
    if (liv > 4) return;
    let voci = [];
    try { voci = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const v of voci) {
      const p = path.join(d, v.name);
      if (v.isDirectory()) scendi(p, liv + 1);
      else if (v.isFile() && v.name.toLowerCase().endsWith('.docx') && !v.name.startsWith('~$')) trovati.push(p);
    }
  })(cartella, 0);

  const perizie = [];
  for (let i = 0; i < trovati.length; i++) {
    avanzamento(`Leggo le perizie già fatte… ${i + 1} di ${trovati.length}`);
    try {
      const p = await leggiPerizia(trovati[i]);
      if (p && (p.dinamica || p.voci.length)) perizie.push(p);
    } catch { /* un file illeggibile non ferma l'indicizzazione */ }
  }
  return { cartella, aggiornato: new Date().toISOString(), perizie };
}

/* ---------- ricerca dei casi simili ---------- */
const VUOTE = new Set(('il lo la i gli le un uno una di a da in con su per tra fra del dello della dei degli delle al allo alla ai agli alle dal dalla dai nel nella nei negli nelle sul sulla sui con e o ma che si non come piu meno anche quando dove cui ogni tutti tutte essere stato stata veniva veniva era sono abbiamo risulta risultano suo sua loro nostro vostro signor sig sigra presso circa oltre altro altra').split(' '));

function parole(testo) {
  return String(testo || '').toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(p => p.length > 3 && !VUOTE.has(p));
}

/** punteggio di somiglianza fra il sinistro in corso e una perizia d'archivio */
function punteggio(nuovo, vecchio) {
  const a = new Set(parole(`${nuovo.dinamica} ${nuovo.premessaStima} ${nuovo.descrizioneRischio} ${(nuovo.voci || []).map(v => v.descrizione).join(' ')}`));
  const b = new Set(parole(`${vecchio.dinamica} ${vecchio.premessaStima} ${vecchio.descrizioneRischio} ${vecchio.voci.map(v => v.descrizione).join(' ')}`));
  if (!a.size || !b.size) return 0;
  let comuni = 0;
  for (const p of a) if (b.has(p)) comuni += 1;
  const somiglianza = comuni / Math.sqrt(a.size * b.size);
  const stessaGaranzia = (nuovo.garanzia || '').slice(0, 6).toUpperCase() === (vecchio.garanzia || '').slice(0, 6).toUpperCase();
  return somiglianza * (stessaGaranzia ? 1.6 : 1);
}

function simili(indice, nuovo, quanti = 3) {
  if (!indice || !indice.perizie) return [];
  return indice.perizie
    .map(p => ({ p, s: punteggio(nuovo, p) }))
    .filter(x => x.s > 0.08)
    .sort((a, b) => b.s - a.s)
    .slice(0, quanti)
    .map(x => x.p);
}

/** gli stessi casi, scritti in forma compatta da allegare alla richiesta */
function perIlModello(casi) {
  if (!casi.length) return '';
  const euro = n => (Number(n) || 0).toLocaleString('it-IT', { minimumFractionDigits: 2 });
  const pezzi = casi.map((c, i) => {
    const voci = c.voci.map(v => `   ${v.descrizione} — € ${euro(v.importo)}`).join('\n');
    return `--- Caso ${i + 1} (${c.garanzia}, ${c.file}) ---
Dinamica: ${c.dinamica.slice(0, 700)}
${c.compatibilita ? 'Compatibilità: ' + c.compatibilita.slice(0, 400) + '\n' : ''}Stima: ${c.premessaStima}
${c.lavorazione ? '   ' + c.lavorazione + '\n' : ''}${voci}
   ${c.etichetta || 'Totale'} — € ${euro(c.totale)}
Osservazioni:
${c.osservazioni.map(o => '   ' + o).join('\n')}`;
  });
  return `PERIZIE GIÀ FATTE DALLO STUDIO SU CASI SIMILI.
Servono come riferimento per il registro delle osservazioni, per le voci di stima tipiche e per l'ordine di grandezza degli importi. NON copiare nomi, targhe, IBAN, date o importi di questi casi: appartengono ad altri sinistri. Usa solo il modo di impostare la stima e di scrivere le note.

${pezzi.join('\n\n')}`;
}

module.exports = { indicizza, simili, perIlModello, leggiPerizia };
