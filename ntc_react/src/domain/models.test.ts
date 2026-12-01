// @vitest-environment node
import { describe, expect, it } from "vitest";
import { applyNoteSort, noteSorts, sortNotes } from "./models";
import type { Note } from "./models";

function note(id: string, over: Partial<Note> = {}): Note {
  return {
    id,
    userId: "u",
    title: id,
    content: "",
    documentJson: null,
    documentSchemaVersion: 1,
    iconEmoji: null,
    version: "1",
    isPinned: false,
    pinnedAt: null,
    backgroundColor: null,
    sortOrder: 0,
    tags: [],
    reminders: [],
    createdTime: "2026-01-01T00:00:00Z",
    lastUpdatedTime: "2026-01-01T00:00:00Z",
    deletedTime: null,
    ...over,
  };
}

describe("applyNoteSort", () => {
  it("keeps the input order untouched for manual sorting", () => {
    const notes = [note("b"), note("a")];
    expect(applyNoteSort(notes, "manual")).toBe(notes);
  });

  it("sorts by most recently updated", () => {
    const a = note("a", { lastUpdatedTime: "2026-02-01T00:00:00Z" });
    const b = note("b", { lastUpdatedTime: "2026-03-01T00:00:00Z" });
    expect(applyNoteSort([a, b], "updated").map((n) => n.id)).toEqual(["b", "a"]);
  });

  it("sorts by most recently created", () => {
    const a = note("a", { createdTime: "2026-03-01T00:00:00Z" });
    const b = note("b", { createdTime: "2026-01-01T00:00:00Z" });
    expect(applyNoteSort([a, b], "created").map((n) => n.id)).toEqual(["a", "b"]);
  });

  it("sorts titles case-insensitively and ignores empty titles", () => {
    const a = note("a", { title: "apple" });
    const b = note("b", { title: "Banana" });
    const c = note("c", { title: "   " });
    const sorted = applyNoteSort([c, a, b], "title");
    // Empty titles sort first (localeCompare of "" < "apple").
    expect(sorted.map((n) => n.id)).toEqual(["c", "a", "b"]);
  });

  it("does not mutate the input array", () => {
    const notes = [note("b"), note("a")];
    const original = [...notes];
    applyNoteSort(notes, "title");
    expect(notes).toEqual(original);
  });

  it("exposes manual plus three field sorts", () => {
    expect(noteSorts).toEqual(["manual", "updated", "created", "title"]);
  });
});

it("manual sortNotes still orders pinned first, then by sortOrder", () => {
  const pinned = note("p", { isPinned: true, sortOrder: 1 });
  const loose = note("l", { sortOrder: 0 });
  expect(sortNotes([loose, pinned]).map((n) => n.id)).toEqual(["p", "l"]);
});
