"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.serveMedia = void 0;
// path glowlist/functions/src/serveMedia.ts
const path = __importStar(require("path"));
const v2_1 = require("firebase-functions/v2");
const storage_1 = require("@google-cloud/storage");
const sharp_1 = __importDefault(require("sharp"));
const promises_1 = require("stream/promises");
const stream_1 = require("stream");
const GCS_BUCKET = "glowlist-1.firebasestorage.app";
const bucket = new storage_1.Storage().bucket(GCS_BUCKET);
const MAX_INLINE_SIZE = 100 * 1024 * 1024; // 100 MB
// Browser cache: 5 min; CDN cache: 1 year; serve stale-while-revalidate; immutable
const CDN_CACHE = "public, max-age=300, s-maxage=31536000, stale-while-revalidate=31536000, immutable";
exports.serveMedia = v2_1.https.onRequest({ region: "europe-west1", memory: "512MiB", timeoutSeconds: 300 }, async (req, res) => {
    // 1) Allow only GET/HEAD
    if (req.method !== "GET" && req.method !== "HEAD") {
        res.set("Allow", "GET, HEAD").status(405).send("Method Not Allowed");
        return;
    }
    // 2) Guard & normalize path
    if (req.path.includes("..")) {
        res.status(400).send("Bad Request");
        return;
    }
    let key = req.path.replace(/^\/+/, "");
    try {
        key = decodeURIComponent(key);
    }
    catch {
        res.status(400).send("Bad Request");
        return;
    }
    key = path.posix.normalize(key);
    if (path.isAbsolute(key) || key.startsWith("../")) {
        res.status(400).send("Bad Request");
        return;
    }
    try {
        // 3) Existence + metadata
        const file = bucket.file(key);
        const [exists] = await file.exists();
        if (!exists) {
            res.status(404).send("Not Found");
            return;
        }
        const [meta] = await file.getMetadata();
        const size = Number(meta.size);
        const ctype = meta.contentType || "application/octet-stream";
        const etag = meta.md5Hash ? `"${meta.md5Hash}"` : undefined;
        const lastMod = meta.updated;
        // 4) Conditional GET (ETag + Last-Modified)
        if (etag)
            res.set("ETag", etag);
        if (lastMod)
            res.set("Last-Modified", new Date(lastMod).toUTCString());
        if (etag && req.headers["if-none-match"] === etag) {
            res.status(304).end();
            return;
        }
        // 5) Byte-range support
        const range = req.headers.range;
        if (range) {
            const m = /^bytes=(\d*)-(\d*)$/.exec(range);
            if (!m) {
                res.status(416).send("Range Not Satisfiable");
                return;
            }
            const start = m[1] ? parseInt(m[1], 10) : 0;
            const end = m[2] ? parseInt(m[2], 10) : size - 1;
            if (start > end || start >= size || end >= size) {
                res.status(416).send("Range Not Satisfiable");
                return;
            }
            res
                .status(206)
                .set({
                "Content-Type": ctype,
                "Content-Length": String(end - start + 1),
                "Content-Range": `bytes ${start}-${end}/${size}`,
                "Accept-Ranges": "bytes",
                "Cache-Control": CDN_CACHE,
                "X-Content-Type-Options": "nosniff",
            });
            await (0, promises_1.pipeline)(file.createReadStream({ start, end }), res);
            return;
        }
        // 6) Redirect very large files (>100 MB)
        if (size > MAX_INLINE_SIZE) {
            const [url] = await file.getSignedUrl({
                action: "read",
                expires: Date.now() + 10 * 60000,
            });
            res.redirect(302, url);
            return;
        }
        // 7) On-the-fly image resize/format with thumbnail caching
        if (req.method === "GET" && ctype.startsWith("image/")) {
            const w = typeof req.query.w === "string"
                ? parseInt(req.query.w, 10)
                : NaN;
            const fmt = typeof req.query.format === "string"
                ? req.query.format.toLowerCase()
                : undefined;
            if (Number.isInteger(w) && w > 0 && ["jpeg", "png", "webp"].includes(fmt)) {
                // thumb path
                const thumbKey = `_thumbs/${w}/${fmt}/${key}`;
                const thumbFile = bucket.file(thumbKey);
                // a) serve existing thumb
                try {
                    const [thumbExists] = await thumbFile.exists();
                    if (thumbExists) {
                        const [thumbUrl] = await thumbFile.getSignedUrl({
                            action: "read",
                            expires: Date.now() + 5 * 60000,
                        });
                        res.redirect(302, thumbUrl);
                        return;
                    }
                }
                catch { /* ignore, fall through to generate */ }
                // b) generate & stream + cache
                res
                    .status(200)
                    .set({
                    "Content-Type": `image/${fmt === "jpeg" ? "jpeg" : fmt}`,
                    "Cache-Control": CDN_CACHE,
                    "X-Content-Type-Options": "nosniff",
                });
                // build transformer
                let transformer = (0, sharp_1.default)().resize(w);
                transformer =
                    fmt === "webp"
                        ? transformer.webp()
                        : fmt === "png"
                            ? transformer.png()
                            : transformer.jpeg();
                // tee into GCS and client
                const pass = new stream_1.PassThrough();
                const uploadStream = thumbFile.createWriteStream({
                    metadata: {
                        contentType: `image/${fmt === "jpeg" ? "jpeg" : fmt}`,
                        cacheControl: "public, max-age=31536000, immutable",
                    },
                });
                (0, promises_1.pipeline)(pass, uploadStream).catch(() => { });
                // pipeline original → transform → tee(res + upload)
                await (0, promises_1.pipeline)(file.createReadStream(), transformer, pass, res);
                return;
            }
        }
        // 8) HEAD fallback
        if (req.method === "HEAD") {
            res
                .status(200)
                .set({
                "Content-Type": ctype,
                "Content-Length": String(size),
                "Accept-Ranges": "bytes",
                "Cache-Control": CDN_CACHE,
                "X-Content-Type-Options": "nosniff",
            })
                .end();
            return;
        }
        // 9) Full GET fallback
        res
            .status(200)
            .set({
            "Content-Type": ctype,
            "Content-Length": String(size),
            "Accept-Ranges": "bytes",
            "Cache-Control": CDN_CACHE,
            "X-Content-Type-Options": "nosniff",
        });
        await (0, promises_1.pipeline)(file.createReadStream(), res);
    }
    catch (err) {
        console.error("serveMedia error:", err);
        if (!res.headersSent)
            res.status(500).send("Internal Error");
    }
});
