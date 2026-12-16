// Keep the select as the source of truth for the match and for games without previews.
export function mountMapMenu(select, { maps, ui }) {
  for (const map of maps.items) select.add(new Option(map.name, map.id));
  select.value = maps.defaultId;
  if (!ui.mapPreview) return;

  const field = select.parentElement;
  field.className = "mp-map-field";
  field.querySelector("label").hidden = select.hidden = true;
  field.insertAdjacentHTML("beforeend", `
    <button type="button" class="mp-map-preview" aria-keyshortcuts="ArrowLeft ArrowRight" aria-describedby="mpMapForward">
      <canvas aria-hidden="true"></canvas>
      <span class="mp-map-info">
        <span class="mp-map-label"><span data-i18n="map"></span> <bdi dir="ltr" aria-hidden="true"></bdi></span>
        <strong dir="auto" aria-live="polite"></strong>
      </span>
    </button>
    <div class="mp-map-arrows">
      <button type="button" data-i18n-label="previousMap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button>
      <button id="mpMapForward" type="button" data-i18n-label="nextMap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>
    </div>`);
  const preview = field.querySelector(".mp-map-preview");
  const canvas = preview.querySelector("canvas"), context = canvas.getContext("2d", { alpha: false });
  const arrows = field.querySelector(".mp-map-arrows");
  function refresh() {
    const { selectedIndex } = select;
    preview.setAttribute("aria-busy", "true");
    preview.querySelector("strong").textContent = maps.items[selectedIndex].name;
    preview.querySelector("bdi").textContent = String(selectedIndex + 1).padStart(2, "0") + " / " + maps.items.length;
  }
  function choose(index) {
    const next = (index + select.length) % select.length;
    if (next === select.selectedIndex) return;
    select.selectedIndex = next;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }
  arrows.hidden = select.length < 2;
  arrows.firstElementChild.onclick = () => choose(select.selectedIndex - 1);
  preview.onclick = arrows.lastElementChild.onclick = () => choose(select.selectedIndex + 1);
  field.addEventListener("keydown", event => {
    if (event.target === select) return;
    const forward = document.documentElement.dir === "rtl" ? -1 : 1;
    switch (event.key) {
      case "ArrowRight": choose(select.selectedIndex + forward); break;
      case "ArrowLeft": choose(select.selectedIndex - forward); break;
      case "Home": choose(0); break;
      case "End": choose(select.length - 1); break;
      default: return;
    }
    event.preventDefault();
  });
  select.addEventListener("change", refresh);
  refresh();

  // Copy the frame before the browser presents the game's WebGL buffer.
  // An older map may finish loading while the player is cycling through maps.
  return {
    unavailable() {
      canvas.hidden = true;
      preview.removeAttribute("aria-busy");
    },
    draw(id, source) {
      if (id !== select.value) return;
      if (canvas.width !== source.width || canvas.height !== source.height) {
        canvas.width = source.width; canvas.height = source.height;
      }
      context.drawImage(source, 0, 0);
      if (preview.hasAttribute("aria-busy")) {
        canvas.hidden = false;
        preview.removeAttribute("aria-busy");
      }
    }
  };
}
