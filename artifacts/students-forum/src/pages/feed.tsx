import { SectionSearch, useTerm } from "@/components/SectionSearch";
import {useEffect} from "react";import {sharedLink} from "@/lib/auth";
import {Attach,type FileInfo} from "@/components/SocialTools";
import { useState } from "react";
import {
  customFetch, type Post,
  useCreatePost,
  getListPostsQueryKey,
} from "@workspace/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth, useRequireAuth } from "@/lib/auth";
import { AppLayout } from "@/components/AppLayout";
import { PageHeader } from "@/components/PageHeader";
import { PostCard } from "@/components/PostCard";
import { StoryTray } from "@/components/StoryTray";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { InitialsAvatar } from "@/components/InitialsAvatar";
import { MediaUploadButton } from "@/components/MediaUploadButton";
import { useSEO } from "@/hooks/use-seo";
import { useTranslation } from "@/lib/i18n";
import type { UploadResult } from "@/lib/upload";

export default function FeedPage() {
  useRequireAuth();
  const { user } = useAuth();
  useEffect(()=>{if(user&&location.pathname==="/home"&&!location.search){const dest=sharedLink();if(dest!=="/home")location.replace(dest)}},[user]);
  const { t, lang } = useTranslation();
  useSEO({
    titleAr: "الفوائد | مجتمع طلاب العلم الشرعي",
    titleEn: "Benefits Feed | Tollabal3ilm Community",
    descAr: "فوائد علمية من أعضاء مجلس طلاب العلم — شارك فائدة أو سؤالاً لتعم الفائدة على الإخوة والأخوات",
    descEn: "Scholarly benefits shared by members — share knowledge, a hadith or a question for the community",
    path: "/home",
  });
  const queryClient = useQueryClient();
  const search = useTerm();
  const { data: posts, isLoading,isError,refetch } = useQuery({
    queryKey: [...getListPostsQueryKey(), user?.id, search.term],
    queryFn: ({ signal }) => customFetch<Post[]>("/api/posts" + (search.term ? "?q="+encodeURIComponent(search.term) : ""), {signal}),
  });
  const create = useCreatePost();
  const [content, setContent] = useState("");
  const [media, setMedia] = useState<FileInfo | null>(null);const [busy,wait]=useState(false),[serial,bump]=useState(0);

  const handlePost = () => {
    if (busy||(!content.trim()&&!media)) return;
    create.mutate(
      {
        data: {
          content: content.trim()||(media?.kind==="audio"?"فائدة صوتية":media?.kind==="video"?"فيديو":"صورة"),
          imageUrl: media?.kind === "image" ? media.url : null,
          videoUrl: media?.kind === "video" ? media.url : null,
          audioUrl: media?.kind === "audio" ? media.url : null,
        },
      },
      {
        onSuccess: () => {
          setContent("");
          setMedia(null);bump(x=>x+1);
          queryClient.invalidateQueries({ queryKey: getListPostsQueryKey() });
          queryClient.invalidateQueries({queryKey:["profilePosts"]});
        },
      },
    );
  };

  return (
    <AppLayout>
      <div className="px-3 sm:px-6 py-4 max-w-2xl mx-auto space-y-4">
        <SectionSearch kind="posts" search={search}/>
        <StoryTray/>
        {user && (
          <Card className="border-card-border" data-testid="card-composer">
            <CardContent className="p-3 sm:p-5">
              <div className="flex gap-3">
                <InitialsAvatar src={user.avatarUrl} name={user.displayName} size="md" />
                <div className="flex-1 min-w-0 space-y-2">
                  <Textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder={t("feed.composerPlaceholder")}
                    rows={2} disabled={create.isPending} className="min-h-14 resize-none bg-muted/40 rounded-2xl"
                    maxLength={2000}
                    data-testid="input-post-content"
                  />
                  <div className="flex flex-wrap justify-between gap-2 items-center">
                    <Attach audio={user.gender==="male"} key={serial} onChange={setMedia} onBusy={wait} disabled={create.isPending}/>
                    <Button
                      onClick={handlePost}
                      disabled={busy||(!content.trim()&&!media)||create.isPending}
                      data-testid="button-submit-post"
                    >
                      {create.isPending ? t("common.posting") : t("common.post")}
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {create.isError&&<p role="alert">تعذّر النشر، حاول مجددًا</p>}
        {isError&&<Button variant="outline" onClick={()=>refetch()}>تعذّر تحميل الفوائد. إعادة المحاولة</Button>}
        {isLoading && (
          <div className="space-y-3">
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        )}
        <div className="space-y-4">
          {posts?.map((p) => <PostCard key={p.id} post={p} />)}
        </div>
        {!isLoading && posts?.length === 0 && (
          <Card className="border-card-border">
            <CardContent className="p-8 text-center text-muted-foreground">
              {search.value.trim() ? (lang==="ar" ? "لا توجد نتائج مطابقة" : "No matching results") : t("feed.empty")}
            </CardContent>
          </Card>
        )}
      </div>
    </AppLayout>
  );
}
