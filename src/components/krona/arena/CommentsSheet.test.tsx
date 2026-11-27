import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { useEffect } from "react";
import { KronaProvider, useKrona } from "@/lib/krona/store";
import { CommentsSheet } from "./CommentsSheet";

afterEach(cleanup);

function DemoComments() {
  const { songs, setOverlay } = useKrona();
  useEffect(() => {
    const overlay = document.createElement("div");
    document.body.appendChild(overlay);
    setOverlay(overlay);
    return () => { overlay.remove(); };
  }, [setOverlay]);
  const demo = songs.find((s) => s.mode === "Demo (Feedback)");
  return <CommentsSheet songId={demo?.id ?? null} onClose={() => undefined} />;
}

it("envía feedback de una demo y muestra el comentario guardado", async () => {
  render(<KronaProvider><DemoComments /></KronaProvider>);
  fireEvent.change(screen.getByRole("textbox", { name: "Comentario" }), { target: { value: "La demo suena durísima" } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Enviar comentario" })); });
  expect(screen.getByText("La demo suena durísima")).toBeTruthy();
});