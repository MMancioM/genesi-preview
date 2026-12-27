"use strict";
function initSearch({byId,node,request,tile}){
  const call=(route,data={})=>request("gsc-"+route,{headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
  const status=byId("google-status"),stats=byId("google-stats"),results=byId("google-results");
  const period=byId("google-days"),refresh=byId("google-refresh");
  const numeric=(n,d=0)=>Number(n).toLocaleString("it-IT",{maximumFractionDigits:d});
  const metrics=r=>[numeric(r.clicks),numeric(r.impressions),numeric(r.ctr*100,2)+"%",numeric(r.position,2)];
  const labels=["Clic","Impressioni","CTR","Posizione media"];
  function table(name,rows,kind){
    const wrapper=node("section",null,"panel gsc-table");
    const table=node("table"),header=node("tr");
    for(const text of [name,...labels])header.append(node("th",text));
    table.createTHead().append(header);
    const body=table.createTBody();
    for(const r of rows){
      const tr=node("tr");
      const key=r.keys[0];
      const label=kind==="page"?key.replace(/^https?:\/\/(www\.)?genesimusic\.com/,""):kind==="country"?key.toUpperCase():key;
      for(const value of [label,...metrics(r)])tr.append(node("td",value));
      body.append(tr);
    }
    wrapper.append(node("h2",kind==="date"?"Andamento giornaliero":name));
    if(rows.length)wrapper.append(table);
    else wrapper.append(node("p","Nessun dato disponibile per questa voce."));
    return wrapper;
  }
  refresh.onclick=async()=>{
    refresh.disabled=period.disabled=true;
    results.replaceChildren();stats.replaceChildren();
    status.textContent="Lettura da Google…";
    try{
      const data=await call("report",{days:Number(period.value)});
      const stamp=new Date(data.at*1000).toLocaleString("it-IT");
      status.textContent=data.startDate+" → "+data.endDate+" · Ultima lettura "+stamp+" · Dati definitivi, con possibile ritardo. Cache 15 min.";
      if(!data.total.length){
        results.append(node("p","Connessione riuscita. Google non ha ancora restituito dati definitivi per questo periodo.","panel"));
        return;
      }
      stats.replaceChildren(...metrics(data.total[0]).map((v,i)=>tile(labels[i],v)));
      results.append(node("p","Dati aggregati per pagina. Fino a 25 risultati per categoria. Google può omettere le ricerche meno frequenti.","subtle"));
      for(const [kind,name] of Object.entries({query:"Ricerche",page:"Pagine",country:"Paesi",date:"Data"}))
        results.append(table(name,data[kind],kind));
    }catch(error){status.textContent=error.message}
    finally{refresh.disabled=period.disabled=false}
  };
  period.onchange=()=>refresh.click();
  async function inspect(button,target,path,lang){
    button.disabled=true;
    target.textContent="Verifica in corso…";
    try{
      const r=await call("inspect",{path,lang});
      target.textContent=[r.url,r.coverageState||r.verdict||"Stato non disponibile",
        r.lastCrawlTime?"Ultima scansione "+new Date(r.lastCrawlTime).toLocaleString("it-IT"):"",
        r.googleCanonical?"Canonical Google "+r.googleCanonical:""].filter(Boolean).join(" · ");
    }catch(error){target.textContent=error.message}
    finally{button.disabled=false}
  }
  const home=byId("google-home");
  home.onclick=()=>inspect(home,byId("google-home-result"),"","");
  const connect=byId("gsc-connect"),note=byId("gsc-note"),config=byId("gsc-config");
  async function checkConnection(){
    try{
      const data=await call("status");
      config.hidden=data.configured;
      connect.disabled=false;
      connect.textContent=data.connected?"Ricollega Google":"Collega Google";
      note.textContent=data.connected?"Google collegato · Sola lettura":"Collega un account con accesso a genesimusic.com.";
    }catch(error){note.textContent=error.message}
  }
  connect.onclick=async()=>{
    connect.disabled=true;
    try{
      const result=await call("start",{client_id:byId("gsc-id").value.trim(),client_secret:byId("gsc-secret").value.trim()});
      byId("gsc-secret").value="";
      location.assign(result.url);
    }catch(error){note.textContent=error.message;connect.disabled=false}
  };
  return {inspect,checkConnection};
}
