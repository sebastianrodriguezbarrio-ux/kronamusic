import type { Genre, UploadMode } from "@/lib/krona/rules";

export interface StudioPublication {
  file: File;
  title: string;
  genre: Genre;
  mode: UploadMode;
  cover?: File | undefined;
}
let pending: StudioPublication | null = null;
let libraryItem: { owner: string; id: string } | null = null;
export function queueLibraryItem(owner: string, id: string) { libraryItem = { owner, id }; }
export function takeLibraryItem(owner: string) {
  const item = libraryItem; libraryItem = null;
  return item?.owner === owner ? item.id : null;
}
// Explicit hand-off, never storage: audio remains on-device until publication is confirmed.
export function queueStudioPublication(value: StudioPublication) {
  pending = value;
}
export function takeStudioPublication() {
  const value = pending;
  pending = null;
  return value;
}
