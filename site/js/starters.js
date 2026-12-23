// Example requests above the chat, for an empty board and for one with a diagram.
export const PROMPTS = {
  empty: [
    { label: "Draw a URL shortener", text: "Draw a URL shortener: users, a web app, a load balancer, an API, Redis and Postgres." },
    { label: "Draw a chat app", text: "Draw a chat app for 1 million users: mobile clients, a WebSocket gateway, a message service, Kafka, Cassandra and push notifications." },
    { label: "Draw my project", text: "Help me draw my project. Ask me what it does and what it is built with, then draw it." },
  ],
  board: [
    { label: "Review for failures", text: "Review this design for single points of failure and pin the notes to the board." },
    { label: "Scale it 10x", text: "What breaks first at 10 times the traffic? Suggest the change, then ask me before you draw it." },
    { label: "Explain it", text: "Explain this design step by step, following one request from the user to the data." },
    { label: "Share link", text: "Give me a share link and the Mermaid text for this diagram." },
  ],
};

// Example boards the empty state offers. They load through the same applyBoardChanges as
// everything else, so Undo removes them.
export const STARTERS = [
  {
    title: "URL shortener",
    direction: "LR",
    nodes: [
      { id: "user", label: "User", kind: "user" },
      { id: "web", label: "Web app", kind: "client" },
      { id: "lb", label: "Load balancer", kind: "gateway" },
      { id: "api", label: "Shortener API", kind: "service", group: "Backend" },
      { id: "redis", label: "Redis (hot links)", kind: "cache", group: "Backend" },
      { id: "db", label: "Postgres (links)", kind: "database", group: "Backend" },
      { id: "events", label: "Click events", kind: "queue", group: "Analytics" },
      { id: "stats", label: "Stats worker", kind: "worker", group: "Analytics" },
      { id: "statsdb", label: "Stats DB", kind: "database", group: "Analytics" },
    ],
    edges: [
      { from: "user", to: "web" },
      { from: "web", to: "lb", label: "HTTPS" },
      { from: "lb", to: "api" },
      { from: "api", to: "redis", label: "lookup" },
      { from: "api", to: "db", label: "miss" },
      { from: "api", to: "events", label: "publish", style: "dashed" },
      { from: "events", to: "stats" },
      { from: "stats", to: "statsdb", label: "aggregate" },
    ],
  },
  {
    title: "RAG chatbot",
    direction: "LR",
    nodes: [
      { id: "student", label: "Student", kind: "user" },
      { id: "chat", label: "Chat UI", kind: "client" },
      { id: "api", label: "Chat API", kind: "service" },
      { id: "retriever", label: "Retriever", kind: "service", group: "RAG" },
      { id: "vectors", label: "Vector store", kind: "database", group: "RAG" },
      { id: "llm", label: "LLM provider", kind: "external" },
      { id: "ingest", label: "Ingest worker", kind: "worker", group: "Ingestion" },
      { id: "docs", label: "PDF bucket", kind: "storage", group: "Ingestion" },
    ],
    edges: [
      { from: "student", to: "chat" },
      { from: "chat", to: "api", label: "question" },
      { from: "api", to: "retriever" },
      { from: "retriever", to: "vectors", label: "top-k" },
      { from: "api", to: "llm", label: "prompt + context" },
      { from: "docs", to: "ingest" },
      { from: "ingest", to: "vectors", label: "embeddings" },
    ],
  },
  {
    title: "Food delivery checkout",
    direction: "TB",
    nodes: [
      { id: "app", label: "Mobile app", kind: "client" },
      { id: "gw", label: "API gateway", kind: "gateway" },
      { id: "orders", label: "Order service", kind: "service" },
      { id: "pay", label: "Payment gateway", kind: "external" },
      { id: "ordersdb", label: "Orders DB", kind: "database" },
      { id: "bus", label: "Order events", kind: "queue" },
      { id: "notify", label: "Notification worker", kind: "worker" },
      { id: "rider", label: "Rider matching", kind: "service" },
    ],
    edges: [
      { from: "app", to: "gw" },
      { from: "gw", to: "orders", label: "place order" },
      { from: "orders", to: "pay", label: "charge" },
      { from: "orders", to: "ordersdb" },
      { from: "orders", to: "bus", label: "order.placed", style: "dashed" },
      { from: "bus", to: "notify" },
      { from: "bus", to: "rider" },
    ],
  },
];
