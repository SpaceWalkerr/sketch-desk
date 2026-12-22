// Share links: the whole diagram is packed into the link's #fragment, so nothing is
// stored on a server and the fragment never reaches one.

export class Share {
  static PREFIX = "#b=";
  static MAX_LINK = 12000;

  /**
   * Pack board data into a share link on this site.
   *
   * :param data: {title, direction, nodes, edges} from Board.toData().
   * :param base: The address of Sketch Desk's page.
   * :return: A promise of {ok: true, url} or {ok: false, reason}.
   */
  static async link(data, base) {
    const packed = {
      v: 1,
      t: data.title,
      d: data.direction,
      n: data.nodes.map((n) => [n.id, n.label, n.kind, n.group || "", n.x, n.y]),
      e: data.edges.map((e) => [e.from, e.to, e.label || "", e.style === "dashed" ? 1 : 0]),
    };
    const bytes = await Share.deflate(new TextEncoder().encode(JSON.stringify(packed)));
    const url = new URL(base);
    url.hash = "";
    const link = `${url.href}${Share.PREFIX}${Share.base64url(bytes)}`;
    if (link.length > Share.MAX_LINK) {
      return { ok: false, reason: "This diagram is too big for a share link. Export it as SVG or PNG instead." };
    }
    return { ok: true, url: link };
  }

  /**
   * Read board data from a link's fragment.
   *
   * :param hash: location.hash.
   * :return: A promise of the board data, or null when the fragment holds none.
   */
  static async read(hash) {
    if (!hash || !hash.startsWith(Share.PREFIX)) {
      return null;
    }
    try {
      const bytes = await Share.inflate(Share.unbase64url(hash.slice(Share.PREFIX.length)));
      const packed = JSON.parse(new TextDecoder().decode(bytes));
      if (packed.v !== 1 || !Array.isArray(packed.n) || !Array.isArray(packed.e)) {
        return null;
      }
      return {
        title: packed.t,
        direction: packed.d,
        nodes: packed.n.map(([id, label, kind, group, x, y]) => ({ id, label, kind, group: group || undefined, x, y })),
        edges: packed.e.map(([from, to, label, dashed]) => ({ from, to, label: label || undefined, style: dashed ? "dashed" : "solid" })),
      };
    } catch {
      return null;
    }
  }

  static async deflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  static async inflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  static base64url(bytes) {
    let binary = "";
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  static unbase64url(text) {
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(binary, (c) => c.charCodeAt(0));
  }
}
