// Tests for Design Drill, the companion site that calls Sketch Desk: its questions, notes
// and the check on pinned diagram links. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Drill, QUESTIONS, QUESTION_IDS, LINK_PREFIX, SKETCH_DESK, LIMITS } from "../design-drill/js/drill.js";
import { DiagramService } from "../site/js/diagram-service.js";
import { Share } from "../site/js/share.js";

async function sketchDeskLink() {
  const made = await DiagramService.render({
    title: "URL shortener",
    nodes: [
      { id: "user", label: "User", kind: "user" },
      { id: "api", label: "API", kind: "service" },
      { id: "cache", label: "Redis", kind: "cache" },
      { id: "db", label: "Postgres", kind: "database" },
    ],
    edges: [{ from: "user", to: "api" }, { from: "api", to: "cache" }, { from: "api", to: "db" }],
  }, SKETCH_DESK);
  assert.equal(made.ok, true);
  return made.share_url;
}

test("every question is complete and has a unique id", () => {
  assert.equal(new Set(QUESTION_IDS).size, QUESTIONS.length);
  for (const q of QUESTIONS) {
    assert.match(q.id, /^[a-z0-9-]+$/);
    assert.ok(q.title && q.prompt && q.scale && q.level, q.id);
    assert.ok(q.checklist.length >= 4, q.id);
  }
});

test("notes stay with their own question", () => {
  const drill = new Drill();
  drill.setNotes("LB, API, Redis");
  assert.equal(drill.pick("chat-app").ok, true);
  assert.equal(drill.describe().notes, "");
  drill.pick(QUESTIONS[0].id);
  assert.equal(drill.describe().notes, "LB, API, Redis");
});

test("unknown questions and long notes are refused without a change", () => {
  const drill = new Drill();
  const v = drill.version;
  const bad = drill.pick("tetris");
  assert.equal(bad.ok, false);
  assert.equal(bad.field, "id");
  assert.equal(drill.setNotes("x".repeat(LIMITS.notes + 1)).ok, false);
  assert.equal(drill.version, v);
});

test("a real Sketch Desk share link is pinned to the open question", async () => {
  const drill = new Drill();
  const link = await sketchDeskLink();
  assert.ok(link.startsWith(LINK_PREFIX));
  const result = await drill.pinDiagram(link);
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagram, { title: "URL shortener", nodes: 4, edges: 3 });
  const state = drill.describe();
  assert.equal(state.diagram.url, link);
  assert.equal(state.questions[0].has_diagram, true);
  // The same link again changes nothing.
  const again = await drill.pinDiagram(link);
  assert.equal(again.already_pinned, true);
  assert.equal(drill.history(drill.current).length, 1);
});

test("links from other sites, or copied with a change, are refused", async () => {
  const drill = new Drill();
  const link = await sketchDeskLink();
  const other = await drill.pinDiagram(link.replace(SKETCH_DESK, "https://evil.example/"));
  assert.equal(other.ok, false);
  const fragment = link.slice(LINK_PREFIX.length);
  const changed = LINK_PREFIX + fragment.slice(0, 10) + (fragment[10] === "A" ? "B" : "A") + fragment.slice(11);
  const broken = await drill.pinDiagram(changed);
  assert.equal(broken.ok, false);
  assert.match(broken.reason, /copied/);
  const truncated = await drill.pinDiagram(link.slice(0, -6));
  assert.equal(truncated.ok, false);
  assert.equal(drill.describe().diagram, null);
});

test("pinning a second diagram keeps the first, and Remove takes one away", async () => {
  const drill = new Drill();
  const first = await sketchDeskLink();
  const made = await DiagramService.render({ title: "v2", nodes: [{ id: "a", label: "A" }] }, SKETCH_DESK);
  await drill.pinDiagram(first);
  const second = await drill.pinDiagram(made.share_url);
  assert.equal(second.earlier_diagrams, 1);
  assert.equal(drill.describe().diagram.title, "v2");
  assert.equal(drill.describe().earlier_diagrams, 1);
  drill.unpinDiagram(made.share_url);
  assert.equal(drill.describe().diagram.url, first);
});

test("a link whose data breaks the board's rules is refused", async () => {
  const link = await Share.link({
    title: "Bad", direction: "LR",
    nodes: [{ id: "a", label: "A", kind: "service", x: 0, y: 0 }],
    edges: [{ from: "a", to: "ghost" }],
  }, SKETCH_DESK);
  assert.equal(link.ok, true);
  assert.equal((await new Drill().pinDiagram(link.url)).ok, false);
});

test("a reload brings back the question, notes and diagrams, and skips bad data", async () => {
  const drill = new Drill();
  const link = await sketchDeskLink();
  drill.setNotes("LB, API, Redis");
  await drill.pinDiagram(link);
  drill.pick("chat-app");
  const draft = JSON.parse(JSON.stringify(drill.toDraft()));
  draft.notes.tetris = "unknown question";
  draft.notes["news-feed"] = 42;
  draft.diagrams["url-shortener"].push("https://evil.example/#b=abc");
  const back = new Drill();
  await back.restore(draft);
  assert.equal(back.current, "chat-app");
  assert.deepEqual(back.notes, { "url-shortener": "LB, API, Redis" });
  assert.deepEqual(back.history("url-shortener").map((d) => d.url), [link]);
  for (const junk of [null, 7, "x", { notes: null, diagrams: [] }]) {
    await new Drill().restore(junk);
  }
});

test("Design Drill's copies of Sketch Desk's modules match the originals", () => {
  for (const name of ["board", "layout", "render", "route", "share"]) {
    const read = (dir) => readFileSync(new URL(`../${dir}/${name}.js`, import.meta.url), "utf8");
    assert.equal(read("design-drill/js/sketch-desk"), read("site/js"), `${name}.js differs: run npm run copy:sketch`);
  }
});

test("the network calls Sketch Desk only through the declared partner URL", () => {
  const manifest = JSON.parse(readFileSync(new URL("../design-drill/agent-manifest.json", import.meta.url)));
  const network = JSON.parse(readFileSync(new URL("../design-drill/design_drill.network.json", import.meta.url)));
  assert.deepEqual(manifest.allowed_peers, ["https://sketch-desk.vercel.app"]);
  assert.equal(manifest.peer_policy.mode, "closed");
  const coach = network.tools.find((t) => t.name === "drill_coach");
  assert.ok(coach.tools.includes("https://sketch-desk.vercel.app/sketch_desk"));
  assert.equal(network.link_labels["https://sketch-desk.vercel.app/sketch_desk"], "Sketch Desk");
  assert.deepEqual(manifest.actions.agentTools, ["get_drill_state", "pick_question", "pin_diagram"]);
});
