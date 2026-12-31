import { Link, useRoute } from "wouter";
import { useEffect, useState } from "react";
import { FiDownload, FiBookOpen } from "react-icons/fi";
import { useRequireAuth } from "@/lib/auth";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { matches } from "@/components/SectionSearch";
import { useTranslation } from "@/lib/i18n";
import { type Entry, useTurath, Pending } from "./library";
type Book = Entry & {
  info: string;
  toc: { page: number; title: string }[];
  parts: string[];
};
type Page = { heading: string; text: string; volume: string; printed: string };
export default function BookDetailPage() {
  const user = useRequireAuth(),
    ar = useTranslation().lang === "ar";
  const [, params] = useRoute("/library/turath/:id");
  const id = Number(params?.id);
  const { data, isError, refetch } = useTurath<Book>("/" + id, !!user);
  const storage = "turath-" + user?.id + "-" + id;
  return (
    <AppLayout>
      <div className="max-w-3xl mx-auto space-y-4">
        <Link
          className="inline-flex items-center gap-2 text-primary font-bold"
          href="/library"
        >
          <FiBookOpen />
          {ar ? "مكتبة تراث" : "Turath Library"}
        </Link>
        {data ? (
          <Reader key={storage} book={data} storage={storage} ar={ar} />
        ) : (
          <Pending error={isError} retry={refetch} />
        )}
      </div>
    </AppLayout>
  );
}
function Reader({
  book: b,
  storage,
  ar,
}: {
  book: Book;
  storage: string;
  ar: boolean;
}) {
  const [n, set] = useState(() => {
    try {
      return Math.min(
        b.pages,
        Math.max(1, Number(localStorage.getItem(storage)) || 1),
      );
    } catch {
      return 1;
    }
  });
  const [value, edit] = useState(String(n)),
    [font, size] = useState(23),
    [filter, search] = useState("");
  const { data, isError, refetch } = useTurath<Page>(
    "/" + b.id + "/page/" + n,
    true,
  );
  useEffect(() => {
    if (data)
      try {
        localStorage.setItem(storage, String(n));
      } catch {}
  }, [data, n, storage]);
  const go = (p: number) => {
    if (Number.isInteger(p) && p >= 1 && p <= b.pages) {
      set(p);
      edit(String(p));
      window.scrollTo(0, 0);
    } else edit(String(n));
  };
  const controls = (
    <div className="flex items-center justify-between gap-2">
      <Button disabled={n === 1} onClick={() => go(n - 1)}>
        {ar ? "السابق" : "Previous"}
      </Button>
      <span dir="ltr">
        {n} / {b.pages}
      </span>
      <Button disabled={n === b.pages} onClick={() => go(n + 1)}>
        {ar ? "التالي" : "Next"}
      </Button>
    </div>
  );
  return (
    <>
      <header className="space-y-2">
        <h1 dir="rtl" className="font-bold text-2xl">
          {b.title}
        </h1>
        <p dir="rtl" className="text-muted-foreground">
          {b.author} · {b.category}
        </p>
      </header>
      {b.info && (
        <details>
          <summary className="text-primary cursor-pointer">
            {ar ? "بطاقة الكتاب" : "Book information"}
          </summary>
          <p dir="rtl" className="whitespace-pre-line">
            {b.info}
          </p>
        </details>
      )}
      {!!b.toc.length && (
        <details>
          <summary className="text-primary cursor-pointer">
            {ar ? "فهرس الكتاب" : "Contents"}
          </summary>
          <Input
            className="my-2"
            placeholder={ar ? "ابحث في الفهرس" : "Search contents"}
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          <div className="max-h-64 overflow-auto" dir="rtl">
            {b.toc.map(
              (h, i) =>
                matches(filter, h.title) && (
                  <button
                    className="w-full text-start p-2 border-b hover:bg-muted"
                    key={i}
                    onClick={(e) => {
                      e.currentTarget
                        .closest("details")
                        ?.removeAttribute("open");
                      go(h.page);
                    }}
                  >
                    {h.page} · {h.title}
                  </button>
                ),
            )}
          </div>
        </details>
      )}
      {b.parts.length ? (
        <div className="flex flex-wrap gap-2 max-h-36 overflow-auto">
          {b.parts.map((_, i) => (
            <Button key={i} variant="secondary" asChild>
              <a download href={"/api/turath/" + b.id + "/pdf/" + (i + 1)}>
                <FiDownload />
                {ar ? "تحميل PDF" : "Download PDF"}{" "}
                {b.parts.length > 1 ? i + 1 : ""}
              </a>
            </Button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {ar
            ? "النسخة المصوّرة غير متاحة لهذا الكتاب."
            : "No PDF available for this book."}
        </p>
      )}
      <div className="flex justify-between gap-2 flex-wrap">
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            go(
              Number(
                value.replace(/[٠-٩۰-۹]/g, (x) => String(x.charCodeAt(0) & 15)),
              ),
            );
          }}
        >
          <Input
            className="w-20"
            aria-label={ar ? "الصفحة" : "Page"}
            inputMode="numeric"
            value={value}
            onChange={(e) => edit(e.target.value)}
          />
          <Button variant="secondary">{ar ? "انتقل" : "Go"}</Button>
        </form>
        <div className="flex gap-1" dir="ltr">
          {[-2, 2].map((d) => (
            <Button
              key={d}
              variant="secondary"
              onClick={() => size(Math.min(37, Math.max(17, font + d)))}
            >
              {d < 0 ? "A−" : "A+"}
            </Button>
          ))}
        </div>
      </div>
      {controls}
      {data ? (
        <article
          className="bg-card p-5 sm:p-8 border rounded-2xl break-words"
          dir="rtl"
          lang="ar"
        >
          <h2 className="font-bold text-primary mb-4">{data.heading}</h2>
          <p
            style={{
              fontFamily: "Amiri, serif",
              fontSize: font,
              lineHeight: 2,
            }}
            className="whitespace-pre-wrap"
          >
            {data.text}
          </p>
          <footer className="text-center text-muted-foreground">
            {data.volume && "ج " + data.volume}{" "}
            {data.printed && "ص " + data.printed}
          </footer>
        </article>
      ) : (
        <Pending error={isError} retry={refetch} />
      )}
      {data && controls}
    </>
  );
}
