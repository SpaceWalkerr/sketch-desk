# Demo video script: Sketch Desk (target 1:50, hard limit under 2:00)

Rules: under 2 minutes, show the project running in a browser, **Suraj's own voice** (no AI voice), public on YouTube,
no copyrighted music or third-party logos.

Setup before recording:
- The deployed site in a clean Chrome window at 1440×900, zoomed to 100%, with bookmarks and extensions hidden.
- A key already saved in ⚙ AI model settings (Claude Sonnet, or Otari), so no key is shown on screen. Check that the
  settings panel is collapsed.
- A second tab ready on Design Drill (https://design-drill-one.vercel.app/) for shot 6, with a key saved there too and a
  short answer already in the notes box. A reload keeps the notes.
- Do one dry run of every prompt first. Use the takes where the model answers quickly, and cut the waiting in editing.

| # | Time | On screen | Voice-over (say it in your own words) |
| --- | --- | --- | --- |
| 1 | 0:00–0:12 | Landing page, hero, empty board | "Every system design discussion ends at a whiteboard, and AI only gives you a wall of text. Sketch Desk is an open agentic website where AI agents draw on a real whiteboard." |
| 2 | 0:12–0:35 | Type: *"Draw a URL shortener: users, a web app, a load balancer, an API, Redis and Postgres."* The board fills in | "The agents run right here in my browser, on the model and key I choose. They draw with the same functions as the toolbar, so this is a real diagram, not a picture." |
| 3 | 0:35–0:50 | Drag a node. Then type: *"Add Kafka between the API and a new analytics worker, and group the backend."* | "I can edit it myself, and the agent reads the live board before every change, so it keeps my edits." |
| 4 | 0:50–1:10 | Type: *"Review this for single points of failure."* Badges appear, then scroll to the review list | "A second agent, the design reviewer, reads the board like a senior engineer and pins its findings to the exact boxes." |
| 5 | 1:10–1:25 | Type *"Give me a share link"*, open it in a new tab. Then click New board and show the confirmation dialog | "Share links carry the whole diagram, with no server. Anything permanent, like clearing the board, asks me first." |
| 6 | 1:25–1:42 | Design Drill: click *Draw my answer with Sketch Desk*, press Send. The consent card names Sketch Desk. Allow, and the diagram appears under the answer | "And any other agentic website can call Sketch Desk. After I approve it, Sketch Desk's agents run in my browser, and my answer comes back as a diagram." |
| 7 | 1:42–1:50 | `agent-manifest.json` in a tab, then the page | "It's a standard open agentic website: a public manifest, a data-only agent network and a browser runtime. Sketch Desk: diagrams any agent can draw." |

If shot 6 isn't possible, give its time to shots 2 and 4, and say instead over the "For agent builders" section:
"Other agentic sites can add this one URL to their tools and draw diagrams for their own visitors."

Editing: speed up model waits to 2×, add captions for the typed prompts, and end on the logo and URL. Keep it 1:55 or
less.
