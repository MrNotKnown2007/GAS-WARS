(function () {
  "use strict";

  const game = globalThis.P3000 = globalThis.P3000 || {};
  const VERSION = 1;
  const FORMAT = "perdezh3000-monster-fart";
  const KEY = "p3000.monster-fart.v1";
  const LEGACY_KEY = "p3000rpg";
  const MAX_NUMBER = Number.MAX_SAFE_INTEGER;
  const UPGRADE_CAPS = { click: 200, critChance: 45, critPower: 65, speed: 35, skill: 100 };
  const GAS_IDS = new Set(["burst", "heavy", "poison", "jet"]);
  const MUSIC_TRACKS = new Set(["josh", "world", "custom"]);

  function record(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
  }

  function bounded(value, fallback = 0, upper = MAX_NUMBER, lower = 0) {
    return Number.isFinite(value) ? Math.min(upper, Math.max(lower, value)) : fallback;
  }

  function integer(value, fallback = 0, upper = MAX_NUMBER, lower = 0) {
    return Math.floor(bounded(value, fallback, upper, lower));
  }

  function safeId(value) {
    return typeof value === "string" && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(value) ? value : "";
  }

  function safeText(value, fallback) {
    return typeof value === "string" ? value.replace(/[<>&"'`\x00-\x1f]/g, "").trim().slice(0, 90) || fallback : fallback;
  }

  function numberMap(value, upper = MAX_NUMBER, decimal = false) {
    const normalize = decimal ? bounded : integer;
    return Object.fromEntries(Object.entries(record(value)).filter(([id]) => safeId(id)).slice(0, 128)
      .map(([id, amount]) => [id, normalize(amount, 0, upper)]));
  }

  function flagMap(value) {
    return Object.fromEntries(Object.entries(record(value)).filter(([id, flag]) => safeId(id) && flag === true).slice(0, 128));
  }

  function emptyRun() {
    return {
      stage: 1, bestStage: 1, stageKills: 0, stageElapsed: 0, gold: 0, heroes: {}, upgrades: {}, skills: {}, bosses: {},
      mode: null, replay: null, battle: null, cooldowns: {}, buffs: {}, campaignComplete: false,
      gas: { pressure: 30, combo: 0, comboTime: 0 }
    };
  }

  function create(now = Date.now()) {
    return {
      ...emptyRun(), diamonds: 0, crystals: 0, scrolls: 0, scrap: 0,
      settings: { autoBuy: false, master: 1, music: 0.4, sfx: 0.7, voices: true, voiceVolume: 0.75, shake: true,
        musicTrack: "josh", gasId: "burst" },
      records: { kills: 0, clicks: 0, critical: 0, bosses: 0, skills: 0, modes: 0, prestiges: 0, bestStage: 1 },
      modeBest: {}, stageMedals: {}, inventory: [], equipped: {}, artifacts: {}, tree: {}, claimed: {},
      daily: { last: -1, streak: 0 }, periods: {}, lastSeen: now
    };
  }

  function normalizeItem(value) {
    const source = record(value);
    const id = safeId(source.id);
    const slot = source.slot;
    if (!id || !Number.isInteger(slot) || slot < 0 || slot > 6) return null;
    return {
      id, slot, name: safeText(source.name, "Трофей"), rarity: integer(source.rarity, 0, 5),
      level: integer(source.level, 1, 50, 1), power: bounded(source.power, 0.05, 2, 0.001),
      forgeRank: integer(source.forgeRank, 0, 5), affix: safeId(source.affix)
    };
  }

  function normalizeBattle(value) {
    const source = record(value);
    if (typeof source.key !== "string" || !source.key || source.key.length > 120 || !Number.isFinite(source.hp)) return null;
    return {
      key: source.key, hp: bounded(source.hp), bossTime: source.bossTime === null ? null : bounded(source.bossTime, 0, 3600),
      counterBeat: integer(source.counterBeat, 0, 4), bossFailed: source.bossFailed === true, spawnDelay: bounded(source.spawnDelay, 0, 60),
      farmKills: integer(source.farmKills, 0, 100000),
      enemyHp: numberMap(source.enemyHp, MAX_NUMBER, true), allyHp: numberMap(source.allyHp, MAX_NUMBER, true),
      enemyWait: bounded(source.enemyWait, 0, 60), defeated: source.defeated === true,
      nextStage: Number.isInteger(source.nextStage) && source.nextStage > 0 && source.nextStage <= 50 ? source.nextStage : null,
      encounter: typeof source.encounter === "string" && source.encounter.length <= 120 ? source.encounter : ""
    };
  }

  function normalizeMode(value) {
    const source = record(value);
    const id = safeId(source.id);
    if (!id) return null;
    return {
      id, score: integer(source.score, 0, 100000), remaining: source.remaining === null ? null : bounded(source.remaining, 0, 3600),
      difficulty: integer(source.difficulty, 1, 100000, 1), battle: normalizeBattle(source.battle)
    };
  }

  function normalizeReplay(value, frontier, campaignComplete) {
    const source = record(value);
    const stage = source.stage;
    if (!Number.isInteger(stage) || stage < 1 || stage > 50 || stage > frontier || (stage === frontier && !campaignComplete)) {
      return null;
    }
    return {
      stage, kills: integer(source.kills, 0, 4), elapsed: bounded(source.elapsed, 0, 86_400), gold: integer(source.gold),
      battle: normalizeBattle(source.battle)
    };
  }

  function normalizeMedals(value, bestStage, finalBossCleared) {
    const source = record(value);
    const medals = {};
    const lastClear = finalBossCleared ? 50 : bestStage - 1;
    for (let stage = 1; stage <= 50; stage++) {
      const minimum = stage <= lastClear ? 1 : 0;
      const stars = integer(source[stage], minimum, 3, minimum);
      if (stars) medals[stage] = stars;
    }
    return medals;
  }

  function normalizeBuffs(value) {
    return Object.fromEntries(["poison", "team", "turbo", "gold", "scorch", "gasPoison", "gasRush"].flatMap(id => {
      const buff = record(record(value)[id]);
      const remaining = bounded(buff.remaining, 0, 3600);
      const targetId = safeId(buff.targetId);
      return remaining ? [[id, { remaining, power: bounded(buff.power), ...(targetId ? { targetId } : {}) }]] : [];
    }));
  }

  function normalizeGas(value) {
    const source = record(value);
    const comboTime = bounded(source.comboTime, 0, 1.6);
    return {
      pressure: integer(source.pressure, 30, 100),
      combo: comboTime ? integer(source.combo, 0, 20) : 0,
      comboTime
    };
  }

  function normalizePeriod(value) {
    const source = record(value);
    return { stamp: integer(source.stamp, -1), counts: numberMap(source.counts), claimed: flagMap(source.claimed) };
  }

  function normalize(value, now) {
    const source = record(value);
    const defaults = create(now);
    const settings = record(source.settings);
    const daily = record(source.daily);
    const periods = record(source.periods);
    const usedIds = new Set();
    const equipped = {};
    for (const [slot, value] of Object.entries(record(source.equipped))) {
      const item = normalizeItem(value);
      if (item && String(item.slot) === slot && !usedIds.has(item.id)) {
        usedIds.add(item.id);
        equipped[slot] = item;
      }
    }
    const inventory = [];
    for (const value of (Array.isArray(source.inventory) ? source.inventory : []).slice(0, 140)) {
      const item = normalizeItem(value);
      if (item && !usedIds.has(item.id)) {
        usedIds.add(item.id);
        inventory.push(item);
      }
    }
    const stage = integer(source.stage, 1, 50, 1);
    const bestStage = integer(source.bestStage, stage, 50, stage);
    const records = { ...defaults.records, ...numberMap(source.records) };
    records.bestStage = integer(records.bestStage, bestStage, 50, bestStage);
    const bosses = numberMap(source.bosses);
    const campaignComplete = stage === 50 && (source.campaignComplete === true || Boolean(bosses[4]));
    const mode = normalizeMode(source.mode);
    return {
      stage, bestStage, stageKills: integer(source.stageKills, 0, 1000), stageElapsed: bounded(source.stageElapsed, 0, 86_400),
      gold: integer(source.gold), diamonds: integer(source.diamonds), crystals: integer(source.crystals),
      scrolls: integer(source.scrolls), scrap: integer(source.scrap),
      heroes: numberMap(source.heroes, 500), skills: numberMap(source.skills, 75),
      upgrades: Object.fromEntries(Object.entries(UPGRADE_CAPS).map(([id, cap]) => [id, integer(record(source.upgrades)[id], 0, cap)])),
      bosses, records,
      settings: {
        autoBuy: settings.autoBuy === true, master: bounded(settings.master, 1, 1),
        music: bounded(settings.music, 0.4, 1), sfx: bounded(settings.sfx, 0.7, 1),
        voices: settings.voices !== false, voiceVolume: bounded(settings.voiceVolume, 0.75, 1), shake: settings.shake !== false,
        musicTrack: MUSIC_TRACKS.has(settings.musicTrack) ? settings.musicTrack : "josh",
        gasId: GAS_IDS.has(settings.gasId) ? settings.gasId : "burst"
      },
      mode, modeBest: numberMap(source.modeBest), battle: normalizeBattle(source.battle),
      replay: mode ? null : normalizeReplay(source.replay, stage, campaignComplete),
      cooldowns: numberMap(source.cooldowns, 3600, true), buffs: normalizeBuffs(source.buffs), gas: normalizeGas(source.gas),
      campaignComplete, stageMedals: normalizeMedals(source.stageMedals, records.bestStage, campaignComplete || Boolean(records.finalBoss)),
      inventory, equipped, artifacts: numberMap(source.artifacts, 25), tree: numberMap(source.tree, 25),
      claimed: flagMap(source.claimed), daily: { last: integer(daily.last, -1), streak: integer(daily.streak) },
      periods: { daily: normalizePeriod(periods.daily), weekly: normalizePeriod(periods.weekly) },
      lastSeen: integer(source.lastSeen, now, now)
    };
  }

  function legacyItem(value, fallback, stage) {
    const source = record(value);
    return normalizeItem({
      id: safeId(source.id) || fallback, slot: source.sl, name: source.n, rarity: source.r, level: stage,
      power: bounded(source.v, 2, 300) / (source.sl === 3 ? 100 : 180)
    });
  }

  function migrate(value, now) {
    const old = record(value);
    const state = create(now);
    const oldBosses = Array.isArray(old.boss) ? old.boss : [];
    const oldQuests = Array.isArray(old.qk) ? old.qk : [];
    const world = integer(old.w, 0, 4);
    let stage = 1 + world * 10 + Math.min(9, integer(oldQuests[world]));
    for (let index = 0; index < 5; index++) {
      if (!oldBosses[index]) continue;
      state.bosses[index] = 1;
      stage = Math.max(stage, Math.min(50, (index + 1) * 10 + 1));
    }
    state.stage = stage;
    state.bestStage = stage;
    state.records.bestStage = stage;
    state.records.kills = integer(old.kills);
    state.records.bosses = Object.keys(state.bosses).length;
    state.campaignComplete = Boolean(state.bosses[4]);
    state.gold = integer(old.coins);
    state.diamonds = 3 * state.records.bosses;

    const stats = record(old.st);
    const lateCampaign = Math.max(0, stage - 11);
    // The old action-RPG and the clicker use different health scales at the same world.
    const entryClick = Math.floor(1.8 * (stage - 1) + 1.08 * lateCampaign);
    state.upgrades = {
      click: Math.max(entryClick, integer(stats.atk) + Math.max(0, integer(old.lvl, 1) - 1)),
      critChance: integer(stats.crit), speed: integer(stats.spd),
      skill: Math.floor((integer(stats.hp) + integer(stats.def) + integer(stats.gas)) / 3)
    };
    const helper = integer(old.helper);
    if (helper) state.heroes["hero-01"] = helper + Math.floor(1.65 * (stage - 1) + 0.87 * lateCampaign);
    if (old.mute === true) state.settings = { ...state.settings, music: 0, sfx: 0, voices: false };
    for (const [slot, value] of Object.entries(record(old.eq))) {
      const item = legacyItem(value, `legacy-equipped-${slot}`, stage);
      if (item && String(item.slot) === slot) state.equipped[slot] = item;
    }
    state.inventory = (Array.isArray(old.inv) ? old.inv : []).slice(0, 140)
      .map((item, index) => legacyItem(item, `legacy-${index}`, stage)).filter(Boolean);
    return normalize(state, now);
  }

  function decode(text, now) {
    if (typeof text !== "string" || text.length > 2_000_000) throw new Error("Недопустимый размер файла сохранения.");
    let parsed;
    try { parsed = JSON.parse(text.replace(/^\uFEFF/, "")); }
    catch { throw new Error("Файл сохранения повреждён."); }
    if (parsed?.format === FORMAT) {
      if (parsed.version !== VERSION) throw new Error("Версия сохранения не поддерживается.");
      if (!Number.isInteger(parsed.state?.stage) || parsed.state.stage < 1 || parsed.state.stage > 50) {
        throw new Error("В сохранении отсутствует этап кампании.");
      }
      return normalize(parsed.state, now);
    }
    if (Number.isInteger(parsed?.lvl) && Number.isFinite(parsed?.coins) && Array.isArray(parsed?.boss)) {
      return migrate(parsed, now);
    }
    throw new Error("Это сохранение другой игры.");
  }

  function load(now = Date.now()) {
    for (const key of [KEY, LEGACY_KEY]) {
      try {
        const text = globalThis.localStorage.getItem(key);
        if (text) return decode(text, now);
      } catch { /* Continue with the remaining source when a save cannot be opened. */ }
    }
    return create(now);
  }

  function exportSave(state) {
    return JSON.stringify({ format: FORMAT, version: VERSION, state }, null, 2);
  }

  function save(state, now = Date.now()) {
    try {
      const snapshot = { format: FORMAT, version: VERSION, state: { ...state, lastSeen: now } };
      globalThis.localStorage.setItem(KEY, JSON.stringify(snapshot));
      state.lastSeen = now;
      return true;
    } catch { return false; }
  }

  function importSave(state, text, now = Date.now()) {
    const imported = decode(text, now);
    imported.lastSeen = now;
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state, imported);
    save(state, now);
    return state;
  }

  game.State = Object.freeze({ create, emptyRun, load, save, exportSave, importSave });
}());
