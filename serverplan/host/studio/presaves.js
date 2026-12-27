"use strict";

// Uploaded artwork is re-encoded as a small square JPEG without file metadata.
// No audio or external image request is needed to publish a pre-save.
async function squareCover(file) {
  if (!["image/jpeg","image/png","image/webp"].includes(file.type) || !file.size || file.size>20*1024*1024)
    throw Error("Scegli una copertina JPG, PNG o WebP fino a 20 MiB.");
  const src=URL.createObjectURL(file);
  const image=new Image();
  try {
    image.src=src;
    await image.decode();
    const edge=Math.min(image.naturalWidth,image.naturalHeight);
    const canvas=document.createElement("canvas");
    for (const size of [600,480,380,300,240]) {
      canvas.width=canvas.height=Math.min(edge,size);
      const ctx=canvas.getContext("2d");
      ctx.fillStyle="#151515";
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,(image.naturalWidth-edge)/2,(image.naturalHeight-edge)/2,edge,edge,0,0,canvas.width,canvas.height);
      for (const quality of [.91,.79,.64]) {
        const cover=canvas.toDataURL("image/jpeg",quality);
        if (cover.length<=54000 && cover.startsWith("data:image/jpeg;base64,/9j/")) return cover;
      }
    }
  } catch {throw Error("Non riesco a leggere questa copertina. Prova con un JPG o un PNG.");}
  finally {URL.revokeObjectURL(src);}
  throw Error("Scegli un’immagine più piccola.");
}

function createPreSaveEditor({byId,request,setLibrary,currentSession,log}) {
  const dialog=byId("presave-dialog"), confirm=byId("presave-confirm");
  const form=byId("presave-form"), field=form.elements;
  const save=byId("ps-save"), remove=byId("ps-remove"), error=byId("presave-error");
  const image=byId("ps-image"), feedback=byId("presave-feedback");

  let editing=null, cover="", version=0, busy=false, loading=false;
  for (const genre of window.BEATPORT_GENRES) field.genre.add(new Option(genre,genre));

  function note(text,failed=false) {
    feedback.textContent=text;
    feedback.dataset.error=String(failed);
  }
  function controls() {
    save.disabled=busy||loading;
    remove.disabled=busy||loading;
    byId("presave-close").disabled=busy;
    field.artwork.disabled=busy;
    byId("ps-reset").disabled=busy;
    save.textContent=busy?"Salvataggio…":loading?"Preparazione…":!field.published.checked?"Salva bozza":editing?"Salva modifiche":"Pubblica Pre Save";
  }
  function artwork(value) {
    cover=value;
    image.hidden=byId("ps-reset").hidden=!cover;
    if (cover) image.src=cover;
    else image.removeAttribute("src");
  }
  field.artwork.onchange=async()=>{
    const file=field.artwork.files[0];
    if (!file) return;
    const token=++version;
    loading=true;
    error.textContent="";
    controls();
    try {
      const result=await squareCover(file);
      if (token===version) artwork(result);
    } catch (e) {
      if (token!==version) return;
      field.artwork.value="";
      error.textContent=e.message;
      log("warn","Pre Save","Immagine non valida");
    } finally {if (token===version) {loading=false;controls();}}
  };
  byId("ps-reset").onclick=()=>{
    version++;loading=false;field.artwork.value="";artwork("");error.textContent="";controls();
  };
  field.published.onchange=controls;

  function open(item=null) {
    version++;
    form.reset();
    editing=item;
    busy=loading=false;
    for (const name of ["title","artist","url","label","genre","releaseDate"])
      field[name].value=item?.[name]??(name==="artist"?"GENESI":"");
    field.published.checked=item?.published??true;
    byId("presave-heading").textContent=item?"Modifica Pre Save":"Nuovo Pre Save";
    remove.hidden=!item;
    error.textContent=item?.status==="failed"?"Pubblicazione non riuscita. Riprova a salvare o eliminare la scheda.":"";
    artwork(item?.cover||"");
    controls();
    dialog.showModal();
    field.title.focus({preventScroll:true});
  }
  byId("new-presave").onclick=()=>open();
  byId("presave-close").onclick=()=>dialog.close();
  dialog.addEventListener("cancel",e=>{if (busy) e.preventDefault();});
  dialog.addEventListener("close",()=>{version++;});
  remove.onclick=()=>{
    if (!editing || busy) return;
    byId("ps-confirm-text").textContent="Rimuoverai «"+editing.title+"» da Studio e dal sito. La traccia su Spotify e le altre uscite resteranno invariate.";
    confirm.showModal();
  };
  byId("ps-cancel").onclick=()=>confirm.close();
  byId("ps-confirm").onclick=()=>{confirm.close();submit(true);};
  form.onsubmit=event=>{event.preventDefault();submit(false);};

  async function submit(deleting) {
    if (busy || loading || (deleting && !editing)) return;
    const session=currentSession();
    const data={id:editing?.id||"presave-"+crypto.randomUUID(),revision:editing?.updated_at??null};
    error.textContent="";
    if (!deleting) {
      for (const name of ["title","artist","url","label","genre","releaseDate"]) data[name]=field[name].value.trim();
      data.published=field.published.checked;
      data.cover=cover;
      if (!data.title || !data.artist || !/^https:\/\//i.test(data.url)) {
        error.textContent="Inserisci titolo, artisti e un link HTTPS per il Pre Save.";return;
      }
    }
    busy=true;controls();
    let result;
    try {
      result=await request("presaves",{method:deleting?"DELETE":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
      if (session!==currentSession()) return;
      dialog.close();
      log("info","Pre Save",deleting?"Eliminazione richiesta":"Scheda salvata",{run:result.runId});
      note(deleting?"Pre Save eliminato.":data.published?"Pre Save salvato in anteprima.":"Bozza salvata in Studio.");
      setLibrary(await request("library"));
    } catch (e) {
      if (session!==currentSession()) return;
      if (result) note("Modifica salvata. Riapri Studio per verificare la pubblicazione.",true);
      else if (e.saved) {
        dialog.close();note(e.message,true);
        try {setLibrary(await request("library"));} catch {note("Ricarica Studio per verificare la scheda.",true);}
      } else error.textContent=e.message;
    } finally {busy=false;controls();}
  }

  function refresh() {
    byId("ps-visibility").textContent="Mostra sul sito";
  }
  return {open,refresh};
}
