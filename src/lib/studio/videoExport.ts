/** Video export: the cover, the title and sound waves drawn while the finished mix plays into a recorder. */
export const VIDEO_FORMATS = [
  { id: "vertical", label: "Vertical 9:16", hint: "TikTok · Reels · Shorts", width: 720, height: 1280 },
  { id: "cuadrado", label: "Cuadrado 1:1", hint: "Feed", width: 720, height: 720 },
  { id: "horizontal", label: "Horizontal 16:9", hint: "YouTube", width: 1280, height: 720 },
] as const;
export type VideoFormat = (typeof VIDEO_FORMATS)[number];

export interface VideoLayout { cover: { x: number; y: number; size: number }; titleY: number; titleSize: number; wave: { x: number; y: number; width: number; height: number } }
/** Cover on top, title under it, waves at the bottom; everything stays inside the frame in every format. */
export function videoLayout(width: number, height: number): VideoLayout {
  const size = Math.round(Math.min(width * 0.7, height * 0.5));
  const y = Math.round(height * 0.08), titleSize = Math.round(Math.min(width, height) * 0.06);
  const titleY = y + size + Math.round(height * 0.035) + titleSize;
  const waveY = titleY + Math.round(height * 0.04);
  const waveHeight = Math.min(height - Math.round(height * 0.06) - waveY, Math.round(width * 0.3));
  return { cover: { x: Math.round((width - size) / 2), y, size }, titleY, titleSize, wave: { x: Math.round(width * 0.08), y: waveY, width: Math.round(width * 0.84), height: waveHeight } };
}
/** MP4 where the phone can record it (it opens everywhere); WebM otherwise. Null when the device cannot record video. */
export function videoMime(supports: (type: string) => boolean): { mime: string; ext: "mp4" | "webm" } | null {
  const options = [
    ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "mp4"], ["video/mp4", "mp4"],
    ["video/webm;codecs=vp9,opus", "webm"], ["video/webm;codecs=vp8,opus", "webm"], ["video/webm", "webm"],
  ] as const;
  for (const [mime, ext] of options) if (supports(mime)) return { mime, ext };
  return null;
}
export function videoName(title: string, format: VideoFormat, ext: string) {
  return `${title.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").slice(0, 70) || "Mi tema"} ${format.id}.${ext}`;
}

const LIME = "#B8FF00", BG = "#0A0A0A";
function rounded(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function coverFit(c: CanvasRenderingContext2D, img: ImageBitmap, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / img.width, h / img.height), sw = w / scale, sh = h / scale;
  c.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}
function fitText(c: CanvasRenderingContext2D, text: string, max: number) {
  if (c.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && c.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

export interface VideoJob { buffer: AudioBuffer; cover: Blob | null; title: string; format: VideoFormat; onProgress: (fraction: number) => void; signal: AbortSignal }
/** Records in real time: the video takes as long as the song. Rejects with "cancelado" when aborted. */
export async function recordVideo({ buffer, cover, title, format, onProgress, signal }: VideoJob): Promise<{ blob: Blob; ext: string }> {
  const type = typeof MediaRecorder === "undefined" ? null : videoMime((t) => MediaRecorder.isTypeSupported(t));
  const canvas = document.createElement("canvas");
  canvas.width = format.width; canvas.height = format.height;
  const c = canvas.getContext("2d");
  if (!type || !c || !canvas.captureStream) throw new Error("Este teléfono no puede crear videos desde la app.");
  const image = cover ? await createImageBitmap(cover).catch(() => null) : null;
  const ac = new AudioContext();
  const source = ac.createBufferSource(), analyser = ac.createAnalyser(), out = ac.createMediaStreamDestination();
  source.buffer = buffer; analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.75;
  source.connect(analyser); analyser.connect(out);
  const layout = videoLayout(format.width, format.height), bins = new Uint8Array(analyser.frequencyBinCount), bars = 40;
  const label = title.trim() || "Mi tema";
  const draw = (progress: number) => {
    const { width: w, height: h } = format, { cover: k, wave } = layout;
    c.globalAlpha = 1; c.fillStyle = BG; c.fillRect(0, 0, w, h);
    if (image) { c.globalAlpha = 0.22; coverFit(c, image, 0, 0, w, h); c.globalAlpha = 1; }
    c.save(); rounded(c, k.x, k.y, k.size, k.size, k.size * 0.07); c.clip();
    if (image) coverFit(c, image, k.x, k.y, k.size, k.size);
    else {
      c.fillStyle = "#141414"; c.fillRect(k.x, k.y, k.size, k.size);
      c.strokeStyle = LIME; c.lineWidth = 2;
      for (const n of [0.16, 0.3, 0.44]) { c.globalAlpha = 0.5 - n; c.beginPath(); c.arc(k.x + k.size / 2, k.y + k.size / 2, k.size * n, 0, Math.PI * 2); c.stroke(); }
      c.globalAlpha = 1;
    }
    c.restore();
    c.textAlign = "center"; c.fillStyle = "#FFFFFF"; c.font = `800 ${layout.titleSize}px system-ui, sans-serif`;
    c.fillText(fitText(c, label, w * 0.86), w / 2, layout.titleY);
    analyser.getByteFrequencyData(bins);
    const step = wave.width / bars, mid = wave.y + wave.height / 2;
    c.fillStyle = LIME;
    for (let i = 0; i < bars; i++) {
      // Low and mid bins carry the music; the top of the spectrum is nearly always empty.
      const value = (bins[Math.floor((i / bars) * bins.length * 0.7)] ?? 0) / 255;
      const half = Math.max(3, (value * wave.height) / 2);
      rounded(c, wave.x + i * step + step * 0.2, mid - half, step * 0.6, half * 2, Math.min(step * 0.3, half)); c.fill();
    }
    c.fillStyle = LIME; c.font = `800 ${Math.round(layout.titleSize * 0.42)}px system-ui, sans-serif`;
    c.fillText("K R O N A", w / 2, h - Math.round(h * 0.022));
    c.globalAlpha = 0.9; c.fillRect(0, h - 4, w * progress, 4); c.globalAlpha = 1;
  };
  draw(0);
  const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...out.stream.getAudioTracks()]);
  const recorder = new MediaRecorder(stream, { mimeType: type.mime, videoBitsPerSecond: 2_500_000, audioBitsPerSecond: 192_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  let frame = 0, timer: ReturnType<typeof setInterval> | undefined;
  try {
    return await new Promise<{ blob: Blob; ext: string }>((resolve, reject) => {
      const abort = () => { try { source.stop(); } catch { /* not started */ } if (recorder.state !== "inactive") recorder.stop(); reject(new Error("cancelado")); };
      if (signal.aborted) { abort(); return; }
      signal.addEventListener("abort", abort, { once: true });
      recorder.onerror = () => reject(new Error("No se pudo grabar el video."));
      recorder.onstop = () => { if (!signal.aborted) resolve({ blob: new Blob(chunks, { type: type.mime.split(";")[0]! }), ext: type.ext }); };
      const started = ac.currentTime;
      const tick = () => { const p = Math.min(1, (ac.currentTime - started) / buffer.duration); draw(p); onProgress(p); };
      const loop = () => { tick(); frame = requestAnimationFrame(loop); };
      // The interval keeps frames coming if the browser pauses animation frames.
      timer = setInterval(tick, 250);
      source.onended = () => setTimeout(() => { if (recorder.state !== "inactive") recorder.stop(); }, 250);
      recorder.start(1000); source.start(); loop();
    });
  } finally {
    cancelAnimationFrame(frame); if (timer) clearInterval(timer);
    stream.getTracks().forEach((t) => t.stop()); image?.close(); void ac.close();
  }
}
