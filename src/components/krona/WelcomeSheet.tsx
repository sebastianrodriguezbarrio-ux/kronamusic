import { Crown, Headphones, Rocket } from "lucide-react";
import { useEffect, useState } from "react";
import { KButton, Sheet } from "./ui";
import { useKrona } from "@/lib/krona/store";

const steps = [
  { title: "Bienvenido a KRONA", line: "Tu música. Tu comunidad.", icon: Headphones },
  { title: "Del barrio a la Arena", line: "Lanzamientos, demos y duelos entre artistas.", icon: Rocket },
  { title: "Tu próxima conexión", line: "Clanes, colaboraciones y Juez por juez.", icon: Crown },
];
export function WelcomeSheet() {
  const { user } = useKrona();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const key = `krona_welcome_v1_${user?.uid ?? "test"}`;
  useEffect(() => { if (user || import.meta.env.MODE === "test") setOpen(!localStorage.getItem(key)); }, [key, user]);
  const finish = () => { localStorage.setItem(key, "1"); setOpen(false); };
  const current = steps[step];
  if (!current) return null;
  const Icon = current.icon;
  return <Sheet open={open} onClose={finish} title="KRONA" footer={<KButton className="w-full" onClick={() => step < steps.length - 1 ? setStep(step + 1) : finish()}>{step < steps.length - 1 ? "Continuar" : "Entrar a KRONA"}</KButton>}>
    <div className="flex flex-col items-center gap-4 py-8 text-center"><Icon className="size-16 text-primary" /><h2 className="font-display text-2xl font-bold">{current.title}</h2><p className="text-sm text-muted-foreground">{current.line}</p><div className="flex gap-2" aria-label={`Paso ${step + 1} de 3`}>{steps.map((s, i) => <span key={s.title} className={`size-2 rounded-full ${i === step ? "bg-primary" : "bg-muted"}`} />)}</div></div>
  </Sheet>;
}