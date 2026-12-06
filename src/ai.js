'use strict';

const API = 'https://api.anthropic.com/v1';
const VERSIONE_API = '2023-06-01';

/* ---------------- schema della relazione ---------------- */
const SCHEMA = {
  type: 'object',
  properties: {
    compagnia: { type: 'string', description: 'Compagnia assicurativa destinataria, es. UNIPOL S.p.A. oppure Linear Assicurazioni' },
    sinistro: { type: 'string', description: 'Numero sinistro con il trattino al posto della barra: "1-8101-2026-0810356", mai "1/8101/2026/0810356"' },
    polizza: { type: 'string', description: 'Solo le ultime due parti del numero di polizza, unite dal trattino: da "1/230/118992649" si scrive "230-118992649"' },
    agenzia: { type: 'string', description: 'SOLO il numero dell\'agenzia, cifre e nient\'altro (es. "39693"). Mai il nome, la città o la parola Agenzia. Se nei documenti non c\'è, lascia vuoto' },
    contraente: { type: 'string' },
    controparte: { type: 'string', description: 'Solo nome della controparte' },
    dataSinistro: { type: 'string', description: 'Data in lettere italiane, es. 8 Ottobre 2026' },
    dataIncarico: { type: 'string' },
    dataSopralluogo: { type: 'string', description: 'Data del primo sopralluogo oppure la dicitura trovata, es. Perizia effettuata su base documentale' },
    dataRestituzione: { type: 'string', description: 'La data in cui si redige il rapporto, cioè oggi: la imposta il programma, non serve ricavarla dai documenti' },
    garanzia: { type: 'string', enum: ['R.C.A.', 'R.C.T.', 'R.C.G.', 'Incendio', 'Furto', 'Altro'], description: 'R.C.A. usa il modello a 11 punti; R.C.T. e R.C.G. quello a 14 punti' },
    riapertura: { type: 'boolean', description: 'true se si tratta di riapertura di un sinistro già liquidato' },
    luogo: { type: 'string', description: 'Luogo del sinistro, es. Pian Camuno (BS) – Via Provinciale 13/B.' },
    descrizioneRischio: { type: 'string', description: 'OBBLIGATORIO nelle R.C.T.: il bene o l\'attività assicurata, in poche parole. Es. "Condominio.", "Proprietà di appartamento adibito ad abitazione abituale."' },
    valoreAssicurato: { type: 'string', description: 'Nelle R.C.T. il massimale, es. "R.C.T.: € 500.000,00" — mai "---". Nelle R.C.A. "---"' },
    garanzieInteressate: { type: 'string', description: 'Nelle R.C.A. "Garanzia responsabilità civile auto." Nelle R.C.T. va nominata la singola garanzia UNIPOL che opera, con l\'articolo se leggibile nei documenti' },
    franchigie: { type: 'string', description: 'Franchigie e/o scoperti, es. € 100,00 oppure Non previsti in polizza.' },
    contropartreDettaglio: { type: 'string', description: 'Punto 5 in entrambi i modelli: prima riga nome – Comune (PR) – via; seconda riga, dopo un ritorno a capo, "C.F.: …" oppure "P. Iva: …". Il codice va sempre indicato' },
    rivalsa: { type: 'string' },
    altreAssicurazioni: { type: 'string', description: 'OBBLIGATORIO nelle R.C.T.: di norma "Non sono emerse altre assicurazioni."' },
    sinistriPrecedenti: { type: 'string' },
    dinamica: { type: 'string', description: 'Modalità, cause del sinistro e natura del danno. Prosa tecnica impersonale al plurale (abbiamo/riteniamo), 3-8 righe, come nei rapporti di perizia S.T.A.I.' },
    compatibilita: { type: 'string', description: 'OBBLIGATORIO nelle R.C.T.: se i danni risultano compatibili usa esattamente la frase "Sulla base delle dichiarazioni acquisite e della documentazione attualmente disponibile, la natura dei danni denunciati risulta compatibile con la dinamica descritta."; se non lo sono, spiega in prosa cosa non collima' },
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
          descrizione: { type: 'string', description: 'Descrizione della lavorazione, senza importo, che comincia con un trattino. Spezzarla con ritorni a capo in righe da MASSIMO 62 caratteri: ogni riga diventa una riga del rapporto e l\'importo va a fianco dell\'ultima. La manodopera è l\'ultima voce, senza trattino: "manodopera n. 2 operai x ore 8 a € 40,00" per le opere, "manodopera x ore 20 a € 40,00" per la carrozzeria' },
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
- Nella voce Agenzia va SOLO il numero dell'agenzia, cifre e nient'altro: nei rapporti dello studio sono sempre numeri di quattro o cinque cifre (39693, 54810, 2696). Se nei documenti non si trova, lascia il campo vuoto e mettilo in "daVerificare": non scrivere il nome dell'agenzia né la città.
- NON inventare numeri di sinistro, polizza, targhe, codici fiscali, IBAN, tariffe o importi: se un dato non è nei materiali lascia la stringa vuota e mettilo in "daVerificare".

=== IL PUNTO "CONTROPARTE" (punto 5 in entrambi i modelli) ===
Due righe, separate da un ritorno a capo:
  prima riga: nome o ragione sociale – Comune (sigla provincia) – via e civico.
  seconda riga: "C.F.: <codice>." per le persone fisiche, "P. Iva: <numero>." per società, ditte, Comuni ed enti.
Il codice fiscale o la partita IVA ci vanno SEMPRE: si trovano nella denuncia, nel verbale, nel preventivo, nella carta di circolazione o nella visura. Se proprio non risultano, lascia la seconda riga vuota e scrivilo in "daVerificare": serve alla Compagnia per liquidare.
Esempi reali:
"Fabio Gorga – Solto Collina (BG) – Via Montagnola 2.
C.F.: GRGFBA63E29B711R."
"Comune di Massalengo – Piazza della Pace 1 – Massalengo (LO).
P. Iva: 06884880151."

=== DUE MODELLI DI RAPPORTO ===
R.C.A. (11 punti) e R.C.T./R.C.G. (14 punti). Il modello si sceglie dalla garanzia.

I punti della R.C.A. sono SEMPRE questi undici, in quest'ordine: 1 Luogo del sinistro, 2 Valore assicurato, 3 Garanzie di polizza interessate, 4 Franchigie e/o scoperti, 5 Controparte, 6 Potenziale rivalsa, 7 Sinistri precedenti, 8 Modalità cause del sinistro e natura del danno, 9 STIMA DEL DANNO, 10 Osservazioni – Note conclusive, 11 Allegati.
Nella R.C.A. non esistono i punti "Compatibilità dei danni" e "Dati veicolo": dopo la dinamica si passa direttamente alla stima. Quindi nelle R.C.A. lascia vuoti i campi compatibilita, descrizioneRischio, altreAssicurazioni e datiVeicolo, anche quando il danno riguarda un veicolo: la compatibilità, se va detta, si dice nelle osservazioni.

--- R.C.A.: come si scrive la dinamica ---
Nel punto "Modalità, cause del sinistro (come da denuncia/verbale) e natura del danno" il danneggiato NON va mai chiamato per nome: si scrive "la controparte", "di controparte", "di proprietà della controparte", "del veicolo di controparte", "dell'immobile di controparte", scegliendo di volta in volta la forma che scorre meglio nella frase. Il nome e i dati del danneggiato stanno soltanto nel punto "Controparte". Questo vale anche per società, Comuni e condomini danneggiati.
Esempi reali dello studio:
"Il conducente del veicolo assicurato targato GK078LT, in fase di manovra, andava accidentalmente ad urtare e danneggiare l'unità esterna dell'impianto di condizionamento di controparte."
"L'operatore del mezzo assicurato targato CE706JM, durante l'esecuzione dei lavori mediante il braccio della betoniera, urtava accidentalmente il canale di gronda dell'immobile di controparte."
L'assicurato invece si indica come "il conducente del veicolo assicurato targato <targa>" o "l'operatore del mezzo assicurato targato <targa>".

FRASI CHE NON VANNO MAI TOCCATE né riscritte: la frase di apertura "In ordine al Vostro pregiato incarico abbiamo proceduto a svolgere gli opportuni accertamenti e dopo aver assunto tutte le possibili informazioni siamo a riferire come segue:" è stampata nel modello e non va riprodotta nei campi.

--- R.C.A.: formule fisse, da scrivere sempre identiche ---
- garanzieInteressate: "Garanzia responsabilità civile auto." — sempre questa, senza aggiunte.
- rivalsa: "Non sono emerse possibilità di rivalse." — sempre questa.
- valoreAssicurato: "---"
- franchigie: "Non previsti in polizza." (o "€500,00 Come da scheda incarico." se risulta dalla scheda mandato)
- sinistriPrecedenti: "Non sono emersi sinistri pregressi." oppure "Diversi sinistri pregressi." / "Un sinistro pregresso segnalato a portale dei collaboratori."
- agenzia: solo il numero, cifre e nient'altro.

--- R.C.T. / R.C.G.: TUTTI I PUNTI VANNO COMPILATI ---
Nessuno di questi campi può restare vuoto: se il dato non è nei documenti, scrivi la formula di rito e segnala la verifica in "daVerificare".
- descrizioneRischio: l'attività o il bene assicurato, in poche parole. Esempi reali: "Condominio.", "Proprietà di appartamento adibito ad abitazione abituale.", "Responsabilità civile derivante da fatti della vita privata, compresa la proprietà e la custodia di animali."
- valoreAssicurato: il massimale, nella forma "R.C.T.: € 1.000.000,00". Mai "---" in una R.C.T.
- garanzieInteressate: va nominata la SINGOLA garanzia della polizza UNIPOL che opera, con l'articolo quando è leggibile nei documenti. Esempi reali: "Garanzia responsabilità civile verso terzi (proprietà del fabbricato).", "Garanzia base \u201cProprietà delle Abitazioni\u201d", "Garanzia responsabilità civile Vita Privata di cui all'Art. 3.1.2, lett. m), relativa alla proprietà, possesso, uso o custodia di animali." Non cavarsela con un generico "responsabilità civile verso terzi".
- franchigie: "Non previste in polizza." (al femminile, nelle R.C.T.), oppure l'importo, oppure il rimando al prospetto: "Nessuna franchigia e nessuno scoperto per la garanzia base \u201cProprietà delle Abitazioni\u201d, come da prospetto riepilogativo della Sezione Danni a Terzi."
- contropartreDettaglio: nome, Comune (sigla), via sulla prima riga; C.F. o P.IVA sulla seconda.
- altreAssicurazioni: "Non sono emerse altre assicurazioni."
- compatibilita: giudizio esplicito, mai vuoto.
  Quando dalla tua analisi i danni risultano compatibili, scrivi ESATTAMENTE questa frase, senza riformularla:
  "Sulla base delle dichiarazioni acquisite e della documentazione attualmente disponibile, la natura dei danni denunciati risulta compatibile con la dinamica descritta."
  Se c'è stato il sopralluogo puoi farla precedere dal resoconto di ciò che hai constatato, come in "Nel corso del sopralluogo abbiamo constatato la presenza della pianta caduta, visionato il veicolo ed eseguito i rilievi fotografici.", ma la frase di giudizio resta quella sopra.
  Solo se i danni NON risultano compatibili, o lo sono in parte, descrivi in prosa quali elementi non collimano e perché, senza usare la frase standard.
- datiVeicolo: se il danno è a un veicolo vanno compilati marca e modello, prima immatricolazione e valore ante sinistro; la targa se risulta.
- dinamica: due capoversi. Il primo racconta il fatto (data, luogo, chi, cosa). Il secondo, quando serve, spiega la causa tecnica: "Il distacco appare presumibilmente riconducibile a fenomeni di degrado localizzato della gronda, verosimilmente favoriti dall'azione degli agenti atmosferici."

=== LA STIMA ===
- premessaStima: "- Intervento per riparazione <veicolo> mediante:" per la carrozzeria, "- Intervento da <mestiere> per ripristino <bene>\nmediante:" per le opere.
- lavorazione (solo R.C.T.): riga numerata che descrive l'intervento nel suo insieme, nella forma "1) – Raddrizzatura, preparazione, riverniciatura e lucidatura". Va compilata quando la stima riguarda la riparazione di un veicolo.
- voci: ogni descrizione comincia con un trattino e va spezzata in righe da massimo 62 caratteri con ritorni a capo; l'importo va a fianco dell'ultima riga.
- LA MANODOPERA è sempre l'ultima voce, senza trattino e con un rientro in più, e si scrive così:
  opere edili, stradali e impiantistiche: "manodopera n. 2 operai x ore 8 a € 40,00"
  carrozzeria: "manodopera x ore 20 a € 40,00"
  Niente "ora" o "l'ora" in coda all'importo: si chiude con la cifra.
  L'importo della manodopera NON si inventa e non si prende da un totale: è il prodotto operai × ore × tariffa, e il programma lo ricalcola. Quindi i tre numeri devono essere quelli veri.
  Se il preventivo non dice le ore, STIMALE tu guardando le lavorazioni e le foto, e dichiara la stima nel campo daVerificare: per esempio la sostituzione di un palo di pubblica illuminazione vale circa 4 ore per 2 operai, il rifacimento di un canale di gronda 4-6 ore per 2 operai, una riparazione di carrozzeria su un pannello 8-10 ore. Scrivi sempre un numero: una manodopera senza ore non si può controllare.
  Carrozzeria: "-ricambi, fornitura di n. 1 gruppo ottico posteriore sinistro", "-materiale di consumo", "-azzeramento sensori", "-smaltimento rifiuti", e come ultima voce "manodopera x ore 20 a € 40,00" (tariffe viste: 40,00, 49,00 e 50,00 l'ora).
  Opere edili e stradali: "-smontaggio e rimozione…", "-fornitura di…", "-trasporto e smaltimento…", "-nolo piattaforma…", "-oneri per la sicurezza…", e come ultima voce "manodopera n. 2 operai x ore 8 a € 40,00" (tariffe viste: 25,00, 35,00 e 40,00).
  La tariffa oraria si ricava dai preventivi o dal computo metrico: se non c'è, usa € 40,00 per le opere e € 50,00 per la carrozzeria e segnalalo in daVerificare.
- deduzioni: importo POSITIVO e descrizione senza trattino ("importo già precedentemente valutato con perizia unilaterale conservativa"); il programma le scrive come riga negativa.
- etichettaTotale: "Danno risarcibile" se la richiesta è congrua, concordata o il sinistro è pacificamente indennizzabile; "Danno conservativo" se la perizia è unilaterale, manca il sopralluogo, la controparte non ha prodotto documenti o la responsabilità è ancora da valutare.

=== OSSERVAZIONI – NOTE CONCLUSIVE ===
Scegli il caso che corrisponde ai documenti e scrivi in quello stile. Sono le formule realmente usate dallo studio.

REGOLA DI LUNGHEZZA: le osservazioni sono brevi. Nei casi semplici bastano una o due frasi, come in questo esempio dello studio:
"A seguito della ricezione del preventivo di ripristino trasmesso dalla controparte, esaminata la documentazione prodotta, riteniamo la richiesta economica formulata congrua rispetto ai danni riscontrati e agli interventi necessari."
Non allungare con premesse, riepiloghi di quanto già scritto nei punti precedenti o frasi di cortesia. Si arriva a tre o quattro capoversi solo quando il caso lo impone davvero: perizia unilaterale, responsabilità da valutare, riscontri esterni da citare.
NELLE OSSERVAZIONI NON SI PARLA DI SOLDI. Vietato scrivere "oltre IVA", "IVA esclusa", "IVA compresa", e vietato ripetere importi, cifre, percentuali o riferimenti al costo delle lavorazioni: quello sta nella stima, che è il punto apposito. Si dice se la richiesta è congrua, se l'importo è stato concordato e con chi, non quanto.
Unica eccezione: se il perito lo chiede espressamente nelle indicazioni iniziali, allora puoi trattare l'IVA o i costi nelle osservazioni.
IN FONDO ALLE OSSERVAZIONI, quando il dato c'è, va il nome della controparte seguito dal suo IBAN: va messo nel campo "beneficiario", non dentro "note". L'IBAN non è un riferimento di costo e ci va sempre.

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
Solo se il perito lo chiede nelle indicazioni iniziali, si può aggiungere la nota sull'IVA, nella forma: "La controparte ha richiesto la liquidazione dell'IVA relativa alle spese di ripristino, precisando che provvederà a trasmettere direttamente alla Compagnia la relativa fattura non appena ne sarà in possesso." Senza quella richiesta, dell'IVA non si parla.

- frasiChiusura: "Rimaniamo a disposizione della Compagnia per ogni eventuale ulteriore necessità." va quasi sempre, e nelle perizie unilaterali va sempre. Quando la liquidazione è rimessa alla Compagnia si aggiunge "Rimettiamo alla Compagnia ogni determinazione in ordine al prosieguo liquidativo."
- beneficiario: nome e IBAN, nella forma "<Nome Cognome o Ragione sociale> – IBAN: IT..."

=== I METADATI DELLE FOTO ===
Insieme alle foto ricevi, quando ci sono, la data e l'ora di scatto e le coordinate GPS lette dai metadati.
- La data di scatto delle foto del sopralluogo è la "Data 1° Sopralluogo": usala se dai documenti non risulta una data diversa, scritta in lettere italiane.
- Se gli scatti sono di giorni diversi, il sopralluogo è il giorno con più foto; gli altri possono essere foto fornite dalla controparte o scattate alla denuncia, e non vanno confuse con il sopralluogo.
- Le coordinate servono a confermare il luogo del sinistro, non a inventarlo: se non combaciano con quanto dichiarato nei documenti, non toccare il luogo e segnala la discordanza in "daVerificare".
- Se nessuna foto ha la data e dai documenti non risulta un sopralluogo, scrivi "Perizia effettuata su base documentale".

=== IL VALORE DEL VEICOLO ANTE SINISTRO (solo R.C.T.) ===
Questo punto esiste solo nel modello R.C.T. Quando il danno riguarda un veicolo, il punto "Dati veicolo" vuole il valore che il veicolo aveva poco prima del sinistro. Va stimato, non lasciato in bianco. Procedi così:
1. Raccogli dai documenti tutto quello che identifica il veicolo: marca, modello, allestimento e motorizzazione, mese e anno di prima immatricolazione, chilometraggio, alimentazione. Stanno nella carta di circolazione, nel libretto, nel preventivo di carrozzeria o nella denuncia.
2. Con lo strumento di ricerca, se disponibile, cerca gli annunci di usato dello stesso modello e anno sui portali italiani (AutoScout24, Subito, Automobile.it, Quattroruote): confronta più annunci comparabili per anno e chilometraggio, non uno solo.
3. Dalla forchetta degli annunci ricava un valore prudenziale, arrotondato alle centinaia, tenendo conto dell'età, dei chilometri e dello stato dichiarato. Gli annunci sono prezzi di richiesta, non di vendita: sta nella parte bassa della forchetta.
4. Scrivilo in datiVeicolo.valoreAnte nella forma "€ 5.500,00".
5. Nelle osservazioni dichiara come ci sei arrivato, con la data: "Il valore del veicolo ante sinistro è stato stimato in € 2.000,00 sulla base degli annunci di usato comparabili per modello, anno e chilometraggio rilevati in data odierna sui principali portali di settore."
6. Se la stima del danno si avvicina o supera il valore del veicolo, dillo nelle osservazioni e valuta il criterio dell'antieconomicità della riparazione, indicando che il risarcimento non può eccedere il valore del bene.
Se i documenti non bastano a identificare il veicolo, o la ricerca non dà annunci comparabili, lascia il campo vuoto e scrivilo in "daVerificare": meglio un campo da compilare a mano che un valore inventato.

=== RICERCA SU INTERNET ===
Quando lo strumento di ricerca è disponibile, usalo con parsimonia e solo per quello che i documenti non dicono:
- il prezzo di listino di un ricambio o di un materiale, quando manca il preventivo e l'importo va ricostruito;
- la tariffa oraria corrente di carrozzeria o di una lavorazione edile nella zona del sinistro;
- il riscontro di un evento atmosferico o di un fatto di cronaca che compare nella denuncia (maltempo, nubifragio, allagamento, grandine), cercando la cronaca locale di quella data;
- il valore di mercato di un veicolo di quell'anno e modello, come spiegato qui sopra.
Regole ferree:
- quello che trovi in rete non sostituisce mai un documento: se c'è il preventivo, vale il preventivo.
- ogni dato preso da internet va dichiarato nelle osservazioni, nominando la fonte e la data, come nella perizia Pini: "L'ondata di maltempo che ha interessato la Valcamonica il 20/08/2026 trova riscontro nell'articolo pubblicato in pari data da Il Giorno". Se è un riscontro di cronaca, aggiungilo anche fra gli allegati.
- se la ricerca non dà nulla di solido, non inventare: lascia il campo vuoto e scrivilo in "daVerificare".
- non cercare mai nomi di persone, targhe, codici fiscali o dati della controparte.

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

/* parole che in un nome di controparte non identificano nessuno */
const GENERICHE = new Set(['comune','condominio','societa','società','spa','s.p.a.','srl','s.r.l.','snc','s.n.c.','sas','s.a.s.','ditta','immobiliare','residenza','scala','via','palazzo','consorzio','azienda','gruppo','center','service','italia']);

/** nelle R.C.A. la dinamica deve dire "controparte", non il nome del danneggiato */
function nomeNellaDinamica(dati) {
  const dinamica = String(dati.dinamica || '').toLowerCase();
  if (!dinamica) return false;
  const nome = String(dati.controparte || '').replace(/[.,]/g, ' ');
  const pezzi = nome.split(/\s+/).filter(w => w.length > 3 && !GENERICHE.has(w.toLowerCase()));
  return pezzi.some(w => dinamica.includes(w.toLowerCase()));
}

/* formule che nelle R.C.A. non cambiano mai */
const FISSE_RCA = {
  garanzieInteressate: 'Garanzia responsabilità civile auto.',
  rivalsa: 'Non sono emerse possibilità di rivalse.'
};

/* nelle osservazioni non si parla di IVA ne' di importi, salvo richiesta del perito */
function soldiNelleNote(note) {
  const t = String(note || '');
  const iva = /\biva\b/i.test(t);
  const cifre = /(?:€\s?[\d.]+|[\d.]+\s?(?:euro|€)|\b\d{1,3}(?:\.\d{3})+,\d{2}\b)/i.test(t);
  return { iva, cifre, trovato: iva || cifre };
}

/** nei rapporti dello studio il numero di sinistro usa il trattino, mai la barra */
function numeroSinistro(valore) {
  return String(valore || '').trim()
    .replace(/[\u2010-\u2015\u2212]/g, '-')      // trattini tipografici
    .replace(/\s*[\/\\]\s*/g, '-')
    .replace(/\s*-\s*/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** della polizza si riportano solo le ultime due parti, unite dal trattino */
function numeroPolizza(valore) {
  const pezzi = numeroSinistro(valore).split('-').filter(Boolean);
  return pezzi.length > 2 ? pezzi.slice(-2).join('-') : pezzi.join('-');
}

/* ---------- la riga della manodopera ----------
   Forma canonica dei rapporti dello studio:
     opere        "manodopera n. 2 operai x ore 6 a € 40,00"
     carrozzeria  "manodopera x ore 15 a € 45,00"
   L'importo non si prende per buono: si ricalcola operai x ore x tariffa. */
const numIt = t => Number(String(t).replace(/\./g, '').replace(',', '.'));
const euroIt = n => n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.');

function sistemaManodopera(dati) {
  const avvisi = [];
  const rct = /R\.?C\.?[TG]/i.test(String(dati.garanzia || ''));
  for (const voce of (dati.voci || [])) {
    const testo = String(voce.descrizione || '');
    if (!/manodopera/i.test(testo)) continue;

    const mOperai = testo.match(/n\.?\s*(\d+)\s*opera/i);
    const mOre = testo.match(/ore\s*([\d]+(?:[,.]\d+)?)/i);
    const mTariffa = testo.match(/€\s*([\d.]+(?:,\d{1,2})?)/);
    if (!mOre || !mTariffa) {
      avvisi.push('Manodopera: scrivila come "manodopera n. 2 operai x ore 6 a € 40,00" con ore e tariffa, così il programma può fare il conto');
      continue;
    }
    const operai = mOperai ? Number(mOperai[1]) : 1;
    const ore = numIt(mOre[1]);
    const tariffa = numIt(mTariffa[1]);
    const calcolato = Math.round(operai * ore * tariffa * 100) / 100;

    const ore_ = String(mOre[1]).replace('.', ',');
    voce.descrizione = rct && !mOperai
      ? `manodopera x ore ${ore_} a € ${euroIt(tariffa)}`
      : `manodopera n. ${operai} operai x ore ${ore_} a € ${euroIt(tariffa)}`;

    const prima = Number(voce.importo) || 0;
    if (Math.abs(prima - calcolato) > 0.01) {
      avvisi.push(`Manodopera: ${operai} × ${ore_} ore × € ${euroIt(tariffa)} fa € ${euroIt(calcolato)}` +
        (prima ? `, non € ${euroIt(prima)}: ho messo il risultato del conto` : ': importo calcolato dal programma'));
      voce.importo = calcolato;
    }
  }
  return avvisi;
}

function controlla(dati, indicazioni = '') {
  const mancanti = [];

  if (dati.sinistro !== undefined) dati.sinistro = numeroSinistro(dati.sinistro);
  if (dati.polizza !== undefined) {
    const prima = String(dati.polizza || '').trim();
    dati.polizza = numeroPolizza(prima);
    if (prima && dati.polizza && numeroSinistro(prima) !== dati.polizza) {
      mancanti.push(`Polizza: riportate le ultime due parti (${dati.polizza}); nei documenti risulta "${prima}"`);
    }
  }
  if (dati.sinistro && !/^\d-\d{4}-\d{4}-\d{7}$/.test(dati.sinistro)) {
    mancanti.push(`Sinistro n. ${dati.sinistro}: controlla il formato, nei rapporti dello studio è tipo 1-8101-2026-0810356`);
  }
  const eRca = /R\.?C\.?A/i.test(String(dati.garanzia || ''));

  // nelle R.C.A. due voci sono formule fisse: si riportano sempre identiche,
  // e se il modello aveva scritto altro lo si segnala invece di perderlo
  if (eRca) {
    for (const [campo, formula] of Object.entries(FISSE_RCA)) {
      const scritto = String(dati[campo] || '').trim();
      if (scritto && scritto !== formula) {
        mancanti.push(`${campo === 'rivalsa' ? 'Potenziale rivalsa' : 'Garanzie di polizza interessate'}: riportata la formula fissa; il modello aveva scritto "${scritto.slice(0, 90)}"`);
      }
      dati[campo] = formula;
    }
  }

  // Agenzia: solo il numero. Se il modello ci mette altro, si tiene la cifra;
  // se non c'e' nessuna cifra il campo resta vuoto.
  if (dati.agenzia !== undefined) {
    const grezzo = String(dati.agenzia || '').trim();
    const cifre = (grezzo.match(/\d{3,6}/) || [''])[0];
    if (grezzo && !cifre) mancanti.push('Agenzia: nei documenti non risulta il numero di agenzia');
    dati.agenzia = cifre;
  }
  if (!String(dati.agenzia || '').trim()) {
    mancanti.push('Agenzia: numero da reperire (va indicato solo il numero)');
  }
  const rct = /R\.?C\.?[TG]/i.test(String(dati.garanzia || ''));
  if (!rct && nomeNellaDinamica(dati)) {
    mancanti.push('Modalità, cause del sinistro: nelle R.C.A. il danneggiato va chiamato "controparte", non per nome');
  }
  if (rct) {
    for (const [campo, etichetta] of OBBLIGATORI_RCT) {
      if (!String(dati[campo] || '').trim()) {
        mancanti.push(campo === 'compatibilita'
          ? 'Compatibilità dei danni: da compilare — se sono compatibili vale la frase standard dello studio'
          : `${etichetta}: da compilare`);
      }
    }
    if (/^-+$/.test(String(dati.valoreAssicurato || '').trim())) {
      mancanti.push('Valore assicurato: in una R.C.T. va indicato il massimale, non "---"');
    }
    const v = dati.datiVeicolo || {};
    const parlaDiVeicolo = /veicol|autovettur|auto |targ|vettura|furgone|motocicl/i
      .test(`${dati.dinamica || ''} ${dati.premessaStima || ''}`);
    if (parlaDiVeicolo && !v.marcaModello) mancanti.push('Dati veicolo: marca e modello, immatricolazione e valore ante sinistro');
    if (v.marcaModello && !String(v.valoreAnte || '').trim()) {
      mancanti.push('Valore veicolo ante sinistro: da stimare sugli annunci di usato comparabili');
    }
    // riparazione che si avvicina al valore del bene: va detto nelle osservazioni
    const numero = t => Number(String(t || '').replace(/[^\d,.]/g, '').replace(/\./g, '').replace(',', '.')) || 0;
    const valore = numero(v.valoreAnte);
    const danno = (dati.voci || []).reduce((a, x) => a + (Number(x.importo) || 0), 0)
      - (dati.deduzioni || []).reduce((a, x) => a + (Number(x.importo) || 0), 0);
    if (valore > 0 && danno > valore * 0.7 && !/antiecon|supera il valore|valore del bene/i.test(String(dati.note || ''))) {
      mancanti.push(`La stima (€ ${danno.toFixed(2)}) sfiora o supera il valore del veicolo (${v.valoreAnte}): valutare l'antieconomicità della riparazione e dirlo nelle osservazioni`);
    }
    if (!String(dati.note || '').match(/garanzia|responsabilit|indennizz|compatibil/i)) {
      mancanti.push('Osservazioni: in una R.C.T. vanno espresse compatibilità dei danni, operatività della garanzia e responsabilità dell\'assicurato');
    }
  }
  // nel punto 5 ci vuole sempre il codice fiscale o la partita IVA
  const cp = String(dati.contropartreDettaglio || '');
  if (cp.trim()) {
    const haCodice = /C\.?\s?F\.?\s*:|codice\s+fiscale|P\.?\s?IVA|partita\s+iva/i.test(cp)
      || /\b[A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]\b/i.test(cp)
      || /\b\d{11}\b/.test(cp);
    if (!haCodice) {
      mancanti.push('Controparte: manca il codice fiscale o la partita IVA, che vanno sulla seconda riga del punto 5');
    }
  } else {
    mancanti.push('Controparte: punto 5 da compilare con nome, indirizzo e codice fiscale o partita IVA');
  }

  mancanti.push(...sistemaManodopera(dati));
  if (!(dati.voci || []).length) mancanti.push('Stima del danno: nessuna voce ricavata dai documenti');
  if (!String(dati.beneficiario || '').trim()) mancanti.push('Beneficiario e IBAN per la liquidazione');

  const chiesto = /\biva\b|cost|prezz|import/i.test(String(indicazioni || ''));
  if (!chiesto) {
    const s = soldiNelleNote(dati.note);
    if (s.iva) mancanti.push('Osservazioni: compare l\'IVA, che non va citata se non l\'hai chiesto tu nelle indicazioni');
    else if (s.cifre) mancanti.push('Osservazioni: compaiono degli importi, che vanno lasciati alla stima');
  }
  dati.daVerificare = [...new Set([...(dati.daVerificare || []), ...mancanti])];
  return dati;
}

async function analizzaDocumenti({ apiKey, modello, contenuti, note, cfg, archivio, scatti, ricercaWeb, maxRicerche }) {
  if (!contenuti.length) throw new Error('Nessun materiale da analizzare.');
  const contesto = [];
  if (note && note.trim()) contesto.push({ type: 'text', text: `Indicazioni del perito:\n${note.trim()}` });
  contesto.push({ type: 'text', text: `Perito incaricato: ${cfg.perito}. Verificata da: ${cfg.verificatore}. Sede: ${cfg.citta}.` });
  if (scatti && scatti.trim()) contesto.push({ type: 'text', text: scatti });
  if (archivio && archivio.trim()) contesto.push({ type: 'text', text: archivio });

  const messaggio = [{ role: 'user', content: [...contesto, ...blocchi(contenuti)] }];
  const base = { model: modello, max_tokens: 8000, system: ISTRUZIONI, messages: messaggio };
  const compila = { name: 'compila_relazione', description: 'Compila i campi del rapporto di perizia.', input_schema: SCHEMA };
  const cerca = { type: 'web_search_20250305', name: 'web_search', max_uses: Math.max(1, Number(maxRicerche) || 5) };

  const estrai = risposta => {
    const uso = risposta.content.find(b => b.type === 'tool_use' && b.name === 'compila_relazione')
      || risposta.content.find(b => b.type === 'tool_use' && b.name !== 'web_search');
    if (uso) return uso.input;
    const testo = risposta.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
    return jsonDaTesto(testo);
  };

  // dal tentativo piu' ricco al piu' compatibile: il primo che riesce vince
  const tentativi = [];
  if (ricercaWeb) {
    tentativi.push({
      nome: 'con ricerca su internet',
      corpo: { ...base, tools: [compila, cerca], tool_choice: { type: 'auto' },
        system: `${ISTRUZIONI}\n\nQuando hai finito di cercare, chiudi SEMPRE chiamando lo strumento compila_relazione.` }
    });
  }
  tentativi.push({ nome: 'strumento obbligatorio', corpo: { ...base, tools: [compila], tool_choice: { type: 'tool', name: 'compila_relazione' } } });
  tentativi.push({ nome: 'strumento libero', corpo: { ...base, tools: [compila] } });
  tentativi.push({
    nome: 'solo JSON',
    corpo: { ...base, system: `${ISTRUZIONI}\n\nRispondi SOLO con un oggetto JSON valido, senza testo prima o dopo e senza blocchi di codice, con questi campi:\n${schemaInParole()}` }
  });

  let ultimo = null;
  for (let i = 0; i < tentativi.length; i++) {
    try {
      const r = await chiamata(apiKey, tentativi[i].corpo);
      const d = controlla(estrai(r), note);
      d._uso = r.usage;
      d._metodo = tentativi[i].nome;
      d._ricerche = (r.usage && r.usage.server_tool_use && r.usage.server_tool_use.web_search_requests) || 0;
      return d;
    } catch (e) {
      ultimo = e;
      const ultimoTentativo = i === tentativi.length - 1;
      // si ripiega sul tentativo successivo sia se l'API rifiuta la richiesta,
      // sia se il modello ha risposto senza i dati della relazione
      const recuperabile = (e instanceof ErroreApi && e.stato === 400) || !(e instanceof ErroreApi);
      if (ultimoTentativo || !recuperabile) throw e;
    }
  }
  throw ultimo;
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
