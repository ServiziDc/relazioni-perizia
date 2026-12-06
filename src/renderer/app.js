'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };

let materiali = [];
let datiCorrenti = {};
let cfg = {};

/* ---------- tema ---------- */
function applicaTema(tema) {
  document.documentElement.dataset.tema = tema || 'scuro';
  $$('.tema').forEach(b => b.classList.toggle('scelto', b.dataset.tema === (tema || 'scuro')));
}

/* ---------- navigazione ---------- */
function vai(vista) {
  $$('.vista').forEach(v => v.classList.remove('attiva'));
  $(`#vista-${vista}`).classList.add('attiva');
  $$('.tab').forEach(t => t.classList.toggle('attiva', t.dataset.vista === vista));
  window.scrollTo(0, 0);
}
$$('.tab').forEach(t => t.onclick = () => vai(t.dataset.vista));
$('#torna').onclick = () => vai('materiali');

/* ---------- materiali ---------- */
const TIPI = { jpg: 'foto', jpeg: 'foto', png: 'foto', webp: 'foto', gif: 'foto', pdf: 'pdf', docx: 'word', doc: 'word', txt: 'testo', eml: 'email' };
const peso = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' kB';

function disegnaElenco() {
  const ul = $('#elenco');
  ul.textContent = '';
  materiali.forEach((m, i) => {
    const li = el('li');
    li.append(el('span', 'tipo', TIPI[m.nome.split('.').pop().toLowerCase()] || 'file'));
    li.append(el('span', '', m.nome));
    if (m.daArchivio) li.append(el('span', 'origine', `da ${m.daArchivio}`));
    li.append(el('span', 'peso', peso(m.dimensione)));
    const b = el('button', '', '✕');
    b.title = 'Rimuovi';
    b.onclick = () => { materiali.splice(i, 1); disegnaElenco(); };
    li.append(b);
    ul.append(li);
  });
  $('#analizza').disabled = materiali.length === 0;
  if ($('#s-allegati-zip')) disegnaAllegatiZip();
  $('#stato').textContent = materiali.length ? `${materiali.length} file pronti` : '';
}

function aggiungi(nuovi) {
  nuovi.forEach(n => { if (!materiali.some(m => m.path === n.path)) materiali.push(n); });
  disegnaElenco();
}

async function aggiungiDaPercorsi(percorsi) {
  if (!percorsi.length) return;
  const archivio = percorsi.some(p => /\.(zip|7z|rar|tar|gz|tgz)$/i.test(p));
  if (archivio) velo(true, 'Apro gli archivi compressi…');
  const schede = await window.api.infoFile(percorsi);
  velo(false);
  aggiungi(schede);
}

window.api.onArchivi(problemi => {
  $('#stato').className = 'stato err';
  $('#stato').textContent = problemi.join(' ');
});

$('#sfoglia').onclick = async () => aggiungi(await window.api.scegliFile());
$('#sfoglia-cartella').onclick = async () => aggiungi(await window.api.scegliCartellaMateriali());
$('#svuota').onclick = () => { materiali = []; disegnaElenco(); };

const drop = $('#drop');
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('sopra'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('sopra'); }));
drop.addEventListener('drop', async e => {
  const percorsi = [...e.dataTransfer.files].map(f => window.electronPath ? window.electronPath(f) : f.path).filter(Boolean);
  await aggiungiDaPercorsi(percorsi);
});
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => e.preventDefault());

/* ---------- analisi ---------- */
$('#analizza').onclick = async () => {
  if (!cfg.apiKey && $('#c-apiKey').value.trim()) await salvaImpostazioni(true);
  velo(true, 'Lettura dei materiali…');
  const r = await window.api.analizza({ percorsi: materiali.map(m => m.path), note: $('#note').value });
  velo(false);
  if (!r.ok) {
    $('#stato').textContent = r.messaggio;
    $('#stato').className = 'stato err';
    if (r.senzaChiave) { vai('impostazioni'); $('#c-apiKey').focus(); }
    return;
  }
  $('#stato').className = 'stato ok';
  const pezzi = ['Analisi completata.'];
  if (r.casiSimili && r.casiSimili.length) pezzi.push(`Casi simili usati come riferimento: ${r.casiSimili.join('; ')}.`);
  if (r.sopralluogo) pezzi.push(`Sopralluogo dedotto dalle foto: ${r.sopralluogo}.`);
  if (r.geolocalizzate) pezzi.push(`${r.geolocalizzate} foto geolocalizzate.`);
  if (r.ricerche) pezzi.push(`Ricerche su internet: ${r.ricerche}.`);
  $('#stato').textContent = pezzi.join(' ');
  datiCorrenti = r.dati;
  popolaForm(r.dati);
  const proposta = await window.api.proponiNome(r.dati);
  $('#s-padre').value = proposta.cartellaPadre;
  $('#s-cartella').value = proposta.nomeCartella;
  $('#s-file').value = proposta.nomeFile;
  $('#s-copia').checked = proposta.copiaMateriali;
  $('#s-zip').checked = proposta.creaZip;
  disegnaAllegatiZip();
  anteprimaPercorso();
  vai('revisione');
  if (proposta.modalita === 'automatico') creaFascicolo();
};

/* i file che di solito finiscono nello ZIP per la compagnia */
const DA_ALLEGARE = /^(prev|preventiv|verbale|cai|libretto|cessione|fatt|computo|denuncia)/i;

function disegnaAllegatiZip() {
  const box = $('#s-allegati-zip');
  const scelta = $('#s-scelta-zip');
  box.textContent = '';
  const attivo = $('#s-zip').checked;
  scelta.classList.toggle('oculto', !attivo);
  if (!attivo) return;
  if (!materiali.length) { box.append(el('span', 'minuto', 'Nessun materiale da allegare.')); return; }
  materiali.forEach((m, i) => {
    const lab = el('label');
    const chk = el('input');
    chk.type = 'checkbox';
    chk.dataset.indice = String(i);
    chk.checked = DA_ALLEGARE.test(m.nome);
    chk.onchange = contaAllegati;
    lab.append(chk, el('span', '', m.nome));
    box.append(lab);
  });
  contaAllegati();
}
$('#s-zip').onchange = disegnaAllegatiZip;

function spunteZip() { return [...$('#s-allegati-zip').querySelectorAll('input[type=checkbox]')]; }

function contaAllegati() {
  const tutte = spunteZip();
  const n = tutte.filter(c => c.checked).length;
  msg('#zip-conteggio', tutte.length ? `${n} di ${tutte.length} file nello ZIP` : '');
}

$('#zip-tutti').onclick = () => { spunteZip().forEach(c => c.checked = true); contaAllegati(); };
$('#zip-nessuno').onclick = () => { spunteZip().forEach(c => c.checked = false); contaAllegati(); };
$('#zip-consigliati').onclick = () => {
  spunteZip().forEach(c => { c.checked = DA_ALLEGARE.test(materiali[Number(c.dataset.indice)].nome); });
  contaAllegati();
};

function allegatiScelti() {
  return [...$('#s-allegati-zip').querySelectorAll('input:checked')]
    .map(c => materiali[Number(c.dataset.indice)])
    .filter(Boolean).map(m => m.path);
}

function anteprimaPercorso() {
  const p = `${$('#s-padre').value}\\${$('#s-cartella').value}`;
  msg('#s-anteprima', `Verrà creata la cartella: ${p}`);
}
['#s-padre', '#s-cartella'].forEach(sel => { const e = $(sel); if (e) e.oninput = anteprimaPercorso; });

$('#s-cambia').onclick = async () => {
  const c = await window.api.scegliCartella();
  if (c) { $('#s-padre').value = c; anteprimaPercorso(); }
};
$('#s-rigenera').onclick = async () => {
  const proposta = await window.api.proponiNome(raccogli());
  $('#s-cartella').value = proposta.nomeCartella;
  $('#s-file').value = proposta.nomeFile;
  anteprimaPercorso();
};

window.api.onAvanzamento(m => { $('#velo-testo').textContent = m; });
function velo(mostra, testo) {
  $('#velo').classList.toggle('oculto', !mostra);
  if (testo) $('#velo-testo').textContent = testo;
}

/* ---------- form di revisione ---------- */
const CAMPI = ['compagnia', 'garanzia', 'modelloRapporto', 'sinistro', 'polizza', 'agenzia', 'contraente', 'controparte',
  'dataSinistro', 'dataIncarico', 'dataSopralluogo', 'dataRestituzione', 'franchigie', 'luogo',
  'descrizioneRischio', 'valoreAssicurato', 'garanzieInteressate', 'contropartreDettaglio', 'rivalsa',
  'altreAssicurazioni', 'sinistriPrecedenti', 'dinamica', 'compatibilita', 'premessaStima',
  'lavorazione', 'etichettaTotale', 'note', 'fraseLiquidazione', 'beneficiario', 'frasiChiusura'];

function popolaForm(d) {
  CAMPI.forEach(k => { const c = $('#f-' + k); if (c) c.value = d[k] || ''; });
  const v = d.datiVeicolo || {};
  ['marcaModello', 'targa', 'immatricolazione', 'valoreAnte'].forEach(k => { const c = $('#f-v-' + k); if (c) c.value = v[k] || ''; });
  $('#f-allegati').value = (d.allegati || ['Documentazione fotografica.']).join('\n');
  righe('#voci', d.voci || []);
  righe('#deduzioni', d.deduzioni || []);
  aggiornaTotale(); mostraPerGaranzia();

  const av = $('#avvisi'); av.textContent = '';
  if (d.daVerificare && d.daVerificare.length) {
    const box = el('div', 'avviso');
    box.append(el('strong', '', 'Dati da completare o verificare a mano:'));
    const ul = el('ul');
    d.daVerificare.forEach(x => ul.append(el('li', '', x)));
    box.append(ul);
    av.append(box);
  }
}

function righe(sel, lista) {
  const tb = $(sel); tb.textContent = '';
  lista.forEach(v => tb.append(rigaVoce(v.descrizione, v.importo)));
  if (!lista.length) tb.append(rigaVoce('', ''));
}

function rigaVoce(desc, imp) {
  const tr = el('tr');
  const t1 = el('td'), t2 = el('td'), t3 = el('td');
  const ta = el('textarea'); ta.rows = 2; ta.value = desc || '';
  const inp = el('input'); inp.value = (imp === '' || imp == null) ? '' : Number(imp).toFixed(2).replace('.', ',');
  inp.oninput = aggiornaTotale;
  const bt = el('button', 'togli', '✕');
  bt.onclick = () => { tr.remove(); aggiornaTotale(); };
  t1.append(ta); t2.append(inp); t3.append(bt);
  tr.append(t1, t2, t3);
  return tr;
}

$('#aggiungi-voce').onclick = () => $('#voci').append(rigaVoce('', ''));
$('#aggiungi-deduzione').onclick = () => $('#deduzioni').append(rigaVoce('', ''));

const numero = s => Number(String(s || '').replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.')) || 0;

function leggiRighe(sel) {
  return [...$(sel).querySelectorAll('tr')].map(tr => ({
    descrizione: tr.querySelector('textarea').value.trim(),
    importo: numero(tr.querySelector('input').value)
  })).filter(v => v.descrizione || v.importo);
}

function aggiornaTotale() {
  const t = leggiRighe('#voci').reduce((s, v) => s + v.importo, 0) - leggiRighe('#deduzioni').reduce((s, v) => s + v.importo, 0);
  $('#totale').textContent = '€ ' + t.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function modelloAttivo() {
  const scelto = $('#f-modelloRapporto').value;
  if (scelto) return scelto;
  return /R\.?C\.?[TG]/.test($('#f-garanzia').value.toUpperCase()) ? 'rct' : 'rca';
}

function mostraPerGaranzia() {
  const rct = modelloAttivo() === 'rct';
  $$('.rct').forEach(e => e.classList.toggle('oculto', !rct));
  $$('.nonrct').forEach(e => e.classList.toggle('oculto', rct));
}
$('#f-garanzia').onchange = mostraPerGaranzia;

/* la formula che lo studio usa quando i danni risultano compatibili */
const FRASE_COMPATIBILE = 'Sulla base delle dichiarazioni acquisite e della documentazione attualmente disponibile, la natura dei danni denunciati risulta compatibile con la dinamica descritta.';
$('#frase-compatibile').onclick = () => {
  const c = $('#f-compatibilita');
  const attuale = c.value.trim();
  if (attuale.includes(FRASE_COMPATIBILE)) return;
  c.value = attuale ? `${attuale}\n${FRASE_COMPATIBILE}` : FRASE_COMPATIBILE;
  c.focus();
};
$('#f-modelloRapporto').onchange = mostraPerGaranzia;

function raccogli() {
  const d = { ...datiCorrenti };
  CAMPI.forEach(k => { const c = $('#f-' + k); if (c) d[k] = c.value.trim(); });
  d.datiVeicolo = {};
  ['marcaModello', 'targa', 'immatricolazione', 'valoreAnte'].forEach(k => d.datiVeicolo[k] = $('#f-v-' + k).value.trim());
  d.voci = leggiRighe('#voci');
  d.deduzioni = leggiRighe('#deduzioni');
  d.allegati = $('#f-allegati').value.split('\n').map(s => s.trim()).filter(Boolean);
  return d;
}

async function creaFascicolo() {
  const d = raccogli();
  if (!d.voci.length) { msg('#stato2', 'Inserisci almeno una voce di stima.', 'err'); return; }
  if (!$('#s-cartella').value.trim()) { msg('#stato2', 'Dai un nome alla cartella del fascicolo.', 'err'); return; }
  msg('#stato2', 'Creazione del fascicolo…');
  const r = await window.api.salvaDossier({
    dati: d,
    cartellaPadre: $('#s-padre').value,
    nomeCartella: $('#s-cartella').value.trim(),
    nomeFile: $('#s-file').value.trim(),
    percorsi: materiali.map(m => m.path),
    copiaMateriali: $('#s-copia').checked,
    creaZip: $('#s-zip').checked,
    allegatiZip: allegatiScelti()
  });
  if (!r.ok) { msg('#stato2', r.messaggio, 'err'); return; }
  msg('#stato2', '');
  mostraEsito(r);
}

function mostraEsito(r, titolo) {
  const box = $('#esito');
  box.textContent = '';
  box.classList.remove('oculto');
  box.append(el('strong', '', titolo || 'Fascicolo creato.'));
  box.append(el('div', 'percorso', r.cartella));
  if (r.copiati) box.append(el('div', 'stato', `Copiati ${r.copiati} fra foto e documenti nella sottocartella della documentazione.`));
  if (r.nonCopiati && r.nonCopiati.length) {
    box.append(el('div', 'stato err', 'Non copiati: ' + r.nonCopiati.join('; ')));
  }
  if (r.percorsoZip) {
    box.append(el('div', 'stato', 'Creato anche lo ZIP da inviare alla compagnia.'));
  }
  const bottoni = el('div', 'bottoni');
  const b1 = el('button', 'secondario piccolo', 'Apri il Word');
  b1.onclick = () => window.api.apri(r.percorsoDocx);
  const b2 = el('button', 'secondario piccolo', 'Apri la cartella');
  b2.onclick = () => window.api.mostra(r.percorsoDocx);
  bottoni.append(b1, b2);
  if (r.percorsoZip) {
    const b3 = el('button', 'secondario piccolo', 'Mostra lo ZIP');
    b3.onclick = () => window.api.mostra(r.percorsoZip);
    bottoni.append(b3);
  }
  box.append(bottoni);
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

$('#genera').onclick = creaFascicolo;

$('#genera-solo').onclick = async () => {
  const d = raccogli();
  if (!d.voci.length) { msg('#stato2', 'Inserisci almeno una voce di stima.', 'err'); return; }
  d.nomeFile = $('#s-file').value.replace(/\.docx$/i, '');
  msg('#stato2', 'Creazione del documento…');
  const r = await window.api.genera(d);
  if (r.annullato) { msg('#stato2', ''); return; }
  if (!r.ok) { msg('#stato2', r.messaggio, 'err'); return; }
  msg('#stato2', '');
  mostraEsito({ cartella: r.percorso, percorsoDocx: r.percorso, copiati: 0 }, 'Relazione salvata.');
};

function msg(sel, testo, classe) {
  const e = $(sel); e.textContent = testo; e.className = 'stato' + (classe ? ' ' + classe : '');
}

/* ---------- impostazioni ---------- */
async function caricaCfg() {
  cfg = await window.api.cfgLeggi();
  $('#c-apiKey').value = cfg.apiKey || '';
  $('#c-modello').value = cfg.modello;
  $('#c-perito').value = cfg.perito;
  $('#c-verificatore').value = cfg.verificatore;
  $('#c-citta').value = cfg.citta;
  $('#c-cartellaOutput').value = cfg.cartellaOutput;
  $('#c-iniziali').value = cfg.iniziali || '';
  $('#c-schemaCartella').value = cfg.schemaCartella;
  $('#c-sottocartellaMateriali').value = cfg.sottocartellaMateriali;
  $('#c-modalitaSalvataggio').value = cfg.modalitaSalvataggio;
  $('#c-salvaDocumentazione').checked = cfg.salvaDocumentazione;
  $('#c-creaZipCompagnia').checked = cfg.creaZipCompagnia;
  $('#c-maxFoto').value = cfg.maxFoto;
  $('#c-ricercaWeb').checked = cfg.ricercaWeb;
  $('#c-maxRicerche').value = cfg.maxRicerche;
  $('#c-casiSimili').value = cfg.casiSimili;
  $('#c-cartellaArchivio').value = cfg.cartellaArchivio || '';
  statoArchivio();
  applicaTema(cfg.tema);
  anteprimaSchema();
}

$('#scegli-cartella').onclick = async () => {
  const c = await window.api.scegliCartella();
  if (c) $('#c-cartellaOutput').value = c;
};

async function anteprimaSchema() {
  const p = await window.api.proponiNome({ ...(datiCorrenti || {}), _schema: $('#c-schemaCartella').value });
  msg('#anteprima-schema', `Esempio: ${p.nomeCartella}`);
}

$('#c-schemaCartella').oninput = () => msg('#anteprima-schema', 'Salva le impostazioni per vedere l’esempio aggiornato.');

$$('.tema').forEach(b => b.onclick = async () => {
  applicaTema(b.dataset.tema);
  await salvaImpostazioni(true);
});

async function salvaImpostazioni(silenzioso) {
  cfg = await window.api.cfgSalva({
    apiKey: $('#c-apiKey').value.trim(),
    modello: $('#c-modello').value.trim(),
    perito: $('#c-perito').value.trim(),
    verificatore: $('#c-verificatore').value.trim(),
    citta: $('#c-citta').value.trim(),
    cartellaOutput: $('#c-cartellaOutput').value,
    iniziali: $('#c-iniziali').value.trim(),
    tema: document.documentElement.dataset.tema,
    schemaCartella: $('#c-schemaCartella').value.trim(),
    sottocartellaMateriali: $('#c-sottocartellaMateriali').value.trim(),
    modalitaSalvataggio: $('#c-modalitaSalvataggio').value,
    salvaDocumentazione: $('#c-salvaDocumentazione').checked,
    creaZipCompagnia: $('#c-creaZipCompagnia').checked,
    maxFoto: Number($('#c-maxFoto').value) || 40,
    ricercaWeb: $('#c-ricercaWeb').checked,
    maxRicerche: Number($('#c-maxRicerche').value) || 5,
    casiSimili: Number($('#c-casiSimili').value) || 3,
    cartellaArchivio: $('#c-cartellaArchivio').value
  });
  if (!silenzioso) {
    msg('#stato3', 'Impostazioni salvate.', 'ok');
    anteprimaSchema();
  }
  return cfg;
}

$('#salva-cfg').onclick = () => salvaImpostazioni(false);

/* la chiave e il modello si salvano da soli appena li scrivi:
   non serve ricordarsi di premere Salva impostazioni */
['#c-apiKey', '#c-modello'].forEach(sel => {
  $(sel).addEventListener('change', async () => {
    await salvaImpostazioni(true);
    msg('#stato3', 'Chiave e modello salvati.', 'ok');
  });
});

$('#test').onclick = async () => {
  msg('#esito-test', 'Verifica in corso…');
  const r = await window.api.cfgTest({ apiKey: $('#c-apiKey').value.trim(), modello: $('#c-modello').value.trim() });
  if (r.ok) await salvaImpostazioni(true);
  msg('#esito-test', r.ok ? r.messaggio + ' Chiave salvata.' : r.messaggio, r.ok ? 'ok' : 'err');
  if (r.modelli) {
    const dl = $('#modelli'); dl.textContent = '';
    r.modelli.forEach(m => { const o = el('option'); o.value = m; dl.append(o); });
  }
};

/* ---------- archivio delle perizie ---------- */
async function statoArchivio() {
  const s = await window.api.archStato();
  if (!s.presente) { msg('#stato-archivio', 'Nessun archivio collegato: il programma lavora solo sui materiali che carichi.'); return; }
  const quando = new Date(s.aggiornato).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
  msg('#stato-archivio', `${s.quante} perizie lette il ${quando}.`, 'ok');
}

async function leggiArchivio(cartella) {
  msg('#stato-archivio', 'Lettura in corso…');
  velo(true, 'Leggo le perizie già fatte…');
  const r = await window.api.archIndicizza(cartella || null);
  velo(false);
  if (r.annullato) { statoArchivio(); return; }
  if (!r.ok) { msg('#stato-archivio', r.messaggio, 'err'); return; }
  $('#c-cartellaArchivio').value = r.cartella;
  cfg = await window.api.cfgLeggi();
  msg('#stato-archivio', `Lette ${r.quante} perizie.`, 'ok');
}

$('#indicizza').onclick = () => leggiArchivio(null);
$('#riindicizza').onclick = () => leggiArchivio($('#c-cartellaArchivio').value || null);

/* ---------- aggiornamenti ---------- */
$('#controlla-agg').onclick = async () => {
  const r = await window.api.aggControlla();
  if (!r.ok) msg('#stato-agg', r.messaggio, 'err');
};

window.api.onAggiornamento(d => {
  const b = $('#banner');
  const testi = {
    controllo: 'Controllo aggiornamenti…',
    aggiornato: 'L’app è aggiornata.',
    disponibile: `Nuova versione ${d.versione} disponibile, download in corso…`,
    download: `Download aggiornamento: ${d.percento}%`,
    pronto: `Versione ${d.versione} pronta da installare.`,
    errore: `Aggiornamento non riuscito: ${d.messaggio}`
  };
  msg('#stato-agg', testi[d.fase] || '', d.fase === 'errore' ? 'err' : (d.fase === 'aggiornato' ? 'ok' : ''));
  if (d.fase === 'pronto') {
    b.textContent = '';
    b.append(el('span', '', testi.pronto));
    const bt = el('button', '', 'Riavvia e installa');
    bt.onclick = () => window.api.aggInstalla();
    b.append(bt);
    b.classList.remove('oculto');
  }
});

/* ---------- avvio ---------- */
(async () => {
  $('#versione').textContent = 'v' + await window.api.versione();
  await caricaCfg();
  disegnaElenco();
  if (!cfg.apiKey) { vai('impostazioni'); msg('#esito-test', 'Inserisci la chiave API per iniziare.', 'err'); }
})();
