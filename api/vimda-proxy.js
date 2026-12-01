// Proxy the public VIMDA lookup API through Vercel to the existing Render app.
// Configure VIMDA_ORIGIN on Vercel as the Render service origin (for example https://<service>.onrender.com).
const ALLOWED = new Set([
  "/api/search", "/api/latest", "/api/detail", "/api/info", "/api/update",
  "/api/sheets", "/apps-script.gs",
]);

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const route = String(req.query?.route || "");
  if (!ALLOWED.has(route)) return res.status(404).json({ error: "Không tìm thấy" });
  if (req.method !== "GET" && req.method !== "POST")
    return res.status(405).json({ error: "Phương thức không được hỗ trợ" });

  const origin = String(process.env.VIMDA_ORIGIN || "").trim().replace(/\/+$/, "");
  if (!origin) return res.status(503).json({ error: "Chưa cấu hình VIMDA_ORIGIN trên Vercel" });

  try {
    const target = new URL(route, origin);
    for (const [key, value] of Object.entries(req.query || {})) {
      if (key === "route") continue;
      for (const item of Array.isArray(value) ? value : [value])
        if (item != null) target.searchParams.append(key, String(item));
    }

    const headers = { Accept: req.headers.accept || "*/*" };
    if (req.headers["content-type"]) headers["Content-Type"] = req.headers["content-type"];
    let body;
    if (req.method !== "GET") {
      if (req.body == null) body = undefined;
      else if (Buffer.isBuffer(req.body) || typeof req.body === "string") body = req.body;
      else body = JSON.stringify(req.body);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 50000);
    let upstream;
    try {
      upstream = await fetch(target, { method: req.method, headers, body, signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }
    res.status(upstream.status);
    const contentType = upstream.headers.get("content-type");
    if (contentType) res.setHeader("Content-Type", contentType);
    const payload = Buffer.from(await upstream.arrayBuffer());
    return res.end(payload);
  } catch (error) {
    const timedOut = error?.name === "AbortError";
    return res.status(timedOut ? 504 : 502).json({
      error: timedOut ? "Máy chủ tra cứu VIMDA phản hồi quá lâu" : "Không kết nối được máy chủ tra cứu VIMDA",
    });
  }
};
