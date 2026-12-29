import { Router, type IRouter } from "express";

const router: IRouter = Router();

router.get("/sitemap.xml", (_req, res): void => {
  const base = "https://tollabal3ilmtruthtry-api-server.vercel.app";

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${base}/</loc></url>
  <url><loc>${base}/download</loc></url>
  <url><loc>${base}/about.html</loc></url>
  <url><loc>${base}/privacy.html</loc></url>
  <url><loc>${base}/terms.html</loc></url>
</urlset>`;

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.send(xml);
});

export default router;
