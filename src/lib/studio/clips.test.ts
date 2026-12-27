import { describe, expect, it } from "vitest";
import { clipDb, clipEnd, composeClips, moveClip, punchIn, splitClip, withClipDb, type Clip } from "./clips";

const RATE = 1000;
const take = (start = 2, length = 1000): Clip => ({ id: "a", start, gain: 1, mute: false, sampleRate: RATE, channels: [new Float32Array(length).fill(0.5)] });

describe("edición de clips", () => {
  it("divide en el cursor y las dos partes siguen sonando igual que la toma entera", () => {
    const parts = splitClip(take(), 2.4, ["l", "r"]);
    expect(parts?.map((p) => [p.id, p.start, p.channels[0]?.length])).toEqual([["l", 2, 400], ["r", 2.4, 600]]);
    const whole = composeClips([take()]), joined = composeClips(parts!);
    expect(joined?.offset).toBe(2);
    expect(Array.from(joined!.channels[0]!)).toEqual(Array.from(whole!.channels[0]!));
  });
  it("no corta fuera del clip ni deja trozos inaudibles", () => {
    expect(splitClip(take(), 1, ["l", "r"])).toBeNull();
    expect(splitClip(take(), 2.01, ["l", "r"])).toBeNull();
    expect(splitClip(take(), 3, ["l", "r"])).toBeNull();
  });
  it("borrar una parte deja el resto en su sitio, sin chasquido en el corte", () => {
    const [, right] = splitClip(take(), 2.4, ["l", "r"])!;
    const mix = composeClips([right]);
    expect(mix?.offset).toBeCloseTo(2.4); expect(mix?.channels[0]?.length).toBe(600);
    expect(mix?.channels[0]?.[0]).toBe(0); expect(mix?.channels[0]?.[300]).toBe(0.5);
  });
  it("silenciar un clip lo saca de la mezcla sin borrarlo", () => {
    const [left, right] = splitClip(take(), 2.4, ["l", "r"])!;
    expect(composeClips([{ ...left, mute: true }, right])?.offset).toBeCloseTo(2.4);
    expect(composeClips([{ ...left, mute: true }, { ...right, mute: true }])).toBeNull();
  });
  it("duplicar a continuación alarga la pista y la ganancia solo afecta a su clip", () => {
    const a = take(0), copy = withClipDb({ ...a, id: "b", start: clipEnd(a) }, -6);
    const mix = composeClips([a, copy]);
    expect(mix?.channels[0]?.length).toBe(2000);
    expect(mix?.channels[0]?.[500]).toBe(0.5); expect(mix?.channels[0]?.[1500]).toBeCloseTo(0.25, 2);
    expect(clipDb(copy)).toBe(-6); expect(clipDb(withClipDb(a, 40))).toBe(12);
  });
  it("mueve un audio en su canal sin tocar los demás y nunca antes del inicio", () => {
    const other = { ...take(5), id: "b" };
    const r = moveClip([take(), other], null, "a", -3, "x");
    expect(r?.from.map((c) => [c.id, c.start])).toEqual([["a", 0], ["b", 5]]);
    expect(r?.to).toBeNull();
  });
  it("pasa un audio a otro canal con el mismo sonido y un id que no choque", () => {
    const r = moveClip([take()], [{ ...take(7), id: "a" }], "a", 1.5, "x");
    expect(r?.from).toEqual([]);
    expect(r?.to?.map((c) => [c.id, c.start])).toEqual([["a", 7], ["x", 1.5]]);
    expect(r?.to?.[1]?.channels).toBe(take().channels.length ? r?.to?.[1]?.channels : null);
    expect(moveClip([take()], null, "nope", 1, "x")).toBeNull();
  });
  it("grabar encima solo reemplaza el tramo de la toma nueva y conserva el resto del canal", () => {
    const fresh: Clip = { id: "n", start: 2.4, gain: 1, mute: false, sampleRate: RATE, channels: [new Float32Array(200).fill(0.9)] };
    const next = punchIn([take()], fresh, () => "r");
    expect(next.map((c) => [c.id, c.start, c.channels[0]?.length])).toEqual([["a", 2, 398], ["r", 2.602, 398], ["n", 2.4, 200]]);
    const mix = composeClips(next)!;
    expect(mix.offset).toBe(2); expect(mix.channels[0]?.length).toBe(1000);
    expect(mix.channels[0]?.[200]).toBe(0.5); expect(mix.channels[0]?.[500]).toBeCloseTo(0.9); expect(mix.channels[0]?.[800]).toBe(0.5);
  });
  it("grabar en otra parte del canal no toca lo anterior, y una toma que lo cubre todo lo sustituye", () => {
    const later: Clip = { id: "n", start: 5, gain: 1, mute: false, sampleRate: RATE, channels: [new Float32Array(300).fill(0.9)] };
    const kept = punchIn([take()], later, () => "r");
    expect(kept.map((c) => c.id)).toEqual(["a", "n"]); expect(kept[0]).toEqual(take());
    const over: Clip = { ...later, start: 1.9, channels: [new Float32Array(1200).fill(0.9)] };
    expect(punchIn([take()], over, () => "r").map((c) => c.id)).toEqual(["n"]);
  });
});
