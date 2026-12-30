import React, { useState } from "react";
import { View, Alert, Image, Share, ScrollView } from "react-native";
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
import { site, attempt, catalog } from "./core";
// بداية الدراسة. الخادم وحده يصحح الاختبار ويقرر صلاحية النشر.
function Quiz({ test }) {
  const { api } = useApp(),
    [answers, set] = useState({}),
    [score, result] = useState(null);
  return (
    <>
      <T title>{test.title}</T>
      <T>{test.description}</T>
      <T small>
        {Object.keys(answers).length} / {test.questions.length} أسئلة مكتملة
      </T>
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
          {score && (
            <>
              <T>
                {score.results[i].isCorrect
                  ? "إجابة صحيحة"
                  : "الإجابة الصحيحة • " +
                    q.options[score.results[i].correctIndex]}
              </T>
              <T small>{score.results[i].explanation}</T>
            </>
          )}
        </Card>
      ))}
      {score && (
        <B
          on={() => {
            set({});
            result(null);
          }}
        >
          إعادة الاختبار
        </B>
      )}
      {!score && (
        <B
          solid
          disabled={Object.keys(answers).length !== test.questions.length}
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
    [q, set] = useState(""),
    [filter, choose] = useState("");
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
        {(rows) => {
          const list = catalog(rows, books, q, filter);
          const filters = books
            ? [...new Set(rows.map((x) => x.category).filter(Boolean))].map(
                (k) => [k, k],
              )
            : [
                ["live", "مباشر"],
                ["recorded", "مسجّل"],
              ];
          return (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ flexDirection: "row-reverse", gap: 7 }}
              >
                {[["", "الكل"], ...filters].map(([k, label]) => (
                  <B key={k} solid={filter === k} on={() => choose(k)}>
                    {label}
                  </B>
                ))}
              </ScrollView>
              {!list.length && (
                <B
                  on={() => {
                    set("");
                    choose("");
                  }}
                >
                  لا نتائج • مسح البحث
                </B>
              )}
              {list.map((x) => (
                <Resource key={x.id} x={x} books={books} />
              ))}
            </>
          );
        }}
      </Load>
    </>
  );
}
function Resource({ x, books, detail = false }) {
  const { user, api, go, back, refresh } = useApp();
  const url = books ? x.fileUrl : x.kind === "live" ? x.liveUrl : x.videoUrl;
  const link = site + (books ? "/library/" : "/sessions/") + x.id;
  return (
    <Card>
      {x.coverImageUrl?.startsWith("https://") && (
        <Image
          source={{ uri: x.coverImageUrl }}
          style={{ height: detail ? 260 : 155, borderRadius: 14 }}
          resizeMode="contain"
        />
      )}
      <T title>{x.title}</T>
      <T small>
        {(books
          ? [x.author, x.category, x.language, x.pages && x.pages + " صفحة"]
          : [
              x.kind === "live" ? "مباشر" : "مسجّل",
              x.scholar,
              date(x.scheduledFor),
              x.durationMinutes && x.durationMinutes + " دقيقة",
            ]
        )
          .filter(Boolean)
          .join(" • ")}
      </T>
      {detail &&
        !books &&
        x.kind === "recorded" &&
        /^https:\/\/[^?#]+\.(mp4|m3u8|mov)(?:[?#]|$)/i.test(url) && (
          <Media item={{ videoUrl: url }} />
        )}
      {detail && !!x.description && <T selectable>{x.description}</T>}
      <Row>
        {!detail && (
          <B
            on={() =>
              go(books ? "تفاصيل الكتاب" : "تفاصيل المجلس", { id: x.id })
            }
          >
            التفاصيل
          </B>
        )}
        {!!url && (
          <B icon="external-link" solid on={() => open(url)}>
            {books
              ? "فتح الكتاب"
              : x.kind === "live"
                ? "انضم عبر Meet"
                : "مشاهدة التسجيل"}
          </B>
        )}
        <B
          icon="share"
          label="مشاركة"
          on={() => Share.share({ message: link })}
        />
        {user.isAdmin && (
          <>
            <B
              icon="edit"
              label="تعديل"
              on={() => go(books ? "إدارة كتاب" : "إدارة مجلس", { item: x })}
            />
            <B
              danger
              icon="trash"
              label="حذف"
              on={() =>
                confirm("حذف " + x.title + "؟", async () => {
                  await api(
                    "/admin/" + (books ? "books/" : "meetings/") + x.id,
                    undefined,
                    "DELETE",
                  );
                  if (detail) back();
                  refresh();
                })
              }
            />
          </>
        )}
      </Row>
    </Card>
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
      {x.status === "published" && <T small>منشورة</T>}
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
      {(user.isMufti || user.isAdmin) &&
        ["pending", "assigned"].includes(x.status) && (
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
    [subject, set] = useState(""),
    [query, search] = useState("");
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
                <B key={m.id} on={() => go("تفاصيل المجلس", { id: m.id })}>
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
    case "تفاصيل الكتاب":
    case "تفاصيل المجلس": {
      const books = name === "تفاصيل الكتاب";
      return (
        <Load path={(books ? "/books/" : "/meetings/") + id}>
          {(x) => <Resource x={x} books={books} detail />}
        </Load>
      );
    }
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
                  <T small>
                    {[
                      { aqeedah: "العقيدة", fiqh: "الفقه", hadith: "الحديث" }[
                        x.subject
                      ],
                      {
                        beginner: "مبتدئ",
                        intermediate: "متوسط",
                        advanced: "متقدم",
                      }[x.level],
                    ]
                      .filter(Boolean)
                      .join(" • ")}
                  </T>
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
                    "% • " +
                    r.attemptsCount +
                    " محاولة"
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
          <Input value={query} set={search} hint="البحث في الأسئلة والإجابات" />
          <Load path={name === "الفتاوى" ? "/fatawa/public" : "/fatawa"}>
            {(rows) =>
              rows
                .filter((x) =>
                  [x.category, x.questionText, x.answerText]
                    .join(" ")
                    .toLowerCase()
                    .includes(query.trim().toLowerCase()),
                )
                .map((x) => <Fatwa key={x.id + ":" + x.answeredAt} item={x} />)
            }
          </Load>
        </>
      );
    default:
      return null;
  }
}
// نهاية الدراسة
