import { SectionSearch, useTerm } from "@/components/SectionSearch";
import { useState, type ComponentProps } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { customFetch } from "@workspace/api-client-react";
import { LayoutGrid, Rows3 } from "lucide-react";
import { FiMic as Mic, FiVideo as Video } from "react-icons/fi";
import { PostCard } from "./PostCard";
import { useTranslation } from "@/lib/i18n";
type Page = {
  posts: ComponentProps<typeof PostCard>["post"][];
  next: number | null;
};
// بداية عرض منشوراتي
export function ProfilePosts({ id }: { id: number }) {
  const [grid, choose] = useState(true),
    ar = useTranslation().lang === "ar";
  const search = useTerm();
  const q = useInfiniteQuery({
    queryKey: ["profilePosts", id, search.term],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      customFetch<Page>(
        "/api/profile/posts?q=" + encodeURIComponent(search.term) + (pageParam ? "&before=" + pageParam : ""),
        { signal },
      ),
    getNextPageParam: (p) => p.next,
  });
  const posts = q.data?.pages.flatMap((p) => p.posts) ?? [];
  return (
    <section className="space-y-3 mt-6">
      <SectionSearch kind="profile" search={search}/>
      <div className="flex gap-2 items-center">
        <h2 className="font-semibold text-lg flex-1">
          {ar ? "منشوراتي" : "My posts"}
        </h2>
        <button
          aria-label="شبكة"
          className="tool-dot"
          aria-pressed={grid}
          onClick={() => choose(true)}
        >
          <LayoutGrid size={18} />
        </button>
        <button
          aria-label="قائمة"
          className="tool-dot"
          aria-pressed={!grid}
          onClick={() => choose(false)}
        >
          <Rows3 size={18} />
        </button>
      </div>
      {q.isError ? (
        <button onClick={() => q.refetch()}>
          تعذّر تحميل المنشورات. إعادة المحاولة
        </button>
      ) : q.isLoading ? (
        "…"
      ) : !posts.length && search.term ? <p>{ar ? "لا توجد نتائج مطابقة" : "No matching results"}</p> : !posts.length ? (
        <Link href="/home" className="block text-center p-6 rounded-2xl border">
          {ar ? "شارك أول فائدة" : "Share your first post"}
        </Link>
      ) : grid ? (
        <div className="grid grid-cols-3 gap-1.5">
          {posts.map((post) => (
            <Link
              key={post.id}
              href={"/benefit/" + post.id}
              className="relative rounded-xl overflow-hidden aspect-square bg-primary text-primary-foreground flex items-center justify-center"
            >
              {post.imageUrl ? (
                <img
                  loading="lazy"
                  className="w-full h-full object-cover"
                  alt={post.content}
                  src={post.imageUrl}
                />
              ) : (
                <div className="px-2 text-center text-xs sm:text-lg leading-relaxed">
                  {post.audioUrl ? (
                    <Mic className="mx-auto mb-1" size={18} />
                  ) : post.videoUrl ? (
                    <Video className="mx-auto mb-1" size={18} />
                  ) : null}
                  <span className="line-clamp-3 break-all">{post.content}</span>
                </div>
              )}
            </Link>
          ))}
        </div>
      ) : (
        posts.map((p) => <PostCard key={p.id} post={p} />)
      )}
      {q.hasNextPage && (
        <button
          className="w-full py-3 text-primary"
          disabled={q.isFetchingNextPage}
          onClick={() => q.fetchNextPage()}
        >
          {ar ? "عرض المزيد" : "Show more"}
        </button>
      )}
    </section>
  );
}
// نهاية عرض منشوراتي
