const assert = require("node:assert/strict");
const test = require("node:test");

for (const part of ["content", "state", "meta", "combat"]) require(`../game/${part}.js`);
const { State, Combat, Meta } = globalThis.P3000;

function battle(state = State.create(), random = () => .61) {
  const events = [];
  const engine = Combat.create({
    state, random, emit: event => events.push(event),
    bonus: () => Meta.bonuses(state), onReward: payload => Meta.reward(state, payload, random)
  });
  return { engine, events };
}

test("the entire encounter appears at once and targeted orders use only the selected enemy", () => {
  const state = State.create();
  state.heroes["hero-01"] = 1;
  state.heroes["hero-02"] = 1;
  const { engine, events } = battle(state);
  const initial = engine.getView();
  assert.equal(initial.enemies.length, Combat.stageInfo(1).enemies.length);
  assert.equal(new Set(initial.enemies.map(enemy => enemy.id)).size, initial.enemies.length);
  assert.deepEqual(initial.allies.map(ally => ally.id), ["lead", "hero-01", "hero-02"]);
  assert.ok(initial.allies.every(ally => ally.maxHp > 0 && ally.hp === ally.maxHp));

  const target = initial.enemies[1].id;
  assert.equal(engine.attack({ unitId: "hero-01", targetId: target }), true);
  const result = engine.getView();
  assert.ok(result.enemies[1].hp < initial.enemies[1].hp);
  assert.equal(result.enemies[0].hp, initial.enemies[0].hp);
  const single = events.findLast(event => event.type === "attack");
  assert.deepEqual(single.attackerIds, ["hero-01"]);
  assert.equal(single.targetId, target);

  const secondTarget = result.enemies[2].id;
  assert.equal(engine.attack({ unitId: "all", targetId: secondTarget }), true);
  const group = events.findLast(event => event.type === "attack");
  assert.deepEqual(group.attackerIds, initial.allies.map(ally => ally.id));
  assert.equal(group.targetId, secondTarget);
  assert.ok(group.damage > single.damage);
});

test("enemy turns can damage allied characters and health is included in save data", () => {
  const state = State.create();
  state.stage = state.bestStage = 5;
  state.heroes["hero-01"] = 1;
  const { engine, events } = battle(state);
  for (let turn = 0; turn < 24 && !events.some(event => event.type === "enemyAttack"); turn++) engine.tick(.25);
  const attack = events.find(event => event.type === "enemyAttack");
  assert.ok(attack?.attackerIds?.length && attack.damage > 0);
  const ally = engine.getView().allies.find(unit => unit.id === attack.targetId);
  assert.ok(ally && ally.hp < ally.maxHp);
  const restored = State.create();
  State.importSave(restored, State.exportSave(state));
  const view = battle(restored).engine.getView();
  assert.equal(view.allies.find(unit => unit.id === ally.id).hp, ally.hp);
});

test("a coordinated enemy turn focuses one target", () => {
  const state = State.create();
  state.heroes["hero-01"] = 1;
  const { engine, events } = battle(state, () => 0);
  const before = engine.getView();
  for (let turn = 0; turn < 24 && !events.some(event => event.type === "enemyAttack"); turn++) engine.tick(.25);
  const attack = events.find(event => event.type === "enemyAttack");
  assert.ok(attack?.coordinated);
  assert.deepEqual(attack.attackerIds, before.enemies.map(enemy => enemy.id));
  const after = engine.getView().allies;
  assert.deepEqual(after.filter((unit, index) => unit.hp < before.allies[index].hp).map(unit => unit.id), [attack.targetId]);
});

test("the next stage starts after the victory delay with all of its enemies", () => {
  const state = State.create();
  const { engine } = battle(state);
  for (const enemy of engine.getView().enemies) {
    let remaining = 20;
    while (engine.getView().enemies.find(unit => unit.id === enemy.id)?.hp > 0 && remaining-- > 0) {
      assert.equal(engine.attack({ unitId: "lead", targetId: enemy.id, charge: 1 }), true);
    }
    assert.ok(remaining >= 0);
  }
  assert.ok(engine.getView().transition);
  assert.ok(state.stageMedals[1]);
  for (let part = 0; part < 16 && engine.getView().transition; part++) engine.tick(.25);
  const next = engine.getView();
  assert.equal(next.stage, 2);
  assert.equal(next.enemies.length, Combat.stageInfo(2).enemies.length);
  assert.ok(next.enemies.every(enemy => enemy.hp > 0));
});
