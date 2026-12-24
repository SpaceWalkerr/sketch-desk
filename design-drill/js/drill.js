// Design Drill's rules, with no DOM: the practice questions, the visitor's notes per
// question, and the diagram link pinned to each question. The page (app.js), the site
// actions and the Node tests all use this one class.

// Copies of Sketch Desk's own modules (npm run copy:sketch), so a link is decoded and
// checked here by the same rules as on Sketch Desk.
import { Board } from "./sketch-desk/board.js";
import { Share } from "./sketch-desk/share.js";

/**
 * The only site whose diagram links the page pins: Sketch Desk's page, with the whole
 * diagram in the link's #b= fragment.
 */
export const SKETCH_DESK = "https://sketch-desk.vercel.app/";
export const LINK_PREFIX = `${SKETCH_DESK}#b=`;
export const LIMITS = { notes: 4000, link: 12000, title: 80 };

/**
 * The practice questions. Each checklist is what an interviewer usually expects to see
 * on the whiteboard. The coach compares the visitor's notes and diagram with it.
 */
export const QUESTIONS = [
  {
    id: "url-shortener",
    title: "Design a URL shortener",
    level: "Warm-up",
    prompt: "Users paste a long URL and get a short one. Anyone opening the short URL is redirected. Show click counts per link.",
    scale: "100 M new links a month, 10 B redirects a month (about 100:1 reads to writes).",
    checklist: [
      "A load balancer in front of stateless API servers",
      "Short-code generation that cannot collide (counter + base62, or pre-generated keys)",
      "A cache for hot redirects in front of the database",
      "A durable key-value or SQL store for code → URL",
      "Click counting off the redirect path (a queue and a worker)",
    ],
  },
  {
    id: "rate-limiter",
    title: "Design a rate limiter",
    level: "Warm-up",
    prompt: "Limit each API key to N requests per minute across a fleet of API servers, and tell callers when they are limited.",
    scale: "50 API servers, 1 M requests a minute, limits checked in under 5 ms.",
    checklist: [
      "Where the limiter sits (gateway or middleware)",
      "A shared fast counter store such as Redis",
      "An algorithm: token bucket, sliding window or fixed window, and why",
      "What happens when the counter store is down (fail open or closed)",
      "A config service for per-key limits",
    ],
  },
  {
    id: "chat-app",
    title: "Design a chat app",
    level: "Core",
    prompt: "One-to-one and group chat with online status, delivery receipts and message history on every device.",
    scale: "50 M daily users, groups up to 500 people.",
    checklist: [
      "Persistent connections (WebSocket) through a gateway",
      "A chat service that routes messages to the right connection server",
      "A message store built for append and range reads by conversation",
      "A presence service with heartbeats",
      "Push notifications for offline users through a queue",
    ],
  },
  {
    id: "news-feed",
    title: "Design a news feed",
    level: "Core",
    prompt: "Users follow others and see a ranked feed of their posts with images.",
    scale: "300 M users, some with 10 M followers.",
    checklist: [
      "A post service and a post store",
      "Fan-out on write for most users and fan-out on read for celebrities",
      "A feed cache per user",
      "Object storage and a CDN for images",
      "A ranking step, and a queue feeding the fan-out workers",
    ],
  },
  {
    id: "ride-sharing",
    title: "Design a ride-sharing backend",
    level: "Core",
    prompt: "Riders request a ride; nearby drivers are matched, the trip is tracked live and paid for at the end.",
    scale: "1 M active drivers sending location every 4 seconds.",
    checklist: [
      "A location service with a geospatial index (geohash or quadtree)",
      "A matching service",
      "A trip service with its own store and clear trip states",
      "A payment service calling an external payment provider",
      "A queue for location updates and trip events",
    ],
  },
  {
    id: "notifications",
    title: "Design a notification service",
    level: "Core",
    prompt: "Other teams send notifications by email, SMS and push. Users set preferences; nothing is sent twice.",
    scale: "100 M notifications a day, bursts of 10× during sales.",
    checklist: [
      "An API that accepts requests and returns at once",
      "A queue per channel, with workers that retry",
      "A preferences store and a templates store",
      "Idempotency keys so retries do not send twice",
      "External providers for email, SMS and push",
    ],
  },
  {
    id: "file-sync",
    title: "Design a file sync service",
    level: "Hard",
    prompt: "Users keep a folder in sync across laptops and phones, share folders and get old versions back.",
    scale: "500 M users, files up to 10 GB.",
    checklist: [
      "Chunking files and storing chunks in object storage",
      "A metadata service and database for files, versions and chunks",
      "A sync or notification service that tells other devices about changes",
      "Upload and download through signed URLs, not the app servers",
      "Conflict handling when two devices edit the same file",
    ],
  },
  {
    id: "video-streaming",
    title: "Design a video streaming site",
    level: "Hard",
    prompt: "Creators upload videos; viewers watch them at the right quality for their connection.",
    scale: "500 hours of video uploaded a minute, 1 B views a day.",
    checklist: [
      "Upload to object storage, then a transcoding pipeline through a queue",
      "Several renditions and adaptive bitrate streaming",
      "A CDN in front of the video segments",
      "A metadata service and database for videos",
      "View counting off the playback path",
    ],
  },
];

export const QUESTION_IDS = QUESTIONS.map((q) => q.id);

export class Drill {
  constructor() {
    this.current = QUESTIONS[0].id;
    this.notes = {};
    this.diagrams = {};
    this.version = 0;
  }

  /**
   * One question by id.
   *
   * :param id: A question id.
   * :return: The question, or undefined.
   */
  static question(id) {
    return QUESTIONS.find((q) => q.id === id);
  }

  /**
   * Everything the coach reads: the open question in full, the visitor's notes and the
   * pinned diagram for it, and the list of other questions.
   */
  describe() {
    const q = Drill.question(this.current);
    return {
      ok: true,
      version: this.version,
      question: { ...q },
      notes: this.notes[this.current] || "",
      diagram: this.latest(this.current),
      earlier_diagrams: Math.max(0, (this.diagrams[this.current] || []).length - 1),
      questions: QUESTIONS.map((x) => ({ id: x.id, title: x.title, level: x.level, has_diagram: Boolean(this.latest(x.id)) })),
    };
  }

  /**
   * The newest diagram pinned to a question, or null.
   */
  latest(id) {
    const list = this.diagrams[id] || [];
    return list.length ? list[list.length - 1] : null;
  }

  /**
   * Every diagram pinned to a question, newest first.
   */
  history(id) {
    return [...(this.diagrams[id] || [])].reverse();
  }

  /**
   * Open another question. Notes and diagrams stay with their own question.
   */
  pick(id) {
    if (!Drill.question(id)) {
      return { ok: false, reason: `There is no question "${id}". Pick one of: ${QUESTION_IDS.join(", ")}.`, field: "id" };
    }
    this.current = id;
    this.version += 1;
    return { ok: true, version: this.version, question: Drill.question(id).title };
  }

  /**
   * Keep the visitor's notes for the open question.
   */
  setNotes(text) {
    const value = String(text ?? "");
    if (value.length > LIMITS.notes) {
      return { ok: false, reason: `Notes can be at most ${LIMITS.notes} characters.`, field: "notes" };
    }
    this.notes[this.current] = value;
    this.version += 1;
    return { ok: true, version: this.version };
  }

  /**
   * Check that a link opens a diagram on Sketch Desk. It must be Sketch Desk's page with a
   * #b= fragment that decodes to a diagram and passes the board's own rules, so a link the
   * model copied wrongly is refused.
   *
   * :param url: The link.
   * :return: A promise of {ok: true, board, nodes, edges, title, labels} or {ok: false,
   *   reason, field}.
   */
  static async checkLink(url) {
    const value = String(url ?? "").trim();
    if (!value.startsWith(LINK_PREFIX)) {
      return { ok: false, reason: `Only Sketch Desk diagram links can be pinned: they start with ${LINK_PREFIX}`, field: "url" };
    }
    if (value.length > LIMITS.link) {
      return { ok: false, reason: "That link is too long to be a Sketch Desk diagram link.", field: "url" };
    }
    const fragment = value.slice(LINK_PREFIX.length);
    const data = /^[A-Za-z0-9_-]+$/.test(fragment) ? await Share.read(Share.PREFIX + fragment) : null;
    const made = data ? Board.fromData(data) : null;
    if (!made?.ok || !made.board.nodes.length) {
      return { ok: false, reason: "That link does not open a diagram: it was probably copied with a change. Copy the share link from Sketch Desk's answer exactly, character for character.", field: "url" };
    }
    const board = made.board;
    return { ok: true, board, title: board.title, nodes: board.nodes.length, edges: board.edges.length, labels: board.nodes.map((n) => n.label) };
  }

  /**
   * Pin a Sketch Desk diagram link to the open question, after checking it. Earlier
   * diagrams stay listed under it, so pinning loses nothing.
   *
   * :param url: The share link from Sketch Desk.
   * :return: A promise of {ok, version, diagram} or {ok: false, reason}.
   */
  async pinDiagram(url) {
    const check = await Drill.checkLink(url);
    if (!check.ok) {
      return check;
    }
    const diagram = Drill.entry(url, check);
    const list = this.diagrams[this.current] || [];
    if (list.some((d) => d.url === diagram.url)) {
      return { ok: true, version: this.version, diagram: { title: diagram.title, nodes: diagram.nodes, edges: diagram.edges }, already_pinned: true };
    }
    this.diagrams[this.current] = [...list, diagram];
    this.version += 1;
    return { ok: true, version: this.version, diagram: { title: diagram.title, nodes: diagram.nodes, edges: diagram.edges }, earlier_diagrams: list.length };
  }

  /**
   * Remove one pinned diagram from the open question (the page's own button).
   */
  unpinDiagram(url) {
    const list = this.diagrams[this.current] || [];
    this.diagrams[this.current] = list.filter((d) => d.url !== url);
    this.version += 1;
    return { ok: true, version: this.version };
  }

  /**
   * What the page and the coach keep about one checked link.
   */
  static entry(url, check) {
    return {
      url: String(url).trim(),
      title: check.title.slice(0, LIMITS.title),
      nodes: check.nodes,
      edges: check.edges,
      labels: check.labels,
    };
  }

  /**
   * The state a reload needs, as plain JSON data: diagrams are kept as their links only.
   */
  toDraft() {
    const diagrams = Object.entries(this.diagrams).map(([id, list]) => [id, list.map((d) => d.url)]);
    return { current: this.current, notes: { ...this.notes }, diagrams: Object.fromEntries(diagrams) };
  }

  /**
   * Bring back a draft made by toDraft(). Notes return at once. Each diagram link is
   * decoded and checked again first, like a new one.
   *
   * :param draft: The saved draft. Anything unknown or invalid in it is skipped.
   * :return: A promise that settles when the diagrams are back.
   */
  async restore(draft) {
    if (Drill.question(draft?.current)) {
      this.current = draft.current;
    }
    for (const id of QUESTION_IDS) {
      const text = draft?.notes?.[id];
      if (typeof text === "string" && text.length <= LIMITS.notes) {
        this.notes[id] = text;
      }
    }
    for (const id of QUESTION_IDS) {
      const urls = Array.isArray(draft?.diagrams?.[id]) ? draft.diagrams[id] : [];
      const checks = await Promise.all(urls.map((url) => Drill.checkLink(url)));
      const kept = urls.map((url, i) => (checks[i].ok ? Drill.entry(url, checks[i]) : null)).filter(Boolean);
      if (kept.length) {
        // A diagram pinned while these were being checked is newer, so it stays last.
        const added = (this.diagrams[id] || []).filter((d) => !kept.some((k) => k.url === d.url));
        this.diagrams[id] = [...kept, ...added];
      }
    }
  }
}
