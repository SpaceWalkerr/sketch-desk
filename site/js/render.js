// Draws a board as SVG. The same drawing is used on the page and for SVG/PNG export,
// so styles are attributes, not page CSS.
import { KINDS } from "./board.js";
import { NODE_W, NODE_H } from "./layout.js";

const SVG = "http://www.w3.org/2000/svg";
const FONT = "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";
const SEVERITY_COLOR = { risk: "#dc2626", suggestion: "#d97706", strength: "#059669" };

function el(name, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined && value !== null) {
      node.setAttribute(key, String(value));
    }
  }
  if (parent) {
    parent.append(node);
  }
  return node;
}

/**
 * Split a label into at most two lines of about `width` characters.
 */
function wrap(text, width = 20) {
  if (text.length <= width) {
    return [text];
  }
  const words = text.split(" ");
  let first = "";
  while (words.length && (first + " " + words[0]).trim().length <= width) {
    first = (first + " " + words.shift()).trim();
  }
  if (!first) {
    first = text.slice(0, width);
    return [first, text.slice(width, width * 2 - 1) + (text.length > width * 2 - 1 ? "…" : "")];
  }
  let rest = words.join(" ");
  if (rest.length > width) {
    rest = rest.slice(0, width - 1) + "…";
  }
  return [first, rest];
}

export class Renderer {
  static PAD = 48;

  /**
   * The bounds of everything on the board, with padding.
   */
  static bounds(board) {
    if (!board.nodes.length) {
      return { x: 0, y: 0, w: 800, h: 480 };
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of board.nodes) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + NODE_W);
      maxY = Math.max(maxY, n.y + NODE_H);
    }
    const pad = Renderer.PAD + 24;
    return { x: minX - pad, y: minY - pad - 10, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 + 10 };
  }

  /**
   * Draw the board into an <svg>, replacing what it held.
   *
   * :param svg: The target svg element.
   * :param board: The Board.
   * :param view: {selected, connectFrom, exporting} for highlights.
   */
  static draw(svg, board, view = {}) {
    svg.replaceChildren();
    const b = Renderer.bounds(board);
    svg.setAttribute("viewBox", `${b.x} ${b.y} ${b.w} ${b.h}`);
    svg.setAttribute("font-family", FONT);
    const defs = el("defs", {}, svg);
    const marker = el("marker", { id: "arrow", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, defs);
    el("path", { d: "M 0 0 L 10 5 L 0 10 z", fill: "#475569" }, marker);
    if (view.exporting) {
      el("rect", { x: b.x, y: b.y, width: b.w, height: b.h, fill: "#ffffff" }, svg);
      const title = el("text", { x: b.x + 24, y: b.y + 30, "font-size": 18, "font-weight": 700, fill: "#0f172a" }, svg);
      title.textContent = board.title;
    }
    Renderer.drawGroups(svg, board);
    const edgeLayer = el("g", { class: "edges" }, svg);
    for (const edge of board.edges) {
      Renderer.drawEdge(edgeLayer, board, edge);
    }
    const nodeLayer = el("g", { class: "nodes" }, svg);
    for (const node of board.nodes) {
      Renderer.drawNode(nodeLayer, board, node, view);
    }
  }

  static drawGroups(svg, board) {
    const layer = el("g", { class: "groups" }, svg);
    const palette = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6"];
    board.groups().forEach((group, i) => {
      const members = group.nodes.map((id) => board.node(id));
      const minX = Math.min(...members.map((n) => n.x)) - 22;
      const minY = Math.min(...members.map((n) => n.y)) - 34;
      const maxX = Math.max(...members.map((n) => n.x + NODE_W)) + 22;
      const maxY = Math.max(...members.map((n) => n.y + NODE_H)) + 22;
      const color = palette[i % palette.length];
      el("rect", { x: minX, y: minY, width: maxX - minX, height: maxY - minY, rx: 16, fill: color, "fill-opacity": 0.05, stroke: color, "stroke-opacity": 0.55, "stroke-dasharray": "6 5", "stroke-width": 1.5 }, layer);
      const label = el("text", { x: minX + 14, y: minY + 20, "font-size": 12, "font-weight": 700, fill: color, "letter-spacing": "0.04em" }, layer);
      label.textContent = group.name.toUpperCase();
    });
  }

  /**
   * The point where an arrow leaves or enters a node, on the side facing the other node.
   */
  static port(node, other) {
    const cx = node.x + NODE_W / 2;
    const cy = node.y + NODE_H / 2;
    const ox = other.x + NODE_W / 2;
    const oy = other.y + NODE_H / 2;
    const dx = ox - cx;
    const dy = oy - cy;
    if (Math.abs(dx) * NODE_H > Math.abs(dy) * NODE_W) {
      return { x: dx > 0 ? node.x + NODE_W : node.x, y: cy, nx: Math.sign(dx), ny: 0 };
    }
    return { x: cx, y: dy > 0 ? node.y + NODE_H : node.y, nx: 0, ny: Math.sign(dy) || 1 };
  }

  static drawEdge(layer, board, edge) {
    const from = board.node(edge.from);
    const to = board.node(edge.to);
    const a = Renderer.port(from, to);
    const z = Renderer.port(to, from);
    const reach = Math.max(40, Math.hypot(z.x - a.x, z.y - a.y) / 3);
    const c1 = { x: a.x + a.nx * reach, y: a.y + a.ny * reach };
    const c2 = { x: z.x + z.nx * reach, y: z.y + z.ny * reach };
    const group = el("g", { "data-edge": `${edge.from}->${edge.to}` }, layer);
    el("path", {
      d: `M ${a.x} ${a.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${z.x} ${z.y}`,
      fill: "none",
      stroke: "#475569",
      "stroke-width": 1.6,
      "stroke-dasharray": edge.style === "dashed" ? "6 5" : undefined,
      "marker-end": "url(#arrow)",
    }, group);
    if (edge.label) {
      // The midpoint of the cubic curve.
      const mx = (a.x + 3 * c1.x + 3 * c2.x + z.x) / 8;
      const my = (a.y + 3 * c1.y + 3 * c2.y + z.y) / 8;
      const width = Math.min(220, edge.label.length * 6.6 + 14);
      el("rect", { x: mx - width / 2, y: my - 10, width, height: 20, rx: 10, fill: "#ffffff", stroke: "#cbd5e1" }, group);
      const text = el("text", { x: mx, y: my + 4, "text-anchor": "middle", "font-size": 11, fill: "#334155" }, group);
      text.textContent = edge.label;
    }
  }

  static shape(group, node, style) {
    const { x, y } = node;
    const w = NODE_W;
    const h = NODE_H;
    const common = { fill: style.fill, stroke: style.stroke, "stroke-width": style.width };
    switch (node.kind) {
      case "database": {
        const ry = 9;
        el("path", { d: `M ${x} ${y + ry} A ${w / 2} ${ry} 0 0 1 ${x + w} ${y + ry} V ${y + h - ry} A ${w / 2} ${ry} 0 0 1 ${x} ${y + h - ry} Z`, ...common }, group);
        el("path", { d: `M ${x} ${y + ry} A ${w / 2} ${ry} 0 0 0 ${x + w} ${y + ry}`, fill: "none", stroke: style.stroke, "stroke-width": style.width }, group);
        break;
      }
      case "user":
        el("rect", { x, y, width: w, height: h, rx: h / 2, ...common }, group);
        break;
      case "queue":
        el("rect", { x, y, width: w, height: h, rx: 6, ...common }, group);
        for (let i = 1; i <= 3; i += 1) {
          el("line", { x1: x + w - 8 - i * 7, y1: y + 10, x2: x + w - 8 - i * 7, y2: y + h - 10, stroke: style.stroke, "stroke-opacity": 0.45, "stroke-width": 1.5 }, group);
        }
        break;
      case "cache":
        el("path", { d: `M ${x + 14} ${y} H ${x + w - 14} L ${x + w} ${y + h / 2} L ${x + w - 14} ${y + h} H ${x + 14} L ${x} ${y + h / 2} Z`, ...common }, group);
        break;
      case "note":
        el("path", { d: `M ${x} ${y} H ${x + w - 16} L ${x + w} ${y + 16} V ${y + h} H ${x} Z`, ...common }, group);
        el("path", { d: `M ${x + w - 16} ${y} V ${y + 16} H ${x + w}`, fill: "none", stroke: style.stroke, "stroke-width": 1 }, group);
        break;
      case "external":
        el("rect", { x, y, width: w, height: h, rx: 10, ...common, "stroke-dasharray": "5 4" }, group);
        break;
      case "storage":
        el("path", { d: `M ${x} ${y + 8} L ${x + 8} ${y} H ${x + w} V ${y + h - 8} L ${x + w - 8} ${y + h} H ${x} Z`, ...common }, group);
        break;
      default:
        el("rect", { x, y, width: w, height: h, rx: node.kind === "gateway" ? 4 : 12, ...common }, group);
    }
  }

  static drawNode(layer, board, node, view) {
    const kind = KINDS[node.kind] || KINDS.service;
    const selected = view.selected === node.id;
    const connecting = view.connectFrom === node.id;
    const group = el("g", {
      "data-node": node.id,
      tabindex: view.exporting ? undefined : 0,
      role: view.exporting ? undefined : "button",
      "aria-label": view.exporting ? undefined : `${kind.label}: ${node.label}`,
      cursor: view.exporting ? undefined : "grab",
    }, layer);
    if (selected || connecting) {
      el("rect", { x: node.x - 6, y: node.y - 6, width: NODE_W + 12, height: NODE_H + 12, rx: 16, fill: "none", stroke: connecting ? "#f59e0b" : "#2563eb", "stroke-width": 2.5, "stroke-dasharray": connecting ? "4 3" : undefined }, group);
    }
    Renderer.shape(group, node, { fill: kind.fill, stroke: kind.stroke, width: 1.6 });
    const caption = el("text", { x: node.x + NODE_W / 2, y: node.y + (node.kind === "database" ? 29 : 20), "text-anchor": "middle", "font-size": 9.5, "font-weight": 700, "letter-spacing": "0.08em", fill: kind.stroke }, group);
    caption.textContent = kind.label.toUpperCase();
    const lines = wrap(node.label);
    lines.forEach((line, i) => {
      const t = el("text", { x: node.x + NODE_W / 2, y: node.y + (lines.length === 1 ? 42 : 38) + i * 15 + (node.kind === "database" ? 5 : 0), "text-anchor": "middle", "font-size": 13.5, "font-weight": 600, fill: "#0f172a" }, group);
      t.textContent = line;
    });
    const notes = board.notes.filter((n) => n.node === node.id);
    if (notes.length) {
      const worst = notes.some((n) => n.severity === "risk") ? "risk" : notes.some((n) => n.severity === "suggestion") ? "suggestion" : "strength";
      const index = board.notes.indexOf(notes[0]) + 1;
      el("circle", { cx: node.x + NODE_W - 2, cy: node.y + 2, r: 11, fill: SEVERITY_COLOR[worst], stroke: "#ffffff", "stroke-width": 2 }, group);
      const badge = el("text", { x: node.x + NODE_W - 2, y: node.y + 6, "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: "#ffffff" }, group);
      badge.textContent = String(index);
    }
  }

  /**
   * A standalone SVG document of the board, for download.
   */
  static exportSvg(board) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("xmlns", SVG);
    Renderer.draw(svg, board, { exporting: true });
    const b = Renderer.bounds(board);
    svg.setAttribute("width", String(Math.round(b.w)));
    svg.setAttribute("height", String(Math.round(b.h)));
    return { text: new XMLSerializer().serializeToString(svg), width: b.w, height: b.h };
  }
}

export { SEVERITY_COLOR };
