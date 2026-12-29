// بداية فحص الإرسال دون توصيل الرسالة لأي مستخدم. نشارك النتيجة بين الطلبات المتزامنة.
export function createPushCheck(
  credentials: () => Promise<{ project: string; access: string } | null>,
  send: typeof fetch = fetch,
) {
  let expires = 0;
  let pending: Promise<void> | undefined;
  async function validate() {
    const info = await credentials();
    if (!info) throw new Error("Push not configured");
    const result = await send(
      "https://fcm.googleapis.com/v1/projects/" +
        encodeURIComponent(info.project) +
        "/messages:send",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: {
          Authorization: "Bearer " + info.access,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          validate_only: true,
          message: {
            topic: "tollab-readiness",
            data: { event: "refresh" },
            android: {
              priority: "HIGH",
              collapse_key: "messages",
              ttl: "300s",
            },
          },
        }),
      },
    );
    await result.body?.cancel();
    if (!result.ok) {
      console.warn("FCM validation failed", result.status);
      throw new Error("Push validation failed");
    }
  }
  return () => {
    if (!pending || Date.now() >= expires) {
      expires = Infinity;
      pending = validate().then(
        () => {
          expires = Date.now() + 300000;
        },
        (error) => {
          expires = Date.now() + 30000;
          throw error;
        },
      );
    }
    return pending;
  };
}
// نهاية الفحص
