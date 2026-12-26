# GENESI · preview.genesimusic.com

Branch di sviluppo. La pubblicazione da develop riguarda solo il frontend statico della preview. La pagina temporanea pubblica è separata e resta invariata. Il ramo main continua a servire GitHub Pages e i tre aggiornamenti manuali di Studio.

## Sviluppo

Usa Node 22.13 o successivo. Nella cartella serverplan esegui `npm ci`, `npm run check`, `npm run build`. Per lo sviluppo locale usa `npm run dev` e apri il percorso /site/. Senza il server PHP si usa il catalogo locale. Le preferenze di consenso vengono gestite nel browser.

## Installazione iniziale su Serverplan

Con `python3 deploy/package.py` si crea un archivio per l'installazione iniziale nella sola radice del sottodominio, separata da public_html. I file PHP di host si installano tramite cPanel. Il file .htaccess esistente, gestito da cPanel, va conservato. L'account FTPS dedicato è confinato alla sottocartella site. Non spostare il marcatore preview-target.txt. Il workflow rifiuta altre destinazioni e pubblica il file HTML per ultimo.

## Dati

Il punto di accesso PHP /api/ legge l'archivio pubblico di Studio e usa una copia temporanea esterna alla web root. I visitatori non avviano aggiornamenti dei provider. /studio/ reindirizza allo Studio autenticato esistente. MySQL è riservato alla migrazione separata della dashboard. Nessun segreto o dump SQL va versionato. I contatori sono disattivati in anteprima. Le modifiche al solo backend richiedono un aggiornamento separato degli script PHP tramite cPanel.
