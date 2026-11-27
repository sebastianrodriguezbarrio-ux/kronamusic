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