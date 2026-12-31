import { useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { FiBookOpen, FiDownload, FiEye, FiEyeOff } from "react-icons/fi";
import { SectionSearch, useTerm } from "@/components/SectionSearch";
import { useRequireAuth } from "@/lib/auth";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n";
export type Entry = {
  id: number;
  title: string;
  category: string;
  author: string;
  pages: number;
  pdf: boolean;
};
type Results = { items: Entry[]; count: number; categories: string[] };
export function useTurath<T>(path: string, enabled: boolean) {
  return useQuery({
    queryKey: ["turath", path],
    enabled,
    queryFn: ({ signal }) => customFetch<T>("/api/turath" + path, { signal }),
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    retry: 1,
  });
}
export function Pending({
  retry,
  error,
}: {
  retry: () => void;
  error: boolean;
}) {
  const ar = useTranslation().lang === "ar";
  return (
    <div role="status" className="p-8 text-center space-y-3">
      {error ? (
        <>
          <p>
            {ar
              ? "تعذّر تحميل المحتوى من تراث."
              : "Could not load Turath content."}
          </p>
          <Button onClick={retry}>{ar ? "إعادة المحاولة" : "Retry"}</Button>
        </>
      ) : ar ? (
        "جارٍ التحميل من تراث…"
      ) : (
        "Loading from Turath…"
      )}
    </div>
  );
}
export default function LibraryPage() {
  const user = useRequireAuth(),
    ar = useTranslation().lang === "ar";
  return (
    <AppLayout>
      {user && (
        <Catalog
          main={!!(user.isAdmin && user.isMainAdmin)}
          key={user.id}
          storage={"turath-search-" + user.id}
          ar={ar}
        />
      )}
    </AppLayout>
  );
}
function Catalog({
  storage,
  ar,
  main,
}: {
  storage: string;
  ar: boolean;
  main: boolean;
}) {
  const [privateView, toggleHidden] = useState(false),
    [busy, lock] = useState(false),
    [message, notify] = useState("");
  const hidden = main && privateView;
  const client = useQueryClient();

  const [saved] = useState(() => {
    try {
      return new URLSearchParams(sessionStorage.getItem(storage) || "");
    } catch {
      return new URLSearchParams();
    }
  });
  const search = useTerm(saved.get("q") || "");
  const [cat, category] = useState(saved.get("cat") || ""),
    [pdf, toggle] = useState(saved.get("pdf") === "1"),
    [offset, move] = useState(Number(saved.get("offset")) || 0);
  const params = new URLSearchParams({
    q: search.term,
    cat,
    pdf: pdf ? "1" : "0",
    offset: String(offset),
  }).toString();
  useEffect(() => {
    try {
      if (!hidden) sessionStorage.setItem(storage, params);
    } catch {}
  }, [storage, params, hidden]);
  const { data, isError, refetch } = useTurath<Results>(
    (hidden ? "/manage/hidden" : "") + "?" + params,
    true,
  );
  async function change(b: Entry) {
    const label = hidden
      ? ar
        ? "إعادة إظهار"
        : "Restore"
      : ar
        ? "إخفاء من المنصة"
        : "Hide across the platform";
    if (busy || !window.confirm(label + " «" + b.title + "»؟")) return;
    lock(true);
    notify("");
    try {
      await customFetch("/api/turath/manage/" + b.id, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hidden: !hidden }),
      });
      if (data?.items.length === 1 && offset > 0) move(offset - 20);
      await client.invalidateQueries({ queryKey: ["turath"] });
      notify(
        hidden
          ? ar
            ? "تمت إعادة الكتاب للمكتبة"
            : "Book restored"
          : ar
            ? "تم إخفاء الكتاب"
            : "Book hidden",
      );
    } catch {
      notify(
        ar
          ? "تعذّر حفظ التغيير. حاول مجددًا."
          : "Could not save changes. Please retry.",
      );
    } finally {
      lock(false);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="flex items-center gap-3 font-bold text-3xl text-primary">
        <FiBookOpen />
        {ar ? "مكتبة تراث" : "Turath Library"}
      </h1>
      <div className="bg-card border rounded-2xl p-4">
        {main && (
          <div className="mb-4 flex flex-wrap gap-2 items-center">
            <Button
              variant={hidden ? "secondary" : "default"}
              disabled={busy}
              onClick={() => {
                toggleHidden(false);
                category("");
                move(0);
                toggle(false);
                search.set("");
                notify("");
              }}
            >
              <FiEye />
              {ar ? "الكتب الظاهرة" : "Visible books"}
            </Button>
            <Button
              variant={hidden ? "default" : "secondary"}
              disabled={busy}
              onClick={() => {
                toggleHidden(true);
                category("");
                move(0);
                toggle(false);
                search.set("");
                notify("");
              }}
            >
              <FiEyeOff />
              {ar ? "الكتب المخفية" : "Hidden books"}
            </Button>
            <span role="status" className="text-sm">
              {message}
            </span>
          </div>
        )}
        <SectionSearch
          kind="books"
          search={{
            ...search,
            set: (v) => {
              move(0);
              search.set(v);
            },
          }}
        />
        <div className="flex flex-wrap gap-4 items-center">
          <select
            className="min-w-0 flex-1 border rounded-xl bg-background p-2"
            aria-label={ar ? "التصنيف" : "Category"}
            value={cat}
            onChange={(e) => {
              category(e.target.value);
              move(0);
            }}
          >
            <option value="">{ar ? "كل التصنيفات" : "All categories"}</option>
            {(data?.categories || (cat ? [cat] : [])).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={pdf}
              onChange={(e) => {
                toggle(e.target.checked);
                move(0);
              }}
            />
            {ar ? "متاح بصيغة PDF" : "PDF available"}
          </label>
        </div>
      </div>
      {!data ? (
        <Pending error={isError} retry={refetch} />
      ) : (
        <>
          <p role="status" className="text-muted-foreground">
            {data.count
              ? (ar ? "عدد النتائج " : "Results ") +
                data.count.toLocaleString(ar ? "ar" : "en")
              : ar
                ? "لا توجد نتائج. جرّب تغيير البحث أو التصنيف."
                : "No results. Try another search or category."}
          </p>
          <div className="grid md:grid-cols-2 gap-3">
            {data.items.map((b) => {
              const card = (
                <>
                  <div className="flex justify-between gap-2 text-primary text-sm">
                    <span>{b.category}</span>
                    {b.pdf && (
                      <span className="flex items-center gap-1">
                        <FiDownload /> PDF
                      </span>
                    )}
                  </div>
                  <h2 className="font-bold text-xl">{b.title}</h2>
                  <p className="text-muted-foreground">
                    {b.author} · {b.pages} {ar ? "صفحة" : "pages"}
                  </p>
                </>
              );
              return (
                <div
                  key={b.id}
                  className="flex flex-col bg-card border rounded-2xl p-5 hover:border-primary transition-colors gap-3"
                >
                  {hidden ? (
                    <div dir="rtl" className="space-y-2">
                      {card}
                    </div>
                  ) : (
                    <Link
                      href={"/library/turath/" + b.id}
                      dir="rtl"
                      className="space-y-2 flex-1"
                    >
                      {card}
                    </Link>
                  )}
                  {main && (
                    <Button
                      variant="secondary"
                      className="mt-auto"
                      disabled={busy}
                      onClick={() => change(b)}
                    >
                      {hidden ? <FiEye /> : <FiEyeOff />}
                      {hidden
                        ? ar
                          ? "إعادة إظهار"
                          : "Restore"
                        : ar
                          ? "إخفاء الكتاب"
                          : "Hide book"}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
          {data.count > 20 && (
            <div className="flex justify-center gap-4 items-center">
              <Button
                disabled={!offset}
                onClick={() => {
                  move(offset - 20);
                  window.scrollTo(0, 0);
                }}
              >
                {ar ? "السابق" : "Previous"}
              </Button>
              <span dir="ltr">
                {offset / 20 + 1} / {Math.ceil(data.count / 20)}
              </span>
              <Button
                disabled={offset + 20 >= data.count}
                onClick={() => {
                  move(offset + 20);
                  window.scrollTo(0, 0);
                }}
              >
                {ar ? "التالي" : "Next"}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
