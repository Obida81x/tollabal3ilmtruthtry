import type { User, fatawaTable } from "@workspace/db";

// بداية الملف العام: قائمة صريحة حتى لا تنتقل حقول الحساب الخاصة إلى المحتوى.
export function serializeUser(u: User) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    gender: u.gender as "male" | "female",
    country: u.country,
    bio: u.bio,
    avatarUrl: u.avatarUrl,
    isAdmin: u.isAdmin,
    isMainAdmin: u.isMainAdmin,
    isMufti: u.isMufti,
    isActive: u.isActive,
    createdAt: u.createdAt,
  };
}
// نهاية الملف العام

// بداية الملف الخاص: نضيف البريد فقط عند الرد على صاحب الحساب.
export function serializeOwnUser(u: User) {
  return { ...serializeUser(u), email: u.email };
}
// نهاية الملف الخاص

// بداية خصوصية السائل: يبقى المعرّف داخلياً للصلاحيات والإشعارات ولا يظهر للسؤال المجهول.
export function serializeFatwa(
  f: typeof fatawaTable.$inferSelect,
  askerName: string | null = null,
) {
  return {
    id: f.id,
    userId: f.isAnonymous ? null : f.userId,
    muftiId: f.muftiId,
    questionText: f.questionText,
    category: f.category,
    isAnonymous: f.isAnonymous,
    answerText: f.answerText,
    answerAudioUrl: f.answerAudioUrl,
    status: f.status,
    askerName: f.isAnonymous ? null : askerName,
    createdAt: f.createdAt,
    answeredAt: f.answeredAt,
  };
}
// نهاية خصوصية السائل
