import { useTranslation } from "@/lib/i18n";

type LogoProps = {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
};

export function Logo({ size = "md", showWordmark = true }: LogoProps) {
  const { t } = useTranslation();
  const dim = size === "sm" ? 28 : size === "lg" ? 56 : 40;
  return (
    <div className="flex items-center gap-2.5" data-testid="logo-app">
      <img
        src="/logo.png?v=2"
        alt={showWordmark ? "" : t("ar.studentsOfIlm")}
        width={dim}
        height={dim}
        style={{ borderRadius: "22%", objectFit: "cover", flexShrink: 0 }}
      />
      {showWordmark && (
        <div className="hidden sm:flex flex-col gap-1 leading-tight">
          <span
            className="font-bold text-base text-primary"
            style={{ fontFamily: "var(--app-font-sans)", direction: "rtl" }}
          >
            {t("ar.studentsOfIlm")}
          </span>
          <span className="text-[11px] text-muted-foreground tracking-wide">
            {t("app.name.en")}
          </span>
        </div>
      )}
    </div>
  );
}
