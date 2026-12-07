(function () {
  "use strict";

  const game = globalThis.P3000 = globalThis.P3000 || {};
  const DAY = 86_400_000;
  const MAX_INVENTORY = 140;
  const MAX_RANK = 25;
  const MAX_FORGE = 5;
  let lootSequence = 0;

  const RARITIES = [
    { name: "Обычная", color: "#d2d3d8", factor: 1, weight: 52 },
    { name: "Необычная", color: "#9ddc60", factor: 1.45, weight: 27 },
    { name: "Редкая", color: "#75ccf8", factor: 2, weight: 13 },
    { name: "Эпическая", color: "#c796f8", factor: 3, weight: 5.7 },
    { name: "Легендарная", color: "#ffc673", factor: 4.5, weight: 1.9 },
    { name: "Мифическая", color: "#ff818b", factor: 7, weight: 0.4 }
  ];

  const SLOTS = [
    { id: "weapon", name: "Оружие", stat: "click", effect: "урон клика", items: ["Мехи перегара", "Труба громогласия", "Жезл бобового грома", "Аккордеон утечки"] },
    { id: "pants", name: "Шаровары", stat: "gold", effect: "золото", items: ["Шаровары контрабандиста", "Портки склепокопа", "Золотые рейтузы", "Штаны с аварийным выходом"] },
    { id: "armor", name: "Броня", stat: "damage", effect: "весь урон", items: ["Кираса из бочек", "Костяной мундир", "Доспех из котлов", "Жилет из трёх дуршлагов"] },
    { id: "gloves", name: "Перчатки", stat: "crit", effect: "шанс крита", items: ["Рукавицы шулера", "Перчатки салютчика", "Митенки пустошей", "Варежки для горячего пшика"] },
    { id: "boots", name: "Обувь", stat: "speed", effect: "скорость атак", items: ["Сапоги попутного ветра", "Скороходы из склепа", "Тапки на реактивной тяге", "Валенки заднего хода"] },
    { id: "amulet", name: "Амулет", stat: "skill", effect: "сила умений", items: ["Медальон котельщика", "Печать тихого взрыва", "Амулет гиблой бани", "Подвеска с запасной фасолиной"] },
    { id: "relic", name: "Талисман", stat: "dps", effect: "урон команды", items: ["Зуб первого гоблина", "Талисман дружины", "Катушка командного духа", "Пробка от командирского термоса"] }
  ];

  const AFFIXES = [
    { id: "valve", name: "Клапан-жадина", stat: "pressureGain", rate: 0.24, effect: "набор давления от обычного пука", flavor: "Даже воздух сдачу не получает." },
    { id: "nozzle", name: "Сопло чихнувшего дракона", stat: "gasDamage", rate: 0.22, effect: "урон заряженных пук-атак", flavor: "На заводе обещали, что это кашель." },
    { id: "starter", name: "Закваска из склепа", stat: "poison", rate: 0.28, effect: "периодический урон ядом", flavor: "Шевелится, даже когда про неё забыли." },
    { id: "wick", name: "Фитиль наизнанку", stat: "cooldown", rate: 0.12, effect: "сокращение перезарядки способностей", flavor: "Сначала взрывается, потом догорает." },
    { id: "pocket", name: "Карман без показаний", stat: "loot", rate: 0.06, effect: "шанс найти экипировку", flavor: "В протоколе числится пустым." },
    { id: "crown-breaker", name: "Открывашка для корон", stat: "bossDamage", rate: 0.2, effect: "урон по боссам", flavor: "Производитель не советует использовать на банках." }
  ];
  const affixById = new Map(AFFIXES.map(affix => [affix.id, affix]));

  const ARTIFACTS = [
    { id: "bell", name: "Колокол тихой паники", stat: "damage", effect: "весь урон", rate: 0.09 },
    { id: "purse", name: "Кошель без дна", stat: "gold", effect: "золото", rate: 0.1 },
    { id: "fuse", name: "Вечный фитиль", stat: "click", effect: "урон клика", rate: 0.13 },
    { id: "banner", name: "Знамя сквозняка", stat: "dps", effect: "урон команды", rate: 0.12 },
    { id: "coal", name: "Уголь из первой котельной", stat: "skill", effect: "сила умений", rate: 0.1 },
    { id: "crown", name: "Корона неприличий", stat: "boss", effect: "награды за боссов", rate: 0.13 },
    { id: "lens", name: "Линза слабого места", stat: "crit", effect: "шанс крита", rate: 0.01 },
    { id: "spring", name: "Пружина попутного ветра", stat: "speed", effect: "скорость атак", rate: 0.08 }
  ];

  const TREE = [
    { id: "damage", name: "Генератор перегара", effect: "весь урон", rate: 0.18, cost: 2 },
    { id: "gold", name: "Монетный клапан", effect: "золото", rate: 0.2, cost: 2 },
    { id: "click", name: "Ручной компрессор", effect: "урон клика", rate: 0.24, cost: 3 },
    { id: "dps", name: "Заводской хор", effect: "урон команды", rate: 0.26, cost: 3 },
    { id: "skill", name: "Форсажная камера", effect: "сила умений", rate: 0.22, cost: 4 },
    { id: "boss", name: "Королевский оброк", effect: "награды за боссов", rate: 0.24, cost: 4 }
  ];

  const SHOP = [
    { id: "gear-cache", name: "Трофейный сундук", desc: "Снаряжение редкого качества или выше", currency: "diamonds", cost: 7 },
    { id: "royal-cache", name: "Королевский сундук", desc: "Снаряжение эпического качества или выше", currency: "diamonds", cost: 18 },
    { id: "coin-cache", name: "Мешок золота", desc: "Золото по текущему этапу кампании", currency: "diamonds", cost: 4 },
    { id: "scroll-bundle", name: "Тайные свитки", desc: "Четыре свитка для усиления артефактов", currency: "diamonds", cost: 8 },
    { id: "tool-satchel", name: "Жестянка с чужими винтами", desc: "Шесть деталей для мастерской", currency: "gold", cost: 110 },
    { id: "scrap-cache", name: "Сундук старьёвщика", desc: "Снаряжение любого качества", currency: "gold", cost: 170 }
  ];

  const DAILY = [
    { gold: 70, diamonds: 3 }, { gold: 110, scrolls: 2 }, { gold: 160, diamonds: 4 },
    { gold: 220, scrolls: 3 }, { gold: 290, diamonds: 6 }, { gold: 380, scrolls: 4 },
    { gold: 500, diamonds: 9, scrolls: 5 }
  ];

  const QUESTS = [
    { id: "daily-kills", period: "daily", name: "Уборка после смены", desc: "Одолей 24 противника", field: "kills", target: 24, reward: { gold: 220, diamonds: 2 } },
    { id: "daily-clicks", period: "daily", name: "Ручной режим", desc: "Попади по монстрам 60 раз вручную", field: "clicks", target: 60, reward: { diamonds: 2, scrolls: 1 } },
    { id: "daily-skills", period: "daily", name: "Проветривание", desc: "Примени 6 способностей", field: "skills", target: 6, reward: { gold: 260, scrolls: 2 } },
    { id: "daily-bosses", period: "daily", name: "Боссу на ковёр", desc: "Одолей 1 босса", field: "bosses", target: 1, reward: { diamonds: 3, scrolls: 2 } },
    { id: "weekly-kills", period: "weekly", name: "Санитарная неделя", desc: "Одолей 240 противников", field: "kills", target: 240, reward: { gold: 1800, diamonds: 8 } },
    { id: "weekly-bosses", period: "weekly", name: "Смена начальства", desc: "Одолей 8 боссов", field: "bosses", target: 8, reward: { diamonds: 12, scrolls: 6 } },
    { id: "weekly-modes", period: "weekly", name: "Гастрольный тур", desc: "Пройди 4 вылазки", field: "modes", target: 4, reward: { diamonds: 8, scrolls: 8 } },
    { id: "weekly-critical", period: "weekly", name: "Точно в печёнку", desc: "Нанеси 85 критических ударов", field: "critical", target: 85, reward: { gold: 1600, scrolls: 6 } }
  ];

  const ACHIEVEMENTS = [
    { id: "first-kill", name: "Первый выхлоп", desc: "Одолей первого монстра", field: "kills", target: 1, reward: { gold: 30, diamonds: 1 } },
    { id: "hundred-kills", name: "Мест в склепе нет", desc: "Одолей 100 монстров", field: "kills", target: 100, reward: { diamonds: 6, scrolls: 3 } },
    { id: "thousand-kills", name: "Запись на экзорцизм", desc: "Одолей 1 000 монстров", field: "kills", target: 1000, reward: { diamonds: 24, scrolls: 12 } },
    { id: "first-boss", name: "Корона на полу", desc: "Одолей первого босса", field: "bosses", target: 1, reward: { diamonds: 6, scrolls: 2 } },
    { id: "clicks", name: "Мастер ручного насоса", desc: "Попади по монстрам 500 раз вручную", field: "clicks", target: 500, reward: { diamonds: 8, scrolls: 4 } },
    { id: "first-mode", name: "Первый выход", desc: "Победи в одном из дополнительных режимов", field: "modes", target: 1, reward: { diamonds: 5, scrolls: 3 } },
    { id: "final-boss", name: "Вентиляция трона", desc: "Одолей Великого Зажимателя", field: "finalBoss", target: 1, reward: { diamonds: 30, scrolls: 15 } },
    { id: "first-prestige", name: "Снова в трубу", desc: "Впервые выполни престиж", field: "prestiges", target: 1, reward: { crystals: 2, scrolls: 3 } },
    { id: "collection", name: "Полный чулан", desc: "Собери 8 разных артефактов", field: "artifacts", target: 8, reward: { diamonds: 14, scrolls: 10 } },
    { id: "salvage", name: "Это был нужный болт", desc: "Разбери 8 предметов на детали", field: "salvaged", target: 8, reward: { scrap: 6, diamonds: 3 } },
    { id: "temper", name: "Гарантия испарилась", desc: "Усиль экипировку 5 раз в мастерской", field: "tempered", target: 5, reward: { scrap: 8, scrolls: 3 } },
    { id: "reroll", name: "Мастеру виднее", desc: "Перекуй свойство предмета 3 раза", field: "rerolled", target: 3, reward: { scrap: 6, diamonds: 6 } }
  ];

  const CURRENCIES = {
    gold: { other: "золота" },
    diamonds: { one: "алмаз", few: "алмаза", many: "алмазов" },
    crystals: { one: "кристалл", few: "кристалла", many: "кристаллов" },
    scrolls: { one: "свиток", few: "свитка", many: "свитков" },
    scrap: { one: "деталь", few: "детали", many: "деталей" }
  };
  const plurals = new Intl.PluralRules("ru-RU");
  const effects = (rate, label) => `+${Math.round(rate * 100)}${label === "шанс крита" ? " п.п." : "%"} · ${label}`;

  function credit(state, reward) {
    const granted = {};
    for (const [currency, amount] of Object.entries(reward)) {
      const current = state[currency] || 0;
      state[currency] = Math.min(Number.MAX_SAFE_INTEGER, current + Math.floor(amount));
      if (state[currency] > current) granted[currency] = state[currency] - current;
    }
    return granted;
  }

  function currencyName(id, amount) {
    const forms = CURRENCIES[id];
    return forms?.[plurals.select(amount)] || forms?.other || forms?.many || "";
  }

  function rewardText(reward) {
    return Object.entries(reward).filter(([id, amount]) => CURRENCIES[id] && amount > 0)
      .map(([id, amount]) => `${amount.toLocaleString("ru-RU")} ${currencyName(id, amount)}`).join(" · ");
  }

  function dayIndex(now) {
    const date = new Date(now);
    return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY);
  }

  function periodStamp(period, now) {
    const day = dayIndex(now);
    return period === "daily" ? day : day - ((day + 3) % 7);
  }

  function currentPeriod(state, id, now) {
    const stamp = periodStamp(id, now);
    let period = state.periods[id];
    if (!period || period.stamp < stamp) period = state.periods[id] = { stamp, counts: {}, claimed: {} };
    return period;
  }

  function record(state, field, amount = 1, now = Date.now()) {
    const total = state.records[field] || 0;
    state.records[field] = Math.min(Number.MAX_SAFE_INTEGER, total + amount);
    for (const id of ["daily", "weekly"]) {
      const { counts } = currentPeriod(state, id, now);
      counts[field] = Math.min(Number.MAX_SAFE_INTEGER, (counts[field] || 0) + amount);
    }
  }

  function daily(state, now = Date.now()) {
    const day = dayIndex(now);
    const available = day > state.daily.last;
    const consecutive = state.daily.last === day - 1;
    const streak = available ? (consecutive ? state.daily.streak + 1 : 1) : Math.max(1, state.daily.streak);
    const index = (streak - 1) % DAILY.length;
    const reward = DAILY[index];
    return {
      id: "daily", name: "Ежедневный подарок", desc: `Серия ${streak} · день ${index + 1} из ${DAILY.length}`,
      label: available ? "Забрать" : "Получено", available, claimed: !available, streak, reward, rewardText: rewardText(reward)
    };
  }

  function claimDaily(state, now = Date.now()) {
    const item = daily(state, now);
    if (!item.available) return false;
    state.daily = { last: dayIndex(now), streak: item.streak };
    return credit(state, item.reward);
  }

  function objective(item, amount, claimed) {
    const current = Math.min(item.target, amount || 0);
    return { ...item, current, progress: current, claimed, available: current >= item.target && !claimed,
      label: claimed ? "Получено" : "Забрать", rewardText: rewardText(item.reward) };
  }

  function listQuests(state, period, now = Date.now()) {
    if (period !== "daily" && period !== "weekly") return [];
    const progress = currentPeriod(state, period, now);
    return QUESTS.filter(item => item.period === period)
      .map(item => objective(item, progress.counts[item.field], Boolean(progress.claimed[item.id])));
  }

  function claimQuest(state, id, now = Date.now()) {
    const definition = QUESTS.find(item => item.id === id);
    if (!definition) return false;
    const item = listQuests(state, definition.period, now).find(row => row.id === id);
    if (!item.available) return false;
    currentPeriod(state, definition.period, now).claimed[id] = true;
    return credit(state, item.reward);
  }

  function listAchievements(state) {
    const artifactCount = ARTIFACTS.filter(item => state.artifacts[item.id] > 0).length;
    const amounts = { ...state.records, artifacts: artifactCount, finalBoss: Math.max(state.records.finalBoss || 0, state.bosses[4] || 0) };
    return ACHIEVEMENTS.map(item => objective(item, amounts[item.field], Boolean(state.claimed[item.id])));
  }

  function claimAchievement(state, id) {
    const item = listAchievements(state).find(row => row.id === id);
    if (!item?.available) return false;
    state.claimed[id] = true;
    return credit(state, item.reward);
  }

  function priceGear(item) {
    return Math.round((5 + item.level * 2.8) * RARITIES[item.rarity].factor);
  }

  function scrapValue(item) {
    return 2 + item.rarity * 2 + Math.floor(item.level / 12) + (item.forgeRank || 0);
  }

  function pickAffix(rng, exclude = "") {
    const choices = AFFIXES.filter(affix => affix.id !== exclude);
    return choices[Math.min(choices.length - 1, Math.floor(rng() * choices.length))].id;
  }

  function gearPower(item) {
    return item.power * (1 + 0.18 * (item.forgeRank || 0));
  }

  function affixPower(item, affix) {
    return affix.rate * (0.75 + 0.15 * item.rarity) * (1 + 0.12 * (item.forgeRank || 0));
  }

  function rollGear(stage, minimum = 0, rng = Math.random) {
    const level = Math.min(50, Math.max(1, stage));
    const slot = Math.min(SLOTS.length - 1, Math.floor(rng() * SLOTS.length));
    const type = SLOTS[slot];
    const total = RARITIES.slice(minimum).reduce((sum, rarity) => sum + rarity.weight, 0);
    let draw = rng() * total;
    let rarity = minimum;
    while (rarity < RARITIES.length - 1 && draw >= RARITIES[rarity].weight) draw -= RARITIES[rarity++].weight;
    const name = type.items[Math.min(type.items.length - 1, Math.floor(rng() * type.items.length))];
    const scale = type.stat === "crit" ? 0.3 : 1;
    const power = Number(((0.038 + level * 0.004) * RARITIES[rarity].factor * scale).toFixed(4));
    const id = globalThis.crypto?.randomUUID?.() || `gear-${Date.now().toString(36)}-${(++lootSequence).toString(36)}`;
    const affix = rarity >= 2 || (rarity === 1 && rng() < 0.3) ? pickAffix(rng) : "";
    return { id, slot, name, rarity, level, power, forgeRank: 0, affix };
  }

  function giveGear(state, item) {
    if (state.inventory.length >= MAX_INVENTORY) return { ...credit(state, { gold: priceGear(item) }), overflow: item.name };
    state.inventory.push(item);
    return { item };
  }

  function gearRow(state, item, equipped) {
    const slot = SLOTS[item.slot];
    const rarity = RARITIES[item.rarity];
    const affix = affixById.get(item.affix);
    const forgeRank = item.forgeRank || 0;
    const maxed = forgeRank >= MAX_FORGE;
    const upgradeCost = maxed ? 0 : 3 + item.rarity * 2 + forgeRank * 3 + Math.floor(item.level / 15);
    const rerollCost = 6 + item.rarity * 2 + Math.floor(item.level / 12);
    const rate = affix ? Math.round(affixPower(item, affix) * 100) : 0;
    const suffix = affix?.stat === "loot" ? " п.п." : "%";
    return { ...item, desc: effects(gearPower(item), slot.effect), slotName: slot.name, icon: slot.id,
      rarityName: rarity.name, color: rarity.color, equipped, cost: priceGear(item), currency: "gold", available: true,
      forgeRank, maxForge: MAX_FORGE, maxed, upgradeCost, upgradeAvailable: !maxed && state.scrap >= upgradeCost,
      rerollCost, rerollAvailable: state.scrap >= rerollCost, scrapValue: scrapValue(item),
      affixName: affix?.name || "", affixDesc: affix ? `+${rate}${suffix} · ${affix.effect}` : "", affixFlavor: affix?.flavor || "",
      label: equipped ? "Снять" : "Надеть" };
  }

  function listGear(state) {
    const worn = Object.values(state.equipped).map(item => gearRow(state, item, true));
    const inventory = [...state.inventory].sort((a, b) => b.rarity - a.rarity || b.level - a.level || b.forgeRank - a.forgeRank);
    return [...worn, ...inventory.map(item => gearRow(state, item, false))];
  }

  function equip(state, id) {
    const index = state.inventory.findIndex(item => item.id === id);
    if (index < 0) return false;
    const [item] = state.inventory.splice(index, 1);
    const opposite = state.equipped[item.slot];
    if (opposite) state.inventory.push(opposite);
    state.equipped[item.slot] = item;
    return true;
  }

  function unequip(state, slot) {
    if (!Object.hasOwn(state.equipped, slot) || state.inventory.length >= MAX_INVENTORY) return false;
    state.inventory.push(state.equipped[slot]);
    delete state.equipped[slot];
    return true;
  }

  function sell(state, id) {
    const index = state.inventory.findIndex(item => item.id === id);
    if (index < 0) return false;
    const [item] = state.inventory.splice(index, 1);
    return credit(state, { gold: priceGear(item) });
  }

  function salvageGear(state, id) {
    const index = state.inventory.findIndex(item => item.id === id);
    if (index < 0) return false;
    const [item] = state.inventory.splice(index, 1);
    record(state, "salvaged");
    return { ...credit(state, { scrap: scrapValue(item) }), count: 1 };
  }

  const isPlain = item => item.rarity < 2 && !item.forgeRank && !item.affix;

  function commonSalvageCount(state) {
    return state.inventory.filter(isPlain).length;
  }

  function salvageCommon(state) {
    const plain = state.inventory.filter(isPlain);
    if (!plain.length) return false;
    state.inventory = state.inventory.filter(item => !isPlain(item));
    record(state, "salvaged", plain.length);
    const scrap = plain.reduce((sum, item) => sum + scrapValue(item), 0);
    return { ...credit(state, { scrap }), count: plain.length };
  }

  function findGear(state, id) {
    const worn = Object.values(state.equipped).find(item => item.id === id);
    if (worn) return { item: worn, equipped: true };
    const item = state.inventory.find(item => item.id === id);
    return item ? { item, equipped: false } : null;
  }

  function temperGear(state, id) {
    const found = findGear(state, id);
    if (!found) return false;
    const { item, equipped } = found;
    const row = gearRow(state, item, equipped);
    if (!row.upgradeAvailable) return false;
    state.scrap -= row.upgradeCost;
    item.forgeRank = row.forgeRank + 1;
    record(state, "tempered");
    return { item: gearRow(state, item, equipped) };
  }

  function rerollGear(state, id, rng = Math.random) {
    const found = findGear(state, id);
    if (!found) return false;
    const { item, equipped } = found;
    const row = gearRow(state, item, equipped);
    if (!row.rerollAvailable) return false;
    const affix = pickAffix(rng, item.affix);
    state.scrap -= row.rerollCost;
    item.affix = affix;
    record(state, "rerolled");
    return { item: gearRow(state, item, equipped), affix: affixById.get(affix).name };
  }

  function goldCache(state) {
    return Math.floor(400 * 1.2 ** (state.bestStage - 1));
  }

  function listShop(state) {
    return SHOP.map(item => {
      const grows = item.id === "scrap-cache" || item.id === "tool-satchel";
      const cost = grows ? Math.floor(item.cost * 1.22 ** (state.bestStage - 1)) : item.cost;
      const gear = item.id !== "coin-cache" && item.id.endsWith("cache");
      const space = !gear || state.inventory.length < MAX_INVENTORY;
      const desc = item.id === "coin-cache" ? rewardText({ gold: goldCache(state) }) : space ? item.desc : "Инвентарь заполнен";
      return { ...item, cost, desc, available: space && state[item.currency] >= cost, label: "Купить" };
    });
  }

  function buy(state, id, rng = Math.random) {
    const item = listShop(state).find(row => row.id === id);
    if (!item?.available) return false;
    state[item.currency] -= item.cost;
    if (id === "coin-cache") return credit(state, { gold: goldCache(state) });
    if (id === "scroll-bundle") return credit(state, { scrolls: 4 });
    if (id === "tool-satchel") return credit(state, { scrap: 6 });
    const minimum = { "gear-cache": 2, "royal-cache": 3, "scrap-cache": 0 }[id];
    return giveGear(state, rollGear(state.bestStage, minimum, rng));
  }

  function listArtifacts(state) {
    return ARTIFACTS.map(item => {
      const level = state.artifacts[item.id] || 0;
      const cost = level >= MAX_RANK ? 0 : Math.ceil(5 * 1.55 ** level);
      return { ...item, level, cost, currency: "scrolls", desc: effects(item.rate, item.effect),
        available: cost > 0 && state.scrolls >= cost, claimed: level > 0,
        label: level >= MAX_RANK ? "Максимум" : level > 0 ? "Усилить" : "Открыть" };
    });
  }

  function upgradeArtifact(state, id) {
    const item = listArtifacts(state).find(row => row.id === id);
    if (!item?.available) return false;
    state.scrolls -= item.cost;
    state.artifacts[id] = item.level + 1;
    return true;
  }

  function prestigeGain(state) {
    if (!state.bosses[0] && state.bestStage <= 10) return 0;
    const rank = Math.max(1, (state.bestStage - 1 + Number(Boolean(state.bosses[4]))) / 10);
    return Math.floor(4 * rank ** 1.55);
  }

  function prestige(state) {
    const amount = prestigeGain(state);
    if (!amount) return 0;
    state.records.bestStage = Math.max(state.records.bestStage || 1, state.bestStage);
    state.records.finalBoss = Math.max(state.records.finalBoss || 0, state.bosses[4] || 0);
    record(state, "prestiges");
    Object.assign(state, game.State.emptyRun());
    credit(state, { crystals: amount });
    return amount;
  }

  function listPrestige(state) {
    const unlocked = state.records.prestiges > 0 || prestigeGain(state) > 0 || state.crystals > 0;
    return TREE.map(item => {
      const level = state.tree[item.id] || 0;
      const cost = level >= MAX_RANK ? 0 : Math.ceil(item.cost * 1.68 ** level);
      return { ...item, level, desc: effects(item.rate, item.effect), cost, currency: "crystals",
        available: unlocked && cost > 0 && state.crystals >= cost, label: cost ? "Усилить" : "Максимум" };
    });
  }

  function upgradePrestige(state, id) {
    const item = listPrestige(state).find(row => row.id === id);
    if (!item?.available) return false;
    state.crystals -= item.cost;
    state.tree[id] = item.level + 1;
    return true;
  }

  function bonuses(state) {
    const bonus = { damage: 0, gold: 0, click: 0, dps: 0, skill: 0, boss: 0, crit: 0, critMult: 0, speed: 0,
      pressureGain: 0, gasDamage: 0, poison: 0, cooldown: 0, loot: 0, bossDamage: 0 };
    for (const item of Object.values(state.equipped)) {
      bonus[SLOTS[item.slot].stat] += gearPower(item);
      const affix = affixById.get(item.affix);
      if (affix) bonus[affix.stat] += affixPower(item, affix);
    }
    for (const item of ARTIFACTS) bonus[item.stat] += (state.artifacts[item.id] || 0) * item.rate;
    for (const item of TREE) bonus[item.id] += (state.tree[item.id] || 0) * item.rate;
    return bonus;
  }

  function discoverArtifact(state, rng) {
    const remaining = ARTIFACTS.filter(item => !state.artifacts[item.id]);
    if (!remaining.length) return credit(state, { scrolls: 3 });
    const item = remaining[Math.min(remaining.length - 1, Math.floor(rng() * remaining.length))];
    state.artifacts[item.id] = 1;
    return { artifact: item.name };
  }

  function reward(state, event, rng = Math.random) {
    const stage = Math.max(1, event.stage || state.stage);
    if (event.kind === "mode") {
      if (!event.completed) return {};
      const key = `mode-loot-${event.modeId}`;
      const firstClear = !state.claimed[key];
      state.claimed[key] = true;
      const result = giveGear(state, rollGear(stage, event.modeId === "siege" ? 3 : 1, rng));
      return firstClear || rng() < 0.15 ? { ...result, ...discoverArtifact(state, rng) } : result;
    }
    if (event.kind !== "kill" || event.looting === false) return {};
    if (!event.boss) return rng() < Math.min(0.65, 0.09 + (event.looting || 0)) ? giveGear(state, rollGear(stage, 0, rng)) : {};
    const world = event.worldIndex ?? 0;
    const multiplier = 1 + bonuses(state).boss;
    const result = { ...credit(state, { scrolls: (2 + world) * multiplier }), ...giveGear(state, rollGear(stage, 2, rng)) };
    if (world === 4 && event.completed && !event.modeId) state.records.finalBoss = (state.records.finalBoss || 0) + 1;
    const firstCampaignBoss = !event.modeId && state.bosses[world] === 1;
    if (!firstCampaignBoss && rng() >= 0.2) return result;
    const artifact = discoverArtifact(state, rng);
    return { ...result, ...artifact, scrolls: (result.scrolls || 0) + (artifact.scrolls || 0) };
  }

  game.Meta = Object.freeze({
    bonuses, record, reward, currencyName, rewardText, daily, claimDaily, listQuests, claimQuest, listAchievements, claimAchievement,
    listShop, buy, listGear, equip, unequip, sell, salvageGear, salvageCommon, commonSalvageCount, temperGear, rerollGear,
    listArtifacts, upgradeArtifact,
    prestigeGain, prestige, listPrestige, upgradePrestige
  });
}());
