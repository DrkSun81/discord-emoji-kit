const express = require("express");
const multer = require("multer");
const sharp = require("sharp");
const cors = require("cors");
const helmet = require("helmet");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = 3000;

// ── Config ──────────────────────────────────────────────────────────────────
const API_KEY = process.env.API_KEY;
const EMOJI_DIR = process.env.EMOJI_DIR || "/srv/emojis";
const BASE_URL = (process.env.BASE_URL || "").replace(/\/$/, "");
const PACK_NAME = process.env.PACK_NAME || "My Emoji Pack";
const PACK_DESCRIPTION = process.env.PACK_DESCRIPTION || "";
const PACK_AUTHOR = process.env.PACK_AUTHOR || "Anonymous";
const MAX_SIZE_MB = parseInt(process.env.MAX_UPLOAD_SIZE_MB || "2");
const ALLOWED_EXT = (process.env.ALLOWED_EXTENSIONS || "png,gif,jpg,jpeg,webp")
  .split(",")
  .map((e) => e.trim().toLowerCase());

if (!API_KEY || API_KEY === "change_me_to_something_secret") {
  console.error("ERROR: Set a secure API_KEY in your .env file before running.");
  process.exit(1);
}

if (!BASE_URL) {
  console.error("ERROR: BASE_URL must be set in your .env file.");
  process.exit(1);
}

// Ensure emoji directory exists
fs.mkdirSync(EMOJI_DIR, { recursive: true });

// ── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(express.json());

// Auth middleware
const requireAuth = (req, res, next) => {
  const auth = req.headers["authorization"];
  if (!auth || auth !== `Bearer ${API_KEY}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
};

// ── Multer setup ─────────────────────────────────────────────────────────────
const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: { fileSize: MAX_SIZE_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).slice(1).toLowerCase();
    if (ALLOWED_EXT.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`File type .${ext} not allowed. Allowed: ${ALLOWED_EXT.join(", ")}`));
    }
  },
});

// ── Helpers ───────────────────────────────────────────────────────────────────
const sanitizeName = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9_\-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");

const getEmojiList = () => {
  try {
    return fs.readdirSync(EMOJI_DIR).filter((f) => {
      const ext = path.extname(f).slice(1).toLowerCase();
      return ALLOWED_EXT.includes(ext);
    });
  } catch {
    return [];
  }
};

const buildManifest = () => {
  const files = getEmojiList();
  return {
    name: PACK_NAME,
    description: PACK_DESCRIPTION,
    author: PACK_AUTHOR,
    version: "1.0.0",
    base_url: BASE_URL,
    emoji_count: files.length,
    updated_at: new Date().toISOString(),
    emojis: files.map((filename) => {
      const name = path.basename(filename, path.extname(filename));
      const ext = path.extname(filename).slice(1).toLowerCase();
      return {
        name,
        filename,
        url: `${BASE_URL}/emojis/${filename}`,
        animated: ext === "gif",
      };
    }),
  };
};

// ── Routes ────────────────────────────────────────────────────────────────────

// Public manifest - anyone with the URL can subscribe to this pack
app.get("/manifest", (req, res) => {
  res.json(buildManifest());
});

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "ok", pack: PACK_NAME, emoji_count: getEmojiList().length });
});

// List all emojis (authenticated)
app.get("/emojis", requireAuth, (req, res) => {
  res.json(buildManifest());
});

// Upload one or more emojis
app.post("/emojis", requireAuth, upload.array("files", 50), async (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: "No files uploaded" });
  }

  const results = [];

  for (const file of req.files) {
    try {
      const originalName = path.basename(file.originalname, path.extname(file.originalname));
      const ext = path.extname(file.originalname).slice(1).toLowerCase();
      let safeName = sanitizeName(originalName);

      if (!safeName) safeName = `emoji_${crypto.randomBytes(4).toString("hex")}`;

      // Avoid collisions
      let filename = `${safeName}.${ext}`;
      let counter = 1;
      while (fs.existsSync(path.join(EMOJI_DIR, filename))) {
        filename = `${safeName}_${counter}.${ext}`;
        counter++;
      }

      const destPath = path.join(EMOJI_DIR, filename);

      // For non-GIF images, run through sharp to validate and optionally resize
      if (ext !== "gif") {
        await sharp(file.buffer)
          .resize(128, 128, { fit: "inside", withoutEnlargement: true })
          .toFile(destPath);
      } else {
        // GIFs pass through as-is (sharp doesn't handle animated GIFs well)
        fs.writeFileSync(destPath, file.buffer);
      }

      results.push({
        name: path.basename(filename, path.extname(filename)),
        filename,
        url: `${BASE_URL}/emojis/${filename}`,
        animated: ext === "gif",
      });
    } catch (err) {
      results.push({ error: err.message, original: file.originalname });
    }
  }

  res.json({ uploaded: results });
});

// Delete an emoji
app.delete("/emojis/:filename", requireAuth, (req, res) => {
  const filename = path.basename(req.params.filename); // prevent path traversal
  const filePath = path.join(EMOJI_DIR, filename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "Emoji not found" });
  }

  try {
    fs.unlinkSync(filePath);
    res.json({ deleted: filename });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Rename an emoji
app.patch("/emojis/:filename", requireAuth, (req, res) => {
  const filename = path.basename(req.params.filename);
  const { new_name } = req.body;

  if (!new_name) return res.status(400).json({ error: "new_name required" });

  const ext = path.extname(filename);
  const safeName = sanitizeName(new_name);
  if (!safeName) return res.status(400).json({ error: "Invalid name" });

  const oldPath = path.join(EMOJI_DIR, filename);
  const newFilename = `${safeName}${ext}`;
  const newPath = path.join(EMOJI_DIR, newFilename);

  if (!fs.existsSync(oldPath)) return res.status(404).json({ error: "Emoji not found" });
  if (fs.existsSync(newPath)) return res.status(409).json({ error: "Name already taken" });

  try {
    fs.renameSync(oldPath, newPath);
    res.json({
      name: safeName,
      filename: newFilename,
      url: `${BASE_URL}/emojis/${newFilename}`,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Error handling ─────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ error: `File too large. Max size: ${MAX_SIZE_MB}MB` });
  }
  console.error(err);
  res.status(500).json({ error: err.message || "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`Discord Emoji Kit API running on port ${PORT}`);
  console.log(`Pack: "${PACK_NAME}" | Base URL: ${BASE_URL}`);
  console.log(`Serving ${getEmojiList().length} emojis`);
});
