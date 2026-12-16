import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandLogo({
  href = "/",
  compact = false,
  className,
}: {
  href?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 group", className)}>
      <div className="relative flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-900 via-indigo-700 to-violet-600 text-white shadow-sm ring-1 ring-white/15">
        <GraduationCap className="size-5 transition-transform group-hover:scale-105" />
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="text-base font-extrabold tracking-tight text-foreground">
            SYLLABRIX
          </span>
          <span className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase mt-0.5">
            Learn • Practice • Master
          </span>
        </div>
      )}
    </Link>
  );
}
