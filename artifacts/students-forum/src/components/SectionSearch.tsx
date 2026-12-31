import { useEffect, useState } from "react";
import { FiSearch, FiX, FiExternalLink } from "react-icons/fi";
import { useTranslation } from "@/lib/i18n";
import { Input } from "./ui/input";
import { Button } from "./ui/button";

const labels = {
  people: ["بحث بالاسم أو المعرّف", "Search by name or username"],
  saved: ["ابحث في المحفوظات", "Search saved posts"],
  messages: ["ابحث في الرسائل المحمّلة", "Search loaded messages"],
  comments: ["ابحث في التعليقات", "Search comments"],
  posts: ["ابحث في المنشورات أو باسم الكاتب", "Search posts or authors"],
  profile: ["ابحث في منشوراتي", "Search my posts"],
  books: ["ابحث عن كتاب أو مؤلف", "Search books or authors"],
  sessions: ["ابحث عن مجلس أو شيخ", "Search sessions or scholars"],
  tests: ["ابحث عن اختبار أو مادة", "Search tests or subjects"],
  fatawa: ["ابحث في الأسئلة والأجوبة", "Search questions and answers"],
};
export function useTerm() {
  const [value, set] = useState("");
  const [term, update] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => update(value.trim()), 300);
    return () => clearTimeout(timer);
  }, [value]);
  return { value, set, term: value.trim() ? term : "" };
}

// نوحّد الكتابة للبحث فقط دون تعديل النص المعروض.
function fold(text: string) {
  return text.toLowerCase().replace(/[ـً-ٰٟ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي");
}
export function matches(q: string, ...fields: unknown[]) {
  const text = fold(fields.join(" "));
  return fold(q).trim().split(/\s+/).every(word => text.includes(word));
}
export function SectionSearch({kind, search}: {
  kind: keyof typeof labels; search: ReturnType<typeof useTerm>;
}) {
  const ar = useTranslation().lang === "ar";
  const hint = labels[kind][ar ? 0 : 1];
  const q = search.value.trim();
  return <div role="search" className="space-y-3 mb-4 w-full">
    <div className="relative flex items-center">
      <FiSearch className="absolute start-4 text-primary pointer-events-none" size={19}/>
      <Input type="search" maxLength={120} autoComplete="off" className="px-11"
        aria-label={hint} placeholder={hint} value={search.value} onChange={e=>search.set(e.target.value)}/>
      {search.value && <button type="button" aria-label={ar?"مسح البحث":"Clear search"}
        className="absolute end-1 rounded-lg p-3 text-primary hover:bg-muted" onClick={()=>search.set("")}><FiX/></button>}
    </div>
    {kind === "books" && <div className="flex flex-wrap gap-3 items-center bg-muted p-3 rounded-xl">
      <div className="flex-1 min-w-40">
        <strong className="text-primary">{ar?"مكتبة تراث":"Turath Library"}</strong>
        <p className="text-sm text-muted-foreground">{ar?"اكتب العنوان أو المؤلف أعلاه، ثم افتح تراث للقراءة وتحميل النسخة المصوّرة إن توفّرت.":"Enter a title or author above. Open Turath to read or download available scans."}</p>
      </div>
      <Button asChild><a href={q ? "https://turath.io/search?q=" + encodeURIComponent(q) : "https://turath.io/"}
        target="_blank" rel="noopener noreferrer"><FiExternalLink/>{q ? (ar?"ابحث في تراث":"Search Turath") : (ar?"تصفّح تراث":"Browse Turath")}</a></Button>
    </div>}
  </div>;
}
