// Keeps the board through a page reload. The draft lives in this tab's sessionStorage: it
// never leaves the browser, and closing the tab removes it. The undo history is not kept.
import { Board } from "./board.js";

export class Draft {
  static KEY = "sketch-desk-draft";

  static save(board, storage = globalThis.sessionStorage) {
    try {
      if (board.nodes.length) {
        storage.setItem(Draft.KEY, JSON.stringify(board.toData()));
      } else {
        storage.removeItem(Draft.KEY);
      }
    } catch {
      // Storage can be full or blocked. The board still works, without the draft.
    }
  }

  /**
   * :return: The saved Board, checked like a share link, or null.
   */
  static load(storage = globalThis.sessionStorage) {
    try {
      const data = JSON.parse(storage.getItem(Draft.KEY));
      const made = data ? Board.fromData(data) : null;
      if (!made?.ok || !made.board.nodes.length) {
        return null;
      }
      if (Array.isArray(data.notes)) {
        made.board.setNotes(data.notes);
      }
      return made.board;
    } catch {
      return null;
    }
  }
}
