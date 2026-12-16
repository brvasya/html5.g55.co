export function teamCrest(team) {
  const crest = team === "Blue"
    ? "M2 4 12 8 22 4v5l-10 4L2 9zm2 8 8 3.3 8-3.3v4.7l-8 4-8-4z"
    : "M12 1 23 12l-6 6-2.8-2.8 3.2-3.2L12 6.6 6.6 12l3.2 3.2L7 18l-6-6zm0 9 2.5 2.5L12 15l-2.5-2.5zm0 7 3 3-3 3-3-3z";
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${crest}"/></svg>`;
}

// Shared preloader and menu lettering on a 40-unit cap height. Each entry holds the width and SVG outline.
const titleGlyphs = {
  A: [35, "M0 40L9 0H26L35 40H24L22.5 32H12L10.5 40ZM13.5 24H21L17.25 6Z"],
  B: [31, "M0 0H24L30 6V15L25 19.5L31 24V34L25 40H0ZM10.5 8V15.5H20V8ZM10.5 23.5V32H20.5V23.5Z"],
  C: [30, "M6 0H24L30 6V14H19.5V8.5H10.5V31.5H19.5V26H30V34L24 40H6L0 34V6Z"],
  D: [31, "M0 0H23L31 8V32L23 40H0ZM10.5 8.5V31.5H18L20.5 29V11L18 8.5Z"],
  E: [28, "M0 0H28V8H10.5V15.5H25V23.5H10.5V32H28V40H0Z"],
  F: [27, "M0 0H27V8.5H10.5V16.5H24V25H10.5V40H0Z"],
  G: [31, "M6 0H25L31 6V13H20.5V8H10.5V32H21V24.5H15V17H31V34L25 40H6L0 34V6Z"],
  H: [31, "M0 0H10.5V15H20.5V0H31V40H20.5V24H10.5V40H0Z"],
  I: [10.5, "M0 0H10.5V40H0Z"],
  J: [25, "M14.5 0H25V34L19 40H0V31.5H14.5Z"],
  K: [33, "M0 0H10.5V16L21 0H33L20 19L33 40H20.5L12.8 26L10.5 29V40H0Z"],
  L: [26, "M0 0H10.5V31.5H26V40H0Z"],
  M: [40, "M0 0H13L20 19L27 0H40V40H30V17L23.5 34H16.5L10 17V40H0Z"],
  N: [32, "M0 0H10.5L22 21V0H32V40H21.5L10 19V40H0Z"],
  O: [31, "M6 0H25L31 6V34L25 40H6L0 34V6ZM10.5 8.5V31.5H20.5V8.5Z"],
  P: [30, "M0 0H24L30 6V20L24 26H10.5V40H0ZM10.5 8V18H20V8Z"],
  Q: [33, "M6 0H25L31 6V31L33 33V40H26L24 38L22 40H6L0 34V6ZM10.5 8.5V31.5H17L14 28L19 23L21 25V8.5Z"],
  R: [31.5, "M0 0H24L30 6V18L24 24L32 40H20.5L14 25H10.5V40H0ZM10.5 8V17H20V8Z"],
  S: [30, "M6 0H30V8H10V14L24 16L30 22V34L24 40H0V32H20V26L6 24L0 18V6Z"],
  T: [30, "M0 0H30V8.5H20.25V40H9.75V8.5H0Z"],
  U: [31, "M0 0H10.5V31.5H20.5V0H31V34L25 40H6L0 34Z"],
  V: [34, "M0 0H11L17 29L23 0H34L25 40H9Z"],
  W: [45, "M0 0H10.5L14 25L19 0H26L31 25L34.5 0H45L38 40H26.5L22.5 20L18.5 40H7Z"],
  X: [33, "M0 0H11.5L16.5 11L21.5 0H33L22.5 19.5L33 40H21.5L16.5 28L11.5 40H0L10.5 19.5Z"],
  Y: [34, "M0 0H11L17 15L23 0H34L22.25 25V40H11.75V25Z"],
  Z: [30, "M0 0H30V8L13 31.5H30V40H0V32L17 8.5H0Z"],
  0: [30, "M6 0H24L30 6V34L24 40H6L0 34V6ZM9 8V23L17.5 8ZM21 32V17L12.5 32Z"],
  1: [19, "M0 6L9 0H19V40H8.5V11L0 15Z"],
  2: [30, "M6 0H24L30 6V18L10 29V32H30V40H0V24L20 13V8H10V13H0V6Z"],
  3: [29, "M0 0H23L29 6V15L24 20L29 25V34L23 40H0V31.5H19V24H7V16H19V8.5H0Z"],
  4: [31, "M0 23L12 0H27V23H31V31H27V40H17V31H0ZM9 23H17V8Z"],
  5: [29, "M0 0H29V8.5H10V15H23L29 21V34L23 40H0V31.5H19V23H0Z"],
  6: [30, "M6 0H28V8H10V15H24L30 21V34L24 40H6L0 34V6ZM10 23V32H20V23Z"],
  7: [29, "M0 0H29V8L16 40H5L18 8.5H0Z"],
  8: [30, "M6 0H24L30 6V15L25 20L30 25V34L24 40H6L0 34V25L5 20L0 15V6ZM10 8V16H20V8ZM10 24V32H20V24Z"],
  9: [30, "M6 0H24L30 6V34L24 40H2V32H20V25H6L0 19V6ZM10 8V17H20V8Z"],
  ".": [10, "M0 30H10V40H0Z"],
  ",": [10, "M0 27H10V35L5 40H0L3 35H0Z"],
  ":": [10, "M0 7H10V17H0ZM0 26H10V36H0Z"],
  ";": [10, "M0 7H10V17H0ZM0 25H10V35L5 40H0L3 35H0Z"],
  "!": [11, "M0 0H11L10 27H1ZM.5 31H10.5V40H.5Z"],
  "?": [28, "M6 0H22L28 6V17L19 24V27H9V20L18 13V8H10V13H0V6ZM9 31H19V40H9Z"],
  "'": [9, "M0 0H9V8L4 13H0L3 8H0Z"],
  '"': [21, "M0 0H9L7 13H0ZM12 0H21L19 13H12Z"],
  "-": [21, "M0 16H21V24H0Z"],
  "_": [27, "M0 33H27V40H0Z"],
  "+": [30, "M11 5H19V16H30V24H19V35H11V24H0V16H11Z"],
  "=": [28, "M0 10H28V17H0ZM0 23H28V30H0Z"],
  "/": [24, "M15 0H24L9 40H0Z"],
  "\\": [24, "M0 0H9L24 40H15Z"],
  "|": [8, "M0 0H8V40H0Z"],
  "(": [16, "M7 0H16L10 9V31L16 40H7L0 32V8Z"],
  ")": [16, "M0 0H9L16 8V32L9 40H0L6 31V9Z"],
  "[": [15, "M0 0H15V7H8V33H15V40H0Z"],
  "]": [15, "M0 0H15V40H0V33H7V7H0Z"],
  "&": [36, "M7 0H23L29 6V13L21 20L25 24L28 19H36L30 30L36 40H25L23 37L19 40H6L0 34V24L7 18L2 12V5ZM11 7V10L15 15L20 11V7ZM9 27V32H16L18 30L12 24Z"],
  "#": [34, "M9 0H16L14.5 9H22L23.5 0H30.5L29 9H34V16H28L26.5 24H32V31H25.5L24 40H17L18.5 31H11L9.5 40H2.5L4 31H0V24H5L6.5 16H2V9H7.5ZM13.5 16L12 24H19.5L21 16Z"],
  "%": [37, "M0 0H15V17H0ZM5 5V12H10V5ZM26 0H33L11 40H4ZM22 23H37V40H22ZM27 28V35H32V28Z"],
  "$": [28, "M11 0H18V4H28V11H9V15L23 18L28 23V31L23 36H18V40H11V36H0V29H19V25L5 22L0 17V9L5 4H11Z"],
  "*": [25, "M9 2H16V10L23 6L25 13L18 15L23 21L17 25L12.5 18L8 25L2 21L7 15L0 13L2 6L9 10Z"],
  "@": [39, "M7 0H32L39 7V25L34 30H12V10H28V24H32V6H7V34H34V40H7L0 33V7ZM18 16V24H22V16Z"],
  "<": [23, "M23 3V13L10 20L23 27V37L0 24V16Z"],
  ">": [23, "M0 3L23 16V24L0 37V27L13 20L0 13Z"],
  "^": [26, "M9 0H17L26 16H17L13 8L9 16H0Z"],
  "~": [30, "M0 17L8 12L22 18L30 13V23L22 28L8 22L0 27Z"],
  "{": [19, "M10 0H19V7H13V16L9 20L13 24V33H19V40H10L5 35V25L0 22V18L5 15V5Z"],
  "}": [19, "M0 0H9L14 5V15L19 18V22L14 25V35L9 40H0V33H6V24L10 20L6 16V7H0Z"],
  "`": [10, "M0 0H8L10 10H4Z"]
};

export function renderGameTitle(title, heading, fallback) {
  const parts = Array.isArray(heading) ? heading : [heading];
  const [name = fallback, ...rest] = parts.map(part => String(part ?? "").trim()).filter(Boolean);
  const accent = rest.join(" ");
  const label = accent ? name + " " + accent : name;
  const letters = label.toUpperCase();
  const accentStart = name.toUpperCase().length + 1;

  // Keep the complete heading in the regular UI font if any letter is unavailable.
  if ([...letters].some(char => char !== " " && !titleGlyphs[char])) {
    title.textContent = name;
    if (accent) {
      const span = document.createElement("span");
      span.textContent = accent;
      title.append(" ", span);
    }
    return;
  }

  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("fill-rule", "evenodd");
  const group = document.createElementNS(ns, "g");
  group.setAttribute("transform", "translate(7.1) skewX(-10)");
  svg.append(group);
  let x = 0;
  for (let i = 0; i < letters.length; i++) {
    if (letters[i] === " ") { x += 10; continue; }
    const [width, outline] = titleGlyphs[letters[i]];
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", outline);
    path.setAttribute("transform", `translate(${x})`);
    if (i >= accentStart) path.classList.add("mp-title-accent");
    group.append(path);
    x += width + 3.25;
  }
  // The last letter's spacing plus four units accommodates the lean.
  svg.setAttribute("viewBox", `0 0 ${x + 4} 40`);
  svg.setAttribute("width", `${(x + 4) / 40 * .82}em`);
  title.setAttribute("aria-label", label);
  title.append(svg);
}
