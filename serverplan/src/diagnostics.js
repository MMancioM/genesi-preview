"use strict";
// Local diagnostics. Only pass constant descriptions, never exception messages,
// request bodies, DOM text, URLs, credentials or form values.
(() => {
  const entries=[];
  const files=new Set(["app.js","catalog.js","language.js","privacy.js","music.js","diagnostics.js",
    "studio.js","genres.js","style.css","studio.css","index.html","home.mp4","hero.mp4","releases.json","shows.json","presaves.json","presaves.js"]);
  const types=new Set(["TypeError","SyntaxError","ReferenceError","RangeError","URIError","AbortError",
    "NotAllowedError","NotSupportedError","TimeoutError","NetworkError","SecurityError","QuotaExceededError","Error"]);
  const stages={
    configuration:"Configurazione",prepare:"Preparazione",dispatch:"Avvio su GitHub",tracking:"Registrazione esecuzione",
    status:"Stato su GitHub",workflow:"Esecuzione su GitHub",download:"Lettura file pubblicato",
    validate:"Verifica dati",save:"Salvataggio",library:"Lettura archivio",request:"Invio richiesta",
    parse:"Lettura risposta",render:"Visualizzazione",upload:"Caricamento",presaves:"Pre Save",audience:"Statistiche"
  };
  const outcomes=["success","failure","cancelled","skipped","timed_out","action_required","neutral","stale","startup_failure"];
  function fileName(value) {
    if (!value) return;
    try {
      const url=new URL(value,location.href);
      if (url.origin!==location.origin) return;
      const name=url.pathname.split("/").pop() || "index.html";
      if (files.has(name)) return name;
    } catch { /* Never fall back to the original URL. */ }
  }
  function log(level,area,message,meta={}) {
    try {
      const details={};
      for (const key of ["http","httpGitHub","ms","totale","uscite","show","media","riga","colonna","codiceMedia"]) {
        if (Number.isSafeInteger(meta[key]) && meta[key]>=0) details[key]=meta[key];
      }
      if (files.has(meta.file)) details.file=meta.file;
      if (typeof meta.stage==="string" && Object.hasOwn(stages,meta.stage)) details.fase=stages[meta.stage];
      if (types.has(meta.type)) details.tipo=meta.type;
      if (outcomes.includes(meta.outcome)) details.esito=meta.outcome;
      if (["home","musica","show","media","contatti"].includes(meta.section)) details.sezione=meta.section;
      if (["it","en"].includes(meta.lang)) details.lingua=meta.lang;
      if (["string","number"].includes(typeof meta.run) && /^\d{1,20}$/.test(meta.run)) {
        details.esecuzione="https://github.com/MMancioM/genesi-preview/actions/runs/"+meta.run;
      }
      const time=new Date().toISOString();
      const entry={ora:time,livello:level,area,messaggio:message,...details};
      if (entries.length===150) entries.shift();
      entries.push(entry);
      const hints=[
        details.fase,
        details.http && "HTTP "+details.http,
        details.httpGitHub && "GitHub HTTP "+details.httpGitHub,
        details.esito,
        details.tipo,
        details.esecuzione
      ].filter(Boolean);
      const text=["[GENESI] ["+area+"] "+time.slice(11,23)+" UTC",message,...hints].join(" · ");
      console[level](text,...(Object.keys(details).length?[details]:[]));
    } catch { /* Diagnostics must not interrupt playback, uploads or sign-in. */ }
  }
  window.genesiLog=log;
  window.GENESI=Object.freeze({
    logs:()=>entries.map(entry=>({...entry})),
    errors:()=>entries.filter(e=>e.livello==="error").map(entry=>({...entry})),
    clear:()=>{entries.length=0;}
  });
  const resources={IMG:"Immagine",SCRIPT:"Script",VIDEO:"Video",AUDIO:"Audio",LINK:"Stile o icona",IFRAME:"Contenuto esterno",SOURCE:"Sorgente multimediale"};
  window.addEventListener("error",event=>{
    const target=event.target;
    if (target && target!==window) {
      if (!Object.hasOwn(resources,target.tagName)) return;
      log(target.tagName==="IMG"?"warn":"error","Risorse",resources[target.tagName]+" non disponibile",{
        file:fileName(target.currentSrc || target.src || target.href),codiceMedia:target.error?.code
      });
      return;
    }
    let type;
    try {type=event.error?.name;} catch {}
    log("error","JavaScript","Errore non gestito",{
      file:fileName(event.filename),riga:event.lineno,colonna:event.colno,type
    });
  },true);
  window.addEventListener("unhandledrejection",event=>{
    let type;
    try {type=event.reason?.name;} catch {}
    log("error","JavaScript","Operazione asincrona non gestita",{type});
  });
  window.addEventListener("securitypolicyviolation",event=>{
    log("warn","Risorse","Risorsa bloccata dalla politica di sicurezza",{file:fileName(event.sourceFile),riga:event.lineNumber});
  });
  window.addEventListener("offline",()=>log("warn","Rete","Connessione assente"));
  window.addEventListener("online",()=>log("info","Rete","Connessione ripristinata"));
  window.addEventListener("load",()=>log("info","Pagina","Caricamento terminato",{ms:Math.round(performance.now())}),{once:true});
  log("info","Pagina","Diagnostica attiva · GENESI.logs() · GENESI.errors()");
})();
