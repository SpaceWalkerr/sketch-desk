// Tests for arrow routing: arrows bend around boxes they do not belong to. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { Board } from "../site/js/board.js";
import { Route } from "../site/js/route.js";
import { STARTERS } from "../site/js/starters.js";

const others = (board, e) => board.nodes.filter((n) => n.id !== e.from && n.id !== e.to);

function board(nodes, edges) {
  const made = Board.fromData({ title: "t", direction: "LR", nodes: nodes.map(([id, x, y]) => ({ id, label: id, kind: "service", x, y })), edges });
  assert.equal(made.ok, true);
  return made.board;
}

test("an arrow bends around a box in its way, keeping its ends", () => {
  const b = board([["a", 0, 0], ["mid", 250, 0], ["z", 500, 0]], [{ from: "a", to: "z" }]);
  const curve = Route.curve(b, b.edges[0]);
  assert.equal(Route.hits(curve, others(b, b.edges[0])), 0);
  assert.deepEqual([curve.a.x, curve.a.y, curve.z.x, curve.z.y], [168, 32, 500, 32]);
});

test("an arrow with a clear way stays straight", () => {
  const b = board([["a", 0, 0], ["z", 250, 0]], [{ from: "a", to: "z" }]);
  const { a, c1, c2, z } = Route.curve(b, b.edges[0]);
  assert.deepEqual([a.y, c1.y, c2.y, z.y], [32, 32, 32, 32]);
});

test("boxes on the same spot do not break routing", () => {
  const b = board([["a", 0, 0], ["m", 0, 0], ["z", 0, 0]], [{ from: "a", to: "z" }]);
  const curve = Route.curve(b, b.edges[0]);
  assert.ok(Route.samples(curve).every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
});

test("no arrow of an example board runs through another box", () => {
  for (const starter of STARTERS) {
    const made = Board.fromData(starter);
    assert.equal(made.ok, true);
    const b = made.board;
    for (const e of b.edges) {
      assert.equal(Route.hits(Route.curve(b, e), others(b, e)), 0, `${starter.title}: ${e.from}->${e.to}`);
    }
  }
});
