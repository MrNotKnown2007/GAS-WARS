(() => {
  "use strict";

  const game = globalThis.P3000;
  const { heroes, skills } = game.Data;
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
    const attacks = new Map();
    const companionPositions = new Map();
    let view;
    let roster = [];
    let rosterKey = "";
    let enemyKey;
    let now = performance.now() / 1000;
    let appeared = now - 1;
    let struckAt = -10;
    let killedAt = -10;
    let leadMove;
    let charge = 0;
    let chargeType = "burst";
    let shakeAt = -10;
    let shakePower = 0;
    let shakeEnabled = true;
    let counterAt = -10;
    let critical = false;
    let lastWorld = -1;
    let width = 0;
    let height = 0;
    let pixelRatio = 1;

    function resize() {
      const { width: w, height: h } = canvas.getBoundingClientRect();
      width = w;
      height = h;
      pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * pixelRatio));
      canvas.height = Math.max(1, Math.round(height * pixelRatio));
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    }
    if (typeof ResizeObserver === "function") new ResizeObserver(resize).observe(canvas);
    else addEventListener("resize", resize);
    resize();

    function location() {
      const narrow = width < 525;
      return {
        narrow,
        leadX: width * (narrow ? .254 : .27),
        enemyX: width * (narrow ? .757 : .75),
        floor: height * (narrow ? .81 : .83),
        enemyTop: height * (narrow ? .45 : .42)
      };
    }

    function update(next, levels) {
      view = next;
      const key = heroes.map(item => levels[item.id] || 0).join("/");
      if (rosterKey !== key) {
        rosterKey = key;
        roster = heroes.filter(item => levels[item.id] > 0).map(item => ({ ...item, level: levels[item.id] }));
        for (const item of roster) {
          if (item.art < 3) for (let pose = 0; pose < 2; pose++) getImage(`assets/ally-move-${item.art + 1}-${pose}.png`);
        }
      }
      if (next.worldIndex !== lastWorld) {
        lastWorld = next.worldIndex;
        art.style.backgroundImage = `url("assets/world-${lastWorld}.jpg")`;
        if (lastWorld < 4) getImage(`assets/world-${lastWorld + 1}.jpg`);
      }
      if (next.enemy?.key !== enemyKey) {
        enemyKey = next.enemy?.key;
        appeared = now;
        killedAt = -10;
        struckAt = -10;
        counterAt = -10;
      }
    }

    function addSparks(color, count, source = "enemy", spread = 1, style = "spark") {
      if (reduced.matches) return;
      const { leadX, enemyX, floor, enemyTop } = location();
      for (let i = 0; i < count && particles.length < 124; i++) {
        const angle = Math.random() * TAU;
        const velocity = (30 + Math.random() * 145) * spread;
        particles.push({
          x: source === "enemy" ? enemyX : leadX,
          y: source === "enemy" ? enemyTop + height * .12 : floor - 60,
          dx: Math.cos(angle) * velocity, dy: Math.sin(angle) * velocity,
          color, style, age: 0, life: .24 + Math.random() * .52, size: 2 + Math.random() * 5 * spread
        });
      }
    }

    function emitLead(id, power, lift, time) {
      const { leadX, enemyX, floor, narrow } = location();
      const repeated = leadMove && time - leadMove.start < .32;
      const start = repeated ? time - .15 : time;
      leadMove = { id, power, lift, start };
      fartFX.emit({
        id, charge: power, start: time + (repeated ? .018 : .108),
        from: { x: leadX + width * (narrow ? .087 : .076), y: floor - height * (.233 + lift * .132) },
        to: { x: enemyX - width * .071, y: floor - height * .24 }
      });
      if (id === "heavy" || id === "jet" || power > .79) {
        shakeAt = time + .125;
        shakePower = id === "heavy" ? 6.7 : 4;
      }
    }

    function setCharge(amount, id) {
      charge = amount;
      chargeType = id;
    }

    function handle(event) {
      const { type } = event;
      const at = performance.now() / 1000;
      if (type === "attack") {
        const { source, crit, damage, periodic, skillId, gasId } = event;
        const delay = source === "click" ? .13 : source === "team" ? .08 : 0;
        struckAt = at + delay;
        critical = crit;
        if (source === "click") emitLead(gasId || "burst", event.charge || 0, event.lift || .48, at);
        const { leadX, enemyX, floor, enemyTop } = location();
        if (source === "team") {
          for (const [i, id] of (event.heroIds || [event.heroId]).entries()) {
            const variant = event.heroGasIds?.[id] || gasId || "burst";
            attacks.set(id, { time: at + Math.min(i * .025, .09), variant });
            if (i > 3) continue;
            const companion = companionPositions.get(id) || { x: leadX, y: floor, size: height * .15 };
            const x = companion.x + companion.size * .26;
            const y = companion.y - companion.size * .75;
            fartFX.emit({
              id: variant, charge: .15, start: at + .095 + i * .025, team: true,
              from: { x, y }, to: { x: enemyX - width * .03, y: enemyTop + height * .14 }
            });
          }
        } else if (source === "gas") {
          fartFX.emit({
            id: "poison", charge: .19, start: at, team: true, impact: true,
            from: { x: enemyX - width * .07, y: enemyTop + height * .17 }, to: { x: enemyX, y: enemyTop + height * .12 }
          });
        }
        const tint = crit ? "#ffe58d" : gasColors[gasId] || skills.find(item => item.id === skillId)?.color || "#e6ceff";
        addSparks(tint, crit ? 18 : source === "team" ? 4 : 9, "enemy", crit ? 1.55 : 1, crit ? "spark" : periodic ? "gas" : "spark");
        if (numbers.length >= 24) numbers.shift();
        numbers.push({
          text: formatNumber(damage), crit, color: tint, age: -delay, life: crit ? .91 : .69,
          x: enemyX + (Math.random() - .5) * 55, y: enemyTop + (Math.random() - .5) * 26
        });
      } else if (type === "kill") {
        killedAt = Math.max(at, struckAt);
        addSparks("#ffce64", event.boss ? 23 : 12, "enemy", 1.2, "coin");
        const { enemyX, enemyTop } = location();
        if (numbers.length >= 24) numbers.shift();
        numbers.push({ text: `+${formatNumber(event.gold)} золота`, x: enemyX, y: enemyTop + 43, color: "#ffdc86", age: 0, life: 1.1 });
      } else if (type === "cast") {
        const id = event.id || event.skillId;
        const color = skills.find(item => item.id === id)?.color || "#e1fed1";
        const from = ["storm", "turbo", "gold"].includes(id) ? "lead" : "enemy";
        const variant = id === "poison" ? "poison" : id === "turbo" || id === "storm" ? "jet" : "heavy";
        emitLead(variant, id === "nuclear" ? 1 : .65, variant === "jet" ? 1.25 : .88, at);
        addSparks(color, id === "nuclear" ? 38 : 20, from, id === "nuclear" ? 1.9 : 1.05, id === "gold" ? "coin" : "gas");
        if (waves.length < 10 && !reduced.matches) waves.push({ id, color, from, age: 0, life: id === "poison" ? 1.2 : .67 });
      } else if (type === "bossCounter") {
        const { leadX, enemyX, floor } = location();
        counterAt = shakeAt = at;
        shakePower = 8;
        fartFX.emit({
          id: "heavy", charge: .65, start: at + .055,
          from: { x: enemyX - width * .10, y: floor - height * .255 },
          to: { x: leadX + width * .025, y: floor - height * .23 }
        });
      } else if (type === "bossDodge") {
        addSparks("#a2fff1", 15, "lead", 1.16, "spark");
      } else if (type === "purchase" && event.evolved) {
        addSparks("#efd795", 26, "lead", 1.2, "spark");
      }
    }

    function shadow(x, y, w, alpha = .6) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, .20);
      const gradient = ctx.createRadialGradient(0, 0, w * .08, 0, 0, w * .52);
      gradient.addColorStop(0, `rgba(14,8,22,${alpha})`);
      gradient.addColorStop(1, "rgba(14,8,22,0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(-w * .53, -w * .53, w * 1.06, w * 1.06);
      ctx.restore();
    }

    function sprite(image, x, floor, fitWidth, fitHeight, options = {}) {
      if (!image.complete || !image.naturalWidth) return;
      const resize = Math.min(fitWidth / image.naturalWidth, fitHeight / image.naturalHeight);
      const w = image.naturalWidth * resize;
      const h = image.naturalHeight * resize;
      shadow(x, floor + 1, w * .93, (options.alpha ?? 1) * .63);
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

    function motion(item, index) {
      if (reduced.matches) return {};
      const { style, period, amplitude } = item.anim;
      const phase = now * TAU / period + index * 1.08;
      const sine = Math.sin(phase);
      const elapsed = now - (attacks.get(item.id)?.time ?? -10);
      const amount = elapsed < 0 || elapsed > .58 ? 0 : Math.sin(elapsed / .58 * Math.PI);
      const [x, y, tilt, dx, dy, turn] = motions[style];
      return {
        dx: amount * dx + Math.cos(phase) * x,
        dy: sine * amplitude * y - amount * dy,
        angle: sine * tilt + amount * turn,
        sx: 1 + amount * .08,
        sy: 1 + Math.cos(phase + .3) * .025
      };
    }

    function drawCompanion(item, index, x, floor, size, alpha = 1) {
      companionPositions.set(item.id, { x, y: floor, size });
      const movement = motion(item, index);
      const attack = attacks.get(item.id);
      const elapsed = now - (attack?.time ?? -10);
      const moving = elapsed >= 0 && elapsed < .48;
      const airborne = moving && elapsed >= .09 && elapsed < .42;
      const flare = airborne ? Math.sin((elapsed - .09) / .42 * Math.PI) : 0;
      const jumpArt = moving && item.art < 3 ? getImage(`assets/ally-move-${item.art + 1}-${airborne ? 1 : 0}.png`) : null;
      const hasPose = jumpArt?.complete && jumpArt.naturalWidth;
      const rank = evolutionRank(item.level);
      const upgrade = 1 + rank * .065;
      const halo = rank === 3 ? "#fff2a1" : rank > 0 ? item.color : undefined;
      if (rank > 0) {
        ctx.save();
        ctx.fillStyle = colorAlpha(halo, rank * .16);
        ctx.strokeStyle = colorAlpha(halo, rank * .22);
        ctx.lineWidth = rank;
        ctx.beginPath();
        ctx.ellipse(x, floor - 1, size * (.19 + .038 * rank), size * .065, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      sprite(hasPose ? jumpArt : getImage(asset("hero", item.art + 1)), x + (movement.dx || 0) - flare * 6, floor, size * upgrade, size * 1.22 * upgrade, {
        ...movement, dy: (movement.dy || 0) - flare * size * (attack?.variant === "jet" ? .63 : .43),
        sx: (movement.sx || 1) * (moving && !hasPose ? -1 : 1),
        alpha, glow: halo, blur: 5 + rank * 4,
        filter: rank ? `saturate(${1 + rank * .22}) brightness(${1 + rank * .09})` : undefined
      });
    }

    function drawSquad(position) {
      const { narrow, leadX, floor } = position;
      const beforeLead = roster.length > 3 ? roster.length - 3 : 0;
      const columns = narrow ? 5 : 6;
      const formationStep = Math.min(37, width * (narrow ? .082 : .048));
      const base = Math.max(16, leadX - formationStep * 2.25);
      for (let i = 0; i < beforeLead; i++) {
        const row = Math.floor(i / columns);
        const size = narrow ? 43 : 54;
        drawCompanion(roster[i], i, base + i % columns * formationStep, floor - 17 - row * 26, size, .94);
      }
      const sway = reduced.matches ? 0 : Math.sin(now * 3.35);
      const elapsed = now - (leadMove?.start ?? -10);
      const speed = Math.min(1.48, (view?.stats.speed || 1) ** .25);
      const step = Math.max(0, elapsed * speed);
      const jump = step < .52 ? Math.max(0, Math.sin(Math.max(0, step - .055) / .466 * Math.PI)) : 0;
      const heightOfJump = jump * height * (.085 + (leadMove?.lift || 0) * .083);
      const inCharge = charge > .05;
      const frame = inCharge ? 1 : step < .062 ? 1 : step < .127 ? 2 : step < .28 ? 3 : step < .45 ? 4 : step < .59 ? 5 : 0;
      const painted = getImage(leadImages[frame]);
      const hasPose = painted.complete && painted.naturalWidth;
      const lift = reduced.matches ? 0 : heightOfJump;
      const recoil = reduced.matches ? 0 : jump * Math.min(34, width * .103);
      const boost = inCharge || Boolean(view?.buffs.gasRush || view?.buffs.team || view?.buffs.turbo);
      sprite(hasPose ? painted : getImage(asset("lead")), leadX - recoil, floor,
        width * (narrow ? .48 : .38), height * (narrow ? .55 : .63), {
          dy: sway * 1.3 - lift, angle: jump * -.11,
          sx: !hasPose && frame > 0 && frame < 5 ? -1 : 1,
          sy: 1 + sway * .008 - (inCharge ? charge * .07 : 0),
          glow: boost ? gasColors[chargeType] || "#9cf894" : "#a8f78549", blur: boost ? 19 : 9
        });
      for (let i = beforeLead; i < roster.length; i++) {
        const n = i - beforeLead;
        const size = Math.min(103, width * (narrow ? .21 : .12), height * .25);
        const offsets = [-.142, .135, -.035];
        drawCompanion(roster[i], i, leadX + width * offsets[n], floor + (n === 2 ? 10 : 4), size);
      }
    }

    function drawEnemy(pos) {
      const enemy = view?.enemy;
      if (!enemy) return;
      const { narrow, enemyX, floor } = pos;
      const image = getImage(enemy.boss ? asset("boss", enemy.worldIndex) : asset(`enemy-${enemy.worldIndex}`, enemy.index));
      const appear = Math.min(1, .5 + (now - appeared) * 3.7);
      const die = enemy.hp > 0 ? 0 : Math.max(0, Math.min(1, (now - killedAt) / .23));
      const impact = reduced.matches || now < struckAt ? 0 : Math.max(0, 1 - (now - struckAt) * 4.1);
      const idle = reduced.matches ? 0 : Math.sin(now * (enemy.boss ? 2 : 3.4));
      const wilt = enemy.hp / enemy.maxHp < .24;
      const telegraph = enemy.boss && view.bossCounter ? Math.min(1, 1.15 - view.bossCounter.remaining * .64) : 0;
      const counterTime = now - counterAt;
      const counter = counterTime >= 0 && counterTime < .47 ? Math.sin(counterTime * Math.PI / .47) : 0;
      const fitWidth = width * (narrow ? .52 : enemy.boss ? .49 : .38);
      const fitHeight = height * (enemy.boss ? .66 : .53);
      sprite(image, enemyX + (1 - appear) * 24 + impact * 14 + die * 30 + telegraph * 10 - counter * width * .083, floor, fitWidth, fitHeight, {
        dy: -idle * 3 - Math.sin(Math.PI * impact) * (enemy.boss ? 15 : 29) - die * 14 - counter * 29,
        angle: idle * .03 + impact * .17 + die * .51 + telegraph * .145 - counter * .21,
        sx: 1 + impact * .074 + telegraph * .055,
        sy: (1 - die * .57) * (1 - impact * .061) * (wilt ? .956 : 1) * (1 - telegraph * .09),
        alpha: appear * (1 - die),
        glow: telegraph > 0 ? "#ff775b" : impact > .53 ? (critical ? "#ffd962" : "#f4afff") : enemy.boss ? "#ffae6a83" : undefined,
        blur: telegraph > 0 ? 13 + telegraph * 12 : impact > .53 ? 16 : 12
      });
    }

    function drawWaves(dt, position) {
      for (let i = waves.length - 1; i >= 0; i--) {
        const w = waves[i];
        w.age += dt;
        if (w.age >= w.life) { waves.splice(i, 1); continue; }
        const t = w.age / w.life;
        const x = w.from === "lead" ? position.leadX : position.enemyX;
        const y = position.floor - height * .19;
        const reach = Math.min(width * .43, height * .68) * (w.id === "nuclear" ? 1.45 : .9);
        ctx.save();
        ctx.translate(x, y);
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
        const x = Math.max(37, Math.min(width - 43, n.x));
        const y = Math.max(height * .32, n.y - t * 46);
        ctx.save();
        ctx.globalAlpha = Math.min(1, (1 - t) * 3.1);
        ctx.textAlign = "center";
        ctx.lineJoin = "round";
        ctx.lineWidth = n.crit ? 4.5 : 3;
        ctx.strokeStyle = "#1c0c27";
        ctx.fillStyle = n.color;
        ctx.font = `900 ${n.crit ? 36 : 20}px "Segoe UI", sans-serif`;
        ctx.strokeText(n.text, x, y);
        ctx.fillText(n.text, x, y);
        if (n.crit) {
          ctx.font = '900 13px "Segoe UI", sans-serif';
          ctx.strokeText("КРИТ!", x, y - 32);
          ctx.fillText("КРИТ!", x, y - 32);
        }
        ctx.restore();
      }
    }

    function draw(seconds, delta) {
      if (!width || !height || !view) return;
      now = seconds;
      ctx.clearRect(0, 0, width, height);
      const position = location();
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
      drawSquad(position);
      drawEnemy(position);
      fartFX.draw(now, height);
      drawWaves(delta, position);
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

    return { update, draw, handle, setCharge, setShake: enabled => { shakeEnabled = Boolean(enabled); } };
  }

  game.Scene = { create };
})();
