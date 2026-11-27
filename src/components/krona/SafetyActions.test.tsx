import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Artist } from "@/lib/krona/data";
import { ArtistProfileSheet } from "./profiles";
import { BlockedUsers } from "./SafetyActions";

const mocks = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
  toggleBlock: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("@/lib/krona/store", () => ({
  useKrona: () => mocks.state,
  usePlayer: () => ({ play: vi.fn(), songId: null, playing: false }),
}));

const person: Artist = {
  id: "luna",
  name: "Luna Brava",
  handle: "@lunabrava",
  tone: "hot",
  genre: "R&B",
  role: "Artista",
  city: "San Juan",
  votes: 0,
  trend: 0,
};

describe("cuentas bloqueadas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = "";
    const overlay = document.createElement("div");
    document.body.appendChild(overlay);
    mocks.state = {
      overlay,
      blocked: new Set(["luna"]),
      interactionBlocked: new Set(["luna"]),
      artist: (id: string) => id === "luna" ? person : { ...person, id, name: "Usuario KRONA", handle: "" },
      toggleBlock: mocks.toggleBlock.mockResolvedValue(true),
      safetyReady: true,
      toast: vi.fn(),
      songs: [],
      clans: [],
      following: new Set<string>(),
      toggleFollow: vi.fn(),
      openDirectChat: vi.fn(),
      artists: [person],
      followers: [],
      user: null,
    };
  });

  it("muestra el apartado aunque no haya cuentas bloqueadas", () => {
    mocks.state["blocked"] = new Set<string>();
    render(<BlockedUsers />);
    expect(screen.getByRole("heading", { name: "Cuentas bloqueadas" })).toBeTruthy();
    expect(screen.getByText("No tienes cuentas bloqueadas.")).toBeTruthy();
  });

  it("desbloquea directamente la cuenta elegida", async () => {
    render(<BlockedUsers />);
    fireEvent.click(screen.getByRole("button", { name: "Desbloquear a Luna Brava" }));
    await waitFor(() => expect(mocks.toggleBlock).toHaveBeenCalledWith("luna"));
    expect(mocks.state["toast"]).toHaveBeenCalledWith("Cuenta desbloqueada", "success");
  });

  it("muestra Usuario no encontrado sin revelar el perfil bloqueado", () => {
    render(<ArtistProfileSheet artist={person} onClose={vi.fn()} />);
    expect(screen.getByText("Usuario no encontrado")).toBeTruthy();
    expect(screen.getByText("Este perfil no está disponible.")).toBeTruthy();
    expect(screen.queryByText("Luna Brava")).toBeNull();
    expect(screen.queryByRole("button", { name: "Seguir" })).toBeNull();
  });
});
