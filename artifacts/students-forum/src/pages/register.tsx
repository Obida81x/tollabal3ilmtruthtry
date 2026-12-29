import {GoogleOptions} from "@/components/GoogleOptions";
import { replaceLocalToken } from "@/lib/auth";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  useRegister,
  getGetCurrentUserQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Logo } from "@/components/Logo";
import { ArabesqueDivider, GeometricPattern } from "@/components/Pattern";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useSEO } from "@/hooks/use-seo";
import { useTranslation } from "@/lib/i18n";

export default function RegisterPage() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const register = useRegister();
  const { t, lang } = useTranslation();
  useSEO({
    titleAr: "إنشاء حساب | مجتمع طلاب العلم الشرعي",
    titleEn: "Register | Tollabal3ilm Community",
    descAr: "انضم إلى مجتمع طلاب العلم الشرعي وكن جزءاً من مجلس أهل السنة والجماعة",
    descEn: "Join the Tollabal3ilm Community and become part of the Ahl al-Sunnah scholarly council",
    path: "/register",
  });
  const [form, setForm] = useState({
    username: "",
    displayName: "",
    email: "",
    password: "",
    gender: "",
    country: "",
    bio: "",
  });
  const [error, setError] = useState<string | null>(null);

  // بداية إرسال الرمز. تغيير البريد يبطل التحدي المعروض.
  const googlePending=new URLSearchParams(window.location.search).get("google")==="complete"
  const [googleEmail,linked]=useState("")
  const gmail=googleEmail.endsWith("@gmail.com")
  useEffect(()=>{if(!googlePending)return
    fetch("/api/google/signup",{cache:"no-store"}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{linked(d.email);setForm(old=>({...old,email:d.email}))}).catch(()=>setError("انتهت مهلة Google. أعد المحاولة من صفحة الدخول."))
  },[googlePending])
  const [challenge,setChallenge]=useState("");
  const [code,setCode]=useState("");
  const [sending,setSending]=useState(false);
  const ar=lang==="ar";
  const [deliveryError, setDeliveryError] = useState("");
  const [remaining, setRemaining] = useState(0);
  const codeField = useRef<HTMLInputElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => setRemaining(remaining - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);
  useEffect(() => {
    if (deliveryError || challenge) feedback.current?.scrollIntoView({block:"center"});
    if (challenge && !deliveryError) codeField.current?.focus({preventScroll:true});
  }, [challenge, deliveryError]);
  async function sendCode(){
    if (sending || remaining || register.isPending) return;
    setError(null);
    setDeliveryError("");
    setSending(true);
    try {
      const r = await fetch("/api/auth/register/code", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({email:form.email.trim()}),
      });
      if (r.status === 429) {
        setRemaining(60);
        setDeliveryError(ar ? "طلبات كثيرة. انتظر دقيقة، وإذا تكرر التنبيه انتظر 15 دقيقة." : "Too many attempts. Wait a minute, or 15 minutes if this continues.");
        return;
      }
      if (r.status === 400) {
        setDeliveryError(ar ? "راجع كتابة عنوان البريد الإلكتروني." : "Check your email address.");
        return;
      }
      if (!r.ok) {
        setDeliveryError(ar ? "تعذر إرسال الرمز من خدمة البريد. حاول لاحقًا." : "Email service unavailable. Please try later.");
        return;
      }
      const data = await r.json();
      if (!data?.challenge || typeof data.challenge !== "string") throw new Error();
      setChallenge(data.challenge);
      setCode("");
      setRemaining(60);
    } catch {
      setDeliveryError(ar ? "تعذّر تأكيد الإرسال. تأكد من الاتصال وحاول بعد دقيقة." : "Could not confirm sending. Check your connection and retry in a minute.");
    } finally {
      setSending(false);
    }
  }
  // نهاية إرسال الرمز
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.gender !== "male" && form.gender !== "female") {
      setError(t("register.selectGender"));
      return;
    }
    if((googlePending&&!googleEmail)||sending || register.isPending) return;
    if(!gmail&&!challenge){void sendCode();return}
    register.mutate(
      {
        data: {
          ...{challenge,code,linkGoogle:!!googleEmail}, username: form.username.trim(),
          displayName: form.displayName.trim(),
          email: form.email.trim(),
          password: form.password,
          gender: form.gender as "male" | "female",
          country: form.country.trim() || undefined,
          bio: form.bio.trim() || undefined,
        },
      },
      {
        onSuccess: async (data) => {
          replaceLocalToken((data as { token?: string }).token, true);
          queryClient.removeQueries({ type: "inactive" });
          await queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
          setLocation("/home");
        },
        onError: (err) => {
          setError(err instanceof Error ? err.message : t("register.failed"));
        },
      },
    );
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center px-4 py-10 relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        <GeometricPattern opacity={0.06} />
      </div>
      <div className="absolute top-4 right-4 z-10">
        <LanguageToggle variant="outline" />
      </div>
      <div className="relative w-full max-w-lg">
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
                {t("ar.joinMajlis")}
              </div>
              <h2
                className="text-2xl text-foreground"
                style={{ fontFamily: "var(--app-font-serif)" }}
              >
                {t("register.title")}
              </h2>
              <ArabesqueDivider className="mt-4" />
            </div>
            {googlePending?<p className="mb-4 rounded-xl bg-primary/10 p-4 text-sm leading-7" role="status">أهلًا بك! لا يوجد حساب لهذا البريد بعد. أكمل بياناتك واختر القسم وكلمة مرور للمنصة خلال عشر دقائق لربط حساب Google تلقائيًا.{gmail?" تم تأكيد بريدك من Google.":""}</p>:<GoogleOptions mode="login"/>}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="username">{t("register.username")}</Label>
                  <Input
                    id="username"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="abu_abdillah"
                    minLength={3}
                    maxLength={32}
                    required
                    autoComplete="username"
                    data-testid="input-register-username"
                  />
                </div>
                <div>
                  <Label htmlFor="displayName">{t("register.displayName")}</Label>
                  <Input
                    id="displayName"
                    value={form.displayName}
                    onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                    placeholder="Abu 'Abdillah"
                    minLength={2}
                    maxLength={60}
                    required
                    data-testid="input-register-display-name"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="email">{t("register.email")}</Label>
                <Input
                  id="email" readOnly={!!googleEmail}
                  type="email"
                  value={form.email}
                  disabled={sending} onChange={(e) => {setChallenge("");setCode("");setDeliveryError("");setRemaining(0);setForm({ ...form, email: e.target.value })}}
                  placeholder={t("register.emailPlaceholder")}
                  maxLength={254}
                  required
                  autoComplete="email"
                  data-testid="input-register-email"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {t("register.emailHint")}
                </p>
              </div>
              <div>
                <div hidden={gmail} ref={feedback} className="grid gap-2 mb-4 min-w-0">
                  <Button type="button" variant="outline" disabled={sending || register.isPending || !form.email.trim() || remaining > 0} onClick={sendCode}>
                    {sending ? (ar ? "جارٍ الإرسال…" : "Sending…")
                      : remaining ? (ar ? `إعادة الإرسال بعد ${remaining} ث` : `Retry in ${remaining}s`)
                      : challenge ? (ar ? "إعادة إرسال الرمز" : "Resend code")
                      : (ar ? "إرسال رمز التحقق" : "Send verification code")}
                  </Button>
                  {deliveryError && <p role="alert" className="text-sm text-destructive">{deliveryError}</p>}
                  {challenge && <>
                    <div role="status" className="rounded-xl bg-muted p-3 text-sm leading-6">
                      {ar ? "تم إرسال الرمز إلى" : "Code sent to"}
                      <bdi dir="ltr" className="block font-semibold break-all">{form.email.trim()}</bdi>
                      {ar ? "تأكد من العنوان وافحص البريد غير المرغوب فيه. ابحث عن «تأكيد بريدك في مجتمع طلبة العلم». استخدم آخر رمز خلال 10 دقائق." : "Check the address and spam folder. Use the latest code within 10 minutes."}
                    </div>
                    <Label htmlFor="signup-code">{ar ? "رمز التحقق" : "Verification code"}</Label>
                    <Input id="signup-code" ref={codeField} required dir="ltr" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e)=>setCode(e.target.value.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15)))}/>
                  </>}
                </div>
                <Label htmlFor="password">{t("register.password")}</Label>
                <Input
                  id="password"
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  minLength={6}
                  required
                  autoComplete="new-password"
                  data-testid="input-register-password"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {t("register.passwordHint")}
                </p>
              </div>
              <div>
                <Label>{t("register.iAmA")}</Label>
                <Select
                  value={form.gender}
                  onValueChange={(v) => setForm({ ...form, gender: v })}
                >
                  <SelectTrigger data-testid="select-gender">
                    <SelectValue placeholder={t("register.select")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="male" data-testid="option-gender-male">
                      {t("common.brother")}
                    </SelectItem>
                    <SelectItem value="female" data-testid="option-gender-female">
                      {t("common.sister")}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">
                  {t("register.genderHint")}
                </p>
              </div>
              <div>
                <Label htmlFor="country">{t("register.country")}</Label>
                <Input
                  id="country"
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                  placeholder={t("register.countryPlaceholder")}
                  data-testid="input-register-country"
                />
              </div>
              <div>
                <Label htmlFor="bio">{t("register.bio")}</Label>
                <Textarea
                  id="bio"
                  value={form.bio}
                  onChange={(e) => setForm({ ...form, bio: e.target.value })}
                  rows={3}
                  maxLength={280}
                  placeholder={t("register.bioPlaceholder")}
                  data-testid="input-register-bio"
                />
              </div>
              {error && (
                <div className="text-sm text-destructive" data-testid="text-register-error">
                  {error}
                </div>
              )}
              <Button
                type="submit"
                className="w-full"
                disabled={(googlePending&&!googleEmail)||register.isPending || sending || (!gmail&&!challenge && remaining > 0)}
                data-testid="button-register-submit"
              >
                {register.isPending
                  ? t("common.creatingAccount")
                  : t("common.createAccount")}
              </Button>
            </form>
            <p className="mt-6 text-sm text-center text-muted-foreground">
              {t("register.alreadyMember")}{" "}
              <Link href="/login" className="text-primary hover:underline" data-testid="link-to-login">
                {t("common.signIn")}
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
