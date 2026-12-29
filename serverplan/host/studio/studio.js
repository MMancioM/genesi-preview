"use strict";

const log = window.genesiLog || (()=>{});
const byId = id => document.getElementById(id);
const editor = byId("editor");
const fields = editor.elements;
const editorDialog = byId("content-dialog");
const kinds = {
  presave: ["Pre Save", ""],
  track: ["Tracce", "audio/mpeg"],
  film: ["Live Sets", "video/mp4,video/webm"],
  hero: ["Video di sfondo", "video/mp4,video/webm"]
};
const eventLabels = {
  visit:"Visite",unique:"Browser unici",session:"Sessioni",section:"Sezioni aperte",
  play:"Ascolti anteprime",listen:"Clic sulle uscite",presave:"Clic Pre Save",
  ticket:"Clic sui biglietti",details:"Dettagli show",set:"Aperture Live Sets",
  tracklist:"Clic sulle tracklist",contact:"Clic email",country:"Visite per Paese",
  language:"Visite per lingua",screen:"Visite per larghezza schermo"
};
const number = new Intl.NumberFormat("it-IT");

let sessionId = 0;
let items = [];
let editing = null;
let editingId = "";
let report = null;
let statisticsEnabled = false;

function node(tag, value, className) {
  const element = document.createElement(tag);
  if (value != null) element.textContent = value;
  if (className) element.className = className;
  return element;
}
function tile(label, total) {
  const card = node("article");
  card.append(node("span",label,"subtle"),node("strong",typeof total==="number"?number.format(total):total));
  return card;
}

for (const [kind,[title]] of Object.entries(kinds)) byId("archive-filter").add(new Option(title,kind));
for (const [event,label] of Object.entries(eventLabels)) byId("audience-event").add(new Option(label,event));
for (let year = new Date().getFullYear() + 1; year >= 2023; year--) fields.year.add(new Option(year,year));
for (const genre of window.BEATPORT_GENRES) fields.genre.add(new Option(genre,genre));

async function request(route, options = {}) {
  const headers = new Headers(options.headers);
  const session=sessionId;
  headers.set("X-Genesi-Studio","1");
  const [kind,query]=route.split("?");
  const area=({"live-sets":"Live Sets",presaves:"Pre Save",library:"Archivio",upload:"Contenuti",audience:"Statistiche",music:"Spotify",tour:"Bandsintown"})[kind] || "Studio";
  const run=query?.match(/^run=(\d{1,20})$/)?.[1];
  const start=Date.now();
  let stage=run?"status":providers[kind]?"dispatch":kind;
  let response,data;
  try {
    const action=options.method==="DELETE"?"delete-presave":kind;
    const url="api.php?action="+encodeURIComponent(action)+(run?"&run="+run:"");
    response=await fetch(url, {...options,method:"POST",headers,cache:"no-store",credentials:"same-origin",redirect:"error"});
    if (session !== sessionId) throw Error("Sessione terminata.");
    if(response.status===401 && !byId("dashboard").hidden)location.reload();
    if (response.status===429) throw Error("Troppe richieste. Riprova più tardi.");
    if (response.ok) stage="parse";
    data=await response.json();
    if (!response.ok) throw Error(data.error || "Operazione non riuscita.");
    if (!run && !providers[kind]) log("info",area,kind==="upload"?"Salvataggio riuscito":"Dati ricevuti",
      {http:response.status,ms:Date.now()-start,totale:data.items?.length});
    return data;
  } catch (error) {
    if (session!==sessionId) throw Error("Sessione terminata.");
    const http=response?.status;
    const diagnostic=data?.diagnostic;
    const failure=http===429?"Limite di richieste raggiunto":http===401?"Accesso non autorizzato":
      diagnostic?.httpGitHub===401 || diagnostic?.httpGitHub===403?"GitHub ha rifiutato l’accesso. Verifica token e permessi.":
      diagnostic?.stage==="validate"?"Dati pubblicati non validi":!response?"Errore di rete":
      stage==="parse"?"Risposta non valida":"Richiesta non riuscita";
    if (!["login","enrol","activate"].includes(kind)) log("error",area,failure,{http,ms:Date.now()-start,stage:diagnostic?.stage || stage,
      httpGitHub:diagnostic?.httpGitHub,type:diagnostic?.type || error?.name,run});
    throw Object.assign(Error(error?.message || "Operazione non riuscita."),{logged:true,http,saved:kind==="presaves" && diagnostic?.stage==="dispatch"});
  }
}

function renderArchive() {
  const query = byId("archive-search").value.trim().toLocaleLowerCase("it");
  const kindFilter = byId("archive-filter").value;
  const visible = items.filter(item => (!kindFilter || item.kind === kindFilter) &&
    [item.title,item.artist,item.label].filter(Boolean).join(" ").toLocaleLowerCase("it").includes(query));
  byId("archive-count").textContent = number.format(visible.length) + " risultati";
  byId("content-summary").replaceChildren(...Object.entries(kinds).map(([kind,[title]]) =>
    tile(title,items.filter(item=>item.kind === kind).length)));
  const list = byId("archive-list");
  list.replaceChildren();
  for (const item of visible) {
    const li = node("li");
    const info = node("div");
    const meta = [kinds[item.kind][0],item.artist,item.year,item.kind==="track" && !item.genre ? "Genere da verificare" : ""].filter(Boolean).join(" · ");
    info.append(node("p",item.title,"item-title"),node("p",meta,"item-meta"));
    if(item.kind!=="hero"){
      const seo=node("button","SEO & URL","seo-jump");
      seo.type="button";
      seo.onclick=()=>{showView("seo");seoPanel.focus(item.id)};
      info.append(seo);
    }
    const ps=item.kind==="presave";
    const waiting=ps && ["queued","sending"].includes(item.status) && Date.now()-item.updated_at<600000;
    const label=waiting ? (item.removing?"In eliminazione…":"In pubblicazione…")
      : ps && item.status==="failed"?"Da riprovare":item.published?"Sul sito":ps?"Bozza":"Nascosto";
    const state = node("span",label,item.published ? "state visible" : "state");
    const button = node("button","Modifica");
    button.type = "button";
    button.setAttribute("aria-label","Modifica " + item.title);
    button.disabled=waiting;
    button.onclick = () => ps ? preSaveEditor.open(item) : openEditor(item);
    if (item.kind==="track") {
      const clip=node("button",item.src?"▶ Anteprima":"＋ Anteprima","clip-action");
      clip.setAttribute("aria-label","Anteprima audio · "+item.title);
      clip.onclick=()=>openClip(item);
      const actions=node("div",null,"clip-actions");
      actions.append(clip,button);
      li.append(info,state,actions);
    } else li.append(info,state,button);
    list.append(li);
  }
}

let setRevision=0, orderedIds=[], originalIds=[], savingOrder=false;
function loadSetOrder(data){
  const next=data.items.filter(item=>item.kind==="film").map(item=>item.id);
  const pending=orderChanged() && data.setRevision===setRevision;
  setRevision=data.setRevision;
  orderedIds=pending?[...next.filter(id=>!orderedIds.includes(id)),...orderedIds.filter(id=>next.includes(id))]:[...next];
  originalIds=next;
  renderSetOrder();
}
function orderChanged(){
  return orderedIds.some((id,i)=>originalIds[i]!==id);
}
function renderSetOrder(){
  const list=byId("sets-list");
  list.replaceChildren();
  const byKey=new Map(items.map(item=>[item.id,item]));
  orderedIds.forEach((id,index)=>{
    const item=byKey.get(id),row=node("li"),info=node("div");
    info.append(node("p",item.title,"item-title"),node("p",[item.published?"":"Nascosto",item.caption|| (item.youtube?"YouTube":"Video")].filter(Boolean).join(" · "),"item-meta"));
    const edit=node("button","Modifica");
    edit.setAttribute("aria-label","Modifica Live Set "+item.title);
    edit.disabled=savingOrder;
    edit.onclick=()=>openEditor(item);
    row.append(node("span",String(index+1).padStart(2,"0"),"set-position"),info,edit);
    for(const dir of [-1,1]){
      const move=node("button",dir<0?"↑":"↓","set-move");
      const dest=index+dir;
      move.setAttribute("aria-label",(dir<0?"Sposta su ":"Sposta giù ")+item.title);
      move.disabled=savingOrder || dest<0 || dest>=orderedIds.length;
      move.onclick=()=>{
        [orderedIds[index],orderedIds[dest]]=[orderedIds[dest],orderedIds[index]];
        renderSetOrder();
        const controls=list.children[dest].querySelectorAll(".set-move");
        const same=controls[dir<0?0:1];
        (same.disabled?controls[dir<0?1:0]:same).focus();
      };
      row.append(move);
    }
    list.append(row);
  });
  const changed=orderChanged();
  byId("save-order").disabled=savingOrder||!changed;
  byId("order-status").textContent=savingOrder?"Salvataggio…":changed?"Ordine modificato. Premi Salva ordine per pubblicarlo.":"";
}
byId("save-order").onclick=async()=>{
  if(savingOrder||!orderChanged())return;
  const session=sessionId,ids=[...orderedIds];
  savingOrder=true;
  renderSetOrder();
  let feedback;
  try{
    const result=await request("live-sets",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({ids,revision:setRevision})});
    setRevision=result.revision;
    originalIds=ids;
    const sets=items.filter(t=>t.kind==="film").sort((a,b)=>orderedIds.indexOf(a.id)-orderedIds.indexOf(b.id));
    items=[...sets,...items.filter(t=>t.kind!=="film")];
    renderArchive();
    feedback="Ordine pubblicato.";
  }catch(error){feedback=error.message;}
  finally{
    savingOrder=false;
    renderSetOrder();
    if(session===sessionId)byId("order-status").textContent=feedback;
  }
};

function setLibrary(data) {
  items = data.items;
  seoPanel.load(data.seo);
  loadSetOrder(data);
  preSaveEditor.refresh(data);
  statisticsEnabled = data.analytics;
  const missing=items.filter(t=>t.kind==="track" && t.published && !t.genre);
  byId("missing-genres").hidden=!missing.length;
  byId("missing-genres").textContent=missing.length+" "+(missing.length===1?"traccia senza genere":"tracce senza genere")+". Verifica su Beatport e modifica la scheda.";
  renderArchive();
}

const form=byId("session");
let mode="login";
function accessMode(next) {
  mode=next;
  const setup=mode!=="login", pair=mode==="activate", first=mode==="enrol";
  byId("access-title").textContent=first?"Attiva Studio":pair?"Proteggi il tuo account":"Accedi a Studio";
  byId("access-hint").textContent=first?"Inserisci l’email del proprietario e il codice che hai ricevuto.":pair?"Scegli una password di almeno 14 caratteri e abbina la tua app.":"Usa la tua password e il codice a sei cifre dell’app.";
  byId("activation-field").hidden=!first;
  byId("activation").required=first;
  byId("email").readOnly=pair;
  byId("password-field").hidden=byId("pin-field").hidden=first;
  byId("password").disabled=byId("pin").disabled=first;
  byId("password").autocomplete=setup?"new-password":"current-password";
  byId("password").minLength=14;
  byId("password-label").textContent=setup?"Nuova password":"Password";
  byId("pairing").hidden=!pair;
  form.querySelector("button").textContent=first?"Verifica codice":pair?"Attiva e accedi":"Accedi";
  form.hidden=false;
}
form.onsubmit=async event=>{
  event.preventDefault();
  const button=form.querySelector("button"),status=byId("access-status");
  const email=byId("email").value.trim();
  const payload={email,activation:byId("activation").value,password:byId("password").value,pin:byId("pin").value};
  status.textContent="Verifica in corso…";
  button.disabled=true;
  try {
    const data=await request(mode,{headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    if(mode==="enrol"){
      const qr=qrcode(0,"M");
      qr.addData("otpauth://totp/GENESI%20Studio:"+encodeURIComponent(email.toLowerCase())+"?secret="+data.key+"&issuer=GENESI%20Studio&digits=6&period=30");
      qr.make();
      byId("qr").src=qr.createDataURL(5,20);
      byId("manual-key").textContent=data.key;
      accessMode("activate");
      status.textContent="";
    }else{
      form.reset();
      byId("qr").removeAttribute("src");
      byId("manual-key").textContent="";
      byId("pairing").hidden=true;
      enterStudio(await request("library"));
    }
  }catch(e){status.textContent=e.message;byId("pin").value="";}
  finally{button.disabled=false;}
};
function enterStudio(data) {
  log("info","Studio","Accesso riuscito");
  setLibrary(data);
  byId("access-status").textContent="";
  byId("access").hidden=true;
  byId("logout").hidden=false;
  byId("dashboard").hidden=false;
  if(location.hash==="#analytics")showView("analytics");
  else if(location.hash==="#search")showView("search");
  else {showView("content");byId("new-presave").focus({preventScroll:true});}
  showSyncControls(data);
  displayBackup(data.backup);
  loadSecurity();
}

byId("logout").onclick=async()=>{
  sessionId++;
  try{await request("logout");location.replace("./");}
  catch{alert("Uscita non riuscita. Riprova.");}
};
window.addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
byId("archive-search").oninput = renderArchive;
byId("archive-filter").onchange = renderArchive;

function showView(active) {
  log("info","Studio",active==="safety"?"Apertura sicurezza":active==="audience"?"Apertura statistiche":"Apertura contenuti");
  for (const view of ["content","seo","search","analytics","audience","safety"]) {
    byId(view + "-view").hidden = view !== active;
    const tab = byId(view + "-tab");
    if (view === active) tab.setAttribute("aria-current","page");
    else tab.removeAttribute("aria-current");
  }
  if(active==="safety")loadSecurity();
  if(active==="analytics")analyticsReport();
  if(active==="search")googleReport.checkConnection();
  if (active === "audience" && !report) loadReport();
}
const analyticsReport=setupAnalytics({byId,node,request,tile});
byId("analytics-tab").onclick=()=>showView("analytics");
const googleReport=initSearch({byId,node,request,tile});
byId("search-tab").onclick=()=>showView("search");
const seoPanel=setupSeo({byId,node,request,setLibrary,googleReport});
byId("seo-tab").onclick=()=>showView("seo");
byId("content-tab").onclick = () => showView("content");
byId("audience-tab").onclick = () => showView("audience");

byId("safety-tab").onclick=()=>showView("safety");
function displayBackup(data){
  byId("backup-report").textContent=data
    ? "Verifica riuscita · "+new Date(data.time*1000).toLocaleString("it-IT")+" · "+(data.bytes/1e6).toFixed(1)+" MB · "+data.files+" file · "+data.tracks+" tracce · "+data.sets+" Live Sets · "+data.presaves+" Pre Save · "+data.shows+" show · "+data.mode
    : "Nessuna copia verificata.";
}
byId("backup-create").onclick=async({currentTarget:button})=>{
  button.disabled=true;
  const status=byId("backup-report");
  status.textContent="Copia e verifica in corso…";
  try{displayBackup(await request("backup"));}
  catch(e){status.textContent=e.message;}
  finally{button.disabled=false;}
};
byId("logout-others").onclick=async({currentTarget:button})=>{
  if(!confirm("Disconnettere Studio sugli altri dispositivi?"))return;
  button.disabled=true;
  const status=byId("session-report");
  try{await request("logout-others");status.textContent="Altre sessioni disconnesse.";}
  catch(e){status.textContent=e.message;}
  finally{button.disabled=false;}
};

function showSetPanel(name,focus=false){
  for(const key of ["video","tracklist"]){
    const active=name===key, tab=byId(key+"-tab");
    tab.setAttribute("aria-selected",String(active));
    tab.tabIndex=active?0:-1;
    byId(key+"-panel").hidden=!active;
    if(active && focus)tab.focus();
  }
}
for(const name of ["video","tracklist"]){
  const tab=byId(name+"-tab");
  tab.onclick=()=>showSetPanel(name);
  tab.onkeydown=event=>{
    if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
    event.preventDefault();
    showSetPanel(event.key==="Home"?"video":event.key==="End"?"tracklist":name==="video"?"tracklist":"video",true);
  };
}
editor.addEventListener("invalid",event=>{
  if(fields.kind.value!=="film")return;
  if(event.target===fields.tracklist)showSetPanel("tracklist");
  else if(byId("video-panel").contains(event.target))showSetPanel("video");
},true);

function configureEditor() {
  const kind = fields.kind.value;
  byId("editor-title").textContent=kind==="film"?(editing?"Modifica Live Set":"Nuovo Live Set"):editing?"Modifica contenuto":"Nuovo contenuto";
  byId("track-fields").hidden = kind !== "track";
  byId("set-tabs").hidden=kind!=="film";
  fields.tracklist.disabled=kind!=="film";
  const videoPanel=byId("video-panel");
  if(kind==="film"){
    videoPanel.setAttribute("role","tabpanel");
    videoPanel.setAttribute("aria-labelledby","video-tab");
  } else {
    videoPanel.removeAttribute("role");
    videoPanel.removeAttribute("aria-labelledby");
  }
  showSetPanel("video");
  byId("youtube-field").hidden = kind !== "film";
  byId("caption-field").hidden = !(kind === "film");
  byId("cover-field").hidden = kind === "hero";
  fields.artist.required = kind === "track";
  fields.url.required = kind === "track";
  fields.year.required = kind === "track" && !editing;
  fields.genre.required = kind === "track" && !editing;
  for (const name of ["artist","url","year","genre","label"]) fields[name].disabled = kind !== "track";
  fields.youtube.disabled = kind !== "film";
  fields.media.accept = kinds[kind][1];
  fields.media.value="";
  const existing = !!editing;
  fields.media.required = !existing && kind !== "film";
  byId("file-title").textContent = existing ? "Sostituisci file" : "Carica file";
  byId("file-tip").textContent = existing ? "Lascia vuoto per mantenere la sorgente attuale." : "Fino a 90 MiB.";
}

function openEditor(item = null, initialKind = null) {
  log("info","Contenuti",item?"Modifica contenuto":"Nuovo contenuto");
  editing = item;
  editingId = item?.id || crypto.randomUUID();
  editor.reset();
  const selectedKind=byId("archive-filter").value;
  fields.kind.value = item?.kind || initialKind || (["hero","film"].includes(selectedKind)?selectedKind:"film");
  fields.kind.disabled = !!item;
  for (const name of ["title","artist","label","year","genre","url","cover","caption"]) {
    fields[name].value = item?.[name] ?? (name === "artist" ? "GENESI" : "");
  }
  fields.tracklist.value = item?.kind==="film" ? item.url||"" : "";
  fields.youtube.value = item?.youtube ? "https://www.youtube.com/watch?v=" + item.youtube : "";
  fields.published.checked = item?.published ?? true;
  byId("editor-title").textContent = item ? "Modifica contenuto" : "Nuovo contenuto";
  byId("edit-status").textContent = "";
  const fileLink = byId("file-link");
  fileLink.replaceChildren();
  if (item?.src) {
    const link = node("a","Apri file attuale");
    link.href = item.src;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    fileLink.append(link," · ",item.src);
  }
  configureEditor();
  editorDialog.showModal();
}

function youtubeId(value) {
  if (!value) return "";
  const url = new URL(value);
  let id = "";
  if (url.protocol === "https:" && url.hostname === "youtu.be") id = url.pathname.split("/")[1];
  if (url.protocol === "https:" && ["www.youtube.com","youtube.com","m.youtube.com"].includes(url.hostname)) {
    id = url.searchParams.get("v") || url.pathname.match(/^\/(?:embed|live|shorts)\/([^/]+)/)?.[1];
  }
  if (!/^[A-Za-z0-9_-]{11}$/.test(id || "")) throw new Error("Inserisci un link HTTPS a un video YouTube.");
  return id;
}

const preSaveEditor=createPreSaveEditor({byId,request,setLibrary,currentSession:()=>sessionId,log});
byId("new-content").onclick = () => openEditor(null,"film");
byId("close-editor").onclick = () => editorDialog.close();
fields.kind.onchange = configureEditor;
const save = byId("save-content");
editorDialog.addEventListener("cancel",event=>{if (save.disabled) event.preventDefault();});
editor.onsubmit = async event => {
  event.preventDefault();
  const file = fields.media.files[0];
  const kind = fields.kind.value;
  const status = byId("edit-status");
  let invalidPanel="video";
  try {
    if (file && (!file.size || file.size > 90 * 1024 * 1024)) throw new Error("Scegli un file fino a 90 MiB.");
    const details = {id:editingId,kind,title:fields.title.value.trim(),
      published:fields.published.checked, cover:fields.cover.value.trim()};
    if (editing && Object.hasOwn(editing,"updated_at")) details.revision = editing.updated_at;
    else if (editing?.builtIn) details.revision = null;
    if (kind === "track") {
      for (const name of ["artist","label","url","genre"]) details[name] = fields[name].value.trim() || null;
      details.year = fields.year.value ? Number(fields.year.value) : null;
    }
    if (kind === "film") {
      details.caption=fields.caption.value.trim();
      details.url=fields.tracklist.value.trim();
      if(details.url){
        try{
          const url=new URL(details.url);
          if(url.protocol!=="https:" || url.username || url.password)throw Error();
        }catch{
          invalidPanel="tracklist";
          throw Error("Inserisci un link HTTPS valido per la tracklist.");
        }
      }
      details.youtube = file ? "" : youtubeId(fields.youtube.value.trim());
      if (!file && !details.youtube && !editing?.src) throw new Error("Aggiungi un link YouTube oppure carica un video.");
      if (editing?.youtube && details.youtube!==editing.youtube && details.cover==="https://i.ytimg.com/vi/"+editing.youtube+"/hqdefault.jpg")details.cover="";
      if (!details.cover && details.youtube) details.cover = "https://i.ytimg.com/vi/" + details.youtube + "/hqdefault.jpg";
    }
    save.disabled = true;
    byId("close-editor").disabled = true;
    status.textContent = file ? "Caricamento del file…" : "Salvataggio…";
    const headers = {"x-media-details":encodeURIComponent(JSON.stringify(details))};
    if (file) headers["Content-Type"] = file.type || (file.name.toLowerCase().endsWith(".mp3") ? "audio/mpeg" : "application/octet-stream");
    log("info","Contenuti",file?"Caricamento file":"Salvataggio modifiche");
    const saved = await request("upload",{method:file?"PUT":"PATCH",headers,body:file});
    try {
      setLibrary(await request("library"));
      editorDialog.close();
      report = null;
      byId("archive-count").textContent = "Contenuto salvato";
    } catch {
      editing = {...details,src:saved.src};
      fields.media.value = "";
      configureEditor();
      status.textContent = "Contenuto salvato. Ricarica la pagina per aggiornare l’archivio.";
    }
  } catch (error) {
    if(kind==="film" && !error.logged){
      showSetPanel(invalidPanel);
      if(invalidPanel==="tracklist")fields.tracklist.focus();
    }
    if (!error.logged) log("error","Contenuti","Verifica o salvataggio non riusciti",{type:error?.name});
    status.textContent = error.message;
  } finally {
    save.disabled = false;
    byId("close-editor").disabled = false;
  }
};

const dayLabel=day=>day.split("-").reverse().slice(0,2).join("/");
function renderReport() {
  if (!report) return;
  const days=Number(byId("audience-days").value);
  const end=Date.parse(report.today+"T00:00:00Z");
  const dates=Array.from({length:days},(_,i)=>new Date(end-(days-1-i)*86400000).toISOString().slice(0,10));
  const rows=report.rows.filter(row=>row.day>=dates[0]);
  const filter=byId("audience-event").value;
  const metric=filter || "visit";
  const visible=rows.filter(row=>!filter||row.event===filter);
  const sum=(event,day)=>rows.reduce((v,r)=>v+(r.event===event&&(!day||r.day===day)?r.total:0),0);
  byId("audience-note").textContent=(report.preview?"Anteprima · ":"")+"Solo con consenso. Una visita per caricamento, un browser unico per identificativo nel periodo. Una nuova sessione inizia dopo 30 minuti di inattività. Giorni UTC.";
  byId("audience-totals").replaceChildren(tile("Visite",sum("visit")),tile("Browser unici",report.unique[days]),tile("Sessioni",sum("session")));
  const counts=dates.map(d=>sum(metric,d));
  const peak=Math.max(1,...counts);
  byId("chart-label").textContent=eventLabels[metric]+" · "+number.format(metric==="unique"?report.unique[days]:sum(metric));
  byId("audience-chart").replaceChildren(...counts.map((n,i)=>{
    const bar=node("div");
    bar.title=dates[i]+" · "+number.format(n);
    bar.style.height=(100*n/peak)+"%";
    return bar;
  }));
  byId("chart-axis").replaceChildren(node("span",dayLabel(dates[0])),node("span","Picco giornaliero · "+Math.max(...counts)),node("span",dayLabel(report.today)));
  const cards=[];
  for(const [event,label] of Object.entries(eventLabels)){
    if(["visit","session","unique"].includes(event)||filter&&event!==filter)continue;
    const groups=new Map();
    for(const row of rows)if(row.event===event)groups.set(row.item,(groups.get(row.item)||0)+row.total);
    if(!groups.size)continue;
    const block=node("article",null,"panel"),list=node("ol");
    block.append(node("h3",label+" · "+number.format(sum(event))),list);
    for(const [name,n] of [...groups].sort((a,b)=>b[1]-a[1])){
      const line=node("li");
      line.append(node("span",name),node("strong",number.format(n)));
      list.append(line);
    }
    cards.push(block);
  }
  byId("breakdown").replaceChildren(...cards);
  byId("audience-status").textContent=visible.length?"":"Nessun dato per questo filtro.";
  const matrix=[["Giorno UTC","Metrica","Contenuto","Totale"],...visible.map(r=>[r.day,eventLabels[r.event],r.item,r.total])];
  const table=node("table"),head=table.createTHead(),body=table.createTBody();
  matrix.forEach((values,i)=>{
    const row=(i?body:head).insertRow();
    for(const v of values)row.append(node(i?"td":"th",v));
  });
  byId("audience-report").replaceChildren(...(visible.length?[table]:[]));
  const download=byId("audience-csv");
  download.disabled=!visible.length;
  download.onclick=()=>{
    const quote=v=>'"'+String(v).replace(/[\r\n]/g," ").replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"';
    const csv=matrix.map(r=>r.map(quote).join(";")).join("\r\n");
    const link=node("a");
    link.href=URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}));
    link.download="GENESI-"+(filter||"report")+"-"+dates[0]+"-"+report.today+".csv";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  };
}
async function loadReport() {
  const button = byId("load-audience");
  const status = byId("audience-status");
  if (button.disabled) return;

  if (!statisticsEnabled) {
    status.textContent = "Statistiche disattivate per questo sito.";
    return;
  }
  button.disabled = true;
  status.textContent = "Caricamento…";
  try {
    report = await request("audience");
    renderReport();
  } catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; }
}
byId("load-audience").onclick = loadReport;
byId("audience-days").onchange = renderReport;
byId("audience-event").onchange = renderReport;

const providers={music:"Spotify",tour:"Bandsintown"};
const formatCheck=new Intl.DateTimeFormat("it-IT",{dateStyle:"short",timeStyle:"short"});
function syncStatus(kind,message,error=false) {
  const state=byId(kind+"-state");
  state.textContent=message;
  state.dataset.state=error?"error":"normal";
}
function showSyncControls(data) {
  byId("app-status").hidden=!data.appReady;
  for (const kind of Object.keys(providers)) {
    const button=byId("refresh-"+kind);
    const previous=data.sync?.[kind];
    button.hidden=!data.syncEnabled;
    button.disabled=false;
    button.setAttribute("aria-busy","false");
    button.textContent="Aggiorna da "+providers[kind];
    if (!data.syncEnabled) {
      log("warn",providers[kind],"Aggiornamento manuale non configurato su questo server");
      syncStatus(kind,"Collegamento GitHub da configurare",true);
    } else if (previous?.status==="queued" && previous.id) {
      // Resume only the owner's unfinished request. Never dispatch on entry.
      followSync(kind,previous.id);
    } else if (previous?.status==="failed") {
      log("error",providers[kind],"Ultima richiesta manuale non riuscita",{run:previous.id});
      syncStatus(kind,"Ultimo aggiornamento non riuscito. Vedi cronologia.",true);
    } else {
      log("info",providers[kind],previous?.status==="success"?"Ultimo aggiornamento riuscito":"Aggiornamento manuale disponibile",{run:previous?.id});
      syncStatus(kind,previous?.at?"Ultimo controllo · "+formatCheck.format(previous.at):"Aggiornamento manuale");
    }
  }
}

async function followSync(kind,pendingId) {
  const button=byId("refresh-"+kind);
  if (button.disabled) return;
  const session=sessionId;
  const deadline=Date.now()+12*60000;
  const provider=providers[kind];
  const before=new Set(items.filter(t=>t.kind==="track").map(t=>t.id));
  button.disabled=true;
  button.setAttribute("aria-busy","true");
  button.textContent="Aggiornamento in corso…";
  const start=Date.now();
  let runId=pendingId, lastStatus, stage="dispatch", outcome;
  log("info",provider,pendingId?"Ripresa verifica manuale":"Avvio aggiornamento manuale",{run:pendingId});
  try {
    if (!runId) {
      syncStatus(kind,"Invio richiesta…");
      runId=(await request(kind,{method:"POST"})).id;
      if (!runId) throw Error("Controlla l’esito nella cronologia.");
      log("info",provider,"Richiesta accettata da GitHub",{run:runId,ms:Date.now()-start});
      syncStatus(kind,"In coda su GitHub…");
    } else syncStatus(kind,"Verifica dell’ultimo aggiornamento…");
    let delay=pendingId?0:4000;
    while (session===sessionId && Date.now()<deadline) {
      if (delay) await new Promise(resolve=>setTimeout(resolve,delay));
      if (session!==sessionId) return;
      stage="status";
      const run=await request(kind+"?run="+encodeURIComponent(runId));
      if (session!==sessionId) return;
      if (run.status==="completed") {
        stage="workflow";
        outcome=run.conclusion;
        if (outcome!=="success") throw Error("Aggiornamento non riuscito. Vedi cronologia.");
        log("info",provider,"Controllo GitHub riuscito. Rilettura archivio.",{run:runId});
        stage="library";
        const data=await request("library");
        if (session!==sessionId) return;
        setLibrary(data);
        const added=items.filter(t=>t.kind==="track" && !before.has(t.id)).length;
        let result="Controllo completato";
        if (kind==="tour") result=data.showCount+(data.showCount===1?" data in calendario":" date in calendario");
        else if (added) result=added+(added===1?" nuova traccia":" nuove tracce");
        log("info",provider,"Aggiornamento completato",{run:runId,ms:Date.now()-start,show:kind==="tour"?data.showCount:undefined,
          uscite:kind==="music"?items.filter(t=>t.kind==="track").length:undefined});
        syncStatus(kind,result+" · "+formatCheck.format(run.at));
        return;
      }
      if (run.status!==lastStatus) {
        log("info",provider,run.status==="in_progress"?"Controllo in corso":"In coda su GitHub",{run:runId});
        lastStatus=run.status;
      }
      syncStatus(kind,run.status==="in_progress"?"Verifica su "+provider+"…":"In coda su GitHub…");
      delay=Math.min(15000,delay+3000);
    }
    if (session===sessionId) {
      log("warn",provider,"Tempo di attesa terminato. Controlla la cronologia.",{run:runId,ms:Date.now()-start});
      syncStatus(kind,"Controlla l’esito in Cronologia e riapri Studio.");
    }
  } catch(error) {
    if (session===sessionId) {
      if (!error.logged) log("error",provider,"Aggiornamento non riuscito",{stage,outcome,run:runId,ms:Date.now()-start});
      syncStatus(kind,error.message,true);
    }
  } finally {
    if (session===sessionId) {
      button.disabled=false;
      button.setAttribute("aria-busy","false");
      button.textContent="Aggiorna da "+provider;
    }
  }
}
for (const kind of Object.keys(providers)) {
  byId("refresh-"+kind).onclick=()=>followSync(kind);
}

request("session").then(async data=>{
  if(data.signedIn)enterStudio(await request("library"));
  else accessMode(data.setup?"enrol":"login");
}).catch(e=>{byId("access-hint").textContent=e.message;});

function openClip(item) {
  const dialog=byId("clip-dialog"), player=byId("clip-player"), file=byId("clip-file");
  const submit=byId("clip-save"), remove=byId("clip-remove"), close=byId("clip-close"), status=byId("clip-status");
  let url="",busy=false;
  byId("clip-name").textContent=item.title+" · "+item.artist;
  file.value="";
  submit.disabled=true;
  submit.textContent=!item.published?"Salva su traccia nascosta":item.src?"Sostituisci anteprima":"Pubblica anteprima";
  remove.hidden=!item.src;
  function reset(){
    player.pause();
    player.oncanplay=player.onerror=null;
    player.removeAttribute("src");
    player.load();
    player.hidden=true;
    if(url)URL.revokeObjectURL(url);
    url="";
  }
  function show(){
    reset();
    submit.disabled=true;
    const selected=file.files[0];
    status.textContent="";
    if(selected){
      if(!/\.mp3$/i.test(selected.name)||!selected.size||selected.size>90*1024*1024){
        status.textContent="Scegli un MP3 valido fino a 90 MiB.";return;
      }
      url=URL.createObjectURL(selected);
      status.textContent="Verifica audio…";
      player.oncanplay=()=>{
        if(!busy && player.currentSrc===url){
          submit.disabled=false;
          status.textContent="Ascolta il file prima di salvarlo.";
        }
      };
    } else if(!item.src)return;
    player.onerror=()=>{submit.disabled=true;status.textContent="Audio non riproducibile. Prova un altro MP3.";};
    player.hidden=false;
    player.preload=selected?"auto":"metadata";
    player.src=url||item.src;
  }
  async function change(detach){
    if(busy || (detach && !confirm("Rimuovere l’anteprima di "+item.title+" mantenendo la traccia?")))return;
    busy=true;
    player.pause();
    close.disabled=submit.disabled=remove.disabled=file.disabled=true;
    status.textContent=detach?"Rimozione…":"Caricamento…";
    let saved=false;
    try {
      const details={id:item.id,kind:"track",revision:item.updated_at??null,detachPreview:detach};
      const headers={"x-media-details":encodeURIComponent(JSON.stringify(details))};
      if(!detach)headers["Content-Type"]="audio/mpeg";
      await request("upload",{method:detach?"PATCH":"PUT",headers,body:detach?undefined:file.files[0]});
      saved=true;
      setLibrary(await request("library"));
      dialog.close();
      byId("archive-count").textContent=detach?"Anteprima rimossa":"Anteprima salvata";
    } catch(error){
      status.textContent=saved?"Salvato. Ricarica Studio per aggiornare la lista.":error.message;
    } finally {
      busy=false;
      close.disabled=false;
      file.disabled=remove.disabled=saved;
      submit.disabled=saved||!url||!!player.error;
    }
  }
  close.disabled=file.disabled=remove.disabled=false;
  file.onchange=show;
  close.onclick=()=>dialog.close();
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  dialog.onclose=reset;
  remove.onclick=()=>change(true);
  submit.onclick=()=>change(false);
  show();
  dialog.showModal();
}

const eventClock=new Intl.DateTimeFormat("it-IT",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Rome"});
async function loadSecurity(){
  const button=byId("security-refresh"),status=byId("security-status"),list=byId("security-log");
  if(!button||button.disabled||byId("dashboard").hidden)return;
  button.disabled=true;
  const notice=byId("security-notice"),summary=byId("security-summary");
  status.textContent="Aggiornamento…";
  try{
    const {events,alerts}=await request("security");
    list.replaceChildren(...events.map(({time,label,count})=>{
      const li=document.createElement("li");
      li.textContent=eventClock.format(time*1000)+" · "+label+(count>1?" × "+count:"");
      return li;
    }));
    summary.textContent=alerts.length?"Ultime 24 ore · "+alerts.join(" · "):"";
    notice.hidden=!alerts.length;
    status.textContent=summary.textContent||(events.length?"Nessun avviso nelle ultime 24 ore.":"Nessun evento registrato.");
  }catch{
    list.replaceChildren();
    summary.textContent=status.textContent="Registro non disponibile. Riprova tra poco.";
    notice.hidden=false;
  }finally{button.disabled=false;}
}
byId("security-refresh")?.addEventListener("click",loadSecurity);
byId("review-security")?.addEventListener("click",()=>{showView("safety");byId("security-status").scrollIntoView({block:"center"});});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)loadSecurity();});
