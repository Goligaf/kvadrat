const STORAGE_KEY = "kvadrat-app-v1";
const PRICE_LIMIT = 800000;
const AREA_LIMIT = 600;

const DEFAULT_FILTERS = {
  query: "",
  type: "all",
  district: "all",
  classes: [],
  priceMin: 0,
  priceMax: PRICE_LIMIT,
  areaMin: 0,
  areaMax: AREA_LIMIT,
  seats: 0,
  amenities: [],
  newOnly: false,
  favoritesOnly: false
};

const state = {
  filters: Object.assign({}, DEFAULT_FILTERS, { classes: [], amenities: [] }),
  sort: "recommended",
  view: "grid",
  shown: 9
};

let savedData = {};
let listings = [];
let favorites = new Set();
let compareSet = new Set();
let requests = [];
let savedViews = [];
let profile = null;
let drawerMode = null;
let drawerListingId = null;
let editingId = null;
let draftSeed = 137;
let draftAmenities = new Set();
let planMode = "plan";
let activeLayer = null;
let lastFocus = null;
let currentSection = null;

const requestTimers = new Map();
const persist = debounce(() => storage.write(STORAGE_KEY, savedData), 150);

function rateOf(listing) {
  return Math.round(listing.price / listing.area);
}

function utilsOf(listing) {
  return listing.utilsIncluded ? 0 : Math.round(listing.area * 110);
}

function depositOf(listing) {
  return listing.price * (listing.type === "floor" ? 2 : 1);
}

function availableDate(listing) {
  return addDays(listing.availableInDays);
}

function filterListings() {
  const f = state.filters;
  const query = f.query.trim().toLowerCase();
  let result = listings.filter((listing) => {
    if (query) {
      const haystack = (listing.title + " " + listing.address + " " + DISTRICTS[listing.district].name + " " + listing.metro.name).toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    if (f.type !== "all" && listing.type !== f.type) return false;
    if (f.district !== "all" && listing.district !== f.district) return false;
    if (f.classes.length && !f.classes.includes(listing.cls)) return false;
    if (listing.price < f.priceMin) return false;
    if (f.priceMax < PRICE_LIMIT && listing.price > f.priceMax) return false;
    if (listing.area < f.areaMin) return false;
    if (f.areaMax < AREA_LIMIT && listing.area > f.areaMax) return false;
    if (f.seats > 0 && listing.seats < f.seats) return false;
    if (f.amenities.length && !f.amenities.every((key) => listing.amenities.includes(key))) return false;
    if (f.newOnly && !(listing.tags.includes("new") || listing.mine)) return false;
    if (f.favoritesOnly && !favorites.has(listing.id)) return false;
    return true;
  });

  const score = (listing) =>
    (listing.tags.includes("hot") ? 1.5 : 0) +
    (listing.oldPrice ? 0.6 : 0) +
    (listing.tags.includes("new") ? 0.4 : 0) +
    (listing.rating || 4);

  switch (state.sort) {
    case "price-asc": result.sort((a, b) => a.price - b.price); break;
    case "price-desc": result.sort((a, b) => b.price - a.price); break;
    case "area-desc": result.sort((a, b) => b.area - a.area); break;
    case "rating-desc": result.sort((a, b) => (b.rating || 0) - (a.rating || 0)); break;
    case "newest": result.sort((a, b) => b.createdAt - a.createdAt); break;
    default: result.sort((a, b) => score(b) - score(a));
  }
  return result;
}

function activeFilterCount() {
  const f = state.filters;
  let count = 0;
  if (f.query.trim()) count++;
  if (f.type !== "all") count++;
  if (f.district !== "all") count++;
  count += f.classes.length;
  if (f.priceMin > 0 || f.priceMax < PRICE_LIMIT) count++;
  if (f.areaMin > 0 || f.areaMax < AREA_LIMIT) count++;
  if (f.seats > 0) count++;
  count += f.amenities.length;
  if (f.newOnly) count++;
  if (f.favoritesOnly) count++;
  return count;
}

function filterSnapshot() {
  const f = state.filters;
  const snapshot = {};
  if (f.query.trim()) snapshot.query = f.query;
  if (f.type !== "all") snapshot.type = f.type;
  if (f.district !== "all") snapshot.district = f.district;
  if (f.classes.length) snapshot.classes = f.classes.slice();
  if (f.priceMin > 0) snapshot.priceMin = f.priceMin;
  if (f.priceMax < PRICE_LIMIT) snapshot.priceMax = f.priceMax;
  if (f.areaMin > 0) snapshot.areaMin = f.areaMin;
  if (f.areaMax < AREA_LIMIT) snapshot.areaMax = f.areaMax;
  if (f.seats > 0) snapshot.seats = f.seats;
  if (f.amenities.length) snapshot.amenities = f.amenities.slice();
  if (f.newOnly) snapshot.newOnly = true;
  if (f.favoritesOnly) snapshot.favoritesOnly = true;
  return snapshot;
}

function tagsHtml(listing) {
  let html = '<span class="tag">Класс ' + listing.cls + "</span>";
  if (listing.mine) html += '<span class="tag tag-outline">Ваш объект</span>';
  if (listing.tags.includes("hot")) html += '<span class="tag tag-dark">Популярное</span>';
  if (listing.oldPrice) html += '<span class="tag">−' + Math.round((1 - listing.price / listing.oldPrice) * 100) + "%</span>";
  if (listing.tags.includes("new") && !listing.mine) html += '<span class="tag tag-outline">Новый</span>';
  return html;
}

function metroHtml(listing) {
  return '<span class="metro"><i class="metro-dot"></i>м. ' + escapeHtml(listing.metro.name) +
    '<span class="metro-walk">' + icon("walk", 12) + listing.metro.walk + " мин</span></span>";
}

function priceHtml(listing) {
  return '<div class="price"><b>' + formatNumber(listing.price) + "</b><span> ₽/мес</span>" +
    (listing.oldPrice ? "<s>" + formatNumber(listing.oldPrice) + "</s>" : "") +
    "<small>" + formatNumber(rateOf(listing)) + " ₽/м²·мес</small></div>";
}

function ratingHtml(listing) {
  if (!listing.rating) return '<span class="tag tag-outline">Новый</span>';
  return '<span class="rating">' + icon("star", 14) + listing.rating.toFixed(1) + " <small>(" + listing.reviews + ")</small></span>";
}

function favoriteButtonHtml(listing) {
  const active = favorites.has(listing.id);
  return '<button class="favorite-button' + (active ? " active" : "") + '" data-action="favorite" data-id="' + listing.id +
    '" aria-label="Избранное" aria-pressed="' + active + '">' + icon("heart", 16) + "</button>";
}

function comparePillHtml(listing) {
  const active = compareSet.has(listing.id);
  return '<button class="compare-pill' + (active ? " active" : "") + '" data-action="compare-toggle" data-id="' + listing.id + '">' +
    icon(active ? "check" : "swap", 12) + (active ? "В сравнении" : "Сравнить") + "</button>";
}

function cardHtml(listing) {
  const mineActions = listing.mine
    ? '<button class="mini-action" data-action="edit" data-id="' + listing.id + '" aria-label="Редактировать">' + icon("edit", 14) + "</button>" +
      '<button class="mini-action" data-action="remove" data-id="' + listing.id + '" aria-label="Удалить">' + icon("trash", 14) + "</button>"
    : "";
  return '<article class="listing-card" data-action="open" data-id="' + listing.id + '" tabindex="0" role="button" aria-label="' + escapeHtml(listing.title) + '">' +
    '<div class="plan-thumb">' + renderPlan(listing, "thumb") +
    '<div class="tags">' + tagsHtml(listing) + "</div>" +
    '<div class="plan-actions">' + favoriteButtonHtml(listing) + mineActions + "</div>" +
    comparePillHtml(listing) + "</div>" +
    '<div class="card-body"><h3 class="card-title">' + escapeHtml(listing.title) + "</h3>" +
    '<span class="card-address">' + icon("pin", 13) + escapeHtml(listing.address) + " · " + DISTRICTS[listing.district].name + "</span>" +
    metroHtml(listing) +
    '<div class="specs"><span class="spec">' + icon("ruler", 12) + formatNumber(listing.area) + " м²</span>" +
    '<span class="spec">' + icon("users", 12) + listing.seats + " мест</span>" +
    '<span class="spec">' + icon("layers", 12) + listing.floor + "/" + listing.floors + " эт.</span></div>" +
    '<div class="price-row">' + priceHtml(listing) + ratingHtml(listing) + "</div>" +
    '<div class="card-actions"><button class="btn btn-primary" data-action="open" data-id="' + listing.id + '">Подробнее</button>' +
    '<button class="btn btn-secondary" data-action="request" data-id="' + listing.id + '">' + icon("calendar", 14) + "Заявка</button></div>" +
    "</div></article>";
}

function rowHtml(listing) {
  return '<article class="listing-row" data-action="open" data-id="' + listing.id + '" tabindex="0" role="button" aria-label="' + escapeHtml(listing.title) + '">' +
    '<div class="row-plan">' + renderPlan(listing, "thumb") + "</div>" +
    '<div class="row-main"><h3 class="card-title">' + escapeHtml(listing.title) + "</h3>" +
    '<span class="card-address">' + icon("pin", 13) + escapeHtml(listing.address) + " · " + DISTRICTS[listing.district].name + "</span>" +
    '<div class="row-specs">' + metroHtml(listing) +
    '<span class="spec">' + icon("ruler", 12) + formatNumber(listing.area) + " м²</span>" +
    '<span class="spec">' + icon("users", 12) + listing.seats + "</span>" +
    '<span class="tag">Класс ' + listing.cls + "</span>" +
    (listing.tags.includes("hot") ? '<span class="tag tag-dark">Популярное</span>' : "") +
    (listing.mine ? '<span class="tag tag-outline">Ваш объект</span>' : "") + "</div></div>" +
    '<div class="row-price">' + priceHtml(listing) + ratingHtml(listing) + "</div>" +
    '<div class="row-actions"><button class="btn btn-primary btn-small" data-action="open" data-id="' + listing.id + '">Подробнее</button>' +
    '<button class="btn btn-secondary btn-small" data-action="request" data-id="' + listing.id + '">Заявка</button>' +
    '<div class="row-fav">' + favoriteButtonHtml(listing) +
    '<button class="favorite-button' + (compareSet.has(listing.id) ? " active" : "") + '" data-action="compare-toggle" data-id="' + listing.id + '" aria-label="Сравнить">' + icon("swap", 15) + "</button></div></div>" +
    "</article>";
}

function renderCatalog() {
  const list = filterListings();
  const count = list.length;
  $("results-count").textContent = count + " " + plural(count, ["объект", "объекта", "объектов"]);
  const active = activeFilterCount();
  $("reset-filters-link").hidden = active === 0;
  $("filters-count").hidden = active === 0;
  $("filters-count").textContent = active;
  $("favorites-filter").classList.toggle("active", state.filters.favoritesOnly);
  $("favorites-filter-count").textContent = favorites.size;
  $("apply-filters-button").textContent = "Показать " + count + " " + plural(count, ["объект", "объекта", "объектов"]);
  document.querySelectorAll(".view-switch [data-view]").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === state.view);
  });
  $("grid-view").hidden = state.view !== "grid";
  $("list-view").hidden = state.view !== "list";
  $("map-wrap").hidden = state.view !== "map";

  const isEmpty = count === 0;
  $("empty-state").hidden = !isEmpty;
  if (isEmpty) {
    const noFavorites = state.filters.favoritesOnly && favorites.size === 0;
    $("empty-title").textContent = noFavorites ? "В избранном пока пусто" : "Ничего не найдено";
    $("empty-text").textContent = noFavorites
      ? "Отмечайте понравившиеся объекты сердечком — они соберутся здесь."
      : "Попробуйте изменить фильтры: расширьте бюджет, площадь или район.";
  }

  if (state.view === "grid") {
    $("grid-view").innerHTML = list.slice(0, state.shown).map(cardHtml).join("");
  } else if (state.view === "list") {
    $("list-view").innerHTML = list.slice(0, state.shown).map(rowHtml).join("");
  } else {
    renderMap(list);
  }

  const rest = count - state.shown;
  $("load-more").hidden = !(state.view !== "map" && rest > 0);
  if (rest > 0) $("load-more").textContent = "Показать ещё " + Math.min(9, rest) + " из " + rest;
  updateNav();
}

function renderStats() {
  const count = listings.length;
  const average = count ? Math.round(listings.reduce((sum, listing) => sum + rateOf(listing), 0) / count) : 0;
  $("stat-objects").textContent = formatNumber(count);
  $("stat-districts").textContent = Object.keys(DISTRICTS).length;
  $("stat-rate").textContent = formatNumber(average);
  $("catalog-subtitle").textContent = count + " " + plural(count, ["объект", "объекта", "объектов"]) + " с подтверждёнными планировками. Ставки указаны без НДС.";
}

function renderBadges() {
  const favCount = $("favorites-count");
  favCount.textContent = favorites.size;
  favCount.classList.toggle("zero", favorites.size === 0);
  const activeRequests = requests.filter((request) => request.status !== "cancelled").length;
  const reqCount = $("requests-count");
  reqCount.textContent = activeRequests;
  reqCount.classList.toggle("zero", activeRequests === 0);
  $("favorites-filter-count").textContent = favorites.size;
}

function renderSavedViews() {
  $("saved-views").innerHTML = savedViews.map((view, index) =>
    '<button class="chip saved-chip" data-action="apply-saved-view" data-index="' + index + '">' + escapeHtml(view.name) +
    '<i class="remove" data-action="delete-saved-view" data-index="' + index + '" title="Удалить подборку">×</i></button>'
  ).join("");
}

function renderTray() {
  const count = compareSet.size;
  $("compare-tray").classList.toggle("show", count > 0);
  $("tray-count").textContent = count;
  $("tray-open").disabled = count < 2;
  $("tray-open").title = count < 2 ? "Добавьте минимум два объекта" : "Открыть таблицу сравнения";
  $("tray-items").innerHTML = Array.from(compareSet).map((id) => {
    const listing = listings.find((item) => item.id === id);
    return listing ? "<span>" + renderPlan(listing, "thumb") + "</span>" : "";
  }).join("");
}

function requestForListing(id) {
  return requests.find((request) => request.listingId === id && request.status !== "cancelled");
}

function openListing(id, options) {
  const opts = options || {};
  const listing = listings.find((item) => item.id === id);
  if (!listing) {
    showToast("Объект не найден: возможно, он снят с публикации.", "warn");
    return;
  }
  listing.views++;
  drawerMode = "listing";
  drawerListingId = id;
  planMode = "plan";
  renderListingDetails(listing, opts);
  openLayer($("drawer"));
  try { history.replaceState(null, "", "#o-" + id); } catch (error) {}
  if (opts.focusForm) {
    setTimeout(() => {
      const field = $("request-name");
      if (field) {
        field.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
        field.focus({ preventScroll: true });
      }
    }, 400);
  }
}

function renderListingDetails(listing, options) {
  const opts = options || {};
  const keepScroll = opts.keepScroll ? $("drawer-scroll").scrollTop : 0;
  const isFavorite = favorites.has(listing.id);
  const existingRequest = requestForListing(listing.id);
  const utils = utilsOf(listing);
  const deposit = depositOf(listing);

  const amenitiesHtml = Object.keys(AMENITIES).map((key) => {
    const has = listing.amenities.includes(key);
    return '<div class="amenity-item' + (has ? "" : " missing") + '">' + icon(has ? "check" : "minus", 14) + AMENITIES[key].label + "</div>";
  }).join("");

  const similar = listings
    .filter((item) => item.id !== listing.id && (item.district === listing.district || item.type === listing.type))
    .sort((a, b) => Math.abs(a.price - listing.price) - Math.abs(b.price - listing.price))
    .slice(0, 3);

  const initials = listing.landlord.split(/\s+/).map((word) => word[0]).slice(0, 2).join("").toUpperCase();

  let actionBlock;
  if (listing.mine) {
    actionBlock = '<div class="mine-panel"><span class="mine-stats"><span>' + icon("eye", 14) + " " + listing.views + " просмотров</span></span>" +
      '<button class="btn btn-secondary btn-small" data-action="edit" data-id="' + listing.id + '">' + icon("edit", 13) + "Редактировать</button>" +
      '<button class="btn btn-outline btn-small" data-action="remove" data-id="' + listing.id + '">' + icon("trash", 13) + "Снять с публикации</button></div>";
  } else if (existingRequest) {
    const statusText = {
      sent: ["Заявка отправлена", "Арендодатель скоро подтвердит просмотр"],
      view: ["Просмотр назначен", formatDate(new Date(existingRequest.date + "T12:00")) + " в " + existingRequest.time],
      confirmed: ["Просмотр подтверждён", formatDate(new Date(existingRequest.date + "T12:00")) + " в " + existingRequest.time]
    }[existingRequest.status];
    actionBlock = '<div class="request-banner">' + icon("check", 20) +
      "<div><b>" + statusText[0] + "</b><span>" + statusText[1] + "</span></div>" +
      '<button class="btn btn-secondary btn-small" data-action="open-requests">К моим заявкам</button></div>';
  } else {
    const minDate = toISODate(addDays(1));
    const defaultDate = toISODate(addDays(2));
    const times = ["10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00"];
    actionBlock = '<div class="request-panel"><h4>Заявка на просмотр</h4>' +
      "<p>Бесплатно и без обязательств. Арендодатель ответит в течение двух часов.</p>" +
      '<form id="request-form" data-id="' + listing.id + '" novalidate><div class="request-grid">' +
      '<div><input class="input" id="request-name" placeholder="Ваше имя" value="' + escapeHtml(profile ? profile.name : "") + '" autocomplete="name"><span class="error-message" data-error-for="request-name"></span></div>' +
      '<div><input class="input" id="request-phone" placeholder="+7 (___) ___-__-__" inputmode="tel" value="' + escapeHtml(profile ? profile.phone : "") + '" autocomplete="tel"><span class="error-message" data-error-for="request-phone"></span></div>' +
      '<div><input class="input" id="request-date" type="date" min="' + minDate + '" value="' + defaultDate + '"><span class="error-message" data-error-for="request-date"></span></div>' +
      '<div><select class="input" id="request-time">' + times.map((time) => "<option" + (time === "11:00" ? " selected" : "") + ">" + time + "</option>").join("") + "</select></div>" +
      '<div class="full"><textarea class="input" id="request-note" placeholder="Комментарий: размер команды, что важно при осмотре"></textarea></div>' +
      '</div><button class="btn btn-primary btn-block" type="submit">Отправить заявку</button>' +
      '<div class="request-note">Отправляя заявку, вы соглашаетесь на обработку контактных данных</div></form></div>';
  }

  $("drawer-body").innerHTML =
    '<div class="detail-tags">' + tagsHtml(listing) + "</div>" +
    '<h3 class="detail-title">' + escapeHtml(listing.title) + "</h3>" +
    '<div class="detail-address"><span class="card-address">' + icon("pin", 14) + escapeHtml(listing.address) + " · " + DISTRICTS[listing.district].name + "</span>" + metroHtml(listing) + "</div>" +
    '<div class="detail-actions">' + ratingHtml(listing) +
    '<button class="icon-button' + (isFavorite ? " active" : "") + '" data-action="favorite" data-id="' + listing.id + '" aria-label="Избранное">' + icon("heart", 16) + "</button>" +
    '<button class="icon-button" data-action="share" data-id="' + listing.id + '" aria-label="Скопировать ссылку">' + icon("share", 15) + "</button>" +
    '<button class="icon-button' + (compareSet.has(listing.id) ? " active" : "") + '" data-action="compare-toggle" data-id="' + listing.id + '" aria-label="Сравнить">' + icon("swap", 15) + "</button></div>" +
    '<div class="plan-panel"><div class="plan-toolbar"><div class="view-switch">' +
    '<button data-action="set-plan-mode" data-mode="plan" class="' + (planMode === "plan" ? "active" : "") + '" style="width:auto;padding:0 14px;font:600 12px var(--font)">План</button>' +
    '<button data-action="set-plan-mode" data-mode="iso" class="' + (planMode === "iso" ? "active" : "") + '" style="width:auto;padding:0 14px;font:600 12px var(--font)">Объём</button></div>' +
    '<button class="btn btn-secondary btn-small" data-action="download-plan">' + icon("download", 13) + "Скачать SVG</button></div>" +
    '<div id="plan-container">' + (planMode === "iso" ? renderIsometric(listing) : renderPlan(listing, "full")) + "</div></div>" +
    '<div class="plan-hint">Наведите на помещение, чтобы увидеть его название и площадь</div>' +
    '<div class="specs-grid">' +
    '<div class="spec-box"><span>Площадь</span><b>' + formatNumber(listing.area) + " м²</b></div>" +
    '<div class="spec-box"><span>Рабочих мест</span><b>' + listing.seats + "</b></div>" +
    '<div class="spec-box"><span>Этаж</span><b>' + listing.floor + " / " + listing.floors + "</b></div>" +
    '<div class="spec-box"><span>Класс</span><b>' + listing.cls + "</b></div>" +
    '<div class="spec-box"><span>Доступен с</span><b>' + formatDate(availableDate(listing)) + "</b></div>" +
    '<div class="spec-box"><span>Депозит</span><b>' + formatNumber(deposit) + " ₽</b></div></div>" +
    '<div class="detail-section"><h4>Об объекте</h4><p class="detail-description">' + escapeHtml(listing.description) + "</p></div>" +
    '<div class="detail-section"><h4>Удобства</h4><div class="amenities-grid">' + amenitiesHtml + "</div></div>" +
    '<div class="detail-section"><h4>Смета, ₽/мес</h4><div class="price-summary">' +
    '<div class="summary-row"><span>Аренда (' + formatNumber(rateOf(listing)) + " ₽/м²)</span><b>" + formatNumber(listing.price) + "</b></div>" +
    '<div class="summary-row"><span>Эксплуатационные расходы</span><b>' + (utils ? formatNumber(utils) : "включены") + "</b></div>" +
    '<div class="summary-row"><span>Комиссия платформы</span><b>0 ₽</b></div>' +
    '<div class="summary-row total"><span>Итого в месяц</span><b>' + formatNumber(listing.price + utils) + " ₽</b></div>" +
    '<div class="summary-note">Депозит ' + formatNumber(deposit) + " ₽ возвращается при выезде. Ставка зафиксирована на 12 месяцев.</div></div></div>" +
    '<div class="detail-section"><h4>Арендодатель</h4><div class="landlord-card"><span class="landlord-avatar">' + escapeHtml(initials) + "</span>" +
    '<div class="landlord-info"><b>' + escapeHtml(listing.landlord) + "</b><span>на платформе с 2023 · " + listing.reviews + " " + plural(listing.reviews, ["отзыв", "отзыва", "отзывов"]) + "</span></div>" +
    (listing.verified ? '<span class="verified-badge">' + icon("shield", 13) + "проверен</span>" : "") + "</div></div>" +
    '<div class="detail-section">' + actionBlock + "</div>" +
    (similar.length
      ? '<div class="detail-section"><h4>Похожие объекты</h4><div class="similar-grid">' + similar.map((item) =>
          '<div class="similar-card" data-action="open" data-id="' + item.id + '" tabindex="0" role="button">' + renderPlan(item, "thumb") +
          '<div class="similar-card-body"><b>' + escapeHtml(item.title) + "</b><span>" + formatNumber(item.price) + " ₽/мес</span></div></div>"
        ).join("") + "</div></div>"
      : "");

  $("drawer-scroll").scrollTop = keepScroll;
}

const REQUEST_STATUS = {
  sent: { label: "Отправлена", className: "", step: 0 },
  view: { label: "Просмотр назначен", className: "status-view", step: 1 },
  confirmed: { label: "Подтверждена", className: "status-confirmed", step: 2 }
};

function openRequests() {
  drawerMode = "requests";
  drawerListingId = null;
  renderRequests();
  openLayer($("drawer"));
}

function renderRequests() {
  const keepScroll = $("drawer-scroll").scrollTop;
  const steps = ["Отправлена", "Просмотр", "Подтверждена"];
  let html = '<div class="requests-header"><h3>Мои заявки</h3><p>' +
    (profile ? "Контакт: " + escapeHtml(profile.name) + " · " + escapeHtml(profile.phone) : "Заявки на просмотр объектов") + "</p></div>";

  if (!requests.length) {
    html += '<div class="empty"><h3>Пока нет заявок</h3><p>Откройте любой объект и оставьте заявку на просмотр — она появится здесь.</p>' +
      '<button class="btn btn-primary" data-action="close-layer">Перейти в каталог</button></div>';
  } else {
    html += requests.map((request) => {
      const status = REQUEST_STATUS[request.status];
      const listing = listings.find((item) => item.id === request.listingId);
      const planSource = listing || Object.assign({}, request.snapshot, { id: request.listingId });
      const openAction = listing ? "open" : "noop";
      const timeline = steps.map((label, index) =>
        '<span class="timeline-step' + (index <= status.step ? " done" : "") + (index === status.step ? " current" : "") + '"><i></i>' + label + "</span>" +
        (index < 2 ? '<span class="timeline-line' + (index < status.step ? " done" : "") + '"></span>' : "")
      ).join("");
      let actions;
      if (request.status === "sent") {
        actions = '<span class="waiting"><span class="spinner"></span>Ожидаем ответа арендодателя</span>' +
          '<button class="btn btn-outline btn-small" data-action="request-cancel" data-id="' + request.id + '">Отменить</button>';
      } else if (request.status === "view") {
        actions = '<button class="btn btn-primary btn-small" data-action="request-confirm" data-id="' + request.id + '">' + icon("check", 13) + "Подтвердить просмотр</button>" +
          '<button class="btn btn-outline btn-small" data-action="request-cancel" data-id="' + request.id + '">Отменить</button>';
      } else {
        actions = '<span class="waiting">' + icon("check", 13) + "Просмотр подтверждён: " + formatDate(new Date(request.date + "T12:00")) + ", " + request.time + "</span>" +
          '<button class="btn btn-secondary btn-small" data-action="request-cancel" data-id="' + request.id + '">Отменить</button>';
      }
      return '<div class="request-card"><div class="request-top">' +
        '<span class="request-plan" data-action="' + openAction + '" data-id="' + request.listingId + '">' + renderPlan(planSource, "thumb") + "</span>" +
        '<div class="request-title"><b data-action="' + openAction + '" data-id="' + request.listingId + '">' + escapeHtml(request.snapshot.title) + "</b>" +
        "<span>" + escapeHtml(request.snapshot.address) + (listing ? "" : " · объект снят с публикации") + "</span></div>" +
        '<span class="status ' + status.className + '">' + status.label + "</span></div>" +
        '<div class="request-meta"><span>' + icon("calendar", 13) + formatDate(new Date(request.date + "T12:00")) + "</span>" +
        "<span>" + icon("clock", 13) + request.time + "</span>" +
        "<span>" + icon("phone", 13) + escapeHtml(request.phone) + "</span></div>" +
        '<div class="timeline">' + timeline + "</div>" +
        '<div class="request-actions">' + actions + "</div></div>";
    }).join("");
  }

  $("drawer-body").innerHTML = html;
  $("drawer-scroll").scrollTop = keepScroll;
}

function scheduleRequest(id) {
  clearTimeout(requestTimers.get(id));
  const timer = setTimeout(() => {
    const request = requests.find((item) => item.id === id);
    if (!request || request.status !== "sent") return;
    request.status = "view";
    persist();
    renderBadges();
    showToast("«" + request.snapshot.title + "»: просмотр подтверждён на " + formatDate(new Date(request.date + "T12:00")) + " в " + request.time + ".", "ok", { label: "Открыть заявки", fn: openRequests });
    if (activeLayer === $("drawer")) {
      if (drawerMode === "requests") renderRequests();
      else if (drawerMode === "listing" && drawerListingId === request.listingId) {
        const listing = listings.find((item) => item.id === request.listingId);
        if (listing) renderListingDetails(listing, { keepScroll: true });
      }
    }
  }, 7000 + Math.random() * 5000);
  requestTimers.set(id, timer);
}

function openCreateModal(editId) {
  editingId = editId || null;
  const listing = editId ? listings.find((item) => item.id === editId) : null;
  draftSeed = listing ? listing.seed : 100 + Math.floor(Math.random() * 900);
  draftAmenities = new Set(listing ? listing.amenities : ["furniture", "ac"]);

  const districtOptions = Object.keys(DISTRICTS).map((key) =>
    '<option value="' + key + '"' + (listing && listing.district === key ? " selected" : "") + ">" + DISTRICTS[key].name + "</option>"
  ).join("");
  const typeOptions = Object.keys(OFFICE_TYPES).map((key) =>
    '<option value="' + key + '"' + (listing && listing.type === key ? " selected" : "") + ">" + OFFICE_TYPES[key].label + "</option>"
  ).join("");
  const classOptions = ["A", "B+", "B", "C"].map((cls) =>
    "<option" + (listing && listing.cls === cls ? " selected" : !listing && cls === "B+" ? " selected" : "") + ">" + cls + "</option>"
  ).join("");
  const amenityChips = Object.keys(AMENITIES).map((key) =>
    '<button type="button" class="chip' + (draftAmenities.has(key) ? " active" : "") + '" data-action="toggle-create-amenity" data-amenity="' + key + '">' +
    icon(AMENITIES[key].icon, 12) + AMENITIES[key].label + "</button>"
  ).join("");

  $("modal-box").classList.remove("wide");
  $("modal-body").innerHTML =
    '<div class="modal-header"><h3>' + (listing ? "Редактирование объекта" : "Новый объект") + '</h3>' +
    '<button class="close-button" data-action="close-layer" aria-label="Закрыть">' + icon("close", 16) + "</button></div>" +
    '<div class="modal-body"><form id="create-form" novalidate><div class="create-grid">' +
    '<div class="create-form">' +
    '<div class="field"><label>Название объекта *</label><input class="input" id="create-title" placeholder="БЦ «Пример» — open space" value="' + escapeHtml(listing ? listing.title : "") + '" maxlength="60"><span class="error-message" data-error-for="create-title"></span></div>' +
    '<div class="create-row"><div class="field"><label>Тип</label><select class="input" id="create-type">' + typeOptions + "</select></div>" +
    '<div class="field"><label>Класс</label><select class="input" id="create-class">' + classOptions + "</select></div></div>" +
    '<div class="create-row"><div class="field"><label>Район</label><select class="input" id="create-district">' + districtOptions + "</select></div>" +
    '<div class="field"><label>Метро, мин пешком</label><input class="input" id="create-walk" type="number" min="1" max="40" value="' + (listing ? listing.metro.walk : 7) + '"></div></div>' +
    '<div class="field"><label>Адрес *</label><input class="input" id="create-address" placeholder="ул. Ленина, 1" value="' + escapeHtml(listing ? listing.address : "") + '" maxlength="70"><span class="error-message" data-error-for="create-address"></span></div>' +
    '<div class="create-row-3"><div class="field"><label>Площадь, м² *</label><input class="input" id="create-area" type="number" min="8" max="2000" value="' + (listing ? listing.area : 86) + '"><span class="error-message" data-error-for="create-area"></span></div>' +
    '<div class="field"><label>Мест *</label><input class="input" id="create-seats" type="number" min="1" max="300" value="' + (listing ? listing.seats : 20) + '"><span class="error-message" data-error-for="create-seats"></span></div>' +
    '<div class="field"><label>Этаж / всего</label><div style="display:flex;gap:6px"><input class="input" id="create-floor" type="number" min="1" max="99" value="' + (listing ? listing.floor : 4) + '" aria-label="Этаж"><input class="input" id="create-floors" type="number" min="1" max="99" value="' + (listing ? listing.floors : 9) + '" aria-label="Всего этажей"></div></div></div>' +
    '<div class="create-row"><div class="field"><label>Ставка, ₽/мес *</label><input class="input" id="create-price" type="number" min="5000" step="1000" value="' + (listing ? listing.price : 150000) + '"><span class="error-message" data-error-for="create-price"></span></div>' +
    '<div class="field" style="display:flex;align-items:flex-end;padding-bottom:10px"><label class="switch"><input type="checkbox" id="create-utils"' + (listing && listing.utilsIncluded ? " checked" : "") + '><span class="switch-track"></span>Эксплуатация включена</label></div></div>' +
    '<div class="field"><label>Удобства</label><div class="create-amenities">' + amenityChips + "</div></div>" +
    '<div class="field"><label>Описание</label><textarea class="input" id="create-description" placeholder="Освещение, вид, ремонт, особенности доступа" maxlength="400">' + escapeHtml(listing ? listing.description : "") + "</textarea></div>" +
    '<div class="create-actions"><button type="button" class="btn btn-secondary" data-action="close-layer">Отмена</button>' +
    '<button type="submit" class="btn btn-primary">' + (listing ? "Сохранить изменения" : "Опубликовать объект") + "</button></div>" +
    "</div>" +
    '<div class="create-preview"><span class="field-label">Планировка</span>' +
    '<div class="create-plan" id="create-plan"></div>' +
    '<div class="create-stats" id="create-stats"></div>' +
    '<button type="button" class="btn btn-secondary btn-small btn-block" data-action="reroll-plan">' + icon("refresh", 13) + "Другая планировка</button>" +
    '<div class="request-note" style="margin-top:10px">План строится по площади, типу и числу мест. Меняйте параметры и смотрите результат.</div>' +
    "</div></div></form></div>";

  openLayer($("modal-root"));
  updateCreatePreview();
  setTimeout(() => {
    const field = $("create-title");
    if (field) field.focus();
  }, 400);
}

function draftListing() {
  const area = clamp(Number($("create-area") && $("create-area").value) || 86, 8, 2000);
  const seats = clamp(Number($("create-seats") && $("create-seats").value) || 10, 1, 300);
  return {
    id: "draft",
    seed: draftSeed,
    type: ($("create-type") && $("create-type").value) || "open",
    area,
    seats,
    title: "Черновик"
  };
}

function updateCreatePreview() {
  const container = $("create-plan");
  if (!container) return;
  const draft = draftListing();
  container.innerHTML = renderPlan(draft, "full");
  const price = Number($("create-price") && $("create-price").value) || 0;
  const rate = price ? Math.round(price / draft.area) : 0;
  const maxSeats = Math.max(1, Math.floor(draft.area / 4));
  $("create-stats").innerHTML =
    '<span class="create-stat">' + (rate ? formatNumber(rate) + " ₽/м²·мес" : "— ₽/м²") + "</span>" +
    '<span class="create-stat">' + draft.area + " м² · " + draft.seats + " мест</span>" +
    (draft.seats > maxSeats ? '<span class="create-stat warning">' + icon("warning", 12) + "Рекомендуется не более " + maxSeats + " мест</span>" : "");
}

const updateCreatePreviewDebounced = debounce(updateCreatePreview, 140);

function setFieldError(id, message) {
  const input = $(id);
  const span = document.querySelector('[data-error-for="' + id + '"]');
  if (input) input.classList.toggle("error", Boolean(message));
  if (span) span.textContent = message || "";
  return !message;
}

function submitCreateForm() {
  const title = $("create-title").value.trim();
  const address = $("create-address").value.trim();
  const area = Number($("create-area").value);
  const seats = Number($("create-seats").value);
  const price = Number($("create-price").value);
  let valid = true;
  let firstInvalid = null;

  function check(id, condition, message) {
    const ok = setFieldError(id, condition ? "" : message);
    if (!ok) {
      valid = false;
      firstInvalid = firstInvalid || id;
    }
  }

  check("create-title", title.length >= 4, "Минимум 4 символа");
  check("create-address", address.length >= 6, "Укажите улицу и дом");
  check("create-area", area >= 8 && area <= 2000, "От 8 до 2000 м²");
  check("create-seats", seats >= 1 && seats <= 300, "От 1 до 300");
  check("create-price", price >= 5000, "От 5 000 ₽/мес");

  if (!valid) {
    $(firstInvalid).focus();
    showToast("Проверьте выделенные поля формы.", "warn");
    return;
  }

  const districtKey = $("create-district").value;
  const district = DISTRICTS[districtKey];
  const random = prng(draftSeed);
  const base = {
    title,
    type: $("create-type").value,
    district: districtKey,
    address,
    area,
    seats,
    floor: clamp(Number($("create-floor").value) || 4, 1, 99),
    floors: clamp(Number($("create-floors").value) || 9, 1, 99),
    cls: $("create-class").value,
    price,
    rating: null,
    reviews: 0,
    tags: ["new"],
    amenities: Array.from(draftAmenities),
    description: $("create-description").value.trim() || "Объект опубликован арендодателем. Детали планировки уточняйте при просмотре.",
    landlord: profile ? profile.name : "Частный арендодатель",
    verified: false,
    availableInDays: 7,
    seed: draftSeed,
    oldPrice: 0,
    metro: { name: district.metro, walk: clamp(Number($("create-walk").value) || 7, 1, 40) },
    utilsIncluded: $("create-utils").checked,
    coords: { x: district.cx + (random() * 48 - 24), y: district.cy + (random() * 40 - 20) },
    mine: true
  };
  base.floors = Math.max(base.floors, base.floor);

  let id;
  if (editingId) {
    const index = listings.findIndex((item) => item.id === editingId);
    if (index > -1) {
      listings[index] = Object.assign({}, listings[index], base);
      id = editingId;
    }
    clearPlanCache(id);
  } else {
    id = "m" + Date.now().toString(36);
    listings.unshift(Object.assign({}, base, { id, views: 0, createdAt: Date.now() }));
  }

  savedData.mine = listings.filter((item) => item.mine);
  persist();
  closeLayer();
  state.filters = Object.assign({}, DEFAULT_FILTERS, { classes: [], amenities: [] });
  state.sort = "newest";
  state.view = "grid";
  state.shown = 9;
  syncFilterUI();
  renderCatalog();
  renderStats();
  renderAnalytics(listings);
  renderBadges();

  const reveal = () => {
    const card = document.querySelector('.listing-card[data-id="' + id + '"]');
    if (card) {
      card.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
      card.classList.add("flash");
      setTimeout(() => card.classList.remove("flash"), 1600);
    }
  };
  showToast(editingId ? "Изменения сохранены." : "Объект опубликован и добавлен в каталог.", "ok", { label: "Показать", fn: reveal });
  setTimeout(reveal, 350);
}

function removeListing(id) {
  const index = listings.findIndex((item) => item.id === id);
  if (index < 0) return;
  const listing = listings[index];
  listings.splice(index, 1);
  favorites.delete(id);
  compareSet.delete(id);
  savedData.mine = listings.filter((item) => item.mine);
  savedData.favorites = Array.from(favorites);
  persist();
  if (activeLayer === $("drawer") && drawerListingId === id) closeLayer();
  renderCatalog();
  renderStats();
  renderAnalytics(listings);
  renderBadges();
  renderTray();
  showToast("«" + listing.title + "» снят с публикации.", "err", {
    label: "Вернуть",
    fn: () => {
      listings.splice(Math.min(index, listings.length), 0, listing);
      savedData.mine = listings.filter((item) => item.mine);
      persist();
      renderCatalog();
      renderStats();
      renderAnalytics(listings);
      renderBadges();
      showToast("Объект восстановлен.", "ok");
    }
  });
}

function openCompareModal() {
  const items = Array.from(compareSet).map((id) => listings.find((item) => item.id === id)).filter(Boolean);
  if (items.length < 2) {
    showToast("Добавьте в сравнение минимум два объекта.", "warn");
    return;
  }

  function bestValue(values, direction) {
    const numbers = values.filter((value) => typeof value === "number" && !isNaN(value));
    if (!numbers.length) return null;
    return direction === "min" ? Math.min.apply(null, numbers) : Math.max.apply(null, numbers);
  }

  const rows = [
    { label: "Цена, ₽/мес", text: (l) => formatNumber(l.price), value: (l) => l.price, direction: "min" },
    { label: "₽/м²·мес", text: (l) => formatNumber(rateOf(l)), value: rateOf, direction: "min" },
    { label: "Площадь", text: (l) => formatNumber(l.area) + " м²", value: (l) => l.area, direction: "max" },
    { label: "Рабочих мест", text: (l) => String(l.seats), value: (l) => l.seats, direction: "max" },
    { label: "Класс", text: (l) => l.cls },
    { label: "Этаж", text: (l) => l.floor + " / " + l.floors },
    { label: "Метро", text: (l) => "м. " + l.metro.name + " · " + l.metro.walk + " мин" },
    { label: "Рейтинг", text: (l) => (l.rating ? l.rating.toFixed(1) : "новый"), value: (l) => l.rating || 0, direction: "max" },
    { label: "Депозит", text: (l) => formatNumber(depositOf(l)) + " ₽", value: depositOf, direction: "min" },
    { label: "Доступен с", text: (l) => formatDate(availableDate(l)) }
  ];

  let table = '<table class="compare-table"><thead><tr><th></th>' + items.map((listing) =>
    '<td><div class="compare-head"><span class="compare-plan">' + renderPlan(listing, "thumb") + "</span>" +
    "<b>" + escapeHtml(listing.title) + "</b><span>" + DISTRICTS[listing.district].name + "</span>" +
    '<div class="compare-head-actions"><button class="btn btn-primary btn-small" data-action="open" data-id="' + listing.id + '">Открыть</button>' +
    '<button class="icon-button compare-remove" data-action="compare-remove" data-id="' + listing.id + '" aria-label="Убрать из сравнения">' + icon("close", 13) + "</button></div></div></td>"
  ).join("") + "</tr></thead><tbody>";

  rows.forEach((row) => {
    const best = row.value ? bestValue(items.map(row.value), row.direction) : null;
    table += "<tr><th>" + row.label + "</th>" + items.map((listing) => {
      const isBest = best !== null && row.value(listing) === best && items.filter((item) => row.value(item) === best).length < items.length;
      return '<td class="' + (isBest ? "best" : "") + '">' + row.text(listing) + (isBest ? icon("check", 12) : "") + "</td>";
    }).join("") + "</tr>";
  });

  Object.keys(AMENITIES).forEach((key) => {
    table += "<tr><th>" + AMENITIES[key].label + "</th>" + items.map((listing) =>
      "<td>" + (listing.amenities.includes(key) ? icon("check", 14) : '<span style="color:var(--text-3)">—</span>') + "</td>"
    ).join("") + "</tr>";
  });
  table += "</tbody></table>";

  $("modal-box").classList.add("wide");
  $("modal-body").innerHTML =
    '<div class="modal-header"><h3>Сравнение объектов · ' + items.length + '</h3>' +
    '<button class="close-button" data-action="close-layer" aria-label="Закрыть">' + icon("close", 16) + "</button></div>" +
    '<div class="modal-body"><div class="compare-scroll">' + table + "</div>" +
    '<div class="analytics-note">Полужирным отмечены лучшие значения в строке</div></div>';
  openLayer($("modal-root"));
}

function showToast(message, kind, action) {
  const root = $("toasts");
  while (root.children.length >= 4) root.firstChild.remove();
  const element = document.createElement("div");
  element.className = "toast toast-" + (kind || "info");
  const iconName = { ok: "check", info: "info", warn: "warning", err: "close" }[kind] || "info";
  element.innerHTML = icon(iconName, 17) +
    '<div class="toast-message">' + escapeHtml(message) +
    (action ? '<button class="toast-action" data-action="toast-action">' + escapeHtml(action.label) + "</button>" : "") +
    '</div><button class="toast-close" data-action="toast-close" aria-label="Закрыть уведомление">' + icon("close", 13) + "</button>";
  root.appendChild(element);
  const timer = setTimeout(() => closeToast(element), 4600);
  element._close = () => {
    clearTimeout(timer);
    element.classList.add("out");
    setTimeout(() => element.remove(), 280);
  };
  if (action) element._action = action.fn;
}

function closeToast(element) {
  if (element && element._close) element._close();
}

const tooltipElement = $("tooltip");
let tooltipVisible = false;

function showTooltip(html, x, y) {
  tooltipElement.innerHTML = html;
  tooltipElement.classList.add("show");
  tooltipVisible = true;
  moveTooltip(x, y);
}

function moveTooltip(x, y) {
  if (!tooltipVisible) return;
  tooltipElement.style.left = clamp(x, 90, window.innerWidth - 90) + "px";
  tooltipElement.style.top = Math.max(y, 60) + "px";
}

function hideTooltip() {
  tooltipElement.classList.remove("show");
  tooltipVisible = false;
}

function openLayer(element) {
  closeMobileMenu();
  if (activeLayer === element) return;
  if (activeLayer) activeLayer.classList.remove("open");
  else lastFocus = document.activeElement;
  activeLayer = element;
  element.classList.add("open");
  $("scrim").classList.add("show");
  document.documentElement.classList.add("lock");
  document.body.classList.add("layered");
  hideTooltip();
}

function closeLayer() {
  if (!activeLayer) return;
  const element = activeLayer;
  activeLayer = null;
  element.classList.remove("open");
  $("scrim").classList.remove("show");
  document.documentElement.classList.remove("lock");
  document.body.classList.remove("layered");
  hideTooltip();
  if (element === $("drawer")) {
    drawerMode = null;
    drawerListingId = null;
    try { history.replaceState(null, "", location.pathname + location.search); } catch (error) {}
  }
  if (lastFocus && lastFocus.focus) {
    try { lastFocus.focus({ preventScroll: true }); } catch (error) {}
  }
}

function closeMobileMenu() {
  $("mobile-menu").classList.remove("open");
}

function buildFilterOptions() {
  $("type-chips").innerHTML = '<button class="chip active" data-action="set-type" data-type="all">Все</button>' +
    Object.keys(OFFICE_TYPES).map((key) => '<button class="chip" data-action="set-type" data-type="' + key + '">' + OFFICE_TYPES[key].label + "</button>").join("");
  $("class-chips").innerHTML = ["A", "B+", "B", "C"].map((cls) =>
    '<button class="chip" data-action="toggle-class" data-class="' + cls + '">' + cls + "</button>"
  ).join("");
  $("amenity-chips").innerHTML = Object.keys(AMENITIES).map((key) =>
    '<button class="chip" data-action="toggle-amenity" data-amenity="' + key + '">' + icon(AMENITIES[key].icon, 12) + AMENITIES[key].label + "</button>"
  ).join("");
  const options = Object.keys(DISTRICTS).map((key) => '<option value="' + key + '">' + DISTRICTS[key].name + "</option>").join("");
  $("district-select").innerHTML = '<option value="all">Все районы</option>' + options;
  $("hero-district").innerHTML = '<option value="all">Все районы</option>' + options;
}

function syncRange(minId, maxId, fillId, minLabelId, maxLabelId, limit, unit) {
  const minInput = $(minId);
  const maxInput = $(maxId);
  let min = Number(minInput.value);
  let max = Number(maxInput.value);
  if (min > max) {
    if (document.activeElement === minInput) {
      max = min;
      maxInput.value = max;
    } else {
      min = max;
      minInput.value = min;
    }
  }
  $(fillId).style.left = (min / limit) * 100 + "%";
  $(fillId).style.right = 100 - (max / limit) * 100 + "%";
  $(minLabelId).textContent = formatNumber(min) + " " + unit;
  $(maxLabelId).textContent = formatNumber(max) + (max >= limit ? "+" : "") + " " + unit;
  minInput.style.zIndex = min > limit / 2 ? 5 : 3;
  maxInput.style.zIndex = 4;
  return [min, max];
}

function syncFilterUI() {
  const f = state.filters;
  $("filter-query").value = f.query;
  document.querySelectorAll("#type-chips .chip").forEach((chip) => chip.classList.toggle("active", chip.dataset.type === f.type));
  $("district-select").value = f.district;
  document.querySelectorAll("#class-chips .chip").forEach((chip) => chip.classList.toggle("active", f.classes.includes(chip.dataset.class)));
  $("price-min").value = f.priceMin;
  $("price-max").value = f.priceMax;
  $("area-min").value = f.areaMin;
  $("area-max").value = f.areaMax;
  syncRange("price-min", "price-max", "price-fill", "price-min-label", "price-max-label", PRICE_LIMIT, "₽");
  syncRange("area-min", "area-max", "area-fill", "area-min-label", "area-max-label", AREA_LIMIT, "м²");
  $("seats-value").textContent = f.seats > 0 ? "от " + f.seats : "Любое";
  document.querySelectorAll("#amenity-chips .chip").forEach((chip) => chip.classList.toggle("active", f.amenities.includes(chip.dataset.amenity)));
  $("new-only").checked = f.newOnly;
  $("sort-select").value = state.sort;
  $("favorites-filter").classList.toggle("active", f.favoritesOnly);
}

const applyFiltersDebounced = debounce(() => {
  state.shown = 9;
  renderCatalog();
}, 140);

function resetFilters() {
  state.filters = Object.assign({}, DEFAULT_FILTERS, { classes: [], amenities: [] });
  state.shown = 9;
  syncFilterUI();
  renderCatalog();
}

function gotoSection(target) {
  closeMobileMenu();
  if (target === "map") {
    state.view = "map";
    renderCatalog();
  }
  if (target === "top") {
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    return;
  }
  const element = $(target === "map" ? "catalog" : target);
  if (element) {
    const y = element.getBoundingClientRect().top + window.scrollY - 64;
    window.scrollTo({ top: y, behavior: reduceMotion ? "auto" : "smooth" });
  }
}

function downloadFile(name, blob) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}

function exportCsv() {
  const list = filterListings();
  if (!list.length) {
    showToast("В подборке нет объектов для выгрузки.", "warn");
    return;
  }
  const header = "Название;Тип;Район;Адрес;Метро;Площадь м2;Мест;Класс;Цена руб/мес;Руб/м2;Рейтинг;Доступен с";
  const rows = list.map((listing) =>
    [listing.title, OFFICE_TYPES[listing.type].label, DISTRICTS[listing.district].name, listing.address,
      "м. " + listing.metro.name, listing.area, listing.seats, listing.cls, listing.price, rateOf(listing),
      listing.rating || "новый", formatDate(availableDate(listing))]
      .map((value) => '"' + String(value).replace(/"/g, '""') + '"').join(";")
  );
  downloadFile("kvadrat-podborka.csv", new Blob(["\uFEFF" + header + "\r\n" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  showToast("Выгружено " + list.length + " " + plural(list.length, ["объект", "объекта", "объектов"]) + " в CSV.", "ok");
}

function exportPlan() {
  const svg = document.querySelector("#plan-container svg");
  if (!svg) return;
  const source = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(svg);
  downloadFile("plan-" + (drawerListingId || "kvadrat") + ".svg", new Blob([source], { type: "image/svg+xml;charset=utf-8" }));
  showToast("Планировка сохранена в SVG.", "ok");
}

function shareListing(id) {
  const url = location.href.split("#")[0] + "#o-" + id;
  const done = () => showToast("Ссылка на объект скопирована.", "ok");
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(done).catch(() => fallbackCopy(url, done));
  } else {
    fallbackCopy(url, done);
  }
}

function fallbackCopy(text, done) {
  const area = document.createElement("textarea");
  area.value = text;
  area.style.cssText = "position:fixed;opacity:0";
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand("copy");
    done();
  } catch (error) {
    showToast("Не удалось скопировать ссылку.", "warn");
  }
  area.remove();
}

function toggleFavorite(id, button) {
  const wasActive = favorites.has(id);
  if (wasActive) favorites.delete(id);
  else favorites.add(id);
  savedData.favorites = Array.from(favorites);
  persist();
  renderBadges();
  if (state.filters.favoritesOnly) {
    renderCatalog();
  } else {
    document.querySelectorAll('[data-action="favorite"][data-id="' + id + '"]').forEach((element) => {
      element.classList.toggle("active", !wasActive);
      element.setAttribute("aria-pressed", String(!wasActive));
    });
  }
  if (activeLayer === $("drawer") && drawerMode === "listing" && drawerListingId === id) {
    const listing = listings.find((item) => item.id === id);
    if (listing) renderListingDetails(listing, { keepScroll: true });
  }
}

function toggleCompare(id) {
  if (compareSet.has(id)) {
    compareSet.delete(id);
  } else {
    if (compareSet.size >= 3) {
      showToast("В сравнении может быть не больше трёх объектов.", "warn");
      return;
    }
    compareSet.add(id);
  }
  renderTray();
  if (state.view !== "map") renderCatalog();
  if (activeLayer === $("drawer") && drawerMode === "listing" && drawerListingId === id) {
    const listing = listings.find((item) => item.id === id);
    if (listing) renderListingDetails(listing, { keepScroll: true });
  }
}

function formatPhone(value) {
  let digits = value.replace(/\D/g, "");
  if (!digits) return "";
  if (digits[0] === "8") digits = "7" + digits.slice(1);
  if (digits[0] !== "7") digits = "7" + digits;
  digits = digits.slice(0, 11);
  let result = "+7";
  if (digits.length > 1) result += " (" + digits.slice(1, 4);
  if (digits.length >= 4) result += ")";
  if (digits.length > 4) result += " " + digits.slice(4, 7);
  if (digits.length > 7) result += "-" + digits.slice(7, 9);
  if (digits.length > 9) result += "-" + digits.slice(9, 11);
  return result;
}

function submitRequestForm(form) {
  const id = form.dataset.id;
  const listing = listings.find((item) => item.id === id);
  if (!listing) return;
  const name = $("request-name").value.trim();
  const phone = $("request-phone").value.trim();
  const date = $("request-date").value;
  let valid = true;
  let firstInvalid = null;

  function check(fieldId, condition, message) {
    const ok = setFieldError(fieldId, condition ? "" : message);
    if (!ok) {
      valid = false;
      firstInvalid = firstInvalid || fieldId;
    }
  }

  check("request-name", name.length >= 2, "Укажите имя");
  check("request-phone", phone.replace(/\D/g, "").length === 11, "Введите номер полностью");
  check("request-date", Boolean(date) && date >= toISODate(addDays(1)), "Выберите дату не раньше завтрашней");

  if (!valid) {
    $(firstInvalid).focus();
    return;
  }

  profile = { name, phone };
  savedData.profile = profile;
  const request = {
    id: "r" + Date.now().toString(36),
    listingId: id,
    snapshot: { title: listing.title, address: listing.address, area: listing.area, seats: listing.seats, type: listing.type, seed: listing.seed, price: listing.price },
    date,
    time: $("request-time").value,
    note: $("request-note").value.trim(),
    name,
    phone,
    status: "sent",
    created: Date.now()
  };
  requests.unshift(request);
  savedData.requests = requests;
  persist();
  scheduleRequest(request.id);
  renderBadges();
  renderListingDetails(listing, { keepScroll: true });
  showToast("Заявка отправлена. Арендодатель ответит в течение двух часов.", "ok", { label: "К моим заявкам", fn: openRequests });
}

function cancelRequest(id) {
  const index = requests.findIndex((request) => request.id === id);
  if (index < 0) return;
  const request = requests[index];
  clearTimeout(requestTimers.get(id));
  requestTimers.delete(id);
  requests.splice(index, 1);
  savedData.requests = requests;
  persist();
  renderBadges();
  if (drawerMode === "requests") renderRequests();
  showToast("Заявка на «" + request.snapshot.title + "» отменена.", "err", {
    label: "Вернуть",
    fn: () => {
      requests.splice(Math.min(index, requests.length), 0, request);
      savedData.requests = requests;
      persist();
      renderBadges();
      if (request.status === "sent") scheduleRequest(request.id);
      if (activeLayer === $("drawer") && drawerMode === "requests") renderRequests();
      showToast("Заявка восстановлена.", "ok");
    }
  });
}

function confirmRequest(id) {
  const request = requests.find((item) => item.id === id);
  if (!request) return;
  request.status = "confirmed";
  savedData.requests = requests;
  persist();
  renderBadges();
  if (drawerMode === "requests") renderRequests();
  showToast("Просмотр подтверждён: " + formatDate(new Date(request.date + "T12:00")) + ", " + request.time + ".", "ok");
}

document.addEventListener("click", (event) => {
  const element = event.target.closest("[data-action]");
  if (!event.target.closest("#mobile-menu, #burger-button")) closeMobileMenu();
  if (!event.target.closest(".save-wrap")) $("save-view-form").hidden = true;
  if (!element) return;
  const action = element.dataset.action;
  const id = element.dataset.id;
  if (element.tagName === "A" || element.tagName === "BUTTON") event.preventDefault();

  switch (action) {
    case "noop":
      break;
    case "nav-top":
      gotoSection("top");
      break;
    case "nav-go":
      gotoSection(element.dataset.target);
      break;
    case "open":
      openListing(id);
      break;
    case "request":
      openListing(id, { focusForm: true });
      break;
    case "favorite":
      toggleFavorite(id);
      break;
    case "compare-toggle":
      toggleCompare(id);
      break;
    case "edit":
      openCreateModal(id);
      break;
    case "remove":
      removeListing(id);
      break;
    case "share":
      shareListing(id);
      break;
    case "download-plan":
      exportPlan();
      break;
    case "download-csv":
      exportCsv();
      break;
    case "set-view":
      state.view = element.dataset.view;
      state.shown = 9;
      renderCatalog();
      break;
    case "load-more":
      state.shown += 9;
      renderCatalog();
      break;
    case "set-type":
      state.filters.type = element.dataset.type;
      state.shown = 9;
      syncFilterUI();
      renderCatalog();
      break;
    case "toggle-class": {
      const cls = element.dataset.class;
      const index = state.filters.classes.indexOf(cls);
      if (index > -1) state.filters.classes.splice(index, 1);
      else state.filters.classes.push(cls);
      state.shown = 9;
      syncFilterUI();
      renderCatalog();
      break;
    }
    case "toggle-amenity": {
      const key = element.dataset.amenity;
      const index = state.filters.amenities.indexOf(key);
      if (index > -1) state.filters.amenities.splice(index, 1);
      else state.filters.amenities.push(key);
      state.shown = 9;
      syncFilterUI();
      renderCatalog();
      break;
    }
    case "seats-step":
      state.filters.seats = clamp(state.filters.seats + Number(element.dataset.step), 0, 60);
      state.shown = 9;
      syncFilterUI();
      renderCatalog();
      break;
    case "reset-filters":
      resetFilters();
      break;
    case "toggle-favorites-filter":
      state.filters.favoritesOnly = !state.filters.favoritesOnly;
      state.shown = 9;
      syncFilterUI();
      renderCatalog();
      break;
    case "open-favorites":
      state.filters.favoritesOnly = true;
      state.view = "grid";
      state.shown = 9;
      syncFilterUI();
      renderCatalog();
      gotoSection("catalog");
      break;
    case "open-requests":
      openRequests();
      break;
    case "open-create":
      openCreateModal();
      break;
    case "close-layer":
      closeLayer();
      break;
    case "open-filters":
      openLayer($("filters-panel"));
      break;
    case "apply-filters":
      closeLayer();
      break;
    case "save-view-open":
      $("save-view-form").hidden = !$("save-view-form").hidden;
      if (!$("save-view-form").hidden) $("save-view-name").focus();
      break;
    case "save-view-cancel":
      $("save-view-form").hidden = true;
      break;
    case "apply-saved-view": {
      const view = savedViews[Number(element.dataset.index)];
      if (view) {
        state.filters = Object.assign({}, DEFAULT_FILTERS, view.filters, {
          classes: (view.filters.classes || []).slice(),
          amenities: (view.filters.amenities || []).slice()
        });
        state.shown = 9;
        syncFilterUI();
        renderCatalog();
        showToast("Подборка «" + view.name + "» применена.", "info");
      }
      break;
    }
    case "delete-saved-view": {
      event.stopPropagation();
      const index = Number(element.dataset.index);
      const view = savedViews[index];
      if (view) {
        savedViews.splice(index, 1);
        savedData.views = savedViews;
        persist();
        renderSavedViews();
        showToast("Подборка «" + view.name + "» удалена.", "err", {
          label: "Вернуть",
          fn: () => {
            savedViews.splice(Math.min(index, savedViews.length), 0, view);
            savedData.views = savedViews;
            persist();
            renderSavedViews();
          }
        });
      }
      break;
    }
    case "map-zoom":
      zoomMapCenter(element.dataset.dir === "in" ? 1.35 : 1 / 1.35);
      break;
    case "map-reset":
      resetMapView();
      break;
    case "request-cancel":
      cancelRequest(id);
      break;
    case "request-confirm":
      confirmRequest(id);
      break;
    case "set-plan-mode": {
      planMode = element.dataset.mode;
      const listing = listings.find((item) => item.id === drawerListingId);
      if (listing) renderListingDetails(listing, { keepScroll: true });
      break;
    }
    case "reroll-plan":
      draftSeed = 100 + Math.floor(Math.random() * 9000);
      updateCreatePreview();
      break;
    case "toggle-create-amenity": {
      const key = element.dataset.amenity;
      if (draftAmenities.has(key)) draftAmenities.delete(key);
      else draftAmenities.add(key);
      element.classList.toggle("active", draftAmenities.has(key));
      break;
    }
    case "open-compare":
      openCompareModal();
      break;
    case "clear-compare":
      compareSet.clear();
      renderTray();
      if (state.view !== "map") renderCatalog();
      break;
    case "compare-remove":
      compareSet.delete(id);
      renderTray();
      if (state.view !== "map") renderCatalog();
      if (compareSet.size >= 2) openCompareModal();
      else closeLayer();
      break;
    case "toast-action": {
      const toast = element.closest(".toast");
      const fn = toast && toast._action;
      closeToast(toast);
      if (fn) fn();
      break;
    }
    case "toast-close":
      closeToast(element.closest(".toast"));
      break;
    case "preset": {
      const preset = element.dataset.preset;
      state.filters = Object.assign({}, DEFAULT_FILTERS, { classes: [], amenities: [] });
      if (preset === "city") state.filters.district = "presn";
      if (preset === "cheap-cabinet") {
        state.filters.type = "cabinet";
        state.filters.priceMax = 40000;
      }
      if (preset === "large-open") {
        state.filters.type = "open";
        state.filters.areaMin = 100;
      }
      if (preset === "floor") state.filters.type = "floor";
      state.view = "grid";
      state.shown = 9;
      syncFilterUI();
      renderCatalog();
      gotoSection("catalog");
      break;
    }
  }
});

document.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  if (form.id === "hero-search") {
    state.filters = Object.assign({}, DEFAULT_FILTERS, { classes: [], amenities: [] });
    state.filters.query = $("hero-query").value;
    state.filters.district = $("hero-district").value;
    const budget = $("hero-budget").value;
    if (budget === "b1") state.filters.priceMax = 60000;
    if (budget === "b2") {
      state.filters.priceMin = 60000;
      state.filters.priceMax = 150000;
    }
    if (budget === "b3") {
      state.filters.priceMin = 150000;
      state.filters.priceMax = 400000;
    }
    if (budget === "b4") state.filters.priceMin = 400000;
    state.view = "grid";
    state.shown = 9;
    syncFilterUI();
    renderCatalog();
    gotoSection("catalog");
  } else if (form.id === "save-view-form") {
    const name = $("save-view-name").value.trim();
    if (name.length < 2) {
      $("save-view-name").focus();
      return;
    }
    savedViews.push({ name, filters: filterSnapshot() });
    savedData.views = savedViews;
    persist();
    renderSavedViews();
    $("save-view-name").value = "";
    form.hidden = true;
    showToast("Подборка «" + name + "» сохранена.", "ok");
  } else if (form.id === "request-form") {
    submitRequestForm(form);
  } else if (form.id === "create-form") {
    submitCreateForm();
  }
});

document.addEventListener("input", (event) => {
  const target = event.target;
  if (target.id === "filter-query") {
    state.filters.query = target.value;
    state.shown = 9;
    applyFiltersDebounced();
  } else if (target.id === "price-min" || target.id === "price-max") {
    const range = syncRange("price-min", "price-max", "price-fill", "price-min-label", "price-max-label", PRICE_LIMIT, "₽");
    state.filters.priceMin = range[0];
    state.filters.priceMax = range[1];
    state.shown = 9;
    applyFiltersDebounced();
  } else if (target.id === "area-min" || target.id === "area-max") {
    const range = syncRange("area-min", "area-max", "area-fill", "area-min-label", "area-max-label", AREA_LIMIT, "м²");
    state.filters.areaMin = range[0];
    state.filters.areaMax = range[1];
    state.shown = 9;
    applyFiltersDebounced();
  } else if (target.id === "request-phone") {
    target.value = formatPhone(target.value);
  } else if (target.closest && target.closest("#create-form")) {
    if (target.classList.contains("error")) setFieldError(target.id, "");
    updateCreatePreviewDebounced();
  } else if (target.classList && target.classList.contains("error")) {
    setFieldError(target.id, "");
  }
});

document.addEventListener("change", (event) => {
  const target = event.target;
  if (target.id === "sort-select") {
    state.sort = target.value;
    renderCatalog();
  } else if (target.id === "district-select") {
    state.filters.district = target.value;
    state.shown = 9;
    renderCatalog();
  } else if (target.id === "new-only") {
    state.filters.newOnly = target.checked;
    state.shown = 9;
    renderCatalog();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if ($("mobile-menu").classList.contains("open")) {
      closeMobileMenu();
      return;
    }
    if (!$("save-view-form").hidden) {
      $("save-view-form").hidden = true;
      return;
    }
    if (activeLayer) closeLayer();
  }
  if (event.key === "Enter" && event.target.dataset && event.target.dataset.action === "open" && event.target.tagName !== "BUTTON" && event.target.tagName !== "A") {
    openListing(event.target.dataset.id);
  }
  if (event.key === "Tab" && activeLayer) {
    const focusable = Array.from(activeLayer.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
      .filter((element) => !element.disabled && element.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      last.focus();
      event.preventDefault();
    } else if (!event.shiftKey && document.activeElement === last) {
      first.focus();
      event.preventDefault();
    }
  }
});

document.addEventListener("pointerover", (event) => {
  const room = event.target.closest && event.target.closest("[data-room]");
  if (room) {
    showTooltip("<b>" + escapeHtml(room.dataset.name) + "</b><span>" + room.dataset.area + " м²</span>", event.clientX, event.clientY);
  }
});

document.addEventListener("pointerout", (event) => {
  if (event.target.closest && event.target.closest("[data-room]")) hideTooltip();
});

document.addEventListener("pointermove", (event) => {
  if (tooltipVisible) moveTooltip(event.clientX, event.clientY);
});

$("scrim").addEventListener("click", closeLayer);
$("burger-button").addEventListener("click", (event) => {
  event.stopPropagation();
  $("mobile-menu").classList.toggle("open");
});

function updateNav() {
  document.querySelectorAll(".main-nav button").forEach((button) => {
    const target = button.dataset.target;
    const active = target === currentSection || (target === "map" && currentSection === "catalog" && state.view === "map");
    button.classList.toggle("active", active && !(target === "catalog" && state.view === "map"));
  });
}

function initScrollSpy() {
  if (!("IntersectionObserver" in window)) return;
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        currentSection = entry.target.dataset.section;
        updateNav();
      }
    });
  }, { rootMargin: "-40% 0px -55% 0px" });
  document.querySelectorAll("[data-section]").forEach((section) => observer.observe(section));
}

window.addEventListener("scroll", () => {
  $("site-header").classList.toggle("scrolled", window.scrollY > 8);
}, { passive: true });

function init() {
  savedData = storage.read(STORAGE_KEY);
  if (!savedData.seeded) {
    savedData.seeded = true;
    savedData.favorites = ["l3", "l7"];
    savedData.views = [
      { name: "Сити до 350к", filters: { district: "presn", priceMax: 350000 } },
      { name: "Кабинеты до 50к", filters: { type: "cabinet", priceMax: 50000 } }
    ];
    savedData.profile = { name: "Алексей", phone: "+7 (999) 999-99-99" };
    savedData.requests = [
      {
        id: "rseed1", listingId: "l2",
        snapshot: { title: seedListings[1].title, address: seedListings[1].address, area: 86, seats: 24, type: "open", seed: 102, price: 172000 },
        date: toISODate(addDays(2)), time: "11:00", note: "", name: "Алексей", phone: "+7 (999) 999-99-99", status: "view", created: Date.now() - 86400000
      },
      {
        id: "rseed2", listingId: "l9",
        snapshot: { title: seedListings[8].title, address: seedListings[8].address, area: 96, seats: 22, type: "open", seed: 109, price: 182400 },
        date: toISODate(addDays(4)), time: "15:00", note: "Команда из 18 человек, важны переговорные.", name: "Алексей", phone: "+7 (999) 999-99-99", status: "sent", created: Date.now() - 3600000
      }
    ];
    savedData.mine = [];
    storage.write(STORAGE_KEY, savedData);
  }

  listings = seedListings.concat(savedData.mine || []);
  favorites = new Set(savedData.favorites || []);
  requests = savedData.requests || [];
  savedViews = savedData.views || [];
  profile = savedData.profile || null;

  buildFilterOptions();
  syncFilterUI();
  renderSavedViews();
  renderCatalog();
  renderStats();
  renderAnalytics(listings);
  renderBadges();
  renderTray();

  const featured = listings.find((item) => item.id === "l1");
  if (featured) $("featured-plan").innerHTML = renderPlan(featured, "full");

  initMapEvents();
  initScrollSpy();
  requests.filter((request) => request.status === "sent").forEach((request) => scheduleRequest(request.id));

  const match = location.hash.match(/^#o-(.+)$/);
  if (match) setTimeout(() => openListing(match[1]), 400);
}

init();