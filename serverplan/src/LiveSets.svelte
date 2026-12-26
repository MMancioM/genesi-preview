<section class="inner" id="media" tabindex="-1" aria-labelledby="media-heading">
  <div class="section-top">
    <h2 id="media-heading">Live Sets</h2>
    <div class="rail-controls" data-carousel="media-grid" hidden>
        <button type="button" aria-controls="media-grid" aria-label="Scorri indietro" data-en-aria-label="Scroll back"><svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg></button>
        <button type="button" aria-controls="media-grid" aria-label="Scorri avanti" data-en-aria-label="Scroll forward"><svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg></button>
      </div>
  </div>
  <p id="sets-empty" hidden data-en="No live sets available yet.">Nessun live set disponibile al momento.</p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Arrow keys navigate this horizontal list in site.js.) -->
  <div id="media-grid" class="rail" role="group" aria-labelledby="media-heading" tabindex="0"></div>
</section>
