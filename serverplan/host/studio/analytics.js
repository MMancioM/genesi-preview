"use strict";
function setupAnalytics({byId,node,request,tile}){
  const call=(action,data={})=>request("ga-"+action,{headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
  const connect=byId("ga-connect"),refresh=byId("ga-refresh"),period=byId("ga-days");
  const status=byId("ga-status"),stats=byId("ga-stats"),results=byId("ga-results");
  const labels=["Utenti attivi","Sessioni","Visualizzazioni","Coinvolgimento"];
  const format=(n,i)=>i===3?n.toLocaleString("it-IT",{style:"percent",maximumFractionDigits:1}):n.toLocaleString("it-IT");
  connect.onclick=async()=>{
    connect.disabled=true;
    try{
      const {url}=await call("start");
      if(new URL(url).origin!=="https://accounts.google.com")throw Error("Destinazione non valida");
      location.assign(url);
    }catch(e){status.textContent=e.message;connect.disabled=false;}
  };
  function renderTable(name,rows,events){
    if(!rows?.length)return;
    const block=node("section",null,"panel gsc-table"),table=node("table"),head=node("tr");
    for(const text of [name,...(events?["Conteggio"]:labels)])head.append(node("th",text));
    table.createTHead().append(head);
    const body=table.createTBody();
    for(const row of rows){
      const tr=node("tr");
      for(const value of [row.name,...row.values.map(format)])tr.append(node("td",value));
      body.append(tr);
    }
    block.append(table);results.append(block);
  }
  async function load(){
    refresh.disabled=period.disabled=true;
    stats.replaceChildren();results.replaceChildren();status.textContent="Lettura da Analytics…";
    try{
      const r=await call("report",{days:Number(period.value)});
      stats.replaceChildren(...labels.map((l,i)=>tile(l,format(r.totals[i],i))));
      status.textContent=(r.totals.some(Boolean)?"":"Nessun dato nel periodo. ")+
        "Ultima lettura "+new Date(r.timestamp*1000).toLocaleString("it-IT")+" · Aggiornamento ogni 15 minuti su richiesta.";
      renderTable("Canale",r.sessionDefaultChannelGroup);
      renderTable("Paese",r.country);
      renderTable("Dispositivo",r.deviceCategory);
      renderTable("Evento",r.eventName,true);
    }catch(e){status.textContent=e.message;}
    finally{refresh.disabled=period.disabled=false;}
  }
  refresh.onclick=period.onchange=load;
  return async()=>{
    try{
      const {connected}=await call("status");
      connect.textContent=connected?"Ricollega Analytics":"Collega Analytics";
      connect.disabled=false;
      refresh.disabled=period.disabled=!connected;
      byId("ga-note").textContent=connected?"Analytics collegato · Sola lettura":"Collega l’account Google di GENESI per leggere i report.";
      if(connected&&!stats.children.length)await load();
    }catch(e){status.textContent=e.message;}
  };
}
