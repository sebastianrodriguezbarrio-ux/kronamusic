import { Check, Search, X } from "lucide-react";
import { useState } from "react";
import type { Artist } from "@/lib/krona/data";
import { matchesSearch } from "@/lib/krona/discovery";
import { FieldLabel, inputClass, KButton } from "./ui";
import { cn } from "@/lib/utils";

export function CollaborationField({ choice, onChoice, artists, selected, onSelected }: {
  choice: boolean | null;
  onChoice: (choice: boolean) => void;
  artists: Artist[];
  selected: string[];
  onSelected: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const results = artists.filter((a) => !selected.includes(a.id) && matchesSearch(search, a.name, a.handle));
  return (
    <section>
      <FieldLabel required>Colaboración</FieldLabel>
      <div role="group" aria-label="Colaboración" className="grid grid-cols-2 gap-2">
        {[{ value: true, label: "Sí" }, { value: false, label: "No" }].map((item) => (
          <KButton key={item.label} aria-pressed={choice === item.value} variant={choice === item.value ? "primary" : "outline"} onClick={() => { onChoice(item.value); if (!item.value) { onSelected([]); setSearch(""); } }}>
            {choice === item.value && <Check className="size-4" />} {item.label}
          </KButton>
        ))}
      </div>
      {choice === true && (
        <div className="mt-3 space-y-2">
          <label className="block">
            <FieldLabel required>Artistas colaboradores</FieldLabel>
            <div className="relative">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <input aria-label="Buscar artistas colaboradores" placeholder="Nombre o @usuario" className={cn(inputClass, "pl-9")} value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </label>
          <ul className="space-y-1">
            {selected.map((id) => {
              const artist = artists.find((a) => a.id === id);
              return <li key={id} className="flex min-w-0 items-center justify-between gap-2 border-b border-border py-1.5 text-sm">
                <span className="min-w-0 truncate font-semibold">{artist?.name ?? id} <span className="text-xs text-muted-foreground">{artist?.handle}</span></span>
                <KButton size="iconSm" variant="ghost" aria-label={`Quitar a ${artist?.name ?? id}`} onClick={() => onSelected(selected.filter((x) => x !== id))}><X className="size-4" /></KButton>
              </li>;
            })}
          </ul>
          <ul className="max-h-44 overflow-y-auto">
            {results.slice(0, 20).map((artist) => <li key={artist.id}>
              <KButton variant="ghost" className="h-auto w-full justify-start whitespace-normal py-2 text-left" aria-label={`Añadir a ${artist.name} ${artist.handle}`} onClick={() => { onSelected([...selected, artist.id]); setSearch(""); }}>
                <span className="min-w-0"><span className="block font-semibold">{artist.name}</span><span className="block text-xs text-muted-foreground">{artist.handle}</span></span>
              </KButton>
            </li>)}
          </ul>
          {!results.length && <p className="text-xs text-muted-foreground">No hay más artistas registrados que coincidan.</p>}
        </div>
      )}
    </section>
  );
}