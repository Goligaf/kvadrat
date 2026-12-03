const planCache = new Map();

function planKey(listing, mode) {
  return [listing.id, listing.seed, listing.area, listing.type, listing.seats, mode].join("|");
}

function clearPlanCache(id) {
  for (const key of planCache.keys()) {
    if (key.startsWith(id + "|")) planCache.delete(key);
  }
}

function buildLayout(listing) {
  const random = prng(listing.seed);
  const aspect = 1.3 + random() * 0.45;
  const width = Math.sqrt(listing.area * aspect);
  const height = listing.area / width;
  const rooms = [];

  function addRoom(x, y, w, h, kind, label) {
    const room = { x, y, w, h, kind, label, area: w * h };
    rooms.push(room);
    return room;
  }

  if (listing.type === "meeting") {
    addRoom(0, 0, width, height, "meeting", "Переговорная");
  } else if (listing.type === "cabinet") {
    if (listing.area >= 26) {
      const sideWidth = Math.min(3.4, width * 0.34);
      const sideHeight = Math.min(3.2, height * 0.5);
      addRoom(0, 0, width - sideWidth, height, "work", "Кабинет");
      addRoom(width - sideWidth, 0, sideWidth, sideHeight, "meeting", "Переговорная");
      if (height - sideHeight > 1.6) {
        addRoom(width - sideWidth, sideHeight, sideWidth, height - sideHeight, "service", "Архив");
      } else {
        rooms[1].h = height;
        rooms[1].area = rooms[1].w * rooms[1].h;
      }
    } else {
      addRoom(0, 0, width, height, "work", "Кабинет");
    }
  } else if (listing.type === "open" || listing.type === "cowork") {
    const openWidth = width * (listing.type === "cowork" ? 0.62 : 0.68);
    addRoom(0, 0, openWidth, height, "work", listing.type === "cowork" ? "Коворкинг" : "Open space");
    const sideWidth = width - openWidth;
    if (listing.area >= 70) {
      const meetingHeight = height * 0.4;
      const kitchenHeight = height * 0.28;
      addRoom(openWidth, 0, sideWidth, meetingHeight, "meeting", "Переговорная");
      addRoom(openWidth, meetingHeight, sideWidth, kitchenHeight, "kitchen", "Кухня");
      addRoom(openWidth, meetingHeight + kitchenHeight, sideWidth, height - meetingHeight - kitchenHeight, listing.type === "cowork" ? "lounge" : "service", listing.type === "cowork" ? "Лаунж" : "Принт-зона");
    } else {
      const kitchenHeight = height * 0.42;
      addRoom(openWidth, 0, sideWidth, kitchenHeight, "kitchen", "Кухня");
      addRoom(openWidth, kitchenHeight, sideWidth, height - kitchenHeight, "meeting", "Переговорная");
    }
  } else {
    const corridorHeight = Math.max(1.6, height * 0.14);
    const corridorY = (height - corridorHeight) / 2;
    addRoom(0, corridorY, width, corridorHeight, "corridor", "Коридор");
    const topCount = 2 + Math.floor(random() * 2);
    const weights = [];
    let total = 0;
    for (let i = 0; i < topCount; i++) {
      const value = 0.7 + random() * 0.6;
      weights.push(value);
      total += value;
    }
    let x = 0;
    for (let i = 0; i < topCount; i++) {
      const roomWidth = (width * weights[i]) / total;
      addRoom(x, 0, roomWidth, corridorY, i === 1 ? "meeting" : "work", i === 1 ? "Переговорная" : "Кабинет " + (i + 1));
      x += roomWidth;
    }
    const bottomWidth = width * 0.55;
    const bottomHeight = height - corridorY - corridorHeight;
    const kitchenHeight = bottomHeight * 0.4;
    addRoom(0, corridorY + corridorHeight, bottomWidth, bottomHeight, "work", "Open space");
    addRoom(bottomWidth, corridorY + corridorHeight, width - bottomWidth, kitchenHeight, "kitchen", "Кухня");
    addRoom(bottomWidth, corridorY + corridorHeight + kitchenHeight, width - bottomWidth, bottomHeight - kitchenHeight, "meeting", "Переговорная 2");
  }

  const workRooms = rooms.filter((room) => room.kind === "work");
  const workArea = workRooms.reduce((sum, room) => sum + room.area, 0) || 1;
  workRooms.forEach((room) => {
    room.seats = Math.max(1, Math.round((listing.seats * room.area) / workArea));
  });
  rooms.filter((room) => room.kind === "meeting").forEach((room) => {
    room.seats = clamp(Math.round(room.area / 2.2), 4, 14);
  });

  return { width, height, rooms };
}

function desksForRoom(room) {
  const desks = [];
  const deskWidth = 1.4;
  const deskHeight = 0.75;
  const gapX = 0.5;
  const gapY = 0.85;
  const margin = 0.7;
  const cols = Math.max(1, Math.floor((room.w - 2 * margin + gapX) / (deskWidth + gapX)));
  const rows = Math.max(1, Math.floor((room.h - 2 * margin + gapY) / (deskHeight + gapY)));
  const count = Math.min(cols * rows, room.seats || cols * rows);
  const gridWidth = cols * deskWidth + (cols - 1) * gapX;
  const gridHeight = rows * deskHeight + (rows - 1) * gapY;
  const offsetX = room.x + (room.w - gridWidth) / 2;
  const offsetY = room.y + (room.h - gridHeight) / 2;
  let placed = 0;
  for (let row = 0; row < rows && placed < count; row++) {
    for (let col = 0; col < cols && placed < count; col++) {
      desks.push({ x: offsetX + col * (deskWidth + gapX), y: offsetY + row * (deskHeight + gapY), w: deskWidth, h: deskHeight });
      placed++;
    }
  }
  return desks;
}

function renderPlan(listing, mode) {
  const key = planKey(listing, mode);
  if (planCache.has(key)) return planCache.get(key);

  const layout = buildLayout(listing);
  const width = layout.width;
  const height = layout.height;
  const thumb = mode === "thumb";
  const viewWidth = thumb ? 360 : 640;
  const viewHeight = thumb ? 250 : 480;
  const padX = thumb ? 60 : 120;
  const padY = thumb ? 60 : 120;
  const scale = Math.min((viewWidth - padX) / width, (viewHeight - padY) / height);
  const offsetX = (viewWidth - width * scale) / 2;
  const offsetY = (viewHeight - height * scale) / 2 + 4;
  const X = (v) => (offsetX + v * scale).toFixed(1);
  const Y = (v) => (offsetY + v * scale).toFixed(1);
  const S = (v) => (v * scale).toFixed(1);
  const gridId = nextId("grid");
  const parts = [];

  parts.push('<defs><pattern id="' + gridId + '" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M12 0H0v12" fill="none" stroke="rgba(27,30,34,.05)" stroke-width="1"/></pattern></defs>');
  parts.push('<rect width="' + viewWidth + '" height="' + viewHeight + '" fill="#fbfcfd"/>');
  parts.push('<rect width="' + viewWidth + '" height="' + viewHeight + '" fill="url(#' + gridId + ')"/>');

  layout.rooms.forEach((room) => {
    const attrs = thumb ? "" : ' data-room data-name="' + escapeHtml(room.label) + '" data-area="' + Math.round(room.area) + '"';
    parts.push('<rect' + attrs + ' x="' + X(room.x) + '" y="' + Y(room.y) + '" width="' + S(room.w) + '" height="' + S(room.h) + '" fill="#f4f5f6" stroke="#d5d8dc" stroke-width="1.3"/>');
  });

  const furniture = [];
  layout.rooms.forEach((room) => {
    if (room.kind === "work") {
      desksForRoom(room).forEach((desk) => {
        furniture.push('<rect x="' + X(desk.x) + '" y="' + Y(desk.y) + '" width="' + S(desk.w) + '" height="' + S(desk.h) + '" rx="1.5" fill="#e8eaec"/>');
        furniture.push('<circle cx="' + X(desk.x + desk.w / 2) + '" cy="' + Y(desk.y + desk.h + 0.3) + '" r="' + S(0.22) + '" fill="none"/>');
      });
    } else if (room.kind === "meeting") {
      const tableWidth = room.w * 0.52;
      const tableHeight = room.h * 0.42;
      const tableX = room.x + (room.w - tableWidth) / 2;
      const tableY = room.y + (room.h - tableHeight) / 2;
      furniture.push('<rect x="' + X(tableX) + '" y="' + Y(tableY) + '" width="' + S(tableWidth) + '" height="' + S(tableHeight) + '" rx="3" fill="#dfe2e5" stroke="#a7adb5"/>');
      const chairCount = clamp(Math.floor(tableWidth / 0.75), 2, 6);
      for (let i = 0; i < chairCount; i++) {
        const cx = tableX + (tableWidth * (i + 0.5)) / chairCount;
        furniture.push('<circle cx="' + X(cx) + '" cy="' + Y(tableY - 0.35) + '" r="' + S(0.2) + '"/>');
        furniture.push('<circle cx="' + X(cx) + '" cy="' + Y(tableY + tableHeight + 0.35) + '" r="' + S(0.2) + '"/>');
      }
      furniture.push('<circle cx="' + X(tableX - 0.35) + '" cy="' + Y(tableY + tableHeight / 2) + '" r="' + S(0.2) + '"/>');
      furniture.push('<circle cx="' + X(tableX + tableWidth + 0.35) + '" cy="' + Y(tableY + tableHeight / 2) + '" r="' + S(0.2) + '"/>');
    } else if (room.kind === "kitchen") {
      furniture.push('<rect x="' + X(room.x + 0.25) + '" y="' + Y(room.y + 0.25) + '" width="' + S(Math.max(0.5, room.w - 0.5)) + '" height="' + S(0.6) + '" fill="#e8eaec"/>');
      if (room.w > 2.2) {
        furniture.push('<circle cx="' + X(room.x + 0.75) + '" cy="' + Y(room.y + 0.55) + '" r="' + S(0.17) + '"/>');
        furniture.push('<rect x="' + X(room.w + room.x - 1.25) + '" y="' + Y(room.y + 0.35) + '" width="' + S(0.32) + '" height="' + S(0.32) + '"/>');
        furniture.push('<rect x="' + X(room.w + room.x - 0.85) + '" y="' + Y(room.y + 0.35) + '" width="' + S(0.32) + '" height="' + S(0.32) + '"/>');
      }
    } else if (room.kind === "lounge") {
      furniture.push('<rect x="' + X(room.x + 0.3) + '" y="' + Y(room.y + room.h - 0.95) + '" width="' + S(room.w * 0.6) + '" height="' + S(0.65) + '" rx="2" fill="#e8eaec"/>');
      if (room.w > 2.6 && room.h > 2.4) {
        furniture.push('<circle cx="' + X(room.x + room.w * 0.62) + '" cy="' + Y(room.y + room.h * 0.4) + '" r="' + S(0.42) + '"/>');
        furniture.push('<circle cx="' + X(room.x + room.w * 0.3) + '" cy="' + Y(room.y + room.h * 0.35) + '" r="' + S(0.42) + '"/>');
      }
    } else if (room.kind === "service") {
      if (room.h > 1.4) {
        for (let i = 1; i <= 3; i++) {
          const y = room.y + (room.h * i) / 4;
          furniture.push('<path d="M' + X(room.x + 0.3) + " " + Y(y) + "H" + X(room.x + room.w - 0.3) + '"/>');
        }
      }
    } else if (room.kind === "corridor") {
      furniture.push('<path d="M' + X(room.x + 0.4) + " " + Y(room.y + room.h / 2) + "H" + X(room.x + room.w - 0.4) + '" stroke-dasharray="5 5"/>');
    }
  });
  parts.push('<g stroke="#a7adb5" stroke-width="1.1" fill="none">' + furniture.join("") + "</g>");

  if (!thumb) {
    const labels = [];
    layout.rooms.forEach((room) => {
      if (room.w * scale > 58 && room.h * scale > 36 && room.kind !== "corridor") {
        labels.push('<text x="' + X(room.x) + '" y="' + Y(room.y) + '" dx="7" dy="14" font-family="ui-monospace,Consolas,monospace" font-size="9.5" fill="#5b636d">' + escapeHtml(room.label) + "</text>");
        labels.push('<text x="' + X(room.x) + '" y="' + Y(room.y) + '" dx="7" dy="26" font-family="ui-monospace,Consolas,monospace" font-size="8.5" fill="#8b929c">' + Math.round(room.area) + " м²</text>");
      }
    });
    parts.push("<g>" + labels.join("") + "</g>");
  }

  const windows = [];
  for (let wx = 1; wx < width - 1.6; wx += 2.4) {
    const end = Math.min(wx + 1.4, width - 0.4);
    windows.push('<path d="M' + X(wx) + " " + Y(0) + "H" + X(end) + '" stroke="#fbfcfd" stroke-width="5"/>');
    windows.push('<path d="M' + X(wx) + " " + Y(0) + "H" + X(end) + '" stroke="#8b929c" stroke-width="1.6"/>');
  }
  parts.push('<g fill="none">' + windows.join("") + "</g>");

  parts.push('<rect x="' + X(0) + '" y="' + Y(0) + '" width="' + S(width) + '" height="' + S(height) + '" fill="none" stroke="#2a2e33" stroke-width="' + (thumb ? 2.4 : 2.8) + '"/>');

  const doorX = width * 0.18;
  parts.push('<g fill="none" stroke="#2a2e33" stroke-width="1.4"><path d="M' + X(doorX) + " " + Y(height) + "h" + S(1) + '" stroke="#fbfcfd" stroke-width="5"/><path d="M' + X(doorX) + " " + Y(height) + "v-" + S(1) + '"/><path d="M' + X(doorX) + " " + Y(height - 1) + "A" + S(1) + " " + S(1) + " 0 0 1 " + X(doorX + 1) + " " + Y(height) + '" stroke-dasharray="3 3"/></g>');

  const dims = [];
  const widthLabel = width.toFixed(1).replace(".", ",");
  const heightLabel = height.toFixed(1).replace(".", ",");
  const dimOffset = thumb ? 14 : 22;
  dims.push('<path d="M' + X(0) + " " + (offsetY - dimOffset) + "H" + X(width) + '"/>');
  dims.push('<path d="M' + X(0) + " " + (offsetY - dimOffset - 4) + 'v8"/>');
  dims.push('<path d="M' + X(width) + " " + (offsetY - dimOffset - 4) + 'v8"/>');
  dims.push('<text x="' + (offsetX + (width * scale) / 2).toFixed(1) + '" y="' + (offsetY - dimOffset - 6) + '" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="' + (thumb ? 9 : 11) + '" fill="#8b929c" stroke="none">' + widthLabel + " м</text>");
  if (!thumb) {
    const sideX = offsetX + width * scale + 22;
    dims.push('<path d="M' + sideX + " " + Y(0) + "V" + Y(height) + '"/>');
    dims.push('<path d="M' + (sideX - 4) + " " + Y(0) + 'h8"/>');
    dims.push('<path d="M' + (sideX - 4) + " " + Y(height) + 'h8"/>');
    dims.push('<text x="' + (sideX + 7) + '" y="' + (offsetY + (height * scale) / 2).toFixed(1) + '" font-family="ui-monospace,Consolas,monospace" font-size="11" fill="#8b929c" stroke="none" transform="rotate(90 ' + (sideX + 7) + " " + (offsetY + (height * scale) / 2).toFixed(1) + ')" text-anchor="middle">' + heightLabel + " м</text>");
    const scaleY = viewHeight - 16;
    dims.push('<path d="M' + offsetX + " " + scaleY + "h" + S(5) + '"/>');
    for (let i = 0; i <= 5; i++) {
      dims.push('<path d="M' + (offsetX + i * scale) + " " + (scaleY - 3) + 'v6"/>');
    }
    dims.push('<text x="' + (offsetX + 5 * scale + 8) + '" y="' + (scaleY + 3.5) + '" font-family="ui-monospace,Consolas,monospace" font-size="9" fill="#8b929c" stroke="none">5 м</text>');
  }
  parts.push('<g stroke="#b1b8c0" stroke-width="1" fill="none">' + dims.join("") + "</g>");

  parts.push('<text x="' + X(width) + '" y="' + Y(height) + '" dx="-8" dy="-9" text-anchor="end" font-family="ui-monospace,Consolas,monospace" font-weight="700" font-size="' + (thumb ? 13 : 17) + '" fill="#1b1e22">' + formatNumber(listing.area) + " м²</text>");

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + viewWidth + " " + viewHeight + '" role="img" aria-label="План: ' + escapeHtml(listing.title) + ", " + listing.area + ' м²">' + parts.join("") + "</svg>";
  planCache.set(key, svg);
  return svg;
}

function renderIsometric(listing) {
  const key = planKey(listing, "iso");
  if (planCache.has(key)) return planCache.get(key);

  const layout = buildLayout(listing);
  const width = layout.width;
  const height = layout.height;
  const spanX = (width + height) * 0.866;
  const spanY = (width + height) * 0.5 + 3.1;
  const scale = Math.min(560 / spanX, 410 / spanY);
  const minX = -height * 0.866;
  const maxX = width * 0.866;
  const minY = -2.6;
  const maxY = (width + height) * 0.5 + 0.5;
  const offsetX = 320 - ((minX + maxX) / 2) * scale;
  const offsetY = 245 - ((minY + maxY) / 2) * scale;

  function point(x, y, z) {
    return [(offsetX + (x - y) * 0.866 * scale).toFixed(1), (offsetY + ((x + y) * 0.5 - z) * scale).toFixed(1)];
  }

  function polygon(points, fill, stroke, strokeWidth, extra) {
    return '<polygon points="' + points.map((p) => p.join(",")).join(" ") + '" fill="' + fill + '" stroke="' + (stroke || "none") + '" stroke-width="' + (strokeWidth || 1) + '"' + (extra || "") + "/>";
  }

  function box(x, y, w, h, z, top, sideA, sideB, stroke) {
    let out = "";
    out += polygon([point(x + w, y, 0), point(x + w, y + h, 0), point(x + w, y + h, z), point(x + w, y, z)], sideA, stroke, 0.7);
    out += polygon([point(x, y + h, 0), point(x + w, y + h, 0), point(x + w, y + h, z), point(x, y + h, z)], sideB, stroke, 0.7);
    out += polygon([point(x, y, z), point(x + w, y, z), point(x + w, y + h, z), point(x, y + h, z)], top, stroke, 0.7);
    return out;
  }

  const parts = [];
  const shadowCenter = point(width / 2, height / 2, -0.6);
  parts.push('<ellipse cx="' + shadowCenter[0] + '" cy="' + (+shadowCenter[1] + 14) + '" rx="' + (spanX * scale * 0.46).toFixed(1) + '" ry="' + (spanY * scale * 0.13).toFixed(1) + '" fill="rgba(27,30,34,.08)"/>');
  parts.push(polygon([point(width, 0, 0), point(width, height, 0), point(width, height, -0.5), point(width, 0, -0.5)], "#d0d4d8", "#b9bec4", 1));
  parts.push(polygon([point(0, height, 0), point(width, height, 0), point(width, height, -0.5), point(0, height, -0.5)], "#c6cbd0", "#b9bec4", 1));
  parts.push(polygon([point(0, 0, 0), point(width, 0, 0), point(width, height, 0), point(0, height, 0)], "#eef0f2", "#b9bec4", 1.2));

  const wallHeight = 2.3;
  const sorted = layout.rooms.slice().sort((a, b) => (a.x + a.y) - (b.x + b.y));
  sorted.forEach((room) => {
    parts.push(polygon([point(room.x, room.y, 0), point(room.x + room.w, room.y, 0), point(room.x + room.w, room.y, wallHeight), point(room.x, room.y, wallHeight)], "#e3e6e9", "#c3c8cd", 0.8));
    parts.push(polygon([point(room.x, room.y, 0), point(room.x, room.y + room.h, 0), point(room.x, room.y + room.h, wallHeight), point(room.x, room.y, wallHeight)], "#d8dbdf", "#c3c8cd", 0.8));
    parts.push(polygon([point(room.x, room.y, 0), point(room.x + room.w, room.y, 0), point(room.x + room.w, room.y + room.h, 0), point(room.x, room.y + room.h, 0)], "#f2f3f5", "#a7adb5", 1.1, ' data-room data-name="' + escapeHtml(room.label) + '" data-area="' + Math.round(room.area) + '" style="cursor:pointer"'));
    if (room.kind === "work") {
      desksForRoom(room).forEach((desk) => {
        parts.push(box(desk.x, desk.y, desk.w, desk.h, 0.72, "#d9dde1", "#c3c8cd", "#b7bcc2", "#a7adb5"));
      });
    } else if (room.kind === "meeting") {
      const tableWidth = room.w * 0.52;
      const tableHeight = room.h * 0.42;
      const tableX = room.x + (room.w - tableWidth) / 2;
      const tableY = room.y + (room.h - tableHeight) / 2;
      parts.push(box(tableX, tableY, tableWidth, tableHeight, 0.74, "#c9ced3", "#b1b8c0", "#a3aab2", "#8b929c"));
    } else if (room.kind === "kitchen" && room.w > 1.2) {
      parts.push(box(room.x + 0.25, room.y + 0.25, Math.max(0.5, room.w - 0.5), 0.6, 0.9, "#d9dde1", "#c3c8cd", "#b7bcc2", "#a7adb5"));
    } else if (room.kind === "lounge") {
      parts.push(box(room.x + 0.3, room.y + room.h - 0.95, room.w * 0.6, 0.65, 0.55, "#d9dde1", "#c3c8cd", "#b7bcc2", "#a7adb5"));
    }
    if (room.w > 3 && room.h > 2.5 && room.kind !== "corridor") {
      const center = point(room.x + room.w / 2, room.y + room.h / 2, 0.02);
      parts.push('<text x="' + center[0] + '" y="' + center[1] + '" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="9" fill="#5b636d" style="pointer-events:none">' + escapeHtml(room.label) + "</text>");
    }
  });

  const doorPoint = point(width * 0.18 + 0.5, height, 0.05);
  parts.push('<circle cx="' + doorPoint[0] + '" cy="' + doorPoint[1] + '" r="4" fill="#1b1e22"/>');
  parts.push('<text x="24" y="30" font-family="ui-monospace,Consolas,monospace" font-size="11" fill="#8b929c">' + width.toFixed(1).replace(".", ",") + " × " + height.toFixed(1).replace(".", ",") + " м · стены 2,3 м</text>");
  parts.push('<text x="616" y="452" text-anchor="end" font-family="ui-monospace,Consolas,monospace" font-weight="700" font-size="16" fill="#1b1e22">' + formatNumber(listing.area) + " м²</text>");

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 470" role="img" aria-label="Объёмная схема: ' + escapeHtml(listing.title) + '">' + parts.join("") + "</svg>";
  planCache.set(key, svg);
  return svg;
}