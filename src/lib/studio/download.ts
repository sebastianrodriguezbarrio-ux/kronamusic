export function audioName(title: string, extension: "wav" | "mp3") {
  return `${title.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").slice(0, 80) || "Mi tema"}.${extension}`;
}
export async function deliverAudio(blob: Blob, name: string) {
  const file = new File([blob], name, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; }
    catch (e) { if ((e as DOMException).name === "AbortError") return; }
  }
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
