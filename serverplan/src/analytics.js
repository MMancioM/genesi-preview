const measurement="G-L0G810KHPQ";
export function startAnalytics(privacy){
  if(!["https://genesimusic.com","https://www.genesimusic.com"].includes(location.origin)
    || /^\/(studio|api)(\/|$)/i.test(location.pathname))return ()=>{};
  const flag="ga-disable-"+measurement;
  let loaded=false,enabled=false;
  function tag(){window.dataLayer.push(arguments);}
  function sync(){
    const consent=privacy.allowed("ga");
    window[flag]=!consent;
    if(!consent){
      if(enabled)tag("consent","update",{analytics_storage:"denied"});
      enabled=false;
      for(const name of ["_ga","_ga_"+measurement.slice(2)]){
        document.cookie=name+"=; Max-Age=0; Path=/; Secure; SameSite=Lax";
      }
      return;
    }
    if(enabled)return;
    enabled=true;
    if(!loaded){
      window.dataLayer=window.dataLayer||[];
      tag("consent","default",{analytics_storage:"denied",ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied"});
      tag("js",new Date());
    }
    tag("consent","update",{analytics_storage:"granted"});
    tag("config",measurement,{send_page_view:false,cookie_domain:"none",cookie_expires:7776000,cookie_update:false,
      allow_google_signals:false,allow_ad_personalization_signals:false,
      page_location:location.origin+location.pathname,page_referrer:document.referrer.split(/[?#]/)[0]});
    tag("event","page_view");
    if(!loaded){
      loaded=true;
      const script=document.createElement("script");
      script.async=true;
      script.src="https://www.googletagmanager.com/gtag/js?id="+measurement;
      script.referrerPolicy="no-referrer";
      script.onerror=()=>window.genesiLog?.("warn","Analytics","Tag non disponibile");
      document.head.append(script);
    }
  }
  window.addEventListener("genesi-privacy-change",sync);
  sync();
  return event=>{
    if(enabled && privacy.allowed("ga") && ["play","listen","presave","ticket","details","set","tracklist","contact"].includes(event))
      tag("event","genesi_"+event);
  };
}
