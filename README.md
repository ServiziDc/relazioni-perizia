# Relazioni Perizia

Programma Windows per lo studio **S.T.A.I. s.r.l.**: analizza foto e documenti di un sinistro
con l'intelligenza artificiale di Claude e genera il **rapporto di perizia in Word** già impaginato
sulla carta intestata dello studio.

## Come funziona

1. **Materiali** — trascini nella finestra le foto del danno, la denuncia, il verbale, i preventivi,
   la carta di circolazione. Più file insieme, in qualsiasi ordine. Formati letti: JPG, PNG, WEBP, GIF,
   PDF (anche scansionati), DOCX, TXT, EML.
2. **Analisi** — i materiali vengono inviati all'API di Anthropic, che ricava numero sinistro, polizza,
   controparte, dinamica, voci di stima e note conclusive, nello stile dei rapporti dello studio.
   Quello che non riesce a ricavare dai documenti **non lo inventa**: lo elenca fra i dati da completare.
3. **Revisione** — correggi ogni campo, aggiungi o togli voci di stima, inserisci le deduzioni
   (es. importi già liquidati in prima apertura). Il totale si ricalcola da solo.
4. **Word e fascicolo** — un clic e il programma crea una cartella con dentro la relazione
   e, se vuoi, la copia di tutte le foto e i documenti analizzati.

## Il fascicolo

Nomi e struttura seguono le cartelle che lo studio usa davvero, ricavate dai fascicoli di
novembre 2026:

```
Cave Piancamuno Snc - 1810120260659800_riapertura
├─ Cave Piancamuno Snc - 1810120260659800_riapertura.docx   il rapporto
├─ Cave Piancamuno Snc - 1810120260659800_riapertura.zip    il pacchetto per la compagnia
├─ prev.jpg                                                  i materiali ricevuti
└─ verbale.pdf
```

Quindi: cartella `{contraenteBreve} - {sinistroCompatto}{riapertura}`, Word con lo stesso
nome della cartella, materiali accanto al Word e, dentro, lo ZIP con il Word più i soli
allegati da mandare alla compagnia. `{contraenteBreve}` scrive "Ciemme Srl" dove il rapporto
dice "Ciemme S.r.l.", `{sinistroCompatto}` toglie i trattini dal numero di sinistro e
`{riapertura}` aggiunge `_riapertura` quando è una riapertura.

### Lo ZIP per la compagnia

Nei fascicoli dello studio accanto a ogni rapporto c'è uno ZIP con lo stesso nome, che
contiene il Word e i preventivi: è quello che parte via mail. Il programma lo crea da solo.
Nella schermata di revisione trovi l'elenco dei materiali con una spunta per ciascuno: sono
già spuntati i file che si chiamano `prev…`, `preventivo…`, `verbale`, `cai`, `libretto`,
`cessione`, `fatt…`, `computo`, `denuncia`.

In fondo alla schermata di revisione decidi **dove** creare il fascicolo, **come** chiamare
la cartella e **come** chiamare il file Word. Il nome della cartella arriva già compilato dal
modello impostato nelle impostazioni, per esempio:

```
2026-12-06 - CEM Ambiente S.p.A. - sinistro 1-8101-2026-0571851
├─ Rapporto di perizia - CEM Ambiente S.p.A. 1-8101-2026-0571851.docx
└─ Documentazione
   ├─ foto palo 1.jpg
   ├─ denuncia.pdf
   └─ preventivo controparte.pdf
```

Il modello del nome si cambia dalle impostazioni e accetta i segnaposto `{data}` `{anno}`
`{mese}` `{sinistro}` `{polizza}` `{contraente}` `{controparte}` `{compagnia}` `{garanzia}`
`{perito}`. I caratteri che Windows non accetta nei nomi (`\ / : * ? " < > |`) vengono
sostituiti da soli, e se una cartella con quel nome esiste già viene creata `(2)`, `(3)`…
invece di sovrascrivere.

Sempre dalle impostazioni scegli cosa succede appena finita l'analisi:

- **Mi lascia scegliere nome e percorso** — ti porta alla revisione con i campi già compilati;
- **Crea subito il fascicolo senza chiedere** — per direttissima, senza altri clic.

Il pulsante **Solo il Word, scelgo io dove…** resta per quando ti serve il singolo file
senza creare la cartella.

## Icona

L'icona è il marchio S.T.A.I. s.r.l.: `build/icon.ico` per l'eseguibile, l'installer e la barra
delle applicazioni, `assets/icona.png` per la finestra e `assets/logo.png` per l'intestazione
del programma. Nelle misure piccole (16, 24, 32 e 48 pixel) il bordo viene ritagliato, così le
lettere restano leggibili anche sulla barra delle applicazioni.

## Modalità chiara e scura

Nelle impostazioni, in cima, si sceglie fra **modalità chiara**, **modalità scura** e
**come Windows** (segue il tema di sistema). Il cambio è immediato e viene ricordato.
Entrambi i temi usano la stessa tavolozza di contrasti: testo scuro su fondo chiaro e
viceversa, con l'oro dello studio scurito in modalità chiara perché resti leggibile sul bianco.

## I template

Il programma **non ricostruisce** il rapporto: usa come template i rapporti reali dello studio,
in cui sono stati sostituiti con segnaposto i soli valori variabili. Font, corpo, tabulazioni,
stili, carta intestata, margini e spaziature restano quelli dei file originali, run per run.

| Template | Origine | Struttura |
|----------|---------|-----------|
| `templates/template-rca.docx` | rapporto CEM Ambiente | 11 punti, carta intestata grafica, iniziali in fondo |
| `templates/template-rct.docx` | rapporto Pezzotti | 14 punti (rischio, altre assicurazioni, compatibilità, dati veicolo), intestazione testuale |

Su 28 rapporti di novembre 2026, 26 usano il primo modello e 2 il secondo, con esattamente
questi punti: la verifica è stata fatta confrontando la struttura di tutti e 28.

Il template viene scelto dalla garanzia — **R.C.A.** il primo, **R.C.T.** e **R.C.G.** il secondo —
e si può forzare a mano dal campo "Modello di rapporto" nella schermata di revisione.

I punti si rinumerano da soli: i blocchi *Compatibilità dei danni* e *Dati veicolo* vengono
rimossi se i campi sono vuoti, e la numerazione si ricompatta.

Le voci di stima vengono impaginate riga per riga come negli originali, con le tabulazioni
calcolate sulla lunghezza effettiva del testo perché simbolo e importo cadano sempre sulle
colonne 8364 e 9214 twip, le stesse della riga del danno risarcibile.

### Verifica di fedeltà

Rigenerando i due rapporti di partenza dai template, il risultato ha lo **stesso numero di
paragrafi** e **zero differenze** di stile, font, tabulazioni e impostazioni di pagina
(113 paragrafi per l'R.C.A., 106 per l'R.C.T.). Restano quattro differenze di testo per file,
tutte volute:

- la riga del perito va a capo in un punto diverso, perché il nome ora è configurabile
  dalle impostazioni invece di essere spezzato a metà;
- due righe di stima dell'R.C.A. e una dell'R.C.T. avevano, negli originali, un numero di
  tabulazioni battuto a mano che portava l'importo su una colonna diversa dalle altre righe:
  ora tutti gli importi sono incolonnati con il totale;
- nel rapporto Pezzotti la riga di chiusura della stima riportava `================e`:
  refuso corretto nel template.

### Rifare i template

Se lo studio cambia la carta intestata o la struttura dei punti, basta sostituire i due file
in `templates/` con nuovi .docx che usino gli stessi segnaposto (`{{sinistro}}`, `{{n}}`,
`{{VOCE}}`, `{{TOTALE}}`, `{{ALLEGATO}}`, `{{?compatibilita}}`…) e aggiornare
`templates/modelli.json` con le colonne e i rientri del nuovo modello.

## Come ottenere il programma installabile

Tutto si fa con un doppio clic, dalla cartella del progetto.

| File | A cosa serve |
|------|--------------|
| `AVVIA-PROVA.bat` | avvia il programma senza installarlo, per provarlo |
| `COSTRUISCI-EXE.bat` | crea l'installer `RelazioniPerizia-Setup-x.y.z.exe` nella cartella `dist` |
| `PUBBLICA-AGGIORNAMENTO.bat` | alza la versione, costruisce l'installer e lo carica nelle release GitHub, da cui i computer dello studio si aggiornano da soli |
| `PUBBLICA-SU-GITHUB.bat` | salva il codice sul repository |

La prima volta `COSTRUISCI-EXE.bat` scarica le librerie e ci mette qualche minuto; dalla
seconda in poi sono un paio di minuti. Serve solo **Node.js** installato
(https://nodejs.org, versione LTS) — gli script controllano da soli che ci sia e lo dicono
se manca.

`PUBBLICA-AGGIORNAMENTO.bat` chiede una volta sola un token GitHub (su
https://github.com/settings/tokens, permesso `repo`) e poi lo ricorda, chiede se si tratta
di una correzione o di una nuova funzione e alza il numero di versione di conseguenza.

In alternativa, se preferisci non compilare sul tuo PC: fai il push di un tag
(`git tag v1.2.0 && git push --tags`) e il workflow `.github/workflows/release.yml`
costruisce l'installer su un computer Windows di GitHub e lo pubblica da solo.

## Cosa sa leggere

| Formato | Come viene letto |
|---------|------------------|
| JPG, PNG, WEBP, GIF | immagini, ridotte a 1568 px prima dell'invio |
| PDF | letto direttamente dal modello, anche se scansionato |
| DOCX | testo estratto con mammoth |
| **MSG** (Outlook) | mittente, oggetto, corpo **e gli allegati dentro il messaggio**, che vengono analizzati a loro volta |
| **ZIP, 7Z, RAR, TAR, GZ** | l'archivio viene aperto e i file che conteneva entrano nell'elenco dei materiali, uno per uno |
| TXT, EML, CSV | testo |

Puoi trascinare **cartelle intere**, oppure usare "Aggiungi una cartella…": il programma
scende nelle sottocartelle.

Gli **archivi compressi** vengono estratti in una cartella di lavoro nel profilo utente e i
file che contenevano compaiono nell'elenco con l'etichetta dell'archivio di provenienza: da
lì in poi sono materiali come gli altri, quindi finiscono nell'analisi, nella copia dentro il
fascicolo e nella scelta degli allegati per la compagnia. Gli .zip vengono aperti
direttamente; per 7z, rar e gli zip protetti il programma usa 7za, che viaggia con l'app.
Se un archivio è cifrato con password o illeggibile te lo dice invece di ignorarlo in
silenzio. Limiti: 300 file e 600 MB per archivio. Le cartelle dei periti arrivano spesso con centinaia di foto,
quindi oltre il limite impostato (40 di base, modificabile) le foto in più vengono saltate
e te lo segnala, invece di far esplodere il costo dell'analisi.

## I metadati delle foto

Da ogni foto il programma legge i metadati EXIF: data e ora di scatto, coordinate GPS e
apparecchio. La data che ricorre su più scatti diventa la **Data 1° Sopralluogo**, scritta in
lettere italiane, e te lo segnala nel riquadro dei dati da controllare. Se gli scatti sono di
giorni diversi, il giorno con più foto è il sopralluogo: le altre, di solito, sono le foto
della denuncia o quelle fornite dalla controparte.

Le coordinate vengono passate al modello per **confermare** il luogo del sinistro, mai per
inventarlo: se non combaciano con quanto dichiarato nei documenti, la discordanza finisce fra
i dati da verificare.

L'ora usata è quella dell'orologio della fotocamera, senza conversioni di fuso: è l'ora in cui
eri sul posto.

La **Data restituzione** è invece sempre il giorno in cui si crea il documento, impostata dal
programma e modificabile nella schermata di revisione.

## Autonomia: archivio e ricerca

### L'archivio delle perizie già fatte

Nelle impostazioni si collega la cartella dove lo studio tiene i rapporti degli anni scorsi.
Il programma li legge una volta e ne ricava un indice locale (`archivio.json` nel profilo
utente) con dinamica, voci di stima, importi e osservazioni di ciascuno.

A ogni nuova perizia cerca da solo i casi più somiglianti — confrontando la garanzia e le
parole della dinamica, dei materiali e delle lavorazioni — e li allega alla richiesta di
analisi come riferimento per il registro delle osservazioni, per le voci tipiche e per
l'ordine di grandezza degli importi, con il divieto esplicito di copiarne nomi, targhe,
IBAN, date o importi. Alla fine dell'analisi ti dice quali casi ha usato.

I rapporti d'archivio restano sul computer: viaggia solo l'estratto dei due o tre casi
somiglianti, insieme ai materiali del sinistro in corso.

### La ricerca su internet

Quando è attiva, il modello può cercare in rete durante l'analisi, e lo fa solo per quello
che i documenti non dicono: il prezzo di un ricambio o di un materiale quando manca il
preventivo, la tariffa oraria corrente di zona, il valore di mercato di un veicolo di quel
modello e anno, il riscontro di un evento atmosferico citato nella denuncia.

Tre regole sono scritte nelle istruzioni: quello che si trova in rete non sostituisce mai un
documento, ogni dato preso da internet va dichiarato nelle osservazioni nominando la fonte e
la data — come nella perizia Pini con l'articolo de Il Giorno sul maltempo in Valcamonica — e
non si cercano mai nomi di persone, targhe, codici fiscali o dati della controparte.

Il numero massimo di ricerche per perizia è regolabile (5 di base) e a fine analisi il
programma ti dice quante ne ha fatte.

## Cosa sa già dei vostri rapporti

L'istruzione data al modello contiene le convenzioni ricavate dai 28 rapporti di novembre:

- valore assicurato `---` nelle R.C.A., massimale nelle R.C.T.;
- "Garanzia responsabilità civile auto.", "Non previsti in polizza.", "Non sono emerse
  possibilità di rivalse.", "Non sono emersi sinistri pregressi." come formule predefinite;
- "Perizia effettuata su base documentale" quando non c'è stato sopralluogo;
- la stima costruita per lavorazioni (smontaggio, fornitura, trasporto e smaltimento, nolo,
  oneri per la sicurezza) con la manodopera come ultima voce, nella forma
  "manodopera n. 2 operai x ore 5 a € 40,00 ora", e la tariffa presa dai preventivi
  (nei vostri rapporti compaiono 25,00, 35,00 e 40,00 l'ora) invece che inventata;
- gli importi da dedurre scritti come riga negativa "-a dedurre …", senza riga di totale
  intermedio, come nel rapporto Cave Piancamuno;
- "Danno risarcibile" quando la richiesta è congrua o concordata, "Danno conservativo"
  quando la perizia è unilaterale o manca il sopralluogo;
- le note conclusive nei quattro casi ricorrenti: richiesta congrua, sopralluogo impossibile,
  controparte che non ha prodotto documentazione, importo concordato.

## Primo avvio

Apri **Impostazioni** e inserisci la chiave API Anthropic (`sk-ant-…`), poi premi
**Verifica connessione**: l'app controlla la chiave e riempie l'elenco dei modelli disponibili.
La chiave viene salvata **cifrata** nel profilo utente di Windows (`safeStorage` di Windows DPAPI)
e non lascia mai il computer se non verso l'API di Anthropic.

In alternativa, sui computer dello studio, si può lanciare una volta
`IMPOSTA-CHIAVE-API.bat`: salva la chiave fra le variabili d'ambiente dell'utente
(`ANTHROPIC_API_KEY`) e il programma la trova da sola al primo avvio.

**La chiave non va mai scritta nei file del progetto.** Il codice finisce su GitHub e le
chiavi `sk-ant-` nei repository pubblici vengono trovate da programmi automatici nel giro di
poche ore: la spesa resta a carico del proprietario della chiave. Se una chiave è stata
esposta — anche solo in uno screenshot condiviso — va revocata da
https://console.anthropic.com/settings/keys e sostituita con una nuova.

Nelle impostazioni si configurano anche il nome del perito, il verificatore, la città e la cartella
di salvataggio proposta.

## Aggiornamento automatico

L'app controlla gli aggiornamenti su GitHub a ogni avvio (`ServiziDc/relazioni-perizia`),
scarica la nuova versione in background e mostra il pulsante **Riavvia e installa**.

Per pubblicare una nuova versione:

```bash
npm version patch          # alza il numero di versione
git push --follow-tags     # il workflow GitHub Actions compila e pubblica la release
```

Il workflow `.github/workflows/release.yml` gira su `windows-latest` e usa il `GITHUB_TOKEN`
dell'organizzazione, non serve nessun segreto aggiuntivo.

## Sviluppo

```bash
npm install
npm start                  # avvio in sviluppo
npm run dist               # installer NSIS in dist/ senza pubblicare
```

## Struttura

| File | Cosa fa |
|------|---------|
| `src/main.js` | processo principale, impostazioni cifrate, dialoghi, auto-update |
| `src/preload.js` | ponte sicuro verso l'interfaccia (`contextIsolation` attivo) |
| `src/extract.js` | lettura dei file: foto ridimensionate, PDF, DOCX via mammoth |
| `src/ai.js` | chiamata all'API Anthropic, schema della relazione, ricerca web, controllo dei punti obbligatori |
| `src/archivio.js` | indice delle perizie già fatte e ricerca dei casi simili |
| `src/docgen.js` | generazione del `.docx` con la libreria `docx` |
| `src/renderer/` | interfaccia: materiali, revisione, impostazioni |
| `assets/` | carta intestata e firma estratte dai rapporti esistenti |

## Note

- Le foto vengono ridotte a 1568 px di lato prima dell'invio, per contenere i costi.
- I PDF oltre 28 MB vengono segnalati e saltati.
- I file `.doc` vecchio formato vanno convertiti in `.docx` o PDF.
