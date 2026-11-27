import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { convertAudioToMp3 } from "@/lib/krona/audio-conversion";
import { StudioExpress } from "./StudioExpress";

const mocks = vi.hoisted(() => ({
  addSong: vi.fn(),
  convert: vi.fn(),
  navigate: vi.fn(),
  state: {} as Record<string, unknown>,
}));

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("@/lib/krona/store", () => ({ useKrona: () => mocks.state }));
vi.mock("@/lib/krona/audio-conversion", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/krona/audio-conversion")>();
  return { ...actual, convertAudioToMp3: mocks.convert };
});

vi.mocked(convertAudioToMp3).mockImplementation(mocks.convert);

class MockAudio {
  preload = "";
  duration = 3;
  onloadedmetadata: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(_value: string) {
    queueMicrotask(() => this.onloadedmetadata?.());
  }
}

vi.stubGlobal("Audio", MockAudio);
vi.stubGlobal("URL", { ...URL, createObjectURL: vi.fn(() => "blob:prueba"), revokeObjectURL: vi.fn() });

describe("StudioExpress", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    const overlay = document.createElement("div");
    document.body.appendChild(overlay);
    mocks.state = {
      studioOpen: true,
      setStudioOpen: vi.fn(),
      overlay,
      krones: 450,
      addSong: mocks.addSong.mockResolvedValue(true),
      spend: vi.fn(),
      toast: vi.fn(),
      verified: true,
      setVerifiedOpen: vi.fn(),
      uploadQuota: { day: "2026-11-26", used: 0, extra: 0 },
      registerUpload: vi.fn(),
      unlockExtraUpload: vi.fn(),
      showAd: vi.fn(),
      requireNetwork: () => true,
      artists: [
        { id: "artist-2", name: "Luna", handle: "@luna" },
        { id: "artist-3", name: "Nico", handle: "@nico" },
      ],
      user: { uid: "uploader" },
    };
    mocks.convert.mockImplementation(
      async (file: File) => new File(["mp3"], file.name.replace(/\.[^.]+$/, ".mp3"), { type: "audio/mpeg" }),
    );
  });

  it("publica el archivo MP3 convertido en lugar del WAV original", async () => {
    render(<StudioExpress />);
    const original = new File(["wav"], "Mi pista.wav", { type: "audio/wav" });
    fireEvent.change(screen.getByLabelText("Archivo de audio"), { target: { files: [original] } });
    await screen.findByText("Mi pista.wav");
    fireEvent.click(screen.getByRole("button", { name: "Trap" }));
    fireEvent.click(screen.getByRole("button", { name: "No", exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "Publicar tema" }));

    await waitFor(() => expect(mocks.convert).toHaveBeenCalledWith(original));
    await waitFor(() => expect(mocks.addSong).toHaveBeenCalled(), { timeout: 5000 });
    const options = mocks.addSong.mock.calls[0]?.[1] as { audioFile: File };
    expect(options.audioFile.name).toBe("Mi pista.mp3");
    expect(options.audioFile.type).toBe("audio/mpeg");
    expect(mocks.navigate).toHaveBeenCalledWith({ to: "/perfil" });
  });

  it("no inicia una publicación sin responder Colaboración", async () => {
    render(<StudioExpress />);
    fireEvent.change(screen.getByLabelText("Archivo de audio"), { target: { files: [new File(["mp3"], "Solo.mp3", { type: "audio/mpeg" })] } });
    await screen.findByText("Solo.mp3");
    fireEvent.click(screen.getByRole("button", { name: "Trap" }));
    fireEvent.click(screen.getByRole("button", { name: "Publicar tema" }));
    expect(mocks.convert).not.toHaveBeenCalled();
    expect(mocks.addSong).not.toHaveBeenCalled();
  });

  it("guarda los dos artistas seleccionados por nombre en una sola canción", async () => {
    render(<StudioExpress />);
    fireEvent.change(screen.getByLabelText("Archivo de audio"), { target: { files: [new File(["mp3"], "Juntos.mp3", { type: "audio/mpeg" })] } });
    await screen.findByText("Juntos.mp3");
    fireEvent.click(screen.getByRole("button", { name: "Trap" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí", exact: true }));
    fireEvent.change(screen.getByRole("textbox", { name: "Buscar artistas colaboradores" }), { target: { value: "Luna" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir a Luna @luna" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Buscar artistas colaboradores" }), { target: { value: "Nico" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir a Nico @nico" }));
    fireEvent.click(screen.getByRole("button", { name: "Publicar tema" }));
    await waitFor(() => expect(mocks.addSong).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(mocks.addSong.mock.calls[0]?.[0]).toMatchObject({ collaboration: true, collaborators: [{ id: "artist-2", name: "Luna", handle: "@luna" }, { id: "artist-3", name: "Nico", handle: "@nico" }] });
  });
});
