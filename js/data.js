const DISTRICTS = {
  presn: { name: "Пресненский", metro: "Деловой центр", cx: 330, cy: 300 },
  tver: { name: "Тверской", metro: "Тверская", cx: 480, cy: 245 },
  arbat: { name: "Арбат", metro: "Смоленская", cx: 355, cy: 405 },
  kham: { name: "Хамовники", metro: "Парк культуры", cx: 330, cy: 505 },
  zamosk: { name: "Замоскворечье", metro: "Павелецкая", cx: 520, cy: 525 },
  tagan: { name: "Таганский", metro: "Таганская", cx: 655, cy: 455 },
  basm: { name: "Басманный", metro: "Бауманская", cx: 690, cy: 300 },
  mesh: { name: "Мещанский", metro: "Проспект Мира", cx: 565, cy: 195 },
  danil: { name: "Даниловский", metro: "Тульская", cx: 520, cy: 645 },
  khor: { name: "Хорошёвский", metro: "Полежаевская", cx: 215, cy: 175 },
  sokol: { name: "Сокол", metro: "Сокол", cx: 150, cy: 95 },
  marina: { name: "Марьина Роща", metro: "Марьина Роща", cx: 520, cy: 85 }
};

const OFFICE_TYPES = {
  cabinet: { label: "Кабинет" },
  open: { label: "Open space" },
  meeting: { label: "Переговорная" },
  cowork: { label: "Коворкинг" },
  floor: { label: "Этаж / блок" }
};

const AMENITIES = {
  furniture: { label: "Мебель", icon: "chair" },
  parking: { label: "Парковка", icon: "parking" },
  kitchen: { label: "Кухня", icon: "cup" },
  meeting: { label: "Переговорные", icon: "users" },
  access24: { label: "Доступ 24/7", icon: "clock" },
  ac: { label: "Кондиционер", icon: "snow" },
  panorama: { label: "Панорамные окна", icon: "window" },
  server: { label: "Серверная", icon: "rack" }
};

const CLASS_SHADES = { "A": "#1b1e22", "B+": "#4d545c", "B": "#7f8791", "C": "#b1b8c0" };

const GRAY_SCALE = ["#1b1e22", "#343a41", "#4d545c", "#666e77", "#7f8791", "#98a0a9", "#b1b8c0", "#caced4"];

function listingImage(seed) {
  return "https://picsum.photos/seed/kvadrat-" + seed + "/640/420";
}

const RAW_LISTINGS = [
  { id: "l1", title: "БЦ «Меридиан» — этаж целиком", type: "floor", district: "presn", address: "Пресненская наб., 8", area: 320, seats: 42, floor: 4, floors: 12, cls: "A", price: 512000, rating: 4.9, reviews: 38, tags: ["hot"], amenities: ["furniture", "parking", "kitchen", "meeting", "access24", "ac", "panorama", "server"], description: "Панорамный этаж с остеклением 270° и видом на Москву-Сити. Готовая планировка: три переговорные, серверная, зона лаунж. Мебель и СКС включены в ставку.", landlord: "УК «Столица»", verified: true, availableInDays: 12, seed: 101, oldPrice: 0 },
  { id: "l2", title: "БЦ «Гранит» — open space", type: "open", district: "tver", address: "ул. Тверская, 12с1", area: 86, seats: 24, floor: 6, floors: 9, cls: "B+", price: 172000, rating: 4.7, reviews: 21, tags: [], amenities: ["furniture", "kitchen", "meeting", "ac", "access24"], description: "Светлый open space в пяти минутах от Кремля. Свежий ремонт 2026 года, тихий двор, отдельный вход для сотрудников после 22:00.", landlord: "Гранит-Инвест", verified: true, availableInDays: 6, seed: 102, oldPrice: 0 },
  { id: "l3", title: "Лофт «Фабрика»", type: "open", district: "basm", address: "Бакунинская ул., 27", area: 124, seats: 30, floor: 2, floors: 3, cls: "B", price: 148800, rating: 4.8, reviews: 44, tags: ["hot"], amenities: ["furniture", "kitchen", "access24", "panorama"], description: "Кирпичный лофт в бывшей мануфактуре: потолки 4,2 м, арочные окна, своя кофейня на первом этаже. Подходит для продуктовой команды.", landlord: "Партнёр Девелопмент", verified: true, availableInDays: 4, seed: 103, oldPrice: 169000 },
  { id: "l4", title: "Кабинет на Тверской", type: "cabinet", district: "tver", address: "ул. Тверская, 18к1", area: 18, seats: 4, floor: 3, floors: 7, cls: "B+", price: 43200, rating: 4.6, reviews: 12, tags: [], amenities: ["furniture", "ac", "access24"], description: "Тихий кабинет на четыре места во внутреннем крыле. Консьерж, пропускная система, почтовый сервис для юридического лица.", landlord: "УК «Столица»", verified: true, availableInDays: 3, seed: 104, oldPrice: 0 },
  { id: "l5", title: "Коворкинг «Точка»", type: "cowork", district: "tagan", address: "ул. Марксистская, 34", area: 210, seats: 48, floor: 1, floors: 5, cls: "B", price: 210000, rating: 4.5, reviews: 67, tags: [], amenities: ["furniture", "kitchen", "meeting", "access24", "ac"], description: "Гибкий блок на 48 мест: закреплённые столы, две переговорные и лаунж. Можно расширяться помесячно без переезда.", landlord: "Точка_Space", verified: true, availableInDays: 8, seed: 105, oldPrice: 0 },
  { id: "l6", title: "БЦ «Атлант» — блок этажа", type: "floor", district: "zamosk", address: "Кожевническая ул., 7", area: 420, seats: 56, floor: 8, floors: 10, cls: "A", price: 714000, rating: 4.8, reviews: 19, tags: [], amenities: ["furniture", "parking", "kitchen", "meeting", "access24", "ac", "panorama", "server"], description: "Флагманский блок с собственной ресепшн-зоной. Подземный паркинг, два лифта, дизель-генератор на весь этаж.", landlord: "МосЭстейт", verified: true, availableInDays: 20, seed: 106, oldPrice: 0 },
  { id: "l7", title: "Переговорная «Сити-Холл»", type: "meeting", district: "presn", address: "Пресненская наб., 10", area: 32, seats: 12, floor: 21, floors: 40, cls: "A", price: 96000, rating: 4.9, reviews: 52, tags: ["hot"], amenities: ["furniture", "ac", "panorama", "access24"], description: "Переговорная на 12 персон с видом на набережную: экран 98 дюймов, ВКС-оборудование, кофе-поинт. Помесячная аренда для представительских функций.", landlord: "УК «Столица»", verified: true, availableInDays: 5, seed: 107, oldPrice: 0 },
  { id: "l8", title: "Кабинет у Смоленской", type: "cabinet", district: "arbat", address: "ул. Арбат, 24", area: 22, seats: 5, floor: 2, floors: 6, cls: "B", price: 39600, rating: 4.4, reviews: 9, tags: [], amenities: ["furniture", "ac"], description: "Кабинет в сталинке после капремонта: высокие потолки, новый паркет, окна во двор. Подходит для юристов и консультантов.", landlord: "Марина К.", verified: false, availableInDays: 7, seed: 108, oldPrice: 0 },
  { id: "l9", title: "Open space «Хамовники»", type: "open", district: "kham", address: "Большой Саввинский пер., 9", area: 96, seats: 22, floor: 3, floors: 8, cls: "B+", price: 182400, rating: 4.7, reviews: 16, tags: ["new"], amenities: ["furniture", "kitchen", "meeting", "ac", "panorama"], description: "Новый блок в тихом переулке у набережной. Панорамное остекление в пол, кухня-остров, душ для велосипедистов.", landlord: "Партнёр Девелопмент", verified: true, availableInDays: 9, seed: 109, oldPrice: 0 },
  { id: "l10", title: "Кабинет в БЦ «Тульский»", type: "cabinet", district: "danil", address: "ул. Тульская, 10к2", area: 26, seats: 6, floor: 5, floors: 9, cls: "B", price: 33800, rating: 4.3, reviews: 11, tags: [], amenities: ["furniture", "kitchen", "parking"], description: "Кабинет на шесть мест с мебелью и сейфом. Столовая в здании, наземная парковка для гостей.", landlord: "Тульский Двор", verified: true, availableInDays: 10, seed: 110, oldPrice: 0 },
  { id: "l11", title: "Лофт «Депо»", type: "open", district: "khor", address: "ул. 3-я Хорошёвская, 12", area: 142, seats: 34, floor: 2, floors: 4, cls: "B", price: 156200, rating: 4.6, reviews: 28, tags: [], amenities: ["furniture", "kitchen", "access24", "parking"], description: "Пространство в бывшем трамвайном депо: фермы, второй свет, грузовой лифт. Летом доступна терраса на крыше.", landlord: "Депо Групп", verified: true, availableInDays: 14, seed: 111, oldPrice: 178000 },
  { id: "l12", title: "Этаж «Проспект 40»", type: "floor", district: "mesh", address: "Проспект Мира, 40", area: 380, seats: 48, floor: 7, floors: 11, cls: "B+", price: 532000, rating: 4.7, reviews: 14, tags: [], amenities: ["furniture", "parking", "kitchen", "meeting", "ac", "server"], description: "Этаж свободной планировки с готовым ядром коммуникаций. Можно делить на блоки от 60 м² — арендуем целиком или частями.", landlord: "МосЭстейт", verified: true, availableInDays: 25, seed: 112, oldPrice: 0 },
  { id: "l13", title: "Кабинет «Арбатский»", type: "cabinet", district: "arbat", address: "Гоголевский б-р, 17", area: 15, seats: 3, floor: 4, floors: 6, cls: "A", price: 52500, rating: 4.8, reviews: 23, tags: ["hot"], amenities: ["furniture", "ac", "access24", "panorama"], description: "Представительский кабинет в особняке: лепнина, дубовые панели, вид на бульвар. Отдельный вход с парадной лестницы.", landlord: "Особняк-Менеджмент", verified: true, availableInDays: 4, seed: 113, oldPrice: 0 },
  { id: "l14", title: "Коворкинг «Штаб»", type: "cowork", district: "basm", address: "ул. Бауманская, 58", area: 180, seats: 40, floor: 3, floors: 5, cls: "B", price: 162000, rating: 4.4, reviews: 35, tags: [], amenities: ["furniture", "kitchen", "meeting", "access24"], description: "Блок рядом с технопарком: 40 закреплённых мест, скайп-кабины, принт-зона. Комьюнити IT-команд и еженедельные митапы.", landlord: "Штаб Space", verified: true, availableInDays: 11, seed: 114, oldPrice: 0 },
  { id: "l15", title: "Open space «Сокол»", type: "open", district: "sokol", address: "Ленинградский пр-т, 74к1", area: 74, seats: 18, floor: 4, floors: 9, cls: "B", price: 81400, rating: 4.2, reviews: 8, tags: ["new"], amenities: ["furniture", "kitchen", "parking"], description: "Бюджетный open space у метро Сокол. Свежая мебель, кухня, охраняемая парковка во дворе.", landlord: "Северный Квартал", verified: false, availableInDays: 6, seed: 115, oldPrice: 0 },
  { id: "l16", title: "Переговорная «Таганка»", type: "meeting", district: "tagan", address: "ул. Таганская, 26", area: 24, seats: 10, floor: 2, floors: 5, cls: "B+", price: 52800, rating: 4.6, reviews: 17, tags: [], amenities: ["furniture", "ac", "access24"], description: "Переговорная на 10 персон: стол-трансформер, маркерные стены, проектор. Удобно для регулярных стратсессий.", landlord: "Точка_Space", verified: true, availableInDays: 5, seed: 116, oldPrice: 0 },
  { id: "l17", title: "БЦ «Роща» — open space", type: "open", district: "marina", address: "ул. Сущёвский Вал, 43", area: 112, seats: 26, floor: 6, floors: 12, cls: "B+", price: 145600, rating: 4.5, reviews: 13, tags: [], amenities: ["furniture", "kitchen", "meeting", "parking", "ac"], description: "Светлый блок с двумя переговорными и лаунж-зоной. Фитнес и столовая в здании, велопарковка.", landlord: "Роща Девелопмент", verified: true, availableInDays: 16, seed: 117, oldPrice: 0 },
  { id: "l18", title: "Кабинет «Павелецкий»", type: "cabinet", district: "zamosk", address: "Павелецкая пл., 2с3", area: 20, seats: 4, floor: 3, floors: 9, cls: "B+", price: 44000, rating: 4.5, reviews: 10, tags: [], amenities: ["furniture", "ac", "access24"], description: "Кабинет с видом на площадь, шумоизоляция 2026 года. Аэроэкспресс в трёх минутах — удобно для разъездных команд.", landlord: "УК «Столица»", verified: true, availableInDays: 7, seed: 118, oldPrice: 0 },
  { id: "l19", title: "БЦ «Вектор» — open space", type: "open", district: "presn", address: "ул. 2-я Звенигородская, 13", area: 156, seats: 36, floor: 15, floors: 32, cls: "A", price: 327600, rating: 4.8, reviews: 26, tags: [], amenities: ["furniture", "parking", "kitchen", "meeting", "access24", "ac", "panorama", "server"], description: "Блок на 36 мест с панорамой на Сити. Два входа, собственная серверная, электрическая мощность до 15 кВт на блок.", landlord: "МосЭстейт", verified: true, availableInDays: 18, seed: 119, oldPrice: 0 },
  { id: "l20", title: "Этаж «Фабрика-Юг»", type: "floor", district: "danil", address: "Даниловская наб., 6", area: 510, seats: 64, floor: 2, floors: 4, cls: "B", price: 561000, rating: 4.3, reviews: 7, tags: [], amenities: ["furniture", "parking", "kitchen", "access24"], description: "Целый этаж в креативном кластере у набережной. Открытые террасы, фудкорт и амфитеатр на территории.", landlord: "Депо Групп", verified: true, availableInDays: 30, seed: 120, oldPrice: 640000 },
  { id: "l21", title: "Кабинет «Чистые пруды»", type: "cabinet", district: "basm", address: "Чистопрудный б-р, 14с2", area: 17, seats: 4, floor: 3, floors: 6, cls: "B", price: 30600, rating: 4.5, reviews: 15, tags: [], amenities: ["furniture", "ac"], description: "Уютный кабинет в доходном доме у пруда. Тихие соседи, круглосуточный доступ, кофе-машина на этаже.", landlord: "Марина К.", verified: false, availableInDays: 5, seed: 121, oldPrice: 0 },
  { id: "l22", title: "Коворкинг «Платформа»", type: "cowork", district: "mesh", address: "ул. Гиляровского, 39", area: 240, seats: 52, floor: 5, floors: 8, cls: "B+", price: 264000, rating: 4.6, reviews: 41, tags: ["new"], amenities: ["furniture", "kitchen", "meeting", "access24", "ac", "server"], description: "Новый коворкинг-блок: 52 места, три переговорные, подкаст-студия. Гибкие условия от трёх месяцев.", landlord: "Платформа Space", verified: true, availableInDays: 9, seed: 122, oldPrice: 0 }
];

function buildListing(raw, index) {
  const district = DISTRICTS[raw.district];
  const random = prng(raw.seed);
  return Object.assign({}, raw, {
    image: listingImage(raw.seed),
    metro: { name: district.metro, walk: 3 + Math.floor(random() * 10) },
    utilsIncluded: random() > 0.55,
    views: 20 + Math.floor(random() * 160),
    coords: { x: district.cx + (random() * 48 - 24), y: district.cy + (random() * 40 - 20) },
    createdAt: Date.now() - (24 - (raw.seed % 24)) * 2 * 86400000 - index * 3600000,
    mine: false
  });
}

const seedListings = RAW_LISTINGS.map(buildListing);