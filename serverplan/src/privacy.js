export function startPrivacy(){
"use strict";
window.genesiPrivacy = (() => {
  const {t} = window.genesiLanguage;
  // Only v4 assigns the third bit to Google Analytics.
  const keys = ["stats", "art", "ga", "yt"];
  const id = name => document.getElementById("privacy-" + name);
  const dialog = id("dialog");
  const DAY = 86400000;
  const preference = "genesi_privacy";
  const reminder = "genesi_privacy_quiet";
  const served = /^https?:$/.test(location.protocol);
  const path = "/";
  const gpc = () => navigator.globalPrivacyControl === true;
  let storageWarning=false;
  function warnOnce() {
    if (!storageWarning) window.genesiLog?.("warn","Privacy","Preferenze non disponibili nella memoria del browser");
    storageWarning=true;
  }
  function stored(name) {
    try {
      if (!served) return localStorage.getItem(name);
      const entry = document.cookie.split(/;\s*/).find(value => value.startsWith(name + "="));
      return entry ? entry.slice(name.length + 1) : null;
    } catch {warnOnce();return null;}
  }
  function write(name, value, days) {
    try {
      if (served) {
        document.cookie = name + "=" + value + "; Max-Age=" + Math.floor(days * 86400) + "; Path=" + path + "; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
      } else if (days) localStorage.setItem(name, value);
      else localStorage.removeItem(name);
    } catch {warnOnce();}
  }
  function parse(raw) {
    const match = /^(v1|v2|v3|v4)\.(\d+)\.([01]{4})$/.exec(raw || "");
    if (!match) return null;
    const since = Number(match[2]) * (match[1] === "v1" ? DAY : 1000);
    if (!Number.isSafeInteger(since) || since > Date.now()) return null;
    const old=match[1]==="v3"?match[3]:"0"+match[3].slice(1);
    return {since, bits:match[1]==="v4"?match[3]:old.slice(0,2)+"0"+old[3],full:match[3]==="1111"};
  }
  let memory = null;
  function read() {
    const raw = stored(preference);
    const data = parse(memory || raw);
    if (data && Date.now() < data.since + 90 * DAY) return data.bits;
    // Prior releases stored partial refusals for 185 days in a single cookie.
    if (data && !data.full && Date.now() < data.since + 185 * DAY) return "0000";
    const until = Number(stored(reminder));
    if (until > Date.now() && until <= Date.now() + 185 * DAY) return "0000";
    return null;
  }
  let record = read();
  let previousGpc = gpc();
  let resume = null;
  let activeKey = null;
  const allowed = key => !gpc() && read()?.[keys.indexOf(key)] === "1";
  function browserId() {
    if (!allowed("stats")) {
      if (stored("genesi_browser")) write("genesi_browser","",0);
      return null;
    }
    const consent=parse(stored(preference));
    if (!consent || consent.bits[0]!=="1" || memory) return null;
    let token=stored("genesi_browser");
    if (!/^[a-f0-9]{32}$/.test(token || "")) {
      token=crypto.randomUUID().replaceAll("-","");
      const seconds=Math.floor((consent.since+90*DAY-Date.now())/1000);
      if (seconds<1) return null;
      write("genesi_browser",token,seconds/86400);
      if (stored("genesi_browser")!==token) return null;
    }
    return token;
  }
  if (!allowed("stats")) browserId();
  function open(key = null, callback = null) {
    activeKey = key;
    resume = callback;
    id("choices").open = !!key;
    id("info").open = false;
    for (const k of keys) {
      if(!k)continue;
      id(k).checked = allowed(k);
      id(k).disabled = gpc();
    }
    renderContext();
    id("accept").disabled = gpc();
    if (!dialog.open) {
      dialog.showModal();
      window.genesiLog?.("info","Privacy","Pannello preferenze aperto");
    }
  }
  function renderContext() {
    const context = gpc() ? t("Global Privacy Control è attivo. Le opzioni facoltative sono disabilitate.", "Global Privacy Control is on. Optional settings are disabled.") :
      activeKey ? t("Per riprodurre questo contenuto, abilita il relativo player e salva le preferenze.", "To play this content, enable its player and save your settings.") : "";
    id("context").textContent = context;
    id("context").hidden = !context;
  }
  window.addEventListener("genesi-language-change",renderContext);
  const channel = served && typeof BroadcastChannel === "function" ? new BroadcastChannel("genesi-privacy:" + path) : null;
  function save(flags) {
    const bits = keys.map((k,i) => (!gpc() && flags[i]) ? "1" : "0").join("");
    const now = Date.now();
    const raw = "v4." + Math.floor(now / 1000) + "." + bits;
    write(preference, raw, 90);
    memory = stored(preference) === raw ? null : raw;
    write(reminder, String(now + 185 * DAY), bits === "1111" ? 0 : 185);
    if (memory) warnOnce();
    window.genesiLog?.("info","Privacy","Preferenze applicate");
    record = bits;
    if (!allowed("stats")) browserId();
    channel?.postMessage("updated");
    const next = activeKey && allowed(activeKey) ? resume : null;
    resume = null;
    dialog.close();
    window.dispatchEvent(new Event("genesi-privacy-change"));
    next?.();
  }
  function dismiss() {
    if (!record) save([]);
    else { resume = null; dialog.close(); }
  }
  function refresh() {
    const current = read();
    if (current !== record || previousGpc !== gpc()) {
      previousGpc=gpc();
      if(!allowed("stats"))browserId();
      record = current;
      window.dispatchEvent(new Event("genesi-privacy-change"));
      if (!record) open();
      else if (dialog.open) {resume = null; dialog.close();}
    }
  }
  if (channel) channel.onmessage = refresh;
  if (!served) window.addEventListener("storage",refresh);
  setInterval(refresh, 60000);
  window.addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  for (const [button, panel] of [["notice","info"],["settings","choices"]]) {
    id(button).onclick = () => {
      open();
      id(panel).open = true;
      id(panel).querySelector("summary").focus();
    };
  }
  const legalDialog = document.getElementById("legal-dialog");
  document.getElementById("legal-open").onclick = () => legalDialog.showModal();
  document.getElementById("legal-close").onclick = () => legalDialog.close();
  id("close").onclick = dismiss;
  dialog.addEventListener("cancel", event => { event.preventDefault(); dismiss(); });
  id("reject").onclick = () => save([]);
  id("accept").onclick = () => save(keys.map(() => true));
  id("save").onclick = () => save(keys.map(k => !k || id(k).checked));
  if (!record) open();
  return {allowed, open, browserId};
})();

}
