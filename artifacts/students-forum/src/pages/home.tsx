import { Link } from "wouter";
import { Users, Newspaper, BookOpen, Video, ArrowRight } from "lucide-react";
import { useAuth, useRequireAuth } from "@/lib/auth";
import {
  useGetDashboardSummary,
  getGetDashboardSummaryQueryKey,
} from "@workspace/api-client-react";
import { AppLayout } from "@/components/AppLayout";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PostCard } from "@/components/PostCard";
import { formatDateTime } from "@/lib/utils";
import { useSEO } from "@/hooks/use-seo";
import { useTranslation } from "@/lib/i18n";

export default function HomePage() {
  useRequireAuth();
  const { user } = useAuth();
  const { t, lang } = useTranslation();
  useSEO({
    titleAr: "اللوحة الرئيسية | مجتمع طلاب العلم الشرعي",
    titleEn: "Dashboard | Tollabal3ilm Community",
    descAr: "نظرة عامة على أحدث الفوائد والمجالس وإحصائيات مجتمع طلاب العلم الشرعي",
    descEn: "Overview of the latest benefits, scholarly sessions and community statistics",
    path: "/home",
  });
  const { data, isLoading } = useGetDashboardSummary({
    query: { queryKey: getGetDashboardSummaryQueryKey() },
  });

  const stats = [
    { icon: Users, labelKey: "home.stat.members", value: data?.memberCount ?? 0, key: "members" },
    { icon: Newspaper, labelKey: "home.stat.posts", value: data?.postCount ?? 0, key: "posts" },
    { icon: BookOpen, labelKey: "home.stat.books", value: data?.bookCount ?? 0, key: "books" },
    { icon: Video, labelKey: "home.stat.sittings", value: data?.meetingCount ?? 0, key: "meetings" },
  ];

  return (
    <AppLayout>
      <PageHeader
        title={
          user ? t("home.greeting", { name: user.displayName }) : t("common.welcome")
        }
        arabicLabel={t("ar.salam")}
        subtitle={t("home.subtitle")}
      />
      <div className="px-6 lg:px-10 py-8 max-w-5xl mx-auto space-y-8">
        <aside className="rounded-2xl border bg-card px-6 py-5 space-y-3">
          <h2 className="text-xl font-semibold">{lang==="ar"?"أهلًا بك في مجتمع طلبة العلم":"Welcome to our community"}</h2>
          <p>{lang==="ar"?"ابدأ بقراءة باب من كتاب، ثم شارك فائدة مع مصدرها.":"Read a chapter and share a takeaway with its source."}</p>
          <div className="flex flex-wrap gap-4 text-primary underline underline-offset-4">
            <Link href="/library">{t("nav.library")}</Link><Link href="/sessions">{t("nav.sessions")}</Link>
            <Link href="/feed">{t("nav.feed")}</Link>
            <a href="/about.html">{lang==="ar"?"عن المنصة وآداب المشاركة":"About and guidelines"}</a>
          </div></aside>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {stats.map((s) => {
            const Icon = s.icon;
            return (
              <Card key={s.key} data-testid={`card-stat-${s.key}`} className="border-card-border">
                <CardContent className="p-5">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-md bg-primary/10 text-primary flex items-center justify-center">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div
                        className="text-2xl font-semibold text-foreground"
                        data-testid={`text-stat-${s.key}`}
                      >
                        {isLoading ? "—" : s.value}
                      </div>
                      <div className="text-xs text-muted-foreground uppercase tracking-wide">
                        {t(s.labelKey)}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2
                className="text-xl text-foreground"
                style={{ fontFamily: "var(--app-font-serif)" }}
              >
                {t("home.recentBenefits")}
              </h2>
              <Button asChild variant="ghost" size="sm" className="gap-1" data-testid="button-view-all-feed">
                <Link href="/feed">
                  {t("home.viewFeed")}{" "}
                  <ArrowRight
                    className={lang === "ar" ? "h-4 w-4 rotate-180" : "h-4 w-4"}
                  />
                </Link>
              </Button>
            </div>
            {isLoading && (
              <div className="space-y-3">
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-32 w-full" />
              </div>
            )}
            {data?.recentPosts?.map((p) => <PostCard key={p.id} post={p} />)}
            {!isLoading && data?.recentPosts?.length === 0 && (
              <Card className="border-card-border">
                <CardContent className="p-6 text-center text-muted-foreground">
                  {t("home.noPostsYet")}
                </CardContent>
              </Card>
            )}
          </div>

          <div className="space-y-4">
            <h2
              className="text-xl text-foreground"
              style={{ fontFamily: "var(--app-font-serif)" }}
            >
              {t("home.upcomingSittings")}
            </h2>
            {isLoading && <Skeleton className="h-24 w-full" />}
            {data?.upcomingMeetings?.map((m) => (
              <Link key={m.id} href={`/sessions/${m.id}`} data-testid={`link-upcoming-meeting-${m.id}`}
                  className="block group">
                  <Card className="border-card-border hover:border-primary transition-colors">
                    <CardContent className="p-4">
                      <div className="text-xs text-secondary uppercase tracking-wide mb-1">
                        {formatDateTime(m.scheduledFor, lang === "ar" ? "ar" : undefined, t("common.tba"))}
                      </div>
                      <div className="font-medium text-foreground group-hover:text-primary transition-colors">
                        {m.title}
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {m.scholar}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
            ))}
            {!isLoading && data?.upcomingMeetings?.length === 0 && (
              <Card className="border-card-border">
                <CardContent className="p-4 text-center text-sm text-muted-foreground">
                  {t("home.noLiveScheduled")}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
