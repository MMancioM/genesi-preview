<section class="inner" id="musica" tabindex="-1" aria-labelledby="music-heading">
  <div class="section-top">
    <h2 id="music-heading" data-en="Music">Musica</h2>
    <div class="music-toolbar">
      <button id="search-toggle" class="search-toggle" type="button" aria-label="Cerca" data-en-aria-label="Search" aria-controls="search-box" aria-expanded="false">
        <svg class="icon" aria-hidden="true"><use href="#i-search"/></svg>
      </button>
      <button class="filter-toggle" id="filter-toggle" type="button" aria-controls="release-filters" aria-expanded="false">
        <svg class="icon" aria-hidden="true"><use id="filter-symbol" href="#i-filter"/></svg>
        <span id="filter-label" data-en="Filter">Filtra</span> <span id="active-filters" class="filter-count" hidden></span>
      </button>

    </div>
    <div class="rail-controls" data-carousel="releases" hidden>
        <button type="button" aria-controls="releases" aria-label="Scorri indietro" data-en-aria-label="Scroll back"><svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg></button>
        <button type="button" aria-controls="releases" aria-label="Scorri avanti" data-en-aria-label="Scroll forward"><svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg></button>
      </div>
  </div>
  <div class="music-tools">
    <div id="search-box" class="music-search" hidden role="search" aria-label="Cerca nella discografia" data-en-aria-label="Search the discography">
        <label class="sr-only" for="release-search"><span data-en="Title, artist, label, year or genre">Titolo, artista, etichetta, anno o genere</span></label>
        <svg class="icon" aria-hidden="true"><use href="#i-search"/></svg>
        <input id="release-search" type="search" placeholder="Titolo, artista, etichetta…" data-en-placeholder="Title, artist, label…" autocomplete="off" spellcheck="false" aria-controls="releases">
      </div>

    <div class="release-filters" id="release-filters" hidden>
      <fieldset>
        <legend><span data-en="Release year">Anno di uscita</span></legend>
        <div class="filter-options" id="release-years"></div>
      </fieldset>
      <fieldset>
        <legend><span data-en="Beatport genre">Genere Beatport</span></legend>
        <div class="filter-options" id="release-genres"></div>
      </fieldset>
    </div>
    <div class="music-summary">
      <p class="release-count" id="release-count" role="status" aria-atomic="true"></p>
      <button id="clear-release-filters" class="clear-filters" type="button" hidden><span data-en="Clear search and filters">Azzera ricerca e filtri</span></button>
    </div>
  </div>

  <p id="preview-status" role="status"></p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Arrow keys navigate this horizontal list in site.js.) -->
  <div class="rail" id="releases" role="group" aria-labelledby="music-heading" tabindex="0"></div>
</section>
