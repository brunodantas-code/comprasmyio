import { useEffect, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function useFinanceFullscreen() {
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!full) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector('[role="dialog"][data-state="open"], [role="listbox"], [role="menu"]')) setFull(false);
    };
    window.addEventListener("keydown", escape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", escape);
    };
  }, [full]);
  return { full, setFull };
}

export function FinanceFullscreenButton({ full, onToggle, label, className = "self-end" }: { full: boolean; onToggle: () => void; label: string; className?: string }) {
  return <Button variant="ghost" size="icon" className={className} aria-label={full ? `Sair de ${label} em tela cheia` : `Ver ${label} em tela cheia`} title={full ? "Sair da tela cheia" : "Tela cheia"} aria-pressed={full} onClick={onToggle}>{full ? <Minimize2 /> : <Maximize2 />}</Button>;
}
