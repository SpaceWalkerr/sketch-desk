// Design Drill's page. The question picker, the notes box, the pinned diagram and the
// coach's site actions (site-actions.js) all call the same App.page, so they share one
// state and one version counter.
import { Drill, QUESTIONS, SKETCH_DESK } from "./drill.js";
import { Renderer } from "./sketch-desk/render.js";

const DRAFT_KEY = "design-drill-draft";

export class App {
  static page = null;

  constructor() {
    this.drill = new Drill();
    this.saveTimer = null;
  }

  // ------------------------------------------------------------- operations

  getState() {
    return { ...this.drill.describe(), sketch_desk_page: SKETCH_DESK };
  }

  pickQuestion(id) {
    const result = this.drill.pick(id);
    if (result.ok) {
      this.saveDraft();
      this.render();
    }
    return result;
  }

  setNotes(text) {
    const result = this.drill.setNotes(text);
    if (result.ok) {
      this.saveDraft();
    }
    return result;
  }

  async pinDiagram(url) {
    const result = await this.drill.pinDiagram(url);
    if (result.ok) {
      this.saveDraft();
      this.renderDiagram();
      this.renderPicker();
      this.flash("Diagram pinned to this question.");
    }
    return result;
  }

  // ----------------------------------------------------------- the draft

  /**
   * Keep notes and diagrams through a reload, in this tab's sessionStorage. They never
   * leave the browser, and closing the tab removes them.
   */
  saveDraft() {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(this.drill.toDraft()));
    } catch {
      // Storage can be full or blocked. The page still works, without the draft.
    }
  }

  loadDraft() {
    let draft = null;
    try {
      draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY));
    } catch {
      // No readable draft: start fresh.
    }
    if (draft) {
      // restore() brings notes back at once, and diagrams after their links are checked.
      this.drill.restore(draft).then(() => {
        this.renderDiagram();
        this.renderPicker();
      });
    }
  }

  // ------------------------------------------------------------- the page

  mount() {
    this.el = {
      picker: document.querySelector("#questions"),
      level: document.querySelector("#q-level"),
      title: document.querySelector("#q-title"),
      prompt: document.querySelector("#q-prompt"),
      scale: document.querySelector("#q-scale"),
      checklist: document.querySelector("#q-checklist"),
      notes: document.querySelector("#notes"),
      diagram: document.querySelector("#diagram"),
      status: document.querySelector("#drill-status"),
    };
    this.el.notes.addEventListener("input", () => {
      const result = this.setNotes(this.el.notes.value);
      if (!result.ok) {
        this.flash(result.reason);
      }
    });
    document.querySelector("#reveal").addEventListener("click", () => {
      this.el.checklist.hidden = !this.el.checklist.hidden;
      document.querySelector("#reveal").textContent = this.el.checklist.hidden ? "Show what interviewers look for" : "Hide the checklist";
    });
    document.querySelectorAll("[data-ask]").forEach((button) => {
      button.addEventListener("click", () => this.ask(button.dataset.ask));
    });
    this.loadDraft();
    this.render();
  }

  /**
   * Put a suggested request in the chat box, for the visitor to send.
   */
  ask(text) {
    const input = document.querySelector("#ns-input");
    if (!input) {
      this.flash("The coach is still loading.");
      return;
    }
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
    document.querySelector("#coach").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  render() {
    this.renderPicker();
    const q = Drill.question(this.drill.current);
    this.el.level.textContent = q.level;
    this.el.title.textContent = q.title;
    this.el.prompt.textContent = q.prompt;
    this.el.scale.textContent = q.scale;
    this.el.checklist.replaceChildren(...q.checklist.map((item) => {
      const li = document.createElement("li");
      li.textContent = item;
      return li;
    }));
    this.el.checklist.hidden = true;
    document.querySelector("#reveal").textContent = "Show what interviewers look for";
    this.el.notes.value = this.drill.notes[q.id] || "";
    this.renderDiagram();
  }

  renderPicker() {
    this.el.picker.replaceChildren(...QUESTIONS.map((q) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "q-chip";
      button.setAttribute("aria-pressed", String(q.id === this.drill.current));
      button.textContent = q.title.replace(/^Design an? /, "");
      if (this.drill.latest(q.id)) {
        const dot = document.createElement("span");
        dot.className = "dot";
        dot.title = "Has a diagram";
        button.append(dot);
      }
      button.addEventListener("click", () => this.pickQuestion(q.id));
      return button;
    }));
  }

  renderDiagram() {
    const list = this.drill.history(this.drill.current);
    const box = this.el.diagram;
    box.replaceChildren();
    if (!list.length) {
      const p = document.createElement("p");
      p.className = "empty";
      p.innerHTML = "No diagram yet. Write your answer in the notes, then ask the coach: <em>“Draw my answer with Sketch Desk.”</em>";
      box.append(p);
      return;
    }
    list.forEach((d, index) => {
      const card = document.createElement("div");
      card.className = index === 0 ? "diagram-card latest" : "diagram-card";
      const title = document.createElement("strong");
      title.textContent = index === 0 ? d.title : `Earlier: ${d.title}`;
      const meta = document.createElement("span");
      meta.className = "meta";
      meta.textContent = `${d.nodes} boxes, ${d.edges} arrows · ${d.labels.slice(0, 6).join(", ")}${d.labels.length > 6 ? "…" : ""}`;
      const open = document.createElement("a");
      open.href = d.url;
      open.target = "_blank";
      open.rel = "noopener";
      open.className = "button";
      open.textContent = "Open on Sketch Desk ↗";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "link-button";
      remove.textContent = "Remove";
      remove.addEventListener("click", () => {
        this.drill.unpinDiagram(d.url);
        this.saveDraft();
        this.renderDiagram();
        this.renderPicker();
      });
      card.append(title, meta, open, remove);
      if (index === 0) {
        const picture = document.createElement("a");
        picture.className = "preview";
        picture.href = d.url;
        picture.target = "_blank";
        picture.rel = "noopener";
        picture.setAttribute("aria-label", `Open "${d.title}" on Sketch Desk`);
        card.append(picture);
        this.drawPreview(picture, d.url);
      }
      box.append(card);
    });
  }

  /**
   * Draw the diagram a link holds, from the link itself: nothing is fetched. The page's
   * styles get a readable width, so a phone scrolls it instead of shrinking it.
   */
  async drawPreview(box, url) {
    const check = await Drill.checkLink(url);
    if (!check.ok) {
      box.remove();
      return;
    }
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    Renderer.draw(svg, check.board, { exporting: true });
    const { w } = Renderer.bounds(check.board);
    svg.style.setProperty("--readable", `${Math.round(Math.min(w, 1400) * 0.6)}px`);
    box.append(svg);
  }

  flash(text) {
    this.el.status.textContent = text;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => { this.el.status.textContent = ""; }, 5000);
  }
}

App.page = new App();
if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.page.mount());
  } else {
    App.page.mount();
  }
}
