import { SOCIAL_TABLES } from "./social";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listRows: vi.fn(),
  getRow: vi.fn(),
  updateRow: vi.fn(),
  createRow: vi.fn(),
}));
vi.mock("@/lib/appwrite", () => ({
  APPWRITE_CONFIG: { databaseId: "db" },
  getAppwrite: async () => ({
    tablesDB: mocks,
    Query: {
      limit: (n: number) => `limit:${n}`,
      orderAsc: (key: string) => `order:${key}`,
      cursorAfter: (id: string) => `cursor:${id}`,
    },
    Permission: {
      read: (r: string) => `read(${r})`,
      update: (r: string) => `update(${r})`,
      delete: (r: string) => `delete(${r})`,
    },
    Role: { users: () => "users", user: (id: string) => `user:${id}` },
  }),
}));
import {
  loadSocial,
  saveSharedMessage,
  saveSharedCollab,
  savePublicProfile,
  saveSharedLikes,
  saveSharedPlay,
  createArenaEvent,
  type PublicProfile,
} from "./social";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listRows.mockResolvedValue({ rows: [] });
  mocks.getRow.mockRejectedValue({ code: 404 });
  mocks.updateRow.mockRejectedValue({ code: 404 });
  mocks.createRow.mockResolvedValue({});
});

describe("Appwrite social", () => {
  it("serializa publicaciones del perfil para que un seguimiento antiguo no reemplace el bloqueo", async () => {
    const profile = {
      id: "u1", name: "Artista", handle: "@artista", bio: "", city: "Caracas",
      genre: "Trap", role: "Artista", tone: "lime", votes: 0, trend: 0, streak: 0,
      following: ["u2"],
    } satisfies PublicProfile;
    const saved: unknown[] = [];
    mocks.updateRow.mockImplementation(async (args: { data: { payload: string } }) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      saved.push(JSON.parse(args.data.payload));
    });
    await Promise.all([
      savePublicProfile(profile),
      savePublicProfile({ ...profile, following: [], blockedUsers: ["u2"], followResetTokens: { u2: "bloqueo" } }),
    ]);
    expect(saved).toHaveLength(2);
    expect(saved.at(-1)).toMatchObject({ following: [], blockedUsers: ["u2"], followResetTokens: { u2: "bloqueo" } });
  });
  it("crea votos sin actualizar existentes y usa la fecha de Appwrite", async () => {
    mocks.createRow.mockResolvedValue({ $createdAt: "2026-11-26T03:00:00.000Z" });
    const saved = await createArenaEvent({
      id: "vote",
      kind: "arena",
      arena: { action: "vote", requestId: "duel", side: "a" },
      from: "u1",
      to: "",
      text: "",
      time: "",
      createdAt: 1,
    });
    expect(saved.createdAt).toBe(Date.parse("2026-11-26T03:00:00.000Z"));
    expect(mocks.updateRow).not.toHaveBeenCalled();
    expect(mocks.createRow.mock.calls[0]?.[0]?.permissions).toEqual([
      "read(users)",
      "read(user:u1)",
    ]);
    mocks.createRow.mockRejectedValue({ code: 409 });
    await expect(createArenaEvent(saved)).rejects.toEqual({ code: 409 });
  });
  it("lee autor y fecha de permisos y datos de Appwrite, no del voto enviado", async () => {
    mocks.listRows.mockImplementation(async (args: { tableId: string }) => ({
      rows:
        args.tableId === SOCIAL_TABLES.messages
          ? [
              {
                $id: "vote",
                $permissions: ['read("users")', 'read("user:u1")'],
                $createdAt: "2026-11-26T03:00:00.000Z",
                payload: JSON.stringify({
                  kind: "arena",
                  from: "fake",
                  createdAt: 1,
                  arena: { action: "vote", requestId: "duel", side: "a" },
                }),
              },
            ]
          : [],
    }));
    const result = await loadSocial();
    expect(result.messages[0]?.from).toBe("u1");
    expect(result.messages[0]?.createdAt).toBe(Date.parse("2026-11-26T03:00:00.000Z"));
  });
  it("guarda mensajes del clan y comentarios en la tabla compartida existente", async () => {
    await saveSharedMessage({
      id: "clanmsg",
      kind: "clan",
      clanId: "clan1",
      from: "u1",
      to: "",
      text: "Hola clan",
      time: "12:00",
      createdAt: 1,
    });
    await saveSharedMessage({
      id: "comment",
      kind: "comment",
      songId: "song1",
      from: "u1",
      to: "",
      text: "Buen tema",
      tags: [],
      time: "12:00",
      createdAt: 2,
    });
    const rows = mocks.createRow.mock.calls.map((call) => call[0]);
    expect(rows.map((row) => row.tableId)).toEqual([
      SOCIAL_TABLES.messages,
      SOCIAL_TABLES.messages,
    ]);
    expect(JSON.parse(rows[0]?.data.payload ?? "{}")).toMatchObject({
      kind: "clan",
      clanId: "clan1",
    });
    expect(JSON.parse(rows[1]?.data.payload ?? "{}")).toMatchObject({
      kind: "comment",
      songId: "song1",
    });
  });
  it("changing likes preserves saved repeated plays", async () => {
    mocks.getRow.mockResolvedValue({
      payload: JSON.stringify({ id: "u1", songIds: [], plays: { song: 3 } }),
    });
    const saved = await saveSharedLikes("u1", ["song"]);
    expect(saved).toEqual({ id: "u1", songIds: ["song"], plays: { song: 3 } });
  });
  it("each repeated play increments the saved total and preserves likes", async () => {
    let payload = JSON.stringify({ id: "u1", songIds: ["song"], plays: { song: 3 } });
    mocks.getRow.mockImplementation(async () => ({ payload }));
    mocks.updateRow.mockImplementation(async (args: { data: { payload: string } }) => {
      payload = args.data.payload;
    });
    await Promise.all([saveSharedPlay("u1", "song"), saveSharedPlay("u1", "song")]);
    expect(JSON.parse(payload)).toEqual({ id: "u1", songIds: ["song"], plays: { song: 5 } });
  });
  it("registra cada escucha una sola vez y la acredita semanal y diariamente a los tres artistas", async () => {
    let payload = JSON.stringify({ id: "listener", songIds: ["song"], plays: {} });
    mocks.getRow.mockImplementation(async () => ({ payload }));
    mocks.updateRow.mockImplementation(async (args: { data: { payload: string } }) => { payload = args.data.payload; });
    await Promise.all([
      saveSharedPlay("listener", "song", ["uploader", "luna", "nico", "luna"]),
      saveSharedPlay("listener", "song", ["uploader", "luna", "nico"]),
    ]);
    const saved = JSON.parse(payload) as import("./rules").ListenerMetrics;
    expect(saved.plays?.["song"]).toBe(2);
    expect(saved.songIds).toEqual(["song"]);
    const week = Object.values(saved.weekly ?? {})[0];
    expect(week?.plays).toEqual({ uploader: 2, luna: 2, nico: 2 });
    expect(Object.values(saved.daily ?? {})[0]).toEqual({ uploader: 2, luna: 2, nico: 2 });
  });
  it("no registra como escucha real la reproducción de un artista colaborador", async () => {
    const saved = await saveSharedPlay("luna", "song", ["uploader", "luna", "nico"]);
    expect(saved.plays?.["song"]).toBeUndefined();
    expect(saved.weekly).toBeUndefined();
  });
  it("publica colaboraciones legibles por usuarios y editables solo por el autor", async () => {
    await saveSharedCollab(
      {
        id: "p1",
        authorId: "u1",
        type: "Busco feat",
        genre: "Trap",
        text: "Una voz para mi tema",
        time: "ahora",
        replies: 0,
      },
      "u1",
    );
    expect(mocks.createRow).toHaveBeenCalledWith(
      expect.objectContaining({
        tableId: SOCIAL_TABLES.collabs,
        rowId: "p1",
        permissions: ["read(users)", "update(user:u1)", "delete(user:u1)"],
      }),
    );
  });
  it("guarda mensajes que solo el autor puede editar", async () => {
    await saveSharedMessage({
      id: "m1",
      from: "u1",
      to: "u2",
      text: "Hola",
      time: "12:00",
      createdAt: 1,
    });
    expect(mocks.createRow.mock.calls[0]?.[0]?.permissions).toEqual([
      "read(users)",
      "update(user:u1)",
      "delete(user:u1)",
    ]);
  });
  it("guarda seguidos en la fila del perfil y deja persistir errores de permisos", async () => {
    const profile: PublicProfile = {
      id: "u1",
      name: "Sol",
      handle: "@sol",
      tone: "lime",
      genre: "Trap",
      role: "Artista",
      city: "",
      votes: 0,
      trend: 0,
      bio: "",
      streak: 1,
      following: ["u2"],
    };
    await savePublicProfile(profile);
    expect(JSON.parse(mocks.createRow.mock.calls[0]?.[0]?.data.payload ?? "{}").following).toEqual([
      "u2",
    ]);
    mocks.updateRow.mockRejectedValue({ code: 403 });
    await expect(savePublicProfile(profile)).rejects.toEqual({ code: 403 });
    expect(mocks.createRow).toHaveBeenCalledTimes(1);
  });
  it("lee todos los perfiles, más allá de cien, sin confiar en un ID falsificado", async () => {
    mocks.listRows.mockImplementation(async (args: { tableId: string; queries: string[] }) => {
      if (args.tableId !== SOCIAL_TABLES.profiles) return { rows: [] };
      if (args.queries.includes("cursor:u99"))
        return {
          rows: [
            {
              $id: "u100",
              $permissions: ['update("user:u100")'],
              payload: JSON.stringify({ id: "falso", following: [] }),
            },
          ],
        };
      return {
        rows: Array.from({ length: 100 }, (_, i) => ({
          $id: `u${i}`,
          $permissions: [`update("user:u${i}")`],
          payload: JSON.stringify({ id: `u${i}`, following: [] }),
        })),
      };
    });
    const result = await loadSocial();
    expect(result.profiles).toHaveLength(101);
    expect(result.profiles.at(-1)?.id).toBe("u100");
  });
});
