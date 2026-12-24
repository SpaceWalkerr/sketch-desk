// Where arrows run. No DOM, so the tests use it too. An arrow is one cubic curve. When a
// box that is not one of its ends is in the way, the curve bends around it, so an arrow
// never looks as if it stops at a box it only passes.
import { NODE_W, NODE_H } from "./layout.js";

export class Route {
  static SAMPLES = 24;
  static CLEARANCE = 6;
  // How far the control points move sideways, nearest first. The curve moves 3/4 of it.
  static BENDS = [60, 100, 140, 180, 230, 290, 360];

  /**
   * The point where an arrow leaves or enters a node, on the side facing the other node.
   */
  static port(node, other) {
    const cx = node.x + NODE_W / 2;
    const cy = node.y + NODE_H / 2;
    const dx = other.x - node.x;
    const dy = other.y - node.y;
    if (Math.abs(dx) * NODE_H > Math.abs(dy) * NODE_W) {
      return { x: dx > 0 ? node.x + NODE_W : node.x, y: cy, nx: Math.sign(dx), ny: 0 };
    }
    return { x: cx, y: dy > 0 ? node.y + NODE_H : node.y, nx: 0, ny: Math.sign(dy) || 1 };
  }

  static point({ a, c1, c2, z }, t) {
    const u = 1 - t;
    const mix = (k) => u * u * u * a[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t * t * t * z[k];
    return { x: mix("x"), y: mix("y") };
  }

  static samples(curve) {
    return Array.from({ length: Route.SAMPLES + 1 }, (_, i) => Route.point(curve, i / Route.SAMPLES));
  }

  /**
   * How many sampled points of the curve lie on one of the boxes.
   */
  static hits(curve, boxes) {
    const pad = Route.CLEARANCE;
    return Route.samples(curve).filter((p) => boxes.some((n) => p.x > n.x - pad && p.x < n.x + NODE_W + pad && p.y > n.y - pad && p.y < n.y + NODE_H + pad)).length;
  }

  /**
   * The curve of one arrow.
   *
   * :param board: The Board.
   * :param edge: One of its edges.
   * :return: {a, c1, c2, z}: the start, the two control points and the end.
   */
  static curve(board, edge) {
    const from = board.node(edge.from);
    const to = board.node(edge.to);
    const a = Route.port(from, to);
    const z = Route.port(to, from);
    const length = Math.hypot(z.x - a.x, z.y - a.y);
    const reach = Math.max(40, length / 3);
    const plain = {
      a,
      c1: { x: a.x + a.nx * reach, y: a.y + a.ny * reach },
      c2: { x: z.x + z.nx * reach, y: z.y + z.ny * reach },
      z,
    };
    const others = board.nodes.filter((n) => n !== from && n !== to);
    let best = plain;
    let fewest = Route.hits(plain, others);
    if (!fewest || !length) {
      return plain;
    }
    // Sideways from the straight line between the two ends.
    const sx = -(z.y - a.y) / length;
    const sy = (z.x - a.x) / length;
    for (const bend of Route.BENDS) {
      for (const by of [-bend, bend]) {
        const shift = (c) => ({ x: c.x + sx * by, y: c.y + sy * by });
        const curve = { a, c1: shift(plain.c1), c2: shift(plain.c2), z };
        const count = Route.hits(curve, others);
        if (count < fewest) {
          best = curve;
          fewest = count;
        }
        if (!fewest) {
          return best;
        }
      }
    }
    return best;
  }
}
