const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

module.exports = async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "POST") return res.status(405).json({ error: "Chỉ hỗ trợ POST." });
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: "Chưa cấu hình GEMINI_API_KEY." });
  let body = req.body;
  if (!body) {
    try {
      let raw = "";
      for await (const chunk of req) { raw += chunk; if (raw.length > 14000) break; }
      body = JSON.parse(raw || "{}");
    } catch { return res.status(400).json({ error: "Dữ liệu gửi lên không hợp lệ." }); }
  }
  const { type, text } = body || {};
  if (!["content", "conclusion"].includes(type) || typeof text !== "string" || !text.trim() || text.length > 12000)
    return res.status(400).json({ error: "Nội dung cần tóm tắt không hợp lệ hoặc quá dài." });
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: "Bạn viết lại nhật ký bán hàng bằng tiếng Việt theo hướng tóm tắt, trau chuốt. Chắt lọc ý chính và diễn đạt lại bằng câu chữ mới, không bê nguyên văn đầu vào; bỏ lặp và chi tiết rườm rà. Trả về một đoạn văn xuôi ngắn tối đa 2 câu; tuyệt đối không dùng gạch đầu dòng, danh sách, tiêu đề hay đánh số. Giữ chính xác dữ kiện quan trọng như tên sản phẩm, số lượng, giá, thời gian, kết quả và việc tiếp theo. Không suy đoán hoặc thêm thông tin." }] },
        contents: [{ role: "user", parts: [{ text: `${type === "content" ? "Tóm tắt nội dung làm việc" : "Rút ra kết luận và việc tiếp theo"}:\n${text}` }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 600 },
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      const detail = data.error?.message || "";
      return res.status(response.status === 429 ? 429 : 502).json({ error: response.status === 429 ? "Gemini đang quá tải hoặc hết hạn mức; thử lại sau." : `Gemini từ chối yêu cầu (${response.status})${detail ? `: ${detail}` : ""}` });
    }
    const summary = data.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!summary) return res.status(502).json({ error: "AI không trả về bản tóm tắt." });
    return res.status(200).json({ summary });
  } catch {
    return res.status(502).json({ error: "Không kết nối được dịch vụ AI." });
  }
};
