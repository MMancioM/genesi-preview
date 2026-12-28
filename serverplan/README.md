# GENESI su Serverplan

Il ramo `develop` aggiorna automaticamente solo https://preview.genesimusic.com/ quando cambia il frontend o la configurazione Serverplan. Un push su `main` non pubblica il sito ufficiale.

## Pubblicazione del frontend

1. Verifica il run GENESI preview e mostra al proprietario l’anteprima del commit da approvare.
2. Solo dopo l’approvazione esplicita, integra quel commit in `main` conservando eventuali aggiornamenti del catalogo. Verifica che il contenuto di serverplan corrisponda alla versione approvata.
3. In GitHub Actions apri GENESI production, scegli Run workflow su `main` e inserisci lo SHA completo di `main` appena verificato. Il deploy si blocca se lo SHA cambia o se la build differisce dai file in anteprima.
4. Verifica il run e il sito ufficiale. Per ripristinare una versione precedente, riportala prima su develop e ripeti la procedura.

Il deploy FTPS riguarda solo i file statici in site/. PHP e Studio richiedono un rilascio separato. Catalogo e media di Studio sono condivisi fra i due ambienti. I workflow manuali Spotify e Bandsintown continuano a usare main senza avviare il deploy di produzione.

## Sviluppo

Usa Node 22.13 o successivo. Nella cartella serverplan esegui `npm ci`, `npm run check`, `npm run build`. Per lo sviluppo locale usa `npm run dev` e apri /site/. Senza il server PHP si usa il catalogo locale. Le preferenze di consenso vengono gestite nel browser. Esegui `php tests/studio.php` con PHP 8.5, PDO SQLite, mbstring e OpenSSL per verificare il backend su dati di prova.

## Struttura su cPanel

* La radice dell’anteprima contiene index.php e le directory site, api, studio. L’account FTPS del workflow è confinato a site. Conserva il marcatore preview-target.txt e il file .htaccess gestito da cPanel.
* La cartella genesi-control va nella home privata, accanto alla radice dell’anteprima e fuori da public_html. Contiene i moduli PHP di backend, lo schema, la configurazione ad accesso riservato e uploads. Tieni config, backup e archivio di installazione fuori da Git. Nessun file caricato viene interpretato come codice.
* deploy/package.py crea soltanto il pacchetto della pagina statica. Gli strumenti monouso per la prima installazione rimangono nel progetto locale. Per aggiornare il backend usa cPanel, copia solo i sorgenti modificati e conserva configurazione, media e database.
* Studio usa MySQL 8 con InnoDB. L’utente dedicato richiede SELECT, INSERT, UPDATE e DELETE. CREATE serve solamente all’installazione iniziale. La configurazione conserva la chiave di protezione del secondo fattore e le impostazioni del backend. Per il ripristino occorrono sia MySQL sia genesi-control, conservati separatamente e con accesso riservato.
* L’attivazione avviene con email, codice monouso di 24 ore, password e app TOTP. Le sessioni durano otto ore. La GitHub App privata genera credenziali temporanee per Actions su genesi-preview solo quando serve. La chiave privata github-app.pem, la configurazione e la cache restano nella directory privata genesi-control. Conserva una copia protetta della chiave. Nessun rinnovo periodico del token personale è necessario. I workflow music e tour sono attivati solo manualmente. Eventuali modifiche editoriali alle schede restano su Serverplan.
* La prima installazione importa i metadati pubblici e i riferimenti ai file esistenti. Gli MP3 sono nella directory privata uploads di Serverplan. Il frontend accetta solo sorgenti locali /api/media.php per le anteprime. Prima di ripristinare il catalogo verificare che ogni riferimento corrisponda al file privato. Git non contiene audio né credenziali. I file sostituiti o scollegati non vengono più serviti dal nuovo backend e rimangono in archivio per il recupero. Le statistiche dell’anteprima sono isolate da quelle del dominio principale. Il backend usa righe giornaliere di genesi_state con prefisso stats_preview: o stats_live: in base a ORIGIN. Nessun permesso CREATE aggiuntivo. I report di Studio richiedono la sessione del proprietario. La cancellazione oltre i 90 giorni UTC avviene al primo evento giornaliero o alla lettura del report. Senza traffico non partono processi automatici.

Il consenso v3 abilita il cookie genesi_browser, casuale e con scadenza entro quella del consenso. Le scelte precedenti rimangono valide per le altre categorie. Le visite sono caricamenti visibili, le sessioni ripartono dopo 30 minuti di inattività. Il totale dei browser per periodo è deduplicato sui codici pseudonimi. Il Paese dipende da GeoIP dell’hosting. N/D indica un dato assente. I clic non certificano acquisti, salvataggi o email inviate. Soglie per questa installazione: 500 eventi al minuto e 5000 browser al giorno.

## Sicurezza e recupero

La sessione ha una durata massima di otto ore e scade dopo 30 minuti senza richieste autenticate. Il proprietario può revocare le altre sessioni. Per le sincronizzazioni è accettata soltanto la GitHub App. Conservarne la chiave e la configurazione privata in una cassaforte separata dal backup, fuori da Git. Le chiavi dei fornitori rimangono nei segreti di GitHub Actions.

Da Studio → Sicurezza, crea una copia manuale dopo modifiche importanti. La cartella privata genesi-control/recovery contiene fino a tre archivi ZIP AES-256. Il report viene aggiornato solo dopo la rilettura. Il codice resta su GitHub. Gli archivi escludono file scollegati, sessioni, chiavi, configurazione, identificativi dei visitatori e orari di attività. I dati giornalieri aggregati non permettono di ricostruire gli unici su più giorni. Conserva anche una copia cifrata fuori dal server e verifica che la configurazione originale sia recuperabile separatamente.

Per ripristinare, predisponi un ambiente isolato con la stessa versione di PHP, estensioni ZIP con AES e PDO, un database nuovo inizializzato con backend/schema.sql e il codice del commit corrispondente. Non sovrascrivere il sito in uso. Recupera la configurazione originale, usa il suo campo secret con backupPassword e verifica l’archivio con verifyArchive in backend/recovery.php in un processo locale. Non stampare la password. Leggi studio.json con ZipArchive e importa le voci di state nella tabella genesi_state come coppie name e payload JSON. Escludi i totali scaduti e gli aggiornamenti in corso. Ripristina soltanto i file uploads elencati in files, con nomi esadecimali e permessi privati. Verifica gli SHA-256, il login con secondo fattore, il catalogo e l’audio prima di cambiare ambiente. Non ripristinare cookie o sessioni.
