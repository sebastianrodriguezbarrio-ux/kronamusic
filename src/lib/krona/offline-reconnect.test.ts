import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, expect, it, vi } from "vitest";

const html = readFileSync("public/offline.html", "utf8");
const source = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";

function setup(reachable = true) {
  const events: Record<string, () => void> = {};
  const replace = vi.fn();
  const fetch = reachable ? vi.fn().mockResolvedValue({}) : vi.fn().mockRejectedValue(new Error("offline"));
  const navigator = { onLine: false };
  const window = {
    location: { replace },
    addEventListener: (name: string, callback: () => void) => { events[name] = callback; },
    kronaSetReturnUrl: (_value: string) => {},
  };
  const status = { textContent: "" };
  runInNewContext(source, {
    window, navigator, fetch, URL, AbortController, setTimeout, clearTimeout,
    document: { getElementById: (id: string) => id === "status" ? status : { addEventListener: vi.fn() } },
  });
  return { window, navigator, events, replace, fetch };
}

afterEach(() => vi.useRealTimers());

it("automatically returns to the previous official route including search and hash", async () => {
  const app = setup();
  app.window.kronaSetReturnUrl("https://kronamusic.app/perfil?tab=temas#canciones");
  expect(app.replace).not.toHaveBeenCalled();
  app.navigator.onLine = true;
  app.events["online"]?.();
  await vi.waitFor(() => expect(app.replace).toHaveBeenCalledWith("https://kronamusic.app/perfil?tab=temas#canciones"));
});

it("does not navigate while Wi-Fi is connected but the app is unreachable", async () => {
  vi.useFakeTimers();
  const app = setup(false);
  app.navigator.onLine = true;
  app.events["online"]?.();
  await Promise.resolve();
  expect(app.replace).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(5000);
  expect(app.fetch).toHaveBeenCalledTimes(2);
  expect(app.replace).not.toHaveBeenCalled();
});

it("rejects external and cleartext destinations", async () => {
  const app = setup();
  app.window.kronaSetReturnUrl("https://kronamusic.app.attacker.example/perfil");
  app.window.kronaSetReturnUrl("http://kronamusic.app/perfil");
  app.navigator.onLine = true;
  app.events["online"]?.();
  await vi.waitFor(() => expect(app.replace).toHaveBeenCalledWith("https://kronamusic.app/"));
});

it("deduplicates repeated online events during the reachability check", async () => {
  const app = setup();
  app.navigator.onLine = true;
  app.events["online"]?.();
  app.events["online"]?.();
  await vi.waitFor(() => expect(app.replace).toHaveBeenCalledTimes(1));
  expect(app.fetch).toHaveBeenCalledTimes(1);
  expect(app.replace).toHaveBeenCalledTimes(1);
});