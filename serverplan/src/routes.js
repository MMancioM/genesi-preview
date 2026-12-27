// The same server-generated metadata drives direct visits, SPA navigation and Studio.
export function createRoutes({openSet, count, translate}) {
  const sections={'':'home',music:'musica',shows:'show','live-sets':'media',contact:'contatti'};
  const paths=new Map();
  let pages;
  const panel=document.createElement('article');
  panel.className='route-detail';
  const byId=id=>document.getElementById(id);
  const pathNow=()=>location.pathname.replace(/^\/(it|en)(\/|$)/,'').replace(/^\/|\/$/g,'');
  function head(path,m){
    document.title=m.title;
    for(const key of ['description','title','image','url']){
      for(const tag of document.querySelectorAll('meta[property="og:'+key+'"],meta[name="twitter:'+key+'"],meta[name="'+key+'"]'))tag.content=m[key];
    }
    const canonical=document.querySelector('link[rel=canonical]');
    if(canonical)canonical.href=m.url;
    for(const tag of document.querySelectorAll('link[hreflang]')){
      tag.href=(tag.hreflang==='x-default'?'':'/'+tag.hreflang)+'/'+(path?path+'/':'');
    }
    const locale=document.querySelector('meta[property="og:locale"]');
    if(locale)locale.content=document.documentElement.lang==='it'?'it_IT':'en_US';
    const json=document.querySelector('script[type="application/ld+json"]');
    if(json)json.textContent=JSON.stringify(m.json);
  }
  function display(scroll=true){
    const path=pathNow(), m=pages?.[path];
    if(!m)return;
    const base=path.split('/')[0],section=byId(sections[base]);
    panel.remove();
    head(path,m);
    if(m.kind!=='section'){
      const h=document.createElement('h2'),desc=document.createElement('p'),close=document.createElement('a');
      h.textContent=m.title;
      desc.textContent=m.description;
      close.href=pages[base].url;
      close.dataset.route=base;
      close.textContent='×';
      close.setAttribute('aria-label',translate('Chiudi','Close'));
      panel.replaceChildren(close,h,desc);
      if(m.kind==='film'){
        const button=document.createElement('button');
        button.textContent=translate('Guarda il set','Watch set');
        button.onclick=()=>openSet(m.id);
        panel.append(button);
      }
      if(m.link){
        const cta=document.createElement('a');
        cta.href=m.link;
        cta.target='_blank';
        cta.rel='noopener noreferrer';
        cta.textContent=({film:'Tracklist',show:translate('Info e biglietti','Details and tickets'),track:translate('Ascolta','Listen'),presave:'Pre Save'})[m.kind]+' ↗';
        cta.onclick=()=>count(({film:'tracklist',show:m.action==='event'?'details':'ticket',track:'listen',presave:'presave'})[m.kind],m.countId||m.id);
        panel.append(cta);
      }
      section.querySelector('.section-top').after(panel);
      const card=[...section.querySelectorAll('[data-route]')].find(a=>a.dataset.route===path);
      const rail=card?.closest('.rail');
      if(rail)rail.scrollLeft+=card.getBoundingClientRect().left-rail.getBoundingClientRect().left;
    }
    if(scroll)section.scrollIntoView({behavior:'instant'});
  }
  function bind(a,id){
    const path=paths.get(id);
    if(path===undefined)return false;
    a.dataset.route=path;
    a.href=pages[path].url;
    a.removeAttribute('target');
    return true;
  }
  function start(routes){
    if(!routes?.[''])return;
    pages=routes;
    for(const [path,m] of Object.entries(pages))paths.set(m.id,path);
    for(const a of document.querySelectorAll('.main-nav a,.signoff a')){
      const base=Object.keys(sections).find(k=>sections[k]===a.hash.slice(1));
      if(base!==undefined){
        a.dataset.section=sections[base];
        bind(a,'page-'+base);
      }
    }
    document.addEventListener('click',e=>{
      const a=e.target.closest('a[data-route]');
      if(!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button)return;
      e.preventDefault();
      if(location.href!==a.href)history.pushState(null,'',a.href);
      display();
      if(pages[a.dataset.route].kind==='film')openSet(pages[a.dataset.route].id);
    });
    window.addEventListener('popstate',()=>{
      if(byId('media-dialog').open)byId('media-dialog').close();
      display(!location.hash);
    });
  }
  return {start,bind,ready:()=>!!pages,initial:()=>display(!!pathNow()&&!location.hash)};
}
