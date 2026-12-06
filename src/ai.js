'use strict';

const API = 'https://api.anthropic.com/v1';
const VERSIONE_API = '2023-06-01';

/* ---------------- schema della relazione ---------------- */
const SCHEMA = {
  type: 'object',
  properties: {
    compagnia: { type: 'string', description: 'Compagnia assicurativa destinataria, es. UNIPOL S.p.A. oppure Linear Assicurazioni' },
    sinistro: { type: 'string', description: 'Numero sinistro nel formato presente nei documenti' },
    polizza: { type: 'string' },
    agenzia: { type: 'string' },
    contraente: { type: 'string' },
    controparte: { type: 'string', description: 'Solo nome della controparte' },
    dataSinistro: { type: 'string', description: 'Data in lettere italiane, es. 8 Ottobre 2026' },
    dataIncarico: { type: 'string' },
    dataSopralluogo: { type: 'string', description: 'Data del primo sopralluogo oppure la dicitura trovata, es. Perizia effettuata su base documentale' },
    dataRestituzione: { type: 'string' },
    garanzia: { type: 'string', enum: ['R.C.A.', 'R.C.T.', 'R.C.G.', 'Incendio', 'Furto', 'Altro'], description: 'R.C.A. usa il modello a 11 punti; R.C.T. e R.C.G. quello a 14 punti' },
    riapertura: { type: 'boolean', description: 'true se si tratta di riapertura di un sinistro già liquidato' },
    luogo: { type: 'string', description: 'Luogo del sinistro, es. Pian Camuno (BS) – Via Provinciale 13/B.' },
    descrizioneRischio: { type: 'string', description: 'Solo per R.C.T.: descrizione del rischio/attività assicurata' },
    valoreAssicurato: { type: 'string', description: 'Massimale, es. R.C.T.: € 500.000,00 — oppure --- se non pertinente' },
    garanzieInteressate: { type: 'string', description: 'Garanzie di polizza interessate, con articolo se noto' },
    franchigie: { type: 'string', description: 'Franchigie e/o scoperti, es. € 100,00 oppure Non previsti in polizza.' },
    contropartreDettaglio: { type: 'string', description: 'Controparte con indirizzo completo e C.F./P.IVA su riga nuova' },
    rivalsa: { type: 'string' },
    altreAssicurazioni: { type: 'string', description: 'Solo R.C.T.' },
    sinistriPrecedenti: { type: 'string' },
    dinamica: { type: 'string', description: 'Modalità, cause del sinistro e natura del danno. Prosa tecnica impersonale al plurale (abbiamo/riteniamo), 3-8 righe, come nei rapporti di perizia S.T.A.I.' },
    compatibilita: { type: 'string', description: 'Valutazione di compatibilità dei danni con la dinamica denunciata' },
    datiVeicolo: {
      type: 'object',
      description: 'Compilare solo se il danno riguarda un veicolo',
      properties: {
        marcaModello: { type: 'string' }, targa: { type: 'string' },
        immatricolazione: { type: 'string' }, valoreAnte: { type: 'string' }
      }
    },
    premessaStima: { type: 'string', description: 'Riga di apertura della stima, es. "- Intervento da elettricista per ripristino palo pubblica illuminazione\nmediante:". Spezzare con un ritorno a capo ogni 62 caratteri circa, come nei rapporti dello studio' },
    lavorazione: { type: 'string', description: 'Solo se la stima descrive una sola lavorazione articolata: riga numerata introduttiva, es. "1) – Preparazione delle superfici rigate, verniciatura e finitura." Lasciare vuoto negli altri casi' },
    voci: {
      type: 'array',
      description: 'Voci di stima del danno dedotte dai preventivi e dalle foto',
      items: {
        type: 'object',
        properties: {
          descrizione: { type: 'string', description: 'Descrizione della lavorazione, senza importo. Spezzarla con ritorni a capo in righe da MASSIMO 62 caratteri: ogni riga diventa una riga del rapporto e l\'importo va a fianco dell\'ultima, come nei modelli dello studio' },
          importo: { type: 'number', description: 'Importo in euro, solo numero' }
        },
        required: ['descrizione', 'importo']
      }
    },
    deduzioni: {
      type: 'array',
      description: 'Importi da dedurre, con importo positivo: somme già liquidate in prima apertura o già valutate con perizia conservativa. Il programma li scrive come riga negativa "-a dedurre …"',
      items: {
        type: 'object',
        properties: { descrizione: { type: 'string' }, importo: { type: 'number' } },
        required: ['descrizione', 'importo']
      }
    },
    etichettaTotale: { type: 'string', enum: ['Danno risarcibile', 'Danno conservativo'], description: 'Danno risarcibile se congruo o concordato, Danno conservativo se unilaterale o senza sopralluogo' },
    note: { type: 'string', description: 'Osservazioni e note conclusive, prosa tecnica, più capoversi separati da riga vuota' },
    fraseLiquidazione: { type: 'string', description: 'Frase che introduce le coordinate bancarie, es. "Ai fini dell\'eventuale liquidazione, si riportano di seguito le coordinate bancarie della controparte." Vuoto se non servono coordinate' },
    beneficiario: { type: 'string', description: 'Beneficiario e IBAN, con il nome e l\'IBAN su due righe separate da un ritorno a capo' },
    frasiChiusura: { type: 'string', description: 'Frasi di rito finali, una per riga, es. "Rimettiamo alla Compagnia ogni determinazione in ordine al prosieguo liquidativo.\nRimaniamo a disposizione della Compagnia per ogni eventuale ulteriore necessità."' },
    allegati: { type: 'array', items: { type: 'string' }, description: 'Elenco allegati, es. Documentazione fotografica.' },
    daVerificare: {
      type: 'array', items: { type: 'string' },
      description: 'Dati che non è stato possibile ricavare dai materiali e che il perito deve inserire a mano'
    }
  },
  required: ['compagnia', 'garanzia', 'dinamica', 'voci', 'note']
};

const ISTRUZIONI = `Sei l'assistente di redazione dello studio S.T.A.I. s.r.l. di Bergamo (perizie incendio, engineering, giudiziarie e immobiliari).
Ricevi le foto e i documenti di un sinistro (denunce, verbali, preventivi, carte di circolazione, corrispondenza) e devi preparare i contenuti del RAPPORTO DI PERIZIA destinato alla compagnia.

Regole di stile, da rispettare rigorosamente:
- Italiano tecnico assicurativo, impersonale e al plurale dello studio: "abbiamo proceduto", "riteniamo la richiesta congrua", "rimettiamo alla Compagnia ogni determinazione".
- Niente formule da intelligenza artificiale, niente elenchi puntati nella prosa, niente enfasi. Frasi piene, asciutte, come nei rapporti di perizia.
- Importi in euro con la virgola decimale. Date in lettere italiane (es. 3 Dicembre 2026).
- Le voci di stima vanno ricavate dai preventivi di controparte quando presenti; se un preventivo manca, ricostruisci le lavorazioni necessarie dalle foto, con voci separate per materiali, noli, oneri sicurezza e manodopera (manodopera indicata come "manodopera n. X operai x ore Y a € 40,00").
- Nelle note conclusive esprimi il giudizio di congruità e, se dagli atti risulta un accordo, indicalo ("concordato verbalmente con la controparte / con il legale di controparte"). Le frasi di rito finali vanno in "frasiChiusura", NON dentro "note".
- Le descrizioni delle voci e la premessa della stima vanno spezzate in righe da massimo 62 caratteri con ritorni a capo: il programma le impagina riga per riga e mette l'importo a fianco dell'ultima riga, esattamente come nei rapporti dello studio.
- NON inventare numeri di sinistro, polizza, targhe, codici fiscali, IBAN o importi: se un dato non è nei materiali lascia la stringa vuota e aggiungi una voce in "daVerificare".
- Se si tratta di riapertura, imposta riapertura=true e inserisci in "deduzioni" l'importo già liquidato in prima apertura, se risulta.

CONVENZIONI DELLO STUDIO, ricavate dai rapporti dell'ultimo mese. Usale come valore predefinito e cambiale solo se i documenti dicono altro:
- Compagnia: quasi sempre "UNIPOL S.p.A.".
- Valore assicurato: "---" per le R.C.A.; per le R.C.T. il massimale, es. "R.C.T.: € 1.000.000,00".
- Garanzie di polizza interessate: R.C.A. -> "Garanzia responsabilità civile auto."; R.C.T. -> "Garanzia responsabilità civile verso terzi (Garanzia base R.C.T.)."
- Franchigie: "Non previsti in polizza." salvo diversa indicazione in scheda mandato, altrimenti es. "€500,00 Come da scheda incarico."
- Potenziale rivalsa: "Non sono emerse possibilità di rivalse."
- Sinistri precedenti: "Non sono emersi sinistri pregressi." oppure, se risultano, "Diversi sinistri pregressi.", "Un sinistro pregresso segnalato a portale dei collaboratori."
- Data 1° sopralluogo: se non si è andati sul posto, "Perizia effettuata su base documentale".
- Allegati: "Documentazione fotografica." e, se c'è, "Preventivo di ripristino." (o "di riparazione").

COME SI SCRIVE LA STIMA:
- Ogni voce comincia con un trattino e descrive una lavorazione: smontaggio e rimozione, fornitura di materiali, trasporto e smaltimento, nolo piattaforma, oneri per la sicurezza, pulizia e messa in sicurezza dell'area.
- L'ultima voce è sempre la manodopera, scritta nella forma "manodopera n. 2 operai x ore 5 a € 40,00 ora". La tariffa oraria si ricava dai preventivi: nei rapporti dello studio si trovano 25,00, 35,00 e 40,00 l'ora. Non inventarla: se i documenti non la dicono, usa € 40,00 e segnalalo in daVerificare.
- Gli importi da dedurre vanno in "deduzioni" con importo POSITIVO e descrizione senza trattino, es. "importo già precedentemente valutato con perizia unilaterale conservativa": il programma li impagina come riga negativa.
- etichettaTotale: "Danno risarcibile" quando la richiesta di controparte è congrua o l'importo è concordato; "Danno conservativo" quando la perizia è unilaterale, manca il sopralluogo o la controparte non ha ancora prodotto il preventivo.

COME SI SCRIVONO LE NOTE CONCLUSIVE, a seconda del caso:
- richiesta di controparte esaminata e congrua: dirlo in modo diretto, anche una riga sola.
- sopralluogo non effettuato perché il bene è già stato ripristinato o non accessibile: spiegarlo, dire che la valutazione è stata formulata sugli elementi disponibili e che è conservativa, con riserva di aggiornamento.
- controparte che non ha ancora prodotto documentazione: perizia redatta in forma unilaterale e conservativa.
- importo concordato: indicarlo ("concordato verbalmente con la controparte / con il legale di controparte").

Restituisci i dati esclusivamente chiamando lo strumento "compila_relazione".`;

function blocchi(contenuti) {
  const out = [];
  for (const c of contenuti) {
    if (c.tipo === 'foto') {
      out.push({ type: 'text', text: `--- Foto: ${c.nome} ---` });
      out.push({ type: 'image', source: { type: 'base64', media_type: c.mime, data: c.base64 } });
    } else if (c.tipo === 'pdf') {
      out.push({ type: 'text', text: `--- Documento PDF: ${c.nome} ---` });
      out.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: c.base64 } });
    } else if (c.tipo === 'testo') {
      out.push({ type: 'text', text: `--- Documento: ${c.nome} ---\n${c.testo}` });
    } else {
      out.push({ type: 'text', text: `--- ${c.testo} ---` });
    }
  }
  return out;
}

class ErroreApi extends Error {
  constructor(messaggio, stato, testo) { super(messaggio); this.stato = stato; this.testo = testo || ''; }
}

async function chiamata(apiKey, corpo) {
  const r = await fetch(`${API}/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': VERSIONE_API
    },
    body: JSON.stringify(corpo)
  });
  const testo = await r.text();
  if (!r.ok) {
    let msg = testo;
    try { msg = JSON.parse(testo).error.message; } catch {}
    if (r.status === 401) throw new ErroreApi('Chiave API non valida o scaduta.', 401, msg);
    if (r.status === 404) throw new ErroreApi(`Modello non disponibile su questa chiave: ${msg}`, 404, msg);
    if (r.status === 429) throw new ErroreApi('Limite di richieste raggiunto, riprova tra poco.', 429, msg);
    throw new ErroreApi(`Errore API (${r.status}): ${msg}`, r.status, msg);
  }
  return JSON.parse(testo);
}

/** estrae un oggetto JSON dal testo, anche se incorniciato da ``` o da frasi */
function jsonDaTesto(testo) {
  let t = String(testo || '').trim();
  const recinto = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (recinto) t = recinto[1].trim();
  const inizio = t.indexOf('{');
  const fine = t.lastIndexOf('}');
  if (inizio < 0 || fine <= inizio) throw new Error('Il modello non ha restituito i dati della relazione.');
  return JSON.parse(t.slice(inizio, fine + 1));
}

/** descrizione dei campi in parole, per i modelli a cui si chiede il JSON diretto */
function schemaInParole() {
  const righe = [];
  for (const [nome, def] of Object.entries(SCHEMA.properties)) {
    let tipo = def.type === 'array' ? 'elenco' : (def.type === 'object' ? 'oggetto' : def.type === 'boolean' ? 'vero/falso' : def.type === 'number' ? 'numero' : 'testo');
    if (def.enum) tipo += ` fra: ${def.enum.join(' | ')}`;
    righe.push(`- ${nome} (${tipo}): ${def.description || ''}`);
  }
  return righe.join('\n');
}

async function analizzaDocumenti({ apiKey, modello, contenuti, note, cfg }) {
  if (!contenuti.length) throw new Error('Nessun materiale da analizzare.');
  const contesto = [];
  if (note && note.trim()) contesto.push({ type: 'text', text: `Indicazioni del perito:\n${note.trim()}` });
  contesto.push({ type: 'text', text: `Perito incaricato: ${cfg.perito}. Verificata da: ${cfg.verificatore}. Sede: ${cfg.citta}.` });
  const messaggio = [{ role: 'user', content: [...contesto, ...blocchi(contenuti)] }];
  const base = { model: modello, max_tokens: 8000, system: ISTRUZIONI, messages: messaggio };
  const strumento = [{ name: 'compila_relazione', description: 'Compila i campi del rapporto di perizia.', input_schema: SCHEMA }];

  const estrai = risposta => {
    const uso = risposta.content.find(b => b.type === 'tool_use');
    if (uso) return uso.input;
    const testo = risposta.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
    return jsonDaTesto(testo);
  };

  // 1) strumento obbligatorio: la via piu' precisa
  try {
    const r = await chiamata(apiKey, { ...base, tools: strumento, tool_choice: { type: 'tool', name: 'compila_relazione' } });
    const d = estrai(r); d._uso = r.usage; return d;
  } catch (e) {
    const incompatibile = e instanceof ErroreApi && e.stato === 400 &&
      /tool_choice|tools?\b.*not supported|unsupported/i.test(e.testo || e.message);
    if (!incompatibile) throw e;
  }

  // 2) stesso strumento, ma lasciando scegliere al modello
  try {
    const r = await chiamata(apiKey, { ...base, tools: strumento });
    const d = estrai(r); d._uso = r.usage; return d;
  } catch (e) {
    if (!(e instanceof ErroreApi && e.stato === 400)) throw e;
  }

  // 3) nessuno strumento: si chiede direttamente il JSON
  const r = await chiamata(apiKey, {
    ...base,
    system: `${ISTRUZIONI}\n\nRispondi SOLO con un oggetto JSON valido, senza testo prima o dopo e senza blocchi di codice, con questi campi:\n${schemaInParole()}`
  });
  const d = estrai(r);
  d._uso = r.usage;
  return d;
}

async function testConnessione(apiKey, modello) {
  if (!apiKey) return { ok: false, messaggio: 'Inserisci la chiave API.' };
  try {
    const r = await fetch(`${API}/models?limit=60`, {
      headers: { 'x-api-key': apiKey, 'anthropic-version': VERSIONE_API }
    });
    if (!r.ok) {
      if (r.status === 401) return { ok: false, messaggio: 'Chiave API non valida.' };
      return { ok: false, messaggio: `Errore ${r.status} nella verifica della chiave.` };
    }
    const j = await r.json();
    const modelli = (j.data || []).map(m => m.id);
    const presente = modelli.includes(modello);
    return {
      ok: true, modelli,
      messaggio: presente
        ? `Connessione riuscita. Modello "${modello}" disponibile.`
        : `Connessione riuscita, ma il modello "${modello}" non risulta disponibile: scegline uno dall'elenco.`
    };
  } catch (e) {
    return { ok: false, messaggio: `Connessione non riuscita: ${e.message}` };
  }
}

module.exports = { analizzaDocumenti, testConnessione, jsonDaTesto };
