import { fireEvent, render, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { OfflineNotice } from "./OfflineNotice";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("responds to connection loss and recovery without reloading the mounted app", () => {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  const view = render(<OfflineNotice />);
  expect(view.queryByRole("alert")).toBeNull();
  online.mockReturnValue(false);
  fireEvent(window, new Event("offline"));
  expect(view.queryByRole("alert")).not.toBeNull();
  online.mockReturnValue(true);
  fireEvent(window, new Event("online"));
  expect(view.queryByRole("alert")).toBeNull();
});

it("detects an already disconnected device on mount", () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const view = render(<OfflineNotice />);
  expect(view.queryByRole("alert")).not.toBeNull();
});

it("keeps the previous screen and its input state mounted during automatic reconnection", () => {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  const view = render(<><input aria-label="Draft" defaultValue="Mi tema" /><OfflineNotice /></>);
  const draft = view.getByRole("textbox") as HTMLInputElement;
  fireEvent.change(draft, { target: { value: "Mi comentario sin enviar" } });
  online.mockReturnValue(false);
  fireEvent(window, new Event("offline"));
  online.mockReturnValue(true);
  fireEvent(window, new Event("online"));
  expect(view.queryByRole("alert")).toBeNull();
  expect(view.getByRole("textbox")).toBe(draft);
  expect(draft.value).toBe("Mi comentario sin enviar");
});