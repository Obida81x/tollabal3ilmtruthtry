import { t } from "./language";
import React, { useState } from "react";
import { Alert, View } from "react-native";
import {
  useApp,
  T,
  Row,
  B,
  Input,
  Card,
  Person,
  Avatar,
  Load,
  confirm,
  pick,
  upload,
  date,
} from "./UI";
import { google, identity } from "./device";
// بداية نماذج الحساب والإشراف. نرسل فقط الحقول المحددة لكل عملية.
const labels = {
  title: "العنوان",
  displayName: "الاسم الظاهر",
  bio: "نبذة",
  country: "البلد",
  name: "الاسم",
  description: "الوصف",
  reason: "السبب",
  email: "البريد الإلكتروني",
  currentPassword: "كلمة المرور الحالية",
  newEmail: "البريد الجديد",
  code: "رمز البريد الحالي",
  newCode: "رمز البريد الجديد",
  newPassword: "كلمة المرور الجديدة",
  message: "الرسالة",
  questionText: "اكتب سؤالك بالتفصيل",
  category: "التصنيف",
  answerText: "نص الإجابة",
  answerAudioUrl: "رابط الإجابة الصوتية",
  fullName: "الاسم الكامل",
  contactEmail: "بريد التواصل",
  age: "العمر",
  reasons: "دوافع الإشراف",
  notes: "ملاحظات",
  author: "المؤلف",
  language: "اللغة",
  fileUrl: "رابط الكتاب",
  coverImageUrl: "رابط الغلاف",
  pages: "عدد الصفحات",
  scholar: "اسم الشيخ",
  liveUrl: "رابط Meet",
  scheduledFor: "الموعد مثل 2027-01-10T16:00:00Z",
  videoUrl: "رابط التسجيل",
  durationMinutes: "المدة بالدقائق",
  subject: "الموضوع",
};
function Form({ fields, initial = {}, submit, button = "حفظ", children }) {
  const [v, set] = useState(initial);
  const change = (k, x) => set((old) => ({ ...old, [k]: x }));
  return (
    <Card>
      {fields
        .split(" ")
        .filter(Boolean)
        .map((k) => (
          <View key={k}>
            <T small>{t(labels[k])}</T>
            <Input
              hint={t(labels[k])}
              value={v[k]}
              set={(x) => change(k, x)}
              secret={/Password/.test(k)}
              multi={[
                "message",
                "bio",
                "reason",
                "questionText",
                "answerText",
                "description",
                "reasons",
              ].includes(k)}
              keyboard={
                ["age", "pages", "durationMinutes", "code", "newCode"].includes(
                  k,
                )
                  ? "numeric"
                  : "default"
              }
            />
          </View>
        ))}
      {children?.(v, change)}
      <B solid on={() => submit(v)}>
        {button}
      </B>
    </Card>
  );
}
function Options({ options, value, set }) {
  return (
    <Row>
      {Object.entries(options).map(([k, v]) => (
        <B key={k} solid={k === value} on={() => set(k)}>
          {v}
        </B>
      ))}
    </Row>
  );
}
const genders = { male: "طلاب", female: "طالبات" };
function MakeQuiz() {
  const { api, back, refresh } = useApp(),
    [questions, set] = useState([]);
  const blank = {
    prompt: "",
    options: ["", ""],
    correctIndex: 0,
    explanation: "",
  };
  function edit(i, x) {
    set(questions.map((q, j) => (i === j ? { ...q, ...x } : q)));
  }
  return (
    <Form
      fields="title description"
      initial={{ subject: "fiqh", level: "beginner" }}
      submit={async (v) => {
        if (
          !questions.length ||
          questions.some(
            (q) => !q.prompt.trim() || q.options.some((o) => !o.trim()),
          )
        )
          throw Error("أكمل الأسئلة والخيارات");
        await api("/tests", { ...v, questions });
        back();
        refresh();
      }}
    >
      {(v, change) => (
        <>
          <Options
            options={{ fiqh: "الفقه", hadith: "الحديث", aqeedah: "العقيدة" }}
            value={v.subject}
            set={(x) => change("subject", x)}
          />
          <Options
            options={{
              beginner: "مبتدئ",
              intermediate: "متوسط",
              advanced: "متقدم",
            }}
            value={v.level}
            set={(x) => change("level", x)}
          />
          {questions.map((q, i) => (
            <Card key={i}>
              <Input
                hint="السؤال"
                value={q.prompt}
                set={(x) => edit(i, { prompt: x })}
              />
              <T small>{t("حدّد الخيار الصحيح")}</T>
              {q.options.map((o, j) => (
                <View key={j}>
                  <Input
                    hint={t("الخيار ") + (j + 1)}
                    value={o}
                    set={(x) =>
                      edit(i, {
                        options: q.options.map((a, b) => (b === j ? x : a)),
                      })
                    }
                  />
                  <B
                    solid={q.correctIndex === j}
                    on={() => edit(i, { correctIndex: j })}
                  >
                    {q.correctIndex === j ? "صحيح" : "عيّن كإجابة صحيحة"}
                  </B>
                </View>
              ))}
              <B on={() => edit(i, { options: [...q.options, ""] })}>
                {t("خيار جديد")}
              </B>
              <Input
                hint="التعليل"
                value={q.explanation}
                set={(x) => edit(i, { explanation: x })}
              />
              <B danger on={() => set(questions.filter((_, j) => j !== i))}>
                {t("إزالة السؤال")}
              </B>
            </Card>
          ))}
          <B on={() => set([...questions, blank])}>{t("إضافة سؤال")}</B>
        </>
      )}
    </Form>
  );
}
function Stores({ rows }) {
  const { api, back } = useApp(),
    [v, set] = useState(rows);
  function patch(i, x) {
    set(v.map((o, j) => (i === j ? { ...o, ...x } : o)));
  }
  return (
    <>
      {v.map((s, i) => (
        <Card key={i}>
          <Input
            hint="اسم المتجر"
            value={s.name}
            set={(name) => patch(i, { name })}
          />
          <Input hint="الرابط" value={s.url} set={(url) => patch(i, { url })} />
          <B solid={s.enabled} on={() => patch(i, { enabled: !s.enabled })}>
            {s.enabled ? "ظاهر" : "مخفي"}
          </B>
          <B danger on={() => set(v.filter((_, j) => j !== i))}>
            {t("إزالة")}
          </B>
        </Card>
      ))}
      <B on={() => set([...v, { name: "", url: "", enabled: false }])}>
        {t("إضافة متجر")}
      </B>
      <B
        solid
        on={() =>
          confirm("حفظ روابط المتاجر؟", async () => {
            await api("/management/stores", v, "PUT");
            back();
          })
        }
      >
        {t("حفظ")}
      </B>
    </>
  );
}
export default function Manage() {
  const {
    route: { name, id, item, offset = 0 },
    user: u,
    go,
    back,
    api,
    hub,
    logout,
    refresh,
    update,
  } = useApp();
  const main = u.isAdmin && u.isMainAdmin;
  const [q, search] = useState(""),
    [notes, editNote] = useState({});
  function change(title, path, body, method = "POST") {
    return () =>
      confirm(t(title) + t("؟"), async () => {
        await api(path, body, method);
        refresh();
      });
  }
  const save =
    (path, method = "POST") =>
    async (data) => {
      const r = await api(path, data, method);
      back();
      refresh();
      Alert.alert(
        r?.emailDelivered === false
          ? t("تعذّر توصيل البريد")
          : t("تم حفظ الطلب"),
      );
    };
  const menu = (list) =>
    list.map((n) => (
      <B key={n} on={() => go(n)}>
        {n}
      </B>
    ));
  switch (name) {
    case "تعديل الحساب":
      return (
        <Form
          fields="displayName country bio"
          initial={{
            displayName: u.displayName,
            country: u.country,
            bio: u.bio,
            avatarUrl: u.avatarUrl,
          }}
          submit={async (v) => {
            update(await api("/users/me", v, "PATCH"));
            back();
            refresh();
          }}
        >
          {(v, set) => (
            <>
              <Avatar user={v} size={80} />
              <B
                icon="camera"
                on={async () => {
                  const f = await pick(true);
                  if (f) set("avatarUrl", (await upload(api, f)).url);
                }}
              >
                {t("اختيار صورة شخصية")}
              </B>
              {!!v.avatarUrl && (
                <B on={() => set("avatarUrl", null)}>{t("إزالة الصورة")}</B>
              )}
            </>
          )}
        </Form>
      );
    case "إعدادات الحساب":
      return (
        <>
          {menu([
            "تعديل الحساب",
            "البريد",
            "كلمة المرور",
            "تغيير القسم",
            "المحظورون",
          ])}
          {!!google && (
            <>
              <B
                on={async () => {
                  await api("/google/native", {
                    idToken: await identity(),
                    link: true,
                  });
                  Alert.alert(t("تم الربط"));
                }}
              >
                {t("ربط Google")}
              </B>
              <B on={change("فصل Google", "/google/unlink", {})}>
                {t("فصل Google")}
              </B>
            </>
          )}
          <B
            danger
            on={() => confirm("خروج من جميع الأجهزة؟", () => logout(true))}
          >
            {t("خروج من جميع الأجهزة")}
          </B>
          {hub?.deletion ? (
            <B on={change("سحب طلب الحذف", "/hub/cancel", {})}>
              {t("سحب طلب الحذف")}
            </B>
          ) : (
            <B
              danger
              on={() =>
                go("بلاغ", {
                  id: u.id,
                  kind: "deletion",
                  title: "طلب حذف الحساب",
                })
              }
            >
              {t("طلب حذف الحساب")}
            </B>
          )}
        </>
      );
    case "المحظورون":
      return (
        <>
          {!hub ? (
            <T>{t("جارٍ التحميل…")}</T>
          ) : (
            !hub.blocked.length && <T>{t("لا يوجد أعضاء محظورون")}</T>
          )}
          {hub?.blocked.map((b) => (
            <B
              key={b.id}
              on={change("إلغاء الحظر", "/hub/block", { id: b.id, on: false })}
            >
              {t("إلغاء حظر ")}
              {b.name}
            </B>
          ))}
        </>
      );
    case "كلمة المرور":
      return (
        <>
          <B
            on={async () => {
              await api("/auth/request-password-change", {});
              Alert.alert(t("راجع بريدك"));
            }}
          >
            {t("إرسال رمز التحقق")}
          </B>
          <Form
            fields="code newPassword"
            submit={async (v) => {
              await api("/auth/confirm-password-change", v);
              await logout(false);
            }}
          />
        </>
      );
    case "البريد":
      return (
        <>
          <Form
            fields="newEmail currentPassword"
            button="إرسال رموز التحقق"
            submit={async (v) => {
              await api("/auth/email-change/request", v);
              Alert.alert(t("راجع البريدين"));
            }}
          />
          <Form
            fields="code newCode"
            submit={async (v) => {
              await api("/auth/email-change/confirm", v);
              update((await api("/auth/me")).user);
              back();
            }}
          />
        </>
      );
    case "تغيير القسم":
      return (
        <Form
          fields="reason"
          submit={(v) =>
            save("/profile/gender-request")({
              ...v,
              gender: u.gender === "male" ? "female" : "male",
            })
          }
          button="طلب مراجعة تغيير القسم"
        />
      );
    case "الدعم":
      return (
        <>
          <Form
            fields="subject message"
            button="راسل الدعم"
            submit={(v) =>
              save("/support/contact")({
                ...v,
                email: u.email,
                username: u.username,
              })
            }
          />
          <Form
            fields="message"
            button="رسالة للإدارة"
            submit={save("/support/admin-message")}
          />
        </>
      );
    case "طلب إشراف":
      return (
        <Form
          fields="fullName age contactEmail reasons notes"
          initial={{ contactEmail: u.email }}
          submit={(v) =>
            save("/admin-applications")({ ...v, age: Number(v.age) })
          }
        />
      );
    case "سؤال جديد":
      return (
        <Form
          fields="category questionText"
          initial={{ isAnonymous: true }}
          submit={save("/fatawa")}
        >
          {(v, set) => (
            <B
              icon={v.isAnonymous ? "check-square" : "square"}
              on={() => set("isAnonymous", !v.isAnonymous)}
            >
              {t("إخفاء اسم السائل")}
            </B>
          )}
        </Form>
      );
    case "الإجابة":
      return (
        <Form
          fields="answerText answerAudioUrl"
          submit={save("/fatawa/" + id + "/answer")}
        />
      );
  }
  if (!u.isAdmin) return null;
  switch (name) {
    case "الإدارة":
      return (
        <>
          {menu([
            "إدارة الأعضاء",
            "المفتون",
            "المكتبة",
            "المجالس",
            "حلقة جديدة",
            "اختبار جديد",
            "إدارة كتاب",
            "إدارة مجلس",
            "أسئلتي",
            ...(main
              ? [
                  "البلاغات",
                  "طلبات الإشراف",
                  "طلبات القسم",
                  "التشغيل",
                  "المتاجر",
                  "صندوق الدعم",
                ]
              : []),
          ])}
        </>
      );
    case "المفتون":
      return (
        <Load path="/admin/muftis">
          {(rows) =>
            rows.map((x) => (
              <Card key={x.id}>
                <Person user={x.user} note={date(x.assignedAt)} />
                {x.userId !== u.id && (
                  <B
                    danger
                    on={change(
                      "سحب الإفتاء",
                      "/admin/muftis/" + x.userId,
                      undefined,
                      "DELETE",
                    )}
                  >
                    {t("سحب الإفتاء")}
                  </B>
                )}
              </Card>
            ))
          }
        </Load>
      );
    case "إدارة الأعضاء":
      return (
        <>
          <Input hint="بحث بالاسم أو المعرّف" value={q} set={search} />
          <Load path="/admin/users">
            {(rows) =>
              rows
                .filter((x) =>
                  (x.displayName + " " + x.username)
                    .toLowerCase()
                    .includes(q.toLowerCase()),
                )

                .map((x) => (
                  <Card key={x.id}>
                    <Person user={x} />
                    {!x.isMainAdmin && x.id !== u.id && (
                      <>
                        {(main || !x.isAdmin) && (
                          <B
                            on={change(
                              t("تغيير حالة ") + x.username,
                              "/admin/users/" + x.id + "/active",
                              { value: !x.isActive },
                            )}
                          >
                            {x.isActive ? "تعطيل" : "تفعيل"}
                          </B>
                        )}
                        {main && (
                          <>
                            <B
                              on={change(
                                t("تغيير صلاحية ") + x.username,
                                "/admin/users/" + x.id + "/admin",
                                { value: !x.isAdmin },
                              )}
                            >
                              {x.isAdmin ? "سحب الإشراف" : "منح الإشراف"}
                            </B>
                            <Row>
                              {["scholar", "official", null].map((b) => (
                                <B
                                  key={String(b)}
                                  on={change(
                                    "تغيير الشارة",
                                    "/hub/admin/badge",
                                    { id: x.id, badge: b },
                                  )}
                                >
                                  {b === "scholar"
                                    ? "عالم"
                                    : b
                                      ? "رسمي"
                                      : "إزالة الشارة"}
                                </B>
                              ))}
                            </Row>
                          </>
                        )}
                        <B
                          on={
                            x.isMufti
                              ? change(
                                  "سحب الإفتاء",
                                  "/admin/muftis/" + x.id,
                                  undefined,
                                  "DELETE",
                                )
                              : change("منح الإفتاء", "/admin/muftis", {
                                  userId: x.id,
                                })
                          }
                        >
                          {x.isMufti ? "سحب الإفتاء" : "تعيين مفتٍ"}
                        </B>
                      </>
                    )}
                  </Card>
                ))
            }
          </Load>
        </>
      );
    case "حلقة جديدة":
      return (
        <Form
          fields="name description"
          initial={{ gender: u.gender }}
          submit={save("/chat/groups")}
        >
          {(v, set) =>
            main ? (
              <Options
                options={genders}
                value={v.gender}
                set={(g) => set("gender", g)}
              />
            ) : null
          }
        </Form>
      );
    case "اختبار جديد":
      return <MakeQuiz />;
    case "إدارة مجلس":
    case "إدارة كتاب": {
      const books = name === "إدارة كتاب",
        fields = books
          ? "title author description language category fileUrl coverImageUrl pages"
          : "title scholar description scheduledFor durationMinutes liveUrl videoUrl coverImageUrl";
      const defaults = Object.fromEntries(
        fields
          .split(" ")
          .filter((k) => item?.[k] != null)
          .map((k) => [k, item[k]]),
      );
      return (
        <Form
          fields={fields}
          initial={{
            ...defaults,
            ...(books ? {} : { kind: item?.kind || "live" }),
          }}
          submit={async (v) => {
            const body = { ...v };
            for (const k of ["pages", "durationMinutes"])
              if (k in v) body[k] = Number(v[k]) || null;
            if (!books) {
              body.scheduledFor = v.scheduledFor
                ? new Date(v.scheduledFor).toISOString()
                : null;
              body[v.kind === "live" ? "videoUrl" : "liveUrl"] = null;
            }
            await save(
              "/admin/" +
                (books ? "books" : "meetings") +
                (item ? "/" + item.id : ""),
              item ? "PATCH" : "POST",
            )(body);
          }}
        >
          {(v, set) =>
            books ? null : (
              <>
                <Options
                  options={{ live: "مباشر", recorded: "مسجّل" }}
                  value={v.kind}
                  set={(k) => set("kind", k)}
                />
                {v.kind === "live" && (
                  <B
                    on={async () =>
                      set("liveUrl", (await api("/google/meet", {})).url)
                    }
                  >
                    {t("إنشاء رابط Meet")}
                  </B>
                )}
              </>
            )
          }
        </Form>
      );
    }
  }
  if (!main) return null;
  switch (name) {
    case "التشغيل":
      return (
        <Load path="/availability">
          {(flags) =>
            ["maintenance", "closed"].map((k) => (
              <B
                key={k}
                on={change(
                  "تغيير حالة المنصة",
                  "/availability",
                  { ...flags, [k]: !flags[k] },
                  "PUT",
                )}
              >
                {t(k === "closed" ? "إغلاق التسجيل" : "وضع الصيانة") +
                  t(flags[k] ? " • مفعّل" : " • متوقف")}
              </B>
            ))
          }
        </Load>
      );
    case "المتاجر":
      return (
        <Load path="/management/stores">
          {(rows) => <Stores rows={rows} />}
        </Load>
      );
    case "طلبات الإشراف":
    case "طلبات القسم": {
      const gender = name === "طلبات القسم";
      return (
        <Load path={gender ? "/management/gender" : "/admin-applications"}>
          {(rows) =>
            rows.map((x) => (
              <Card key={x.id}>
                <T title>
                  {x.username} • {x.target || x.fullName}
                </T>
                <T>{x.reason || x.reasons}</T>
                <T small>{x.notes || x.status}</T>
                {!gender && (
                  <>
                    <T small>
                      {x.age} • {x.contactEmail} • {date(x.createdAt)}
                    </T>
                    {x.status === "pending" && (
                      <Input
                        multi
                        maxLength={1000}
                        hint="رسالة لصاحب الطلب (اختياري)"
                        value={notes[x.id]}
                        set={(value) =>
                          editNote((old) => ({ ...old, [x.id]: value }))
                        }
                      />
                    )}
                  </>
                )}
                {(gender || x.status === "pending") && (
                  <Row>
                    {[true, false].map((a) => (
                      <B
                        key={String(a)}
                        on={
                          gender
                            ? change(
                                t("مراجعة قسم ") + x.username,
                                "/management/gender",
                                { id: x.id, request: x.request, approve: a },
                              )
                            : change(
                                t("مراجعة طلب ") + x.username,
                                "/admin-applications/" + x.id,
                                {
                                  status: a ? "approved" : "rejected",
                                  message: notes[x.id]?.trim() || undefined,
                                },
                                "PATCH",
                              )
                        }
                      >
                        {a ? "قبول" : "رفض"}
                      </B>
                    ))}
                  </Row>
                )}
              </Card>
            ))
          }
        </Load>
      );
    }
    case "البلاغات":
      return (
        <Load path={"/hub/admin?offset=" + offset}>
          {(d) => (
            <>
              <Card>
                {Object.entries(d.stats).map(([k, v]) => (
                  <T key={k}>
                    {{
                      members: t("الأعضاء"),
                      active: t("النشطون اليوم"),
                      comments: t("تعليقات اليوم"),
                      visits: t("فتح المنصة اليوم"),
                    }[k] || k}{" "}
                    • {v}
                  </T>
                ))}
              </Card>
              {d.cases.map((x) => (
                <Card key={x.id}>
                  <T title>
                    {
                      {
                        user: t("عضو"),
                        post: t("منشور"),
                        comment: t("تعليق"),
                        deletion: t("طلب حذف"),
                      }[x.kind]
                    }{" "}
                    • {x.reporter}
                  </T>
                  <T>{x.reason}</T>
                  <T small>{x.summary}</T>
                  {x.kind === "comment" && (
                    <B
                      on={change("تغيير ظهور التعليق", "/hub/admin/comment", {
                        id: x.id,
                        hidden: !x.hidden,
                      })}
                    >
                      {x.hidden ? "إظهار" : "إخفاء"}
                    </B>
                  )}
                  <Row>
                    {[
                      "review",
                      "dismiss",
                      ...(x.kind === "deletion" ? [] : ["resolve"]),
                    ].map((d) => (
                      <B
                        key={d}
                        on={change("تحديث قرار البلاغ", "/hub/admin/review", {
                          id: x.id,
                          decision: d,
                        })}
                      >
                        {d === "review"
                          ? "مراجعة"
                          : d === "dismiss"
                            ? "رفض"
                            : "حلّ"}
                      </B>
                    ))}
                  </Row>
                </Card>
              ))}
              {d.cases.length === 50 && (
                <B on={() => go(name, { offset: offset + 50 })}>
                  {t("المزيد")}
                </B>
              )}
            </>
          )}
        </Load>
      );
    case "صندوق الدعم":
      return (
        <>
          <Load path="/support/contact-email">
            {(r) => (
              <Form
                fields="email"
                initial={{ email: r.email }}
                submit={save("/support/contact-email", "PATCH")}
              />
            )}
          </Load>
          <Load path="/support/messages">
            {(rows) =>
              rows.map((x) => (
                <Card key={x.id}>
                  <T>{x.username}</T>
                  <T>{x.message}</T>
                  <T small>{date(x.sentAt)}</T>
                </Card>
              ))
            }
          </Load>
        </>
      );
    default:
      return null;
  }
}
// نهاية نماذج الحساب والإشراف
