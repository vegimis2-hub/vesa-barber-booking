import { useState } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function ShopImage({ src, alt, className, loading }: { src: string; alt: string; className?: string; loading?: "lazy" | "eager" }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src || failedSrc === src) return <span role="img" aria-label={alt} className={cn("flex items-center justify-center bg-secondary text-muted-foreground", className)}><ImageOff className="size-8" aria-hidden="true" /></span>;
  return <img src={src} alt={alt} className={className} loading={loading} onError={() => setFailedSrc(src)} />;
}