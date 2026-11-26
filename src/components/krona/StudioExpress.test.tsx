import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
    fireEvent.click(screen.getByRole("button", { name: "Publicar tema" }));

    await waitFor(() => expect(mocks.convert).toHaveBeenCalledWith(original));
    await waitFor(() => expect(mocks.addSong).toHaveBeenCalled(), { timeout: 5000 });
    const options = mocks.addSong.mock.calls[0]?.[1] as { audioFile: File };
    expect(options.audioFile.name).toBe("Mi pista.mp3");
    expect(options.audioFile.type).toBe("audio/mpeg");
    expect(mocks.navigate).toHaveBeenCalledWith({ to: "/perfil" });
  });
});
