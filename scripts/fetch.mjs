// Récupère les images postées dans les salons Discord listés dans config.json,
// les télécharge dans site/images/ et met à jour site/data.json.
// Usage : DISCORD_TOKEN=xxx node scripts/fetch.mjs
// Option : FULL_SYNC=1 pour tout reconstruire (retire les images des messages supprimés).

import { readFile, writeFile, mkdir, access, readdir, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = path.join(ROOT, "site");
const IMG_DIR = path.join(SITE, "images");
const DATA_FILE = path.join(SITE, "data.json");
const API = process.env.DISCORD_API || "https://discord.com/api/v10";

const TOKEN = process.env.DISCORD_TOKEN;
const FULL = process.env.FULL_SYNC === "1";
if (!TOKEN) {
  console.error("❌ Variable DISCORD_TOKEN manquante.");
  process.exit(1);
}

const IMG_EXT = /\.(png|jpe?g|gif|webp|avif)$/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(route) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(API + route, {
      headers: { Authorization: `Bot ${TOKEN}`, "User-Agent": "DiscordGallery (github, 1.0)" },
    });
    if (res.status === 429) {
      const body = await res.json().catch(() => ({}));
      await sleep(((body.retry_after ?? 1) * 1000) + 250);
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} sur ${route} : ${await res.text()}`);
    return res.json();
  }
  throw new Error(`Trop de limitations de débit sur ${route}`);
}

const exists = (p) => access(p).then(() => true, () => false);

async function download(url, file) {
  const dest = path.join(IMG_DIR, file);
  if (await exists(dest)) return true;
  const res = await fetch(url);
  if (!res.ok) { console.warn(`  ⚠️  téléchargement impossible (${res.status}) : ${file}`); return false; }
  await writeFile(dest, Buffer.from(await res.arrayBuffer()));
  return true;
}

function extOf(name, contentType) {
  const m = (name || "").match(IMG_EXT);
  if (m) return m[1].toLowerCase().replace("jpeg", "jpg");
  const t = (contentType || "").split("/")[1] || "jpg";
  return t.replace("jpeg", "jpg");
}

// Toutes les images d'un message : pièces jointes + images d'embeds (liens).
function imagesOf(msg) {
  const out = [];
  for (const a of msg.attachments || []) {
    const isImg = (a.content_type || "").startsWith("image/") || IMG_EXT.test(a.filename || "");
    if (!isImg) continue;
    out.push({ key: a.id, url: a.url, ext: extOf(a.filename, a.content_type), w: a.width, h: a.height, spoiler: (a.filename || "").startsWith("SPOILER_") });
  }
  (msg.embeds || []).forEach((e, i) => {
    const img = e.image || (e.type === "image" ? e.thumbnail : null);
    if (!img?.url) return;
    const src = img.proxy_url || img.url;
    out.push({ key: `e${i}`, url: src, ext: extOf(new URL(img.url).pathname, ""), w: img.width, h: img.height });
  });
  return out;
}

async function main() {
  const config = JSON.parse(await readFile(path.join(ROOT, "config.json"), "utf8"));
  await mkdir(IMG_DIR, { recursive: true });

  let data = { title: config.title, channels: [], items: [], cursors: {} };
  if (!FULL && (await exists(DATA_FILE))) data = JSON.parse(await readFile(DATA_FILE, "utf8"));
  data.title = config.title || data.title || "Galerie";
  data.cursors ||= {};
  const known = new Set(data.items.map((i) => i.id));
  const channels = [];
  let added = 0;

  for (const ch of config.channels) {
    const info = await api(`/channels/${ch.id}`);
    const name = ch.name || info.name;
    channels.push({ id: ch.id, name });
    console.log(`📥 #${name}`);

    let after = data.cursors[ch.id] || "0";
    for (;;) {
      const batch = await api(`/channels/${ch.id}/messages?limit=100&after=${after}`);
      if (!batch.length) break;
      batch.sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
      for (const msg of batch) {
        for (const img of imagesOf(msg)) {
          const id = `${msg.id}_${img.key}`;
          if (known.has(id)) continue;
          const file = `${id}.${img.ext}`;
          if (!(await download(img.url, file))) continue;
          data.items.push({
            id,
            channel: ch.id,
            src: `images/${file}`,
            w: img.w || null,
            h: img.h || null,
            spoiler: !!img.spoiler,
            author: msg.author?.global_name || msg.author?.username || "?",
            content: msg.content || "",
            date: msg.timestamp,
            link: info.guild_id ? `https://discord.com/channels/${info.guild_id}/${ch.id}/${msg.id}` : null,
          });
          known.add(id);
          added++;
        }
      }
      after = batch[batch.length - 1].id;
      data.cursors[ch.id] = after;
      if (batch.length < 100) break;
    }
  }

  // Ne garder que les salons encore configurés, du plus récent au plus ancien.
  const ids = new Set(channels.map((c) => c.id));
  data.channels = channels;
  data.items = data.items.filter((i) => ids.has(i.channel)).sort((a, b) => b.date.localeCompare(a.date));
  data.updated = new Date().toISOString();
  await writeFile(DATA_FILE, JSON.stringify(data, null, 1));

  // En resynchronisation complète, supprimer les fichiers qui ne sont plus référencés.
  if (FULL) {
    const used = new Set(data.items.map((i) => path.basename(i.src)));
    for (const f of await readdir(IMG_DIR)) if (!used.has(f) && f !== ".gitkeep") await unlink(path.join(IMG_DIR, f));
  }
  console.log(`✅ ${added} nouvelle(s) image(s) — ${data.items.length} au total.`);
}

main().catch((e) => { console.error("❌", e.message); process.exit(1); });
