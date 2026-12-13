import { useEffect, useState, type ReactNode } from "react";
import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { useKrona } from "@/lib/krona/store";
import { cn } from "@/lib/utils";
import { KButton } from "./ui";

export function StudioSelect({ label, value, options, disabled, onChange }: { label: string; value: string; options: { value: string; label: string }[]; disabled: boolean; onChange: (value: string) => void }) {
  const { overlay } = useKrona();
  return <Select.Root value={value} onValueChange={onChange} disabled={disabled}>
    <Select.Trigger aria-label={label} className="flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-background p-3 text-left text-xs disabled:opacity-40"><Select.Value /><Select.Icon><ChevronDown className="size-4 text-primary" /></Select.Icon></Select.Trigger>
    <Select.Portal container={overlay}><Select.Content position="popper" sideOffset={4} className="z-[80] max-h-72 min-w-(--radix-select-trigger-width) overflow-hidden rounded-2xl border border-primary/30 bg-card p-1 text-foreground shadow-xl"><Select.ScrollUpButton className="text-center text-primary">↑</Select.ScrollUpButton><Select.Viewport>{options.map((option) => <Select.Item key={option.value} value={option.value} className="relative cursor-pointer rounded-xl py-3 pl-3 pr-9 text-sm outline-hidden data-[highlighted]:bg-primary/15 data-[highlighted]:text-primary"><Select.ItemText>{option.label}</Select.ItemText><Select.ItemIndicator className="absolute right-3 top-3 text-primary"><Check className="size-4" /></Select.ItemIndicator></Select.Item>)}</Select.Viewport><Select.ScrollDownButton className="text-center text-primary">↓</Select.ScrollDownButton></Select.Content></Select.Portal>
  </Select.Root>;
}
export function FxSection({ name, description, enabled, disabled, onToggle, children, open = false }: { name: string; description: string; enabled: boolean; disabled: boolean; onToggle: () => void; children: ReactNode; open?: boolean }) {
  return <div className={cn("rounded-2xl border bg-background", enabled ? "border-primary/30" : "border-border")}>
    <div className="flex items-center gap-2 px-3 pt-3"><span className={cn("size-2 rounded-full", enabled ? "bg-primary" : "bg-muted-foreground")} /><span className="min-w-0 flex-1 text-xs font-bold uppercase tracking-wider">{name}</span><KButton size="sm" variant={enabled ? "primary" : "soft"} aria-label={`Activar ${name}`} aria-pressed={enabled} disabled={disabled} onClick={onToggle}>{enabled ? "ON" : "OFF"}</KButton></div>
    <details open={open || undefined} className="p-3"><summary className="cursor-pointer text-xs text-muted-foreground">{description} · Ajustar</summary><div className="mt-4 space-y-3">{children}</div></details>
  </div>;
}
export function LibraryAudio({ blob, title }: { blob: Blob; title: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => { const next = URL.createObjectURL(blob); setUrl(next); return () => URL.revokeObjectURL(next); }, [blob]);
  return <audio aria-label={`Escuchar ${title}`} controls preload="metadata" src={url} className="w-full" />;
}
