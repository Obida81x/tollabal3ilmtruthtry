import { useSyncExternalStore } from "react";
import { FiSun, FiMoon } from "react-icons/fi";
import { FiGlobe as Languages } from "react-icons/fi";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

type Props = {
  variant?: "ghost" | "outline";
  size?: "default" | "sm" | "lg" | "icon";
  className?: string;
};

function subscribe(update: () => void) {
  window.addEventListener("tollab-theme", update);
  return () => window.removeEventListener("tollab-theme", update);
}

export function LanguageToggle({
  variant = "ghost",
  size = "sm",
  className,
}: Props) {
  const { t, lang, toggleLang } = useI18n();
  const dark = useSyncExternalStore(subscribe, () => document.documentElement.classList.contains("dark"));
  const title = lang === "ar" ? "الوضع الداكن" : "Dark mode";
  return (
    <div className="inline-flex items-center gap-1 shrink-0">
    <Button type="button" variant={variant} size="icon" className="size-10"
      data-testid="button-theme" aria-label={title} title={title} aria-pressed={dark}
      onClick={() => window.dispatchEvent(new Event("tollab-toggle"))}>
      {dark ? <FiSun /> : <FiMoon />}
    </Button>
    <Button type="button"
      variant={variant}
      size={size}
      onClick={toggleLang}
      data-testid="button-language-toggle"
      className={className ?? "max-sm:px-2"}
      aria-label={t("common.languageToggleAria")}
    >
      <Languages className="h-4 w-4" />
      <span className="max-sm:sr-only">{t("common.languageLabel")}</span>
    </Button>
    </div>
  );
}
