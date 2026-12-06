'use strict';
/**
 * Riempie i template .docx dello studio, che sono i rapporti reali con i soli
 * valori sostituiti da segnaposto. Nessun paragrafo viene ricostruito: si
 * modifica solo il testo dentro i run esistenti, quindi font, tabulazioni,
 * stili, immagini e margini restano identici all'originale.
 */
const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');

/* ---------- utilità ---------- */
const esc = s => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];

/** la data di oggi, come la scrive lo studio */
function oggiInLettere() {
  const d = new Date();
  return `${d.getDate()} ${MESI[d.getMonth()]} ${d.getFullYear()}`;
}

function euro(n) {
  const v = Math.abs(Number(n) || 0).toFixed(2).split('.');
  return (Number(n) < 0 ? '-' : '') + v[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + v[1];
}

/* Larghezze approssimate del Bookman Old Style a 10 pt, in twip.
   Servono a decidere quante tabulazioni mettere perché simbolo e importo
   cadano sulle stesse colonne usate nei rapporti originali. */
const STRETTI = "iljt.,;:!|'`()[]-/ ";
function larghezzaCarattere(c) {
  if (c === ' ') return 64;
  if (c === 'm' || c === 'M') return 185;
  if (c === 'w' || c === 'W') return 160;
  if ("iljI.,;:!|'`".includes(c)) return 44;
  if ('ft()[]-/'.includes(c)) return 72;
  if (c >= 'A' && c <= 'Z') return 136;
  return 115;
}
const larghezza = t => [...String(t)].reduce((s, c) => s + larghezzaCarattere(c), 0);

/** quante tabulazioni servono per passare da `pos` alla colonna `bersaglio` */
function tabulazioni(pos, stop, bersaglio) {
  const utili = stop.filter(s => s > pos && s <= bersaglio);
  return utili.length || 1;
}

/** posizione raggiunta da una stringa che contiene tabulazioni */
function posizione(testo, stop) {
  let pos = 0;
  for (const c of testo) {
    if (c === '\t') {
      const prossimo = stop.find(s => s > pos);
      pos = prossimo === undefined ? pos + 567 : prossimo;
    } else pos += larghezzaCarattere(c);
  }
  return pos;
}

/** costruisce una riga 'descrizione .... € 1.234,56' con le tabulazioni giuste */
function rigaImporto(mod, indent, descrizione, simbolo, importo) {
  const testa = indent + descrizione;
  const pos = posizione(testa, mod.tabulazioni);
  const t1 = '\t'.repeat(tabulazioni(pos, mod.tabulazioni, mod.colonnaSimbolo));
  const dopoSimbolo = posizione(testa + t1 + simbolo, mod.tabulazioni);
  const t2 = '\t'.repeat(tabulazioni(dopoSimbolo, mod.tabulazioni, mod.colonnaImporto));
  return testa + t1 + simbolo + t2 + importo;
}

/** testo di un paragrafo XML (solo i <w:t>) */
function testoP(xml) {
  const out = [];
  xml.replace(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g, (_, t) => { out.push(t); return ''; });
  return out.join('')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

/** converte un valore in XML da mettere dentro un <w:t>: \n -> interruzione, \t -> tabulazione */
function valoreXml(v) {
  return esc(v)
    .split('\n').join('</w:t><w:br/><w:t xml:space="preserve">')
    .split('\t').join('</w:t><w:tab/><w:t xml:space="preserve">');
}

/** sostituisce un segnaposto dentro il paragrafo, tenendo il run che lo contiene */
function metti(xml, segnaposto, valore) {
  if (!xml.includes(segnaposto)) return xml;
  return xml.split(segnaposto).join(valoreXml(valore == null ? '' : String(valore)));
}

/* ---------- divisione in paragrafi ---------- */
const RE_P = /<w:p\b[^>]*\/>|<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;

function dividi(xml) {
  const corpo = xml.match(/<w:body\b[^>]*>([\s\S]*)<\/w:body>/);
  const pezzi = [];
  let ultimo = 0, m;
  const dentro = corpo ? corpo[1] : xml;
  const offset = corpo ? xml.indexOf(corpo[1]) : 0;
  RE_P.lastIndex = 0;
  while ((m = RE_P.exec(dentro)) !== null) {
    if (m.index > ultimo) pezzi.push({ fisso: dentro.slice(ultimo, m.index) });
    pezzi.push({ p: m[0] });
    ultimo = m.index + m[0].length;
  }
  pezzi.push({ fisso: dentro.slice(ultimo) });
  return {
    pezzi,
    ricomponi: () => xml.slice(0, offset) + pezzi.map(x => x.p || x.fisso).join('') + xml.slice(offset + dentro.length)
  };
}

/* ---------- riempimento ---------- */
/* campi in cui una riga vuota separa due capoversi (paragrafi distinti) */
const CAPOVERSI = ['dinamica', 'note', 'compatibilita', 'descrizioneRischio',
  'garanzieInteressate', 'lavorazione', 'luogo', 'franchigie'];
/* campi in cui OGNI riga e' un paragrafo a se', come nei rapporti originali */
const RIGHE = ['contropartreDettaglio', 'premessaStima', 'veicoloRighe', 'frasiChiusura'];

function righeVeicolo(v = {}) {
  const r = [];
  if (v.marcaModello) r.push(`Marca e modello: ${v.marcaModello}`);
  if (v.targa) r.push(`Targa: ${v.targa}`);
  if (v.immatricolazione) r.push(`Prima immatricolazione: ${v.immatricolazione}`);
  if (v.valoreAnte) r.push(`Valore veicolo ante sinistro: ${v.valoreAnte}`);
  return r.join('\n');
}

async function generaRelazione(dati, cfg, cartellaTemplate) {
  const modelli = JSON.parse(fs.readFileSync(path.join(cartellaTemplate, 'modelli.json'), 'utf8'));
  const chiave = (dati.garanzia || '').toUpperCase().match(/R\.?C\.?[TG]/) ? 'rct' : 'rca';
  const mod = modelli[dati.modelloRapporto && modelli[dati.modelloRapporto] ? dati.modelloRapporto : chiave];

  const zip = await JSZip.loadAsync(fs.readFileSync(path.join(cartellaTemplate, mod.file)));
  const originale = await zip.file('word/document.xml').async('string');
  const { pezzi, ricomponi } = dividi(originale);

  /* valori semplici */
  const v = {
    compagnia: dati.compagnia, sinistro: dati.sinistro, polizza: dati.polizza,
    agenzia: dati.agenzia, contraente: dati.contraente, controparte: dati.controparte,
    dataSinistro: dati.dataSinistro, dataIncarico: dati.dataIncarico,
    dataSopralluogo: dati.dataSopralluogo,
    dataRestituzione: String(dati.dataRestituzione || '').trim() || oggiInLettere(),
    garanzia: dati.garanzia, luogo: dati.luogo, descrizioneRischio: dati.descrizioneRischio,
    valoreAssicurato: dati.valoreAssicurato || '---', garanzieInteressate: dati.garanzieInteressate,
    franchigie: dati.franchigie, contropartreDettaglio: dati.contropartreDettaglio || dati.controparte,
    rivalsa: dati.rivalsa, altreAssicurazioni: dati.altreAssicurazioni,
    sinistriPrecedenti: dati.sinistriPrecedenti, dinamica: dati.dinamica,
    compatibilita: dati.compatibilita, veicoloRighe: righeVeicolo(dati.datiVeicolo),
    premessaStima: dati.premessaStima, lavorazione: dati.lavorazione,
    note: dati.note, beneficiario: dati.beneficiario,
    fraseLiquidazione: dati.fraseLiquidazione, frasiChiusura: dati.frasiChiusura,
    etichettaTotale: dati.etichettaTotale || 'Danno risarcibile',
    perito: cfg.perito, verificatore: cfg.verificatore, citta: cfg.citta,
    iniziali: cfg.iniziali || ''
  };

  const voci = (dati.voci || []).filter(x => x.descrizione || x.importo);
  const ded = (dati.deduzioni || []).filter(x => x.descrizione || x.importo);
  const lordo = voci.reduce((s, x) => s + (Number(x.importo) || 0), 0);
  v.totale = euro(lordo - ded.reduce((s, x) => s + (Number(x.importo) || 0), 0));

  /* 1) blocchi facoltativi: dal titolo {{?nome}} fino al punto successivo */
  for (let i = 0; i < pezzi.length; i++) {
    if (!pezzi[i].p) continue;
    const t = testoP(pezzi[i].p);
    const m = t.match(/\{\{\?(\w+)\}\}/);
    if (!m) continue;
    if (String(v[m[1]] || '').trim()) {                 // blocco da tenere
      pezzi[i].p = pezzi[i].p.split(m[0]).join('');
      continue;
    }
    // il blocco e' il titolo piu' i paragrafi di testo che lo seguono:
    // si ferma al primo paragrafo vuoto, cosi' le righe di spaziatura
    // dell'originale restano dove sono.
    pezzi[i].p = '';
    for (let j = i + 1; j < pezzi.length; j++) {
      if (pezzi[j].p === undefined) continue;
      const tt = testoP(pezzi[j].p);
      if (!tt.trim() || tt.includes('{{n}}')) break;
      pezzi[j].p = '';
    }
    // e la riga vuota che precedeva il titolo
    for (let k = i - 1; k >= 0; k--) {
      if (pezzi[k].p === undefined) continue;
      if (!testoP(pezzi[k].p).trim()) pezzi[k].p = '';
      break;
    }
  }

  /* 2) voci di stima: il paragrafo {{VOCE}} viene clonato riga per riga */
  const iVoce = pezzi.findIndex(x => x.p && testoP(x.p).includes('{{VOCE}}'));
  if (iVoce >= 0) {
    const modello = pezzi[iVoce].p;
    const righe = [];
    voci.forEach((voce, idx) => {
      const linee = String(voce.descrizione || '').split('\n');
      const manodopera = /^\s*-?\s*manodopera/i.test(linee[0] || '');
      const ind = manodopera ? mod.indentManodopera : mod.indentVoce;
      // la manodopera va rientrata e senza trattino; ogni altra voce comincia
      // con il trattino attaccato, che si aggiunge se il modello non l'ha messo
      linee[0] = manodopera
        ? linee[0].replace(/^\s*-\s*/, '').trim()
        : '-' + linee[0].replace(/^\s*-\s*/, '').trim();
      linee.forEach((linea, k) => {
        if (k < linee.length - 1) { righe.push(ind + linea); return; }
        righe.push(rigaImporto(mod, ind, linea, idx === 0 ? '€' : '“', euro(voce.importo)));
      });
    });
    // le deduzioni sono righe come le altre, con importo negativo e senza
    // alcuna riga di totale intermedio: e' la forma usata nei rapporti dello studio
    ded.forEach(x => {
      const testo = /^\s*-?\s*a dedurre/i.test(x.descrizione) ? x.descrizione.replace(/^\s*-?\s*/, '') : `a dedurre ${x.descrizione}`;
      const linee = ('-' + testo).split('\n');
      linee.forEach((linea, k) => {
        if (k < linee.length - 1) { righe.push(mod.indentVoce + linea); return; }
        righe.push(rigaImporto(mod, mod.indentVoce, linea, '“', '-' + euro(x.importo)));
      });
    });
    pezzi[iVoce].p = righe.map(r => metti(modello, '{{VOCE}}', r)).join('');
  }

  /* 2b) riga del totale, con le stesse colonne delle voci */
  const iTot = pezzi.findIndex(x => x.p && testoP(x.p).includes('{{TOTALE}}'));
  if (iTot >= 0) {
    pezzi[iTot].p = metti(pezzi[iTot].p, '{{TOTALE}}',
      rigaImporto(mod, mod.prefissoTotale, v.etichettaTotale, '€', v.totale));
  }

  /* 3) allegati */
  const iAll = pezzi.findIndex(x => x.p && testoP(x.p).includes('{{ALLEGATO}}'));
  if (iAll >= 0) {
    const modello = pezzi[iAll].p;
    const lista = (dati.allegati && dati.allegati.length) ? dati.allegati : ['Documentazione fotografica.'];
    const righe = lista.map(a => metti(modello, '{{ALLEGATO}}', mod.allegato.replace('{testo}', a.replace(/^-\s*/, ''))));

    /* La firma dello studio e' un'immagine ancorata all'ultima riga degli
       allegati: nel modello sta in un paragrafo a parte, qui la si riporta
       dentro l'ultima riga, cosi' resta nella posizione dell'originale. */
    for (let j = iAll + 1; j < pezzi.length; j++) {
      if (pezzi[j].p === undefined) continue;
      if (!/<w:drawing|<w:pict/.test(pezzi[j].p)) break;
      if (testoP(pezzi[j].p).trim()) break;
      const run = pezzi[j].p.match(/<w:r(?:\s[^>]*)?>(?:(?!<\/w:r>)[\s\S])*?<w:(?:drawing|pict)>[\s\S]*?<\/w:r>/);
      if (run) {
        righe[righe.length - 1] = righe[righe.length - 1].replace(/<\/w:p>$/, run[0] + '</w:p>');
        pezzi[j].p = '';
      }
      break;
    }
    pezzi[iAll].p = righe.join('');
  }

  /* 4) campi su più paragrafi: il paragrafo modello viene clonato una volta per parte */
  const espandi = (campo, separatore, rifila) => {
    const seg = `{{${campo}}}`;
    const i = pezzi.findIndex(x => x.p && x.p.includes(seg));
    if (i < 0) return;
    const parti = String(v[campo] || '').split(separatore).filter(s => s.trim());
    if (parti.length <= 1) return;
    pezzi[i].p = parti.map(c => metti(pezzi[i].p, seg, rifila ? c.trim() : c)).join('');
  };
  CAPOVERSI.forEach(c => espandi(c, /\n{2,}/, true));
  RIGHE.forEach(c => espandi(c, /\n/, false));

  /* 5) numerazione progressiva dei punti */
  let n = 0;
  for (const pezzo of pezzi) {
    if (!pezzo.p || !pezzo.p.includes('{{n}}')) continue;
    n += 1;
    pezzo.p = pezzo.p.split('{{n}}').join(String(n));
  }

  /* 6) tutti gli altri segnaposto; si ricorda quali paragrafi ne avevano uno,
        perché se restano senza testo vanno togliti e non lasciati vuoti */
  const conSegnaposto = new Set();
  for (const pezzo of pezzi) {
    if (!pezzo.p) continue;
    if (/\{\{\??\w+\}\}/.test(pezzo.p)) conSegnaposto.add(pezzo);
    for (const [k, val] of Object.entries(v)) pezzo.p = metti(pezzo.p, `{{${k}}}`, val);
  }

  /* 7) paragrafi che contenevano un segnaposto e sono rimasti senza testo:
        vanno eliminati, non lasciati come righe vuote in più */
  for (const pezzo of pezzi) {
    if (!pezzo.p || !conSegnaposto.has(pezzo)) continue;
    const ripulito = pezzo.p.replace(/\{\{\??\w+\}\}/g, '');
    pezzo.p = testoP(ripulito).trim() ? ripulito : '';
  }

  zip.file('word/document.xml', ricomponi());
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

module.exports = { generaRelazione, euro };
