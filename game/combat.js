(function () {
  "use strict";

  const game = globalThis.P3000 = globalThis.P3000 || {};
  const MAX_VALUE = Number.MAX_SAFE_INTEGER;
  const MAX_LEVEL = 500;
  const EVOLUTION_LEVELS = [25, 50, 100];
  const CAMPAIGN_END = 50;
  const BOSS_SECONDS = 30;
  const COUNTER_MARKS = [23, 16, 9, 2];
  const COUNTER_WINDOW = 1.4;
  const COUNTER_CHARGE = 0.35;
  const COUNTER_REFUND = 15;
  const COUNTER_LOSS = 18;
  const SPAWN_DELAY = 0.35;
  const CLEAR_DELAY = 0.88;
  const ENEMY_OPENING = 2.45;
  const MAX_PRESSURE = 100;
  const START_PRESSURE = 30;
  const MAX_COMBO = 20;
  const COMBO_SECONDS = 1.6;
  const GAS = Object.freeze([
    Object.freeze({
      id: "burst", name: "Короткий пук", desc: "Быстрый хлопок восстанавливает давление. Заряд возвращает больше.",
      color: "#b4e878", cost: 0, gain: 11, damage: 1, chargeDamage: 0.95, lift: 0.45
    }),
    Object.freeze({
      id: "heavy", name: "Тяжёлый залп", desc: "Сразу наносит 2,4× урона обычного хлопка. Заряд усиливает залп.",
      color: "#ff9766", cost: 30, gain: 0, damage: 2.4, chargeDamage: 1.65, lift: 0.76
    }),
    Object.freeze({
      id: "poison", name: "Ядовитый шлейф", desc: "Оставляет облако на 4 с. Долгий заряд усиливает яд и продлевает шлейф.",
      color: "#78d893", cost: 23, gain: 0, damage: 0.75, chargeDamage: 0.65, lift: 0.36
    }),
    Object.freeze({
      id: "jet", name: "Реактивный пук", desc: "Подбрасывает героя выше и ускоряет атаки команды на 5 с.",
      color: "#78d9ff", cost: 26, gain: 0, damage: 1.35, chargeDamage: 1, lift: 1
    })
  ]);
  const GAS_BY_ID = new Map(GAS.map(gas => [gas.id, gas]));
  const HERO_GASES = { poison: "poison", speed: "jet", boss: "heavy", damage: "heavy", critPower: "heavy" };
  const TRAITS = {
    damage: "damage", click: "click", auto: "dps", gold: "gold",
    critChance: "crit", critPower: "critPowerFlat", skill: "skill", boss: "bossDamage",
    speed: "speed", poison: "poison", loot: "loot"
  };
  const UPGRADE_COST = {
    click: [18, 1.17, 200], critChance: [45, 1.23, 45], critPower: [70, 1.23, 65],
    speed: [55, 1.23, 35], skill: [90, 1.22, 100]
  };
  const SKILL_RULES = [
    { type: "strike", power: 12 }, { type: "poison", power: 2, duration: 8 },
    { type: "strike", power: 23 }, { type: "nuclear", power: 60 },
    { type: "team", power: 1.9, duration: 12 }, { type: "turbo", power: 1.75, duration: 10 },
    { type: "gold", power: 2.4, duration: 12 }
  ];
  const ENCOUNTERS = [
    [0, 1, 2, 3], [3, 0, 1, 2], [2, 3, 0, 1],
    [1, 2, 3, 0], [0, 2, 0, 3], [3, 3, 0, 1],
    [2, 0, 2, 1], [1, 1, 2, 0], [0, 2, 3, 3]
  ];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const finite = value => Math.min(MAX_VALUE, value);
  const campaignWorld = stage => Math.min(4, Math.floor((stage - 1) / 10));
  const health = stage => 46 * 1.275 ** (stage - 1) * 1.12 ** Math.max(0, stage - 11);
  const bounty = stage => 11 * 1.26 ** (stage - 1) * 1.127 ** Math.max(0, stage - 10);
  const isBossRound = stage => stage > 0 && stage % 10 === 0;
  const campaignGoal = stage => isBossRound(stage) ? 1 : stage === 1 ? 3 : 4;

  function describeEnemy(world, index, boss) {
    const creature = boss ? world.boss : world.enemies[index];
    return { ...creature, index, boss, color: creature.color || world.color };
  }

  function stageInfo(stage) {
    if (!Number.isInteger(stage) || stage < 1 || stage > CAMPAIGN_END) return null;
    const worldIndex = campaignWorld(stage);
    const world = game.Data.worlds[worldIndex];
    const boss = isBossRound(stage);
    const goal = campaignGoal(stage);
    const indices = boss ? [0] : ENCOUNTERS[(stage - 1) % 10].slice(0, goal)
      .map(index => (index + worldIndex * 2) % world.enemies.length);
    return {
      stage, worldIndex, boss, goal, name: boss ? world.boss.name : game.Data.stageNames?.[worldIndex]?.[(stage - 1) % 10],
      enemies: indices.map(index => describeEnemy(world, index, boss)),
      expertTime: boss ? 9 : goal === 3 ? 6 : 9,
      fastTime: boss ? 18 : goal === 3 ? 14 : 22
    };
  }

  function evolutionRank(level) {
    return EVOLUTION_LEVELS.filter(milestone => level >= milestone).length;
  }

  function levelPrice(base, growth, level) {
    return Math.max(1, Math.ceil(base * growth ** level));
  }

  function bulkPurchase(base, growth, level, quantity, balance, cap = MAX_LEVEL) {
    const buyMax = quantity === "max";
    const bulk = [1, 10, 100].includes(Number(quantity)) ? Number(quantity) : 1;
    const requested = buyMax ? cap - level : Math.min(bulk, cap - level);
    let count = 0;
    let cost = 0;
    while (count < requested) {
      const next = levelPrice(base, growth, level + count);
      if (next > MAX_VALUE - cost || (buyMax && next > balance - cost)) break;
      cost += next;
      count++;
    }
    return { count, cost, affordable: count > 0 && (buyMax || count === requested) && cost <= balance };
  }

  function makeBattle(bossFailed = false) {
    return {
      key: "", hp: 0, bossTime: null, counterBeat: 0, bossFailed, spawnDelay: 0, farmKills: 0,
      enemyHp: {}, allyHp: {}, enemyWait: ENEMY_OPENING, defeated: false, nextStage: null, encounter: ""
    };
  }

  function totalDps(hero, level) {
    if (!level) return 0;
    const growth = hero.growth > 1 && hero.growth < 1.25 ? hero.growth : 1.111;
    return finite(hero.dps * growth ** (level - 1) * (1 + 0.032 * (level - 1)) * 2.15 ** evolutionRank(level));
  }

  function create({ state, bonus = () => ({}), onReward = () => {}, emit = () => {}, random = Math.random }) {
    const { heroes, worlds, skills, upgrades, modes } = game.Data;
    const heroById = new Map(heroes.map((hero, index) => [hero.id, { hero, index }]));
    const skillById = new Map(skills.map((skill, index) => [skill.id, { skill, rule: SKILL_RULES[index] }]));
    const upgradeById = new Map(upgrades.map(upgrade => [upgrade.id, upgrade]));
    const modeById = new Map(modes.map(mode => [mode.id, mode]));
    const heroClocks = new Map();
    let enemy;
    let enemies = [];
    let allies = [];
    let autoWait = 0;
    let poisonWait = 0;
    let gasPoisonWait = 0;
    let stats;

    function record(key, amount = 1) {
      if (game.Meta?.record) game.Meta.record(state, key, amount);
      else state.records[key] = (state.records[key] || 0) + amount;
    }

    function heroDelay(index) {
      return clamp(heroes[index].anim?.period || 1.2, 0.7, 2.3);
    }

    function traitBonuses() {
      const combined = { ...bonus() };
      for (const hero of heroes) {
        const level = state.heroes[hero.id];
        const key = TRAITS[hero.trait?.kind];
        if (!level || !key) continue;
        const power = Number(hero.trait.power) || 0;
        combined[key] = (combined[key] || 0) + power * (1 + 0.22 * evolutionRank(level));
      }
      return combined;
    }

    function readStats(includeBuffs = true) {
      const effects = traitBonuses();
      const buffs = includeBuffs ? state.buffs : {};
      const { click = 0, critChance = 0, critPower = 0, speed = 0, skill = 0 } = state.upgrades;
      const globalDamage = 1 + (effects.damage || 0);
      const rate = Math.min(8, (1 + 0.058 * speed) * (1 + (effects.speed || 0)) * (buffs.turbo?.power || 1));
      const teamSpeed = Math.min(8, rate * (buffs.gasRush?.power || 1));
      const dpsFactor = globalDamage * (1 + (effects.dps || 0)) * (buffs.team?.power || 1) * teamSpeed;
      const currentHp = includeBuffs ? activeBattle()?.allyHp : null;
      const dps = heroes.reduce((sum, hero) => sum + (currentHp?.[hero.id] === 0 ? 0 : totalDps(hero, state.heroes[hero.id])), 0);
      return {
        click: finite(14 * 1.114 ** click * (1 + 0.038 * click) * globalDamage * (1 + (effects.click || 0))),
        dps: finite(dps * dpsFactor),
        dpsFactor,
        crit: clamp(0.06 + critChance * 0.013 + (effects.crit || 0), 0, 0.7),
        critMult: clamp((2.25 + critPower * 0.14 + (effects.critPowerFlat || 0)) * (1 + (effects.critMult || 0)), 1, 40),
        speed: rate,
        teamSpeed,
        goldFactor: (1 + (effects.gold || 0)) * (buffs.gold?.power || 1),
        bossFactor: 1 + (effects.bossDamage || 0),
        bossReward: 1 + (effects.boss || 0),
        skillFactor: (1 + 0.07 * skill) * (1 + (effects.skill || 0)),
        poisonFactor: 1 + (effects.poison || 0),
        pressureFactor: 1 + (effects.pressureGain || 0),
        gasDamage: effects.gasDamage || 0,
        cooldownFactor: 1 - clamp(effects.cooldown || 0, 0, 0.6),
        loot: effects.loot || 0
      };
    }

    function currentMode() {
      return state.mode && modeById.get(state.mode.id);
    }

    function campaignFinished() {
      return state.campaignComplete || Boolean(state.bosses[4]);
    }

    function activeBattle() {
      return state.mode?.battle || state.replay?.battle || state.battle;
    }

    function syncAllies(battle) {
      battle.allyHp ||= {};
      const vitality = 1.078 ** (state.stage - 1);
      const leaderLevel = state.upgrades.click || 0;
      const roster = [{ ...game.Data.hero, id: "lead", art: null, lead: true, level: leaderLevel,
        maxHp: Math.round(145 * vitality * (1 + 0.009 * leaderLevel)) }];
      for (const [index, hero] of heroes.entries()) {
        const level = state.heroes[hero.id];
        if (!level) continue;
        const maxHp = Math.round((100 + index * 6) * vitality * (1 + 0.012 * level) * (1 + 0.13 * evolutionRank(level)));
        roster.push({ id: hero.id, name: hero.name, art: hero.art, color: hero.color, anim: hero.anim,
          level, lead: false, maxHp, evolved: evolutionRank(level) });
      }
      allies = roster.map(unit => {
        const hp = clamp(battle.allyHp[unit.id] ?? unit.maxHp, 0, unit.maxHp);
        battle.allyHp[unit.id] = hp;
        return { ...unit, hp };
      });
    }

    function findTarget(id) {
      return id ? enemies.find(unit => unit.id === id && unit.hp > 0) : enemies.find(unit => unit.hp > 0);
    }

    function selectEnemy() {
      enemy = findTarget() || enemies[enemies.length - 1] || null;
    }

    function targetSpec() {
      const replay = state.replay;
      const stage = replay?.stage || state.stage;
      const mode = currentMode();
      if (!mode && !replay && campaignFinished()) return null;
      const score = state.mode?.score || 0;
      const difficulty = mode ? state.mode.difficulty : stage;
      let worldIndex = campaignWorld(mode ? difficulty : stage);
      if (mode?.world !== undefined) worldIndex = mode.world;
      if (mode?.id === "siege") worldIndex = Math.min(4, score + 2);
      const world = worlds[worldIndex];
      const battle = activeBattle();
      let boss = isBossRound(stage) && !battle.bossFailed;
      let scale = boss ? 5.2 : 1;
      let sequence = battle.bossFailed ? battle.farmKills : replay?.kills ?? state.stageKills;
      if (mode) {
        boss = mode.id === "siege" || (mode.id === "tower" || mode.id === "wave" ? (score + 1) % 5 === 0 : score + 1 === mode.goal && mode.id !== "time");
        const growth = mode.id === "wave" || mode.id === "tower" ? 1.19 : 1.09;
        scale = (mode.id === "siege" ? 1.3 : 0.65) * growth ** Math.min(score, 130) * (boss ? (mode.id === "siege" ? 4 : 3.25) : 1);
        sequence = score;
      }
      const index = ((stage - 1) * 3 + sequence) % world.enemies.length;
      const creature = !mode && !battle.bossFailed
        ? stageInfo(stage).enemies[sequence % campaignGoal(stage)]
        : describeEnemy(world, index, boss);
      let key = `s/${stage}/${state.stageKills}/${battle.bossFailed ? `f${sequence}` : "p"}`;
      if (mode) key = `m/${mode.id}/${difficulty}/${score}`;
      if (replay) key = `r/${stage}/${sequence}`;
      const maxHp = Math.max(1, Math.round(finite(health(difficulty) * scale)));
      return {
        ...creature, key, worldIndex, stage, difficulty, maxHp, hp: maxHp,
        modeId: mode?.id || null, replay: Boolean(replay)
      };
    }

    function spawn(notify = true) {
      const battle = activeBattle();
      const next = targetSpec();
      const { stage = state.stage, modeId } = next || {};
      const replay = state.replay;
      const mode = currentMode();
      const farm = battle.bossFailed;
      const encounter = mode ? `mode-${mode.id}-${state.mode.score}`
        : replay ? `replay-${stage}` : `stage-${stage}${farm ? `-farm-${battle.farmKills}` : ""}`;
      const restored = battle.encounter === encounter;
      const oldSave = !battle.encounter;
      const legacyResume = oldSave && battle.key === next?.key && battle.hp > 0;
      battle.spawnDelay = 0;
      battle.nextStage = null;
      if (!restored) {
        if (!oldSave && !mode && !farm) battle.allyHp = {};
        battle.enemyHp = {};
        battle.enemyWait = ENEMY_OPENING;
        battle.defeated = false;
        battle.encounter = encounter;
      }
      syncAllies(battle);
      if (!next) {
        enemies = [];
        selectEnemy();
        return;
      }
      const wave = mode || farm ? [next] : stageInfo(stage).enemies;
      const previousKills = replay?.kills ?? state.stageKills;
      enemies = wave.map((creature, slot) => {
        const id = `enemy-${encounter}-${slot}`;
        const key = mode || farm ? next.key : replay ? `r/${stage}/${slot}` : `s/${stage}/${slot}/p`;
        const hp = restored ? clamp(battle.enemyHp[id] ?? next.maxHp, 0, next.maxHp)
          : oldSave && !mode && !farm && slot < previousKills ? 0
          : legacyResume && key === next.key ? clamp(battle.hp, 1, next.maxHp) : next.maxHp;
        battle.enemyHp[id] = hp;
        return { ...next, ...creature, id, key, slot, modeId, hp };
      });
      selectEnemy();
      const resume = restored || legacyResume;
      battle.bossTime = enemy?.boss && !state.mode ? (resume && battle.bossTime > 0 ? Math.min(BOSS_SECONDS, battle.bossTime) : BOSS_SECONDS) : null;
      const passed = battle.bossTime === null ? 0 : COUNTER_MARKS.filter(mark => mark >= battle.bossTime).length;
      battle.counterBeat = Math.max(passed, resume && battle.bossTime !== null ? battle.counterBeat || 0 : 0);
      battle.key = enemy.key;
      battle.hp = enemy.hp;
      if (notify) emit({ type: "spawn", enemy: { ...enemy }, enemies: enemies.map(unit => ({ ...unit })) });
    }

    function bossCounter(battle) {
      if (state.mode || !enemy?.boss || enemy.hp <= 0 || battle.bossTime === null) return null;
      const remaining = battle.bossTime - COUNTER_MARKS[battle.counterBeat];
      if (!(remaining > 0 && remaining <= COUNTER_WINDOW)) return null;
      return { remaining, beat: battle.counterBeat + 1, minCharge: COUNTER_CHARGE, refund: COUNTER_REFUND, loss: COUNTER_LOSS };
    }

    function resolveCounter(battle, dodged, attackerId) {
      const gas = state.gas;
      const before = gas.pressure;
      const delta = dodged ? COUNTER_REFUND : -COUNTER_LOSS;
      gas.pressure = clamp(before + delta, 0, MAX_PRESSURE);
      const payload = { beat: ++battle.counterBeat, pressure: gas.pressure, enemy: { ...enemy } };
      if (dodged) payload.attackerId = attackerId;
      else {
        payload.attackerId = enemy?.id;
        payload.targetId = allies.find(unit => unit.hp > 0)?.id;
      }
      if (dodged) emit({ type: "bossDodge", ...payload, refund: gas.pressure - before });
      else emit({ type: "bossCounter", ...payload, lost: before - gas.pressure });
    }

    function addCurrency(id, amount) {
      state[id] = finite(state[id] + Math.max(0, Math.round(amount)));
    }

    function awardMedal(stage, elapsed) {
      const { expertTime, fastTime } = stageInfo(stage);
      const stars = elapsed <= expertTime ? 3 : elapsed <= fastTime ? 2 : 1;
      state.stageMedals[stage] = Math.max(state.stageMedals[stage] || 0, stars);
      return stars;
    }

    function canReplay(stage) {
      return Number.isInteger(stage) && stage > 0 &&
        (stage < state.stage || (stage === CAMPAIGN_END && state.stage === stage && campaignFinished()));
    }

    function restoreCampaign() {
      if (state.battle.spawnDelay > 0) {
        enemies = [];
        selectEnemy();
        syncAllies(state.battle);
      } else spawn();
    }

    function finishReplay(completed, reason) {
      const replay = state.replay;
      if (!replay) return false;
      const { stage, elapsed, gold, kills } = replay;
      const stars = completed ? awardMedal(stage, elapsed) : 0;
      state.replay = null;
      restoreCampaign();
      emit({ type: "replayEnd", stage, completed, stars, gold, elapsed, kills, reason });
      return true;
    }

    function startReplay(stage) {
      if (!canReplay(stage) || state.mode || state.replay) return false;
      state.replay = { stage, kills: 0, elapsed: 0, gold: 0, battle: makeBattle() };
      spawn();
      emit({ type: "replayStart", stage, worldIndex: campaignWorld(stage) });
      return true;
    }

    function exitReplay() {
      const won = state.replay && state.replay.kills >= campaignGoal(state.replay.stage);
      return finishReplay(Boolean(won), won ? "victory" : "exit");
    }

    function finishMode(completed, reason) {
      const mode = currentMode();
      if (!mode) return false;
      const { score, difficulty } = state.mode;
      const previousBest = state.modeBest[mode.id] || 0;
      const best = Math.max(previousBest, score);
      const modeWorld = enemy?.worldIndex ?? campaignWorld(difficulty);
      state.modeBest[mode.id] = best;
      state.mode = null;
      let gold = 0;
      let diamonds = 0;
      let scrolls = 0;
      if (completed) {
        const reward = {
          tower: [25, 1, 2], demon: [32, 2, 1], time: [40, 4, 0], siege: [55, 5, 2]
        }[mode.id] || [30, 2, 1];
        gold = Math.round(bounty(difficulty) * reward[0]);
        diamonds = reward[1];
        scrolls = reward[2];
      } else if (mode.id === "wave" && score >= 5) {
        gold = Math.round(bounty(difficulty) * Math.min(score, 80) * 0.8);
        diamonds = Math.floor(score / 5);
        scrolls = score >= 10 ? Math.floor(score / 10) : 0;
      }
      addCurrency("gold", gold);
      addCurrency("diamonds", diamonds);
      addCurrency("scrolls", scrolls);
      if (completed || gold) {
        record("modes");
        onReward({ kind: "mode", worldIndex: modeWorld, stage: state.stage, boss: mode.id === "demon" || mode.id === "siege",
          completed, modeId: mode.id, modeScore: score, gold, diamonds, scrolls, previousBest });
      }
      restoreCampaign();
      emit({ type: "modeEnd", modeId: mode.id, name: mode.name, completed, score, best, gold, diamonds, scrolls, reason });
      return true;
    }

    function defeat(target, effects) {
      const battle = activeBattle();
      const mode = currentMode();
      const replay = state.replay;
      const stage = target.stage;
      const boss = target.boss;
      const goldMultiplier = replay ? (boss ? 3 : 0.55) : (boss ? 9 * effects.bossReward : mode ? 0.65 : 1);
      const gold = Math.max(1, Math.round(bounty(target.difficulty) * effects.goldFactor * goldMultiplier));
      const diamonds = !mode && !replay && boss ? 2 + target.worldIndex * 2 : 0;
      addCurrency("gold", gold);
      addCurrency("diamonds", diamonds);
      record("kills");
      if (boss && !replay) record("bosses");
      let completed = false;
      let worldChanged = false;
      if (mode) {
        state.mode.score++;
        completed = Number.isFinite(mode.goal) && mode.goal > 0 && state.mode.score >= mode.goal;
      } else if (replay) {
        replay.kills++;
        replay.gold = finite(replay.gold + gold);
        completed = replay.kills >= campaignGoal(stage);
      } else if (battle.bossFailed) {
        battle.farmKills++;
      } else {
        if (boss) {
          state.bosses[target.worldIndex] = (state.bosses[target.worldIndex] || 0) + 1;
          if (stage === CAMPAIGN_END) state.campaignComplete = true;
        }
        state.stageKills++;
        if (state.stageKills >= campaignGoal(stage)) {
          completed = true;
          awardMedal(stage, state.stageElapsed);
          if (stage < CAMPAIGN_END) {
            state.stage = stage + 1;
            state.bestStage = Math.max(state.bestStage, state.stage);
            state.records.bestStage = Math.max(state.records.bestStage || 1, state.stage);
            state.stageKills = 0;
            state.stageElapsed = 0;
            worldChanged = campaignWorld(state.stage) !== target.worldIndex;
          }
        }
      }
      if (!findTarget()) {
        battle.bossTime = null;
        battle.spawnDelay = mode || battle.bossFailed ? SPAWN_DELAY : CLEAR_DELAY;
        battle.nextStage = !mode && !replay && completed && stage < CAMPAIGN_END ? state.stage : null;
      }
      if (!replay) {
        onReward({ kind: "kill", worldIndex: target.worldIndex, stage, boss, completed: !mode && boss,
          modeId: mode?.id || null, modeScore: state.mode?.score || 0, gold, diamonds, looting: effects.loot });
      }
      emit({ type: "kill", enemy: { ...target }, targetId: target.id, gold, diamonds, boss, stage, replay: Boolean(replay),
        finished: !replay && campaignFinished(), completed });
      if (worldChanged) emit({ type: "world", worldIndex: campaignWorld(state.stage), stage: state.stage, enemy: { ...target } });
    }

    function deal(rawDamage, source, effects, details = {}, target = findTarget()) {
      if (!target || target.hp <= 0 || activeBattle().defeated || !Number.isFinite(rawDamage) || rawDamage <= 0) return false;
      const damage = Math.max(1, Math.round(finite(rawDamage * (target.boss ? effects.bossFactor : 1))));
      target.hp = Math.max(0, target.hp - damage);
      const battle = activeBattle();
      battle.enemyHp[target.id] = target.hp;
      selectEnemy();
      battle.hp = enemy.hp;
      battle.key = enemy.key;
      emit({ type: "attack", source, damage, crit: false, attackerIds: [], targetId: target.id, enemy: { ...target }, ...details });
      if (target.hp === 0) defeat(target, effects);
      return true;
    }

    function attackUnits(id = "lead") {
      return allies.filter(unit => unit.hp > 0 && (id === "all" || unit.id === id));
    }

    function unitPower(unit, effects) {
      if (unit.lead) return effects.click;
      const { hero, index } = heroById.get(unit.id);
      return totalDps(hero, unit.level) * heroDelay(index) * effects.dpsFactor / effects.teamSpeed;
    }

    function attack(options = {}) {
      const target = findTarget(options?.targetId);
      const attackers = attackUnits(options?.unitId || "lead");
      if (!target || !attackers.length || activeBattle().defeated) return false;
      stats = readStats();
      const comboState = state.gas;
      const requested = GAS_BY_ID.get(options?.gasId) || GAS[0];
      const fallback = requested.cost > comboState.pressure;
      const gas = fallback ? GAS[0] : requested;
      const charge = clamp(Number(options?.charge) || 0, 0, 1);
      const combo = Math.min(MAX_COMBO, comboState.combo + 1);
      comboState.combo = combo;
      comboState.comboTime = COMBO_SECONDS;
      const restored = gas.gain ? Math.round((gas.gain + 6 * charge + (combo >= 5 ? 2 : 0)) * stats.pressureFactor) : 0;
      comboState.pressure = clamp(comboState.pressure - gas.cost + restored, 0, MAX_PRESSURE);
      const battle = activeBattle();
      if ((gas.id === "jet" || charge >= COUNTER_CHARGE) && bossCounter(battle)) resolveCounter(battle, true, attackers[0].id);
      const power = attackers.reduce((sum, unit) => sum + unitPower(unit, stats), 0);
      const gasPower = power * (1 + 0.028 * (combo - 1)) * (1 + stats.gasDamage * (gas.cost ? 1 : charge));
      const damage = gasPower * (gas.damage + gas.chargeDamage * charge);
      if (gas.id === "poison") {
        const existing = state.buffs.gasPoison?.targetId === target.id ? state.buffs.gasPoison : null;
        const power = gasPower * (0.62 + 0.7 * charge) * stats.poisonFactor;
        state.buffs.gasPoison = { remaining: Math.max(existing?.remaining || 0, 4 + charge * 1.5),
          power: Math.max(existing?.power || 0, power), targetId: target.id };
        if (!existing) gasPoisonWait = 0.45;
      }
      if (gas.id === "jet") {
        const existing = state.buffs.gasRush;
        state.buffs.gasRush = { remaining: 5, power: Math.max(existing?.power || 0, 1.24 + 0.26 * charge) };
      }
      const crit = random() < stats.crit;
      record("clicks");
      if (crit) record("critical");
      return deal(damage * (crit ? stats.critMult : 1), "click", stats, {
        attackerIds: attackers.map(unit => unit.id), attackerId: attackers[0].id, crit, gasId: gas.id, charge,
        pressure: comboState.pressure, combo, lift: gas.lift * (1 + 0.55 * charge), fallback
      }, target);
    }

    function stageUnlock(unlock) {
      return state.stage >= (unlock || 1);
    }

    function heroInfo(id, quantity = 1) {
      const entry = heroById.get(id);
      if (!entry) return null;
      const { hero, index } = entry;
      const level = state.heroes[id] || 0;
      const unlock = hero.unlock || Math.max(1, Math.ceil(index * 2.35));
      const unlocked = stageUnlock(unlock);
      const purchase = bulkPurchase(hero.cost, hero.costGrowth || 1.162 + (index % 4) * 0.004, level, quantity, state.gold);
      const evolved = evolutionRank(level);
      const evolution = evolved ? hero.evolution?.[evolved - 1] || null : null;
      const rawDps = totalDps(hero, level);
      const nextEvolution = EVOLUTION_LEVELS[evolved] || null;
      return {
        level, dps: finite(rawDps * (stats || readStats()).dpsFactor), cost: purchase.cost,
        quantity: purchase.count, evolved, evolution, nextEvolution, unlock, unlocked,
        available: unlocked && purchase.affordable, maxed: level >= MAX_LEVEL
      };
    }

    function buyHero(id, quantity = 1) {
      const info = heroInfo(id, quantity);
      if (!info?.available) return false;
      state.gold -= info.cost;
      state.heroes[id] = info.level + info.quantity;
      if (!info.level) heroClocks.delete(id);
      syncAllies(activeBattle());
      const evolved = evolutionRank(state.heroes[id]);
      stats = readStats();
      emit({ type: "purchase", kind: "hero", id, quantity: info.quantity, level: state.heroes[id],
        evolved: evolved > info.evolved, evolution: heroById.get(id).hero.evolution?.[evolved - 1] });
      return true;
    }

    function upgradeInfo(id) {
      if (!upgradeById.has(id)) return null;
      const [base, growth, cap] = UPGRADE_COST[id] || [75, 1.22, 100];
      const level = state.upgrades[id] || 0;
      const values = stats || readStats();
      const now = { click: values.click, critChance: values.crit, critPower: values.critMult, speed: values.speed, skill: values.skillFactor };
      const purchase = bulkPurchase(base, growth, level, 1, state.gold, cap);
      return { level, cost: purchase.cost, maxed: level >= cap, unlocked: true, available: purchase.affordable, value: now[id] };
    }

    function buyUpgrade(id) {
      const info = upgradeInfo(id);
      if (!info?.available) return false;
      state.gold -= info.cost;
      state.upgrades[id] = info.level + 1;
      if (id === "click") syncAllies(activeBattle());
      stats = readStats();
      emit({ type: "purchase", kind: "upgrade", id, level: state.upgrades[id] });
      return true;
    }

    function skillInfo(id) {
      const entry = skillById.get(id);
      if (!entry) return null;
      const { skill, rule } = entry;
      const rank = skills.indexOf(skill);
      const unlocked = stageUnlock(skill.unlock);
      const level = unlocked ? (state.skills[id] || 1) : 0;
      const purchase = bulkPurchase(34 + rank * 35, 1.225, level, 1, state.gold, 75);
      const cooldown = Math.max(skill.cooldown * 0.48, skill.cooldown / (1 + 0.024 * Math.max(0, level - 1))) * (stats || readStats()).cooldownFactor;
      const remaining = state.cooldowns[id] || 0;
      const power = (skill.power || rule.power) * (1 + 0.14 * Math.max(0, level - 1));
      const duration = (skill.duration || rule.duration || 0) * (1 + 0.025 * Math.max(0, level - 1));
      return { level, unlock: skill.unlock, unlocked, cost: purchase.cost, maxed: level >= 75,
        available: unlocked && purchase.affordable, cooldown, remaining, power, duration,
        ready: unlocked && remaining <= 0 && Boolean(findTarget()) && !activeBattle().defeated && allies.some(unit => unit.hp > 0) };
    }

    function buySkill(id) {
      const info = skillInfo(id);
      if (!info?.available) return false;
      state.gold -= info.cost;
      state.skills[id] = info.level + 1;
      emit({ type: "purchase", kind: "skill", id, level: state.skills[id] });
      return true;
    }

    function cast(id, options = {}) {
      const info = skillInfo(id);
      const target = findTarget(options.targetId);
      const caster = attackUnits(options.unitId || "lead")[0];
      if (!info?.ready || !target || !caster) return false;
      const { skill, rule } = skillById.get(id);
      state.cooldowns[id] = info.cooldown;
      record("skills");
      stats = readStats();
      const { duration, power } = info;
      const type = rule.type;
      const base = (unitPower(caster, stats) + stats.dps * 0.17) * stats.skillFactor;
      const attackDetails = { skillId: id, attackerId: caster.id, attackerIds: [caster.id] };
      emit({ type: "cast", ...attackDetails, targetId: target.id, color: skill.color, enemy: { ...target }, duration });
      if (type === "strike" || type === "nuclear") {
        if (type === "nuclear") {
          const overflow = base * power * (target.boss ? stats.bossFactor : 1) - target.hp;
          if (overflow > 0) state.buffs.scorch = { remaining: 2.6, power: Math.min(base * 14, overflow * 0.25) };
        }
        deal(base * power, "skill", stats, attackDetails, target);
      } else if (type === "poison") {
        state.buffs.poison = { remaining: duration, power: base * power * stats.poisonFactor, targetId: target.id };
        poisonWait = 0.5;
        deal(base, "skill", stats, attackDetails, target);
      } else {
        state.buffs[type] = { remaining: duration, power: Math.min(12, 1 + (power - 1) * stats.skillFactor) };
      }
      stats = readStats();
      return true;
    }

    function modeInfo(id) {
      const mode = modeById.get(id);
      if (!mode) return null;
      const unlocked = stageUnlock(mode.unlock);
      return {
        ...mode, unlocked, available: unlocked && !state.mode && !state.replay, active: state.mode?.id === id,
        best: state.modeBest[id] || 0, remaining: state.mode?.id === id ? state.mode.remaining : mode.seconds
      };
    }

    function startMode(id) {
      const mode = modeInfo(id);
      if (!mode?.available) return false;
      state.mode = {
        id, score: 0, remaining: mode.seconds || null,
        difficulty: Math.min(state.stage, mode.unlock + (mode.id === "siege" ? 9 : 6)),
        battle: makeBattle()
      };
      spawn();
      emit({ type: "modeStart", modeId: id, name: mode.name });
      return true;
    }

    function exitMode() {
      const mode = currentMode();
      const won = Boolean(mode?.goal && state.mode.score >= mode.goal);
      return finishMode(won, won ? "victory" : "exit");
    }

    function retryBoss() {
      if (state.mode || state.replay || !isBossRound(state.stage) || !state.battle.bossFailed || campaignFinished()) return false;
      state.battle = makeBattle();
      spawn();
      return true;
    }

    function failBoss() {
      const failed = { ...enemy };
      state.battle = makeBattle(true);
      spawn();
      emit({ type: "bossFailed", enemy: failed, stage: state.stage });
    }

    function retryBattle() {
      const battle = activeBattle();
      if (!battle.defeated || !findTarget()) return false;
      battle.defeated = false;
      battle.allyHp = {};
      battle.enemyWait = ENEMY_OPENING + 1.15;
      for (const unit of enemies) {
        if (unit.hp > 0) unit.hp = unit.maxHp;
        battle.enemyHp[unit.id] = unit.hp;
      }
      syncAllies(battle);
      selectEnemy();
      battle.hp = enemy.hp;
      if (enemy.boss && !state.mode) {
        battle.bossTime = BOSS_SECONDS;
        battle.counterBeat = 0;
      }
      heroClocks.clear();
      emit({ type: "battleRetry", stage: enemy.stage, enemy: { ...enemy } });
      return true;
    }

    function enemyTurn(battle, dt) {
      if (battle.defeated || battle.spawnDelay > 0) return;
      const livingEnemies = enemies.filter(unit => unit.hp > 0);
      const livingAllies = allies.filter(unit => unit.hp > 0);
      if (!livingEnemies.length || !livingAllies.length) return;
      battle.enemyWait = Math.max(0, battle.enemyWait - dt);
      if (battle.enemyWait > 0) return;
      const choose = list => list[clamp(Math.floor(random() * list.length), 0, list.length - 1)];
      const coordinated = livingEnemies.length > 1 && random() < 0.26;
      const attackers = coordinated ? livingEnemies : [choose(livingEnemies)];
      const target = choose(livingAllies);
      const force = attackers.reduce((sum, unit) => sum + 5.2 * 1.08 ** (Math.min(CAMPAIGN_END, unit.difficulty) - 1) *
        (unit.boss ? 2.05 : 1 + unit.index * 0.08), 0);
      const damage = Math.max(1, Math.round(force * (coordinated ? 0.78 : 1)));
      const attackerIds = attackers.map(unit => unit.id);
      target.hp = Math.max(0, target.hp - damage);
      battle.allyHp[target.id] = target.hp;
      battle.enemyWait = 2.25 + 0.95 * random();
      const payload = {
        attackerId: attackerIds[0], attackerIds, targetId: target.id, damage, ally: { ...target },
        enemy: { ...attackers[0] }, coordinated, gasId: attackers[0].boss ? "heavy" : coordinated ? "jet" : "poison"
      };
      emit({ type: "enemyAttack", ...payload });
      if (target.hp === 0) {
        emit({ type: "allyKO", targetId: target.id, unit: { ...target } });
        if (livingAllies.length === 1) {
          battle.defeated = true;
          emit({ type: "battleDefeated", stage: enemy.stage, modeId: state.mode?.id || null, replay: Boolean(state.replay) });
        }
      }
    }

    function autoBuy(elapsed) {
      autoWait = Math.max(0, autoWait - elapsed);
      if (!state.settings.autoBuy || autoWait > 0) return;
      autoWait = 0.85;
      let best = null;
      for (const hero of heroes) {
        const info = heroInfo(hero.id);
        if (!info?.available) continue;
        const efficiency = (totalDps(hero, info.level + 1) - totalDps(hero, info.level)) / info.cost;
        if (!best || efficiency > best.efficiency) best = { id: hero.id, efficiency };
      }
      if (best) buyHero(best.id);
    }

    function teamAttack(dt) {
      const heroesHit = [];
      const heroGasIds = {};
      let damage = 0;
      for (let index = 0; index < heroes.length; index++) {
        const hero = heroes[index];
        const level = state.heroes[hero.id];
        if (!level || activeBattle().allyHp[hero.id] === 0) continue;
        const interval = heroDelay(index);
        const initial = interval * (0.32 + index % 5 * 0.09);
        const remaining = (heroClocks.get(hero.id) ?? initial) - dt * stats.teamSpeed;
        const hits = remaining > 0 ? 0 : 1 + Math.floor(-remaining / interval);
        heroClocks.set(hero.id, remaining + hits * interval);
        if (remaining > 0) continue;
        damage += totalDps(hero, level) * interval * hits * stats.dpsFactor / stats.teamSpeed;
        heroesHit.push(hero.id);
        heroGasIds[hero.id] = HERO_GASES[hero.trait?.kind] || "burst";
      }
      if (damage > 0) deal(damage, "team", stats, {
        attackerId: heroesHit[0], attackerIds: heroesHit, heroId: heroesHit[0], heroIds: heroesHit,
        gasId: heroGasIds[heroesHit[0]], heroGasIds
      });
    }

    function tickEffects(dt) {
      for (const id of Object.keys(state.cooldowns)) {
        state.cooldowns[id] = Math.max(0, state.cooldowns[id] - dt);
        if (!state.cooldowns[id]) delete state.cooldowns[id];
      }
      const { poison, scorch, gasPoison } = state.buffs;
      if (poison || scorch) {
        poisonWait -= dt;
        if (poisonWait <= 0 && !activeBattle().defeated) {
          const target = findTarget(poison?.targetId);
          if (poison && target) deal(poison.power * 0.5, "skill", stats, { skillId: "poison", periodic: true }, target);
          if (scorch) deal(scorch.power * 0.5, "skill", stats, { skillId: "nuclear", periodic: true });
          poisonWait = 0.5;
        }
      }
      if (gasPoison) {
        gasPoisonWait -= dt;
        if (gasPoisonWait <= 0 && !activeBattle().defeated) {
          const target = findTarget(gasPoison.targetId);
          if (target) deal(gasPoison.power * 0.5, "gas", stats, { gasId: "poison", periodic: true }, target);
          gasPoisonWait = 0.5;
        }
      }
      for (const id of Object.keys(state.buffs)) {
        state.buffs[id].remaining = Math.max(0, state.buffs[id].remaining - dt);
        if (!state.buffs[id].remaining) delete state.buffs[id];
      }
    }

    function step(dt) {
      if (state.gas.comboTime > 0) {
        state.gas.comboTime = Math.max(0, state.gas.comboTime - dt);
        if (!state.gas.comboTime) state.gas.combo = 0;
      }
      stats = readStats();
      const battle = activeBattle();
      const mode = currentMode();
      const replay = state.replay;
      if (battle.defeated) {
        tickEffects(dt);
        autoBuy(dt);
        return;
      }
      if (replay && replay.kills < campaignGoal(replay.stage)) replay.elapsed += dt;
      else if (!mode && !replay && enemy?.stage === state.stage && !campaignFinished()) state.stageElapsed += dt;
      if (mode && state.mode.remaining !== null && state.mode.score < mode.goal) {
        state.mode.remaining = Math.max(0, state.mode.remaining - dt);
        if (state.mode.remaining <= 0) {
          finishMode(false, "time");
          return;
        }
      } else if (battle.bossTime !== null && enemy?.boss && enemy.hp > 0) {
        battle.bossTime = Math.max(0, battle.bossTime - dt);
        if (battle.bossTime <= COUNTER_MARKS[battle.counterBeat]) resolveCounter(battle, false);
        if (battle.bossTime <= 0) {
          if (replay) {
            finishReplay(false, "time");
            return;
          }
          failBoss();
        }
      }
      if (battle.spawnDelay > 0) {
        battle.spawnDelay = Math.max(0, battle.spawnDelay - dt);
        if (battle.spawnDelay <= 0) {
          if (mode && state.mode?.score >= mode.goal && mode.goal > 0) {
            finishMode(true, "victory");
            return;
          }
          if (replay && replay.kills >= campaignGoal(replay.stage)) {
            finishReplay(true, "victory");
            return;
          }
          spawn();
        }
      }
      tickEffects(dt);
      if (enemy?.hp > 0) teamAttack(dt);
      enemyTurn(activeBattle(), dt);
      autoBuy(dt);
    }

    function tick(dt) {
      // Short and bounded steps keep time-based combat stable after a slow frame.
      let remaining = clamp(Number(dt) || 0, 0, 1);
      while (remaining > 0.00001) {
        const elapsed = Math.min(0.1, remaining);
        step(elapsed);
        remaining -= elapsed;
      }
    }

    function restart() {
      state.battle ||= makeBattle();
      state.cooldowns ||= {};
      state.buffs ||= {};
      state.gas ||= { pressure: START_PRESSURE, combo: 0, comboTime: 0 };
      state.modeBest ||= {};
      state.stageMedals ||= {};
      state.stageElapsed ||= 0;
      if (state.mode && !currentMode()) state.mode = null;
      if (state.replay && (state.mode || !canReplay(state.replay.stage))) state.replay = null;
      if (state.replay) state.replay.battle ||= makeBattle();
      if (state.mode) {
        state.mode.battle ||= makeBattle();
        state.mode.difficulty ||= state.stage;
        const mode = currentMode();
        if (!mode.seconds) state.mode.remaining = null;
        if (mode.goal && state.mode.score >= mode.goal) finishMode(true, "victory");
      }
      heroClocks.clear();
      autoWait = poisonWait = gasPoisonWait = 0;
      stats = readStats();
      if (state.replay && state.replay.kills >= campaignGoal(state.replay.stage)) finishReplay(true, "victory");
      else if (state.replay || state.mode) spawn();
      else restoreCampaign();
    }

    function offline(seconds) {
      const elapsed = Math.min(8 * 60 * 60, Math.max(0, Math.floor(Number(seconds) || 0)));
      const effects = readStats(false);
      if (elapsed) {
        state.gas.comboTime = Math.max(0, state.gas.comboTime - elapsed);
        if (!state.gas.comboTime) state.gas.combo = 0;
      }
      for (const id of Object.keys(state.cooldowns)) {
        state.cooldowns[id] = Math.max(0, state.cooldowns[id] - elapsed);
        if (!state.cooldowns[id]) delete state.cooldowns[id];
      }
      for (const id of Object.keys(state.buffs)) {
        state.buffs[id].remaining = Math.max(0, state.buffs[id].remaining - elapsed);
        if (!state.buffs[id].remaining) delete state.buffs[id];
      }
      if (elapsed < 60) return { seconds: elapsed, gold: 0 };
      const stage = state.stage;
      const maxKills = elapsed / 2.5;
      const killRate = effects.dps / (health(stage) * 1.25);
      const kills = Math.min(maxKills, elapsed * killRate);
      const gold = Math.max(0, Math.floor(kills * bounty(stage) * effects.goldFactor * 0.55));
      addCurrency("gold", gold);
      return { seconds: elapsed, gold };
    }

    function getView() {
      const battle = activeBattle();
      const mode = currentMode();
      const replay = state.replay;
      const stage = replay?.stage || (battle.nextStage ? battle.nextStage - 1 : state.stage);
      const stageGoal = campaignGoal(stage);
      const finished = !replay && campaignFinished();
      stats = readStats();
      return {
        enemy: enemy && { ...enemy }, worldIndex: enemy?.worldIndex ?? campaignWorld(stage),
        allies: allies.map(unit => ({ ...unit })), enemies: enemies.map(unit => ({ ...unit })),
        stage, frontier: state.stage, stageKills: replay?.kills ?? (battle.nextStage ? stageGoal : state.stageKills), stageGoal,
        bossTime: state.mode && enemy?.boss ? state.mode.remaining : battle.bossTime,
        bossCounter: bossCounter(battle),
        bossFailed: !mode && !replay && battle.bossFailed, finished,
        defeated: Boolean(battle.defeated),
        transition: battle.spawnDelay > 0 && !mode && !battle.bossFailed
          ? { remaining: battle.spawnDelay, nextStage: battle.nextStage, clearedStage: stage } : null,
        mode: mode ? { ...mode, score: state.mode.score, remaining: state.mode.remaining } : null,
        replay: replay ? { stage, kills: replay.kills, goal: stageGoal, elapsed: replay.elapsed, gold: replay.gold } : null,
        stats: { click: stats.click, dps: stats.dps, crit: stats.crit, critMult: stats.critMult, speed: stats.speed, teamSpeed: stats.teamSpeed },
        gas: { ...state.gas, maxPressure: MAX_PRESSURE },
        cooldowns: { ...state.cooldowns }, buffs: { ...state.buffs }
      };
    }

    restart();
    return { tick, attack, cast, buyHero, buyUpgrade, buySkill, startMode, exitMode, startReplay, exitReplay, retryBoss, retryBattle,
      restart, getView, heroInfo, upgradeInfo, skillInfo, modeInfo, offline };
  }

  game.Combat = { create, GAS, stageInfo };
}());
