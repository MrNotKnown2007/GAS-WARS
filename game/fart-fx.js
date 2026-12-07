(() => {
  "use strict";

  const styles = {
    burst: { light: "#d8ff8a", deep: "#7da94a", spread: .61, life: .65, sound: "ПРРТ!" },
    heavy: { light: "#ffe590", deep: "#9b6b22", spread: 1.12, life: .92, sound: "БРРРАП!" },
    poison: { light: "#eac0ff", deep: "#7951aa", spread: .93, life: 1.39, sound: "ПШШШ…" },
    jet: { light: "#a2fff1", deep: "#3796a1", spread: .79, life: .71, sound: "ВЖУХ!" }
  };
  const tau = Math.PI * 2;
  const fade = (hex, opacity) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${opacity})`;
  };

  function create(ctx, getImage, reduced) {
    const shots = [];
    for (const id of Object.keys(styles)) {
      getImage(`assets/gas-${id}.png`);
      getImage(`assets/gas-${id}-tail.png`);
    }

    function emit({ id, charge, from, to, start, team = false, impact = false }) {
      if (shots.length >= 32) shots.shift();
      const style = styles[id] || styles.burst;
      shots.push({ id, style, charge, from, to, start, team, impact, seed: Math.random() * tau });
    }

    function drawPlume(shot, age, progress, size, alpha) {
      const { id, style, from, to, seed, impact } = shot;
      const travel = Math.min(1, age / (impact ? .1 : .16));
      const fly = 1 - (1 - travel) ** 2;
      const direction = to.x >= from.x ? 1 : -1;
      const distance = Math.max(12, Math.abs(to.x - from.x)) * direction;
      const x = from.x + distance * fly;
      const y = from.y + (to.y - from.y) * fly - Math.sin(progress * Math.PI) * size * .5;
      const image = getImage(`assets/gas-${id}${progress > .43 ? "-tail" : ""}.png`);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (image.complete && image.naturalWidth) {
        const w = size * (1.3 + travel * .8);
        const h = Math.min(w * .85, w * image.naturalHeight / image.naturalWidth);
        ctx.translate(x - Math.min(w * .28, Math.abs(distance) * .25) * direction, y);
        ctx.scale(direction, 1);
        ctx.rotate(Math.sin(seed) * .095 - progress * .08);
        ctx.drawImage(image, -w * .33, -h * .52, w, h);
        ctx.restore();
        return;
      }

      for (let i = 0; i < 7; i++) {
        const px = x - size * i * .15 * direction;
        const py = y + Math.sin(i * 2.92 + seed) * (size * .14);
        const radius = size * (.19 + (7 - i) * .033);
        const cloud = ctx.createRadialGradient(px, py, radius * .14, px, py, radius);
        cloud.addColorStop(0, fade(style.light, .75));
        cloud.addColorStop(.52, fade(style.deep, .68));
        cloud.addColorStop(1, fade(style.deep, 0));
        ctx.fillStyle = cloud;
        ctx.fillRect(px - radius, py - radius, radius * 2, radius * 2);
      }
      ctx.restore();
    }

    function drawWake(shot, age, size, alpha) {
      const { style, from, to, id, seed } = shot;
      if (age >= .36 || shot.impact) return;
      const reach = 1 - (1 - Math.min(1, age / .20)) ** 2;
      const x = from.x + (to.x - from.x) * reach;
      const y = from.y + (to.y - from.y) * reach;
      const direction = x >= from.x ? 1 : -1;
      ctx.save();
      const tail = getImage(`assets/gas-${id}-tail.png`);
      const span = Math.abs(x - from.x);
      if (tail.complete && tail.naturalWidth && span > 3 && !shot.team) {
        const trail = Math.min(span * .94, size * 1.67);
        const height = Math.min(size * .51, trail * tail.naturalHeight / tail.naturalWidth);
        ctx.save();
        ctx.globalAlpha = alpha * .67 * (1 - age / .43);
        ctx.translate(from.x, from.y);
        ctx.rotate(Math.atan2(y - from.y, span) * direction);
        ctx.scale(direction, 1);
        ctx.drawImage(tail, 0, -height * .50, trail, height);
        ctx.restore();
      }
      ctx.globalCompositeOperation = "screen";
      const glow = ctx.createLinearGradient(from.x, from.y, Math.abs(x - from.x) < 1 ? from.x + 1 : x, y);
      glow.addColorStop(0, fade(style.light, 0));
      glow.addColorStop(.38, fade(style.light, alpha * (id === "jet" ? .83 : .47)));
      glow.addColorStop(1, fade(style.light, 0));
      ctx.strokeStyle = glow;
      ctx.lineWidth = Math.max(2, size * (id === "jet" ? .15 : .09));
      ctx.lineCap = "round";
      for (let i = 0; i < (id === "jet" ? 3 : 2); i++) {
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.quadraticCurveTo(from.x * .60 + x * .40, from.y + (i - 1) * size * .28, x, y + Math.sin(seed + i) * size * .22);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawWord(shot, age, size, alpha) {
      if (shot.team || shot.impact || age < .035 || age > .48) return;
      const { from, to, style, charge } = shot;
      const progress = age / .48;
      ctx.save();
      ctx.translate(from.x + (to.x - from.x) * .38, from.y - 14 - progress * (20 + charge * 14));
      ctx.rotate(-.16);
      ctx.globalAlpha = alpha * Math.min(1, (1 - progress) * 2.9);
      ctx.font = `900 italic ${Math.round(Math.max(13, Math.min(28, size * .36)))}px "Bahnschrift", "Segoe UI", sans-serif`;
      ctx.lineJoin = "round";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#291218";
      ctx.lineWidth = 3.3;
      ctx.strokeText(style.sound, 0, 0);
      ctx.fillStyle = style.light;
      ctx.fillText(style.sound, 0, 0);
      ctx.restore();
    }

    function draw(now, height) {
      for (let i = 0; i < shots.length; i++) {
        const shot = shots[i];
        const age = now - shot.start;
        const life = shot.style.life * (shot.team ? .72 : 1);
        if (age >= life) { shots.splice(i--, 1); continue; }
        if (age < 0) continue;
        const progress = age / life;
        const size = height * (shot.team ? .105 : .218) * shot.style.spread * (1 + shot.charge * .47);
        const alpha = Math.min(1, age * 35, (1 - progress) * (shot.impact ? 1.10 : 2.05));
        if (!reduced.matches) drawWake(shot, age, size, alpha);
        drawPlume(shot, reduced.matches ? .28 : age, progress, size, alpha);
        if (!reduced.matches) drawWord(shot, age, size, alpha);
      }
    }

    return { emit, draw };
  }

  globalThis.P3000.FartFX = { create };
})();
