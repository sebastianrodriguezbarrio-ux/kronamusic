import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LibraryAudio } from "./StudioControls";
vi.mock("@/lib/krona/store", () => ({ useKrona: () => ({ overlay: null }) }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe("audio de biblioteca", () => {
  it("no revoca el enlace al cambiar el título o actualizar la pantalla", () => {
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:estable");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const blob = new Blob(["audio"], { type: "audio/wav" });
    const view = render(<LibraryAudio blob={blob} title="Mi voz" />);
    view.rerender(<LibraryAudio blob={blob} title="Mi canción" />);
    expect(screen.getByLabelText("Escuchar Mi canción")).toHaveAttribute("src", "blob:estable");
    expect(create).toHaveBeenCalledTimes(1); expect(revoke).not.toHaveBeenCalled();
    view.unmount(); expect(revoke).toHaveBeenCalledWith("blob:estable");
  });
});
