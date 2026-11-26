import { expect, it } from "vitest";
import { matchesSearch, songShareUrl } from "./discovery";

it("busca títulos y artistas sin distinguir acentos ni @", () => {
  expect(matchesSearch("cancion", "Canción del barrio", "Seba")).toBe(true);
  expect(matchesSearch("@seba", "Canción", "@Seba")).toBe(true);
  expect(matchesSearch("rock", "Canción", "Seba")).toBe(false);
  expect(matchesSearch("Mi tema", "Mi  tema")).toBe(true);
});
it("comparte canciones con el dominio de KRONA y el identificador exacto", () => {
  const url = new URL(songShareUrl("tema /1"));
  expect(url.origin).toBe("https://kronamusic.app");
  expect(url.searchParams.get("song")).toBe("tema /1");
});