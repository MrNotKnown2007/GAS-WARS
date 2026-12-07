(() => {
  "use strict";

  const game = globalThis.P3000;
  const percent = number => `${number}%`;

  function create({ units, leader, team, order, incoming, scene, format, onSelect }) {
    const nodes = new Map();
    let view;
    let unitId = "lead";
    let targetId = null;
    let lastIncoming = "";
    let incomingUntil = 0;

    function current() {
      const allies = view?.allies || [];
      const enemies = view?.enemies || [];
      const ally = allies.find(unit => unit.id === unitId);
      const enemy = enemies.find(unit => unit.id === targetId);
      return { unitId, targetId, ally, enemy };
    }

    function choose(side, id) {
      const group = side === "ally" ? view?.allies : view?.enemies;
      if (id !== "all" && !group?.some(unit => unit.hp > 0 && unit.id === id)) return;
      if (side === "ally") unitId = id;
      else targetId = id;
      scene.setSelection({ unitId, targetId });
      onSelect?.();
    }

    function createUnit(cell, side) {
      const hitbox = document.createElement("button");
      hitbox.type = "button";
      hitbox.className = "formation-unit";
      hitbox.dataset.side = side;
      hitbox.dataset.unit = cell.id;
      hitbox.addEventListener("click", () => choose(side, cell.id));
      const label = document.createElement("div");
      label.className = "unit-health";
      label.dataset.side = side;
      label.setAttribute("aria-hidden", "true");
      const name = document.createElement("strong");
      const amount = document.createElement("small");
      const meter = document.createElement("span");
      meter.className = "unit-meter";
      const fill = document.createElement("i");
      meter.append(fill);
      label.append(name, meter, amount);
      units.append(hitbox, label);
      return { hitbox, label, name, amount, fill };
    }

    function paintUnit(cell, side, alive, selected) {
      const key = `${side}:${cell.id}`;
      let row = nodes.get(key);
      if (!row) {
        row = createUnit(cell, side);
        nodes.set(key, row);
      }
      const { hitbox, label, name, amount, fill } = row;
      hitbox.style.left = percent(cell.left);
      hitbox.style.top = percent(cell.top);
      hitbox.style.width = percent(cell.width);
      hitbox.style.height = percent(cell.height);
      hitbox.disabled = !alive;
      const hp = `${format(cell.hp)} / ${format(cell.maxHp)}`;
      hitbox.setAttribute("aria-label", `${side === "ally" ? "Союзник" : "Цель"} · ${cell.name} · ОЗ ${hp}`);
      hitbox.setAttribute("aria-pressed", String(selected));
      hitbox.title = `${cell.name} · ${hp}`;
      label.style.left = percent(cell.hpX);
      label.style.top = percent(cell.hpY);
      label.style.width = percent(cell.hpWidth);
      label.classList.toggle("dense", (cell.hpPixels ?? cell.hpWidth * units.clientWidth / 100) < 52);
      label.classList.toggle("selected", selected);
      label.classList.toggle("knocked", !alive);
      if (name.textContent !== cell.name) name.textContent = cell.name;
      if (amount.textContent !== hp) amount.textContent = hp;
      fill.style.transform = `scaleX(${cell.maxHp > 0 ? Math.max(0, Math.min(1, cell.hp / cell.maxHp)) : 0})`;
      return key;
    }

    function update(next) {
      view = next;
      const allies = view.allies || [];
      const enemies = view.enemies || [];
      const surviving = allies.filter(unit => unit.hp > 0);
      if (unitId !== "all" && !surviving.some(unit => unit.id === unitId)) unitId = surviving[0]?.id || "lead";
      if (!enemies.some(unit => unit.id === targetId && unit.hp > 0)) targetId = enemies.find(unit => unit.hp > 0)?.id || null;
      scene.setSelection({ unitId, targetId });
      const layout = scene.getLayout();
      const used = new Set();
      for (const cell of layout.allies) used.add(paintUnit(cell, "ally", cell.hp > 0, cell.hp > 0 && (unitId === cell.id || unitId === "all")));
      for (const cell of layout.enemies) used.add(paintUnit(cell, "enemy", cell.hp > 0, cell.id === targetId));
      for (const [key, row] of nodes) {
        if (used.has(key)) continue;
        row.hitbox.remove();
        row.label.remove();
        nodes.delete(key);
      }
      leader.disabled = !surviving.some(unit => unit.id === "lead");
      team.disabled = !surviving.length;
      leader.setAttribute("aria-pressed", String(unitId === "lead"));
      team.setAttribute("aria-pressed", String(unitId === "all"));
      const { ally, enemy } = current();
      const sender = unitId === "all" ? `Весь отряд (${surviving.length})`
        : ally && `${ally.name} · ${format(ally.hp)}/${format(ally.maxHp)} ОЗ`;
      const command = enemy && sender && surviving.length
        ? `${sender} → ${enemy.name}` : next.defeated ? "Отряд выбыл" : "Выберите бойца и цель";
      if (order.textContent !== command) order.textContent = command;
      const recent = performance.now() < incomingUntil ? lastIncoming : "";
      const opponents = enemies.filter(unit => unit.hp > 0).length;
      const balance = `В строю ${surviving.length}/${allies.length} · Враги ${opponents}/${enemies.length}`;
      if (incoming.textContent !== (recent || balance)) incoming.textContent = recent || balance;
    }

    function reportAttack(event) {
      const attacker = view?.enemies?.find(unit => unit.id === event.attackerIds?.[0]);
      const victim = view?.allies?.find(unit => unit.id === event.targetId);
      if (!victim) return;
      const label = event.attackerIds?.length > 1 ? "Общий удар врагов" : attacker?.name || "Атака врага";
      lastIncoming = `${label} → ${victim.name} −${format(event.damage)} ОЗ`;
      incomingUntil = performance.now() + 1400;
    }

    leader.addEventListener("click", () => choose("ally", "lead"));
    team.addEventListener("click", () => choose("ally", "all"));
    return { current, update, choose, reportAttack };
  }

  game.FormationUI = { create };
})();
