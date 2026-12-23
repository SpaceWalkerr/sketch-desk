// Sketch Desk's page. One App.page exists per page. The toolbar, the inspector and the
// assistant's actions (site-actions.js) all call the same methods on it, so they share
// one set of rules, one undo history and one version counter.
import { Board, KINDS, KIND_IDS } from "./board.js";
import { Layout, NODE_W, NODE_H } from "./layout.js";
import { Renderer, SEVERITY_COLOR } from "./render.js";
import { Share } from "./share.js";
import { DiagramService } from "./diagram-service.js";
import { DesignChecks } from "./checks.js";
import { Draft } from "./draft.js";
import { PROMPTS, STARTERS } from "./starters.js";

export class App {
  static page = null;
  static HISTORY = 60;

  constructor() {
    this.board = new Board();
    this.version = 0;
    this.undoStack = [];
    this.redoStack = [];
    this.selected = null;
    this.connectFrom = null;
    this.connecting = false;
    this.drag = null;
  }

  // ---------------------------------------------------------------- operations

  /**
   * The board as the assistant reads it.
   */
  getState() {
    return {
      ok: true,
      version: this.version,
      board: this.board.describe(),
      selected_node: this.selected,
      can_undo: this.undoStack.length > 0,
      node_kinds: Object.fromEntries(KIND_IDS.map((k) => [k, KINDS[k].label])),
      page_url: App.pageUrl(),
    };
  }

  /**
   * Apply a batch of node and arrow changes, all or nothing.
   */
  applyBoardChanges(changes) {
    const before = this.board.toData();
    const result = this.board.applyChanges(changes);
    if (!result.ok) {
      return result;
    }
    this.commit(before);
    if (this.selected && !this.board.node(this.selected)) {
      this.selected = null;
    }
    this.render();
    return { ok: true, version: this.version, changed: result.summary, board: this.board.describe() };
  }

  /**
   * Lay the whole board out again.
   */
  autoLayout(direction) {
    if (!this.board.nodes.length) {
      return { ok: false, reason: "The board is empty, so there is nothing to lay out." };
    }
    const before = this.board.toData();
    this.board.direction = direction === "TB" ? "TB" : "LR";
    Layout.apply(this.board);
    this.commit(before);
    this.render();
    return { ok: true, version: this.version, direction: this.board.direction };
  }

  /**
   * Replace the design review notes pinned to the board.
   */
  setReviewNotes(notes) {
    const before = this.board.toData();
    const result = this.board.setNotes(notes);
    if (!result.ok) {
      return result;
    }
    this.commit(before);
    this.render();
    return { ok: true, version: this.version, notes: this.board.notes.length };
  }

  /**
   * Check the board against the fixed design rules. Changes nothing.
   */
  runDesignChecks() {
    if (!this.board.nodes.length) {
      return { ok: false, reason: "The board is empty, so there is nothing to check." };
    }
    return { ok: true, version: this.version, findings: DesignChecks.run(this.board) };
  }

  /**
   * The Quick check button: run the fixed rules and pin what they find.
   */
  quickCheck() {
    const checked = this.runDesignChecks();
    if (!checked.ok) {
      return checked;
    }
    if (!checked.findings.length) {
      return { ok: true, message: "Quick check found nothing. It only knows common patterns, so ask the agents for a full review." };
    }
    const pinned = this.setReviewNotes(checked.findings.map(({ rule, ...note }) => note));
    return pinned.ok ? { ok: true, message: `Quick check pinned ${pinned.notes} ${pinned.notes === 1 ? "note" : "notes"}. Undo removes them.` } : pinned;
  }

  /**
   * A share link for the board as it is now. Changes nothing.
   */
  async getShareLink() {
    if (!this.board.nodes.length) {
      return { ok: false, reason: "The board is empty. Draw something first." };
    }
    const link = await Share.link(this.board.toData(), App.pageUrl());
    if (!link.ok) {
      return link;
    }
    return { ok: true, share_url: link.url, mermaid: this.board.toMermaid() };
  }

  /**
   * Make a share link for a diagram without touching the board.
   */
  renderDiagram(args) {
    return DiagramService.render(args, App.pageUrl());
  }

  /**
   * The read-only check of newBoard: what it would discard.
   */
  checkNewBoard(args) {
    if (args.expectedVersion !== this.version) {
      return { ok: false, reason: `The board changed since you read it (version ${this.version}, not ${args.expectedVersion}). Read it again first.` };
    }
    return {
      ok: true,
      discards: { title: this.board.title, nodes: this.board.nodes.length, edges: this.board.edges.length, undo_steps: this.undoStack.length },
    };
  }

  /**
   * Clear the board and its undo history. This cannot be undone.
   */
  newBoard(args) {
    const check = this.checkNewBoard(args);
    if (!check.ok) {
      return check;
    }
    this.board = new Board();
    if (args.title) {
      this.board.title = String(args.title).trim().slice(0, 80) || this.board.title;
    }
    this.undoStack = [];
    this.redoStack = [];
    this.selected = null;
    this.version += 1;
    App.clearHash();
    this.render();
    return { ok: true, version: this.version, discarded: check.discards };
  }

  undo() {
    if (!this.undoStack.length) {
      return { ok: false, reason: "Nothing to undo." };
    }
    this.redoStack.push(this.board.toData());
    this.board.restore(this.undoStack.pop());
    this.version += 1;
    this.render();
    return { ok: true, version: this.version };
  }

  redo() {
    if (!this.redoStack.length) {
      return { ok: false, reason: "Nothing to redo." };
    }
    this.undoStack.push(this.board.toData());
    this.board.restore(this.redoStack.pop());
    this.version += 1;
    this.render();
    return { ok: true, version: this.version };
  }

  /**
   * Remember the state before a change, so Undo can bring it back.
   */
  commit(before, message = "") {
    this.undoStack.push(before);
    if (this.undoStack.length > App.HISTORY) {
      this.undoStack.shift();
    }
    this.redoStack = [];
    this.version += 1;
    App.clearHash();
    if (message) {
      this.say(message);
    }
  }

  static pageUrl() {
    const url = new URL(document.URL);
    url.hash = "";
    url.search = "";
    return url.href;
  }

  static clearHash() {
    if (location.hash.startsWith(Share.PREFIX)) {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  // ---------------------------------------------------------------- page

  async start() {
    this.svg = document.querySelector("#board-svg");
    this.status = document.querySelector("#board-status");
    this.titleInput = document.querySelector("#board-title");
    this.fillKindSelect(document.querySelector("#new-kind"));
    this.fillKindSelect(document.querySelector("#node-kind"));
    this.bindToolbar();
    this.bindCanvas();
    this.bindInspector();
    this.renderStarters();
    document.querySelector("#network-url").textContent = new URL("sketch_desk", App.pageUrl()).href;
    const shared = await Share.read(location.hash);
    if (shared) {
      const made = Board.fromData(shared);
      if (made.ok) {
        this.board = made.board;
        this.say(`Opened the shared diagram “${this.board.title}”.`);
      } else {
        this.say(`This share link could not be opened: ${made.reason}`);
      }
    } else {
      const draft = Draft.load();
      if (draft) {
        this.board = draft;
        this.say("Your board from before the reload is back.");
      }
    }
    window.addEventListener("resize", () => this.fitHeight());
    this.render();
  }

  fillKindSelect(select) {
    for (const id of KIND_IDS) {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = KINDS[id].label;
      select.append(option);
    }
    select.value = "service";
  }

  say(message) {
    this.status.textContent = message;
  }

  render() {
    Renderer.draw(this.svg, this.board, { selected: this.selected, connectFrom: this.connectFrom });
    this.fitHeight();
    if (document.activeElement !== this.titleInput) {
      this.titleInput.value = this.board.title;
    }
    document.querySelector("#board-title-live").textContent = `Diagram: ${this.board.title}, ${this.board.nodes.length} nodes and ${this.board.edges.length} arrows.`;
    document.querySelector("#board-version").textContent = `v${this.version}`;
    document.querySelector("#empty-state").hidden = this.board.nodes.length > 0;
    document.querySelector("#undo").disabled = !this.undoStack.length;
    document.querySelector("#redo").disabled = !this.redoStack.length;
    this.renderInspector();
    this.renderReview();
    this.renderPrompts();
    Draft.save(this.board);
  }

  /**
   * Size the canvas to the diagram's shape, so a wide diagram is not drawn tiny. Below
   * the smallest readable scale the canvas grows past its frame, which then scrolls.
   */
  fitHeight() {
    const box = this.svg.viewBox.baseVal;
    const frame = this.svg.parentElement.clientWidth || 800;
    const narrow = window.innerWidth <= 760;
    if (!this.board.nodes.length) {
      this.svg.style.width = "100%";
      this.svg.style.height = narrow ? "360px" : "520px";
      return;
    }
    const least = narrow ? 0.6 : 0.45;
    const width = Math.max(frame, Math.round(box.width * least));
    const ideal = Math.min(680, Math.max(narrow ? 260 : 360, (width * box.height) / box.width));
    this.svg.style.width = width > frame ? `${width}px` : "100%";
    this.svg.style.height = `${Math.round(Math.max(ideal, box.height * least))}px`;
  }

  renderStarters() {
    const box = document.querySelector("#starters");
    for (const starter of STARTERS) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = starter.title;
      button.addEventListener("click", () => {
        const result = this.applyBoardChanges({ title: starter.title, direction: window.innerWidth <= 760 ? "TB" : starter.direction, add_nodes: starter.nodes, add_edges: starter.edges });
        if (result.ok) {
          this.say(`Loaded the “${starter.title}” example. Undo removes it.`);
        }
      });
      box.append(button);
    }
  }

  /**
   * Example requests above the chat. They fit the board: drawing when it is empty,
   * changing and reviewing when it is not. A click fills the message box and sends nothing.
   */
  renderPrompts() {
    const box = document.querySelector("#prompts");
    const set = this.board.nodes.length ? "board" : "empty";
    if (box.dataset.set === set) {
      return;
    }
    box.dataset.set = set;
    box.replaceChildren(...PROMPTS[set].map((prompt) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = prompt.label;
      button.title = prompt.text;
      button.addEventListener("click", () => {
        const input = document.querySelector("#ns-input");
        if (!input) {
          this.say("The assistant is not ready yet. Try again in a moment.");
          return;
        }
        input.value = prompt.text;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.focus();
      });
      return button;
    }));
  }

  renderReview() {
    const list = document.querySelector("#review-list");
    list.replaceChildren();
    for (const [i, note] of this.board.notes.entries()) {
      const item = document.createElement("li");
      item.className = `note note-${note.severity}`;
      item.style.setProperty("--sev", SEVERITY_COLOR[note.severity]);
      const tag = document.createElement("span");
      tag.className = "note-tag";
      tag.textContent = `${i + 1} · ${note.severity}`;
      const text = document.createElement("span");
      const target = note.node ? this.board.node(note.node) : null;
      text.textContent = target ? `${target.label}: ${note.text}` : note.text;
      item.append(tag, text);
      if (target) {
        item.tabIndex = 0;
        item.addEventListener("click", () => this.select(target.id));
      }
      list.append(item);
    }
    document.querySelector("#review-empty").hidden = this.board.notes.length > 0;
  }

  renderInspector() {
    const form = document.querySelector("#inspector");
    const node = this.selected ? this.board.node(this.selected) : null;
    form.hidden = !node;
    if (node && !form.contains(document.activeElement)) {
      form.querySelector("#node-label").value = node.label;
      form.querySelector("#node-kind").value = node.kind;
      form.querySelector("#node-group").value = node.group || "";
    }
  }

  select(id) {
    this.selected = id;
    this.render();
  }

  bindToolbar() {
    const on = (id, handler) => document.querySelector(id).addEventListener("click", handler);
    on("#add-node", () => {
      const kind = document.querySelector("#new-kind").value;
      let n = this.board.nodes.length + 1;
      while (this.board.node(`${kind}_${n}`)) {
        n += 1;
      }
      const id = `${kind}_${n}`;
      const before = this.board.toData();
      const result = this.board.applyChanges({ add_nodes: [{ id, label: `New ${KINDS[kind].label.toLowerCase()}`, kind }], layout: false });
      if (!result.ok) {
        this.say(result.reason);
        return;
      }
      const b = Renderer.bounds({ nodes: this.board.nodes.filter((x) => x.id !== id) });
      this.board.moveNode(id, this.board.nodes.length > 1 ? b.x + b.w - 40 : 0, this.board.nodes.length > 1 ? b.y + 40 : 0);
      this.commit(before);
      this.select(id);
      document.querySelector("#node-label").focus();
      document.querySelector("#node-label").select();
    });
    on("#connect", () => this.setConnecting(!this.connecting));
    on("#layout-lr", () => this.report(this.autoLayout("LR")));
    on("#layout-tb", () => this.report(this.autoLayout("TB")));
    on("#undo", () => this.report(this.undo()));
    on("#redo", () => this.report(this.redo()));
    on("#quick-check", () => {
      const result = this.quickCheck();
      this.report(result, result.message);
    });
    on("#share", async () => {
      const link = await this.getShareLink();
      if (!link.ok) {
        this.say(link.reason);
        return;
      }
      history.replaceState(null, "", new URL(link.share_url).hash);
      const copied = await App.copy(link.share_url);
      this.say(copied
        ? "Share link copied. It holds the whole diagram, so it works without any account."
        : "The share link is now in the address bar: copy it from there. It holds the whole diagram.");
    });
    on("#copy-mermaid", async () => {
      const copied = await App.copy(this.board.toMermaid());
      this.say(copied
        ? "Mermaid text copied. Paste it into GitHub, Notion or any Mermaid editor."
        : "This browser did not allow copying. Ask the assistant for the Mermaid text instead.");
    });
    on("#export-svg", () => {
      const out = Renderer.exportSvg(this.board);
      App.download(new Blob([out.text], { type: "image/svg+xml" }), `${App.fileName(this.board.title)}.svg`);
    });
    on("#export-png", () => this.exportPng());
    on("#new-board", () => {
      const check = this.checkNewBoard({ expectedVersion: this.version });
      const d = check.discards;
      // The page's own button asks too: the board and its undo history go for good.
      if (d.nodes && !window.confirm(`Start a new board? “${d.title}” (${d.nodes} nodes, ${d.edges} arrows) and its undo history will be gone.`)) {
        return;
      }
      this.report(this.newBoard({ expectedVersion: this.version }), "New board started.");
    });
    this.titleInput.addEventListener("change", () => {
      const result = this.applyBoardChanges({ title: this.titleInput.value });
      if (!result.ok) {
        this.say(result.reason);
        this.titleInput.value = this.board.title;
      } else {
        this.say("Title saved.");
      }
    });
    document.addEventListener("keydown", (event) => {
      const typing = event.target.closest("input, textarea, select, [contenteditable]");
      if (typing) {
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        this.report(event.shiftKey ? this.redo() : this.undo());
      } else if ((event.key === "Delete" || event.key === "Backspace") && this.selected && event.target.closest("#board-panel")) {
        event.preventDefault();
        this.deleteSelected();
      } else if (event.key === "Escape") {
        this.setConnecting(false);
        this.select(null);
      }
    });
  }

  report(result, okMessage = "") {
    this.say(result.ok ? okMessage : result.reason);
  }

  setConnecting(on) {
    this.connecting = on;
    this.connectFrom = null;
    const button = document.querySelector("#connect");
    button.setAttribute("aria-pressed", String(on));
    this.say(on ? "Connect: click the node the arrow starts at, then the node it points to. Escape stops." : "");
    this.render();
  }

  deleteSelected() {
    const id = this.selected;
    const result = this.applyBoardChanges({ remove_nodes: [id], layout: false });
    this.say(result.ok ? "Node deleted. Undo brings it back." : result.reason);
  }

  bindInspector() {
    const form = document.querySelector("#inspector");
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const group = form.querySelector("#node-group").value.trim();
      const result = this.applyBoardChanges({
        update_nodes: [{ id: this.selected, label: form.querySelector("#node-label").value, kind: form.querySelector("#node-kind").value, group }],
        layout: false,
      });
      this.say(result.ok ? "Node saved." : result.reason);
    });
    document.querySelector("#node-delete").addEventListener("click", () => this.deleteSelected());
  }

  /**
   * The board position under a pointer event.
   */
  point(event) {
    const matrix = this.svg.getScreenCTM().inverse();
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    return { x: p.x, y: p.y };
  }

  bindCanvas() {
    this.svg.addEventListener("pointerdown", (event) => {
      const target = event.target.closest("[data-node]");
      if (!target) {
        if (!this.connecting) {
          this.select(null);
        }
        return;
      }
      const id = target.getAttribute("data-node");
      if (this.connecting) {
        this.connectClick(id);
        return;
      }
      const node = this.board.node(id);
      const p = this.point(event);
      // Keep the view still while dragging: the viewBox refits on drop.
      this.drag = { id, dx: p.x - node.x, dy: p.y - node.y, before: this.board.toData(), moved: false, viewBox: this.svg.getAttribute("viewBox") };
      this.svg.setPointerCapture(event.pointerId);
      this.selected = id;
      this.renderInspector();
    });
    this.svg.addEventListener("pointermove", (event) => {
      if (!this.drag) {
        return;
      }
      const p = this.point(event);
      this.board.moveNode(this.drag.id, Math.round((p.x - this.drag.dx) / 10) * 10, Math.round((p.y - this.drag.dy) / 10) * 10);
      this.drag.moved = true;
      Renderer.draw(this.svg, this.board, { selected: this.selected });
      this.svg.setAttribute("viewBox", this.drag.viewBox);
    });
    const end = () => {
      if (!this.drag) {
        return;
      }
      if (this.drag.moved) {
        this.commit(this.drag.before);
      }
      this.drag = null;
      this.render();
    };
    this.svg.addEventListener("pointerup", end);
    this.svg.addEventListener("pointercancel", end);
    this.svg.addEventListener("keydown", (event) => {
      const target = event.target.closest("[data-node]");
      if (target && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        const id = target.getAttribute("data-node");
        if (this.connecting) {
          this.connectClick(id);
        } else {
          this.select(id);
        }
      }
    });
  }

  connectClick(id) {
    if (!this.connectFrom) {
      this.connectFrom = id;
      this.say(`From “${this.board.node(id).label}”: now click the node the arrow points to.`);
      this.render();
      return;
    }
    const from = this.connectFrom;
    this.connectFrom = null;
    const result = this.applyBoardChanges({ add_edges: [{ from, to: id }], layout: false });
    this.say(result.ok ? "Arrow added. Click another node to start the next arrow, or press Escape." : result.reason);
    this.render();
  }

  async exportPng() {
    const out = Renderer.exportSvg(this.board);
    const image = new Image();
    const url = URL.createObjectURL(new Blob([out.text], { type: "image/svg+xml" }));
    try {
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
        image.src = url;
      });
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(out.width * scale);
      canvas.height = Math.round(out.height * scale);
      const context = canvas.getContext("2d");
      context.scale(scale, scale);
      context.drawImage(image, 0, 0, out.width, out.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      App.download(blob, `${App.fileName(this.board.title)}.png`);
    } catch (error) {
      this.say("The PNG could not be made in this browser. Try SVG instead.");
      console.error(error);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  static fileName(title) {
    return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "diagram";
  }

  static download(blob, name) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  /**
   * Copy text, giving up after 1.5 s when the browser never answers.
   *
   * :return: A promise of true when the text was copied.
   */
  static async copy(text) {
    try {
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 1500));
      await Promise.race([navigator.clipboard.writeText(text), timeout]);
      return true;
    } catch {
      return false;
    }
  }
}

void NODE_W;
void NODE_H;

// Start only on the page. The action bridge imports the board modules in a frame with no
// page, and the Node tests import this file without a DOM.
if (typeof document !== "undefined" && document.querySelector("#board-svg")) {
  App.page = new App();
  await App.page.start();
}
