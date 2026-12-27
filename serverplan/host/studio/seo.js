"use strict";
function setupSeo({byId,node,request,setLibrary,googleReport}){
  const search=byId("seo-search"),filter=byId("seo-kind"),list=byId("seo-list"),status=byId("seo-status");
  const names={section:"Sezione",show:"Show",film:"Live Set",presave:"Pre Save",track:"Traccia"};
  let data,locale="it";
  function preview(holder,page){
    const m=page[locale];
    const lang=node("button",locale==="it"?"English":"Italiano");
    lang.onclick=()=>{locale=locale==="it"?"en":"it";preview(holder,page)};
    const open=node("a",m.url+" ↗");
    open.target="_blank";open.rel="noopener";open.href=m.url;
    const google=node("div",null,"seo-google");
    google.append(node("small",m.url),node("strong",m.title),node("p",m.description));
    const social=node("div",null,"seo-social"),image=node("img"),copy=node("div");
    image.alt="";image.referrerPolicy="no-referrer";image.loading="lazy";
    image.onerror=()=>image.remove();
    image.src=m.image;
    copy.append(node("strong",m.title),node("p",m.description),node("small",new URL(m.url).host));
    social.append(image,copy);
    const schema=node("details");
    schema.append(node("summary","Schema.org · "+m.json["@type"]),node("pre",JSON.stringify(m.json,null,2)));
    const meta=node("dl");
    for(const [label,value] of [
      ["Titolo",m.title],["Meta description",m.description],["Canonical",m.url],["Immagine social",m.image],
      ["Sitemap",page.published?"Incluso":"Escluso"],["Indicizzazione","Anteprima esclusa · noindex"]
    ])meta.append(node("dt",label),node("dd",value));
    holder.replaceChildren(lang,node("h3","Metadati · "+locale.toUpperCase()),meta,schema);
    if(page.published){
      holder.append(open);
      const inspect=node("button","Verifica URL ufficiale su Google"),result=node("p");
      result.setAttribute("role","status");
      const lang=locale;
      inspect.onclick=()=>googleReport.inspect(inspect,result,page.path,lang);
      const wrap=node("div",null,"gsc-inspect");
      wrap.append(inspect,result);
      holder.append(wrap);
    }
    holder.append(node("h3","Anteprima Google indicativa"),google,node("h3","Anteprima social indicativa"),social);
  }
  function expand(box,page){
    const holder=node("div",null,"seo-meta");
    if(page.kind!=="section"){
      const form=node("form",null,"seo-form"),field=node("input"),save=node("button","Salva URL"),note=node("span");
      const [base,slug]=page.path.split("/");
      field.value=slug;field.maxLength=100;field.required=true;
      field.setAttribute("aria-label","Ultima parte dell’URL");
      field.autocomplete="off";field.spellcheck=false;field.autocapitalize="none";
      note.setAttribute("role","status");
      form.append(node("span","/"+base+"/"),field,save,note);
      form.onsubmit=async e=>{
        e.preventDefault();
        if(field.value===slug)return;
        save.disabled=field.disabled=true;
        const payload={id:page.id,before:page.path,version:data.version,slug:field.value};
        const send=()=>request("slug",{headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
        try{
          note.textContent="Salvataggio…";
          let result=await send();
          if(result.confirm){
            if(!confirm("Questo URL apparteneva a un altro contenuto. I vecchi link apriranno questa pagina. Riassegnarlo?")){
              note.textContent="Modifica annullata.";return;
            }
            payload.reuse=true;
            result=await send();
          }
          note.textContent="URL salvato. Ricarico i metadati…";
          setLibrary(await request("library"));
          focus(page.id);
          status.textContent="URL aggiornato · /"+result.path+"/";
        }catch(error){note.textContent=error.message}
        finally{save.disabled=field.disabled=false}
      };
      box.append(form);
      if(page.history.length){
        const history=node("details");
        history.append(node("summary","Storico URL · "+page.history.length));
        for(const entry of [...page.history].reverse())history.append(node("p",new Date(entry.at*1000).toLocaleString("it-IT")+" · /"+entry.path+"/"));
        box.append(history);
      }
    }
    box.append(holder);
    preview(holder,page);
  }
  function render(){
    list.replaceChildren();
    const q=search.value.trim().toLowerCase();
    for(const page of data?.pages||[]){
      if(filter.value && filter.value!==page.kind)continue;
      if(![page.path,page.it.title,page.en.title,page.en.description].join(" ").toLowerCase().includes(q))continue;
      const box=node("details",null,"panel"),summary=node("summary");
      box.dataset.id=page.id;
      summary.append(node("small",names[page.kind]+(page.published?"":" · Nascosto")),node("strong",page.it.title),node("span","/"+page.path+(page.path?"/":""),"subtle"));
      box.append(summary);
      box.ontoggle=()=>{if(box.open&&box.children.length===1)expand(box,page)};
      list.append(box);
    }
    status.textContent=list.childElementCount+" risultati";
  }
  function focus(id){
    search.value=filter.value="";
    render();
    const target=[...list.children].find(d=>d.dataset.id===id);
    if(target){target.open=true;target.scrollIntoView({block:"start"})}
  }
  search.oninput=filter.onchange=render;
  return {load(value){data=value;render()},focus};
}
