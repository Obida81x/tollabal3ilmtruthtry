import {useState} from "react";
import { initials, cn } from "@/lib/utils";

type Props = {
  src?:string|null;name: string;
  className?: string;
  size?: "sm" | "md" | "lg" | "xl";
  testId?: string;
};

const sizeMap = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-12 w-12 text-base",
  xl: "h-16 w-16 text-lg",
};

export function InitialsAvatar({ src,name, className, size = "md", testId }: Props) {
  const [failed,fail]=useState("")
  if(src&&src!==failed&&/^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\//.test(src))return <img referrerPolicy="no-referrer" loading="lazy" alt={name} src={src} data-testid={testId} onError={()=>fail(src)} className={cn("rounded-full object-cover shrink-0 ring-1 ring-border/50",sizeMap[size],className)}/>
  return (
    <div
      data-testid={testId}
      className={cn(
        "flex items-center justify-center rounded-full font-medium select-none",
        "bg-gradient-to-br from-primary to-secondary text-primary-foreground",
        "ring-1 ring-border/50 shadow-sm",
        sizeMap[size],
        className,
      )}
      aria-hidden
    >
      <span style={{ fontFamily: "var(--app-font-serif)" }}>
        {initials(name) || "?"}
      </span>
    </div>
  );
}
