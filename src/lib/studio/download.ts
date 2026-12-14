import { Capacitor } from "@capacitor/core";

export function audioName(title: string, extension: "wav" | "mp3") {
  return `${title.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").slice(0, 80) || "Mi tema"}.${extension}`;
}
function toBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
/** Android app: writes the file into Documents/KRONA (the WebView blocks blob: downloads). Web: <a download>. */
export async function deliverAudio(blob: Blob, name: string): Promise<string> {
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Filesystem")) {
    const { Filesystem, Directory } = await import("@capacitor/filesystem");
    await Filesystem.writeFile({ path: `KRONA/${name}`, data: await toBase64(blob), directory: Directory.Documents, recursive: true });
    return `Guardado en Documentos/KRONA/${name}`;
  }
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return `Descargando ${name}`;
}
