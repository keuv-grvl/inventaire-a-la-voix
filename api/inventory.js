// Fonction serverless Vercel : lit / écrit l'inventaire dans Redis (Upstash).
const crypto = require("crypto");

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const PASSWORD = process.env.INVENTORY_PASSWORD || "";
const KEY = "inventaire-demenagement";

async function redis(cmd) {
  const r = await fetch(URL_, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify(cmd),
  });
  if (!r.ok) throw new Error("redis " + r.status);
  return (await r.json()).result;
}

function passwordOk(given) {
  const a = Buffer.from(String(given || ""));
  const b = Buffer.from(PASSWORD);
  return PASSWORD.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!URL_ || !TOKEN || !PASSWORD) {
    return res.status(500).json({ error: "Configuration manquante (Redis ou INVENTORY_PASSWORD)" });
  }
  if (!passwordOk(req.headers["x-password"])) {
    return res.status(401).json({ error: "Mot de passe incorrect" });
  }
  try {
    if (req.method === "GET") {
      const raw = await redis(["GET", KEY]);
      return res.status(200).json(raw ? JSON.parse(raw) : {});
    }
    if (req.method === "PUT") {
      const body = req.body;
      if (!body || !Array.isArray(body.items) || !Array.isArray(body.rooms)) {
        return res.status(400).json({ error: "Données invalides" });
      }
      const text = JSON.stringify(body);
      if (text.length > 900000) return res.status(413).json({ error: "Trop volumineux" });
      await redis(["SET", KEY, text]);
      return res.status(200).json({ ok: true });
    }
    res.setHeader("Allow", "GET, PUT");
    return res.status(405).json({ error: "Méthode non autorisée" });
  } catch (e) {
    return res.status(500).json({ error: "Erreur serveur" });
  }
};