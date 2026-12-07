(function () {
  "use strict";

  const game = globalThis.P3000 = globalThis.P3000 || {};
  const REGION_SIZE = 10;
  const POINTS = [[18, 74], [31, 48], [53, 63], [69, 43], [85, 23]];
  const REGION_SIGNS = ["I", "II", "III", "IV", "V"];
  const CURRENCIES = [["gold", "Золото", 8], ["diamonds", "Алмазы", 9], ["crystals", "Кристаллы", 7], ["scrolls", "Свитки", 6]];
  const DESTINATIONS = [["heroes", "Герои"], ["upgrades", "Улучшения"], ["shop", "Магазин"], ["settings", "Настройки"]];
  const number = new Intl.NumberFormat("ru-RU");
  const shortNumber = new Intl.NumberFormat("ru-RU", { notation: "compact", maximumFractionDigits: 1 });
  const plurals = new Intl.PluralRules("ru-RU");
  const escapeCodes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const cssColor = color => /^#[0-9a-f]{6}$/i.test(color || "") ? color : "#d79e55";
  const escape = value => String(value ?? "").replace(/[&<>"']/g, char => escapeCodes[char]);
  const icon = (id, css = "") => `<svg class="icon ${css}" aria-hidden="true"><use href="#i-${id}"></use></svg>`;
  const regionFor = stage => Math.floor((stage - 1) / REGION_SIZE);
  const targetWord = count => ({ one: "противник", few: "противника", many: "противников" })[plurals.select(count)] || "противников";

  function stars(value, label) {
    return `<span class="campaign-map__stars"${label ? ` role="img" aria-label="${value} из 3 звёзд"` : ' aria-hidden="true"'}>` +
      Array.from({ length: 3 }, (_, i) => `<i${i < value ? ' class="earned"' : ""}>★</i>`).join("") + "</span>";
  }

  function create({ element, onSelect, onBack, onOpen, onSound }) {
    const worlds = game.Data.worlds;
    const stageCount = worlds.length * REGION_SIZE;
    const pickStage = value => Math.min(stageCount, Math.max(1, Math.floor(Number(value) || 1)));
    const pinLabels = worlds.map((world, i) => {
      const [x, y] = POINTS[i];
      return `<button type="button" class="campaign-map__pin" data-map-region="${i}" style="--pin-x:${x}%;--pin-y:${y}%;--region-color:${cssColor(world.color)}" aria-label="${escape(world.name)}" title="${escape(world.name)}">
        <span class="campaign-map__seal">${REGION_SIGNS[i]}</span><span class="campaign-map__pin-name">${escape(world.short || world.name)}</span>
      </button>`;
    }).join("");
    const path = "M180 740 C179 628 242 500 310 480 S469 660 530 630 S624 495 690 430 S815 352 850 230";
    element.classList.add("campaign-map");
    element.innerHTML = `<div class="campaign-map__shell">
      <header class="campaign-map__header">
        <button type="button" class="campaign-map__back" data-map-back>${icon("chevron", "campaign-map__reverse")}<span>Назад</span></button>
        <h1 class="campaign-map__title" id="campaign-map-title" tabindex="-1">Карта кампании</h1>
        <div class="campaign-map__wallet" aria-label="Валюты">${CURRENCIES.map(([id, name, art]) =>
          `<span class="campaign-map__currency currency-${id}" title="${name}"><img src="assets/item-${art}.png" alt=""><output data-map-currency="${id}" aria-label="${name}">0</output></span>`).join("")}</div>
      </header>
      <main class="campaign-map__layout">
        <section class="campaign-map__atlas" aria-label="Пять земель кампании">
          <div class="campaign-map__art">
            <img class="campaign-map__painting" src="assets/campaign-map.jpg" alt="" fetchpriority="high">
            <svg class="campaign-map__route-line" aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="none"><path class="campaign-map__path-shadow" d="${path}"/><path class="campaign-map__path" d="${path}"/></svg>
            ${pinLabels}
          </div>
          <div class="campaign-map__routes">
            <div class="campaign-map__route-title"><strong data-map-world-name></strong><span data-map-world-range></span></div>
            <div class="campaign-map__steps" data-map-steps role="group" aria-label="Этапы мира"></div>
          </div>
        </section>
        <aside class="campaign-map__dossier" aria-label="Выбранный этап" data-map-dossier></aside>
      </main>
      <nav class="campaign-map__nav" aria-label="Меню игры">
        <button type="button" class="campaign-map__nav-button is-current" data-map-back>${icon("home")}<span>Меню</span></button>
        ${DESTINATIONS.map(([id, label]) => `<button type="button" class="campaign-map__nav-button" data-map-open="${id}">${icon(id)}<span>${label}</span></button>`).join("")}
      </nav>
    </div>`;

    const heading = element.querySelector(".campaign-map__title");
    const nodes = element.querySelector("[data-map-steps]");
    const dossier = element.querySelector("[data-map-dossier]");
    const pins = [...element.querySelectorAll("[data-map-region]")];
    const wallet = [...element.querySelectorAll("[data-map-currency]")];
    const worldTitle = element.querySelector("[data-map-world-name]");
    const worldRange = element.querySelector("[data-map-world-range]");
    let data;
    let selected = 1;
    let displayedRegion = -1;
    let renderedProgress = "";

    const frontier = () => pickStage(data?.stage);
    const completed = () => data?.completed === true || data?.campaignComplete === true || data?.finished === true;
    const medal = stage => Math.min(3, Math.max(0, Math.floor(Number(data?.medals?.[stage]) || 0)));

    function status(stage) {
      if (stage > frontier()) return "locked";
      if (stage === frontier() && !(stage === stageCount && completed())) return "current";
      return "cleared";
    }

    function stepLabel(stage) {
      const medalCount = medal(stage);
      const notes = [`Этап ${stage}`];
      if (stage % REGION_SIZE === 0) notes.push("босс");
      if (status(stage) === "locked") notes.push("закрыт");
      if (status(stage) === "current") notes.push("текущий этап");
      if (medalCount) notes.push(`${medalCount} из 3 звёзд`);
      return notes.join(", ");
    }

    function renderRegion() {
      const region = regionFor(selected);
      const first = region * REGION_SIZE + 1;
      const world = worlds[region];
      const label = `${first}–${first + REGION_SIZE - 1}`;
      worldTitle.textContent = world.name;
      worldRange.textContent = `Этапы ${label}`;
      nodes.style.setProperty("--region-color", cssColor(world.color));
      for (const [index, pin] of pins.entries()) {
        const locked = index > regionFor(frontier());
        pin.setAttribute("aria-pressed", String(index === region));
        pin.classList.toggle("is-locked", locked);
        pin.classList.toggle("is-frontier", index === regionFor(frontier()));
        pin.setAttribute("aria-label", `${worlds[index].name}${locked ? ", закрытый мир" : ""}`);
      }

      // Reusing the focused stage button keeps keyboard focus and the mobile scroll position.
      if (displayedRegion !== region) {
        nodes.innerHTML = Array.from({ length: REGION_SIZE }, (_, i) =>
          `<button type="button" class="campaign-map__step" data-map-stage="${first + i}"></button>`).join("");
        displayedRegion = region;
      }
      for (const node of nodes.children) {
        const stage = Number(node.dataset.mapStage);
        const state = status(stage);
        const medalCount = medal(stage);
        const selection = stage === selected;
        const accessibleName = stepLabel(stage);
        node.className = `campaign-map__step is-${state}${stage % REGION_SIZE ? "" : " is-boss"}`;
        node.setAttribute("aria-pressed", String(selection));
        node.setAttribute("aria-label", accessibleName);
        node.title = accessibleName;
        const body = `<span class="campaign-map__step-number">${stage}${state === "locked" ? icon("lock", "campaign-map__little-lock") : ""}</span>${stars(medalCount, false)}`;
        if (node.dataset.mark !== `${state}:${medalCount}`) {
          node.innerHTML = body;
          node.dataset.mark = `${state}:${medalCount}`;
        }
      }
    }

    function enemyList(info, worldIndex) {
      const enemies = new Map();
      for (const enemy of info.enemies || []) {
        const isBoss = enemy.boss ?? info.boss;
        const index = Number.isInteger(enemy.index) ? enemy.index : 0;
        const key = isBoss ? "boss" : index;
        const previous = enemies.get(key);
        if (previous) previous.count++;
        else enemies.set(key, { ...enemy, count: 1, image: isBoss ? `boss-${worldIndex}` : `enemy-${worldIndex}-${index}` });
      }
      return [...enemies.values()].map(enemy => `<figure class="campaign-map__enemy" title="${escape(enemy.desc)}">
        <span class="campaign-map__enemy-portrait"><img src="assets/${enemy.image}.png" alt="" decoding="async">${enemy.count > 1 ? `<b>×${enemy.count}</b>` : ""}</span>
        <figcaption>${escape(enemy.name)}</figcaption>
      </figure>`).join("");
    }

    function renderDossier() {
      const worldIndex = regionFor(selected);
      const world = worlds[worldIndex];
      const info = data?.getStage?.(selected) || {};
      const boss = info.boss ?? selected % REGION_SIZE === 0;
      const state = status(selected);
      const count = info.goal || 1;
      const winLabel = boss ? "Поединок с боссом" : `Цель · ${count} ${targetWord(count)}`;
      const name = boss ? world.boss.name : info.name || world.name;
      const actionLabel = state === "locked" ? "Этап закрыт" : state === "cleared" ? "Переиграть этап" : "В бой";
      const detail = state === "locked" ? `Завершите этап ${selected - 1}` : state === "cleared" ? "Повторное прохождение" : "Текущий этап кампании";
      const thresholds = [
        [3, info.expertTime],
        [2, info.fastTime]
      ].filter(([, limit]) => Number.isFinite(limit) && limit > 0);
      dossier.innerHTML = `<div class="campaign-map__dossier-banner" style="--region-color:${cssColor(world.color)}">
        <img class="campaign-map__dossier-scene" src="assets/world-${worldIndex}.jpg" alt="" decoding="async">
        <span class="campaign-map__dossier-label">Этап ${selected}${boss ? " · Босс" : ""}</span>
        <h2>${escape(name)}</h2>
        <div class="campaign-map__score">${stars(medal(selected), true)}<span>${escape(detail)}</span></div>
      </div>
      <div class="campaign-map__dossier-body">
        <p class="campaign-map__world-note">${escape(boss ? world.boss.desc : world.desc)}</p>
        <div class="campaign-map__field-title"><h3>${boss ? "Противник" : "Противники"}</h3><span>${winLabel}</span></div>
        <div class="campaign-map__enemies${boss ? " is-boss" : ""}">${enemyList(info, worldIndex)}</div>
        ${thresholds.length ? `<div class="campaign-map__thresholds" aria-label="Время для звёзд">${thresholds.map(([score, limit]) =>
          `<span>${stars(score, true)}<span>до ${number.format(limit)} с</span></span>`).join("")}</div>` : ""}
        <button type="button" class="campaign-map__march" data-map-launch${state === "locked" ? " disabled" : ""}>${icon(state === "locked" ? "lock" : "sword")}<span>${actionLabel}</span></button>
      </div>`;
    }

    function renderWallet() {
      for (const node of wallet) {
        const value = Number(data?.currencies?.[node.dataset.mapCurrency]) || 0;
        const text = value < 1000 ? number.format(value) : shortNumber.format(value);
        if (node.textContent !== text) node.textContent = text;
      }
    }

    function render() {
      renderWallet();
      const key = `${selected}:${frontier()}:${completed()}:` + Array.from({ length: stageCount }, (_, index) => medal(index + 1)).join("");
      if (renderedProgress === key) return;
      renderedProgress = key;
      renderRegion();
      renderDossier();
    }

    function update(next) {
      if (!next) return;
      data = next;
      if (next.selectedStage !== undefined) selected = pickStage(next.selectedStage);
      render();
    }

    function select(stage) {
      if (!data) return false;
      const next = pickStage(stage);
      if (next === selected) return false;
      selected = next;
      render();
      return true;
    }

    function show(next) {
      if (!next) return;
      selected = pickStage(next.selectedStage ?? next.stage);
      renderedProgress = "";
      element.hidden = false;
      update(next);
      element.scrollIntoView({ block: "start" });
      heading.focus({ preventScroll: true });
    }

    function hide() {
      element.hidden = true;
    }

    function chooseRegion(region) {
      const first = region * REGION_SIZE + 1;
      const within = regionFor(frontier()) === region;
      return select(within ? frontier() : first);
    }

    const play = () => onSound?.("ui");
    element.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button || button.disabled) return;
      if (button.hasAttribute("data-map-back")) {
        play();
        onBack?.();
      } else if (button.dataset.mapOpen) {
        play();
        onOpen?.(button.dataset.mapOpen);
      } else if (button.dataset.mapRegion !== undefined) {
        if (chooseRegion(Number(button.dataset.mapRegion))) play();
      } else if (button.dataset.mapStage) {
        if (select(Number(button.dataset.mapStage))) play();
      } else if (button.hasAttribute("data-map-launch") && status(selected) !== "locked") {
        play();
        onSelect?.(selected);
      }
    });
    element.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        event.preventDefault();
        play();
        onBack?.();
        return;
      }
      const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      const button = event.target;
      if (!direction || !button.dataset) return;
      if (button.dataset.mapStage) {
        event.preventDefault();
        const stage = pickStage(Number(button.dataset.mapStage) + direction);
        if (select(stage)) play();
        nodes.querySelector(`[data-map-stage="${stage}"]`)?.focus();
      } else if (button.dataset.mapRegion !== undefined) {
        event.preventDefault();
        const region = Math.min(worlds.length - 1, Math.max(0, Number(button.dataset.mapRegion) + direction));
        if (chooseRegion(region)) play();
        pins[region]?.focus();
      }
    });

    return { show, hide, update, select, getSelection: () => selected };
  }

  game.WorldMap = Object.freeze({ create });
}());
