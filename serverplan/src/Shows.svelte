<section class="inner" id="show" tabindex="-1" aria-labelledby="tour-heading">
  <div class="section-top">
    <h2 id="tour-heading" data-en="Shows">Show</h2>
    <div class="rail-controls" data-carousel="tour-rail" hidden>
        <button type="button" aria-controls="tour-rail" aria-label="Scorri indietro" data-en-aria-label="Scroll back"><svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg></button>
        <button type="button" aria-controls="tour-rail" aria-label="Scorri avanti" data-en-aria-label="Scroll forward"><svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg></button>
      </div>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Arrow keys navigate this horizontal list in site.js.) -->
  <div class="rail" id="tour-rail" role="group" aria-labelledby="tour-heading" tabindex="0">
    <article id="featured-show" class="featured-show" aria-label="Next show" hidden></article>
    <div id="shows"></div>
  </div>
</section>
