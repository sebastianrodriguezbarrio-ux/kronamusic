import { SOCIAL_TABLES } from "./social";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ listRows: vi.fn(), updateRow: vi.fn(), createRow: vi.fn() }));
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
  type PublicProfile,
} from "./social";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listRows.mockResolvedValue({ rows: [] });
  mocks.updateRow.mockRejectedValue({ code: 404 });
  mocks.createRow.mockResolvedValue({});
});

describe("Appwrite social", () => {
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
  it("solo permite leer un mensaje a sus dos participantes", async () => {
    await saveSharedMessage({
      id: "m1",
      from: "u1",
      to: "u2",
      text: "Hola",
      time: "12:00",
      createdAt: 1,
    });
    expect(mocks.createRow.mock.calls[0]?.[0]?.permissions).toEqual([
      "read(user:u1)",
      "read(user:u2)",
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
