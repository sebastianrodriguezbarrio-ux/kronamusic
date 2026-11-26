import { describe, expect, it } from "vitest";
import { juezBoard, withJuezBonus } from "./juez";
import type { SharedMessage } from "./social";

let t = 0;
const ev = (from: string, action: string, songId: string, text = ""): SharedMessage => ({
  id: `m${++t}`, kind: "arena", arena: { action: action as never, songId }, from, to: "", text, time: "", createdAt: t,
});

describe("Juez por juez", () => {
  const base = [ev("a", "juez-entry", "sa"), ev("b", "juez-entry", "sb")];
  it("a like gives the track 1 heart and the liker 2", () => {
    const b = juezBoard([...base, ev("b", "juez-like", "sa")]);
    expect(b.hearts).toEqual({ a: 1, b: 2 });
  });
  it("only one like per person per track and never your own", () => {
    const b = juezBoard([...base, ev("b", "juez-like", "sa"), ev("b", "juez-like", "sa"), ev("a", "juez-like", "sa")]);
    expect(b.likes["sa"]).toEqual(["b"]);
    expect(b.hearts).toEqual({ a: 1, b: 2 });
  });
  it("comment only after liking, gives the commenter 2 hearts once", () => {
    const b = juezBoard([...base, ev("b", "juez-comment", "sa", "antes"), ev("b", "juez-like", "sa"), ev("b", "juez-comment", "sa", "fuego"), ev("b", "juez-comment", "sa", "otra")]);
    expect(b.comments["sa"]?.map((c) => c.text)).toEqual(["fuego"]);
    expect(b.hearts).toEqual({ a: 1, b: 4 });
  });
  it("injecting spends hearts onto your own track and never more than you have", () => {
    const b = juezBoard([...base, ev("b", "juez-like", "sa"), ev("b", "juez-inject", "sx", "5"), ev("b", "juez-inject", "sx", "2")]);
    expect(b.hearts["b"]).toBe(0);
    expect(b.injected).toEqual({ sx: 2 });
  });
  it("Juez likes and injected hearts add to track likes and Juez likes add plays", () => {
    const b = juezBoard([...base, ev("b", "juez-like", "sa"), ev("a", "juez-inject", "sa", "1")]);
    expect(withJuezBonus({ likes: 3, plays: 10 }, b, "sa")).toEqual({ likes: 5, plays: 11 });
  });
});
