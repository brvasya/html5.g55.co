// Keep the select as the source of truth for the match and for games without previews.
export function mountMapMenu(select, { maps, ui }) {
  for (const map of maps.items) select.add(new Option(map.name, map.id));
  select.value = maps.defaultId;
  if (!ui.mapPreviewPath || !window.HTMLDialogElement?.prototype.showModal) return;

  const field = select.parentElement;
  field.className = "mp-map-field";
  field.querySelector("label").hidden = select.hidden = true;
  field.insertAdjacentHTML("beforeend", `
    <button type="button" class="mp-map-preview" aria-haspopup="dialog" aria-controls="mpMapDialog" aria-keyshortcuts="ArrowLeft ArrowRight">
      <img alt="" draggable="false">
      <span class="mp-map-info">
        <span class="mp-map-label"><span data-i18n="map"></span> <bdi dir="ltr" aria-hidden="true"></bdi></span>
        <strong dir="auto" aria-live="polite"></strong>
      </span>
      <span class="mp-map-browse" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg>
      </span>
    </button>
    <div class="mp-map-arrows">
      <button type="button" data-i18n-label="previousMap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button>
      <button type="button" data-i18n-label="nextMap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>
    </div>`);
  const preview = field.querySelector(".mp-map-preview");
  const arrows = field.querySelector(".mp-map-arrows");
  const dialog = document.createElement("dialog");
  dialog.id = "mpMapDialog";
  dialog.setAttribute("aria-labelledby", "mpMapTitle");
  dialog.innerHTML = `
    <header>
      <h2 id="mpMapTitle">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17"/></svg>
        <span data-i18n="chooseMap"></span>
      </h2>
      <button type="button" data-i18n-label="close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19"/></svg></button>
    </header>
    <div class="mp-map-grid"></div>`;
  document.body.append(dialog);
  const grid = dialog.querySelector(".mp-map-grid");
  function showImage(image, id) {
    const url = new URL(encodeURIComponent(id) + ".webp", ui.mapPreviewPath).href;
    if (image.src === url) return;
    image.onerror = () => { image.hidden = true; };
    image.hidden = false;
    image.src = url;
  }
  function refresh() {
    const { selectedIndex, value } = select;
    showImage(preview.querySelector("img"), value);
    preview.querySelector("strong").textContent = maps.items[selectedIndex].name;
    preview.querySelector("bdi").textContent = String(selectedIndex + 1).padStart(2, "0") + " / " + maps.items.length;
    for (const card of grid.children) card.setAttribute("aria-pressed", card.value === value);
  }
  function choose(index) {
    select.selectedIndex = (index + select.length) % select.length;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function addCard(map, index) {
    const card = document.createElement("button");
    card.type = "button";
    card.value = map.id;
    card.className = "mp-map-card";
    card.setAttribute("aria-pressed", map.id === select.value);
    card.innerHTML = '<span class="mp-map-photo"><img alt="" draggable="false"></span><span class="mp-map-caption" dir="auto"></span>';
    card.querySelector(".mp-map-caption").textContent = map.name;
    showImage(card.querySelector("img"), map.id);
    card.onclick = () => { choose(index); dialog.close(); };
    grid.append(card);
  }
  preview.onclick = () => {
    // Defer the other thumbnails until the gallery is first opened.
    if (!grid.childElementCount) maps.items.forEach(addCard);
    dialog.showModal();
    grid.children[select.selectedIndex].focus();
  };
  dialog.querySelector("header button").onclick = () => dialog.close();
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  };
  arrows.hidden = select.length < 2;
  arrows.firstElementChild.onclick = () => choose(select.selectedIndex - 1);
  arrows.lastElementChild.onclick = () => choose(select.selectedIndex + 1);
  function horizontalStep(key) {
    const step = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
    return document.documentElement.dir === "rtl" ? -step : step;
  }
  field.addEventListener("keydown", event => {
    const step = horizontalStep(event.key);
    if (!step || event.target === select) return;
    event.preventDefault();
    choose(select.selectedIndex + step);
  });
  grid.addEventListener("keydown", event => {
    const step = horizontalStep(event.key);
    if (!step && event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
    const index = [...grid.children].indexOf(event.target);
    grid.children[index + (step || (event.key === "ArrowUp" ? -columns : columns))]?.focus();
  });
  select.addEventListener("change", refresh);
  refresh();
}
