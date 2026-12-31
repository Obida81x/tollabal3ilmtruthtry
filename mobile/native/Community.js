import { t } from "./language";
import React, { useState, useEffect } from "react";
import {
  View,
  AppState,
  Alert,
  ScrollView,
  Pressable,
  Share,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import {
  useApp,
  T,
  B,
  Card,
  Row,
  Avatar,
  Input,
  Person,
  Media,
  Compose,
  Load,
  date,
  confirm,
} from "./UI";
import { site, sharedRoute, storyList, inbox, canReply, matches } from "./core";
// بداية المجتمع. الروابط المشتركة تفتح المنشور نفسه على الويب أو من داخل المحادثة.
function Content({ text }) {
  const { go } = useApp();
  const target = sharedRoute(text);
  if (!target) return <T selectable>{text}</T>;
  return (
    <B icon="external-link" on={() => go(target.name, { id: target.id })}>
      {target.name === "التعليقات"
        ? "فتح الفائدة"
        : target.name === "القصص"
          ? "عرض القصة"
          : target.name}
    </B>
  );
}
function Post({ p, details = false }) {
  const { user, api, go, hub, refresh, back } = useApp(),
    saved = hub?.saved.includes(p.id);
  const [local, set] = useState(null);
  useEffect(() => set(null), [p]);
  const post = local || p;
  return (
    <Card>
      <Person user={p.author} note={date(p.createdAt)} />
      <Content text={p.content} />
      <Media item={p} />
      <Row>
        <B
          icon="heart"
          solid={post.likedByMe}
          on={async () => set(await api("/posts/" + p.id + "/like", {}))}
        >
          {post.likeCount}
        </B>
        {!details && (
          <B
            icon="message-circle"
            label="التعليقات"
            on={() => go("التعليقات", { id: p.id })}
          />
        )}
        <B
          icon="bookmark"
          solid={saved}
          disabled={!hub}
          label="حفظ"
          on={async () => {
            await api("/hub/save", { id: p.id, on: !saved });
            refresh();
          }}
        />
        <B
          icon="share-2"
          label="مشاركة"
          on={() => go("مشاركة", { id: p.id })}
        />
        {user.id !== p.userId && (
          <B
            icon="flag"
            label="بلاغ"
            on={() => go("بلاغ", { id: p.id, kind: "post" })}
          />
        )}
        {user.isAdmin && (
          <B
            danger
            icon="trash"
            on={() =>
              confirm("حذف المنشور؟", async () => {
                await api("/admin/posts/" + p.id, undefined, "DELETE");
                if (details) back();
                refresh();
              })
            }
          />
        )}
      </Row>
    </Card>
  );
}
// لا نسجل المشاهدة إلا للقصة المعروضة، ونوقف التوقيت عند مغادرة التطبيق.
function Stories({ groups, owner, id }) {
  const { hub, back } = useApp();

  const [now, clock] = useState(Date.now);
  const list = storyList(groups, hub?.blocked, now);
  const [current, select] = useState(
    () => id ?? list.find((x) => x.user.id === owner?.id)?.id,
  );
  const pos = list.findIndex((x) => x.id === current);
  const expires = Date.parse(list[pos]?.expiresAt);
  useEffect(() => {
    if (!Number.isFinite(expires)) return;
    const t = setTimeout(
      () => clock(Date.now()),
      Math.min(86400000, Math.max(1, expires - Date.now() + 5)),
    );
    return () => clearTimeout(t);
  }, [expires, now]);
  if (pos < 0) return <T>{t("انتهت القصة أو لم تعد متاحة")}</T>;
  return (
    <Story
      key={current}
      story={list[pos]}
      index={pos}
      total={list.length}
      next={() => (pos + 1 < list.length ? select(list[pos + 1].id) : back())}
      previous={() => pos > 0 && select(list[pos - 1].id)}
    />
  );
}
function Story({ story, index, total, next, previous }) {
  const { api, user, go, back, c } = useApp(),
    mine = user.id === story.user.id;
  const [show, toggle] = useState(false),
    [paused, pause] = useState(false),
    [ticks, tick] = useState(0),
    [active, focus] = useState(AppState.currentState === "active");
  const timed = !story.audioUrl && !story.videoUrl;
  const advance = React.useRef(next);
  advance.current = next;
  const viewed = React.useRef(false);
  useEffect(() => {
    const l = AppState.addEventListener("change", (s) => focus(s === "active"));
    return () => l.remove();
  }, []);
  useEffect(() => {
    if (active && !mine && !viewed.current) {
      viewed.current = true;
      api("/stories/" + story.id + "/views", {}).catch(() => {});
    }
  }, [active, mine, story.id]);
  useEffect(() => {
    if (!active || show || paused || !timed) return;
    const t = setInterval(() => tick((x) => x + 1), 100);
    return () => clearInterval(t);
  }, [active, show, paused, timed]);
  useEffect(() => {
    if (ticks >= 100) advance.current();
  }, [ticks]);
  return (
    <Card>
      <Row>
        <View style={{ flex: 1 }}>
          <Person user={story.user} note={date(story.createdAt)} />
        </View>
        <T small>
          {index + 1} / {total}
        </T>
        <B icon="x" label="إغلاق" on={back} />
      </Row>
      {timed && (
        <View
          style={{ height: 4, backgroundColor: c.line, alignItems: "flex-end" }}
        >
          <View
            style={{ width: ticks + "%", height: 4, backgroundColor: c.accent }}
          />
        </View>
      )}
      <Media
        item={story}
        onEnd={() => {
          if (!show && active) next();
        }}
      />
      <Content text={story.content} />
      <Row>
        <B
          icon="chevron-right"
          label="السابق"
          disabled={!index}
          on={previous}
        />
        {timed && (
          <B
            icon={paused ? "play" : "pause"}
            label={paused ? "متابعة" : "إيقاف مؤقت"}
            on={() => pause(!paused)}
          />
        )}
        <B
          icon="share"
          label="مشاركة القصة"
          on={() => go("مشاركة", { id: story.id, kind: "story" })}
        />
        {mine && (
          <B icon="eye" on={() => toggle(!show)}>
            {t("المشاهدون")}
          </B>
        )}
        <B icon="chevron-left" label="التالي" on={next} />
      </Row>
      {mine && show && (
        <Load path={"/stories/" + story.id + "/views"}>
          {(rows) => (
            <>
              <T title>
                {t("المشاهدون • ")}
                {rows.length}
              </T>
              {rows.map((u) => (
                <B raw key={u.id} on={() => go("الملف", { id: u.id })}>
                  {u.name}
                </B>
              ))}
            </>
          )}
        </Load>
      )}
    </Card>
  );
}
function Conversations({ share }) {
  const { user, go, api, refresh, hub, c } = useApp(),
    [section, set] = useState(user.gender),
    [q, search] = useState("");
  return (
    <>
      <Row>
        <View style={{ flex: 1 }}>
          <Input hint="ابحث في الرسائل والحلقات" value={q} set={search} />
        </View>
        <B
          icon="edit"
          label="محادثة جديدة"
          solid
          on={() => go("البحث", { initial: share })}
        />
        {user.isAdmin && (
          <B icon="plus" label="إنشاء حلقة" on={() => go("حلقة جديدة")} />
        )}
      </Row>
      {user.isMainAdmin && (
        <Row>
          {["male", "female"].map((g) => (
            <B solid={section === g} key={g} on={() => set(g)}>
              {g === "male" ? "حلقات الطلاب" : "حلقات الطالبات"}
            </B>
          ))}
        </Row>
      )}
      <Load path={"/chat/groups?gender=" + section} quiet>
        {(groups) => (
          <Load quiet path="/direct" poll={25000}>
            {(peers) => {
              const rows = inbox(groups, peers, q, hub?.blocked);
              return rows.length ? (
                <Card style={{ gap: 0 }}>
                  {rows.map((r) => {
                    const title = r.name || r.displayName,
                      own = !r.group || user.gender === r.gender;
                    return (
                      <Row
                        key={String(r.group) + r.id}
                        style={{
                          borderBottomWidth: 1,
                          borderColor: c.line,
                          paddingVertical: 12,
                        }}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={title}
                          disabled={!!share && !own}
                          style={{ flex: 1 }}
                          onPress={() =>
                            go("محادثة", {
                              group: r.group,
                              id: r.id,
                              title,
                              initial: share,
                            })
                          }
                        >
                          <Row>
                            <Avatar
                              user={{ ...r, displayName: title }}
                              size={49}
                            />
                            <View style={{ flex: 1 }}>
                              <T
                                numberOfLines={1}
                                style={{ fontFamily: "CairoBold" }}
                              >
                                {title}
                              </T>
                              <T small numberOfLines={1}>
                                {r.group
                                  ? [
                                      own ? t("حلقة") : t("للقراءة فقط"),
                                      r.description,
                                      date(r.lastMessageAt),
                                    ]
                                      .filter(Boolean)
                                      .join(" • ")
                                  : "@" + r.username}
                              </T>
                            </View>
                          </Row>
                        </Pressable>
                        {r.group && own && (
                          <B
                            icon="bookmark"
                            label={r.pinned ? "إلغاء التثبيت" : "تثبيت"}
                            solid={r.pinned}
                            on={async () => {
                              await api("/chat/groups/" + r.id + "/pin", {
                                pin: !r.pinned,
                              });
                              refresh();
                            }}
                          />
                        )}
                      </Row>
                    );
                  })}
                </Card>
              ) : (
                <T>{t("لا توجد محادثات مطابقة")}</T>
              );
            }}
          </Load>
        )}
      </Load>
    </>
  );
}
function Messages() {
  const {
    route: { group, id },
  } = useApp();
  return group ? (
    <Load path={"/chat/groups/" + id}>{(g) => <Thread group={g} />}</Load>
  ) : (
    <Thread />
  );
}
function Thread({ group }) {
  const {
      route: { id, initial },
      user,
      c,
      hub,
    } = useApp(),
    [before, set] = useState(""),
    [needle, find] = useState(""),
    pane = React.useRef(null),
    follow = React.useRef(true);
  const path = group ? "/chat/groups/" + id + "/messages" : "/direct/" + id;
  const writable = group
    ? group.gender === user.gender
    : !hub?.blocked?.some((x) => x.id === id);
  return (
    <>
      <Input hint="ابحث في الرسائل المحمّلة" value={needle} set={find} maxLength={120}/>
      {group?.description && <T small>{group.description}</T>}
      <Load
        path={path + (before ? "?before=" + before : "")}
        poll={before ? 0 : 7500}
        quiet
      >
        {(data) => {
          const rows = group ? data : data.messages;
          const shown = rows.filter(m => !hub?.blocked?.some(b=>b.id===m.userId) && matches(needle,m.content,m.author?.displayName));
          return (
            <>
              {data.peer && <Person user={data.peer} />}
              <ScrollView
                key={before}
                ref={pane}
                style={{ flex: 1 }}
                contentContainerStyle={{ gap: 7, paddingVertical: 8 }}
                keyboardShouldPersistTaps="handled"
                scrollEventThrottle={64}
                onScroll={({ nativeEvent: e }) => {
                  follow.current =
                    e.contentSize.height -
                      e.contentOffset.y -
                      e.layoutMeasurement.height <
                    90;
                }}
                onContentSizeChange={() => {
                  if (follow.current)
                    pane.current?.scrollToEnd({ animated: false });
                }}
              >
                {data.more && rows.length > 0 && (
                  <B
                    on={() => {
                      follow.current = true;
                      set(rows[0].id);
                    }}
                  >
                    {t("رسائل أقدم")}
                  </B>
                )}
                {!rows.length && <T small>{t("لا رسائل بعد")}</T>}
                {!!needle && !shown.length && <B on={()=>find("")}>لا نتائج • مسح البحث</B>}
                {shown.map((m) => (
                    <Card
                      key={m.id}
                      style={{
                        padding: 10,
                        gap: 4,
                        alignSelf:
                          m.userId === user.id ? "flex-end" : "flex-start",
                        width: m.assetId ? "90%" : undefined,
                        maxWidth: "92%",
                        backgroundColor: m.userId === user.id ? c.soft : c.card,
                      }}
                    >
                      {m.author && <Person user={m.author} />}
                      <Content text={m.content} />
                      <Media item={m} />
                      <T small>{date(m.createdAt)}</T>
                    </Card>
                  ))}
              </ScrollView>
              {before ? (
                <B
                  on={() => {
                    follow.current = true;
                    set("");
                  }}
                >
                  {t("أحدث الرسائل")}
                </B>
              ) : writable ? (
                <Compose
                  room
                  path={path}
                  hint="اكتب رسالة…"
                  send="إرسال"
                  initial={initial}
                  done={() => {
                    follow.current = true;
                  }}
                />
              ) : (
                <T>{t("للقراءة فقط")}</T>
              )}
            </>
          );
        }}
      </Load>
    </>
  );
}
function Search() {
  const { go, user, route, hub } = useApp(),
    [gender, filter] = useState(""),
    [q, set] = useState(""),
    [term, find] = useState("");
  return (
    <>
      <Input
        hint="الاسم أو المعرّف أو البلد"
        value={q}
        set={set}
        onSubmitEditing={() => find(q.trim())}
      />
      <B solid on={() => find(q.trim())}>
        {t("بحث")}
      </B>
      {user.isAdmin && (
        <Row>
          {[
            ["", "الكل"],
            ["male", "طلاب"],
            ["female", "طالبات"],
          ].map(([v, t]) => (
            <B key={v} on={() => filter(v)} solid={gender === v}>
              {t}
            </B>
          ))}
        </Row>
      )}
      {q.trim() === term && (!!term || (user.isAdmin && !route.initial)) && (
        <Load
          path={
            "/users?q=" +
            encodeURIComponent(term) +
            (user.isAdmin && gender ? "&gender=" + gender : "")
          }
        >
          {(rows) =>
            rows.map((u) => (
              <Card key={u.id}>
                <Person user={u} />
                {u.id !== user.id &&
                  u.gender === user.gender &&
                  !hub?.blocked.some((b) => b.id === u.id) && (
                    <B
                      icon="message-circle"
                      on={() =>
                        go("محادثة", {
                          id: u.id,
                          title: u.displayName,
                          initial: route.initial,
                        })
                      }
                    >
                      {t("مراسلة")}
                    </B>
                  )}
              </Card>
            ))
          }
        </Load>
      )}
    </>
  );
}
function SavedPosts() {
  const {hub} = useApp();
      return (
        <>
          {!hub?.saved.length && <T>{t("لا توجد محفوظات")}</T>}
          {hub?.saved.map((k) => (
            <Load key={k} path={"/posts/" + k}>
              {(p) => <Post p={p} />}
            </Load>
          ))}
        </>
      );
}
function PostSearch({ mine = false, saved = false, before, blocked }) {
  const {go} = useApp();
  const [value, set] = useState("");
  const [term, update] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => update(value.trim()), 300);
    return () => clearTimeout(timer);
  }, [value]);
  const query = value.trim() ? term : "";
  const params = [saved ? "saved=1" : "", before && mine && !query ? "before=" + before : "", query ? "q=" + encodeURIComponent(query) : ""].filter(Boolean);
  const path = (mine ? "/profile/posts" : "/posts") + (params.length ? "?" + params.join("&") : "");
  const [more, showMore] = useState([]);
  useEffect(() => showMore([]), [path]);
  const page = (d, last) => {
    const rows = mine ? d.posts : d.filter(p => !blocked(p.userId));
    return <>
      {rows.length === 0 && !!query && <B on={() => set("")}>لا نتائج • مسح البحث</B>}
      {rows.map(p => <Post key={p.id} p={p}/>)}
      {mine && last && !!d.next && <B on={() => query ? showMore([...more,d.next]) : go("منشوراتي",{before:d.next})}>الأقدم</B>}
    </>;
  };
  return <>
    <Input value={value} set={set} maxLength={120} hint={saved ? "ابحث في المحفوظات" : mine ? "ابحث في منشوراتي" : "ابحث في المنشورات أو باسم الكاتب"}/>
    {!!value && <B icon="x" on={() => set("")}>مسح البحث</B>}
    {saved && !query ? <SavedPosts/> : <Load path={path}>{d => page(d, !more.length)}</Load>}
    {!!query && more.map((cursor,i) => <Load key={path+":"+cursor} path={path+"&before="+cursor}>{d => page(d,i===more.length-1)}</Load>)}
  </>;
}
export default function Community() {
  const {
    route: { name, id, initial, kind, owner, before },
    go,
    back,
    tab,
    refresh,
    api,
    user,
    hub,
    english,
    c,
  } = useApp();
  const [commentTerm, findComment] = useState("");
  const [story, choose] = useState(!!initial),
    [reason, set] = useState("");
  const link = site + (kind === "story" ? "/home?story=" : "/benefit/") + id;
  const blocked = (u) => hub?.blocked.some((b) => b.id === u);
  switch (name) {
    case "الرئيسية":
      return (
        <>
          <ScrollView
            horizontal
            style={{ transform: [{ scaleX: english ? 1 : -1 }] }}
            contentContainerStyle={{ flexGrow: 1 }}
            showsHorizontalScrollIndicator={false}
          >
            <View style={{ transform: [{ scaleX: english ? 1 : -1 }] }}>
              <Row style={{ flexWrap: "nowrap" }}>
                <Pressable onPress={() => go("إضافة", { initial: " " })}>
                  <View style={{ alignItems: "center", gap: 4 }}>
                    <Avatar user={user} size={57} />
                    <T small>{t("+ أضف قصة")}</T>
                  </View>
                </Pressable>
                <Load path="/stories" quiet poll={60000}>
                  {(rows) =>
                    rows
                      .filter(
                        (g) => !blocked(g.user.id) && storyList([g]).length,
                      )
                      .map((g) => (
                        <Pressable
                          key={g.user.id}
                          onPress={() => go("القصص", { owner: g.user })}
                          style={{ alignItems: "center", width: 76 }}
                        >
                          <View
                            style={{
                              borderWidth: 2,
                              borderColor: c.gold,
                              padding: 3,
                              borderRadius: 36,
                            }}
                          >
                            <Avatar user={g.user} size={52} />
                          </View>
                          <T small numberOfLines={1}>
                            {g.user.displayName}
                          </T>
                        </Pressable>
                      ))
                  }
                </Load>
              </Row>
            </View>
          </ScrollView>
          <Compose path="/posts" hint="شارك فائدة مع زملائك" />
          <PostSearch blocked={blocked}/>
        </>
      );
    case "القصص":
      return (
        <Load path="/stories">
          {(groups) => <Stories groups={groups} owner={owner} id={id} />}
        </Load>
      );
    case "إضافة":
      return (
        <>
          <Row>
            <B on={() => choose(false)} solid={!story}>
              {t("منشور")}
            </B>
            <B on={() => choose(true)} solid={story}>
              {t("قصة")}
            </B>
          </Row>
          {story && <T small>{t("قصتك لمدة ٢٤ ساعة")}</T>}
          <Compose
            key={String(story)}
            path={story ? "/stories" : "/posts"}
            initial={initial?.trim()}
            done={() => {
              tab("الرئيسية");
              refresh();
            }}
          />
        </>
      );
    case "التعليقات":
      return (
        <>
          <Load path={"/posts/" + id}>{(p) => <>
            <Post p={p} details />
            {canReply(user, p.author) ? (
              <Compose plain path={"/posts/" + id + "/comments"} hint="أضف تعليقًا" send="تعليق"/>
            ) : <T small>{t("التعليق متاح بين أعضاء من الجنس نفسه فقط.")}</T>}
          </>}</Load>
          <Load path={"/posts/" + id + "/comments"}>
            {(rows) => <>
              {!!rows.length && <Input hint="ابحث في التعليقات" value={commentTerm} set={findComment} maxLength={120}/>}
              {!!commentTerm && !rows.some(m=>matches(commentTerm,m.content,m.author?.displayName)) &&
                <B on={()=>findComment("")}>لا نتائج • مسح البحث</B>}
              {rows.filter(m=>matches(commentTerm,m.content,m.author?.displayName)).map((m) => (
                <Card key={m.id}>
                  <Person user={m.author} note={date(m.createdAt)} />
                  <Content text={m.content} />
                  {m.author?.id !== user.id && (
                    <B
                      icon="flag"
                      on={() => go("بلاغ", { kind: "comment", id: m.id })}
                    >
                      {t("إبلاغ")}
                    </B>
                  )}
                </Card>
              ))}
            </>}
          </Load>
        </>
      );
    case "مشاركة":
      return (
        <>
          <Row>
            <B
              icon="copy"
              on={async () => {
                await Clipboard.setStringAsync(link);
                Alert.alert(t("تم النسخ"));
              }}
            >
              {t("نسخ")}
            </B>
            <B icon="share" on={() => Share.share({ message: link })}>
              {t("مشاركة")}
            </B>
            {kind !== "story" && (
              <B on={() => go("إضافة", { initial: link })}>{t("إلى قصتي")}</B>
            )}
          </Row>
          <Conversations share={link} />
        </>
      );
    case "الرسائل":
      return <Conversations />;
    case "محادثة":
      return <Messages />;
    case "البحث":
      return <Search />;
    case "الملف":
      return (
        <Load path={"/users/" + id}>
          {(u) => (
            <Card>
              <Person user={u} />
              <T>{u.bio}</T>
              <T small>{u.country}</T>
              {u.createdAt && (
                <T small>
                  {t("انضم في ")}
                  {date(u.createdAt)}
                </T>
              )}
              {id === user.id ? (
                <>
                  <B on={() => go("تعديل الحساب")}>{t("تعديل الحساب")}</B>
                  <B on={() => go("منشوراتي")}>{t("منشوراتي")}</B>
                  <B on={() => go("إعدادات الحساب")}>{t("إعدادات الحساب")}</B>
                </>
              ) : (
                <>
                  {u.gender === user.gender && !blocked(id) && (
                    <B on={() => go("محادثة", { id, title: u.displayName })}>
                      {t("مراسلة")}
                    </B>
                  )}
                  <B on={() => go("بلاغ", { id, kind: "user" })}>
                    {t("إبلاغ")}
                  </B>
                  <B
                    danger
                    disabled={!hub}
                    on={() =>
                      confirm("تغيير حالة الحظر؟", async () => {
                        await api("/hub/block", { id, on: !blocked(id) });
                        refresh();
                      })
                    }
                  >
                    {blocked(id) ? "إلغاء الحظر" : "حظر"}
                  </B>
                </>
              )}
            </Card>
          )}
        </Load>
      );
    case "منشوراتي":
      return <PostSearch mine before={before} blocked={blocked}/>;
    case "المحفوظات":
      return <PostSearch saved blocked={blocked}/>;
    case "بلاغ":
      return (
        <Card>
          <Input
            value={reason}
            set={set}
            multi
            hint={
              kind === "deletion"
                ? "سبب طلب حذف الحساب"
                : "سبب البلاغ (8 أحرف على الأقل)"
            }
          />
          <B
            solid
            disabled={reason.trim().length < 8}
            on={async () => {
              await api("/hub/case", { target: id, kind, reason });
              refresh();
              back();
              Alert.alert(t("أُرسل الطلب للمراجعة"));
            }}
          >
            {t("إرسال الطلب")}
          </B>
        </Card>
      );
    case "التنبيهات":
      return (
        <>
          <Load path="/hub" poll={30000}>
            {(d) => (
              <>
                <B
                  on={async () => {
                    await api("/hub/seen", { stamp: d.stamp });
                    refresh();
                  }}
                >
                  {t("تحديد الكل كمقروء")}
                </B>
                {!d.alerts.length && <T small>{t("لا توجد تنبيهات حاليًا")}</T>}
                {d.alerts.map((a, i) => (
                  <B
                    key={i}
                    solid={!d.seen || a.at > d.seen}
                    on={() =>
                      go(
                        { comment: "التعليقات", meeting: "تفاصيل المجلس" }[
                          a.kind
                        ] || "محادثة",
                        { id: Number(a.target), group: a.kind === "group" },
                      )
                    }
                  >
                    {{
                      dm: t("رسالة"),
                      group: t("حلقة"),
                      meeting: t("مجلس"),
                      comment: t("تعليق"),
                    }[a.kind] +
                      " • " +
                      a.name +
                      "  " +
                      date(a.at)}
                  </B>
                ))}
              </>
            )}
          </Load>
          <Load quiet path="/fatawa/notifications">
            {(rows) => (
              <B on={() => go("أسئلتي")}>
                {t("إجابات الفتاوى") + (rows.length ? " • " + rows.length : "")}
              </B>
            )}
          </Load>
        </>
      );
    default:
      return null;
  }
}
// نهاية المجتمع
