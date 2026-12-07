(() => {
  "use strict";

  const game = globalThis.P3000;
  const { heroes, skills } = game.Data;
  const heroById = new Map(heroes.map(hero => [hero.id, hero]));
  const images = new Map();
  const asset = (type, index) => type === "lead" ? "assets/lead.png" : `assets/${type}-${index}.png`;
  const TAU = Math.PI * 2;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const motions = {
    jerk: [1, .30, .024, 8, 2, .14], lunge: [2, .25, .02, 17, 3, .18],
    float: [1, 1, .016, 4, 9, .06], sway: [3, .22, .044, 10, 4, .10],
    recoil: [.7, .12, .023, -10, 2, -.15], jet: [3, .80, .048, 18, 12, .24],
    stomp: [.55, .30, .015, 8, -4, .07], wobble: [2, .31, .062, 7, 4, .21],
    hover: [3, .90, .02, 8, 11, .13], royal: [1, .45, .012, 5, 6, .045],
    bounce: [2, .93, .052, 6, 12, -.16], orbit: [4, .76, .07, 6, 8, .075],
    ratchet: [1.4, .16, .075, 11, 0, .28], roll: [3, .24, .085, 10, 4, .13],
    chop: [1, .27, .036, 8, 2, .34], glide: [4, .56, .040, 12, 9, .14],
    bow: [.85, .45, .04, 4, 1, .26], sprout: [.65, .21, .021, 4, -2, -.12],
    cosmic: [4, .87, .03, -6, 13, -.09], pounce: [2, .37, .027, 15, 10, .20]
  };
  const evolutionRank = level => level >= 100 ? 3 : level >= 50 ? 2 : level >= 25 ? 1 : 0;
  const limit = (value, min, max) => Math.min(max, Math.max(min, value));
  const gasColors = { burst: "#bfe783", heavy: "#f6cf73", poison: "#d9a1f3", jet: "#95f7ee" };
  const leadImages = Array.from({ length: 6 }, (_, index) => `assets/lead-move-${index}.png`);

  function getImage(path) {
    if (!images.has(path)) {
      const image = new Image();
      image.decoding = "async";
      image.src = path;
      images.set(path, image);
    }
    return images.get(path);
  }

  function colorAlpha(hex, opacity) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${opacity})`;
  }

  function create(canvas, arena, formatNumber) {
    const ctx = canvas.getContext("2d", { alpha: true });
    const art = arena.querySelector(".arena-art");
    const fartFX = game.FartFX.create(ctx, getImage, reduced);
    for (const path of leadImages) getImage(path);
    const motes = Array.from({ length: 17 }, (_, i) => ({
      x: (i * .617 + .07) % 1, y: (i * .433 + .28) % 1, phase: i * 1.21, size: 1 + i % 3
    }));
    const particles = [];
    const numbers = [];
    const waves = [];
    const units = new Map();
    const formation = { allies: [], enemies: [], byId: new Map() };
    const departed = [];
    const shadowImage = document.createElement("canvas");
    shadowImage.width = 96;
    shadowImage.height = 24;
    const shade = shadowImage.getContext("2d");
    shade.translate(48, 12);
    shade.scale(1, .24);
    const shadeGradient = shade.createRadialGradient(0, 0, 6, 0, 0, 48);
    shadeGradient.addColorStop(0, "rgba(14,8,22,.75)");
    shadeGradient.addColorStop(1, "rgba(14,8,22,0)");
    shade.fillStyle = shadeGradient;
    shade.fillRect(-48, -50, 96, 100);
    let view;
    let alliedUnits = [];
    let enemyUnits = [];
    let now = performance.now() / 1000;
    let selection = { unitId: null, targetId: null };
    let charge = 0;
    let chargeType = "burst";
    let chargingUnit = null;
    let shakeAt = -10;
    let shakePower = 0;
    let shakeEnabled = true;
    let lastWorld = -1;
    let width = 0;
    let height = 0;
    let pixelRatio = 1;

    function resize() {
      const { width: w, height: h } = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      if (width === w && height === h && pixelRatio === ratio) return;
      width = w;
      height = h;
      pixelRatio = ratio;
      canvas.width = Math.max(1, Math.round(width * pixelRatio));
      canvas.height = Math.max(1, Math.round(height * pixelRatio));
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      layoutFormation();
    }
    if (typeof ResizeObserver === "function") new ResizeObserver(resize).observe(canvas);
    else addEventListener("resize", resize);
    resize();

    function estimateGrid(count, laneWidth, laneHeight) {
      const fittingLimit = Math.min(height * .53, width * .38, 305);
      const candidates = Array.from({ length: Math.min(count, 7) }, (_, index) => {
        const columns = index + 1;
        const rows = Math.ceil(count / columns);
        const size = Math.max(0, Math.min(fittingLimit, laneWidth / columns * .89, (laneHeight / rows - 10) * .97));
        return { columns, rows, size };
      });
      const bestSize = Math.max(...candidates.map(grid => grid.size));
      // When the fit is close, put fewer rows in front of the backdrop horizon.
      return candidates.filter(grid => grid.size >= bestSize * .85).sort((a, b) => a.rows - b.rows || b.size - a.size)[0];
    }

    function layoutFormation() {
      formation.byId.clear();
      formation.allies = [];
      formation.enemies = [];
      if (!width || !height) return;
      const count = Math.max(1, alliedUnits.length, enemyUnits.length);
      const laneWidth = width * .455;
      const laneTop = height * (count > 5 ? .31 : .28);
      const laneFloor = height * .83;
      const laneHeight = laneFloor - laneTop;
      const { columns, rows, size } = estimateGrid(count, laneWidth, laneHeight);
      const stepX = laneWidth / columns;
      const stepY = Math.min(laneHeight / rows, size + 14);
      const hitWidth = Math.max(size, Math.min(24, stepX * .96));
      const hitHeight = Math.max(size, Math.min(24, stepY * .96));
      for (const [side, members, laneX] of [["allies", alliedUnits, width * .255], ["enemies", enemyUnits, width * .745]]) {
        const rowCount = Math.ceil(members.length / columns);
        const soloBoss = side === "enemies" && members.length === 1 && members[0].boss && alliedUnits.length > 6;
        const fit = soloBoss ? Math.min(size * 1.8, laneWidth * .78, laneHeight - 12) : size;
        formation[side] = members.map((unit, index) => {
          const row = Math.floor(index / columns);
          const rowSize = Math.min(columns, members.length - row * columns);
          const x = laneX + (index % columns - (rowSize - 1) / 2) * stepX;
          const floor = laneFloor - (rowCount - row - 1) * stepY;
          const hpWidth = Math.min(fit * .82, (soloBoss ? laneWidth : stepX) * .84, 146);
          const cell = { unit, side, index, x, floor, size: fit,
            hitWidth: soloBoss ? fit : hitWidth, hitHeight: soloBoss ? fit : hitHeight,
            hpWidth, anchor: Math.max(laneTop - 8, floor - fit - 7) };
          formation.byId.set(unit.id, cell);
          return cell;
        });
      }
    }

    function getLayout() {
      function project({ unit, side, x, floor, hitWidth, hitHeight, hpWidth, anchor }) {
        return { id: unit.id, name: unit.name, hp: unit.hp, maxHp: unit.maxHp, boss: Boolean(unit.boss), side,
          left: (x - hitWidth / 2) / width * 100, top: (floor - hitHeight) / height * 100,
          width: hitWidth / width * 100, height: hitHeight / height * 100,
          hpX: x / width * 100, hpY: anchor / height * 100, hpWidth: hpWidth / width * 100, hpPixels: hpWidth };
      }
      return { allies: formation.allies.map(project), enemies: formation.enemies.map(project) };
    }

    function update(next, levels = {}) {
      view = next;
      const previous = new Map(formation.byId);
      const fallbackAllies = () => [{ id: "lead", name: game.Data.hero.name, lead: true, hp: 1, maxHp: 1 },
        ...heroes.filter(hero => levels[hero.id] > 0).map(hero => ({ id: hero.id, name: hero.name, art: hero.art, hp: 1, maxHp: 1 }))];
      alliedUnits = (next.allies || fallbackAllies()).map((unit, index) => {
        const hero = heroById.get(unit.id);
        return { ...unit, hero, lead: unit.lead ?? (unit.id === "lead" || (index === 0 && !hero)),
          level: unit.level ?? levels[unit.id] ?? 0 };
      });
      enemyUnits = (next.enemies || (next.enemy ? [next.enemy] : [])).map(unit => ({ ...unit, id: unit.id ?? unit.key }));
      const nextWorld = next.worldIndex ?? enemyUnits[0]?.worldIndex ?? 0;
      if (nextWorld !== lastWorld) {
        lastWorld = nextWorld;
        art.style.backgroundImage = `url("assets/world-${lastWorld}.jpg")`;
        if (lastWorld < 4) getImage(`assets/world-${lastWorld + 1}.jpg`);
      }
      for (const unit of alliedUnits) {
        if (unit.hero && unit.hero.art < 3) for (let pose = 0; pose < 2; pose++) getImage(`assets/ally-move-${unit.hero.art + 1}-${pose}.png`);
      }
      if (!width || !height) resize();
      layoutFormation();
      const at = performance.now() / 1000;
      for (const [id, cell] of formation.byId) {
        const old = units.get(id);
        const unit = cell.unit;
        const identity = unit.key ?? (cell.side === "enemies" ? `${id}:${unit.worldIndex}:${unit.index}:${unit.boss}:${unit.maxHp}` : id);
        const fx = old?.identity === identity ? old : { identity, appear: at, hit: -10, died: null };
        if (unit.hp <= 0 && fx.died === null) fx.died = at;
        if (unit.hp > 0) fx.died = null;
        units.set(id, fx);
      }
      for (const [id, fx] of units) {
        if (formation.byId.has(id)) continue;
        const old = previous.get(id);
        if (old && fx.died !== null && at - fx.died < .45) departed.push({ cell: old, fx });
        units.delete(id);
      }
      while (departed.length > 24) departed.shift();
    }

    function findCell(side, id) {
      const explicit = formation.byId.get(id);
      if (explicit?.side === side) return explicit;
      const selected = formation.byId.get(side === "allies" ? selection.unitId : selection.targetId);
      return selected?.unit.hp > 0 ? selected : formation[side].find(cell => cell.unit.hp > 0) || formation[side][0];
    }

    function addSparks(cell, color, count, spread = 1, style = "spark") {
      if (!cell || reduced.matches) return;
      for (let i = 0; i < count && particles.length < 124; i++) {
        const angle = Math.random() * TAU;
        const velocity = (30 + Math.random() * 145) * spread;
        particles.push({
          x: cell.x, y: cell.floor - cell.size * .53,
          dx: Math.cos(angle) * velocity, dy: Math.sin(angle) * velocity,
          color, style, age: 0, life: .24 + Math.random() * .52, size: 2 + Math.random() * 5 * spread
        });
      }
    }

    function launchGas(origin, target, id, power, lift, time, team = false) {
      if (!origin || !target) return;
      id = Object.hasOwn(gasColors, id) ? id : "burst";
      const actor = units.get(origin.unit.id);
      const repeated = actor?.move && time - actor.move.start < .32;
      if (actor) actor.move = { id, power, lift, start: repeated ? time - .15 : time, to: target };
      const direction = target.x >= origin.x ? 1 : -1;
      fartFX.emit({
        id, charge: power, start: time + (repeated ? .018 : .105), team,
        from: { x: origin.x + direction * origin.size * .32, y: origin.floor - origin.size * (.56 + lift * .16) },
        to: { x: target.x - direction * target.size * .16, y: target.floor - target.size * .49 }
      });
      if (!team && (id === "heavy" || id === "jet" || power > .79)) {
        shakeAt = time + .125;
        shakePower = id === "heavy" ? 6.7 : 4;
      }
    }

    function setCharge(amount, id, unitId) {
      charge = limit(Number(amount) || 0, 0, 1);
      chargeType = id;
      chargingUnit = unitId ?? selection.unitId;
    }

    function setSelection({ unitId, targetId } = {}) {
      selection = { unitId, targetId };
    }

    function markHit(cell, at, crit) {
      const fx = cell && units.get(cell.unit.id);
      if (fx) Object.assign(fx, { hit: at, crit });
    }

    function addNumber(cell, message, color, delay = 0, crit = false, life = .72) {
      if (!cell) return;
      if (numbers.length >= 24) numbers.shift();
      numbers.push({ text: message, crit, color, age: -delay, life,
        x: cell.x + (Math.random() - .5) * Math.min(42, cell.size * .27),
        y: cell.floor - cell.size * .77, size: limit(cell.size * .14, 11, 20) });
    }

    function handle(event) {
      const { type } = event;
      const at = performance.now() / 1000;
      if (type === "attack") {
        const { source, crit, damage, periodic, skillId, gasId } = event;
        const delay = source === "click" ? .13 : source === "team" ? .08 : 0;
        const target = findCell("enemies", event.targetId ?? event.enemy?.id ?? event.enemy?.key);
        const ids = event.attackerIds?.length ? event.attackerIds : event.heroIds || [event.attackerId ?? event.heroId ?? selection.unitId];
        if (source === "click") {
          for (const [i, id] of ids.entries()) {
            const variant = event.heroGasIds?.[id] || gasId || "burst";
            launchGas(findCell("allies", id), target, variant, event.charge || 0, event.lift || .48, at + Math.min(i * .018, .13), i > 0);
          }
        }
        if (source === "team") {
          for (const [i, id] of ids.entries()) {
            const variant = event.heroGasIds?.[id] || gasId || "burst";
            launchGas(findCell("allies", id), target, variant, .15, variant === "jet" ? .72 : .34, at + Math.min(i * .018, .13), true);
          }
        } else if (source === "gas" && target) {
          const targetY = target.floor - target.size * .49;
          fartFX.emit({
            id: "poison", charge: .19, start: at, team: true, impact: true,
            from: { x: target.x - target.size * .27, y: targetY }, to: { x: target.x, y: targetY }
          });
        }
        const tint = crit ? "#ffe58d" : gasColors[gasId] || skills.find(item => item.id === skillId)?.color || "#e6ceff";
        markHit(target, at + delay, crit);
        addSparks(target, tint, crit ? 18 : source === "team" ? 4 : 9, crit ? 1.55 : 1, periodic ? "gas" : "spark");
        addNumber(target, formatNumber(damage), tint, delay, crit, crit ? .91 : .69);
      } else if (type === "enemyAttack") {
        const ids = event.attackerIds?.length ? event.attackerIds : [event.attackerId ?? event.enemyId ?? event.enemy?.id];
        const target = findCell("allies", event.targetId ?? event.allyId ?? event.target?.id);
        if (!target) return;
        for (const [i, id] of ids.entries()) {
          const enemy = findCell("enemies", id);
          const variant = event.enemyGasIds?.[id] || event.gasId || (enemy?.unit.boss ? "heavy" : "poison");
          launchGas(enemy, target, variant, event.charge || .28, .36, at + Math.min(i * .032, .10), true);
        }
        markHit(target, at + .15, event.crit);
        addSparks(target, "#ff837a", 7, .74);
        if (event.damage > 0) addNumber(target, `−${formatNumber(event.damage)}`, "#ff9386", .15, event.crit);
      } else if (type === "kill") {
        const target = findCell("enemies", event.targetId ?? event.enemy?.id ?? event.enemy?.key);
        const fx = target && units.get(target.unit.id);
        if (fx) fx.died = Math.max(at, fx.hit);
        addSparks(target, "#ffce64", event.boss ? 23 : 12, 1.2, "coin");
        if (event.gold > 0) addNumber(target, `+${formatNumber(event.gold)} золота`, "#ffdc86", .08, false, 1.1);
      } else if (type === "cast") {
        const id = event.id || event.skillId;
        const color = skills.find(item => item.id === id)?.color || "#e1fed1";
        const caster = findCell("allies", event.attackerId);
        const target = findCell("enemies", event.targetId);
        const center = ["storm", "turbo", "gold"].includes(id) ? caster : target;
        const variant = id === "poison" ? "poison" : id === "turbo" || id === "storm" ? "jet" : "heavy";
        launchGas(caster, target, variant, id === "nuclear" ? 1 : .65, variant === "jet" ? 1.25 : .88, at);
        addSparks(center, color, id === "nuclear" ? 38 : 20, id === "nuclear" ? 1.9 : 1.05, id === "gold" ? "coin" : "gas");
        if (center && waves.length < 10 && !reduced.matches) waves.push({ id, color, x: center.x, y: center.floor - center.size * .53, age: 0, life: id === "poison" ? 1.2 : .67 });
      } else if (type === "bossCounter") {
        const enemy = findCell("enemies", event.attackerId ?? event.enemy?.id ?? event.enemy?.key);
        const target = findCell("allies", event.targetId);
        launchGas(enemy, target, "heavy", .65, .58, at, true);
        shakeAt = at;
        shakePower = 8;
      } else if (type === "bossDodge") {
        addSparks(findCell("allies", event.attackerId), "#a2fff1", 15, 1.16);
      } else if (type === "purchase" && event.evolved) {
        addSparks(findCell("allies", event.id), "#efd795", 26, 1.2);
      } else if (type === "allyKO") {
        const target = findCell("allies", event.targetId ?? event.unitId ?? event.unit?.id);
        const fx = target && units.get(target.unit.id);
        if (fx) fx.died = Math.max(at, fx.hit);
      }
    }

    function shadow(x, y, w, alpha = .6) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(shadowImage, x - w / 2, y - w * .11, w, w * .22);
      ctx.restore();
    }

    function sprite(image, x, floor, fitWidth, fitHeight, options = {}) {
      if (!image.complete || !image.naturalWidth) return;
      const resize = Math.min(fitWidth / image.naturalWidth, fitHeight / image.naturalHeight);
      const w = image.naturalWidth * resize;
      const h = image.naturalHeight * resize;
      if (!options.noShadow) shadow(x, floor + 1, w * .93, (options.alpha ?? 1) * .79);
      ctx.save();
      ctx.globalAlpha = options.alpha ?? 1;
      ctx.translate(x, floor + (options.dy || 0));
      ctx.rotate(options.angle || 0);
      ctx.scale(options.sx || 1, options.sy || 1);
      if (options.glow) {
        ctx.shadowColor = options.glow;
        ctx.shadowBlur = options.blur || 12;
      }
      if (options.filter) ctx.filter = options.filter;
      ctx.drawImage(image, -w / 2, -h, w, h);
      ctx.restore();
    }

    function attackProgress(fx, duration = .56) {
      const elapsed = now - (fx?.move?.start ?? -10);
      return reduced.matches || elapsed < 0 || elapsed > duration ? 0 : Math.sin(elapsed / duration * Math.PI);
    }

    function hitProgress(fx) {
      const elapsed = now - (fx?.hit ?? -10);
      return reduced.matches || elapsed < 0 ? 0 : Math.max(0, 1 - elapsed * 4.1);
    }

    function fadeProgress(fx) {
      return fx?.died == null ? 0 : limit((now - fx.died) / .38, 0, 1);
    }

    function drawSelection(cell, rank = 0) {
      if (!(cell.unit.hp > 0)) return;
      const current = cell.side === "allies" ? selection.unitId : selection.targetId;
      const chosen = cell.unit.id === current || (cell.side === "allies" && current === "all");
      if (!chosen && !rank) return;
      const tint = cell.side === "allies" ? cell.unit.hero?.color || "#a9f1a4" : "#ffd179";
      const r = cell.size * .37;
      ctx.save();
      ctx.fillStyle = colorAlpha(tint, chosen ? .20 : .11);
      ctx.strokeStyle = colorAlpha(tint, chosen ? .9 : .32);
      ctx.lineWidth = chosen ? limit(cell.size * .025, 1.2, 2.4) : 1;
      if (chosen && cell.side === "enemies") ctx.setLineDash([6, 3]);
      ctx.beginPath();
      ctx.ellipse(cell.x, cell.floor + 2, r, r * .26, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    function allyImage(unit, frame, moving, airborne) {
      if (unit.lead) {
        const pose = getImage(leadImages[frame]);
        return pose.complete && pose.naturalWidth ? { image: pose, posed: true } : { image: getImage(asset("lead")), posed: false };
      }
      const artIndex = Number.isInteger(unit.art) ? unit.art : unit.hero?.art;
      const path = typeof unit.art === "string" && /^assets\/[a-z0-9-]+\.png$/i.test(unit.art) ? unit.art :
        Number.isInteger(artIndex) ? asset("hero", artIndex + 1) : asset("lead");
      const pose = moving && artIndex >= 0 && artIndex < 3 ? getImage("assets/ally-move-" + (artIndex + 1) + "-" + (airborne ? 1 : 0) + ".png") : null;
      return pose?.complete && pose.naturalWidth ? { image: pose, posed: true } : { image: getImage(path), posed: false };
    }

    function drawAlly(cell, fx) {
      const { unit, index, x, floor, size } = cell;
      const rank = evolutionRank(unit.level);
      drawSelection(cell, rank);
      const profile = unit.hero?.anim;
      const phase = now * TAU / (profile?.period || 1.88) + index * 1.08;
      const [lean, bounce, tilt, lunge, lift, twist] = motions[profile?.style] || motions.jerk;
      const idle = reduced.matches ? 0 : Math.sin(phase);
      const yaw = reduced.matches ? 0 : Math.cos(phase);
      const rise = attackProgress(fx);
      const hurt = hitProgress(fx);
      const down = fadeProgress(fx);
      const pulse = unit.hp > 0 && charge > .05 && (chargingUnit ? chargingUnit === "all" || chargingUnit === unit.id : unit.lead);
      const elapsed = Math.max(0, (now - (fx?.move?.start ?? -10)) * Math.min(1.48, (view?.stats?.speed || 1) ** .25));
      const moving = elapsed < .58;
      const airborne = moving && elapsed >= .09 && elapsed < .42;
      const frame = pulse ? 1 : elapsed < .062 ? 1 : elapsed < .127 ? 2 : elapsed < .28 ? 3 : elapsed < .45 ? 4 : elapsed < .59 ? 5 : 0;
      const { image, posed } = allyImage(unit, frame, moving || pulse, airborne);
      const halo = rank === 3 ? "#fff2a1" : rank > 0 ? unit.hero?.color : undefined;
      const glow = hurt > .58 ? "#ff8d8a" : pulse ? gasColors[chargeType] || "#9cf894" : halo;
      const displacement = unit.lead ? -rise * size * .14 : rise * Math.min(lunge, size * .12);
      const jumpHeight = unit.lead ? .17 + (fx?.move?.lift || 0) * .17 : .13 + (fx?.move?.lift || 0) * .14;
      sprite(image, x + yaw * Math.min(lean, size * .05) + displacement - hurt * size * .08, floor, size, size, {
        dy: idle * Math.min((profile?.amplitude || 3) * bounce, size * .065) - rise * (size * jumpHeight + lift * .08) + down * size * .1,
        angle: idle * tilt + rise * (unit.lead ? -.11 : twist) - down * .54,
        sx: moving && !posed ? -1 : 1,
        sy: 1 + yaw * .012 - (pulse ? charge * .065 : 0),
        alpha: .58 + Math.min(.42, Math.max(0, now - (fx?.appear || 0)) * 2.6) - down * .51,
        glow, blur: Math.min(size * .095, pulse ? 19 : 10 + rank),
        filter: down > .3 ? "saturate(.22)" : rank ? "saturate(" + (1 + rank * .18) + ") brightness(" + (1 + rank * .07) + ")" : undefined,
        noShadow: down > .75
      });
    }

    function drawEnemy(cell, fx) {
      const { unit, index, x, floor, size } = cell;
      const down = fadeProgress(fx);
      if (down >= 1) return;
      drawSelection(cell);
      const image = getImage(unit.boss ? asset("boss", unit.worldIndex) : asset("enemy-" + unit.worldIndex, unit.index));
      const appear = .56 + Math.min(.44, Math.max(0, now - (fx?.appear || 0)) * 2.7);
      const hurt = hitProgress(fx);
      const rise = attackProgress(fx, .43);
      const phase = now * (unit.boss ? 2 : 3.4) + index * 1.4;
      const idle = reduced.matches ? 0 : Math.sin(phase);
      const weak = unit.hp / unit.maxHp < .24;
      const signal = unit.boss && view.bossCounter && unit.hp > 0 ? Math.min(1, 1.15 - view.bossCounter.remaining * .64) : 0;
      const direction = fx?.move?.to && fx.move.to.x > x ? 1 : -1;
      const attackLift = fx?.move?.to ? limit((fx.move.to.floor - floor) * .14, -size * .14, size * .065) : 0;
      sprite(image, x + (1 - appear) * size * .07 + hurt * size * .10 + down * size * .22 + signal * size * .034 + rise * direction * size * .30,
        floor, size, size, {
          dy: -idle * Math.min(3, size * .026) - Math.sin(Math.PI * hurt) * size * .11 - down * size * .12 + rise * (attackLift - size * .11),
          angle: idle * .03 + hurt * .14 + down * .48 + signal * .11 + rise * direction * .19,
          sx: 1 + hurt * .065 + signal * .055,
          sy: (1 - down * .51) * (1 - hurt * .061) * (weak ? .965 : 1) * (1 - signal * .09),
          alpha: appear * (1 - down),
          glow: signal > 0 ? "#ff775b" : hurt > .49 ? (fx?.crit ? "#ffd962" : "#f4afff") : unit.boss ? "#ffae6a83" : undefined,
          blur: Math.min(size * .15, signal > 0 ? 13 + signal * 10 : 10)
        });
    }

    function drawFormation() {
      const live = [...formation.allies, ...formation.enemies];
      live.sort((a, b) => a.floor - b.floor);
      for (let i = departed.length - 1; i >= 0; i--) {
        const { cell, fx } = departed[i];
        if (fadeProgress(fx) >= 1) departed.splice(i, 1);
        else if (cell.side === "enemies") drawEnemy(cell, fx);
        else drawAlly(cell, fx);
      }
      for (const cell of live) {
        const fx = units.get(cell.unit.id);
        if (cell.side === "enemies") drawEnemy(cell, fx);
        else drawAlly(cell, fx);
      }
    }

    function drawWaves(dt) {
      for (let i = waves.length - 1; i >= 0; i--) {
        const w = waves[i];
        w.age += dt;
        if (w.age >= w.life) { waves.splice(i, 1); continue; }
        const t = w.age / w.life;
        const reach = Math.min(width * .43, height * .68) * (w.id === "nuclear" ? 1.45 : .9);
        ctx.save();
        ctx.translate(w.x, w.y);
        ctx.globalCompositeOperation = "screen";
        if (w.id === "thunder") {
          ctx.strokeStyle = colorAlpha(w.color, (1 - t) * .9);
          ctx.lineWidth = 3 + (1 - t) * 4;
          ctx.beginPath();
          ctx.moveTo(-25, -height);
          ctx.lineTo(13, -64);
          ctx.lineTo(-14, -43);
          ctx.lineTo(6, -23);
          ctx.lineTo(0, 7);
          ctx.stroke();
        }
        for (let ring = 0; ring < 3; ring++) {
          const ratio = Math.max(.034, t - ring * .13);
          ctx.strokeStyle = colorAlpha(w.color, (1 - t) * (.55 - ring * .14));
          ctx.lineWidth = 2 + (1 - t) * (w.id === "poison" ? 13 : 7);
          ctx.beginPath();
          ctx.ellipse(0, 0, reach * ratio, reach * ratio * (.49 + ring * .14), t * .6, 0, TAU);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawParticles(dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.life) { particles.splice(i, 1); continue; }
        const t = p.age / p.life;
        const x = p.x + p.dx * p.age;
        const y = p.y + p.dy * p.age + (p.style === "coin" ? 190 * p.age ** 2 : -20 * p.age);
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = colorAlpha(p.color, (1 - t) * (p.style === "gas" ? .26 : .86));
        if (p.style === "gas") {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * (1 + t * 5), 0, TAU);
          ctx.fill();
        } else {
          ctx.rotate(p.age * 8 + p.dx);
          const w = p.size * (1 - t * .55);
          ctx.fillRect(-w / 2, -w / 2, p.style === "coin" ? w : w * .38, w * 1.55);
        }
        ctx.restore();
      }
    }

    function drawNumbers(dt) {
      for (let i = numbers.length - 1; i >= 0; i--) {
        const n = numbers[i];
        n.age += dt;
        if (n.age < 0) continue;
        if (n.age >= n.life) { numbers.splice(i, 1); continue; }
        const t = n.age / n.life;
        const x = limit(n.x, 25, width - 25);
        const y = Math.max(height * .23, n.y - t * (n.size + 19));
        ctx.save();
        ctx.globalAlpha = Math.min(1, (1 - t) * 3.1);
        ctx.textAlign = "center";
        ctx.lineJoin = "round";
        ctx.lineWidth = n.crit ? 4.5 : 3;
        ctx.strokeStyle = "#1c0c27";
        ctx.fillStyle = n.color;
        ctx.font = `900 ${n.crit ? Math.round(n.size * 1.65) : Math.round(n.size)}px "Segoe UI", sans-serif`;
        ctx.strokeText(n.text, x, y);
        ctx.fillText(n.text, x, y);
        if (n.crit) {
          ctx.font = '900 13px "Segoe UI", sans-serif';
          ctx.strokeText("КРИТ!", x, y - n.size * 1.26);
          ctx.fillText("КРИТ!", x, y - n.size * 1.26);
        }
        ctx.restore();
      }
    }

    function draw(seconds, delta) {
      if (!width || !height || !view) return;
      now = seconds;
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      const shake = now - shakeAt;
      if (shakeEnabled && !reduced.matches && shake >= 0 && shake < .35) {
        const recoil = shakePower * (1 - shake / .35);
        ctx.translate(Math.sin(shake * 79) * recoil, Math.cos(shake * 104) * recoil * .54);
      }
      if (!reduced.matches) {
        for (const m of motes) {
          const x = width * m.x + Math.cos(now * .46 + m.phase) * 19;
          const y = height * (.15 + m.y * .72) + Math.sin(now * .66 + m.phase) * 11;
          ctx.fillStyle = `rgba(213,255,162,${.16 + (1 + Math.sin(now * 1.12 + m.phase)) * .16})`;
          ctx.beginPath();
          ctx.arc(x, y, .65 + m.size * .37, 0, TAU);
          ctx.fill();
        }
      }
      drawFormation();
      const sampleSize = formation.allies[0]?.size || formation.enemies[0]?.size || height * .36;
      fartFX.draw(now, Math.min(height, Math.max(height * .46, sampleSize * 2.15)));
      drawWaves(delta);
      drawParticles(delta);
      drawNumbers(delta);
      ctx.restore();
    }

    arena.addEventListener("pointermove", e => {
      if (e.pointerType === "touch" || reduced.matches) return;
      const rect = arena.getBoundingClientRect();
      art.style.setProperty("--parallax-x", `${((e.clientX - rect.left) / rect.width - .5) * -10}px`);
      art.style.setProperty("--parallax-y", `${((e.clientY - rect.top) / rect.height - .5) * -8}px`);
    });

    return { update, draw, handle, setCharge, setSelection, getLayout, positions: getLayout,
      setShake: enabled => { shakeEnabled = Boolean(enabled); } };
  }

  game.Scene = { create };
})();
