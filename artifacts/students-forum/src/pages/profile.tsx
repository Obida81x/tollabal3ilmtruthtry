import {ProfilePosts} from "@/components/ProfilePosts";
import {uploadMedia} from "@/lib/upload";
import {Block,Report,Verified} from "../components/Hub";
import {GoogleOptions} from "@/components/GoogleOptions";
import {GenderRequest} from "./download";
import { useEffect, useState } from "react";
import { Link, useRoute } from "wouter";
import { ShieldCheck } from "lucide-react";
import { FiArrowLeft as ArrowLeft, FiArrowRight as ArrowRight, FiMapPin as MapPin, FiCalendar as Calendar, FiEdit2 as Pencil, FiKey as Key, FiMail as Mail, FiUserCheck as UserCheck } from "react-icons/fi";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetUser,
  customFetch,
  getGetUserQueryKey,
  useUpdateMyProfile,
  getGetCurrentUserQueryKey,
} from "@workspace/api-client-react";
import { useAuth, useRequireAuth, finishLogout, replaceLocalToken } from "@/lib/auth";
import { AppLayout } from "@/components/AppLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { InitialsAvatar } from "@/components/InitialsAvatar";
import { Badge } from "@/components/ui/badge";
import { ArabesqueDivider } from "@/components/Pattern";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateTime } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n";

// ─── Change Password Dialog ───────────────────────────────────────────────────

function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useTranslation();
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!open) {
      setStep(1); setCode(""); setNewPwd(""); setConfirmPwd("");
      setError(null); setCodeSent(false); setSuccess(false);
    }
  }, [open]);

  const requestCode = async () => {
    setError(null); setLoading(true);
    try {
      await customFetch("/api/auth/request-password-change", { method: "POST" });
      setCodeSent(true); setStep(2);
    } catch { setError(t("security.passwordSendError")); }
    finally { setLoading(false); }
  };

  const confirmChange = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    if (newPwd !== confirmPwd) { setError(t("security.passwordMismatch")); return; }
    setLoading(true);
    try {
      await customFetch("/api/auth/confirm-password-change", {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim(), newPassword: newPwd }),
      });
      replaceLocalToken();
      setNewPwd(""); setConfirmPwd(""); setCode("");
      setSuccess(true);
    } catch { setError(t("security.passwordConfirmError")); }
    finally { setLoading(false); }
  };

  return (
    <Dialog open={open} onOpenChange={value => {
      if (loading) return;
      if (success) finishLogout();
      else onOpenChange(value);
    }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle style={{ fontFamily: "var(--app-font-serif)" }}>{t("security.changePassword")}</DialogTitle>
        </DialogHeader>
        {success ? (
          <div className="py-6 text-center text-primary font-medium">{t("security.passwordChanged")}</div>
        ) : step === 1 ? (
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">{t("security.step1Password")}</p>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
              <Button onClick={requestCode} disabled={loading}>
                {loading ? t("security.sendingCode") : t("security.sendCode")}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={confirmChange} className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">{t("security.step2Password")}</p>
            {codeSent && <p className="text-xs text-primary">{t("security.codeSent")}</p>}
            <div>
              <Label>{t("security.code")}</Label>
              <Input value={code} onChange={e => setCode(e.target.value)} required autoFocus inputMode="numeric" maxLength={6} />
            </div>
            <div>
              <Label>{t("security.newPassword")}</Label>
              <Input type="password" value={newPwd} onChange={e => setNewPwd(e.target.value)} required minLength={8} />
            </div>
            <div>
              <Label>{t("security.confirmPassword")}</Label>
              <Input type="password" value={confirmPwd} onChange={e => setConfirmPwd(e.target.value)} required minLength={8} />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
              <Button type="submit" disabled={loading}>{loading ? "…" : t("security.changePassword")}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// بداية تغيير البريد: الطلبات تستخدم نفس هوية الحساب المستخدمة في بقية التطبيق.
function ChangeEmailDialog({ open, onOpenChange, currentEmail, onSuccess }: { open: boolean; onOpenChange: (o: boolean) => void; currentEmail: string; onSuccess: () => void }) {
  const { t,lang } = useTranslation();
  const ar=lang==="ar";
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [code, setCode] = useState("");
  const [success, setSuccess] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newCode, setNewCode] = useState("");

  // نمسح الحقول الحساسة عند الإغلاق ولا نخزّنها في ذاكرة المتصفح الدائمة.
  useEffect(() => {
    if (!open) {
      setStep(1);
      setCurrentPassword("");
      setNewEmail("");
      setCode("");
      setNewCode("");
      setError(null);
      setSuccess(false);
    }
  }, [open]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const request = step === 1;
      if(request&&!currentEmail){setError(ar?"لا يوجد بريد حالي مؤكد لهذا الحساب. تواصل مع الإدارة.":"No current email. Contact support.");return;}
      if(request&&newEmail.trim().toLowerCase()===currentEmail.trim().toLowerCase()){
        setError(ar?"أدخل بريدًا مختلفًا عن البريد الحالي.":"Enter a different email address.");return;
      }
      if(request&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(newEmail.trim())){
        setError(ar?"راجع كتابة البريد الجديد وامتداد النطاق.":"Check the new email address.");return;
      }
      const payload = request ? { newEmail: newEmail.trim().toLowerCase(), currentPassword } : { code, newCode };
      // لا نرسل كلمة المرور لمسار الخادم القديم إذا كانت نسخة المعاينة متصلة به.
      const action = request ? "email-change/request" : "email-change/confirm";
      await customFetch(`/api/auth/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (request) {
        setCurrentPassword("");
        setStep(2);
      } else {
        setCode("");
        setNewCode("");
        setSuccess(true);
        onSuccess();
      }
    } catch (err) {
      const status = err && typeof err === "object" && "status" in err ? err.status : 0;
      if(!status)setError(ar?"تعذر الاتصال. تأكد من الإنترنت ثم حاول مجددًا.":"Connection failed.");
      else if(Number(status)>=500&&status!==503)setError(ar?"حدث خطأ بالخادم. حاول لاحقاً ("+status+").":"Server error "+status);
      else if(status===400&&step===1)setError(ar?"راجع صيغة البريد وكلمة مرور المنصة.":"Check your email format and password.");
      else if(status===403)setError(ar?"تأكد من كلمة مرور حساب مجتمع طلبة العلم، لا كلمة مرور Gmail.":"Enter your community account password.");
      else if(status===409)setError(ar?"هذا العنوان غير متاح. جرّب بريدًا آخر.":"This address is unavailable.");
      else if(status===401)setError(ar?"انتهت الجلسة، سجّل الدخول مجددًا.":"Please sign in again.");
      else if(status===429) setError(t("security.waitEmail"));
      else if (status === 503) {
        const failed=(err as {data?:{failed?:string}}).data?.failed;
        setError(ar?"تعذر الإرسال إلى "+(failed==="current"?"بريدك الحالي":failed==="new"?"البريد الجديد":"البريد")+". تم إلغاء الطلب. أعد المحاولة بعد دقيقة.":t("security.deliveryFailed"));
      }
      else setError(t(step === 1 ? "security.requestFailed" : "security.confirmFailed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={value => { if (!loading) onOpenChange(value); }}>
      <DialogContent className="max-w-md max-h-[88dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle style={{ fontFamily: "var(--app-font-serif)" }}>{t("security.changeEmail")}</DialogTitle>
        </DialogHeader>
        {success ? (
          <div className="py-6 text-center text-primary font-medium">{t("security.emailChanged")}</div>
        ) : step === 1 ? (
          <form key={step} onSubmit={submit} className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">{t("security.step1Email")}</p>
            <p className="text-xs text-muted-foreground"><span className="font-medium">{currentEmail}</span></p>
            <div>
              <Label>{t("security.newEmail")}</Label>
              <Input type="email" dir="ltr" autoCapitalize="none" autoCorrect="off" autoComplete="off" maxLength={254} disabled={loading} value={newEmail} onChange={e => setNewEmail(e.target.value)} required autoFocus />
            </div>
            <div>
              <p className="text-xs mb-2">{ar?"استخدم كلمة مرور مجتمع طلبة العلم. إذا نسيتها، استعدها أولًا من صفحة الدخول.":"Use your platform password. Reset it from sign-in if forgotten."}</p>
              <Label htmlFor="current-password">{t("security.currentPassword")}</Label>
              <Input id="current-password" placeholder={ar?"كلمة مرور حساب المنصة":"Community account password"} type="password" disabled={loading} autoComplete="current-password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} required />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="button" disabled={loading} variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
              <Button type="submit" disabled={loading}>{loading ? t("security.sendingCode") : t("security.sendCode")}</Button>
            </DialogFooter>
          </form>
        ) : (
          <form key={step} onSubmit={submit} className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">{t("security.step2Email")} {ar?"افحص البريد غير المرغوب فيه في الحسابين.":"Check spam in both inboxes."}</p>
            <div>
              <Label htmlFor="old-code"><bdi className="block break-all">{currentEmail}</bdi> {t("security.oldCode")}</Label>
              <Input id="old-code" dir="ltr" pattern="[0-9٠-٩۰-۹]{6}" value={code} onChange={e => setCode(e.target.value)} required autoFocus inputMode="numeric" maxLength={6} />
            </div>
            <div>
              <Label htmlFor="new-code"><bdi className="block break-all">{newEmail}</bdi> {t("security.newCode")}</Label>
              <Input id="new-code" dir="ltr" pattern="[0-9٠-٩۰-۹]{6}" value={newCode} onChange={e => setNewCode(e.target.value)} required inputMode="numeric" maxLength={6} />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="button" disabled={loading} variant="outline" onClick={()=>{setStep(1);setCode("");setNewCode("");setError(null)}}>{ar?"الرجوع لطلب رمزين جديدين":"Request new codes"}</Button>
              <Button type="submit" disabled={loading}>{loading ? "…" : t("security.changeEmail")}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// نهاية تغيير البريد

// ─── Apply to Admin Dialog ────────────────────────────────────────────────────

function ApplyAdminDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useTranslation();
  const { user: me } = useAuth();
  const [form, setForm] = useState({ fullName: "", age: "", email: "", reasons: "", notes: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (open && me) { setForm(f => ({ ...f, fullName: me.displayName ?? "", email: me.email ?? "" })); setError(null); setSuccess(false); }
  }, [open, me]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    const age = Number(form.age);
    if (!age || age < 14 || age > 120) { setError("Please enter a valid age (14–120)."); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/admin-applications", {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: form.fullName, age, contactEmail: form.email, reasons: form.reasons, notes: form.notes || null }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Submission failed"); return; }
      setSuccess(true);
    } catch { setError("Network error"); }
    finally { setLoading(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle style={{ fontFamily: "var(--app-font-serif)" }}>{t("apply.title")}</DialogTitle>
        </DialogHeader>
        {success ? (
          <div className="py-8 text-center text-primary font-medium">{t("apply.success")}</div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">{t("apply.description")}</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>{t("apply.fieldFullName")}</Label>
                <Input value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} required />
              </div>
              <div>
                <Label>{t("apply.fieldAge")}</Label>
                <Input type="number" value={form.age} onChange={e => setForm({ ...form, age: e.target.value })} min="14" max="120" required />
              </div>
            </div>
            <div>
              <Label>{t("apply.fieldEmail")}</Label>
              <Input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required />
            </div>
            <div>
              <Label>{t("apply.fieldReasons")}</Label>
              <Textarea rows={4} value={form.reasons} onChange={e => setForm({ ...form, reasons: e.target.value })} required minLength={10} />
            </div>
            <div>
              <Label>{t("apply.fieldNotes")}</Label>
              <Textarea rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
              <Button type="submit" disabled={loading}>{loading ? t("apply.submitting") : t("apply.submit")}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Profile Page ─────────────────────────────────────────────────────────────

export default function ProfilePage() {
  useRequireAuth();
  const { user: me, refresh } = useAuth();
  const { t, lang } = useTranslation();
  const [, params] = useRoute<{ id: string }>("/profile/:id");
  const id = params?.id ? Number(params.id) : 0;
  const queryClient = useQueryClient();
  const { data: user, isLoading } = useGetUser(id, {
    query: { enabled: !!id && !!me, retry: false, queryKey: [...getGetUserQueryKey(id), me?.id, me?.gender, me?.isAdmin, me?.isMainAdmin] },
  });
  const updateProfile = useUpdateMyProfile();
  const [uploading,waitPhoto]=useState(false)
  // نقص الصورة إلى مربع ونرسل نسخة مصغرة دون بيانات الكاميرا.
  async function photo(file:File){
   if(file.size>12*1024*1024||!/^image\/(jpeg|png|webp)$/.test(file.type)){setError("اختر صورة JPG أو PNG أو WebP حتى ١٢ ميغابايت");return}
   waitPhoto(true);setError(null)
   const local=URL.createObjectURL(file)
   try{
    const img=new Image();img.src=local;await img.decode()
    const size=Math.min(img.naturalWidth,img.naturalHeight),canvas=document.createElement("canvas")
    canvas.width=canvas.height=Math.min(size,768)
    const ctx=canvas.getContext("2d")!
    ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img,(img.naturalWidth-size)/2,(img.naturalHeight-size)/2,size,size,0,0,canvas.width,canvas.height)
    const blob=await new Promise<Blob|null>(r=>canvas.toBlob(r,"image/jpeg",.88))
    if(!blob)throw Error()
    const result=await uploadMedia(new File([blob],"profile.jpg",{type:"image/jpeg"}))
    if(result.kind!=="image")throw Error()
    setForm(f=>({...f,avatarUrl:result.url}))
   }catch{setError("تعذّر رفع الصورة. جرّب صورة أخرى أو أعد المحاولة.")}
   finally{URL.revokeObjectURL(local);waitPhoto(false)}
  }

  // بداية الخروج الشامل: لا نمسح الجلسة المحلية قبل تأكيد الخادم.
  const [ending, setEnding] = useState(false);
  const [endError, setEndError] = useState(false);
  const logoutAll = async () => {
    if (ending || !window.confirm(t("security.logoutConfirm"))) return;
    setEnding(true);
    setEndError(false);
    try {
      await customFetch("/api/auth/logout-all", { method: "POST" });
      finishLogout();
    } catch {
      setEndError(true);
      setEnding(false);
    }
  };
  // نهاية الخروج الشامل

  const isOwn = !!me && !!user && me.id === user.id;
  const BackIcon = lang === "ar" ? ArrowRight : ArrowLeft;

  // Edit profile dialog
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ displayName: "", country: "", bio: "", avatarUrl: "" });
  const [error, setError] = useState<string | null>(null);

  // Security dialogs
  const [pwdOpen, setPwdOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);

  useEffect(() => {
    if (open && user) {
      setForm({ displayName: user.displayName ?? "", country: user.country ?? "", bio: user.bio ?? "", avatarUrl: user.avatarUrl ?? "" });
      setError(null);
    }
  }, [open, user]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    if(uploading)return;
    updateProfile.mutate(
      { data: { displayName: form.displayName.trim(), country: form.country.trim() || null, bio: form.bio.trim() || null, ...(form.avatarUrl!==user?.avatarUrl?{avatarUrl: form.avatarUrl.trim() || null}:{}) } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetUserQueryKey(id) });
          queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
          queryClient.invalidateQueries();refresh(); setOpen(false);
        },
        onError: (err) => setError(err instanceof Error ? err.message : t("profile.saveFailed")),
      },
    );
  };

  return (
    <AppLayout>
      <div className="px-6 lg:px-10 py-8 max-w-3xl mx-auto">
        <Link href={(me?.isAdmin || me?.isMainAdmin)?"/members":"/search"} data-testid="link-back-members">
          <Button variant="ghost" size="sm" className="gap-1 mb-4">
            <BackIcon className="h-4 w-4" /> {t((me?.isAdmin || me?.isMainAdmin)?"members.allMembers":"nav.search")}
          </Button>
        </Link>
        {me && !isLoading && !user && <p role="status">{lang==="ar"?"الملف غير متاح":"Profile unavailable"}</p>}
        {isLoading && <Skeleton className="h-64 w-full" />}
        {user && (
          <>
            <Card className="border-card-border">
              <CardContent className="p-8">
                <div className="flex flex-col items-center text-center">
                  <InitialsAvatar src={user.avatarUrl} name={user.displayName} size="xl" />
                  <h1 className="text-3xl text-foreground mt-4" style={{ fontFamily: "var(--app-font-serif)" }} data-testid="text-profile-name">
                    {user.displayName}
                  </h1>
                  <div className="text-sm text-muted-foreground mt-1">@{user.username}</div>
                  <Badge variant="secondary" className="mt-3" data-testid="badge-profile-gender">
                    {user.gender === "male" ? t("common.brother") : t("common.sister")}
                  </Badge>
                  <Verified id={user.id}/>{!isOwn&&me&&<div className="flex gap-2 flex-wrap mt-2"><Block id={user.id}/><Report kind="user" target={user.id}/></div>}{isOwn&&<Link className="block mt-3 underline" href="/hub">المحفوظات والخصوصية وطلب حذف الحساب</Link>}
                  {!isOwn && me && me.gender===user.gender && <Button asChild className="mt-3"><Link href={"/messages/"+user.id}>{t("nav.messages")}</Link></Button>}
                  {isOwn && (
                    <div className="flex gap-2 mt-4 flex-wrap justify-center">
                      <Button variant="outline" size="sm" className="gap-2" onClick={() => setOpen(true)} data-testid="button-edit-profile">
                        <Pencil className="h-4 w-4" /> {t("profile.editButton")}
                      </Button>
                      {!user.isAdmin && (
                        <Button variant="outline" size="sm" className="gap-2 border-secondary text-secondary hover:bg-secondary/10" onClick={() => setApplyOpen(true)} data-testid="button-apply-admin">
                          <ShieldCheck className="h-4 w-4" /> {t("apply.button")}
                        </Button>
                      )}
                    </div>
                  )}
                  <ArabesqueDivider className="my-6 w-full max-w-xs" />
                  <div className="flex flex-wrap gap-4 justify-center text-sm text-muted-foreground">
                    {user.country && (
                      <div className="inline-flex items-center gap-1">
                        <MapPin className="h-4 w-4" /> {user.country}
                      </div>
                    )}
                    <div className="inline-flex items-center gap-1">
                      <Calendar className="h-4 w-4" />{" "}
                      {t("profile.joined", { date: formatDateTime(user.createdAt, lang === "ar" ? "ar" : undefined, t("common.tba")) })}
                    </div>
                  </div>
                  {user.bio && (
                    <p className="mt-6 text-foreground leading-relaxed max-w-xl" style={{ fontFamily: "var(--app-font-serif)", fontSize: "1.1rem" }} data-testid="text-profile-bio">
                      {user.bio}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            {isOwn&&<ProfilePosts id={id}/>}
            {/* Security Settings — only shown to profile owner */}
            {isOwn && (
              <Card className="border-card-border mt-4">
                <CardContent className="p-6">
                  <h2 className="text-base font-semibold mb-4 flex items-center gap-2" style={{ fontFamily: "var(--app-font-serif)" }}>
                    <Key className="h-4 w-4 text-muted-foreground" />
                    {t("security.settings")}
                  </h2>
                  <div className="grid sm:grid-cols-2 gap-2 [&_button]:w-full [&_button]:whitespace-normal [&_button]:h-auto [&_button]:min-h-11">
                    <GenderRequest gender={user.gender}/>
                    <GoogleOptions mode="link"/>
                    <Button variant="outline" size="sm" className="gap-2" onClick={() => setPwdOpen(true)} data-testid="button-change-password">
                      <Key className="h-4 w-4" /> {t("security.changePassword")}
                    </Button>
                    <Button variant="outline" size="sm" className="gap-2" onClick={() => setEmailOpen(true)} data-testid="button-change-email">
                      <Mail className="h-4 w-4" /> {t("security.changeEmail")}
                    </Button>
                    <Button type="button" variant="outline" size="sm" disabled={ending} onClick={logoutAll} data-testid="logout-all">
                      {t("security.logoutAll")}
                    </Button>
                  </div>
                  {endError && <p role="alert" className="text-sm text-destructive">{t("security.logoutError")}</p>}
                  <p className="text-xs text-muted-foreground mt-3">
                    {me?.email && (
                      <span className="flex items-center gap-1">
                        <UserCheck className="h-3 w-3" /> <bdi className="break-all">{me?.email}</bdi>
                      </span>
                    )}
                  </p>
                </CardContent>
              </Card>
            )}
          </>
        )}

        {/* Edit Profile Dialog */}
        <Dialog open={open} onOpenChange={v=>{if(!uploading)setOpen(v)}}>
          <DialogContent className="max-w-md max-h-[90dvh] overflow-auto">
            <DialogHeader>
              <DialogTitle>{t("profile.editTitle")}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <Label htmlFor="edit-displayName">{t("profile.fieldDisplayName")}</Label>
                <Input id="edit-displayName" value={form.displayName} onChange={e => setForm({ ...form, displayName: e.target.value })} minLength={2} maxLength={60} required data-testid="input-edit-display-name" />
              </div>
              <div>
                <Label htmlFor="edit-country">{t("profile.fieldCountry")}</Label>
                <Input id="edit-country" value={form.country} onChange={e => setForm({ ...form, country: e.target.value })} data-testid="input-edit-country" />
              </div>
              <div>
                <Label htmlFor="edit-bio">{t("profile.fieldBio")}</Label>
                <Textarea id="edit-bio" rows={3} maxLength={280} value={form.bio} onChange={e => setForm({ ...form, bio: e.target.value })} data-testid="input-edit-bio" />
              </div>
              <div>
                <Label htmlFor="edit-avatar">{t("profile.fieldAvatar")}</Label>
                <div className="flex items-center gap-3 py-2">
                <InitialsAvatar name={form.displayName} src={form.avatarUrl} size="xl"/>
                <label className="text-primary cursor-pointer underline" htmlFor="edit-avatar">{uploading?"جارٍ الرفع…":"اختيار صورة"}</label>
                <input id="edit-avatar" type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void photo(file)}} data-testid="input-edit-avatar"/>
                {form.avatarUrl&&<button className="text-destructive" type="button" disabled={uploading} onClick={()=>setForm({...form,avatarUrl:""})}>إزالة</button>}
                </div>
              </div>
              {error && <div className="text-sm text-destructive" data-testid="text-edit-profile-error">{error}</div>}
              <DialogFooter>
                <Button type="button" variant="outline" disabled={uploading} onClick={() => setOpen(false)} data-testid="button-edit-profile-cancel">{t("common.cancel")}</Button>
                <Button type="submit" disabled={uploading||updateProfile.isPending} data-testid="button-edit-profile-save">
                  {updateProfile.isPending ? t("profile.saving") : t("profile.save")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Security Dialogs */}
        <ChangePasswordDialog open={pwdOpen} onOpenChange={setPwdOpen} />
        <ChangeEmailDialog
          open={emailOpen}
          onOpenChange={setEmailOpen}
          currentEmail={me?.email ?? ""}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: getGetUserQueryKey(id) });
            queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
            refresh();
          }}
        />
        <ApplyAdminDialog open={applyOpen} onOpenChange={setApplyOpen} />
      </div>
    </AppLayout>
  );
}
