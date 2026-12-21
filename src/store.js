// In-memory note store. Small on purpose: the assignment is about deployment and observability.
const { randomUUID } = require("node:crypto");

function createStore() {
  const notes = new Map();
  return {
    list(query) {
      const all = [...notes.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (!query) return all;
      const q = query.toLowerCase();
      return all.filter((n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q));
    },
    get(id) {
      return notes.get(id) || null;
    },
    add({ title, content }) {
      const note = { id: randomUUID(), title, content, createdAt: new Date().toISOString() };
      notes.set(note.id, note);
      return note;
    },
    remove(id) {
      return notes.delete(id);
    },
    count() {
      return notes.size;
    },
  };
}

module.exports = { createStore };
