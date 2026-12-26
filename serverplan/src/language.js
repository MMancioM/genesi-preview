export function startLanguage(){
"use strict";

window.genesiLanguage = (() => {
  const root = document.documentElement;
  // The host can resolve the country before the first paint. On Pages the
  // lookup starts in the head, independently of the rest of the site.
  function initialLanguage() {
    const detected = root.dataset.defaultLanguage;
    if (detected === "it" || detected === "en") return detected;
    try {
      if (Intl.DateTimeFormat().resolvedOptions().timeZone === "Europe/Rome") return "it";
    } catch {}
    return "en";
  }
  let current = initialLanguage();

  const translations = [...document.querySelectorAll("[data-en]")].map(node => [node,node.textContent,node.dataset.en]);
  const attributes = ["aria-label","title","placeholder","content"].flatMap(name =>
    [...document.querySelectorAll("[data-en-" + name + "]")].map(node =>
      [node,name,node.getAttribute(name),node.getAttribute("data-en-" + name)])
  );
  function render() {
    root.lang = current;
    for (const [node,italian,english] of translations) node.textContent = current === "en" ? english : italian;
    for (const [node,name,italian,english] of attributes) node.setAttribute(name,current === "en" ? english : italian);
  }
  window.addEventListener("genesi-country-ready", () => {
    const detected = root.dataset.defaultLanguage;
    if (!["it", "en"].includes(detected) || detected === current) return;
    current = detected;
    render();
    window.dispatchEvent(new Event("genesi-language-change"));
  }, {once:true});
  render();
  return {
    get current() { return current; },
    t: (italian,english) => current === "en" ? english : italian
  };
})();

}
