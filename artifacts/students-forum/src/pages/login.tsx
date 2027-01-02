import {GoogleOptions} from "@/components/GoogleOptions";
import { replaceLocalToken } from "@/lib/auth";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import {
  useLogin,
  getCurrentUser,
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
  const { t, lang } = useTranslation();
  const ar = lang === "ar";
  const [checking, setChecking] = useState(false);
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
    if (checking || login.isPending) return;
    setError(null);
    login.mutate(
      { data: { username: username.trim(), password, rememberMe } },
      {
        onSuccess: async (data) => {
          replaceLocalToken((data as { token?: string }).token, rememberMe);
          // تحقق من وصول ملف الجلسة قبل مغادرة صفحة الدخول.
          setChecking(true);
          try {
            const queryKey = getGetCurrentUserQueryKey();
            await queryClient.cancelQueries({ queryKey });
            const current = await getCurrentUser({ cache: "no-store" });
            if (!current.user || current.user.id !== data.id) {
              setError(ar ? "لم تُحفظ جلسة الدخول. اسمح بملفات تعريف الارتباط لهذا الموقع ثم حاول مجددًا." : "Session not saved. Allow cookies for this site and try again.");
              return;
            }
            queryClient.removeQueries({ type: "inactive" });
            queryClient.setQueryData(queryKey, current);
            setLocation("/home");
          } catch {
            setError(ar ? "تعذّر تأكيد الجلسة. حدّث الصفحة وتحقق من اتصالك." : "Could not confirm your session. Refresh and check your connection.");
          } finally {
            setChecking(false);
          }
        },
        onError: (err) => {
          const status = err && typeof err === "object" && "status" in err ? err.status : 0;
          if (status === 429) return setError(t("security.limited"));
          if (status === 401 || status === 400) return setError(ar
            ? "تحقق من اسم المستخدم أو البريد وكلمة مرور المنصة. إذا سجّلت بجوجل، اختر المتابعة باستخدام Google."
            : "Check your username or email and platform password. If you registered with Google, use Google sign-in.");
          if (status === 403) return setError(ar ? "رفض الخادم طلب الدخول من هذا الرابط. جرّب الرابط السابق مؤقتًا." : "Sign-in blocked on this address. Try the previous site address.");
          setError(ar ? "تعذّر الاتصال بخدمة الدخول. انتظر دقيقة ثم حاول مجددًا." : "Sign-in service unavailable. Wait a minute and try again.");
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
                <Label htmlFor="username">{ar ? "اسم المستخدم أو البريد الإلكتروني" : "Username or email"}</Label>
                <Input
                  id="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t("login.usernamePlaceholder")}
                  required
                  autoFocus
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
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
                <div role="alert" className="text-sm text-destructive" data-testid="text-login-error">
                  {error}
                </div>
              )}
              <Button
                type="submit"
                className="w-full"
                disabled={login.isPending || checking}
                data-testid="button-login-submit"
              >
                {login.isPending || checking ? t("common.signingIn") : t("common.signIn")}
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
