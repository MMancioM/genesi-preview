<script lang="ts">
 import catalogue from './catalog.json';
</script>
<section class="inner" id="contatti" tabindex="-1" aria-labelledby="contact-heading">
  <div class="section-top"><h2 id="contact-heading" data-en="Contact">Contatti</h2></div>
  <div id="contacts" class="contacts">
    {#each catalogue.contacts as [label,email]}
      <div class="contact"><small data-en={label === "Booking · Nord e Sud America" ? "Booking · North and South America" : label}>{label}</small><a href={'mailto:'+email}>{email}</a></div>
    {/each}
  </div>
  <div class="signoff"><a href="#home" aria-label="GENESI · Home"><img src="/site/assets/genesi-logo.webp" width="2048" height="512" alt="GENESI"/></a></div>
</section>
