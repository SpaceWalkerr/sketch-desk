// Design Drill's rules, with no DOM: the practice questions, the visitor's notes per
// question, and the diagram link pinned to each question. The page (app.js), the site
// actions and the Node tests all use this one class.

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
   * #b= fragment that decodes to a diagram, so a link the model copied wrongly is refused.
   *
   * :param url: The link.
   * :return: A promise of {ok: true, nodes, edges, title} or {ok: false, reason, field}.
   */
  static async checkLink(url) {
    const value = String(url ?? "").trim();
    if (!value.startsWith(LINK_PREFIX)) {
      return { ok: false, reason: `Only Sketch Desk diagram links can be pinned: they start with ${LINK_PREFIX}`, field: "url" };
    }
    if (value.length > LIMITS.link) {
      return { ok: false, reason: "That link is too long to be a Sketch Desk diagram link.", field: "url" };
    }
    try {
      const bytes = await Drill.inflate(Drill.unbase64url(value.slice(LINK_PREFIX.length)));
      const packed = JSON.parse(new TextDecoder().decode(bytes));
      if (packed.v !== 1 || !Array.isArray(packed.n) || !Array.isArray(packed.e) || packed.n.length === 0) {
        throw new Error("not a diagram");
      }
      return { ok: true, title: String(packed.t || "Diagram"), nodes: packed.n.length, edges: packed.e.length, labels: packed.n.map((n) => String(n[1])) };
    } catch {
      return { ok: false, reason: "That link does not open a diagram: it was probably copied with a change. Copy the share link from Sketch Desk's answer exactly, character for character.", field: "url" };
    }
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
    const diagram = {
      url: String(url).trim(),
      title: check.title.slice(0, LIMITS.title),
      nodes: check.nodes,
      edges: check.edges,
      labels: check.labels,
    };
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

  static async inflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  static unbase64url(text) {
    if (!/^[A-Za-z0-9_-]+$/.test(text)) {
      throw new Error("not base64url");
    }
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(binary, (c) => c.charCodeAt(0));
  }
}
