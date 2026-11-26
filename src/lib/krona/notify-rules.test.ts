import { describe, expect, it } from "vitest";
import { notificationsFor } from "./notify-rules";
const z = { followers: 0, likes: 0, messages: 0, juez: 0 };
describe("notifications", () => {
  it("notifies a new follower, like and message", () => {
    expect(notificationsFor(z, { followers: 1, likes: 1, messages: 1, juez: 0 })).toEqual([
      "Alguien nuevo te siguió", "Le dieron like a tu tema", "Tienes un mensaje nuevo",
    ]);
  });
  it("stays quiet when nothing grows", () => {
    expect(notificationsFor({ ...z, likes: 5 }, { ...z, likes: 3 })).toEqual([]);
  });
});
