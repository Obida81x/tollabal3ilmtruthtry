import cors from "cors";
import { Router } from "express";

// بداية قائمة المصادر: كل نطاق يُحدّد بالبروتوكول والاسم والمنفذ، دون أنماط عامة.
export function originPolicy(
  config = process.env.CORS_ORIGIN,
  mode = process.env.NODE_ENV,
) {
  const trusted = new Set([
    "https://tollabal3ilmtruthtry-api-server.vercel.app",
    "https://tollabal3ilmcommunity.vercel.app",
  ]);
  const development = mode === "development" || mode === "test";
  if (development) {
    trusted.add("http://localhost:5173");
    trusted.add("http://127.0.0.1:5173");
  }
  for (const entry of (config ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)) {
    let url: URL;
    try {
      url = new URL(entry);
    } catch {
      throw new Error("Invalid CORS_ORIGIN configuration");
    }
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    const localHttp = development && loopback && url.protocol === "http:";
    if (
      (!localHttp && url.protocol !== "https:") ||
      url.hostname.includes("*") ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      throw new Error("Expected an explicit trusted origin");
    }
    trusted.add(url.origin);
  }
  // نرفض المصدر غير المسموح قبل أي تغيير، ونترك طلبات التطبيقات الأصلية بلا Origin للمصادقة.
  const policy = Router();
  policy.use((req, res, next) => {
    res.vary("Origin");
    const origin = req.headers.origin;
    if (origin !== undefined && !trusted.has(origin)) {
      res.status(403).json({ error: "Origin not allowed" });
      return;
    }
    next();
  });
  policy.use(
    cors({
      origin: [...trusted],
      credentials: true,
      methods: ["GET", "HEAD", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "Accept"],
    }),
  );
  return policy;
}
// نهاية قائمة المصادر
