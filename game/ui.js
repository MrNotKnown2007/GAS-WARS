(() => {
  "use strict";

  const { Data, State, Meta, Combat, Audio, Scene, WorldMap, FormationUI } = globalThis.P3000;
  const byId = id => document.getElementById(id);
  const dom = {
    arena: byId("arena"), units: byId("battle-units"),
    label: byId("battle-label"), stage: byId("stage-number"), trail: byId("stage-trail"),
    enemy: byId("enemy-name"), kicker: byId("enemy-kicker"), timer: byId("boss-timer"),
    hp: byId("enemy-health"), hpNumber: byId("hp-number"), hpFill: byId("hp-fill"), progress: byId("enemy-progress"),
    battleAction: byId("battle-action"), fart: byId("fart-button"), fartLabel: byId("fart-button-label"),
    pressure: byId("pressure"), pressureFill: byId("pressure-fill"), pressureValue: byId("pressure-value"),
    gasList: byId("gas-list"), gasDetail: byId("gas-detail"), combo: byId("gas-combo"), chargeTip: byId("charge-tip"),
    speech: byId("battle-speech"), speaker: byId("speech-speaker"), line: byId("speech-line"),
    bossSignal: byId("boss-signal"),
    encounter: byId("encounter-banner"),
    world: byId("current-world"), worldNumber: byId("world-number"),
    click: byId("stat-click"), dps: byId("stat-dps"), count: byId("squad-count"),
    skillList: byId("skill-list"), skillDetail: byId("skill-detail"), panel: byId("panel"),
    tabs: byId("tabs"), modal: byId("modal"), title: byId("modal-title"), body: byId("modal-body"),
    toast: byId("toast"), importFile: byId("import-file"), soundFile: byId("sound-file"), musicFile: byId("music-file"),
    menu: byId("title-screen"), menuOptions: byId("menu-options"), menuProgress: byId("title-progress"),
    exit: byId("exit-content"), exitProgress: byId("exit-progress"), atlas: byId("world-map-screen"),
    battle: byId("game-shell")
  };
  const state = State.load();
  const number = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });
  const compact = new Intl.NumberFormat("ru-RU", { notation: "compact", maximumFractionDigits: 1 });
  const digit = value => (value >= 10000 ? compact : number).format(value || 0);
  const safe = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const icon = (id, css = "") => `<svg class="icon ${css}" aria-hidden="true"><use href="#i-${id}"></use></svg>`;
  const costArt = { gold: 8, diamonds: 9, crystals: 7, scrolls: 6 };
  const resources = Object.fromEntries(Object.keys(costArt).map(id => [id, byId(`money-${id}`)]));
  const tabs = [
    ["heroes", "Герои"], ["upgrades", "Улучшения"], ["shop", "Магазин"], ["artifacts", "Артефакты"],
    ["prestige", "Престиж"], ["modes", "Подземелья"], ["quests", "Задания"], ["achievements", "Достижения"]
  ];
  const skillIcons = ["bolt", "cloud", "flame", "nuke", "storm", "turbo", "coin"];
  const skillBadge = ["Гром", "Яд", "Огонь", "Ядерный", "Шторм", "Турбо", "Золото"];
  const heroById = new Map(Data.heroes.map(item => [item.id, item]));
  const gearArt = { weapon: 0, pants: 1, armor: 2, gloves: 4, boots: 3, amulet: 5, relic: 7 };
  const gasById = new Map(Combat.GAS.map(item => [item.id, item]));
  const gasIcons = { burst: "cloud", heavy: "heavy", poison: "poison", jet: "jet" };
  const gasColors = { burst: "#bfe783", heavy: "#f6cf73", poison: "#d9a1f3", jet: "#95f7ee" };
  const gasLabels = { burst: "Короткий", heavy: "Тяжёлый", poison: "Ядовитый", jet: "Реактивный" };
  const banter = new Map(Data.banter.map(item => [item.id, item.line]));
  const chargeLength = 710;
  const seenFarts = new Set();
  const modeRewards = {
    tower: "Золото, алмазы, свитки и экипировка",
    demon: "Золото, алмазы, свиток и экипировка",
    wave: "Золото и алмазы от 5 волн, свитки от 10",
    time: "Золото, алмазы и экипировка",
    siege: "Золото, алмазы, свитки и эпическая экипировка"
  };
  const mobile = matchMedia("(max-width: 840px)");
  const sound = Audio;
  const scene = Scene.create(byId("battle-scene"), dom.arena, digit);
  const formation = FormationUI.create({
    units: dom.units, leader: byId("select-leader"), team: byId("select-all"),
    order: byId("attack-order"), incoming: byId("opponent-order"), scene, format: digit,
    onSelect: () => { sound.play("ui"); hardRefresh = true; }
  });
  let screen = "menu";
  let frameHandle = 0;
  let modalPane = null;
  let atlas;
  let activeTab = "heroes";
  let quantity = 1;
  let collection = "gear";
  let questPeriod = "daily";
  let skillFocus = 0;
  let toastTimer;
  let hardRefresh = true;
  let paneMarkup = "";
  let previousTrail = "";
  let lastVoice = -Infinity;
  let lastTeamSound = -Infinity;
  let lastMonsterSound = -Infinity;
  let lastLootToast = -Infinity;
  let storageWarning = false;
  let soundFileName = "";
  let customMusicName = "";
  let customMusicSaved = false;
  let customMusicPending = false;
  let bossTimerMarkup = "";
  let lastHUD = 0;
  let lastPanel = 0;
  let speechTimer;
  let manualAttacks = 0;
  let held = null;
  let chargeShown = -1;
  let fallbackAt = -Infinity;
  let counterStatus;
  let past = performance.now();
  let hiddenAt = Date.now();
  let worldAudioKey;
  let engine;

  function text(el, value) {
    const string = String(value);
    if (el.textContent !== string) el.textContent = string;
  }

  function toast(message) {
    if (!message) return;
    text(dom.toast, message);
    dom.toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.remove("visible"), 3200);
  }

  function save() {
    const saved = State.save(state);
    if (!saved && !storageWarning) {
      storageWarning = true;
      toast("Автосохранение недоступно. Экспорт сохранения — в настройках.");
    }
    return saved;
  }

  function say(line, { voice, speaker = Data.hero.name, side = "hero", interval = 5200 } = {}) {
    if (!line) return false;
    const time = performance.now();
    if (time - lastVoice < interval) return false;
    lastVoice = time;
    sound.speak(line, voice);
    text(dom.speaker, speaker);
    text(dom.line, line);
    dom.speech.dataset.side = side;
    dom.speech.hidden = false;
    clearTimeout(speechTimer);
    speechTimer = setTimeout(() => { dom.speech.hidden = true; }, Math.max(2600, 1300 + line.length * 38));
    return true;
  }

  function setSoundWorld(world, boss) {
    const key = `${world}:${boss}`;
    if (key !== worldAudioKey) {
      worldAudioKey = key;
      sound.setWorld(world, boss);
    }
  }

  function rewardMessage(reward) {
    const pieces = [Meta.rewardText(reward), reward.item?.name, reward.artifact, reward.overflow].filter(Boolean);
    return pieces.join(" · ");
  }

  function battleEvent(event) {
    scene.handle(event);
    const time = performance.now();
    switch (event.type) {
      case "attack":
        if (event.source === "click") {
          sound.play("fart", { variant: event.gasId, charge: event.charge, source: "hero" });
          if (event.crit) sound.play("crit");
          manualAttacks++;
          if (event.fallback) fallbackAt = time;
          if (event.gasId && event.gasId !== "burst" && !seenFarts.has(event.gasId)) {
            if (say(banter.get(`fart-${event.gasId}`), { voice: Data.hero.voice, interval: 3800 })) seenFarts.add(event.gasId);
          } else if (manualAttacks === 3) {
            say(banter.get("fart-welcome"), { voice: Data.hero.voice });
          } else if (event.charge > .95 && !seenFarts.has("charged")) {
            if (say(banter.get("fart-charged"), { voice: Data.hero.voice, interval: 5200 })) seenFarts.add("charged");
          } else if (event.combo === 8) say(banter.get("fart-combo"), { voice: Data.hero.voice });
          else if (event.crit && manualAttacks % 4 === 0) say(banter.get("fart-crit"), { voice: Data.hero.voice, interval: 9400 });
        }
        if (event.source === "team" && time - lastTeamSound > 490) {
          lastTeamSound = time;
          sound.play("team", { variant: event.gasId, source: event.heroIds?.length > 1 ? "formation" : "hero" });
          const recruit = heroById.get(event.heroId);
          if (recruit && time - lastVoice > 11500) say(recruit.line, { voice: recruit.voice, speaker: recruit.name });
        }
        break;
      case "enemyAttack":
        formation.reportAttack(event);
        sound.play("hit");
        break;
      case "cast":
        sound.play("skill", Data.skills.findIndex(item => item.id === event.skillId));
        if (event.skillId === "thunder") say(Data.hero.line, { voice: Data.hero.voice });
        break;
      case "spawn":
        setSoundWorld(event.enemy.worldIndex, event.enemy.boss);
        if (engine && event.enemy.boss) {
          sound.play("boss");
          say(event.enemy.line, { speaker: event.enemy.name, side: "enemy", interval: 2800 });
        } else if (engine && time - lastMonsterSound > 1450) {
          lastMonsterSound = time;
          sound.play("monster");
          if (time - lastVoice > 16000 && manualAttacks >= 7) say(event.enemy.line, { speaker: event.enemy.name, side: "enemy" });
        }
        break;
      case "kill":
        sound.play(event.boss ? "reward" : "death");
        if (event.boss) say(banter.get("fart-boss"), { voice: Data.hero.voice });
        if (event.finished && event.boss && !event.enemy.modeId) toast("Великий Зажиматель побеждён. Кампания пройдена!");
        if (engine && screen === "battle") paintHUD(engine.getView());
        if (event.boss || event.completed) save();
        break;
      case "bossFailed":
        sound.play("fail");
        toast("Время вышло. Усильте отряд и вызовите босса снова.");
        save();
        break;
      case "bossCounter":
        sound.play("team", { variant: "heavy", source: "formation" });
        counterStatus = { kind: "hit", line: event.lost ? `Ответный залп · −${event.lost} давления` : "Ответный залп босса", until: time + 1250 };
        break;
      case "bossDodge":
        counterStatus = { kind: "dodge", line: event.refund ? `Уворот · +${event.refund} давления` : "Уворот!", until: time + 1050 };
        break;
      case "world":
        toast(`Открыт мир «${Data.worlds[event.worldIndex].name}»`);
        break;
      case "purchase": {
        const recruit = heroById.get(event.id);
        sound.play(event.evolved ? "evolve" : "ui");
        if (event.evolved) toast(`Эволюция · ${event.evolution}`);
        if (recruit && event.level === event.quantity) say(recruit.line, { voice: recruit.voice, speaker: recruit.name, interval: 2300 });
        break;
      }
      case "modeStart":
        toast(event.name);
        break;
      case "modeEnd": {
        const reward = Meta.rewardText(event);
        const result = event.completed ? "Победа" : event.reason === "time" ? "Время вышло" : "Выход";
        toast(`${result} · ${event.name}${reward ? ` · ${reward}` : ""}`);
        sound.play(reward ? "reward" : "fail");
        save();
        break;
      }
      case "replayEnd":
        if (event.completed && screen === "battle") {
          toast(`Этап ${event.stage} · ${"★".repeat(event.stars)} · +${digit(event.gold)} золота`);
          sound.play("reward");
        }
        save();
        break;
    }
    hardRefresh ||= event.type !== "attack";
  }

  function applySettings() {
    sound.configure(state.settings);
    scene.setShake(state.settings.shake);
  }

  async function restoreCustomMusic() {
    try {
      const result = await sound.restoreMusicFile();
      if (!result?.name) return;
      customMusicName = result.name;
      customMusicSaved = Boolean(result.persisted);
      applySettings();
      if (dom.modal.open && dom.body.querySelector('[data-setting="musicTrack"]')) openSettings();
    } catch {
      // The bundled music stays available when this browser blocks local file storage.
    }
  }

  applySettings();
  engine = Combat.create({
    state, bonus: () => Meta.bonuses(state), emit: battleEvent,
    onReward: payload => {
      const reward = Meta.reward(state, payload);
      if (reward.item || reward.artifact) {
        const time = performance.now();
        if (payload.boss || time - lastLootToast > 7000) {
          toast(rewardMessage(reward));
          lastLootToast = time;
        }
      }
      return reward;
    }
  });
  const away = engine.offline((Date.now() - state.lastSeen) / 1000);
  if (away.gold > 0) toast(`Отряд добыл ${digit(away.gold)} золота, пока вас не было.`);

  function costMarkup(cost, currency = "gold") {
    if (!(cost > 0)) return "";
    const artwork = currency === "scrap" ? icon("forge") : `<img alt="" src="assets/item-${costArt[currency]}.png">`;
    return `<span class="cost" aria-label="${safe(`${digit(cost)} ${Meta.currencyName(currency, cost)}`)}">${artwork}${digit(cost)}</span>`;
  }

  function action(act, id, label, options = {}) {
    const { available = true, cost = 0, currency, css = "", detail = "" } = options;
    return `<button type="button" class="action ${css}" data-act="${act}" data-id="${safe(id)}"${detail ? ` title="${safe(detail)}"` : ""}${available ? "" : " disabled"}>${safe(label)}${costMarkup(cost, currency)}</button>`;
  }

  function listing(item, setup = {}) {
    const { buttons = "", art, glyph, hint, progress } = setup;
    const label = hint || "";
    return `<article class="listing${art === undefined && !glyph ? " no-icon" : ""}">
      ${art !== undefined || glyph ? `<span class="item-face"${item.color ? ` style="--card-color:${safe(item.color)}"` : ""}>${art !== undefined ? `<img src="assets/item-${art}.png" alt="">` : icon(glyph)}</span>` : ""}
      <div class="listing-copy">
        ${label ? `<div class="overline">${safe(label)}</div>` : ""}
        <strong>${safe(item.name)}</strong>
        ${item.desc ? `<small>${safe(item.desc)}</small>` : ""}
        ${item.affixName ? `<small class="forge-affix" title="${safe(item.affixFlavor)}">${safe(item.affixName)} · ${safe(item.affixDesc)}</small>` : ""}
        ${progress || ""}
      </div>
      ${buttons ? `<div class="listing-actions">${buttons}</div>` : ""}
    </article>`;
  }

  function collectionList(rows) {
    return `<div class="collection">${rows.join("")}</div>`;
  }

  function segment(id, items, selected) {
    return `<div class="segment">${items.map(([value, name]) =>
      `<button type="button" data-act="${id}" data-id="${value}" aria-pressed="${selected === value}">${name}</button>`).join("")}</div>`;
  }

  function panelHeroes() {
    const options = [1, 10, 100, "max"].map(value =>
      `<button type="button" data-act="quantity" data-id="${value}" aria-pressed="${quantity === value}">${value === "max" ? "Макс" : `×${value}`}</button>`).join("");
    const lead = `<article class="hero-card main">
      <span class="hero-face lead" style="--card-color:#739049"><img src="assets/lead-move-0.png" alt=""></span>
      <div class="hero-info"><strong>${safe(Data.hero.name)}</strong><small>Главный герой</small></div>
      <button class="hero-action" type="button" data-tab="upgrades">Улучшить</button>
    </article>`;
    const cards = Data.heroes.map(item => {
      const info = engine.heroInfo(item.id, quantity);
      const actionLabel = !info.unlocked ? `Этап ${info.unlock}` : info.maxed ? "Максимум" : info.level ? `+${info.quantity || (quantity === "max" ? 1 : quantity)} ур.` : "Нанять";
      const stats = info.level ? `Ур. ${info.level} · ${digit(info.dps)} урона/с` : `Базовый урон/с · ${digit(item.dps)}`;
      return `<article class="hero-card${info.unlocked ? "" : " locked"}">
        <button type="button" class="hero-face" style="--card-color:${item.color}" data-act="hero-story" data-id="${item.id}" aria-label="О герое ${safe(item.name)}">
          <img src="assets/hero-${item.art + 1}.png" alt=""${item.art > 5 ? ' loading="lazy"' : ""}>
        </button>
        <div class="hero-info"><strong>${safe(info.evolution || item.name)}</strong><small class="${info.level ? "hero-dps" : ""}">${safe(stats)}</small>${info.evolved ? `<small class="evolved">Эволюция ${info.evolved}</small>` : ""}</div>
        <button type="button" class="hero-action${info.level ? "" : " hire"}" data-act="buy-hero" data-id="${item.id}"${info.available ? "" : " disabled"}>
          ${safe(actionLabel)}${info.unlocked && !info.maxed ? costMarkup(info.cost) : ""}
        </button>
      </article>`;
    });
    return `<div class="panel-heading"><h3>Герои</h3><div class="qty" aria-label="Количество уровней">${options}</div></div>
      <label class="toggle" title="Автоматически нанимает героев и покупает уровни на золото."><span>Автопокупка героев</span><input id="${screen === "map" ? "map-auto-buy" : "auto-buy"}" data-auto-buy type="checkbox"${state.settings.autoBuy ? " checked" : ""}></label>
      <div class="hero-list">${lead}${cards.join("")}</div>`;
  }

  function panelUpgrades() {
    const value = (id, amount) => {
      if (id === "critChance") return `${digit(amount * 100)}%`;
      if (["critPower", "speed", "skill"].includes(id)) return `×${digit(amount)}`;
      return digit(amount);
    };
    const rows = Data.upgrades.map(item => {
      const info = engine.upgradeInfo(item.id);
      return listing(item, {
        glyph: item.id === "speed" ? "turbo" : "upgrades",
        hint: `Ур. ${info.level} · ${value(item.id, info.value)}`,
        buttons: action("upgrade", item.id, info.maxed ? "Максимум" : "Улучшить", info)
      });
    });
    const abilities = Data.skills.map((item, index) => {
      const info = engine.skillInfo(item.id);
      return listing(item, {
        glyph: skillIcons[index],
        hint: info.unlocked ? `Ур. ${info.level} · перезарядка ${digit(info.cooldown)} с` : `Откроется на этапе ${info.unlock}`,
        buttons: action("upgrade-skill", item.id, info.maxed ? "Максимум" : "Улучшить", {
          ...info, cost: info.unlocked && !info.maxed ? info.cost : 0
        })
      });
    });
    return `<h3 class="section-title">Главный герой</h3>${collectionList(rows)}<h3 class="section-title">Способности</h3>${collectionList(abilities)}`;
  }

  function panelShop() {
    const gift = Meta.daily(state);
    const rows = [
      listing({ ...gift, desc: `${gift.desc} · ${gift.rewardText}` }, {
        art: 8, buttons: action("daily", gift.id, gift.label, { ...gift, css: "mint" })
      }),
      ...Meta.listShop(state).map(item => listing(item, {
        art: item.id === "scroll-bundle" ? 6 : item.id === "coin-cache" ? 8 : item.id === "tool-satchel" ? undefined : 10,
        glyph: item.id === "tool-satchel" ? "forge" : undefined,
        buttons: action("shop", item.id, item.label, item)
      }))
    ];
    return `<h3 class="section-title">Магазин</h3>${collectionList(rows)}`;
  }

  function panelArtifacts() {
    let rows = [];
    let workshop = "";
    if (collection === "gear") {
      rows = Meta.listGear(state).map(item => listing(item, {
        art: gearArt[item.icon], hint: `${item.rarityName} · ${item.slotName} · Ур. ${item.level}${item.forgeRank ? ` · +${item.forgeRank}` : ""}`,
        buttons: item.equipped
          ? action("unequip", item.slot, "Снять", { css: "subtle" })
          : action("equip", item.id, "Надеть") + action("sell", item.id, "Продать", { cost: item.cost, css: "subtle" })
      }));
    } else if (collection === "relics") {
      rows = Meta.listArtifacts(state).map(item => listing(item, {
        art: 5, hint: item.level ? `Ранг ${item.level}` : "Не открыт",
        buttons: action("artifact", item.id, item.label, item)
      }));
    } else {
      const common = Meta.commonSalvageCount(state);
      workshop = `<div class="forge-header"><h3 class="section-title">Мастерская</h3><strong>${digit(state.scrap)} ${Meta.currencyName("scrap", state.scrap)}</strong></div>
        <p class="section-note">Лишние трофеи можно разобрать на детали. Закалка усиливает вещь, перековка меняет её особое свойство.</p>
        ${common ? action("salvage-common", "", `Разобрать простые (${common})`, { css: "subtle" }) : ""}`;
      rows = Meta.listGear(state).map(item => listing(item, {
        art: gearArt[item.icon], hint: `${item.equipped ? "Надето · " : ""}${item.rarityName} · Закалка ${item.forgeRank}/${item.maxForge}`,
        buttons: action("temper", item.id, item.maxed ? "Максимум" : "Закалить", { available: item.upgradeAvailable, currency: "scrap", cost: item.upgradeCost }) +
          action("reroll", item.id, item.affixName ? "Перековать" : "Добавить свойство", { available: item.rerollAvailable, currency: "scrap", cost: item.rerollCost }) +
          (item.equipped ? "" : action("salvage", item.id, `Разобрать · +${item.scrapValue}`, { css: "subtle" }))
      }));
    }
    return segment("collection", [["gear", "Экипировка"], ["relics", "Артефакты"], ["forge", "Мастерская"]], collection) + workshop +
      (rows.length ? collectionList(rows) : '<p class="section-note">Экипировка выпадает из монстров и боссов. Ещё её можно найти в ящиках магазина.</p>');
  }

  function panelPrestige() {
    const gain = Meta.prestigeGain(state);
    const rows = Meta.listPrestige(state).map(item => listing(item, {
      art: 7, hint: `Ранг ${item.level}`, buttons: action("tree", item.id, item.label, item)
    }));
    const note = gain > 0
      ? `За новый забег вы получите ${digit(gain)} газовых кристаллов.`
      : "Для престижа победите Костяного короля на этапе 10.";
    return `<h3 class="section-title">Престиж</h3><p class="section-note">${note}</p>
      ${action("prestige-dialog", "", "Начать новый забег", { available: gain > 0, css: "mint" })}
      <h3 class="section-title">Постоянные усиления</h3>${collectionList(rows)}`;
  }

  function panelModes(view) {
    const rows = Data.modes.map(item => {
      const info = engine.modeInfo(item.id);
      const current = view.mode?.id === item.id;
      const best = state.modeBest[item.id] || 0;
      return listing({ ...item, desc: `${item.desc} ${modeRewards[item.id]}.` }, {
        glyph: "modes",
        hint: !info.unlocked ? `Откроется на этапе ${info.unlock}` : current ? `В бою · ${view.mode.score} побед` : `Лучший результат · ${best}`,
        buttons: current ? action("exit-mode", item.id, item.id === "wave" ? "Завершить волну" : "Выйти")
          : action("start-mode", item.id, "Войти", { available: info.available })
      });
    });
    return `<h3 class="section-title">Подземелья</h3>${collectionList(rows)}`;
  }

  function objectives(id, items) {
    return collectionList(items.map(item => listing(item, {
      glyph: id === "quest" ? "quests" : "achievements",
      hint: item.rewardText,
      progress: `<progress value="${item.current}" max="${item.target}" aria-label="${safe(item.name)}"></progress><small>${digit(item.current)} / ${digit(item.target)}</small>`,
      buttons: action(id, item.id, item.label, item)
    })));
  }

  function panelQuests() {
    return segment("period", [["daily", "Ежедневные"], ["weekly", "Еженедельные"]], questPeriod) +
      objectives("quest", Meta.listQuests(state, questPeriod));
  }

  function panelAchievements() {
    return '<h3 class="section-title">Достижения</h3>' + objectives("achievement", Meta.listAchievements(state));
  }

  const panels = {
    heroes: panelHeroes, upgrades: panelUpgrades, shop: panelShop, artifacts: panelArtifacts,
    prestige: panelPrestige, modes: panelModes, quests: panelQuests, achievements: panelAchievements
  };

  function paintPanel(view) {
    const markup = panels[activeTab](view);
    if (paneMarkup === markup) return;
    const focused = document.activeElement;
    const previousFocus = dom.panel.contains(focused)
      ? { act: focused.dataset.act, id: focused.dataset.id, tab: focused.dataset.tab, element: focused.id }
      : null;
    paneMarkup = markup;
    dom.panel.innerHTML = markup;
    if (!previousFocus) return;
    const next = Array.from(dom.panel.querySelectorAll("button, input")).find(element =>
      (previousFocus.element && element.id === previousFocus.element) ||
      (previousFocus.act && element.dataset.act === previousFocus.act && element.dataset.id === previousFocus.id) ||
      (previousFocus.tab && element.dataset.tab === previousFocus.tab));
    if (next && !next.disabled) next.focus({ preventScroll: true });
  }

  function renderTabs() {
    for (const button of dom.tabs.querySelectorAll("button")) {
      if (button.dataset.tab === activeTab) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
  }

  function paintTrail(view) {
    const offset = (view.stage - 1) % 10;
    const finished = view.finished && !view.replay;
    const key = `${offset}:${view.mode?.id || ""}:${finished}`;
    if (key === previousTrail) return;
    previousTrail = key;
    dom.trail.hidden = Boolean(view.mode);
    dom.trail.innerHTML = Array.from({ length: 10 }, (_, i) =>
      `<i class="${finished || i < offset ? "past" : i === offset ? "current" : ""}${i === 9 ? " boss" : ""}" aria-hidden="true"></i>`).join("");
    dom.trail.setAttribute("aria-label", `Этап ${offset + 1} из 10 в текущем мире`);
  }

  function paintSkills(view) {
    for (const [index, item] of Data.skills.entries()) {
      const button = dom.skillList.children[index];
      const locked = view.stage < item.unlock;
      const remaining = view.cooldowns[item.id] || 0;
      button.classList.toggle("is-locked", locked);
      button.querySelector(".skill-lock").toggleAttribute("hidden", !locked);
      text(button.querySelector(".skill-timer"), !locked && remaining > 0 ? Math.ceil(remaining) : "");
      button.setAttribute("aria-disabled", String(locked || remaining > 0 || !view.enemy?.hp));
      button.setAttribute("aria-label", locked ? `${item.name}, этап ${item.unlock}` : `${item.name}, клавиша ${index + 1}`);
    }
    const item = Data.skills[skillFocus];
    const info = engine.skillInfo(item.id);
    const label = info.unlocked ? `${item.name} · ${digit(info.cooldown)} с` : `${item.name} · этап ${item.unlock}`;
    text(dom.skillDetail, label);
  }

  function paintGas(view) {
    const { pressure, maxPressure, combo } = view.gas;
    const selected = gasById.get(state.settings.gasId) || Combat.GAS[0];
    dom.pressure.setAttribute("aria-valuenow", Math.round(pressure));
    dom.pressure.setAttribute("aria-valuemax", maxPressure);
    dom.pressureFill.style.transform = `scaleX(${pressure / maxPressure})`;
    text(dom.pressureValue, `${Math.round(pressure)} / ${maxPressure}`);
    dom.combo.hidden = combo < 2;
    text(dom.combo, `Серия ${combo} · +${Math.round((combo - 1) * 2.8)}%`);
    dom.fart.dataset.gas = selected.id;
    dom.fart.style.setProperty("--gas-color", gasColors[selected.id]);
    for (const button of dom.gasList.children) {
      const item = gasById.get(button.dataset.gasChoice);
      button.setAttribute("aria-pressed", String(item.id === selected.id));
      button.classList.toggle("insufficient", item.cost > pressure);
    }
    const active = [
      view.buffs.gasPoison && `Яд ${Math.ceil(view.buffs.gasPoison.remaining)} с`,
      view.buffs.gasRush && `Тяга ${Math.ceil(view.buffs.gasRush.remaining)} с`
    ].filter(Boolean);
    dom.gasDetail.classList.toggle("gas-effect", active.length > 0);
    text(dom.gasDetail, active.length ? active.join(" · ") : selected.desc);
    text(dom.chargeTip, selected.cost > pressure
      ? performance.now() - fallbackAt < 1750 ? "Короткий пук пополнил давление" : `До залпа нужно ещё ${Math.ceil(selected.cost - pressure)} давления`
      : "Удерживай кнопку, чтобы зарядить пук");
  }

  function paintBattle(view) {
    const enemy = formation.current().enemy || view.enemy;
    const { mode, replay, transition, defeated } = view;
    const world = Data.worlds[view.worldIndex];
    const finished = view.finished && !mode && !replay;
    const warning = view.bossCounter;
    const counter = counterStatus?.until > performance.now() ? counterStatus : null;
    dom.arena.classList.toggle("countering", Boolean(warning));
    dom.bossSignal.hidden = !warning && !counter;
    if (warning) {
      dom.bossSignal.dataset.kind = "warning";
      text(dom.bossSignal, "Босс замахнулся! Заряди пук или включи реактивный");
    } else if (counter) {
      dom.bossSignal.dataset.kind = counter.kind;
      text(dom.bossSignal, counter.line);
    }
    text(dom.world, world.name);
    text(dom.worldNumber, `Карта · Мир ${view.worldIndex + 1} / ${Data.worlds.length}`);
    text(dom.label, mode ? mode.name : replay ? "Повтор этапа" : view.bossFailed ? "Подготовка к боссу" : "Кампания");
    text(dom.stage, mode ? `Побед ${mode.score}${mode.goal ? ` / ${mode.goal}` : ""}` : `Этап ${view.stage}`);
    dom.stage.title = mode ? mode.name : Data.stageNames[Math.floor((view.stage - 1) / 10)][(view.stage - 1) % 10];
    dom.arena.classList.toggle("boss", Boolean(enemy?.boss));
    text(dom.enemy, finished ? "Великий Зажиматель побеждён" : enemy?.name || "Отряды на позиции");
    text(dom.kicker, finished ? "Кампания пройдена" : enemy?.boss ? "Босс" : "Цель");
    dom.hp.hidden = finished || !enemy;
    const ratio = enemy ? Math.max(0, enemy.hp / enemy.maxHp) : 0;
    dom.hpFill.style.transform = `scaleX(${ratio})`;
    dom.hp.setAttribute("aria-valuenow", Math.round(ratio * 100));
    text(dom.hpNumber, enemy ? `${digit(enemy.hp)} / ${digit(enemy.maxHp)}` : "");
    const time = mode?.remaining ?? view.bossTime;
    dom.timer.hidden = !Number.isFinite(time);
    if (Number.isFinite(time)) {
      const markup = `${icon("clock")}${Math.max(0, Math.ceil(time))} с`;
      if (markup !== bossTimerMarkup) {
        bossTimerMarkup = markup;
        dom.timer.innerHTML = markup;
      }
    }
    text(dom.progress, finished ? "Доступны подземелья и престиж"
      : mode ? (mode.goal ? `Противников осталось · ${Math.max(0, mode.goal - mode.score)}` : "Волны без ограничения")
      : view.bossFailed ? "Побеждайте монстров и копите золото" : enemy?.boss ? "Победите до истечения времени"
      : `До следующего этапа · ${view.stageKills} / ${view.stageGoal}`);
    dom.encounter.hidden = !transition && !defeated;
    dom.encounter.dataset.mode = defeated ? "defeat" : "victory";
    if (defeated) text(dom.encounter, "Отряд выбыл");
    else if (transition) text(dom.encounter, transition.nextStage ? `Победа · Далее этап ${transition.nextStage}` : "Победа!");
    dom.fart.hidden = finished || Boolean(defeated);
    dom.fart.disabled = Boolean(transition) || !enemy?.hp;
    dom.fart.setAttribute("aria-label", enemy?.hp ? `Пукнуть в цель · ${enemy.name}. Удерживайте для заряда.` : "Пукнуть");
    dom.battleAction.hidden = !mode && !replay && !view.bossFailed && !finished && !defeated;
    if (!dom.battleAction.hidden) {
      dom.battleAction.dataset.act = defeated ? "retry-stage" : mode ? "exit-mode" : replay ? "exit-replay" : view.bossFailed ? "retry" : "prestige-dialog";
      text(dom.battleAction, defeated ? "Повторить бой" : mode ? (mode.id === "wave" ? "Завершить волну" : "Выйти") : replay ? "На карту" : view.bossFailed ? "Вызвать босса" : "Престиж");
    }
    paintTrail(view);
  }

  function paintHUD(view) {
    scene.update(view, state.heroes);
    formation.update(view);
    paintBattle(view);
    paintSkills(view);
    paintGas(view);
    for (const [id, element] of Object.entries(resources)) {
      text(element, digit(state[id]));
      element.title = `${number.format(state[id])} ${Meta.currencyName(id, state[id])}`;
    }
    text(dom.click, digit(view.stats.click));
    text(dom.dps, digit(view.stats.dps));
    text(dom.count, `${Data.heroes.filter(item => state.heroes[item.id] > 0).length} / ${Data.heroes.length}`);
  }

  function setTab(id, scroll = false) {
    if (!panels[id]) return;
    if (id !== activeTab) {
      activeTab = id;
      dom.panel.scrollTop = 0;
      renderTabs();
    }
    paintPanel(engine.getView());
    if (scroll && mobile.matches) document.querySelector(".management").scrollIntoView({ block: "start" });
  }

  function openModal(title, markup, pane = null) {
    if (held) launch(held.identifier, true);
    modalPane = pane;
    dom.body.classList.toggle("quick-panel-body", Boolean(pane));
    text(dom.title, title);
    dom.body.innerHTML = markup;
    if (!dom.modal.open) dom.modal.showModal();
  }

  function openSettings() {
    const settings = state.settings;
    const volumes = [["master", "Общая громкость"], ["music", "Музыка"], ["sfx", "Эффекты"], ["voiceVolume", "Реплики"]];
    openModal("Настройки", `<section class="dialog-settings settings-group">
      <h3>Звук</h3>
      ${volumes.map(([id, name]) => `<label class="volume-row"><span>${name}</span>
        <input type="range" min="0" max="1" step=".01" value="${settings[id]}" data-setting="${id}">
        <output data-volume="${id}">${Math.round(settings[id] * 100)}%</output></label>`).join("")}
      <label>Реплики героев <input type="checkbox" data-setting="voices"${settings.voices ? " checked" : ""}></label>
      <label>Фоновый трек <select data-setting="musicTrack">
        <option value="josh"${settings.musicTrack === "josh" ? " selected" : ""}>Josh Wink — Don’t Laugh · 02:00</option>
        <option value="world"${settings.musicTrack === "world" ? " selected" : ""}>Музыка игровых миров</option>
        ${customMusicName ? `<option value="custom"${settings.musicTrack === "custom" ? " selected" : ""}>${safe(customMusicName)}</option>` : ""}
      </select></label>
      <div class="dialog-actions">${action("add-music", "", "Добавить свой MP3", { css: "subtle", available: !customMusicPending })}
        ${customMusicName ? action("remove-music", "", "Убрать свой трек", { css: "subtle", available: !customMusicPending }) : ""}</div>
      ${customMusicPending ? '<p role="status">Обрабатываем MP3…</p>'
        : customMusicName && !customMusicSaved ? "<p>Свой трек доступен до закрытия страницы.</p>" : ""}
    </section>
    <section class="dialog-settings settings-group">
      <h3>Бой</h3>
      <label>Тряска камеры <input type="checkbox" data-setting="shake"${settings.shake ? " checked" : ""}></label>
      <div class="dialog-hints">
        <span>Выбери бойца и цель. <kbd>Пробел</kbd> · пукнуть, удержание заряжает залп</span>
        <span><kbd>A</kbd> · весь отряд · <kbd>Q W E R</kbd> · виды газа · <kbd>1–7</kbd> · способности · <kbd>Esc</kbd> · карта</span>
      </div>
      <p>${soundFileName ? `Звук атаки · ${safe(soundFileName)}` : "Звук атаки загружается из fart.mp3. Можно выбрать другой MP3 на эту сессию."}</p>
      <div class="dialog-actions">${action("sound-file", "", "Выбрать MP3", { css: "subtle" })}
        ${soundFileName ? action("sound-reset", "", "Вернуть fart.mp3", { css: "subtle" }) : ""}</div>
    </section>
    <section class="settings-group">
      <h3>Сохранение</h3>
      <div class="dialog-actions">${action("export", "", "Экспорт JSON")}${action("import", "", "Импорт JSON", { css: "subtle" })}</div>
    </section>`);
  }

  function mapData(selectedStage) {
    const campaignComplete = Boolean(state.campaignComplete);
    return {
      stage: state.stage, bestStage: state.bestStage, campaignComplete, completed: campaignComplete,
      medals: state.stageMedals, getStage: Combat.stageInfo, selectedStage,
      currencies: Object.fromEntries(Object.keys(resources).map(id => [id, state[id]]))
    };
  }

  function menuProgress() {
    const world = Data.worlds[Math.floor((state.stage - 1) / 10)];
    text(dom.menuProgress, state.campaignComplete ? "Кампания пройдена" : `${world.name} · Этап ${state.stage}`);
  }

  function queueFrame() {
    if (screen === "battle" && !document.hidden && !frameHandle) frameHandle = requestAnimationFrame(frame);
  }

  function goTo(next, selectedStage) {
    const previous = screen;
    if (held) launch(held.identifier, true);
    if (dom.modal.open) dom.modal.close();
    screen = next;
    document.body.dataset.screen = next;
    dom.menu.hidden = next !== "menu" && next !== "exit";
    dom.menuOptions.hidden = next === "exit";
    dom.exit.hidden = next !== "exit";
    dom.battle.hidden = next !== "battle";
    if (next === "map") atlas.show(mapData(selectedStage));
    else atlas.hide();
    sound.setPaused(next === "exit");
    if (previous === "exit" && next !== "exit") sound.unlock();
    const saved = save();
    if (next === "exit") text(dom.exitProgress, saved
      ? "Прогресс сохранён. Можно закрыть вкладку."
      : "Автосохранение недоступно. Экспорт сохранения доступен в настройках.");
    if (next === "menu") menuProgress();
    scrollTo(0, 0);
    if (next === "battle") {
      const view = engine.getView();
      paintHUD(view);
      paintPanel(view);
      past = performance.now();
      hardRefresh = true;
      dom.battle.focus({ preventScroll: true });
      queueFrame();
    } else {
      if (frameHandle) cancelAnimationFrame(frameHandle);
      frameHandle = 0;
      if (next === "map") dom.atlas.focus({ preventScroll: true });
      if (next === "menu") byId("menu-play").focus({ preventScroll: true });
      if (next === "exit") byId("menu-return").focus({ preventScroll: true });
    }
  }

  function enterStage(stage) {
    if (!Number.isInteger(stage) || stage < 1 || stage > state.stage) return;
    const view = engine.getView();
    if (view.replay?.stage !== stage) {
      if (view.replay) engine.exitReplay();
      if (view.mode) engine.exitMode();
      if ((stage < state.stage || state.campaignComplete) && !engine.startReplay(stage)) {
        toast("Этот этап пока закрыт.");
        return;
      }
    }
    counterStatus = null;
    dom.speech.hidden = true;
    goTo("battle");
  }

  function openQuickPane(id) {
    if (id === "settings") openSettings();
    else if (Object.hasOwn(panels, id)) {
      openModal(tabs.find(([key]) => key === id)[1], panels[id](engine.getView()), id);
    }
  }

  function openHero(id) {
    const item = heroById.get(id);
    if (!item) return;
    const info = engine.heroInfo(id);
    openModal(item.name, `<p>${safe(item.desc)}</p>
      <h3 class="section-title">${safe(item.trait.name)}</h3><p>${safe(item.trait.desc)}</p>
      <h3 class="section-title">Эволюции</h3><p>${item.evolution.map(safe).join(" → ")}${info.nextEvolution ? `<br>Следующая · уровень ${info.nextEvolution}` : ""}</p>
      ${info.level ? action("hear-hero", id, "Послушать", { css: "subtle" }) : ""}`);
  }

  function openPrestige() {
    const gain = Meta.prestigeGain(state);
    if (!gain) return;
    openModal("Новый забег", `<p>Кампания начнётся с первого этапа. Золото, уровни отряда и обычные улучшения сбросятся. Экипировка, артефакты, достижения и постоянные бонусы сохранятся.</p>
      <div class="dialog-actions">${action("confirm-prestige", "", `Получить ${digit(gain)} кристаллов`, { css: "mint" })}</div>`);
  }

  function exportFile() {
    const data = new Blob([State.exportSave(state)], { type: "application/json" });
    const url = URL.createObjectURL(data);
    const link = document.createElement("a");
    link.href = url;
    link.download = `perdezh3000-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function metaAction(callback) {
    const result = callback();
    if (!result) return false;
    sound.play("reward");
    if (typeof result === "object") toast(rewardMessage(result));
    return true;
  }

  function showMusicError(error) {
    dom.body.querySelector(".music-error")?.remove();
    const detail = document.createElement("p");
    detail.className = "music-error";
    detail.textContent = error?.message || "Не удалось открыть выбранный MP3.";
    dom.body.append(detail);
  }

  async function changeCustomMusic(file) {
    if (customMusicPending) return;
    customMusicPending = true;
    if (dom.modal.open) openSettings();
    let failure;
    try {
      const result = await sound.setMusicFile(file);
      customMusicName = file ? result?.name || file.name : "";
      customMusicSaved = Boolean(result?.persisted);
      if (file) state.settings.musicTrack = "custom";
      else if (state.settings.musicTrack === "custom") state.settings.musicTrack = "josh";
      applySettings();
      if (file) sound.unlock();
      save();
    } catch (error) {
      failure = error;
    } finally {
      customMusicPending = false;
      if (dom.modal.open && dom.body.querySelector('[data-setting="musicTrack"]')) {
        openSettings();
        if (failure) showMusicError(failure);
      } else if (failure) toast(failure.message || "Не удалось открыть выбранный MP3.");
    }
  }

  const actionHandlers = {
    quantity: id => { quantity = id === "max" ? id : Number(id); },
    "hero-story": openHero,
    "hear-hero": id => { const hero = heroById.get(id); if (hero) sound.speak(hero.line, hero.voice); },
    "buy-hero": id => engine.buyHero(id, quantity),
    upgrade: id => engine.buyUpgrade(id),
    "upgrade-skill": id => engine.buySkill(id),
    shop: id => metaAction(() => Meta.buy(state, id)),
    daily: () => metaAction(() => Meta.claimDaily(state)),
    collection: id => { collection = id; },
    equip: id => metaAction(() => Meta.equip(state, id)),
    unequip: id => metaAction(() => Meta.unequip(state, Number(id))),
    sell: id => metaAction(() => Meta.sell(state, id)),
    salvage: id => metaAction(() => Meta.salvageGear(state, id)),
    "salvage-common": () => metaAction(() => Meta.salvageCommon(state)),
    temper: id => metaAction(() => Meta.temperGear(state, id)),
    reroll: id => metaAction(() => Meta.rerollGear(state, id)),
    artifact: id => metaAction(() => Meta.upgradeArtifact(state, id)),
    tree: id => metaAction(() => Meta.upgradePrestige(state, id)),
    battle: () => dom.arena.scrollIntoView({ block: "start" }),
    "prestige-dialog": openPrestige,
    "confirm-prestige": () => {
      const gain = Meta.prestige(state);
      if (!gain) return;
      engine.restart();
      dom.modal.close();
      sound.play("evolve");
      toast(`Новый забег · +${digit(gain)} газовых кристаллов`);
      if (mobile.matches) dom.arena.scrollIntoView({ block: "start" });
    },
    "start-mode": id => {
      if (engine.startMode(id) && mobile.matches) dom.arena.scrollIntoView({ block: "start" });
    },
    "exit-mode": () => engine.exitMode(),
    "exit-replay": () => {
      const { replay } = engine.getView();
      if (replay && engine.exitReplay()) goTo("map", replay.stage);
    },
    retry: () => engine.retryBoss(),
    "retry-stage": () => engine.retryBattle(),
    period: id => { questPeriod = id; },
    quest: id => metaAction(() => Meta.claimQuest(state, id)),
    achievement: id => metaAction(() => Meta.claimAchievement(state, id)),
    "sound-file": () => dom.soundFile.click(),
    "sound-reset": () => { sound.setFartFile(null); soundFileName = ""; openSettings(); },
    "add-music": () => dom.musicFile.click(),
    "remove-music": () => changeCustomMusic(null),
    export: exportFile,
    import: () => dom.importFile.click()
  };

  function cast(index) {
    const skill = Data.skills[index];
    if (!skill) return;
    skillFocus = index;
    const info = engine.skillInfo(skill.id);
    if (!info.unlocked) toast(`${skill.name} откроется на этапе ${skill.unlock}.`);
    else if (info.remaining > 0) toast(`Перезарядка · ${Math.ceil(info.remaining)} с`);
    else {
      const { unitId, targetId } = formation.current();
      engine.cast(skill.id, { unitId, targetId });
    }
    hardRefresh = true;
  }

  function chooseGas(id) {
    if (!gasById.has(id)) return;
    state.settings.gasId = id;
    sound.play("ui");
    paintGas(engine.getView());
    save();
  }

  function showCharge(value) {
    const percentage = Math.round(value * 100);
    scene.setCharge(value, held?.gasId || state.settings.gasId, held?.unitId || formation.current().unitId);
    if (chargeShown === percentage) return;
    chargeShown = percentage;
    dom.fart.style.setProperty("--charge", value);
    dom.fart.classList.toggle("charging", percentage > 5);
    text(dom.fartLabel, percentage < 6 ? "ПУК!" : percentage < 100 ? `${percentage}%` : "ПУСК!");
  }

  function hold(identifier) {
    if (held || screen !== "battle" || dom.modal.open || dom.fart.hidden || dom.fart.disabled) return;
    const { unitId, targetId } = formation.current();
    held = { identifier, start: performance.now(), gasId: state.settings.gasId, unitId, targetId };
  }

  function launch(identifier, cancel = false) {
    if (!held || held.identifier !== identifier) return;
    const { start, gasId, unitId, targetId } = held;
    held = null;
    showCharge(0);
    if (cancel) return;
    const charge = Math.max(0, Math.min(1, (performance.now() - start - 78) / chargeLength));
    sound.unlock();
    engine.attack({ gasId, charge, unitId, targetId });
    hardRefresh = true;
  }

  function bindAttack(button) {
    button.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary) return;
      hold(event.pointerId);
      if (held?.identifier === event.pointerId) button.setPointerCapture(event.pointerId);
    });
    button.addEventListener("pointerup", event => launch(event.pointerId));
    button.addEventListener("pointercancel", event => launch(event.pointerId, true));
    button.addEventListener("lostpointercapture", event => launch(event.pointerId, true));
    button.addEventListener("contextmenu", event => event.preventDefault());
    button.addEventListener("click", event => {
      if (event.detail !== 0 || screen !== "battle" || dom.modal.open) return;
      sound.unlock();
      const { unitId, targetId } = formation.current();
      engine.attack({ gasId: state.settings.gasId, charge: 0, unitId, targetId });
      hardRefresh = true;
    });
  }

  function listen() {
    document.addEventListener("pointerdown", () => sound.unlock(), { once: true });
    document.addEventListener("keydown", () => sound.unlock(), { once: true });
    bindAttack(dom.fart);
    byId("world-button").addEventListener("click", () => {
      sound.play("ui");
      goTo("map", engine.getView().replay?.stage || state.stage);
    });
    dom.modal.addEventListener("close", () => {
      if (!dom.modal.open) modalPane = null;
      past = performance.now();
    });

    document.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button || button.disabled) return;
      if (button.dataset.nav) {
        sound.unlock();
        sound.play("ui");
        goTo(button.dataset.nav);
      } else if (button.dataset.tab) {
        sound.play("ui");
        if (screen === "map" && dom.modal.open) openQuickPane(button.dataset.tab);
        else setTab(button.dataset.tab, true);
      } else if (button.dataset.open === "settings") {
        sound.unlock();
        sound.play("ui");
        openSettings();
      } else if (button.dataset.open === "upgrades") {
        sound.play("ui");
        setTab("upgrades", true);
      } else if (button.dataset.gasChoice) {
        chooseGas(button.dataset.gasChoice);
      } else if (button.dataset.skill !== undefined) cast(Number(button.dataset.skill));
      else if (Object.hasOwn(actionHandlers, button.dataset.act)) {
        actionHandlers[button.dataset.act](button.dataset.id);
        hardRefresh = true;
        save();
        const view = engine.getView();
        if (screen === "battle") {
          paintPanel(view);
          paintHUD(view);
        }
        if (screen === "map") atlas.update(mapData());
        if (dom.modal.open && modalPane) {
          const element = document.activeElement;
          const { act, id } = element.dataset;
          dom.body.innerHTML = panels[modalPane](view);
          const button = [...dom.body.querySelectorAll("button")].find(item => item.dataset.act === act && item.dataset.id === id);
          if (button && !button.disabled) button.focus({ preventScroll: true });
        }
      }
    });
    document.addEventListener("input", event => {
      const input = event.target;
      const setting = input.dataset.setting;
      if (setting && Object.hasOwn(state.settings, setting)) {
        state.settings[setting] = input.type === "checkbox" ? input.checked : input.type === "range" ? Number(input.value) : input.value;
        const output = dom.body.querySelector(`[data-volume="${setting}"]`);
        if (output) text(output, `${Math.round(state.settings[setting] * 100)}%`);
        applySettings();
        save();
      }
    });
    document.addEventListener("change", event => {
      if (!event.target.hasAttribute("data-auto-buy")) return;
      state.settings.autoBuy = event.target.checked;
      save();
      hardRefresh = true;
    });

    document.addEventListener("keydown", event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || dom.modal.open ||
        event.target.closest("input, select, textarea, [contenteditable]")) return;
      if (event.key === "Escape" && !event.repeat) {
        if (screen === "battle") goTo("map", engine.getView().replay?.stage || state.stage);
        else if (screen !== "menu") goTo("menu");
        return;
      }
      if (screen !== "battle") return;
      const target = event.target.closest("button, a");
      if (event.code === "Space" && (!target || target === dom.fart || target.matches(".formation-unit, .formation-command"))) {
        event.preventDefault();
        if (!event.repeat) hold("space");
        return;
      }
      if (event.repeat) return;
      if (/^[1-7]$/.test(event.key)) cast(Number(event.key) - 1);
      else if (event.code === "KeyA") formation.choose("ally", "all");
      else if (event.code === "KeyQ") chooseGas("burst");
      else if (event.code === "KeyW") chooseGas("heavy");
      else if (event.code === "KeyE") chooseGas("poison");
      else if (event.code === "KeyR") chooseGas("jet");
    });
    document.addEventListener("keyup", event => {
      if (event.code !== "Space" || held?.identifier !== "space") return;
      event.preventDefault();
      launch("space");
    });
    addEventListener("blur", () => { if (held) launch(held.identifier, true); });

    dom.importFile.addEventListener("change", async () => {
      const file = dom.importFile.files?.[0];
      dom.importFile.value = "";
      if (!file) return;
      try {
        if (file.size > 2_000_000) throw new Error("Недопустимый размер файла сохранения.");
        State.importSave(state, await file.text());
        applySettings();
        engine.restart();
        hardRefresh = true;
        if (dom.modal.open) dom.modal.close();
        if (screen === "map") atlas.update(mapData(state.stage));
        if (screen === "menu") menuProgress();
        toast("Сохранение загружено.");
      } catch (error) {
        dom.body.querySelector(".import-error")?.remove();
        const detail = document.createElement("p");
        detail.className = "import-error";
        detail.textContent = error.message || "Не удалось открыть сохранение.";
        dom.body.append(detail);
      }
    });
    dom.soundFile.addEventListener("change", () => {
      const file = dom.soundFile.files?.[0];
      dom.soundFile.value = "";
      if (!file) return;
      try {
        sound.setFartFile(file);
        soundFileName = file.name;
        openSettings();
        sound.play("click");
      } catch {
        const detail = document.createElement("p");
        detail.textContent = "Не удалось открыть выбранный MP3.";
        dom.body.append(detail);
      }
    });
    dom.musicFile.addEventListener("change", () => {
      const file = dom.musicFile.files?.[0];
      dom.musicFile.value = "";
      if (!file) return;
      changeCustomMusic(file);
    });

    addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (held) launch(held.identifier, true);
        hiddenAt = Date.now();
        save();
        return;
      }
      if (screen !== "exit") {
        const away = engine.offline((Date.now() - hiddenAt) / 1000);
        if (away.gold > 0) toast(`За время отсутствия · +${digit(away.gold)} золота`);
      }
      past = performance.now();
      hardRefresh = true;
      save();
      if (screen === "map") atlas.update(mapData());
      queueFrame();
    });
    setInterval(() => { if (!document.hidden && screen !== "exit") save(); }, 4200);
  }

  function frame(time) {
    frameHandle = 0;
    if (screen !== "battle" || document.hidden) return;
    const dt = Math.min(.25, Math.max(0, (time - past) / 1000));
    past = time;
    if (held) showCharge(Math.max(0, Math.min(1, (time - held.start - 78) / chargeLength)));
    if (!dom.modal.open) engine.tick(dt);
    const updateHUD = hardRefresh || time - lastHUD >= 75;
    const updatePanel = hardRefresh || time - lastPanel >= 350;
    if (updateHUD || updatePanel) {
      const view = engine.getView();
      if (updateHUD) {
        paintHUD(view);
        lastHUD = time;
      }
      if (updatePanel) {
        paintPanel(view);
        lastPanel = time;
      }
    }
    scene.draw(time / 1000, dt);
    hardRefresh = false;
    queueFrame();
  }

  dom.tabs.innerHTML = tabs.map(([id, name]) =>
    `<button type="button" class="tab" data-tab="${id}">${icon(id)}<span>${name}</span></button>`).join("");
  dom.gasList.innerHTML = Combat.GAS.map((item, index) =>
    `<button type="button" class="gas-type" data-gas-choice="${item.id}" style="--gas-color:${gasColors[item.id]}"
      title="${safe(item.name)} · ${"QWER"[index]}" aria-label="${safe(item.name)} · ${"QWER"[index]}">
      ${icon(gasIcons[item.id])}<span><b>${gasLabels[item.id]}</b><small>${item.cost ? `−${item.cost} давления` : `+${item.gain} давления`}</small></span>
    </button>`).join("");
  dom.skillList.innerHTML = Data.skills.map((item, index) =>
    `<button type="button" class="skill" style="--skill-color:${item.color}" data-skill="${index}" title="${safe(item.desc)}">
      ${icon(skillIcons[index])}<b>${skillBadge[index]}</b><span class="skill-key">${index + 1}</span>${icon("lock", "skill-lock")}<span class="skill-timer"></span>
    </button>`).join("");
  for (const button of dom.skillList.children) {
    const select = () => { skillFocus = Number(button.dataset.skill); hardRefresh = true; };
    button.addEventListener("pointerenter", select);
    button.addEventListener("focus", select);
  }
  renderTabs();
  atlas = WorldMap.create({
    element: dom.atlas, onSelect: enterStage, onBack: () => goTo("menu"),
    onOpen: openQuickPane, onSound: () => sound.play("ui")
  });
  listen();
  const initial = engine.getView();
  paintHUD(initial);
  paintPanel(initial);
  document.body.dataset.screen = screen;
  menuProgress();
  save();
  restoreCustomMusic();
})();
