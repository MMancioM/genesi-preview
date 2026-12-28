(async()=>{
  const params=new URLSearchParams(location.search);
  history.replaceState(null,"",location.pathname);
  const note=document.querySelector('[role=status]');
  if(!params.has("code")){note.textContent="Autorizzazione annullata.";return}
  try{
    const response=await fetch("api.php?action=gsc-finish",{method:"POST",redirect:"error",headers:{"X-Genesi-Studio":"1","Content-Type":"application/json"},
      body:JSON.stringify({code:params.get("code"),state:params.get("state")})});
    const result=await response.json();
    if(result.connected)location.replace(result.analytics?"./#analytics":"./#search");
    else note.textContent=result.error||"Autorizzazione non riuscita.";
  }catch{note.textContent="Riprova il collegamento da Studio."}
})();
