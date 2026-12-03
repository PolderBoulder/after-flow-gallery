import { cn } from "@/lib/utils";

/** Typographic logo: "AFTER-FLOW." — the full stop carries the accent colour. */
export function Logo({ text = "AFTER-FLOW", imageUrl, className }: { text?: string; imageUrl?: string; className?: string }) {
  if (imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={imageUrl} alt={text} className={cn("h-7 w-auto", className)} />;
  }
  const clean = text.replace(/\.$/, "");
  return (
    <span className={cn("af-logo", className)} aria-label={`${clean}.`}>
      {clean}
      <span className="dot">.</span>
    </span>
  );
}
