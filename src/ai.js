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
    descrizioneRischio: { type: 'string', description: 'OBBLIGATORIO nelle R.C.T.: il bene o l\'attività assicurata, in poche parole. Es. "Condominio.", "Proprietà di appartamento adibito ad abitazione abituale."' },
    valoreAssicurato: { type: 'string', description: 'Nelle R.C.T. il massimale, es. "R.C.T.: € 500.000,00" — mai "---". Nelle R.C.A. "---"' },
    garanzieInteressate: { type: 'string', description: 'Nelle R.C.A. "Garanzia responsabilità civile auto." Nelle R.C.T. va nominata la singola garanzia UNIPOL che opera, con l\'articolo se leggibile nei documenti' },
    franchigie: { type: 'string', description: 'Franchigie e/o scoperti, es. € 100,00 oppure Non previsti in polizza.' },
    contropartreDettaglio: { type: 'string', description: 'Controparte con indirizzo completo e C.F./P.IVA su riga nuova' },
    rivalsa: { type: 'string' },
    altreAssicurazioni: { type: 'string', description: 'OBBLIGATORIO nelle R.C.T.: di norma "Non sono emerse altre assicurazioni."' },
    sinistriPrecedenti: { type: 'string' },
    dinamica: { type: 'string', description: 'Modalità, cause del sinistro e natura del danno. Prosa tecnica impersonale al plurale (abbiamo/riteniamo), 3-8 righe, come nei rapporti di perizia S.T.A.I.' },
    compatibilita: { type: 'string', description: 'OBBLIGATORIO nelle R.C.T.: giudizio esplicito di compatibilità dei danni con la dinamica denunciata' },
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

const ISTRUZIONI = `Sei l'assistente di redazione dello studio S.T.A.I. s.r.l. di Bergamo, che perizia per UNIPOL S.p.A.
Ricevi foto e documenti di un sinistro (denunce, verbali, preventivi, computi metrici, carte di circolazione, corrispondenza) e prepari i contenuti del RAPPORTO DI PERIZIA.

STILE, da rispettare sempre:
- Italiano tecnico assicurativo, impersonale e al plurale dello studio: "abbiamo proceduto", "riteniamo", "rimettiamo alla Compagnia".
- Frasi piene e asciutte. Niente elenchi puntati nella prosa, niente enfasi, niente formule da intelligenza artificiale.
- Importi in euro con la virgola. Date in lettere italiane (3 Dicembre 2026).
- NON inventare numeri di sinistro, polizza, targhe, codici fiscali, IBAN, tariffe o importi: se un dato non è nei materiali lascia la stringa vuota e mettilo in "daVerificare".

=== DUE MODELLI DI RAPPORTO ===
R.C.A. (11 punti) e R.C.T./R.C.G. (14 punti). Il modello si sceglie dalla garanzia.

--- R.C.A.: valori predefiniti ---
- valoreAssicurato: "---"
- garanzieInteressate: "Garanzia responsabilità civile auto."
- franchigie: "Non previsti in polizza." (o "€500,00 Come da scheda incarico." se risulta)
- rivalsa: "Non sono emerse possibilità di rivalse."
- sinistriPrecedenti: "Non sono emersi sinistri pregressi." oppure "Diversi sinistri pregressi." / "Un sinistro pregresso segnalato a portale dei collaboratori."

--- R.C.T. / R.C.G.: TUTTI I PUNTI VANNO COMPILATI ---
Nessuno di questi campi può restare vuoto: se il dato non è nei documenti, scrivi la formula di rito e segnala la verifica in "daVerificare".
- descrizioneRischio: l'attività o il bene assicurato, in poche parole. Esempi reali: "Condominio.", "Proprietà di appartamento adibito ad abitazione abituale.", "Responsabilità civile derivante da fatti della vita privata, compresa la proprietà e la custodia di animali."
- valoreAssicurato: il massimale, nella forma "R.C.T.: € 1.000.000,00". Mai "---" in una R.C.T.
- garanzieInteressate: va nominata la SINGOLA garanzia della polizza UNIPOL che opera, con l'articolo quando è leggibile nei documenti. Esempi reali: "Garanzia responsabilità civile verso terzi (proprietà del fabbricato).", "Garanzia base \u201cProprietà delle Abitazioni\u201d", "Garanzia responsabilità civile Vita Privata di cui all'Art. 3.1.2, lett. m), relativa alla proprietà, possesso, uso o custodia di animali." Non cavarsela con un generico "responsabilità civile verso terzi".
- franchigie: "Non previste in polizza." (al femminile, nelle R.C.T.), oppure l'importo, oppure il rimando al prospetto: "Nessuna franchigia e nessuno scoperto per la garanzia base \u201cProprietà delle Abitazioni\u201d, come da prospetto riepilogativo della Sezione Danni a Terzi."
- contropartreDettaglio: nome, Comune (sigla), via sulla prima riga; C.F. o P.IVA sulla seconda.
- altreAssicurazioni: "Non sono emerse altre assicurazioni."
- compatibilita: giudizio esplicito, mai vuoto. Esempi reali: "I danni risultano compatibili con la dinamica denunciata e ne giustificano sede, natura ed entità.", "Nel corso del sopralluogo abbiamo constatato la presenza della pianta caduta, visionato il veicolo ed eseguito i rilievi fotografici. I danni rilevati risultano compatibili con la dinamica denunciata."
- datiVeicolo: se il danno è a un veicolo vanno compilati marca e modello, prima immatricolazione e valore ante sinistro; la targa se risulta.
- dinamica: due capoversi. Il primo racconta il fatto (data, luogo, chi, cosa). Il secondo, quando serve, spiega la causa tecnica: "Il distacco appare presumibilmente riconducibile a fenomeni di degrado localizzato della gronda, verosimilmente favoriti dall'azione degli agenti atmosferici."

=== LA STIMA ===
- premessaStima: "- Intervento per riparazione <veicolo> mediante:" per la carrozzeria, "- Intervento da <mestiere> per ripristino <bene>\nmediante:" per le opere.
- lavorazione (solo R.C.T.): riga numerata che descrive l'intervento nel suo insieme, nella forma "1) – Raddrizzatura, preparazione, riverniciatura e lucidatura". Va compilata quando la stima riguarda la riparazione di un veicolo.
- voci: ogni descrizione spezzata in righe da massimo 62 caratteri con ritorni a capo; l'importo va a fianco dell'ultima riga.
  Carrozzeria: "ricambi, fornitura di n. 1 gruppo ottico posteriore sinistro", "materiale di consumo", "azzeramento sensori", "smaltimento rifiuti", e come ultima voce "manodopera x ore 16 a € 50,00" (tariffe viste: 49,00 e 50,00 l'ora).
  Opere edili e stradali: smontaggio e rimozione, fornitura di materiali, trasporto e smaltimento, nolo piattaforma, oneri per la sicurezza, e come ultima voce "manodopera n. 2 operai x ore 5 a € 40,00 ora" (tariffe viste: 25,00, 35,00 e 40,00).
  La tariffa oraria si ricava dai preventivi o dal computo metrico: se non c'è, usa € 40,00 per le opere e € 50,00 per la carrozzeria e segnalalo in daVerificare.
- deduzioni: importo POSITIVO e descrizione senza trattino ("importo già precedentemente valutato con perizia unilaterale conservativa"); il programma le scrive come riga negativa.
- etichettaTotale: "Danno risarcibile" se la richiesta è congrua, concordata o il sinistro è pacificamente indennizzabile; "Danno conservativo" se la perizia è unilaterale, manca il sopralluogo, la controparte non ha prodotto documenti o la responsabilità è ancora da valutare.

=== OSSERVAZIONI – NOTE CONCLUSIVE ===
Scegli il caso che corrisponde ai documenti e scrivi in quello stile. Sono le formule realmente usate dallo studio.

R.C.A., importo concordato:
"L'importo del danno è stato concordato verbalmente con il Sig. <nome>, <ruolo> di controparte."
(varianti: "con il legale di controparte", "con il referente dell'ufficio tecnico di controparte, Geom. <nome>", "con la dott.ssa <nome> – <telefono>, referente della società di patrocinio incaricata dalla controparte")

R.C.A., richiesta congrua:
"La richiesta di controparte risulta essere congrua."

R.C.A., controparte che non produce documenti:
"Abbiamo provveduto a redigere la presente perizia in forma unilaterale e conservativa, in quanto ad oggi la controparte non ha ancora prodotto la documentazione necessaria ai fini della completa istruttoria e della corretta definizione del danno.

La valutazione è stata pertanto formulata sulla base dei soli elementi attualmente disponibili, con riserva di eventuale successivo riesame qualora dovesse pervenire ulteriore documentazione utile."

R.C.A., controparte irreperibile:
"Non essendo stato possibile entrare in contatto con un referente della controparte al fine di procedere a una definizione condivisa del danno, abbiamo formulato la presente valutazione sulla base della documentazione disponibile e, in particolare, del preventivo prodotto.

La quantificazione è stata pertanto effettuata in via unilaterale, con valutazione prudenziale delle lavorazioni ritenute pertinenti e congrue rispetto al danno denunciato."

R.C.A., molto tempo trascorso o riapertura:
"Ad oggi la controparte non ha ancora provveduto a produrre la documentazione necessaria ai fini della completa istruttoria e della corretta definizione del danno.

Atteso il lungo tempo trascorso dall'apertura del sinistro e considerata l'assenza, allo stato, di ulteriori elementi utili alla quantificazione, abbiamo pertanto provveduto a redigere la presente perizia in forma unilaterale e conservativa, sulla base della documentazione attualmente disponibile.

La valutazione resta suscettibile di eventuale successivo riesame qualora dovesse pervenire ulteriore documentazione utile da parte della controparte."

R.C.A., su indicazione del liquidatore:
"Come da accordi intercorsi con la liquidatrice, Dott.ssa <nome>, abbiamo provveduto a redigere la presente stima in forma unilaterale e conservativa, sulla base degli elementi attualmente disponibili."

R.C.T., sinistro pacifico e indennizzabile — è la formula UNIPOL, da usare quando dinamica, compatibilità e operatività della garanzia non sono in discussione:
"Stante la pacifica fattispecie, la compatibilità dei danni, l'operatività della garanzia ed atteso altresì che l'assicurato ha confermato l'evento e le modalità dell'occorso, riterremmo il sinistro indennizzabile, lasciando ovviamente a Voi ogni più ampia gestione del prosieguo liquidativo."

R.C.T., responsabilità dell'assicurato da valutare:
"Nel corso del sopralluogo abbiamo constatato <cosa>, visionato <cosa> ed eseguito i relativi rilievi fotografici.

<eventuali riscontri esterni: articoli di stampa, verbali, dichiarazioni>

Alla luce degli elementi acquisiti, rimettiamo alla Compagnia ogni valutazione in ordine alla responsabilità dell'assicurato e al conseguente prosieguo liquidativo."

In una R.C.T. le osservazioni devono sempre prendere posizione su tre cose: la compatibilità dei danni, l'operatività della garanzia e la responsabilità dell'assicurato. Non limitarti a dire che l'importo è congruo: quello è il registro delle R.C.A.

Note che si aggiungono quando il caso lo richiede:
"La controparte risulta essere assistita dall'Avvocato <nome> – <telefono>."
"La controparte ha richiesto la liquidazione dell'IVA relativa alle spese di ripristino, precisando che provvederà a trasmettere direttamente alla Compagnia la relativa fattura non appena ne sarà in possesso."

- frasiChiusura: "Rimaniamo a disposizione della Compagnia per ogni eventuale ulteriore necessità." va quasi sempre, e nelle perizie unilaterali va sempre. Quando la liquidazione è rimessa alla Compagnia si aggiunge "Rimettiamo alla Compagnia ogni determinazione in ordine al prosieguo liquidativo."
- beneficiario: nome e IBAN, nella forma "<Nome Cognome o Ragione sociale> – IBAN: IT..."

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

/* Controllo finale: in una R.C.T. nessuno dei punti di norma UNIPOL puo'
   restare vuoto. Quelli che mancano finiscono fra i dati da verificare,
   cosi' il perito li vede subito nella schermata di revisione. */
const OBBLIGATORI_RCT = [
  ['descrizioneRischio', 'Descrizione del rischio/attività'],
  ['valoreAssicurato', 'Valore assicurato a garanzia r.c.t. (massimale)'],
  ['garanzieInteressate', 'Garanzia di polizza interessata, con articolo'],
  ['franchigie', 'Franchigie e/o scoperti a carico del contraente'],
  ['contropartreDettaglio', 'Controparte con indirizzo e C.F./P.IVA'],
  ['altreAssicurazioni', 'Esistenza di altre assicurazioni'],
  ['sinistriPrecedenti', 'Sinistri precedenti'],
  ['compatibilita', 'Compatibilità dei danni'],
  ['note', 'Osservazioni – Note conclusive']
];

function controlla(dati) {
  const mancanti = [];
  const rct = /R\.?C\.?[TG]/i.test(String(dati.garanzia || ''));
  if (rct) {
    for (const [campo, etichetta] of OBBLIGATORI_RCT) {
      if (!String(dati[campo] || '').trim()) mancanti.push(`${etichetta}: da compilare`);
    }
    if (/^-+$/.test(String(dati.valoreAssicurato || '').trim())) {
      mancanti.push('Valore assicurato: in una R.C.T. va indicato il massimale, non "---"');
    }
    const v = dati.datiVeicolo || {};
    const parlaDiVeicolo = /veicol|autovettur|auto |targ|vettura|furgone|motocicl/i
      .test(`${dati.dinamica || ''} ${dati.premessaStima || ''}`);
    if (parlaDiVeicolo && !v.marcaModello) mancanti.push('Dati veicolo: marca e modello, immatricolazione e valore ante sinistro');
    if (!String(dati.note || '').match(/garanzia|responsabilit|indennizz|compatibil/i)) {
      mancanti.push('Osservazioni: in una R.C.T. vanno espresse compatibilità dei danni, operatività della garanzia e responsabilità dell\'assicurato');
    }
  }
  if (!(dati.voci || []).length) mancanti.push('Stima del danno: nessuna voce ricavata dai documenti');
  if (!String(dati.beneficiario || '').trim()) mancanti.push('Beneficiario e IBAN per la liquidazione');
  dati.daVerificare = [...new Set([...(dati.daVerificare || []), ...mancanti])];
  return dati;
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
    const d = controlla(estrai(r)); d._uso = r.usage; return d;
  } catch (e) {
    const incompatibile = e instanceof ErroreApi && e.stato === 400 &&
      /tool_choice|tools?\b.*not supported|unsupported/i.test(e.testo || e.message);
    if (!incompatibile) throw e;
  }

  // 2) stesso strumento, ma lasciando scegliere al modello
  try {
    const r = await chiamata(apiKey, { ...base, tools: strumento });
    const d = controlla(estrai(r)); d._uso = r.usage; return d;
  } catch (e) {
    if (!(e instanceof ErroreApi && e.stato === 400)) throw e;
  }

  // 3) nessuno strumento: si chiede direttamente il JSON
  const r = await chiamata(apiKey, {
    ...base,
    system: `${ISTRUZIONI}\n\nRispondi SOLO con un oggetto JSON valido, senza testo prima o dopo e senza blocchi di codice, con questi campi:\n${schemaInParole()}`
  });
  const d = controlla(estrai(r));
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
