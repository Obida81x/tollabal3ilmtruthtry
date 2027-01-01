import { Link, useLocation } from "wouter";
import { useEffect } from "react";
import { FiArrowRight as ArrowRight, FiBookOpen as BookOpen, FiUsers as Users, FiVideo as Video, FiClipboard as GraduationCap } from "react-icons/fi";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Logo } from "@/components/Logo";
import { GeometricPattern, ArabesqueDivider } from "@/components/Pattern";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useAuth } from "@/lib/auth";
import { useSEO } from "@/hooks/use-seo";
import { useTranslation } from "@/lib/i18n";

export default function LandingPage() {
  const { user, isLoading } = useAuth();
  const [, setLocation] = useLocation();
  const { t, lang } = useTranslation();
  useSEO({
    titleAr: "مجتمع طلبة العلم | دروس ومجالس وكتب شرعية",
    titleEn: "مجتمع طلبة العلم | Tollab Al3ilm Community",
    descAr: "مجتمع طلبة العلم منصة عربية لطلاب العلم الشرعي على منهج السلف الصالح. انضم إلى حلقات النقاش، وتابع المجالس المباشرة، وتصفّح المكتبة والفتاوى.",
    descEn: "Islamic knowledge community following the Salafi methodology — fatwas, lessons, books and live scholarly sessions",
    path: "/",
  });

  useEffect(() => {
    if (!isLoading && user) setLocation("/home");
  }, [user, isLoading, setLocation]);

  const features = [
    {
      icon: BookOpen,
      titleKey: "landing.feature.libraryTitle",
      bodyKey: "landing.feature.libraryBody",
      key: "library",
    },
    {
      icon: Video,
      titleKey: "landing.feature.sittingsTitle",
      bodyKey: "landing.feature.sittingsBody",
      key: "sittings",
    },
    {
      icon: Users,
      titleKey: "landing.feature.halaqahTitle",
      bodyKey: "landing.feature.halaqahBody",
      key: "halaqah",
    },
    {
      icon: GraduationCap,
      titleKey: "landing.feature.testsTitle",
      bodyKey: "landing.feature.testsBody",
      key: "tests",
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="px-3 sm:px-6 lg:px-10 py-5 gap-2 flex-wrap flex items-center justify-between max-w-7xl mx-auto">
        <Logo />
        <div className="flex items-center gap-2 max-sm:gap-1">
          <LanguageToggle />
          <Button asChild variant="ghost" className="max-sm:px-1 max-sm:text-xs" data-testid="button-landing-login">
            <Link href="/login">{t("common.signIn")}</Link>
          </Button>
          <Button asChild className="max-sm:px-2 max-sm:text-xs" data-testid="button-landing-register">
            <Link href="/register">{t("common.createAccount")}</Link>
          </Button>
        </div>
      </header>

      <section className="relative px-6 lg:px-10 pt-12 pb-24 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <GeometricPattern opacity={0.035} />
        </div>
        <div className="relative max-w-5xl mx-auto text-center">
          <div
            className="text-secondary text-2xl lg:text-3xl mb-4"
            style={{ fontFamily: "var(--app-font-serif)" }}
            data-testid="text-hero-arabic"
          >
            {lang === "ar" ? "Tollab Al3ilm" : "مجتمع طلبة العلم"}
          </div>
          <h1
            className="text-3xl sm:text-4xl lg:text-6xl font-bold leading-[1.5] text-foreground"
            style={{ fontFamily: "var(--app-font-serif)" }}
            data-testid="text-hero-title"
          >
            {lang === "ar" ? "مجتمع طلبة العلم" : t("landing.heroTitleLine1")}
            <br />
            <span className="text-primary">
              {lang === "ar" ? "على منهج السلف الصالح" : t("landing.heroTitleLine2")}
            </span>
          </h1>
          <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto">
            {t("landing.heroBody")}
          </p>
          <ArabesqueDivider className="my-10 max-w-md mx-auto" />
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="gap-2 bg-gold text-gold-foreground border-transparent font-bold" data-testid="button-hero-join">
              <Link href="/register">
                {t("landing.enterMajlis")}{" "}
                <ArrowRight className={lang === "ar" ? "h-4 w-4 rotate-180" : "h-4 w-4"} />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg"><Link href="/download">{t("nav.download")}</Link></Button>
            <Button asChild size="lg" variant="outline" data-testid="button-hero-login">
              <Link href="/login">{t("landing.iHaveAccount")}</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="px-6 lg:px-10 py-16 bg-card/40">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <div
              className="text-secondary text-xl mb-2"
              style={{ fontFamily: "var(--app-font-serif)" }}
            >
              {t("ar.whatYoullFind")}
            </div>
            <h2
              className="text-3xl text-foreground"
              style={{ fontFamily: "var(--app-font-serif)" }}
            >
              {t("landing.featuresHeading")}
            </h2>
          </div>
          <div className="grid md:grid-cols-2 gap-5">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <Card
                  key={f.key}
                  className="border-card-border"
                  data-testid={`card-feature-${f.key}`}
                >
                  <CardContent className="p-6 flex gap-4">
                    <div className="h-12 w-12 rounded-md bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                      <Icon className="h-6 w-6" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-lg mb-1">{t(f.titleKey)}</h3>
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {t(f.bodyKey)}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      <section className="px-6 lg:px-10 py-20">
        <div className="max-w-3xl mx-auto text-center">
          <blockquote
            className="text-2xl text-foreground leading-relaxed"
            style={{ fontFamily: "var(--app-font-serif)" }}
            data-testid="text-quote"
          >
            {t("landing.quote")}
          </blockquote>
          <div className="mt-3 text-sm text-muted-foreground">
            {t("landing.quoteSource")}
          </div>
          <ArabesqueDivider className="mt-10 max-w-sm mx-auto" />
          <Button asChild size="lg" className="mt-10" data-testid="button-cta-bottom">
            <Link href="/register">{t("landing.beginJourney")}</Link>
          </Button>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-6 pb-16 leading-8">
        <h2 className="text-2xl font-bold mb-5">{lang === "ar" ? "كيف أبدأ في مجتمع طلبة العلم؟" : "Getting started with Tollab Al3ilm"}</h2>
        <p>{lang === "ar" ? "بعد إنشاء حسابك، اختر مجلسًا علميًا من جدول الدروس. ابحث عن الكتاب في مكتبة تراث، واقرأ منه قبل المجلس، ثم شارك ما تعلّمته في حلقتك. وللمراجعة، جرّب اختبارات العقيدة والحديث والفقه." : "Create an account and choose a session from the schedule. Look up the book in the Turath library, read ahead, then share your notes with your study circle. Review what you learned with quizzes on creed, hadith and fiqh."}</p>
        <div className="flex flex-wrap gap-5 mt-4 text-primary underline underline-offset-4">
          <a href="/about.html">{lang === "ar" ? "آداب المشاركة في الحلقات" : "Study circle guidelines"}</a>
          <Link href="/download">{lang === "ar" ? "تثبيت التطبيق على أندرويد وآيفون" : "Install on Android or iPhone"}</Link>
        </div>
      </section>

      <footer className="border-t border-border py-6 text-center text-xs text-muted-foreground">
        {/* بداية روابط تعريف التطبيق العامة */}
        <p className="px-4 mb-3 leading-6">Tollab Al3ilm · {lang === "ar" ? "نستخدم خدمات Google عند تفعيلها لتأكيد البريد وإرسال الرموز وربط الحساب وإنشاء مجالس Meet." : "When enabled, Google services support verification emails, account linking and Meet sessions."}</p>
        <nav className="flex justify-center flex-wrap gap-5 mb-4 text-sm text-primary underline underline-offset-4">
          <a href="/about.html">{lang==="ar"?"عن المنصة وآداب المشاركة":"About and guidelines"}</a>
          <a href="/privacy.html">{lang === "ar" ? "سياسة الخصوصية" : "Privacy policy"}</a>
          <a href="/terms.html">{lang === "ar" ? "شروط الاستخدام" : "Terms of service"}</a>
        </nav>
        {/* نهاية روابط تعريف التطبيق */}
        {t("app.footer")}
      </footer>
    </div>
  );
}
