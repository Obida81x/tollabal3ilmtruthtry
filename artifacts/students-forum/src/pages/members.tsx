import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { customFetch, type User } from "@workspace/api-client-react";
import { Link } from "wouter";
import { FiSearch as Search, FiUsers as Users } from "react-icons/fi";
import { useRequireAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { AppLayout } from "@/components/AppLayout";
import { InitialsAvatar } from "@/components/InitialsAvatar";

// بداية البحث. لا نطلب دليلاً كاملاً للحسابات العادية.
export default function MembersPage() {
  const user = useRequireAuth(),
    admin = !!(user?.isAdmin || user?.isMainAdmin),
    ar = useTranslation().lang === "ar";
  const [term, search] = useState(""),
    [query, set] = useState(""),
    [gender, filter] = useState("");
  const text = term.trim().replace(/^@/, "").trim();
  useEffect(() => {
    const timer = setTimeout(() => set(text), 250);
    return () => clearTimeout(timer);
  }, [text]);
  const enabled = !!user && (admin || !!query) && text === query;
  const q = useQuery({
    queryKey: ["people", user?.id, admin, user?.gender, gender, query],
    enabled,
    gcTime: 0,
    queryFn: ({ signal }) =>
      customFetch<User[]>(
        "/api/users?q=" +
          encodeURIComponent(query) +
          (gender ? "&gender=" + gender : ""),
        { signal, cache: "no-store" },
      ),
  });
  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl px-4 py-6 space-y-5">
        <h1 className="text-2xl font-semibold flex gap-3 items-center">
          {admin ? <Users /> : <Search />}
          {admin ? (ar ? "الأعضاء" : "Members") : ar ? "البحث" : "Search"}
        </h1>
        <label className="flex gap-2 rounded-full px-4 py-3 bg-muted items-center focus-within:ring-2 ring-primary">
          <Search size={18} />
          <input
            aria-label="بحث"
            placeholder={
              ar
                ? "الاسم أو اسم المستخدم أو البلد"
                : "Name, username or country"
            }
            type="search"
            maxLength={100}
            className="w-full bg-transparent outline-none"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {admin && (
          <div className="flex gap-2">
            {["", "male", "female"].map((v, i) => (
              <button
                className={
                  "px-4 rounded-full py-2 text-sm " +
                  (gender === v
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted")
                }
                aria-pressed={gender === v}
                onClick={() => filter(v)}
                key={v}
              >
                {
                  (ar
                    ? ["الكل", "الإخوة", "الأخوات"]
                    : ["All", "Brothers", "Sisters"])[i]
                }
              </button>
            ))}
          </div>
        )}
        {!admin && !text ? (
          <p className="text-muted-foreground text-center py-10">
            {ar ? "اكتب للبحث في قسمك" : "Search within your section"}
          </p>
        ) : !enabled || q.isLoading ? (
          "…"
        ) : q.isError ? (
          <button onClick={() => q.refetch()}>
            تعذّر البحث. إعادة المحاولة
          </button>
        ) : !q.data?.length ? (
          <p className="text-center py-10">
            {ar ? "لا توجد نتائج" : "No matches"}
          </p>
        ) : (
          <div className="divide-y rounded-3xl border bg-card">
            {q.data.map((u) => (
              <div key={u.id} className="flex items-center p-4 gap-3">
                <Link
                  href={"/profile/" + u.id}
                  className="flex gap-3 items-center flex-1 min-w-0"
                >
                  <InitialsAvatar
                    src={u.avatarUrl}
                    name={u.displayName}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <h2 className="font-semibold truncate">{u.displayName}</h2>
                    <div className="text-muted-foreground text-sm truncate">
                      <bdi>@{u.username}</bdi>
                      {u.country && " · " + u.country}
                    </div>
                  </div>
                </Link>
                {u.id !== user?.id && u.gender === user?.gender && (
                  <Link
                    className="bg-muted text-primary px-3 py-2 rounded-full text-sm"
                    href={"/messages/" + u.id}
                  >
                    {ar ? "مراسلة" : "Chat"}
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
// نهاية البحث
