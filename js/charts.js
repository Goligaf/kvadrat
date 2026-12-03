function districtAverages(list) {
  const groups = {};
  list.forEach((listing) => {
    if (!groups[listing.district]) groups[listing.district] = [];
    groups[listing.district].push(Math.round(listing.price / listing.area));
  });
  return Object.keys(groups).map((key) => ({
    key,
    name: DISTRICTS[key].name,
    avg: groups[key].reduce((sum, value) => sum + value, 0) / groups[key].length,
    count: groups[key].length
  }));
}

function renderAnalytics(list) {
  const districts = districtAverages(list).sort((a, b) => b.avg - a.avg);
  const top = districts.slice(0, 8);
  const max = top.length ? top[0].avg : 1;

  $("bars-body").innerHTML = top.map((district, index) =>
    '<div class="bar-row"><span class="bar-name">' + district.name + '</span>' +
    '<div class="bar-track"><div class="bar-fill" style="width:' + Math.max(6, (district.avg / max) * 100).toFixed(1) + "%;background:" + GRAY_SCALE[index % GRAY_SCALE.length] + '"></div></div>' +
    '<b class="bar-value">' + formatNumber(district.avg) + "</b></div>"
  ).join("");

  const seriesA = [7.2, 7.0, 6.8, 6.9, 6.6, 6.4, 6.5, 6.2, 6.0, 5.8, 5.9, 5.7];
  const seriesB = [11.4, 11.1, 10.8, 10.9, 10.5, 10.2, 10.4, 10.0, 9.7, 9.5, 9.6, 9.3];
  const monthLabels = ["Я", "Ф", "М", "А", "М", "И", "И", "А", "С", "О", "Н", "Д"];
  const width = 340;
  const height = 210;
  const left = 34;
  const right = 14;
  const topPad = 14;
  const bottomPad = 28;
  const px = (i) => left + (i * (width - left - right)) / 11;
  const py = (v) => topPad + ((12 - v) * (height - topPad - bottomPad)) / 8;
  const path = (values) => values.map((v, i) => (i ? "L" : "M") + px(i).toFixed(1) + " " + py(v).toFixed(1)).join("");

  let line = '<svg xmlns="http://www.w3.org/2000/svg" class="line-chart" viewBox="0 0 ' + width + " " + height + '">';
  [4, 6, 8, 10, 12].forEach((value) => {
    line += '<path d="M' + left + " " + py(value) + "H" + (width - right) + '" stroke="#eceef0" stroke-width="1"/>';
    line += '<text x="' + (left - 6) + '" y="' + (py(value) + 3.5) + '" text-anchor="end" font-family="ui-monospace,Consolas,monospace" font-size="8.5" fill="#8b929c">' + value + "%</text>";
  });
  monthLabels.forEach((label, i) => {
    if (i % 2 === 0 || i === 11) {
      line += '<text x="' + px(i) + '" y="' + (height - 8) + '" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="8.5" fill="#8b929c">' + label + "</text>";
    }
  });
  line += '<path d="' + path(seriesA) + "L" + px(11) + " " + py(4) + "L" + px(0) + " " + py(4) + 'Z" fill="rgba(27,30,34,.06)"/>';
  line += '<path d="' + path(seriesB) + '" fill="none" stroke="#8b929c" stroke-width="2" stroke-dasharray="6 5" stroke-linejoin="round"/>';
  line += '<path d="' + path(seriesA) + '" fill="none" stroke="#1b1e22" stroke-width="2.4" stroke-linejoin="round"/>';
  seriesA.forEach((value, i) => {
    line += '<circle cx="' + px(i) + '" cy="' + py(value) + '" r="2.4" fill="#1b1e22"/>';
  });
  line += '<text x="' + (px(11) - 2) + '" y="' + (py(5.7) - 9) + '" text-anchor="end" font-family="ui-monospace,Consolas,monospace" font-weight="700" font-size="10.5" fill="#1b1e22">5,7%</text>';
  line += '<text x="' + (px(11) - 2) + '" y="' + (py(9.3) - 9) + '" text-anchor="end" font-family="ui-monospace,Consolas,monospace" font-weight="700" font-size="10.5" fill="#5b636d">9,3%</text>';
  line += "</svg>";
  $("line-body").innerHTML = line;

  const typeCounts = {};
  Object.keys(OFFICE_TYPES).forEach((key) => { typeCounts[key] = 0; });
  list.forEach((listing) => { typeCounts[listing.type] += 1; });
  const typeShades = { cabinet: "#1b1e22", open: "#4d545c", meeting: "#7f8791", cowork: "#a9b0b8", floor: "#d0d4d8" };
  const total = list.length || 1;
  const circumference = 2 * Math.PI * 58;
  let offset = 0;

  let donut = '<svg xmlns="http://www.w3.org/2000/svg" class="donut-chart" width="164" height="164" viewBox="0 0 164 164">';
  donut += '<circle cx="82" cy="82" r="58" fill="none" stroke="#eef0f2" stroke-width="24"/>';
  Object.keys(OFFICE_TYPES).forEach((key) => {
    if (!typeCounts[key]) return;
    const length = (typeCounts[key] / total) * circumference;
    donut += '<circle cx="82" cy="82" r="58" fill="none" stroke="' + typeShades[key] + '" stroke-width="24" stroke-dasharray="' + (length - 2) + " " + (circumference - length + 2) + '" stroke-dashoffset="' + -offset + '"/>';
    offset += length;
  });
  donut += '<text x="82" y="78" text-anchor="middle" font-family="inherit" font-weight="700" font-size="24" fill="#1b1e22">' + list.length + "</text>";
  donut += '<text x="82" y="98" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="9" fill="#8b929c">' + plural(list.length, ["объект", "объекта", "объектов"]) + "</text></svg>";
  donut += '<div class="donut-legend">' + Object.keys(OFFICE_TYPES).map((key) =>
    '<div class="donut-legend-row"><i style="background:' + typeShades[key] + '"></i>' + OFFICE_TYPES[key].label +
    "<b>" + typeCounts[key] + "</b><small>" + Math.round((typeCounts[key] / total) * 100) + "%</small></div>"
  ).join("") + "</div>";
  $("donut-body").innerHTML = donut;
}