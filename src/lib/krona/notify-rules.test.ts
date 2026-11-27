import { describe, expect, it } from "vitest";
import { notificationsFor, notificationEvents, notificationIcons, NATIVE_NOTIFICATION_COLOR } from "./notify-rules";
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
  it("routes messages to the green message icon", () => {
    expect(notificationEvents(z, { ...z, messages: 1 })[0]?.kind).toBe("message");
    expect(notificationIcons.message).toBe("ic_stat_message");
    expect(NATIVE_NOTIFICATION_COLOR).toBe("#B8FF00");
  });
  it("routes likes to the green heart", () => {
    expect(notificationEvents(z, { ...z, likes: 1 })[0]?.kind).toBe("like");
    expect(notificationIcons.like).toBe("ic_stat_like");
  });
  it("routes follows to headphones", () => {
    expect(notificationEvents(z, { ...z, followers: 1 })[0]?.kind).toBe("follow");
    expect(notificationIcons.follow).toBe("ic_stat_follow");
  });
});
