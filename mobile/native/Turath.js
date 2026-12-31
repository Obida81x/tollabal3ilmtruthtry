import React, { useEffect, useState } from "react";
import { Alert, ScrollView, Platform, Share } from "react-native";
import * as Secure from "expo-secure-store";
import { Card, T, B, Input, Row, Load, useApp } from "./UI";
import { api as base, demo, turath, matches } from "./core";

export function Library() {
  const { english: e, go, user, api, refresh } = useApp();
  const main = user?.isAdmin && user?.isMainAdmin;
  const [privateView, showHidden] = useState(false);
  const hidden = main && privateView;
  function switchList(v) {
    set("");
    search("");
    move(0);
    choose("");
    toggle(false);
    showHidden(v);
  }
  async function change(b, count) {
    const ok = await new Promise((resolve) =>
      Alert.alert(
        hidden
          ? e
            ? "Restore book"
            : "إعادة إظهار"
          : e
            ? "Hide across the platform"
            : "إخفاء من المنصة",
        b.title,
        [
          {
            text: e ? "Cancel" : "إلغاء",
            style: "cancel",
            onPress: () => resolve(false),
          },
          { text: e ? "Confirm" : "تأكيد", onPress: () => resolve(true) },
        ],
        { cancelable: false },
      ),
    );
    if (!ok) return;
    await api("/turath/manage/" + b.id, { hidden: !hidden }, "PUT");
    if (count === 1 && offset > 0) move(offset - 20);
    refresh();
  }

  const [q, set] = useState(""),
    [term, search] = useState(""),
    [cat, choose] = useState(""),
    [pdf, toggle] = useState(false),
    [offset, move] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => search(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);
  return (
    <>
      <T title>{e ? "Turath Library" : "مكتبة تراث"}</T>
      {main && (
        <Row>
          <B solid={!hidden} icon="eye" on={() => switchList(false)}>
            {e ? "Visible books" : "الكتب الظاهرة"}
          </B>
          <B solid={hidden} icon="eye-off" on={() => switchList(true)}>
            {e ? "Hidden books" : "الكتب المخفية"}
          </B>
        </Row>
      )}
      <Input
        maxLength={120}
        value={q}
        set={(v) => {
          move(0);
          set(v);
        }}
        hint={e ? "Search books or authors" : "ابحث عن كتاب أو مؤلف"}
      />
      <B
        solid={pdf}
        icon="download"
        on={() => {
          toggle(!pdf);
          move(0);
        }}
      >
        {e ? "PDF available" : "متاح بصيغة PDF"}
      </B>
      <Load path={turath(term, cat, pdf, offset, hidden)}>
        {(d) => (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Row>
                {["", ...(d.categories || [])].map((c) => (
                  <B
                    raw
                    solid={c === cat}
                    key={c}
                    on={() => {
                      choose(c);
                      move(0);
                    }}
                  >
                    {c || (e ? "All categories" : "كل التصنيفات")}
                  </B>
                ))}
              </Row>
            </ScrollView>
            <T small>
              {d.count
                ? (e ? "Results " : "عدد النتائج ") + d.count
                : e
                  ? "No results"
                  : "لا توجد نتائج"}
            </T>
            {(d.items || []).map((b) => (
              <Card key={b.id}>
                <T small>
                  {b.category}
                  {b.pdf ? "  •  PDF" : ""}
                </T>
                <T title>{b.title}</T>
                <T>
                  {b.author} · {b.pages} {e ? "pages" : "صفحة"}
                </T>
                {!hidden && (
                  <B
                    icon="book-open"
                    solid
                    on={() => go("تفاصيل الكتاب", { id: b.id })}
                  >
                    {e ? "Read" : "التفاصيل"}
                  </B>
                )}
                {main && (
                  <B
                    icon={hidden ? "eye" : "eye-off"}
                    on={() => change(b, d.items.length)}
                  >
                    {hidden
                      ? e
                        ? "Restore"
                        : "إعادة إظهار"
                      : e
                        ? "Hide book"
                        : "إخفاء الكتاب"}
                  </B>
                )}
              </Card>
            ))}
            {d.count > 20 && (
              <Row>
                <B disabled={!offset} on={() => move(offset - 20)}>
                  {e ? "Previous" : "السابق"}
                </B>
                <T>
                  {offset / 20 + 1} / {Math.ceil(d.count / 20)}
                </T>
                <B
                  disabled={offset + 20 >= d.count}
                  on={() => move(offset + 20)}
                >
                  {e ? "Next" : "التالي"}
                </B>
              </Row>
            )}
          </>
        )}
      </Load>
    </>
  );
}
async function download(b, i, e) {
  const url = base + "/turath/" + b.id + "/pdf/" + (i + 1);
  if (!Number.isSafeInteger(b.id) || !b.parts[i]) throw Error("Invalid PDF");
  const { File, Directory, Paths } = require("expo-file-system");
  const target = new File(
    Paths.cache,
    "Turath-" + b.id + "-" + (i + 1) + "-" + Date.now() + ".pdf",
  );
  try {
    const file = await File.downloadFileAsync(url, target);
    if (Platform.OS === "ios") await Share.share({ url: file.uri });
    else {
      const folder = await Directory.pickDirectoryAsync();
      await file.copy(folder);
      Alert.alert(e ? "Saved" : "تم حفظ الملف");
    }
  } finally {
    if (target.exists) target.delete();
  }
}
export function Reader({ id }) {
  const { user, english: e } = useApp();
  return (
    <Load path={"/turath/" + id}>
      {(b) =>
        b.pages ? (
          <Pages
            key={id}
            b={b}
            storage={(demo ? "demo.turath." : "turath.") + user.id + "." + id}
            e={e}
          />
        ) : (
          <T>{e ? "Unavailable" : "غير متاح"}</T>
        )
      }
    </Load>
  );
}
function Pages({ b, e, storage }) {
  const [page, set] = useState(null),
    [value, edit] = useState(""),
    [font, size] = useState(22),
    [toc, show] = useState(false),
    [q, search] = useState(""),
    [limit, more] = useState(40),
    [info, details] = useState(false);
  useEffect(() => {
    let alive = true;
    Secure.getItemAsync(storage)
      .catch(() => null)
      .then((v) => {
        if (alive) {
          const p = Math.min(b.pages, Math.max(1, Number(v) || 1));
          set(p);
          edit(String(p));
        }
      });
    return () => {
      alive = false;
    };
  }, [storage, b.pages]);
  function jump(n) {
    if (n >= 1 && n <= b.pages && Number.isInteger(n)) {
      set(n);
      edit(String(n));
      show(false);
    } else edit(String(page));
  }
  const rows = toc ? b.toc.filter((h) => matches(q, h.title)) : [];
  const controls = (
    <Row>
      <B disabled={page === 1} on={() => jump(page - 1)}>
        {e ? "Previous" : "السابق"}
      </B>
      <T>
        {page} / {b.pages}
      </T>
      <B disabled={page === b.pages} on={() => jump(page + 1)}>
        {e ? "Next" : "التالي"}
      </B>
    </Row>
  );
  return (
    <>
      <Card>
        <T title>{b.title}</T>
        <T>{b.author}</T>
        {b.info ? (
          <B on={() => details(!info)}>
            {e ? "Book information" : "بطاقة الكتاب"}
          </B>
        ) : null}
        {info && <T>{b.info}</T>}
        {b.toc.length > 0 && (
          <B icon="list" on={() => show(!toc)}>
            {e ? "Contents" : "فهرس الكتاب"}
          </B>
        )}
        {toc && (
          <>
            <Input
              hint={e ? "Search contents" : "ابحث في الفهرس"}
              value={q}
              set={(v) => {
                search(v);
                more(40);
              }}
            />
            {rows.slice(0, limit).map((h, i) => (
              <B raw key={i} on={() => jump(h.page)}>
                {h.page + " · " + h.title}
              </B>
            ))}
            {limit < rows.length && (
              <B on={() => more(limit + 40)}>{e ? "More" : "المزيد"}</B>
            )}
          </>
        )}
        {b.parts.length ? (
          b.parts.map((_, i) => (
            <B key={i} raw icon="download" on={() => download(b, i, e)}>
              {(e ? "Download PDF" : "تحميل PDF") +
                (b.parts.length > 1 ? " " + (i + 1) : "")}
            </B>
          ))
        ) : (
          <T small>{e ? "No PDF available" : "النسخة المصوّرة غير متاحة"}</T>
        )}
      </Card>
      {page !== null && (
        <>
          <Input
            keyboard="numeric"
            hint={e ? "Page" : "الصفحة"}
            value={value}
            set={edit}
          />
          <Row>
            <B on={() => jump(Number(value))}>{e ? "Go" : "انتقل"}</B>
            <B on={() => size(Math.max(16, font - 2))}>A−</B>
            <B on={() => size(Math.min(36, font + 2))}>A+</B>
          </Row>
          {controls}
          <Load path={"/turath/" + b.id + "/page/" + page}>
            {(p) => (
              <TextPage p={p} font={font} storage={storage} page={page} />
            )}
          </Load>
          {controls}
        </>
      )}
    </>
  );
}
function TextPage({ p, font, storage, page }) {
  useEffect(() => {
    if (typeof p.text === "string" && Secure.setItemAsync)
      Secure.setItemAsync(storage, String(page)).catch(() => {});
  }, [storage, page, p.text]);
  return (
    <Card>
      <T title>{p.heading}</T>
      <T
        selectable
        style={{
          fontSize: font,
          lineHeight: font * 2,
          textAlign: "right",
          writingDirection: "rtl",
        }}
      >
        {p.text}
      </T>
      <T small>{[p.volume, p.printed].filter(Boolean).join(" / ")}</T>
    </Card>
  );
}
