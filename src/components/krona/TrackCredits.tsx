import type { Song } from "@/lib/krona/data";
import { ProfileTap } from "./social-ui";

export function TrackCredits({ song }: { song: Song }) {
  if (!song.collaborators?.length) return null;
  return <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
    <span>Con</span>
    {song.collaborators.map((a) => <ProfileTap key={a.id} id={a.id} label={a.name} className="max-w-full text-primary"><span className="truncate">{a.name}</span></ProfileTap>)}
  </div>;
}