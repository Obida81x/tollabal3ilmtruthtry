import React, { useState } from "react";
import { View, Alert, Image, Share } from "react-native";
import {
  useApp,
  Card,
  Row,
  T,
  B,
  Input,
  Load,
  Media,
  Person,
  open,
  date,
  confirm,
} from "./UI";
import { site, attempt } from "./core";
// بداية الدراسة. الخادم وحده يصحح الاختبار ويقرر صلاحية النشر.
function Quiz({ test }) {
  const { api } = useApp(),
    [answers, set] = useState({}),
    [score, result] = useState(null);
  return (
    <>
      <T title>{test.title}</T>
      {score && (
        <Card>
          <T title>
            {score.score} / {score.totalQuestions} • {score.percentage}%
          </T>
        </Card>
      )}
      {test.questions.map((q, i) => (
        <Card key={q.id}>
          <T>
            {i + 1}. {q.prompt}
          </T>
          {q.options.map((opt, j) => (
            <B
              key={j}
              solid={answers[q.id] === j}
              icon={score?.results[i].correctIndex === j ? "check" : undefined}
              on={() => {
                if (!score) set({ ...answers, [q.id]: j });
              }}
            >
              {opt}
            </B>
          ))}
          {score && <T small>{score.results[i].explanation}</T>}
        </Card>
      ))}
      {!score && (
        <B
          solid
          on={async () =>
            result(
              await api(
                "/tests/" + test.id + "/attempt",
                attempt(test.questions, answers),
              ),
            )
          }
        >
          تسليم الإجابات
        </B>
      )}
    </>
  );
}
function Catalog({ books }) {
  const { go, api, refresh, user } = useApp(),
    [q, set] = useState("");
  return (
    <>
      <Input
        value={q}
        set={set}
        hint={books ? "ابحث عن كتاب أو مؤلف" : "ابحث عن مجلس أو شيخ"}
      />
      {user.isAdmin && (
        <B on={() => go(books ? "إدارة كتاب" : "إدارة مجلس")}>
          {books ? "إضافة كتاب" : "إنشاء مجلس"}
        </B>
      )}
      <Load path={books ? "/books" : "/meetings"}>
        {(rows) =>
          rows
            .filter((x) =>
              [x.title, x.author, x.scholar, x.category]
                .join(" ")
                .toLowerCase()
                .includes(q.trim().toLowerCase()),
            )
            .map((x) => {
              const url = x.fileUrl || x.videoUrl || x.liveUrl;
              return (
                <Card key={x.id}>
                  {x.coverImageUrl?.startsWith("https://") && (
                    <Image
                      source={{ uri: x.coverImageUrl }}
                      style={{ height: 155, borderRadius: 14 }}
                      resizeMode="contain"
                    />
                  )}
                  <T title>{x.title}</T>
                  <T small>
                    {books
                      ? [x.author, x.category, x.language, x.pages]
                          .filter(Boolean)
                          .join(" • ")
                      : [x.scholar, date(x.scheduledFor)]
                          .filter(Boolean)
                          .join(" • ")}
                  </T>
                  {!!x.description && <T>{x.description}</T>}
                  <Row>
                    <B icon="external-link" solid on={() => open(url)}>
                      {books
                        ? "فتح الكتاب"
                        : x.liveUrl
                          ? "انضم عبر Meet"
                          : "مشاهدة التسجيل"}
                    </B>
                    <B
                      icon="share"
                      label="مشاركة"
                      on={() =>
                        Share.share({
                          message:
                            site + (books ? "/library/" : "/sessions/") + x.id,
                        })
                      }
                    />
                    {user.isAdmin && (
                      <>
                        <B
                          icon="edit"
                          on={() =>
                            go(books ? "إدارة كتاب" : "إدارة مجلس", { item: x })
                          }
                        />
                        <B
                          danger
                          icon="trash"
                          on={() =>
                            confirm("حذف " + x.title + "؟", async () => {
                              await api(
                                "/admin/" +
                                  (books ? "books/" : "meetings/") +
                                  x.id,
                                undefined,
                                "DELETE",
                              );
                              refresh();
                            })
                          }
                        />
                      </>
                    )}
                  </Row>
                </Card>
              );
            })
        }
      </Load>
    </>
  );
}
function Fatwa({ item: x }) {
  const { api, refresh, user, go } = useApp(),
    [consent, check] = useState(false);
  return (
    <Card>
      <T small>
        {x.category} • {x.askerName || "سؤال"} • {date(x.createdAt)}
      </T>
      <T title>{x.questionText}</T>
      <T>{x.answerText || (!x.answerAudioUrl ? "بانتظار الإجابة" : "")}</T>
      {!!x.answerAudioUrl && <Media item={{ audioUrl: x.answerAudioUrl }} />}
      {x.mine && x.status === "answered" && (
        <>
          <B
            icon={consent ? "check-square" : "square"}
            on={() => check(!consent)}
          >
            أوافق على نشر سؤالي وهذه الإجابة للجميع
          </B>
          <B
            disabled={!consent}
            solid
            on={() =>
              confirm("نشر السؤال والإجابة؟", async () => {
                await api("/fatawa/" + x.id + "/publish", {
                  consent: true,
                  answeredAt: x.answeredAt,
                });
                refresh();
              })
            }
          >
            نشر الفتوى
          </B>
        </>
      )}
      {(user.isMufti || user.isAdmin) && x.status === "pending" && (
        <B on={() => go("الإجابة", { id: x.id })}>إجابة</B>
      )}
    </Card>
  );
}
export default function Learn() {
  const {
      route: { name, id },
      go,
      api,
      user,
      refresh,
    } = useApp(),
    [subject, set] = useState("");
  switch (name) {
    case "عن المنصة":
      return (
        <Load path="/dashboard/summary">
          {(d) => (
            <>
              <Card>
                <T title>مجتمع طلبة العلم</T>
                <T>ملتقى لطلب العلم ومشاركة الفوائد ومتابعة مجالس العلماء.</T>
                <T>
                  {d.memberCount} عضو • {d.postCount} منشور • {d.bookCount} كتاب
                  • {d.meetingCount} مجلس
                </T>
              </Card>
              <T title>المجالس القادمة</T>
              {d.upcomingMeetings.map((m) => (
                <B key={m.id} on={() => open(m.liveUrl)}>
                  {m.title} • {date(m.scheduledFor)}
                </B>
              ))}
            </>
          )}
        </Load>
      );
    case "تحميل التطبيق":
      return (
        <>
          <B
            icon="share"
            on={() => Share.share({ message: site + "/download" })}
          >
            مشاركة
          </B>
          <Load path="/app/stores">
            {(rows) =>
              rows.map((x) => (
                <B key={x.url} on={() => open(x.url)}>
                  {x.name}
                </B>
              ))
            }
          </Load>
        </>
      );
    case "المكتبة":
    case "المجالس":
      return <Catalog books={name === "المكتبة"} />;
    case "الاختبارات":
      return (
        <>
          <Row>
            <B icon="award" on={() => go("المتصدرون")}>
              المتصدرون
            </B>
            {user.isAdmin && <B on={() => go("اختبار جديد")}>إنشاء اختبار</B>}
          </Row>
          <Row>
            {Object.entries({
              "": "الكل",
              fiqh: "الفقه",
              hadith: "الحديث",
              aqeedah: "العقيدة",
            }).map(([k, v]) => (
              <B key={k} solid={subject === k} on={() => set(k)}>
                {v}
              </B>
            ))}
          </Row>
          <Load path={"/tests" + (subject ? "?subject=" + subject : "")}>
            {(rows) =>
              rows.map((x) => (
                <Card key={x.id}>
                  <T title>{x.title}</T>
                  <T>{x.description}</T>
                  <B on={() => go("الاختبار", { id: x.id })}>
                    ابدأ • {x.questionCount} أسئلة
                  </B>
                </Card>
              ))
            }
          </Load>
        </>
      );
    case "الاختبار":
      return (
        <Load path={"/tests/" + id}>{(test) => <Quiz test={test} />}</Load>
      );
    case "المتصدرون":
      return (
        <Load path="/tests/leaderboard">
          {(rows) =>
            rows.map((r, i) => (
              <Card key={r.user.id}>
                <Person
                  user={r.user}
                  note={
                    "#" +
                    (i + 1) +
                    " • " +
                    r.totalScore +
                    " نقطة • " +
                    r.bestPercentage +
                    "%"
                  }
                />
              </Card>
            ))
          }
        </Load>
      );
    case "الفتاوى":
    case "أسئلتي":
      return (
        <>
          <Row>
            <B solid on={() => go("سؤال جديد")}>
              اسأل المفتي
            </B>
            {name === "الفتاوى" && (
              <B on={() => go("أسئلتي")}>
                {user.isAdmin || user.isMufti ? "صندوق الأسئلة" : "أسئلتي"}
              </B>
            )}
          </Row>
          {name === "أسئلتي" && (
            <Load path="/fatawa/notifications">
              {(r) =>
                r.length ? (
                  <B
                    on={async () => {
                      await api("/fatawa/notifications/read", {});
                      refresh();
                    }}
                  >
                    تعليم {r.length} تنبيهات كمقروءة
                  </B>
                ) : null
              }
            </Load>
          )}
          <Load path={name === "الفتاوى" ? "/fatawa/public" : "/fatawa"}>
            {(rows) => rows.map((x) => <Fatwa key={x.id} item={x} />)}
          </Load>
        </>
      );
    default:
      return null;
  }
}
// نهاية الدراسة
