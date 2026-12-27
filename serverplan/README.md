# GENESI su Serverplan

Il ramo develop aggiorna tramite GitHub Actions i soli file statici di preview.genesimusic.com/site. Il sito temporaneo nel dominio principale, la configurazione PHP, Studio e i media locali restano separati. Il ramo main continua a gestire GitHub Pages e i workflow manuali. Nessun aggiornamento Spotify o Bandsintown parte dalla navigazione.

## Sviluppo

Usa Node 22.13 o successivo. Nella cartella serverplan esegui `npm ci`, `npm run check`, `npm run build`. Per lo sviluppo locale usa `npm run dev` e apri /site/. Senza il server PHP si usa il catalogo locale. Le preferenze di consenso vengono gestite nel browser. Esegui `php tests/studio.php` con PHP 8.5, PDO SQLite, mbstring e OpenSSL per verificare il backend su dati di prova.

## Struttura su cPanel

* La radice dell’anteprima contiene index.php e le directory site, api, studio. L’account FTPS del workflow è confinato a site. Conserva il marcatore preview-target.txt e il file .htaccess gestito da cPanel.
* La cartella genesi-control va nella home privata, accanto alla radice dell’anteprima e fuori da public_html. Contiene i moduli PHP di backend, lo schema, la configurazione ad accesso riservato e uploads. Tieni config, backup e archivio di installazione fuori da Git. Nessun file caricato viene interpretato come codice.
* deploy/package.py crea soltanto il pacchetto della pagina statica. Gli strumenti monouso per la prima installazione rimangono nel progetto locale. Per aggiornare il backend usa cPanel, copia solo i sorgenti modificati e conserva configurazione, media e database.
* Studio usa MySQL 8 con InnoDB. L’utente dedicato richiede SELECT, INSERT, UPDATE e DELETE. CREATE serve solamente all’installazione iniziale. La configurazione conserva la chiave di protezione del secondo fattore e il token Actions. Per il ripristino occorrono sia MySQL sia genesi-control, conservati separatamente e con accesso riservato.
* L’attivazione avviene con email, codice monouso di 24 ore, password e app TOTP. Le sessioni durano otto ore. La GitHub App privata genera credenziali temporanee per Actions su genesi-preview solo quando serve. La chiave privata github-app.pem, la configurazione e la cache restano nella directory privata genesi-control. Conserva una copia protetta della chiave. Nessun rinnovo periodico del token personale è necessario. I workflow music e tour sono attivati solo manualmente. Eventuali modifiche editoriali alle schede restano su Serverplan.
* La prima installazione importa i metadati pubblici e i riferimenti ai file esistenti. I vecchi estratti restano sul servizio originale fino alla copia dei media. I nuovi caricamenti vanno su Serverplan. I file sostituiti o scollegati non vengono più serviti dal nuovo backend e rimangono in archivio per il recupero. Le statistiche sono disattivate in anteprima.
