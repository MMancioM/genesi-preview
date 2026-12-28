<script lang="ts">
  import {onMount} from 'svelte';
  let video: HTMLVideoElement;
  let visible = $state(true);
  let manual = $state<boolean|null>(null);
  let paused = $state(true);
  let ready = $state(false);
  let italian = $state(false);
  let custom = $state<string|null>(null);
  let deadline: number;
  function reveal(){
    clearTimeout(deadline);
    document.documentElement.classList.add('site-ready');
  }
  function frameReady(){
    if(video.readyState<2)return;
    ready=true;
    requestAnimationFrame(()=>requestAnimationFrame(reveal));
  }
  const small = matchMedia('(max-width: 700px)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const label = $derived(italian ? (paused ? 'Avvia visual' : 'Pausa visual') : (paused ? 'Play background video' : 'Pause background video'));

  function update() {
    if(custom===null)return;
    const saveData = (navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData;
    if (!visible || document.hidden || (manual ?? (reduce.matches || saveData))) {
      if(!visible || reduce.matches || saveData)reveal();
      video.pause();
      return;
    }
    const source = custom || '/site/assets/' + (small.matches ? 'hero-mobile.mp4' : 'hero.mp4');
    if (video.getAttribute('src') !== source) {
      ready = false;
      video.src = source;
    }
    video.muted = true;
    video.play().catch(error=>{
      paused=video.paused;
      if(error.name!=="AbortError"){
        video.preload="auto";
        if(video.readyState>=2)frameReady();
      }
    });
  }
  onMount(() => {
    const lang = () => italian = document.documentElement.lang === 'it';
    const observer = new MutationObserver(lang);
    observer.observe(document.documentElement, {attributes:true,attributeFilter:['lang']});
    lang();
    const hero = new IntersectionObserver(([entry]) => {visible = entry.isIntersecting; update();});
    hero.observe(video);
    const setHero = (e:Event) => {
      custom = (e as CustomEvent<string>).detail;
      deadline=window.setTimeout(reveal,9000);
      update();
    };
    window.addEventListener('genesi-video', setHero);
    document.addEventListener('visibilitychange', update);
    small.addEventListener('change', update);
    reduce.addEventListener('change', update);
    update();
    return () => {
      clearTimeout(deadline);
      observer.disconnect(); hero.disconnect();
      window.removeEventListener('genesi-video', setHero);
      document.removeEventListener('visibilitychange', update);
      small.removeEventListener('change', update);
      reduce.removeEventListener('change', update);
    };
  });
</script>
<div class="backdrop" aria-hidden="true">
  {#if custom===""}
  <picture>
    <source media="(max-width:700px)" srcset="/site/assets/hero-mobile.jpg"/>
    <img id="back-poster" src="/site/assets/hero.jpg" fetchpriority="high" alt=""/>
  </picture>
  {/if}
  <video id="back-video" bind:this={video} muted playsinline loop disablepictureinpicture preload="auto"
    class={{ready}} onloadeddata={frameReady} onerror={reveal} onplaying={() => {frameReady(); paused = false}} onpause={() => paused = true}></video>
  <div class="shade"></div>
</div>
<button id="visual-toggle" aria-pressed={paused} aria-label={label} onclick={() => {manual = !video.paused; update()}}>
  <svg class="icon" aria-hidden="true"><use href={paused?'#i-play':'#i-pause'} /></svg>
</button>
