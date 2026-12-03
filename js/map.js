const MAP_BASE_BOX = { x: 0, y: 0, w: 1000, h: 760 };
let mapBox = Object.assign({}, MAP_BASE_BOX);
let mapListings = [];

function applyMapBox() {
  $("map-svg").setAttribute("viewBox", mapBox.x + " " + mapBox.y + " " + mapBox.w + " " + mapBox.h);
}

function shortPrice(price) {
  if (price >= 1000000) return (price / 1000000).toFixed(1).replace(".", ",") + "м";
  return Math.round(price / 1000) + "к";
}

function renderMap(list) {
  mapListings = list;
  const svg = $("map-svg");
  const parts = [];
  const gridId = nextId("mapgrid");

  parts.push('<defs><pattern id="' + gridId + '" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M34 0H0v34" fill="none" stroke="rgba(27,30,34,.045)" stroke-width="1"/></pattern></defs>');
  parts.push('<rect x="-400" y="-400" width="1800" height="1600" fill="#fbfcfd"/>');
  parts.push('<rect x="-400" y="-400" width="1800" height="1600" fill="url(#' + gridId + ')"/>');

  const cx = 500;
  const cy = 380;
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 + 0.28;
    parts.push('<path d="M' + cx + " " + cy + "L" + (cx + Math.cos(angle) * 640).toFixed(0) + " " + (cy + Math.sin(angle) * 640).toFixed(0) + '" stroke="#eceef0" stroke-width="3"/>');
  }

  const river = "M120 80C200 180 260 220 330 260C420 310 430 380 480 430C540 490 640 470 720 520C800 570 860 640 940 660";
  parts.push('<path d="' + river + '" fill="none" stroke="#e3e6ea" stroke-width="26" stroke-linecap="round"/>');
  parts.push('<path d="' + river + '" fill="none" stroke="#c3c8cd" stroke-width="1.4" stroke-dasharray="6 8"/>');
  parts.push('<text x="240" y="205" font-family="ui-monospace,Consolas,monospace" font-size="10" fill="#8b929c" transform="rotate(33 240 205)">МОСКВА-РЕКА</text>');

  parts.push('<ellipse cx="500" cy="380" rx="150" ry="125" fill="none" stroke="#d5d8dc" stroke-width="1.6"/>');
  parts.push('<ellipse cx="500" cy="380" rx="250" ry="210" fill="none" stroke="#e2e4e8" stroke-width="1.4"/>');
  parts.push('<ellipse cx="500" cy="380" rx="460" ry="350" fill="none" stroke="#e2e4e8" stroke-width="1.4" stroke-dasharray="8 7"/>');
  parts.push('<text x="500" y="248" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="9" fill="#8b929c">САДОВОЕ</text>');
  parts.push('<text x="500" y="163" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="9" fill="#8b929c">ТТК</text>');
  parts.push('<text x="500" y="24" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="9" fill="#8b929c">МКАД</text>');

  parts.push('<path d="M500 368l12 12-12 12-12-12z" fill="#1b1e22"/>');
  parts.push('<text x="500" y="404" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="9" fill="#5b636d">ЦЕНТР</text>');

  Object.values(DISTRICTS).forEach((district) => {
    parts.push('<text x="' + district.cx + '" y="' + (district.cy - 30) + '" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="10" letter-spacing="1.5" fill="#8b929c">' + district.name.toUpperCase() + "</text>");
  });

  list.forEach((listing) => {
    const label = shortPrice(listing.price);
    const pillWidth = label.length * 7.4 + 18;
    const shade = listing.mine ? "#1b1e22" : CLASS_SHADES[listing.cls];
    parts.push('<g class="map-pin' + (listing.mine ? " mine" : "") + '" data-id="' + listing.id + '" transform="translate(' + listing.coords.x.toFixed(0) + " " + listing.coords.y.toFixed(0) + ')">' +
      '<polygon points="-4,-6 4,-6 0,0" fill="' + shade + '"/>' +
      '<rect x="' + -pillWidth / 2 + '" y="-27" width="' + pillWidth + '" height="21" rx="10.5" stroke="' + shade + '"/>' +
      '<text x="0" y="-12.5" text-anchor="middle">' + label + "</text></g>");
  });

  parts.push('<g stroke="#b1b8c0" stroke-width="1"><path d="M40 726h90"/><path d="M40 722v8M85 724v4M130 722v8"/></g>');
  parts.push('<text x="140" y="730" font-family="ui-monospace,Consolas,monospace" font-size="9" fill="#8b929c">≈ 5 км</text>');

  svg.innerHTML = parts.join("");
  applyMapBox();

  $("map-legend").innerHTML = Object.keys(CLASS_SHADES).map((cls) => '<span><i style="background:' + CLASS_SHADES[cls] + '"></i>' + cls + "</span>").join("");

  $("map-list").innerHTML = list.length
    ? list.map((listing) =>
        '<div class="map-row" data-hover-id="' + listing.id + '" data-action="open" data-id="' + listing.id + '" tabindex="0" role="button">' +
        '<i class="dot" style="background:' + (listing.mine ? "#1b1e22" : CLASS_SHADES[listing.cls]) + '"></i>' +
        '<div class="map-row-title"><b>' + escapeHtml(listing.title) + "</b><span>" + DISTRICTS[listing.district].name + " · " + formatNumber(listing.area) + " м² · " + listing.seats + " мест</span></div>" +
        '<span class="map-row-price">' + shortPrice(listing.price) + "</span></div>"
      ).join("")
    : '<div class="empty" style="padding:30px 14px"><p style="margin:0">Нет объектов по текущим фильтрам</p></div>';
}

function zoomMapAt(clientX, clientY, factor) {
  const svg = $("map-svg");
  const rect = svg.getBoundingClientRect();
  const newWidth = clamp(mapBox.w / factor, 300, 1500);
  const ratio = newWidth / mapBox.w;
  const px = mapBox.x + ((clientX - rect.left) / rect.width) * mapBox.w;
  const py = mapBox.y + ((clientY - rect.top) / rect.height) * mapBox.h;
  mapBox = { x: px - (px - mapBox.x) * ratio, y: py - (py - mapBox.y) * ratio, w: newWidth, h: mapBox.h * ratio };
  applyMapBox();
}

function zoomMapCenter(factor) {
  const rect = $("map-svg").getBoundingClientRect();
  zoomMapAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
}

function resetMapView() {
  mapBox = Object.assign({}, MAP_BASE_BOX);
  applyMapBox();
}

function initMapEvents() {
  const svg = $("map-svg");
  let drag = null;
  let moved = 0;

  svg.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    drag = { x: event.clientX, y: event.clientY, box: Object.assign({}, mapBox) };
    moved = 0;
    svg.setPointerCapture(event.pointerId);
    svg.classList.add("dragging");
  });

  svg.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const rect = svg.getBoundingClientRect();
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
    mapBox.x = clamp(drag.box.x - (dx / rect.width) * drag.box.w, -350, 1350 - mapBox.w);
    mapBox.y = clamp(drag.box.y - (dy / rect.height) * drag.box.h, -350, 1110 - mapBox.h);
    applyMapBox();
    hideTooltip();
  });

  svg.addEventListener("pointerup", (event) => {
    if (!drag) return;
    svg.classList.remove("dragging");
    const wasDrag = moved > 6;
    drag = null;
    if (!wasDrag) {
      const pin = event.target.closest(".map-pin");
      if (pin) openListing(pin.dataset.id);
    }
  });

  svg.addEventListener("pointercancel", () => {
    drag = null;
    svg.classList.remove("dragging");
  });

  svg.addEventListener("wheel", (event) => {
    if ($("map-wrap").hidden) return;
    event.preventDefault();
    zoomMapAt(event.clientX, event.clientY, Math.exp(-event.deltaY * 0.0013));
  }, { passive: false });

  svg.addEventListener("dblclick", (event) => {
    event.preventDefault();
    zoomMapAt(event.clientX, event.clientY, 1.5);
  });

  svg.addEventListener("pointerover", (event) => {
    const pin = event.target.closest(".map-pin");
    if (!pin) return;
    const listing = mapListings.find((item) => item.id === pin.dataset.id);
    if (!listing) return;
    showTooltip("<b>" + escapeHtml(listing.title) + "</b><span>" + formatNumber(listing.area) + " м² · " + listing.seats + " мест · " + formatNumber(listing.price) + " ₽/мес</span>", event.clientX, event.clientY);
    const row = document.querySelector('.map-row[data-hover-id="' + listing.id + '"]');
    if (row) row.classList.add("active");
  });

  svg.addEventListener("pointerout", (event) => {
    const pin = event.target.closest(".map-pin");
    if (!pin) return;
    hideTooltip();
    const row = document.querySelector('.map-row[data-hover-id="' + pin.dataset.id + '"]');
    if (row) row.classList.remove("active");
  });

  const list = $("map-list");
  list.addEventListener("pointerover", (event) => {
    const row = event.target.closest(".map-row[data-hover-id]");
    if (!row) return;
    const pin = svg.querySelector('.map-pin[data-id="' + row.dataset.hoverId + '"]');
    if (pin) pin.classList.add("active");
  });
  list.addEventListener("pointerout", (event) => {
    const row = event.target.closest(".map-row[data-hover-id]");
    if (!row) return;
    const pin = svg.querySelector('.map-pin[data-id="' + row.dataset.hoverId + '"]');
    if (pin) pin.classList.remove("active");
  });
}