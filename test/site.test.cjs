const assert = require("node:assert/strict");
const { readFileSync, readdirSync, statSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.join(__dirname, "..");
const read = file => readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");

function isGameFile(relativePath) {
  const file = path.resolve(root, relativePath);
  assert.ok(file.startsWith(root + path.sep), `Path leaves site root: ${relativePath}`);
  assert.ok(statSync(file).isFile(), `Missing ${relativePath}`);
}

test("GitHub Pages and the local entry use the same site under a repository subpath", () => {
  const entry = read("index.html");
  assert.equal(entry, read("perdezh3000_rpg.html"));
  assert.match(entry, /<title>GAS WARS<\/title>/);
  assert.ok(entry.includes('id="world-map-screen"') && entry.includes('id="music-file"'));
  const references = [...entry.matchAll(/\b(?:src|href)="([^":#][^"]*)"/g)].map(([, value]) => value);
  assert.ok(references.length > 10);
  for (const reference of references) {
    assert.ok(!reference.startsWith("/"), `Site-root URL will omit the project path: ${reference}`);
    isGameFile(decodeURIComponent(reference));
  }
  isGameFile(".nojekyll");
});

test("battle and campaign art, soundtracks, and CSS resources exist", () => {
  for (const file of readdirSync(path.join(root, "game")).filter(name => name.endsWith(".css"))) {
    for (const [, reference] of read(`game/${file}`).matchAll(/url\(["']?(\.\.[^"'\s)]+)["']?\)/g)) {
      isGameFile(path.join("game", decodeURIComponent(reference)));
    }
  }
  for (let world = 0; world < 5; world++) {
    isGameFile(`assets/world-${world}.jpg`);
    isGameFile(`assets/boss-${world}.png`);
    for (let monster = 0; monster < 4; monster++) isGameFile(`assets/enemy-${world}-${monster}.png`);
  }
  for (let hero = 1; hero <= 20; hero++) isGameFile(`assets/hero-${hero}.png`);
  for (let pose = 0; pose < 6; pose++) isGameFile(`assets/lead-move-${pose}.png`);
  for (const kind of ["burst", "heavy", "poison", "jet"]) {
    isGameFile(`assets/gas-${kind}.png`);
    isGameFile(`assets/gas-${kind}-tail.png`);
  }
  isGameFile("fart.mp3");
  isGameFile("Josh Wink - Dont Laugh.mp4");
});
