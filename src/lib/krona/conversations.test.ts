import { describe, expect, it } from "vitest";
import { commentCount, messageChat, sharedComments } from "./conversations";
import type { SharedMessage } from "./social";

const message: SharedMessage = {
  id: "m1",
  from: "a",
  to: "",
  text: "Hola clan",
  time: "12:00",
  createdAt: 1,
  kind: "clan",
  clanId: "clan1",
};
describe("Mensajes y comentarios compartidos", () => {
  it("el mismo mensaje llega al chat de ambos miembros del clan", () => {
    expect(messageChat(message, "a", "clan1")).toEqual({
      id: "clan-clan1",
      kind: "clan",
      clanId: "clan1",
    });
    expect(messageChat(message, "b", "clan1")).toEqual(messageChat(message, "a", "clan1"));
  });
  it("no entrega mensajes del clan después de salir ni a otro clan", () => {
    expect(messageChat(message, "b", null)).toBeNull();
    expect(messageChat(message, "b", "clan2")).toBeNull();
  });
  it("conserva el enrutamiento de mensajes directos antiguos", () => {
    const dm = { id: "dm1", from: "a", to: "b", text: "Hola", time: "12:00", createdAt: 1 };
    expect(messageChat(dm, "b", "clan1")).toEqual({ id: "dm-a", kind: "direct", artistId: "a" });
    expect(messageChat(dm, "c", null)).toBeNull();
  });
  it("cuenta cada comentario del tema una sola vez aunque se recargue", () => {
    expect(
      commentCount(
        [
          { id: "c1", songId: "s1" },
          { id: "c1", songId: "s1" },
          { id: "c2", songId: "s1" },
          { id: "c3", songId: "s2" },
        ],
        "s1",
      ),
    ).toBe(2);
  });
  it("muestra el autor a cada oyente y nunca convierte un comentario en chat", () => {
    const comment: SharedMessage = {
      ...message,
      kind: "comment",
      songId: "s1",
      tags: ["Buen flow"],
    };
    expect(sharedComments([comment], "b")[0]).toMatchObject({
      songId: "s1",
      authorId: "a",
      tags: ["Buen flow"],
    });
    expect(sharedComments([comment], "a")[0]?.authorId).toBe("kairo");
    expect(messageChat(comment, "a", "clan1")).toBeNull();
  });
});
