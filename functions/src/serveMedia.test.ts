// src/serveMedia.test.ts
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { PassThrough } from "stream";

// 0) Mock pipeline so our fake `res` still works:
jest.mock("stream/promises", () => ({
  __esModule: true,
  pipeline: jest.fn((...streams: any[]) => {
    const res = streams[streams.length - 1];
    const src = streams[0];
    return new Promise<void>((resolve, reject) => {
      src.on("data", (chunk: any) => {
        if (typeof res.send === "function") res.send(chunk);
        else if (typeof res.write === "function") res.write(chunk);
      });
      src.on("end", resolve);
      src.on("error", reject);
    });
  }),
}));

// 1) In-memory GCS mocks:
const mockFile: any = {
  exists:           jest.fn(),
  getMetadata:      jest.fn(),
  getSignedUrl:     jest.fn(),
  createReadStream: jest.fn(),
  createWriteStream: jest.fn(),
};
const mockBucket: any = { file: jest.fn().mockReturnValue(mockFile) };

// 2) Mock Storage client _before_ loading serveMedia:
jest.mock("@google-cloud/storage", () => ({
  Storage: jest.fn().mockImplementation(() => ({ bucket: () => mockBucket })),
}));

// 3) Now import the function under test:
const { serveMedia } = require("./serveMedia");

// 4) Fake Express req/res:
function createReq(opts: any = {}): any {
  return {
    method:  opts.method  || "GET",
    path:    opts.path    || "/foo",
    headers: opts.headers || {},
    query:   opts.query   || {},
  };
}
function createRes(): any {
  const headers: Record<string,string> = {};
  let code = 0, body = "";
  return {
    headers,
    status(c: number) { code = c; return this; },
    set(nameOrObj: any, v?: string) {
      if (typeof nameOrObj === "string") {
        headers[nameOrObj.toLowerCase()] = v!;
      } else {
        for (const k in nameOrObj) {
          headers[k.toLowerCase()] = nameOrObj[k];
        }
      }
      return this;
    },
    send(ch?: any)   { body += (ch ?? ""); return this; },
    write(ch?: any)  { body += (ch ?? ""); return this; },
    redirect(c:number,u:string) { code = c; headers["location"] = u; return this; },
    end()            { return this; },
    getStatus()      { return code; },
    getBody()        { return body; },
  };
}

// 5) Helper stream generator:
function makeStream(DATA: string) {
  const s = new PassThrough();
  process.nextTick(() => { s.push(DATA); s.end(); });
  return s;
}

describe("serveMedia v2 with thumbnail caching", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("405 on non-GET/HEAD", async () => {
    const res = createRes();
    await serveMedia(createReq({ method: "POST" }), res);
    expect(res.getStatus()).toBe(405);
    expect(res.headers["allow"]).toBe("GET, HEAD");
  });

  it("400 on path traversal", async () => {
    const res = createRes();
    await serveMedia(createReq({ path: "/../etc" }), res);
    expect(res.getStatus()).toBe(400);
  });

  it("400 on bad percent-encoding", async () => {
    const res = createRes();
    await serveMedia(createReq({ path: "/%E0%A4%A" }), res);
    expect(res.getStatus()).toBe(400);
  });

  it("404 when file missing", async () => {
    mockFile.exists.mockResolvedValue([false]);
    const res = createRes();
    await serveMedia(createReq({ path: "/no.jpg" }), res);
    expect(res.getStatus()).toBe(404);
  });

  it("500 when exists() throws", async () => {
    mockFile.exists.mockRejectedValue(new Error("boom"));
    const res = createRes();
    await serveMedia(createReq({ path: "/err.jpg" }), res);
    expect(res.getStatus()).toBe(500);
  });

  it("304 on matching ETag", async () => {
    mockFile.exists.mockResolvedValue([true]);
    mockFile.getMetadata.mockResolvedValue([
      { size: 10, contentType: "image/png", md5Hash: "abc", updated: new Date().toISOString() },
    ]);
    const res = createRes();
    await serveMedia(
      createReq({
        path: "/img.png",
        headers: { "if-none-match": '"abc"' },
      }),
      res
    );
    expect(res.getStatus()).toBe(304);
  });

  it("206 for valid byte-range", async () => {
    mockFile.exists.mockResolvedValue([true]);
    mockFile.getMetadata.mockResolvedValue([
      { size: 100, contentType: "video/mp4", md5Hash: null, updated: new Date().toISOString() },
    ]);
    mockFile.createReadStream.mockReturnValue(makeStream("RANGE"));
    const res = createRes();
    await serveMedia(
      createReq({
        path: "/vid.mp4",
        headers: { range: "bytes=10-19" },
      }),
      res
    );
    expect(res.getStatus()).toBe(206);
    expect(res.headers["content-range"]).toBe("bytes 10-19/100");
    expect(res.getBody()).toBe("RANGE");
  });

  it("416 for invalid byte-range", async () => {
    mockFile.exists.mockResolvedValue([true]);
    mockFile.getMetadata.mockResolvedValue([
      { size: 50, contentType: "video/mp4", md5Hash: null, updated: new Date().toISOString() },
    ]);
    const res = createRes();
    await serveMedia(
      createReq({
        path: "/vid.mp4",
        headers: { range: "bytes=60-70" },
      }),
      res
    );
    expect(res.getStatus()).toBe(416);
  });

  it("302 redirect for large files", async () => {
    mockFile.exists.mockResolvedValue([true]);
    mockFile.getMetadata.mockResolvedValue([
      { size: 200 * 1024 * 1024, contentType: "application/octet-stream", md5Hash: null, updated: new Date().toISOString() },
    ]);
    mockFile.getSignedUrl.mockResolvedValue(["https://signed"]);
    const res = createRes();
    await serveMedia(createReq({ path: "/big.bin" }), res);
    expect(res.getStatus()).toBe(302);
    expect(res.headers["location"]).toBe("https://signed");
  });

  it("on-the-fly resize & format without caching query when no w/format", async () => {
    mockFile.exists.mockResolvedValue([true]);
    mockFile.getMetadata.mockResolvedValue([
      { size: 123, contentType: "image/jpeg", md5Hash: "e", updated: new Date().toISOString() },
    ]);
    mockFile.createReadStream.mockReturnValue(makeStream("IMGDATA"));
    const res = createRes();
    await serveMedia(createReq({ path: "/a.jpg" }), res);
    expect(res.getStatus()).toBe(200);
    expect(res.headers["content-type"]).toBe("image/jpeg");
    expect(res.getBody()).toContain("IMGDATA");
  });

  it("on-the-fly resize & format when w/format present", async () => {
    // ensure original exists, but thumbnail does NOT
    mockFile.exists
      .mockResolvedValueOnce([true])  // original
      .mockResolvedValueOnce([false]); // thumb
    mockFile.getMetadata.mockResolvedValueOnce([
      { size: 123, contentType: "image/jpeg", md5Hash: "e", updated: new Date().toISOString() },
    ]);
    mockFile.createReadStream.mockReturnValueOnce(makeStream("IMGDATA"));

    const res = createRes();
    await serveMedia(
      createReq({
        method: "GET",
        path: "/a.jpg",
        query: { w: "42", format: "png" },
      }),
      res
    );

    expect(res.getStatus()).toBe(200);
    expect(res.headers["content-type"]).toBe("image/png");
    expect(res.getBody()).toContain("IMGDATA");
  });

  it("HEAD returns headers only", async () => {
    mockFile.exists.mockResolvedValue([true]);
    mockFile.getMetadata.mockResolvedValue([
      { size: 50, contentType: "image/jpeg", md5Hash: "e", updated: new Date().toISOString() },
    ]);
    const res = createRes();
    await serveMedia(
      createReq({
        method: "HEAD",
        path: "/a.jpg",
        query: { w: "42", format: "png" },
      }),
      res
    );
    expect(res.getStatus()).toBe(200);
    expect(res.headers["content-length"]).toBe("50");
    expect(res.getBody()).toBe("");
  });

  it("full GET fallback for non-image/video", async () => {
    mockFile.exists.mockResolvedValue([true]);
    mockFile.getMetadata.mockResolvedValue([
      { size: 5, contentType: "video/mp4", md5Hash: null, updated: new Date().toISOString() },
    ]);
    mockFile.createReadStream.mockReturnValue(makeStream("VIDDATA"));
    const res = createRes();
    await serveMedia(createReq({ path: "/f.mp4" }), res);
    expect(res.getStatus()).toBe(200);
    expect(res.headers["content-type"]).toBe("video/mp4");
    expect(res.getBody()).toContain("VIDDATA");
  });

  it("302 if thumbnail already cached", async () => {
    mockFile.exists
      .mockResolvedValueOnce([true])  // original
      .mockResolvedValueOnce([true]); // thumb
    mockFile.getMetadata.mockResolvedValueOnce([
      { size: 500, contentType: "image/jpeg", md5Hash: "abc", updated: new Date().toISOString() },
    ]);
    mockFile.getSignedUrl.mockResolvedValueOnce(["https://thumb.signed.url"]);

    const res = createRes();
    await serveMedia(
      createReq({ path: "/images/pic.jpg", query: { w: "150", format: "png" } }),
      res
    );

    expect(res.getStatus()).toBe(302);
    expect(res.headers["location"]).toBe("https://thumb.signed.url");
    expect(mockBucket.file).toHaveBeenCalledWith("_thumbs/150/png/images/pic.jpg");
  });

  it("generates, streams & caches thumbnail when missing", async () => {
    mockFile.exists
      .mockResolvedValueOnce([true])   // original
      .mockResolvedValueOnce([false]); // thumb
    mockFile.getMetadata.mockResolvedValueOnce([
      { size: 800, contentType: "image/png", md5Hash: "def", updated: new Date().toISOString() },
    ]);
    mockFile.createReadStream.mockReturnValueOnce(makeStream("RAWIMAGE"));
    const uploaded = new PassThrough();
    mockFile.createWriteStream.mockReturnValueOnce(uploaded);

    const res = createRes();
    await serveMedia(
      createReq({ path: "/assets/photo.png", query: { w: "200", format: "webp" } }),
      res
    );

    expect(res.getStatus()).toBe(200);
    expect(res.headers["content-type"]).toBe("image/webp");
    expect(res.getBody()).toContain("RAWIMAGE");
    expect(mockBucket.file).toHaveBeenCalledWith("_thumbs/200/webp/assets/photo.png");
    expect(mockFile.createWriteStream).toHaveBeenCalledWith({
      metadata: {
        contentType: "image/webp",
        cacheControl: "public, max-age=31536000, immutable",
      },
    });
  });
});