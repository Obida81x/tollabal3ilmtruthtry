import {GoogleOptions} from "@/components/GoogleOptions";
import { replaceLocalToken } from "@/lib/auth";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import {
  useLogin,
  getGetCurrentUserQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Logo } from "@/components/Logo";
import { ArabesqueDivider, GeometricPattern } from "@/components/Pattern";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useSEO } from "@/hooks/use-seo";
import { useTranslation } from "@/lib/i18n";

export default function LoginPage() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const login = useLogin();
  const { t } = useTranslation();
  useSEO({
    titleAr: "تسجيل الدخول | مجتمع طلاب العلم الشرعي",
    titleEn: "Login | Tollabal3ilm Community",
    descAr: "سجّل دخولك إلى مجتمع طلاب العلم الشرعي للوصول إلى الفوائد والدروس والمجالس العلمية",
    descEn: "Sign in to Tollabal3ilm Community to access benefits, lessons, and scholarly sessions",
    path: "/login",
  });
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    login.mutate(
      { data: { username: username.trim(), password, rememberMe } },
      {
        onSuccess: async (data) => {
          replaceLocalToken((data as { token?: string }).token, rememberMe);
          queryClient.removeQueries({ type: "inactive" });
          await queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
          setLocation("/home");
        },
        onError: (err) => {
          setError(err && typeof err === "object" && "status" in err && err.status === 429 ? t("security.limited") : t("login.failed"));
        },
      },
    );
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center px-4 relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        <GeometricPattern opacity={0.06} />
      </div>
      <div className="absolute top-4 right-4 z-10">
        <LanguageToggle variant="outline" />
      </div>
      <div className="relative w-full max-w-md">
        <div className="text-center mb-6">
          <Link href="/" className="inline-block"><Logo /></Link>
        </div>
        <Card className="border-card-border">
          <CardContent className="p-8">
            <div className="text-center mb-6">
              <div
                className="text-secondary text-lg mb-1"
                style={{ fontFamily: "var(--app-font-serif)" }}
              >
                {t("ar.welcomeBack")}
              </div>
              <h2
                className="text-2xl text-foreground"
                style={{ fontFamily: "var(--app-font-serif)" }}
              >
                {t("login.welcomeBack")}
              </h2>
              <ArabesqueDivider className="mt-4" />
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="username">{t("login.username")}</Label>
                <Input
                  id="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t("login.usernamePlaceholder")}
                  required
                  autoFocus
                  autoComplete="username"
                  data-testid="input-login-username"
                />
              </div>
              <div>
                <Label htmlFor="password">{t("login.password")}</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  data-testid="input-login-password"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="rememberMe"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 accent-primary cursor-pointer"
                  data-testid="checkbox-remember-me"
                />
                <label htmlFor="rememberMe" className="text-sm text-muted-foreground cursor-pointer select-none">
                  {t("login.rememberMe")}
                </label>
              </div>
              {error && (
                <div className="text-sm text-destructive" data-testid="text-login-error">
                  {error}
                </div>
              )}
              <Button
                type="submit"
                className="w-full"
                disabled={login.isPending}
                data-testid="button-login-submit"
              >
                {login.isPending ? t("common.signingIn") : t("common.signIn")}
              </Button>
            </form>
            <GoogleOptions mode="login"/>
            <p className="mt-4 text-sm text-center">
              <Link
                href="/forgot-password"
                className="text-primary hover:underline"
                data-testid="link-to-forgot-password"
              >
                {t("login.forgotPassword")}
              </Link>
            </p>
            <p className="mt-2 text-sm text-center">
              <Link
                href="/support"
                className="text-muted-foreground hover:text-primary hover:underline text-xs"
                data-testid="link-to-support"
              >
                {t("login.loginProblems")}
              </Link>
            </p>
            <p className="mt-2 text-sm text-center text-muted-foreground">
              {t("login.newHere")}{" "}
              <Link href="/register" className="text-primary hover:underline" data-testid="link-to-register">
                {t("login.createAccountLink")}
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
