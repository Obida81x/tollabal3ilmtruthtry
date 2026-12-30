import React, { useState, useEffect } from "react";
import { View, Alert, ScrollView, Pressable, Share } from "react-native";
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
import { site } from "./core";
// بداية المجتمع. الروابط المشتركة تفتح المنشور نفسه على الويب أو من داخل المحادثة.
function Content({ text }) {
  const { go } = useApp();
  const match = text?.split(site + "/benefit/")[1]?.match(/^([0-9]+)\b/);
  return (
    <>
      <T selectable>{text}</T>
      {match && (
        <B on={() => go("التعليقات", { id: Number(match[1]) })}>فتح الفائدة</B>
      )}
    </>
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
        <B
          icon="flag"
          label="بلاغ"
          on={() => go("بلاغ", { id: p.id, kind: "post" })}
        />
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
function Story({ story, owner }) {
  const { user, api, go } = useApp(),
    mine = user.id === story.userId;
  useEffect(() => {
    if (!mine) api("/stories/" + story.id + "/views", {}).catch(() => {});
  }, [story.id]);
  return (
    <Card>
      <Person user={owner} note={date(story.createdAt)} />
      <Media item={story} />
      <Content text={story.content} />
      <B
        icon="share"
        on={() => Share.share({ message: site + "/home?story=" + story.id })}
      >
        مشاركة القصة
      </B>
      {mine && (
        <Load path={"/stories/" + story.id + "/views"}>
          {(rows) => (
            <>
              <T title>المشاهدون • {rows.length}</T>
              {rows.map((u) => (
                <B key={u.id} on={() => go("الملف", { id: u.id })}>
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
  const { user, go, api, refresh } = useApp(),
    [section, set] = useState(user.gender);
  const enter = (u, group) =>
    go("محادثة", {
      group,
      id: u.id,
      title: u.name || u.displayName,
      initial: share,
    });
  return (
    <>
      <Row>
        <B icon="search" on={() => go("البحث", { initial: share })}>
          محادثة جديدة
        </B>
        {user.isAdmin && <B on={() => go("حلقة جديدة")}>إنشاء حلقة</B>}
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
      <T title>الحلقات</T>
      <Load path={"/chat/groups?gender=" + section}>
        {(rows) =>
          [...rows]
            .sort((a, b) => Number(b.pinned) - Number(a.pinned))
            .map((g) => (
              <Row key={g.id}>
                <B icon="users" style={{ flex: 1 }} on={() => enter(g, true)}>
                  {g.name}
                </B>
                <B
                  icon="bookmark"
                  label="تثبيت"
                  solid={g.pinned}
                  on={async () => {
                    await api("/chat/groups/" + g.id + "/pin", {
                      pin: !g.pinned,
                    });
                    refresh();
                  }}
                />
              </Row>
            ))
        }
      </Load>
      <T title>الخاص</T>
      <Load path="/direct" poll={25000}>
        {(rows) =>
          rows.map((u) => (
            <Pressable key={u.id} on={() => enter(u, false)}>
              <Card>
                <Row>
                  <Avatar user={u} />
                  <T>{u.displayName}</T>
                </Row>
              </Card>
            </Pressable>
          ))
        }
      </Load>
    </>
  );
}
function Messages() {
  const {
    route: { group, id, initial },
    go,
    user,
    c,
  } = useApp();
  const path = group ? "/chat/groups/" + id + "/messages" : "/direct/" + id;
  const [before, set] = useState("");
  return (
    <>
      {!before && (
        <Compose
          room
          path={path}
          hint="اكتب رسالتك…"
          send="إرسال"
          initial={initial}
        />
      )}
      {before !== "" && <B on={() => set("")}>أحدث الرسائل</B>}
      <Load
        path={path + (before ? "?before=" + before : "")}
        poll={before ? 0 : 7500}
      >
        {(data) => {
          const rows = group ? data : data.messages;
          return (
            <>
              {data.peer && <Person user={data.peer} />}
              {[...rows].reverse().map((m) => (
                <Card
                  key={m.id}
                  style={{
                    alignSelf: m.userId === user.id ? "flex-end" : "flex-start",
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
              {data.more && <B on={() => set(rows[0].id)}>رسائل أقدم</B>}
            </>
          );
        }}
      </Load>
    </>
  );
}
function Search() {
  const { go, user, route } = useApp(),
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
        بحث
      </B>
      {!!term && (
        <Load path={"/users?q=" + encodeURIComponent(term)}>
          {(rows) =>
            rows.map((u) => (
              <Card key={u.id}>
                <Person user={u} />
                {u.id !== user.id && u.gender === user.gender && (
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
                    مراسلة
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
    c,
  } = useApp();
  const [story, choose] = useState(!!initial),
    [reason, set] = useState("");
  const link = site + "/benefit/" + id;
  const blocked = (u) => hub?.blocked.some((b) => b.id === u);
  switch (name) {
    case "الرئيسية":
      return (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Row>
              <Pressable onPress={() => go("إضافة", { initial: " " })}>
                <View style={{ alignItems: "center", gap: 4 }}>
                  <Avatar user={user} size={57} />
                  <T small>+ قصتي</T>
                </View>
              </Pressable>
              <Load path="/stories">
                {(rows) =>
                  rows.map((g) => (
                    <Pressable
                      key={g.user.id}
                      onPress={() => go("القصص", { owner: g.user })}
                      style={{ alignItems: "center", width: 76 }}
                    >
                      <View
                        style={{
                          borderWidth: 2,
                          borderColor: "#e4ae39",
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
          </ScrollView>
          <Row>
            {["المكتبة", "المجالس", "الفتاوى", "الاختبارات"].map((n) => (
              <B
                key={n}
                style={{ flexGrow: 1, paddingHorizontal: 7 }}
                on={() => go(n)}
              >
                {n}
              </B>
            ))}
          </Row>
          <B icon="edit-3" on={() => go("إضافة")}>
            شارك فائدة مع زملائك
          </B>
          <Load path="/posts">
            {(rows) =>
              rows
                .filter((p) => !blocked(p.userId))
                .map((p) => <Post key={p.id} p={p} />)
            }
          </Load>
        </>
      );
    case "القصص":
      return (
        <Load path="/stories">
          {(groups) =>
            groups
              .find((x) => x.user.id === owner.id)
              ?.stories.map((s) => (
                <Story key={s.id} story={s} owner={owner} />
              )) || <T>انتهت القصة</T>
          }
        </Load>
      );
    case "إضافة":
      return (
        <>
          <Row>
            <B on={() => choose(false)} solid={!story}>
              منشور
            </B>
            <B on={() => choose(true)} solid={story}>
              قصة
            </B>
          </Row>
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
          <Load path={"/posts/" + id}>{(p) => <Post p={p} details />}</Load>
          <Compose
            plain
            path={"/posts/" + id + "/comments"}
            hint="أضف تعليقًا"
            send="تعليق"
          />
          <Load path={"/posts/" + id + "/comments"}>
            {(rows) =>
              rows.map((m) => (
                <Card key={m.id}>
                  <Person user={m.author} note={date(m.createdAt)} />
                  <T>{m.content}</T>
                  <B
                    icon="flag"
                    on={() => go("بلاغ", { kind: "comment", id: m.id })}
                  >
                    إبلاغ
                  </B>
                </Card>
              ))
            }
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
                Alert.alert("تم النسخ");
              }}
            >
              نسخ
            </B>
            <B icon="share" on={() => Share.share({ message: link })}>
              مشاركة
            </B>
            <B on={() => go("إضافة", { initial: link })}>إلى قصتي</B>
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
              {id === user.id ? (
                <>
                  <B on={() => go("تعديل الحساب")}>تعديل الحساب</B>
                  <B on={() => go("منشوراتي")}>منشوراتي</B>
                </>
              ) : (
                <>
                  {u.gender === user.gender && !blocked(id) && (
                    <B on={() => go("محادثة", { id, title: u.displayName })}>
                      مراسلة
                    </B>
                  )}
                  <B on={() => go("بلاغ", { id, kind: "user" })}>إبلاغ</B>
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
      return (
        <Load path={"/profile/posts" + (before ? "?before=" + before : "")}>
          {(d) => (
            <>
              {d.posts.map((p) => (
                <Post key={p.id} p={p} />
              ))}
              {d.next && (
                <B on={() => go("منشوراتي", { before: d.next })}>الأقدم</B>
              )}
            </>
          )}
        </Load>
      );
    case "المحفوظات":
      return (
        <>
          {!hub?.saved.length && <T>لا توجد محفوظات</T>}
          {hub?.saved.map((k) => (
            <Load key={k} path={"/posts/" + k}>
              {(p) => <Post p={p} />}
            </Load>
          ))}
        </>
      );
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
              Alert.alert("أُرسل الطلب للمراجعة");
            }}
          >
            إرسال الطلب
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
                  تحديد الكل كمقروء
                </B>
                {d.alerts.map((a, i) => (
                  <B
                    key={i}
                    solid={!d.seen || a.at > d.seen}
                    on={() =>
                      go(
                        { comment: "التعليقات", meeting: "المجالس" }[a.kind] ||
                          "محادثة",
                        { id: Number(a.target), group: a.kind === "group" },
                      )
                    }
                  >
                    {{
                      dm: "رسالة",
                      group: "حلقة",
                      meeting: "مجلس",
                      comment: "تعليق",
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
          <B on={() => go("أسئلتي")}>إجابات الفتاوى</B>
        </>
      );
    default:
      return null;
  }
}
// نهاية المجتمع
