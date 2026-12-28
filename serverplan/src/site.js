import {startAnalytics} from './analytics.js';
import {createRoutes} from './routes.js';
import content from './catalog.json';
import {preSaveRow, spotifyFeedRows, tourFeedRows} from './music.js';
import {fetchLibrary} from './library.ts';
export function startSite(){
  const log = window.genesiLog || (()=>{});
  const byId = id => document.getElementById(id);
  const svgNS = "http://www.w3.org/2000/svg";
  function icon(name) {
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class","icon"); svg.setAttribute("aria-hidden","true");
    const use = document.createElementNS(svgNS,"use"); use.setAttribute("href","#i-" + name);
    svg.append(use); return svg;
  }
  function element(tag, cls, value) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value != null) node.textContent = value;
    return node;
  }
  function external(link, label, cls) {
    const a = element("a",cls,label);
    a.href = link; a.target = "_blank"; a.rel = "noopener noreferrer";
    return a;
  }
  function setButton(button, label, name) {
    button.replaceChildren(icon(name)); button.title = label; button.setAttribute("aria-label",label);
  }
  const language = window.genesiLanguage;
  const {t: translate} = language;
  const privacy = window.genesiPrivacy;
  const gaEvent=startAnalytics(privacy);
  const artworkHosts = new Set(["www.beatstats.com","linkstorage.linkfire.com","i.scdn.co","image-cdn-ak.spotifycdn.com","image-cdn-fa.spotifycdn.com","i.ytimg.com"]);
  function photo(parent, src, eager = false) {
    if (!src) return;
    const url = new URL(src, location.href);
    if (!src.startsWith("data:image/jpeg;base64,/9j/") && url.origin !== location.origin && !(privacy.allowed("art") && artworkHosts.has(url.hostname) && url.protocol === "https:")) return;
    const img = new Image(); img.alt = ""; img.decoding = "async"; img.loading = eager ? "eager" : "lazy";
    img.addEventListener("error", () => img.remove(), {once:true});
    img.referrerPolicy = "no-referrer"; img.src = src; parent.append(img);
  }
  log("info","Sito","Avvio anteprima GENESI",{lang:language.current,uscite:content.releases?.length,show:content.shows?.length,media:content.media?.length});
  // Artwork stays local until the listener opts into third-party images.
  function artwork(parent, track, eager = false) {
    parent.replaceChildren();
    if (!track) return;
    parent.dataset.release = track.id;
    const motif = element("span","motif");
    motif.setAttribute("aria-hidden", "true");
    if (track.releaseDate && !content.tracks.some(t=>t.id===track.id)) {
      // A stable local sleeve for visitors who decline external artwork.
      const hash = [...track.id].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0);
      motif.dataset.variant = String(hash%3);
      motif.style.filter = "hue-rotate("+(hash%360)+"deg)";
    }
    parent.append(motif);
    photo(parent, track.cover, eager);
  }
  const previews = new Map(content.tracks.filter(t=>t.audio).map(t=>[t.id,t.audio]));
  let presaves = [];
  let discography = [...(content.releases || content.tracks)];
  let media = [...content.media];
  const audio = byId("audio");
  let analyticsReady = false;
  let visited=false;
  function visit(){
    if(!analyticsReady || !privacy.allowed("stats") || visited || document.hidden)return;
    visited=true;
    count("visit","page");
  }
  document.addEventListener("visibilitychange",()=>{if(!document.hidden){visit();countSection();}});
  document.querySelectorAll("#contacts a").forEach((a,i)=>a.addEventListener("click",()=>count("contact",String(i))));
  function count(event, item) {
    gaEvent(event);
    if (!analyticsReady || !privacy.allowed("stats")) return;
    if(!privacy.browserId())return;
    fetch("/api/count.php", {method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({event,item,lang:language.current,small:innerWidth<768}), referrerPolicy:"no-referrer", keepalive:true})
      .then(r=>{if (!r.ok) log("warn","Statistiche","Conteggio non registrato",{http:r.status});})
      .catch(()=>log("warn","Statistiche","Invio del conteggio non riuscito"));
  }
  // Share one audio element. Only an explicit tap on a cover can start it.
  let previewId=null, attempt=0, counted=false;
  function previewError(){
    if(!previewId)return;
    log("error","Musica","Anteprima non riproducibile");
    byId("preview-status").textContent=translate("Anteprima non disponibile. Riprova.","Preview unavailable. Try again.");
    previewId=null;
    attempt++;
    updatePreviewButtons();
  }
  function pausePreview(){
    attempt++;
    audio.pause();
    updatePreviewButtons();
  }
  function togglePreview(id,src){
    byId("preview-status").textContent="";
    if(previewId===id && !audio.paused && !audio.ended){
      pausePreview();
      return;
    }
    const token=++attempt;
    if(previewId!==id){
      audio.pause();
      previewId=id;
      audio.src=src;
    } else if(audio.ended) audio.currentTime=0;
    counted=false;
    audio.play().catch(()=>{if(token===attempt)previewError();});
    updatePreviewButtons();
  }
  audio.addEventListener("playing",()=>{
    if(!previewId || audio.paused)return;
    if(!counted){
      count("play",previewId);
      log("info","Musica","Anteprima avviata");
      counted=true;
    }
    updatePreviewButtons();
  });
  audio.addEventListener("pause",updatePreviewButtons);
  audio.addEventListener("ended",()=>{
    if(!audio.ended)return;
    previewId=null;
    attempt++;
    updatePreviewButtons();
  });
  audio.addEventListener("error",()=>{if(audio.error)previewError();});
  for(const name of ["timeupdate","durationchange"])audio.addEventListener(name,updateProgress);

  const dialog=byId("media-dialog");
  function tracklistButton(set){
    if(!set?.tracklist)return;
    try{
      const url=new URL(set.tracklist);
      if(url.protocol!=="https:" || url.username || url.password)return;
      const link=external(url.href,"Tracklist","tracklist-link");
      link.addEventListener("click",()=>count("tracklist",set.id));
      link.append(icon("link"));
      byId("media-content").append(link);
    }catch{log("warn","Live Sets","Link tracklist non valido");}
  }
  function showMedia(m) {
    if (m.youtube && !privacy.allowed("yt")) {
      privacy.open("yt", () => showMedia(m));
      return;
    }
    log("info","Live Sets",m.youtube?"Apertura YouTube":"Apertura video");
    count("set",m.id);
    pausePreview(); byId("media-title").textContent=m.title;
    const host=byId("media-content");host.replaceChildren();
    if(m.youtube) {
      const frame=element("iframe");frame.title=m.title;frame.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";frame.allowFullscreen=true;frame.referrerPolicy="strict-origin-when-cross-origin";
      frame.src="https://www.youtube-nocookie.com/embed/"+m.youtube+"?autoplay=1";
      host.append(frame);
    }
    else {const video=element("video");video.controls=true;video.autoplay=true;video.playsInline=true;video.src=m.src;host.append(video);}
    dialog.dataset.setId=m.id;
    tracklistButton(m);
    dialog.showModal();
  }
  byId("close-dialog").onclick=()=>dialog.close();dialog.addEventListener("close",()=>{log("info","Live Sets","Visualizzatore chiuso");byId("media-content").replaceChildren();});
  dialog.addEventListener("click",e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
  const releaseSearch = byId("release-search");
  const filterToggle = byId("filter-toggle");
  const releaseFilters = byId("release-filters");
  const selectedYears = new Set();
  const selectedGenres = new Set();
  let releaseCards = [];

  function normalizeSearch(text) {
    return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }

  function applyReleaseFilters() {
    const query = normalizeSearch(releaseSearch.value);
    const words = query ? query.split(" ") : [];
    let visible = 0;
    for (const {card, track, searchText} of releaseCards) {
      const matches = (!selectedYears.size || selectedYears.has(track.year)) &&
        (!selectedGenres.size || selectedGenres.has(track.genre)) &&
        words.every(word => searchText.includes(word));
      if(!matches && track.id===previewId && !audio.paused)pausePreview();
      card.hidden = !matches;
      if (matches) visible++;
    }
    const count = selectedYears.size + selectedGenres.size;
    const releases = byId("releases");
    const selection = [query,...selectedYears,...selectedGenres].join("|");
    if (releases.dataset.query !== selection) {
      releases.dataset.query = selection;
      releases.scrollLeft = 0;
    }
    releases.hidden = !visible;
    byId("release-count").parentNode.hidden = visible > 0 && !count && !releaseSearch.value;
    byId("active-filters").textContent = count;
    byId("active-filters").hidden = !count;
    byId("clear-release-filters").hidden = !count && !releaseSearch.value;
    byId("release-count").textContent = visible === 0 ? translate("Nessuna traccia trovata","No tracks found") : visible === 1 ? translate("1 traccia","1 track") : visible + translate(" tracce"," tracks");
  }

  function filterOptions(container, values, selected) {
    container.replaceChildren(...values.map(value => {
      const label = element("label", "filter-option");
      const checkbox = element("input");
      checkbox.type = "checkbox";
      checkbox.checked = selected.has(value);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) selected.add(value);
        else selected.delete(value);
        applyReleaseFilters();
        log("info","Musica","Filtri aggiornati");
      });
      label.append(checkbox, element("span", null, value));
      return label;
    }));
  }

  function toggleReleaseFilters(open) {
    filterToggle.setAttribute("aria-expanded", String(open));
    releaseFilters.hidden = !open;
    byId("filter-symbol").setAttribute("href", open ? "#i-close" : "#i-filter");
    filterToggle.setAttribute("aria-label", open ? translate("Chiudi filtri","Close filters") : translate("Filtra","Filter"));
  }

  const searchToggle = byId("search-toggle");
  function toggleSearch(open) {
    byId("search-box").hidden = !open;
    searchToggle.setAttribute("aria-expanded", String(open));
    setButton(searchToggle, open ? translate("Chiudi ricerca","Close search") : translate("Cerca","Search"),open ? "close" : "search");
  }
  searchToggle.addEventListener("click", () => {
    toggleSearch(byId("search-box").hidden);
    log("info","Musica",byId("search-box").hidden?"Ricerca chiusa":"Ricerca aperta");
    if (!byId("search-box").hidden) releaseSearch.focus();
  });
  releaseSearch.addEventListener("keydown", event => {
    if (event.key === "Escape" && !releaseSearch.value) {toggleSearch(false);searchToggle.focus();}
  });
  toggleReleaseFilters(false);
  releaseSearch.addEventListener("input", applyReleaseFilters);
  filterToggle.addEventListener("click", () => {
    toggleReleaseFilters(releaseFilters.hidden);
    log("info","Musica",releaseFilters.hidden?"Filtri chiusi":"Filtri aperti");
  });
  releaseFilters.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      toggleReleaseFilters(false);
      filterToggle.focus();
    }
  });
  byId("clear-release-filters").addEventListener("click", () => {
    log("info","Musica","Ricerca e filtri azzerati");
    releaseSearch.value = "";
    selectedYears.clear();
    selectedGenres.clear();
    for (const checkbox of releaseFilters.querySelectorAll("input")) checkbox.checked = false;
    applyReleaseFilters();
    if (byId("search-box").hidden) searchToggle.focus(); else releaseSearch.focus();
  });

  const spotifyRelease = t => t.url?.startsWith("https://open.spotify.com/track/");
  function releaseLabel(t) {
    const action = t.kind==="presave" ? "Pre Save" : spotifyRelease(t) ? translate("Apri su Spotify","Open on Spotify")
      : translate("Ascolta sulle piattaforme","Listen on music platforms");
    return [t.title,t.artist,t.label,t.year,t.genre,action].filter(Boolean).join(" · ");
  }
  function previewRing(){
    const svg=document.createElementNS(svgNS,"svg");
    svg.setAttribute("class","preview-ring");
    svg.setAttribute("viewBox","0 0 64 64");
    svg.setAttribute("aria-hidden","true");
    const circle=document.createElementNS(svgNS,"circle");
    for(const [name,value] of Object.entries({cx:32,cy:32,r:30,pathLength:100,"stroke-dasharray":100,"stroke-dashoffset":100}))
      circle.setAttribute(name,String(value));
    svg.append(circle);
    return {svg,circle};
  }
  function updateProgress(){
    if(!previewId)return;
    const ring=releaseCards.find(c=>c.track.id===previewId)?.ring;
    if(!ring)return;
    const fraction=audio.duration>0 && Number.isFinite(audio.duration) ? audio.currentTime/audio.duration : 0;
    ring.setAttribute("stroke-dashoffset",String(100-100*Math.min(1,Math.max(0,fraction))));
  }
  function updatePreviewButtons(){
    for(const {clip,track,ring} of releaseCards){
      if(!clip)continue;
      const selected=previewId===track.id;
      const active=selected && !audio.paused && !audio.ended;
      clip.dataset.playing=String(active);
      if(!selected)ring.setAttribute("stroke-dashoffset","100");
      clip.setAttribute("aria-label",(active?translate("Pausa","Pause"):translate("Ascolta anteprima","Play preview"))+" · "+track.title);
    }
    updateProgress();
  }
  const routes=createRoutes({openSet:id=>{const set=media.find(m=>m.id===id);if(set)showMedia(set)},count,translate});
  function renderReleases() {
    const date = t => t.releaseDate || String(t.year || "");
    const visibleReleases = discography.filter(t=>!/\bextended\b/i.test(t.title));
    visibleReleases.sort((a,b)=>date(b).localeCompare(date(a)));
    visibleReleases.unshift(...presaves);
    releaseCards = visibleReleases.map(t=>{
      const a=external(t.url||t.audio,null,"release-card");
      a.setAttribute("aria-label",releaseLabel(t));
      if(!routes.bind(a,t.id))a.addEventListener("click", () => count(t.kind==="presave"?"presave":"listen", t.id));
      const cover=element("div","release-img"); artwork(cover,t);
      if (t.kind==="presave") {
        const tag=element("span","presave-tag","Pre Save");
        tag.setAttribute("aria-hidden","true");
        cover.append(tag);
      }
      const info=element("div","release-info");info.append(element("strong",null,t.title),element("p",null,t.artist));
      if (t.label) info.append(element("small","release-label",t.label));
      a.append(cover,info);
      let card=a,clip,ring;
      const src=previews.get(t.id)||t.audio;
      if(t.kind!=="presave" && src){
        card=element("div","release-card with-preview");
        a.className="release-link";
        const overlay=element("div","preview-overlay");
        clip=element("button","preview-toggle");
        clip.type="button";
        const progress=previewRing();
        ring=progress.circle;
        clip.append(icon("play"),icon("pause"),progress.svg);
        clip.onclick=()=>togglePreview(t.id,src);
        overlay.append(clip);
        card.append(a,overlay);
      }
      return {card,link:a,clip,ring, track:t, searchText:normalizeSearch([t.title,t.artist,t.label,t.year,t.genre,t.kind==="presave"?"pre save presave":""].filter(Boolean).join(" "))};
    });
    updatePreviewButtons();
    byId("releases").replaceChildren(...releaseCards.map(({card}) => card));
    const firstYear = 2023;
    const lastYear = Math.max(firstYear, new Date().getFullYear(), ...visibleReleases.map(t => t.year || firstYear));
    const years = Array.from({length:lastYear - firstYear + 1}, (_, index) => lastYear - index);
    const genres = [...new Set(visibleReleases.map(t => t.genre).filter(Boolean))].sort((a, b) => a.localeCompare(b, "en"));
    for (const genre of selectedGenres) {
      if (!genres.includes(genre)) selectedGenres.delete(genre);
    }
    filterOptions(byId("release-years"), years, selectedYears);
    filterOptions(byId("release-genres"), genres, selectedGenres);
    applyReleaseFilters();
  }
  const mediaCaption = item => item.caption
    ? translate(item.caption, item.captionEn || item.caption)
    : "Live Set";
  function renderMedia() {
    if(dialog.open){
      byId("media-content").querySelector(".tracklist-link")?.remove();
      tracklistButton(media.find(set=>set.id===dialog.dataset.setId));
    }
    byId("sets-empty").hidden=media.length>0;
    byId("media-grid").replaceChildren(...media.map(m=>{
      const button=element(routes.ready()?"a":"button","media-card");if(!routes.bind(button,m.id))button.onclick=()=>showMedia(m);
      const imageBox=element("div","media-photo");photo(imageBox,m.cover);
      if(!imageBox.firstChild) imageBox.style.aspectRatio="16/9";
      const circle=element("span","clip-play");circle.append(icon("play"));imageBox.append(circle);
      button.append(imageBox,element("small",null,mediaCaption(m)),element("strong",null,m.title));return button;
    }));
  }
  const showDateFormat = () => new Intl.DateTimeFormat(language.current === "it" ? "it-IT" : "en-US", {
    day:"2-digit", month:"short", year:"numeric", timeZone:"UTC"
  });
  let tourShows = content.shows;
  let lastShowDate = "";

  function useSavedShows(shows) {
    if (!Array.isArray(shows) || JSON.stringify(shows)===JSON.stringify(tourShows)) return;
    tourShows=shows;
    renderShows(true);
  }

  function showDate(date, stacked = false) {
    const day = new Date(date + "T12:00:00Z");
    const format = showDateFormat();
    const time = element("time", stacked ? "show-date" : null, stacked ? null : format.format(day));
    time.dateTime = date;
    if (stacked) {
      const parts = Object.fromEntries(format.formatToParts(day).map(({type, value}) => [type, value]));
      time.setAttribute("aria-label", format.format(day));
      time.append(element("strong", null, parts.day), element("span", null, parts.month + " " + parts.year));
    }
    return time;
  }

  function showTickets(show, className) {
    const eventLink = show.action === "event";
    const tickets = external(show.url, eventLink ? translate("Dettagli","Details") : translate("Biglietti","Tickets"), className);
    tickets.addEventListener("click", () => count(eventLink?"details":"ticket", [show.date,show.city,show.venue].join("|")));
    tickets.setAttribute("aria-label", (eventLink ? translate("Dettagli dello show a ","Show details for ") :
      translate("Biglietti per GENESI a ", "Tickets for GENESI in ")) + show.city);
    return tickets;
  }

  function renderNextShow(show, container, compact) {
    container.hidden = !show;
    if (!show) {
      container.replaceChildren();
      return;
    }
    const details = element("div", "next-show-details");
    const city = element(compact ? "a" : "h3", "next-show-city", show.city);
    if (compact) {if(!routes.bind(city,"page-shows"))city.href = "#show";}
    else bindCity(city,show);
    details.append(
      element("span", "next-show-label", "Next show"),
      city,
      element("span", "next-show-venue", show.venue)
    );
    container.replaceChildren(showDate(show.date, true), details, showTickets(show, "next-show-tickets"));
  }

  function bindCity(city,show){
    const link=element("a",null,show.city);
    if(routes.bind(link,show._key))city.replaceChildren(link);
  }
  function renderShows(force = false) {
    // The live feed determines upcoming events in venue-local time. When its cached
    // dates have no time zone, keep a date until it has ended everywhere.
    const today = new Date().toLocaleDateString("sv-SE", {timeZone:"Etc/GMT+12"});
    if (!force && today === lastShowDate) return;
    lastShowDate = today;
    const [next, ...upcoming] = tourShows
      .filter(show => show.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date));
    renderNextShow(next, byId("home-next-show"), true);
    renderNextShow(next, byId("featured-show"), false);

    const list = byId("shows");
    list.replaceChildren();
    if (!next) {
      const note = translate("Le prossime date saranno annunciate qui.","New tour dates will be announced here.");
      list.append(element("p", null, note));
      return;
    }

    for (const show of upcoming) {
      const row = element("div", "show-row");
      const details = element("div", "next-show-details");
      details.append(element("h3", "next-show-city", show.city), element("span", "next-show-venue", show.venue));
      bindCity(details.firstChild,show);
      row.append(showDate(show.date, true), details, showTickets(show, "next-show-tickets"));
      list.append(row);
    }
  }
  const sections=["home","musica","show","media","contatti"], reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let section="home";
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)renderShows()});
  const menu=byId("menu-toggle");
  function menuOpen(open,focus=false) {
    if (open!==document.body.classList.contains("menu-open")) log("info","Navigazione",open?"Menu aperto":"Menu chiuso");
    document.body.classList.toggle("menu-open",open);menu.setAttribute("aria-expanded",String(open));
    renderMenu(open);
    byId("contenuto").inert=open;
    if(open)document.querySelector(".main-nav a[aria-current]")?.focus();
    else if(focus)menu.focus();
  }
  function renderMenu(open) {
    if (open) setButton(menu, translate("Chiudi menù","Close menu"), "close");
    else {
      menu.replaceChildren(document.createTextNode("MENU"),icon("menu"));
      menu.setAttribute("aria-label", translate("Apri menù","Open menu"));
      menu.title = translate("Apri menù","Open menu");
    }
  }
  menu.onclick=()=>menuOpen(!document.body.classList.contains("menu-open"));
  document.addEventListener("keydown",e=>{if(e.key==="Escape" && document.body.classList.contains("menu-open"))menuOpen(false,true);});
  // Keep the same buttons, translations and dialog handlers at both widths.
  const mobileMenu = matchMedia("(max-width:760px)");
  const legalLinks = byId("legal-links");
  function placeLegalLinks() {
    byId(mobileMenu.matches ? "navigation" : "page-footer").append(legalLinks);
  }
  placeLegalLinks();
  mobileMenu.addEventListener("change", () => {
    menuOpen(false);
    placeLegalLinks();
  });
  legalLinks.addEventListener("click", event => {
    // Let the dialog return keyboard focus to the visible menu toggle.
    if (mobileMenu.matches && event.target.closest("button")) menuOpen(false,true);
  }, true);
  let countedSection = null;
  function countSection() {
    if(document.hidden)return;
    visit();
    if (privacy.allowed("stats") && analyticsReady && countedSection !== section) {count("section", section); countedSection=section;}
  }
  function updateTitle() {
    if(routes.ready() || document.querySelector("link[rel=canonical]"))return;
    const titles = {musica:translate("Musica","Music"),show:translate("Show","Shows"),media:"Live Sets",contatti:translate("Contatti","Contact")};
    document.title = section === "home" ? "GENESI — DJ & Producer" : titles[section] + " — GENESI";
  }
  // Keep the document as the only vertical scroller. Native anchors also
  // handle shared links, keyboard focus and the browser's back button.
  const navigation = document.querySelectorAll(".main-nav a");
  const panels = sections.map(byId);
  const header = document.querySelector(".topbar");
  function syncNavigation() {
    const marker = header.offsetHeight + Math.min(innerHeight * .18, 110);
    const atBottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    const active = atBottom ? panels.at(-1) : panels.filter(panel => panel.getBoundingClientRect().top <= marker).pop();
    const currentSection = active?.id || "home";
    if (section === currentSection && header.dataset.section === section) return;
    section = currentSection;
    log("info","Navigazione","Sezione visibile",{section});
    header.dataset.section = section;
    for (const link of navigation) {
      if (link.dataset.section===section || link.hash === "#" + section) link.setAttribute("aria-current","location");
      else link.removeAttribute("aria-current");
    }
    countSection();
    updateTitle();
  }
  let pendingFrame = 0;
  function scheduleNavigation() {
    if (!pendingFrame) pendingFrame = requestAnimationFrame(() => {pendingFrame = 0; syncNavigation();});
  }
  for (const link of navigation) link.addEventListener("click", () => menuOpen(false));
  document.addEventListener("click", event => {
    if (document.body.classList.contains("menu-open") && !header.contains(event.target)) menuOpen(false);
    const link=event.target?.closest?.("a");
    if (link?.target==="_blank" || link?.protocol==="mailto:") log("info","Navigazione","Apertura collegamento esterno",{section});
  });
  window.addEventListener("hashchange", () => {
    if (dialog.open) dialog.close();
    menuOpen(false);
  });
  window.addEventListener("scroll", scheduleNavigation, {passive:true});
  window.addEventListener("resize", scheduleNavigation);

  // The same native scroll snap works with touch, trackpads and buttons.
  function connectRail(controls) {
    const rail = byId(controls.dataset.carousel);
    const [back, forward] = controls.querySelectorAll("button");
    function refresh() {
      const remaining = rail.scrollWidth - rail.clientWidth;
      controls.hidden = remaining <= 1;
      back.disabled = rail.scrollLeft <= 1;
      forward.disabled = rail.scrollLeft >= remaining - 1;
    }
    function step(direction) {
      const cards = rail.querySelectorAll(".release-card:not([hidden]), .media-card, .featured-show:not([hidden]), .show-row");
      const inset = parseFloat(getComputedStyle(rail).paddingLeft);
      const positions = Array.from(cards, card => card.getBoundingClientRect().left - rail.getBoundingClientRect().left - inset);
      const offset = direction > 0 ? positions.find(x => x > 2) : positions.reverse().find(x => x < -2);
      if (offset != null) rail.scrollBy({left:offset, behavior:reduced.matches ? "instant" : "smooth"});
    }
    back.addEventListener("click", () => step(-1));
    forward.addEventListener("click", () => step(1));
    rail.addEventListener("keydown", event => {
      if (event.target !== rail || !["ArrowLeft","ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      step(event.key === "ArrowRight" ? 1 : -1);
    });
    rail.addEventListener("scroll", refresh, {passive:true});
    new ResizeObserver(refresh).observe(rail);
    new MutationObserver(refresh).observe(rail,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
    refresh();
  }
  window.addEventListener("genesi-privacy-change", () => {
    if (!privacy.allowed("yt") && dialog.open && byId("media-content").querySelector("iframe")) dialog.close();
    if (!privacy.allowed("stats")) {countedSection=null;visited=false;privacy.browserId();}
    countSection();
    renderMedia();renderReleases();
  });
  window.addEventListener("genesi-language-change", () => {
    log("info","Lingua","Lingua aggiornata",{lang:language.current});
    updateTitle();
    renderMenu(document.body.classList.contains("menu-open"));
    toggleReleaseFilters(!releaseFilters.hidden);
    toggleSearch(!byId("search-box").hidden);
    applyReleaseFilters();
    updatePreviewButtons();
    for (const {link,track} of releaseCards) link.setAttribute("aria-label",releaseLabel(track));
    for (const [i,caption] of byId("media-grid").querySelectorAll(".media-card small").entries()) {
      if (media[i]) caption.textContent = mediaCaption(media[i]);
    }
    renderShows(true);

  });
  renderReleases();renderMedia();renderShows();
  renderMenu(false);
  syncNavigation();

  document.querySelectorAll("[data-carousel]").forEach(connectRail);
  fetchLibrary().then(data=>{
    window.dispatchEvent(new CustomEvent("genesi-video",{detail:data.items.find(x=>x.kind==="hero")?.src || ""}));
    applyLibrary(data);
  },error=>{
    window.dispatchEvent(new CustomEvent("genesi-video",{detail:""}));
    log("warn","Archivio","Uso la copia locale",{type:error?.name});
  });
  function applyLibrary(data) {
    routes.start(data.routes);
    analyticsReady = data?.analytics === true;
    countSection();
    if(data.shows) useSavedShows(tourFeedRows({source:"bandsintown",shows:data.shows}));
    if (Array.isArray(data.presaves)) presaves=data.presaves.map(preSaveRow);
    const hidden = new Set(data.hiddenIds);
    if (data.releases?.length) {
      const published=new Map();
      for (const t of spotifyFeedRows({source:"spotify",releases:data.releases})) published.set(t.id,t);
      discography=[...published.values()];
    }
    const catalogue = new Map(discography.filter(t=>!hidden.has(t.id)).map(t=>[t.id,t]));
    for (const item of data.items.filter(x=>x.kind==="track" && !hidden.has(x.id))) {
      if(item.src)previews.set(item.id,item.src);
      const t = catalogue.get(item.id);
      const year = item.year ?? t?.year;
      catalogue.set(item.id,{...t,...item,year,releaseDate:year===t?.year ? t?.releaseDate : undefined,
        genre:item.genre || t?.genre, label:item.label || t?.label, cover:item.cover || t?.cover, url:item.url || t?.url});
    }
    discography = [...catalogue.values()];
    if(Array.isArray(data.liveSets))media=data.liveSets;
    renderMedia();renderReleases();renderShows(true);routes.initial();
  }
}
