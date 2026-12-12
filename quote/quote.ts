import { TelegramClient, Message } from "@mtcute/node";
import type { MessageContext } from "@mtcute/dispatcher";
import type { MtcuteMessageContext } from "@utils/mtcuteTypes";
import { getGlobalClient } from "@utils/runtimeManager";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { createDirectoryInTemp } from "@utils/pathHelpers";
import { npm_install } from "@utils/npm_install";

import { Long } from "@mtcute/core";

function toTlLong(id: string | number | bigint): any {
  // mtcute TL layer requires Long, not JS BigInt (BigInt yields documentEmpty)
  if (typeof id === "bigint") return Long.fromString(id.toString());
  return Long.fromString(String(id));
}

const { execFile } = require("child_process");
import { safeGetReplyMessage, safeGetMessages } from "@utils/safeGetMessages";
import { getPrefixes } from "@utils/pluginManager";
import { logger } from "@utils/logger";
import { getErrorMessage } from "@utils/errorHelpers";
import { sleep as sleepMs } from "@utils/asyncHelpers";
import { thtml as html } from "@mtcute/node";

const DEFAULT_BACKGROUND = "#231d2b/#372e44";
const DEFAULT_EMOJI_BRAND = "apple";
const MAX_QUOTE_MESSAGES = 50;
const QUOTE_EMOJIS = "💜";
const EMOJI_SUFFIXES = [
  "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "😊", "😇", "🙂", "🙃", "😉", "😌", "😍", "🥰", "😘", "😗", "😙", "😚", "😋", "😛", "😝", "😜", "🤪", "🤨", "🧐", "🤓", "😎", "🤩", "🥳", "😏", "😒", "😞", "😔", "😟", "😕", "🙁", "☹️", "😣", "😖", "😫", "😩", "🥺", "😢", "😭", "😤", "😠", "😡", "🤬", "🤯", "😳", "🥵", "🥶", "😱", "😨", "😰", "😥", "😓", "🤗", "🤔", "🤭", "🤫", "🤥", "😶", "😐", "😑", "😬", "🙄", "😯", "😦", "😧", "😮", "😲", "🥱", "😴", "🤤", "😪", "😵", "🤐", "🥴", "🤢", "🤮", "🤧", "😷", "🤒", "🤕", "🤑", "🤠", "😈", "👿", "👹", "👺", "🤡", "💩", "👻", "💀", "☠️", "👽", "👾", "🤖", "🎃", "😺", "😸", "😹", "😻", "😼", "😽", "🙀", "😿", "😾"
];

const customEmojiCache = new Map<string, Buffer | undefined>();
const animatedCustomEmojiCache = new Map<string, Buffer | undefined>();
const animatedFrameCache = new Map<string, AnimatedFrameSet>();
/** Cache entity type - can be a resolved peer entity, sender, or undefined when lookup fails */
type CachedEntity = unknown;

const entityCache = new Map<string, CachedEntity | undefined>();
const avatarCache = new Map<string, Buffer | undefined>();
const EMOJI_FETCH_CONCURRENCY = 8;
const QUOTE_MESSAGE_CONCURRENCY = 8;
const ANIMATED_FRAME_CONCURRENCY = 4;
const TG_STICKER_FPS = 10;
const TG_STICKER_MAX_DURATION = 3;
const TG_STICKER_MAX_FRAMES = 100;
const TG_STICKER_MAX_BYTES = 512 * 1024;
const WEBM_CRF_STEPS = [38, 44, 50, 56];

const QUOTE_PLUGIN_VERSION = "1.14";
const QUOTE_BASE_URL = "https://raw.githubusercontent.com/TeleBoxOrg/TeleBox-Next-Plugins/main/quote";
const QUOTE_ASSETS_BASE_URL = "https://raw.githubusercontent.com/LyoSU/quote-api/master/assets";
const QUOTE_VENDOR_DIR = path.join(quotePluginDir(), "quote", "vendor");
const QUOTE_ASSETS_DIR = path.join(process.cwd(), "assets", "quote");
const QUOTE_DEP_FILES = [
  "generate.js",
  "vendor/emoji-db.js",
  "vendor/emoji-image.js",
  "vendor/image-load-path.js",
  "vendor/image-load-url.js",
  "vendor/index.js",
  "vendor/promise-concurrent.js",
  "vendor/quote-generate/attachments.js",
  "vendor/quote-generate/avatar.js",
  "vendor/quote-generate/canvas-utils.js",
  "vendor/quote-generate/color.js",
  "vendor/quote-generate/composer.js",
  "vendor/quote-generate/constants.js",
  "vendor/quote-generate/index.js",
  "vendor/quote-generate/layout-box.js",
  "vendor/quote-generate/media.js",
  "vendor/quote-generate/text-layout.js",
  "vendor/quote-generate/text-prepare.js",
  "vendor/quote-generate/text-render.js",
  "vendor/quote-generate/text-renderer.js",
  "vendor/user-name.js",
  "assets/icons/insert_drive_file.svg",
  "assets/icons/music_note.svg",
  "assets/icons/play_arrow.svg",
];
const QUOTE_ASSET_FILES = [
  "pattern_02.png",
  "pattern_ny.png",
  "emoji/emoji-apple-image.json",
  "emoji/emoji-google-image.json",
  "emoji/emoji-twitter-image.json",
  "emoji/emoji-joypixels-image.json",
  "emoji/emoji-blob-image.json",
];
const QUOTE_FONT_FILES = [
  { name: "NotoSansCJK-Regular.ttc", url: "https://github.com/notofonts/noto-cjk/raw/main/Sans/OTC/NotoSansCJK-Regular.ttc" },
  { name: "NotoSansCJK-Bold.ttc", url: "https://github.com/notofonts/noto-cjk/raw/main/Sans/OTC/NotoSansCJK-Bold.ttc" },
];

// npm packages required by vendor/ at module load that are NOT in the host
// package.json. Installed on demand in getQuoteGen() before requiring generate.js.
const QUOTE_VENDOR_NPM_DEPS = ["telegraf", "lru-cache", "runes", "jimp", "smartcrop-sharp", "emoji-db"];

let quoteGenPromise: Promise<any> | undefined;
let sharpPromise: Promise<any> | undefined;
let canvasPromise: Promise<any> | undefined;

function quotePluginDir(): string {
  return __dirname;
}


async function fetchToBuffer(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
  return Buffer.from(await res.arrayBuffer());
}

async function downloadFileIfMissingOrChanged(url: string, filePath: string): Promise<void> {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const data = await fetchToBuffer(url);
  if (fs.existsSync(filePath)) {
    const old = fs.readFileSync(filePath);
    if (old.length === data.length && old.equals(data)) return;
  }
  fs.writeFileSync(filePath, data);
}

function projectRoot(): string {
  // TeleBox always starts with cwd = repo root; vendor deps must land here.
  return process.cwd();
}

function projectRequire(): NodeRequire {
  // Resolve from package.json so plugins/* and tsx loaders cannot lose node_modules.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { createRequire } = require("module") as typeof import("module");
  return createRequire(path.join(projectRoot(), "package.json"));
}

function isModuleNotFoundError(err: unknown): boolean {
  const e = err as { code?: string; message?: string };
  if (e?.code === "MODULE_NOT_FOUND" || e?.code === "ERR_MODULE_NOT_FOUND") return true;
  return /Cannot find module/i.test(String(e?.message || err || ""));
}

function forceNpmInstall(pkg: string): void {
  // Prefer host helper (cleans npm_* env). Fallback to direct npm in project root.
  try {
    npm_install(pkg);
  } catch (e: unknown) {
    logger.warn("quote npm_install helper failed, will force npm", { pkg, err: getErrorMessage(e) });
  }
  try {
    projectRequire().resolve(pkg);
    return;
  } catch {
    // still missing after helper — force install into cwd
  }
  const { execFileSync } = require("child_process") as typeof import("child_process");
  logger.warn("quote loader force npm install", { pkg, cwd: projectRoot() });
  execFileSync(
    "npm",
    ["install", pkg, "--no-fund", "--no-audit", "--loglevel=error"],
    {
      cwd: projectRoot(),
      stdio: "pipe",
      encoding: "utf-8",
      env: process.env,
    },
  );
}

function requireOrInstall(pkg: string): unknown {
  const req = projectRequire();
  try {
    return req(pkg);
  } catch (err: unknown) {
    if (!isModuleNotFoundError(err)) throw err;
    logger.warn("quote loader installing npm package", { pkg, cwd: projectRoot() });
    forceNpmInstall(pkg);
    // Drop stale cache entry if any, then require again from project root.
    try {
      const resolved = projectRequire().resolve(pkg);
      delete require.cache[resolved];
    } catch (_: unknown) {
      /* first install — nothing cached */
    }
    return projectRequire()(pkg);
  }
}

async function getSharp(): Promise<any> {
  if (!sharpPromise) sharpPromise = Promise.resolve(requireOrInstall("sharp"));
  return sharpPromise;
}

async function getCanvas(): Promise<any> {
  if (!canvasPromise) canvasPromise = Promise.resolve(requireOrInstall("canvas"));
  return canvasPromise;
}

function quoteResourcesReady(): boolean {
  const quoteDir = path.join(quotePluginDir(), "quote");
  const versionFile = path.join(quoteDir, ".version");
  let currentVersion = "";
  try { currentVersion = fs.readFileSync(versionFile, "utf8").trim(); } catch (_: unknown) { logger.debug("[quote] version file not found, skipping cache check"); }
  if (currentVersion !== QUOTE_PLUGIN_VERSION) return false;
  if (QUOTE_DEP_FILES.some((rel) => !fs.existsSync(path.join(quoteDir, rel)))) return false;
  if (QUOTE_ASSET_FILES.some((rel) => !fs.existsSync(path.join(QUOTE_ASSETS_DIR, rel)))) return false;
  if (QUOTE_FONT_FILES.some((font) => !fs.existsSync(path.join(QUOTE_ASSETS_DIR, font.name)))) return false;
  return true;
}

async function ensureQuoteAssets(): Promise<void> {
  const quoteDir = path.join(quotePluginDir(), "quote");
  const versionFile = path.join(quoteDir, ".version");
  let currentVersion = "";
  try { currentVersion = fs.readFileSync(versionFile, "utf8").trim(); } catch (_: unknown) { logger.debug("[quote] version file not found"); }

  if (currentVersion !== QUOTE_PLUGIN_VERSION) {
    // Refresh every vendor file on a version bump (content-compare skips
    // unchanged ones) so upstream fixes reach existing installs, not just
    // missing files.
    logger.warn("quote loader refreshing vendor", { from: currentVersion || undefined, to: QUOTE_PLUGIN_VERSION, count: QUOTE_DEP_FILES.length });
    await Promise.all(QUOTE_DEP_FILES.map((rel) => downloadFileIfMissingOrChanged(`${QUOTE_BASE_URL}/${rel}`, path.join(quoteDir, rel))));
    fs.mkdirSync(quoteDir, { recursive: true });
    fs.writeFileSync(versionFile, QUOTE_PLUGIN_VERSION);
  }

  const missingAssets = QUOTE_ASSET_FILES.filter((rel) => !fs.existsSync(path.join(QUOTE_ASSETS_DIR, rel)));
  if (missingAssets.length > 0) {
    logger.warn("quote loader downloading missing assets", { count: missingAssets.length });
    await Promise.all(missingAssets.map((rel) => downloadFileIfMissingOrChanged(`${QUOTE_ASSETS_BASE_URL}/${rel}`, path.join(QUOTE_ASSETS_DIR, rel))));
  }

  // Vendor code (emoji-image.js) resolves emoji JSON relative to vendor/../assets/emoji/
  // = plugins/quote/assets/emoji/. Ensure a symlink from there → QUOTE_ASSETS_DIR/emoji.
  const vendorEmojiDir = path.join(quotePluginDir(), "quote", "assets", "emoji");
  if (!fs.existsSync(vendorEmojiDir)) {
    const targetDir = path.join(QUOTE_ASSETS_DIR, "emoji");
    try {
      fs.mkdirSync(path.dirname(vendorEmojiDir), { recursive: true });
      // existsSync returns false for broken symlinks, but symlinkSync throws
      // EEXIST if the stale link is still on disk — remove it first.
      try { fs.unlinkSync(vendorEmojiDir); } catch { /* path truly absent */ }
      fs.symlinkSync(targetDir, vendorEmojiDir, "dir");
      logger.warn("quote loader created emoji symlink", { from: vendorEmojiDir, to: targetDir });
    } catch (e: unknown) {
      logger.warn("quote loader failed to symlink emoji dir", getErrorMessage(e));
    }
  }

  await Promise.all(
    QUOTE_FONT_FILES.map(async (font) => {
      const filePath = path.join(QUOTE_ASSETS_DIR, font.name);
      if (!fs.existsSync(filePath)) {
        logger.warn("quote loader downloading CJK font", { name: font.name });
        await downloadFileIfMissingOrChanged(font.url, filePath);
      }
    })
  );
}

async function getQuoteGen(): Promise<any> {
  if (!quoteGenPromise) {
    quoteGenPromise = (async () => {
      await ensureQuoteAssets();
      requireOrInstall("canvas");
      requireOrInstall("sharp");
      // vendor/ pulls these in at module load (quote-generate/index.js requires
      // telegraf; avatar.js requires lru-cache + runes; media.js requires jimp +
      // smartcrop-sharp; emoji-db.js requires emoji-db). They are not declared in
      // the host package.json, so install on demand into project root node_modules.
      for (const dep of QUOTE_VENDOR_NPM_DEPS) requireOrInstall(dep);
      // Load generate.js via createRequire(plugin dir) so relative vendor paths work
      // and nested require("telegraf") walks up to the project root node_modules.
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { createRequire } = require("module") as typeof import("module");
      const pluginRequire = createRequire(path.join(quotePluginDir(), "quote.ts"));
      return pluginRequire("./quote/generate");
    })().catch((err: unknown) => {
      // Allow next command to retry install/load after a transient failure.
      quoteGenPromise = undefined;
      throw err;
    });
  }
  return quoteGenPromise;
}

function quoteMs(start: number): number {
  return Date.now() - start;
}

function quoteTiming(label: string, start: number, extra?: Record<string, any>): void {
  logger.warn("quote timing", label, `${quoteMs(start)}ms`, extra || "");
}

// Timeout budgets (ms) for MTProto RPCs inside the quote pipeline. Telegram RPCs
// have NO inherent timeout: when the MTProto connection drops/reconnects (which
// happens regularly), an in-flight RPC promise neither resolves nor rejects — it
// sits in the pending-resend queue forever. A bare `.catch()` cannot rescue an
// unsettled promise, so the whole command hangs silently with no error and the
// bot appears unresponsive. We race every RPC against a timer so a stuck call
// rejects, hits the handler's try/catch, and surfaces an error to the user.
const QUOTE_RPC_TIMEOUT_MS = 20000; // per individual RPC (getMessages / edit / reply / delete)
const QUOTE_TOTAL_TIMEOUT_MS = 90000; // hard ceiling for the entire command

class QuoteTimeoutError extends Error {
  constructor(label: string, ms: number) {
    super(`quote operation "${label}" timed out after ${ms}ms (likely a stalled Telegram RPC during a connection drop)`);
    this.name = "QuoteTimeoutError";
  }
}

/**
 * Race a promise against a timeout. On timeout the returned promise REJECTS with
 * QuoteTimeoutError (so the caller's try/catch can report it) and the timer is
 * always cleared to avoid leaks. The underlying RPC is abandoned, not cancelled —
 * mtcute has no cancel — but it no longer blocks the command from completing.
 */
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new QuoteTimeoutError(label, ms)), ms);
    // Don't keep the event loop alive solely for this timer.
    if (typeof timer.unref === "function") timer.unref();
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer)) as Promise<T>;
}

type QuoteArgs = {
  count: number;
  reply: boolean;
  png: boolean;
  img: boolean;
  rate: boolean;
  hidden: boolean;
  media: boolean;
  crop: boolean;
  stories: boolean;
  scale: number;
  color?: string;
  backgroundColor: string;
  emojiBrand: string;
  emojiSuffix: string;
  fabricateText?: string;
};

type QuoteUser = {
  id: number;
  name: string | false;
  first_name: string | false;
  photo: Record<string, never>;
  emoji_status?: { custom_emoji_id?: string; customEmojiBuffer?: Buffer; documentId?: bigint | number; document_id?: bigint | number; customEmojiId?: bigint | number; id?: bigint | number } | string | null;
};

function generateRandomColor(): string {
  return `#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0")}`;
}

function getCommandArgsText(msg: MessageContext, command: string): string {
  const raw = msg.text || "";
  const prefix = getPrefixes().find((p) => raw.startsWith(p)) || raw[0] || "";
  const rest = raw.slice(prefix.length).trimStart();
  if (!rest) return "";
  const first = rest.split(/\s+/, 1)[0] || "";
  const normalized = first.replace(/@\w+$/i, "");
  if (normalized.toLowerCase() !== command.toLowerCase()) return rest;
  return rest.slice(first.length).trimStart();
}

const QUOTE_EMOJI_BRANDS = new Set(["apple", "google", "twitter", "joypixels", "blob"]);

function isColorToken(arg: string): boolean {
  if (!arg) return false;
  const lower = arg.toLowerCase();
  if (lower === "random") return true;
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})(\/#([0-9a-f]{3}|[0-9a-f]{6}))?$/i.test(arg)) return true;
  if (/^\/\/#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(arg)) return true;
  if (/^([0-9a-f]{3}|[0-9a-f]{6})(\/([0-9a-f]{3}|[0-9a-f]{6}))?$/i.test(arg)) return true;
  return false;
}

function normalizeColorToken(arg: string): string {
  const lower = arg.toLowerCase();
  if (lower === "random") return generateRandomColor();
  if (arg.startsWith("//")) return arg;
  if (arg.startsWith("#")) return arg;
  if (/^[0-9a-f]{3,6}(\/[0-9a-f]{3,6})?$/i.test(arg)) {
    return arg.split("/").map((p) => (p.startsWith("#") ? p : `#${p}`)).join("/");
  }
  return arg;
}

function parseArgs(text: string): QuoteArgs {
  const args = text.trim().split(/\s+/).filter(Boolean);
  const out: QuoteArgs = {
    count: 1,
    reply: false,
    png: false,
    img: false,
    rate: false,
    hidden: false,
    media: false,
    crop: false,
    stories: false,
    scale: 2,
    backgroundColor: DEFAULT_BACKGROUND,
    emojiBrand: DEFAULT_EMOJI_BRAND,
    emojiSuffix: QUOTE_EMOJIS,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const lower = arg.toLowerCase();

    if (lower === "r" || lower === "reply") {
      out.reply = true;
      continue;
    }
    if (lower === "png" || lower === "image" || lower === "img") {
      out.png = true;
      out.img = true;
      continue;
    }
    if (lower === "stories" || lower === "story") {
      out.stories = true;
      continue;
    }
    if (lower === "webp" || lower === "quote") {
      out.png = false;
      out.stories = false;
      continue;
    }
    if (lower === "hidden" || lower === "hide" || lower === "anonymous") {
      out.hidden = true;
      continue;
    }
    if (lower === "media" || lower === "m") {
      out.media = true;
      continue;
    }
    if (lower === "crop") {
      out.crop = true;
      continue;
    }
    if (lower === "rate" || lower === "rating") {
      out.rate = true;
      continue;
    }

    const scaleEq = lower.match(/^(?:scale|s)[=:](\d+(?:\.\d+)?)$/);
    if (scaleEq) {
      const s = Number(scaleEq[1]);
      if (Number.isFinite(s) && s > 0) out.scale = Math.min(20, Math.max(1, s));
      continue;
    }
    if (lower === "scale" || lower === "s") {
      const next = args[i + 1];
      const s = next ? Number(next) : NaN;
      if (Number.isFinite(s) && s > 0) {
        out.scale = Math.min(20, Math.max(1, s));
        i++;
      }
      continue;
    }

    const colorEq = lower.match(/^(?:bg|color|background)[=:](.+)$/i);
    if (colorEq) {
      out.backgroundColor = normalizeColorToken(colorEq[1]);
      out.color = out.backgroundColor;
      continue;
    }
    if (lower === "bg" || lower === "color" || lower === "background") {
      const next = args[i + 1];
      if (next && isColorToken(next)) {
        out.backgroundColor = normalizeColorToken(next);
        out.color = out.backgroundColor;
        i++;
      }
      continue;
    }
    if (isColorToken(arg)) {
      out.backgroundColor = normalizeColorToken(arg);
      out.color = out.backgroundColor;
      continue;
    }

    if (QUOTE_EMOJI_BRANDS.has(lower)) {
      out.emojiBrand = lower;
      continue;
    }
    const brandEq = lower.match(/^(?:emoji|brand)[=:]([a-z]+)$/);
    if (brandEq && QUOTE_EMOJI_BRANDS.has(brandEq[1])) {
      out.emojiBrand = brandEq[1];
      continue;
    }

    const n = Number.parseInt(arg, 10);
    if (!Number.isNaN(n) && /^[-+]?\d+$/.test(arg)) {
      out.count = Math.max(-MAX_QUOTE_MESSAGES, Math.min(MAX_QUOTE_MESSAGES, n));
      continue;
    }

    // Not a known flag → part of fabricate text (造谣模式)
    // collect all remaining tokens as the custom message text
    out.fabricateText = args.slice(i).join(" ");
    break;
  }

  out.emojiSuffix = `${QUOTE_EMOJIS}${EMOJI_SUFFIXES[Math.floor(Math.random() * EMOJI_SUFFIXES.length)]}💜`;
  return out;
}

function wantsQuoteHelp(argsText: string): boolean {
  const t = argsText.trim().toLowerCase();
  if (!t) return false;
  return /^(help|\?|h|帮助)$/i.test(t) || /(?:^|\s)(help|\?|帮助)(?:\s|$)/i.test(t);
}

function foldSection(title: string, body: string): string {
  // 标签与正文之间禁止换行：<blockquote expandable>内容</blockquote>
  return `${title}\n<blockquote expandable>${body}</blockquote>`;
}

function buildQuoteHelpText(): string {
  const prefixes = getPrefixes();
  const mainPrefix = prefixes[0] || ".";
  const cmd = `${mainPrefix}q`;
  const cmdFull = `${mainPrefix}quote`;
  // 完整 helptext 单段进 description；标题外露，板块正文用可折叠 blockquote
  // （.help quote 会整段显示在「功能描述」，不再依赖 help 壳的短「使用方法」）
  return [
    `本地 glass 渲染：语音/文件/音频行、视频/GIF 角标、转发标签、管理员头衔`,
    ``,
    foldSection(
      `- 基础用法`,
      [
        `使用 <code>${cmd}</code> 或 <code>${cmdFull}</code> 回复一条消息生成语录贴纸`,
        `使用 <code>${cmd} [消息数]</code> 连续引用多条（最多 ${MAX_QUOTE_MESSAGES}）`,
        `使用 <code>${cmd} r</code> / <code>${cmd} reply</code> 在气泡内显示被回复内容`,
      ].join("\n"),
    ),
    ``,
    foldSection(
      `- 输出格式（默认 webp 贴纸）`,
      [
        `使用 <code>${cmd} webp</code> - 静态 WebP 贴纸（默认）`,
        `使用 <code>${cmd} image</code> / <code>${cmd} png</code> - 背景大图 (PNG)`,
        `使用 <code>${cmd} stories</code> - 故事模式 (720×1280 PNG)`,
      ].join("\n"),
    ),
    ``,
    foldSection(
      `- 显示选项`,
      [
        `使用 <code>${cmd} hidden</code> - 隐藏头像与昵称`,
        `使用 <code>${cmd} media</code> - 强制附带媒体预览`,
        `使用 <code>${cmd} crop</code> - 媒体按比例裁剪`,
      ].join("\n"),
    ),
    ``,
    foldSection(
      `- 样式`,
      [
        `使用 <code>${cmd} #1b1429</code> 或 <code>${cmd} #111/#222</code> - 背景色 / 渐变`,
        `使用 <code>${cmd} bg random</code> - 随机背景色`,
        `使用 <code>${cmd} scale 2</code> - 缩放 1–20（默认 2）`,
        `使用 <code>${cmd} apple</code> / <code>google</code> / <code>twitter</code> / <code>joypixels</code> / <code>blob</code> - Emoji 风格`,
      ].join("\n"),
    ),
    ``,
    foldSection(
      `- 组合示例`,
      [
        `<code>${cmd} r 3</code>`,
        `<code>${cmd} stories #231d2b/#372e44</code>`,
        `<code>${cmd} image r hidden scale 3</code>`,
        `<code>${cmd} help</code> - 显示本帮助`,
      ].join("\n"),
    ),
  ].join("\n");
}

function asBigInt(value: unknown): bigint | undefined {
  if (value === undefined || value === null) return undefined;
  try {
    const raw = (value as { value?: unknown })?.value ?? value;
    return BigInt(raw as bigint | number | string);
  } catch (_: unknown) { logger.debug("[quote] BigInt conversion failed", _); return undefined; }
}

function idNumber(value: unknown): number {
  const raw = (value as { value?: unknown })?.value ?? value;
  if (typeof raw === "bigint") return Number(raw);
  if (typeof raw === "number") return raw;
  if (typeof raw !== "string") return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function peerIdNumber(peer: unknown): number {
  if (!peer) return 0;
  const obj = peer as Record<string, unknown>;
  return idNumber(obj.userId ?? obj.chatId ?? obj.channelId ?? obj.id ?? peer);
}

function senderIdNumber(msg: MessageContext): number {
  return idNumber(msg.sender?.id ?? (msg.raw as { fromId?: { userId?: number } })?.fromId?.userId ?? 0);
}

function isApiMessage(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const obj = value as Record<string, unknown>;
  return typeof obj.id === "number" && (
    obj.className === "Message" ||
    obj._ === "message" ||
    "message" in obj ||
    "media" in obj ||
    "peerId" in obj ||
    "fromId" in obj ||
    "senderId" in obj
  );
}

function quoteSenderKey(message: unknown): string {
  if (!message) return "";
  const obj = message as Record<string, unknown>;
  const fromObj = obj.from as Record<string, unknown> | undefined;
  const fromId = fromObj?.id ?? obj.chatId ?? obj.senderId ?? obj.fromId ?? obj.peerId;
  const n = peerIdNumber(fromId);
  return n ? String(n) : "";
}

function emojiStatusPayload(entity: unknown, customEmojiBuffer?: Buffer): { custom_emoji_id: string; customEmojiBuffer?: Buffer } | undefined {
  const id = emojiStatusIdFromEntity(entity);
  if (!id) return undefined;
  // Always keep string IDs — Number loses precision above MAX_SAFE_INTEGER and
  // vendor map lookups are string-keyed.
  return { custom_emoji_id: id, ...(customEmojiBuffer ? { customEmojiBuffer } : {}) };
}

function displayName(entity: unknown): string {
  if (!entity) return "User";
  const obj = entity as Record<string, unknown>;
  const first = (obj.firstName || obj.first_name || "") as string;
  const last = (obj.lastName || obj.last_name || "") as string;
  const title = (obj.title || "") as string;
  const username = obj.username ? `@${obj.username}` as string : "";
  return [first, last].filter(Boolean).join(" ") || title || username || "User";
}

interface FwdInfo {
  fromId?: unknown;
  from_id?: unknown;
  savedFromPeer?: unknown;
  saved_from_peer?: unknown;
  fromName?: string;
  from_name?: string;
  postAuthor?: string;
  post_author?: string;
}

function fwdHeaderName(fwd: FwdInfo): string | undefined {
  return fwd?.fromName || fwd?.from_name || fwd?.postAuthor || fwd?.post_author || undefined;
}

function fwdPeer(fwd: FwdInfo): unknown {
  return fwd?.fromId ?? fwd?.from_id ?? fwd?.savedFromPeer ?? fwd?.saved_from_peer;
}

async function forwardedSource(msg: MessageContext): Promise<{ peer?: unknown; entity?: unknown; name?: string; anonymous: boolean } | undefined> {
  const rawFwd = (msg.raw as { fwdFrom?: unknown })?.fwdFrom;
  if (!rawFwd) return undefined;
  const fwd = rawFwd as { fromId?: unknown; from_id?: unknown; savedFromPeer?: unknown; saved_from_peer?: unknown; fromName?: string; from_name?: string };
  const client = await getGlobalClient().catch((e) => { logger.warn("[quote] forwardedSource: getGlobalClient failed", getErrorMessage(e)); return null; });
  const peer = fwdPeer(fwd);
  const headerName = fwdHeaderName(fwd);

  if (peer) {
    const entity = await getPeerEntity(client, peer);
    return { peer, entity, name: displayName(entity) || headerName || "Forwarded", anonymous: !entity && !!headerName };
  }

  if (headerName) return { name: headerName, anonymous: true };
  return { anonymous: true };
}

function stableEntityKey(entity: unknown): string | undefined {
  const obj = entity as Record<string, unknown>;
  const raw = obj.id ?? obj.userId ?? obj.channelId ?? obj.chatId ?? obj.accessHash ?? entity;
  if (!raw) return undefined;
  try { return typeof raw === "bigint" ? raw.toString() : JSON.stringify(raw, (_, v) => typeof v === "bigint" ? v.toString() : v); } catch (_: unknown) { logger.debug("[quote] JSON stringify failed, falling back to String()", _); return String(raw); }
}

async function getPeerEntity(client: unknown, peer: unknown): Promise<unknown | undefined> {
  if (!client || !peer) return undefined;
  const key = JSON.stringify(peer, (_, v) => typeof v === "bigint" ? v.toString() : v);
  if (entityCache.has(key)) return entityCache.get(key);
  try {
    const clientWithInternals = client as { resolvePeer: (p: unknown) => Promise<unknown> };
    const entity = await clientWithInternals.resolvePeer(peer);
    entityCache.set(key, entity);
    return entity;
  } catch (_: unknown) {
    entityCache.set(key, undefined);
    return undefined;
  }
}

async function ensureFullUser(client: any, entity: any): Promise<any> {
  if (!client || !entity) return entity;
  try {
    const isMin = !!(entity.isMin || entity.raw?.min);
    const hasStatusField =
      entity.emojiStatus != null ||
      entity.emoji_status != null ||
      entity.raw?.emojiStatus != null ||
      entity.raw?.emoji_status != null;
    // min peers omit many fields including emojiStatus; refresh when missing
    if (!isMin && hasStatusField) return entity;
    if (entity.type && entity.type !== "user") return entity;
    if (typeof client.getUsers !== "function") return entity;
    const users = await withTimeout(
      client.getUsers(entity),
      QUOTE_RPC_TIMEOUT_MS,
      "quote.ensureFullUser.getUsers",
    );
    const full = Array.isArray(users) ? users[0] : users;
    return full || entity;
  } catch (err: unknown) {
    logger.debug("quote ensureFullUser failed", getErrorMessage(err));
    return entity;
  }
}

async function senderEntity(msg: MessageContext): Promise<unknown | undefined> {
  const peer = msg.sender?.id;
  const key = peer ? `sender:${stableEntityKey(peer)}` : undefined;
  if (key && entityCache.has(key)) return entityCache.get(key);
  const client = await getGlobalClient().catch((e) => { logger.warn("[quote] senderEntity: getGlobalClient failed", getErrorMessage(e)); return null; });
  try {
    let sender: any = msg.sender;
    if (sender) {
      sender = await ensureFullUser(client, sender);
      if (key) entityCache.set(key, sender);
      return sender;
    }
  } catch (err: unknown) {
    logger.debug("quote: sender entity from message failed", err);
  }
  let entity: any = await getPeerEntity(client, peer);
  entity = await ensureFullUser(client, entity);
  if (key) entityCache.set(key, entity);
  return entity;
}

function longishToString(value: unknown): string | undefined {
  if (value == null || value === "") return undefined;
  try {
    if (typeof value === "object" && value !== null) {
      const o = value as any;
      if (typeof o.toString === "function") {
        const s = o.toString();
        // Long.toString() is decimal; reject default Object string
        if (s && s !== "[object Object]") return s;
      }
      if (o.value != null) return String(o.value);
      // JSON Long {low,high,unsigned}
      if (typeof o.low === "number" && typeof o.high === "number") {
        return Long.fromBits(o.low, o.high, !!o.unsigned).toString();
      }
    }
    const s = String(value);
    return s && s !== "undefined" && s !== "null" ? s : undefined;
  } catch {
    return undefined;
  }
}

function emojiStatusIdFromEntity(entity: unknown): string | undefined {
  if (!entity || typeof entity !== "object") return undefined;
  const obj = entity as Record<string, unknown>;
  const status = obj.emojiStatus ?? obj.emoji_status;
  if (!status) return undefined;
  // mtcute EmojiStatus: getter `.emoji` returns Long/document id (also works for collectible)
  if (typeof status === "object" && status !== null) {
    const statusObj = status as Record<string, unknown>;
    try {
      const viaGetter = (status as { emoji?: unknown }).emoji;
      const s = longishToString(viaGetter);
      if (s) return s;
    } catch { /* ignore */ }
    const documentId =
      statusObj.emoji ??
      statusObj.documentId ??
      statusObj.document_id ??
      statusObj.customEmojiId ??
      statusObj.custom_emoji_id ??
      // collectible pattern is NOT the status emoji — skip patternDocumentId as primary
      (statusObj.raw as Record<string, unknown> | undefined)?.documentId ??
      (statusObj.raw as Record<string, unknown> | undefined)?.document_id ??
      // last resort: plain id (but not collectibleId)
      (statusObj.id != null && statusObj.collectibleId == null && statusObj.collectible_id == null ? statusObj.id : undefined);
    return longishToString(documentId);
  }
  // Primitive value (bigint, number, string) or Long-like
  return longishToString((status as any)?.value ?? status);
}

/** Loose document attribute shape used when reading media metadata for quotes. */
type LooseDocAttr = {
  duration?: number;
  voiceDuration?: number;
  title?: string;
  fileName?: string;
  file_name?: string;
  performer?: string;
  artist?: string;
  waveform?: unknown;
  className?: string;
  _?: string;
};

function getDocumentAttributes(msg: MessageContext): unknown[] {
  const doc = (msg.media as { document?: { attributes?: unknown[] } })?.document ?? (msg.raw as { document?: { attributes?: unknown[] } })?.document;
  return doc?.attributes ?? [];
}

function audioAttribute(msg: MessageContext): LooseDocAttr | undefined {
  const found = getDocumentAttributes(msg).find((a: unknown) => {
    if (!a || typeof a !== "object") return false;
    const obj = a as Record<string, { name?: string } | undefined>;
    const className = String(obj.className ?? "");
    const ctorName = obj.constructor?.name ? String(obj.constructor.name) : "";
    return (className || ctorName || "").includes("Audio");
  });
  return found as LooseDocAttr | undefined;
}

function voiceWaveform(msg: MessageContext): number[] | undefined {
  const attr = audioAttribute(msg);
  const raw = attr?.waveform;
  if (!raw) return undefined;
  let arr: number[];
  if (Array.isArray(raw)) arr = raw.map((x: unknown) => Number(x) || 0);
  else if (Buffer.isBuffer(raw) || raw instanceof Uint8Array) arr = Array.from(raw as Uint8Array).map((x) => Number(x) || 0);
  else return undefined;
  if (!arr.length) return undefined;
  return arr.map((x) => Math.max(0, Math.min(31, x)));
}

function messageDate(msg: MessageContext): number | undefined {
  const date = msg.date;
  if (date instanceof Date) return Math.floor(date.getTime() / 1000);
  if (typeof date === "number") return date;
  return undefined;
}

function getDocumentAttribute(a: unknown, key: string): string {
  if (!a || typeof a !== "object") return "";
  const obj = a as Record<string, unknown>;
  return String(obj[key] ?? "");
}

function getMediaKind(msg: MessageContext): string | undefined {
  const media = msg.media as { className?: string; constructor?: { name?: string } } | undefined;
  if (!media) return undefined;
  const cls = media.className || media.constructor?.name || "";
  const attrs = getDocumentAttributes(msg);
  if (attrs.some((a: unknown) => getDocumentAttribute(a, "className").includes("Sticker"))) return "sticker";
  if (attrs.some((a: unknown) => getDocumentAttribute(a, "className").includes("Animated")) || cls.includes("Dice")) return "animation";
  if (attrs.some((a: unknown) => getDocumentAttribute(a, "className").includes("Audio") && (a as Record<string, unknown>)?.voice)) return "voice";
  if (attrs.some((a: unknown) => getDocumentAttribute(a, "className").includes("Audio"))) return "audio";
  if (attrs.some((a: unknown) => getDocumentAttribute(a, "className").includes("Video") && (a as Record<string, unknown>)?.roundMessage)) return "round";
  if (attrs.some((a: unknown) => getDocumentAttribute(a, "className").includes("Video"))) return "video";
  if (cls.includes("Photo")) return "photo";
  if (cls.includes("Geo")) return "location";
  if (cls.includes("Venue")) return "venue";
  if (cls.includes("Contact")) return "contact";
  if (cls.includes("Poll")) return "poll";
  if (cls.includes("Document")) return "document";
  return "media";
}

function mediaFallbackText(msg: MessageContext): string {
  const kind = getMediaKind(msg);
  if (!kind) return "";
  const map: Record<string, string> = {
    photo: "[照片]", video: "[视频]", round: "[圆形视频]", animation: "[动画]",
    sticker: "[贴纸]", voice: "[语音]", audio: "[音频]", document: "[文件]",
    location: "[位置]", venue: "[地点]", contact: "[联系人]", poll: "[投票]", media: "[媒体]"
  };
  return map[kind] || "[媒体]";
}

function hasPreviewMedia(msg: MessageContext): boolean {
  const kind = getMediaKind(msg);
  return kind === "photo" || kind === "sticker" || kind === "animation" || kind === "document";
}

function messageText(msg: MessageContext): string {
  const text = msg.text || "";
  if (typeof text === "string" && text.trim()) return text;
  const kind = getMediaKind(msg);
  if (kind === "photo" || kind === "sticker" || kind === "animation" || kind === "document") return "";
  return mediaFallbackText(msg);
}

function entityKind(e: any): string {
  // mtcute MessageEntity uses .kind / .params.kind; TL uses ._; gramjs uses className.
  const kind = e?.kind ?? e?.params?.kind ?? e?.type ?? e?._ ?? e?.className ?? e?.constructor?.name ?? "";
  return String(kind);
}

function customEmojiIdFromEntity(e: any): string | undefined {
  if (!e) return undefined;
  const candidates = [
    e.emojiId,
    e.params?.emojiId,
    e.custom_emoji_id,
    e.customEmojiId,
    e.documentId,
    e.document_id,
    e.raw?.documentId,
    e.raw?.document_id,
  ];
  for (const c of candidates) {
    if (c == null || c === "") continue;
    const id = typeof c === "object" && c !== null && "toString" in c ? String((c as any).toString?.() ?? c) : String(c);
    if (id && id !== "undefined" && id !== "null" && id !== "0") return id;
  }
  return undefined;
}

function convertEntities(msg: MessageContext): any[] {
  // Merge message entities with caption entities to capture formatting
  // on media message captions (which some API layers expose separately).
  const msgEntities = (msg.entities as any[]) ?? [];
  const raw = msg.raw as unknown as Record<string, unknown> | undefined;
  const capEntities = (raw?.captionEntities ?? raw?.caption_entities ?? []) as any[];
  const all = msgEntities.length > 0 || capEntities.length > 0 ? [...msgEntities, ...capEntities] : msgEntities;
  return all.map((e) => {
    const kind = entityKind(e);
    const offset = e.offset ?? e.raw?.offset ?? 0;
    const length = e.length ?? e.raw?.length ?? 0;
    if (kind === "bold" || kind.includes("Bold")) return { type: "bold", offset, length };
    if (kind === "italic" || kind.includes("Italic")) return { type: "italic", offset, length };
    if (kind === "underline" || kind.includes("Underline")) return { type: "underline", offset, length };
    if (kind === "strikethrough" || kind.includes("Strike")) return { type: "strikethrough", offset, length };
    if (kind === "blockquote" || kind.includes("Blockquote")) return { type: "blockquote", offset, length };
    if (kind === "spoiler" || kind.includes("Spoiler")) return { type: "spoiler", offset, length };
    if (kind === "code" || kind.includes("Code")) return { type: "code", offset, length };
    if (kind === "pre" || kind.includes("Pre")) return { type: "pre", offset, length, language: e.language ?? e.params?.language };
    if (kind === "text_link" || kind.includes("TextUrl")) return { type: "text_link", offset, length, url: e.url ?? e.params?.url };
    if (kind === "text_mention" || kind.includes("MentionName")) return { type: "text_mention", offset, length, user: e.userId ?? e.params?.userId };
    if (kind === "mention" || kind.includes("Mention")) return { type: "mention", offset, length };
    if (kind === "hashtag" || kind.includes("Hashtag")) return { type: "hashtag", offset, length };
    if (kind === "cashtag" || kind.includes("Cashtag")) return { type: "cashtag", offset, length };
    if (kind === "bot_command" || kind.includes("BotCommand")) return { type: "bot_command", offset, length };
    if (kind === "url" || kind.includes("Url")) return { type: "url", offset, length };
    if (kind === "email" || kind.includes("Email")) return { type: "email", offset, length };
    if (kind === "phone_number" || kind.includes("Phone")) return { type: "phone_number", offset, length };
    // mtcute: kind === "emoji"; TL/gramjs: CustomEmoji / messageEntityCustomEmoji
    if (kind === "emoji" || kind === "custom_emoji" || kind === "customEmoji" || kind.includes("CustomEmoji")) {
      const id = customEmojiIdFromEntity(e);
      return { type: "custom_emoji", offset, length, custom_emoji_id: id || "" };
    }
    return { type: "text", offset, length };
  }).filter((e) => e.length > 0 && e.type !== "text");
}

async function normalizeAvatarBuffer(buffer: Buffer): Promise<Buffer | undefined> {
  if (!buffer || buffer.length === 0) return undefined;
  try {
    const meta = await (await getSharp())(buffer).metadata();
    if (!meta.width || !meta.height) return undefined;
    const side = Math.min(meta.width, meta.height);
    const left = Math.max(0, Math.floor(((meta.width || side) - side) / 2));
    const top = Math.max(0, Math.floor(((meta.height || side) - side) / 2));
    return await (await getSharp())(buffer)
      .extract({ left, top, width: side, height: side })
      .resize(256, 256, { fit: "cover", position: "centre" })
      .flatten({ background: { r: 0, g: 0, b: 0 } })
      .png()
      .toBuffer();
  } catch (err: unknown) {
    logger.warn("quote avatar normalize failed", getErrorMessage(err));
    return buffer.length > 0 ? buffer : undefined;
  }
}

async function downloadEntityAvatar(client: any, entity: any): Promise<Buffer | undefined> {
  if (!client || !entity) return undefined;
  const key = stableEntityKey(entity);
  if (key && avatarCache.has(key)) return avatarCache.get(key);

  try {
    const photos = await client.getProfilePhotos(entity, { limit: 1 });
    const photo = photos?.[0];
    if (!photo) {
      if (key) avatarCache.set(key, undefined);
      return undefined;
    }
    const data = await client.downloadAsBuffer(photo);
    const buffer = Buffer.from(data);
    if (!(Buffer.isBuffer(buffer) && buffer.length > 0)) {
      if (key) avatarCache.set(key, undefined);
      return undefined;
    }
    const normalized = await normalizeAvatarBuffer(buffer);
    if (key) avatarCache.set(key, normalized);
    return normalized;
  } catch (err: unknown) {
    logger.warn("quote avatar download failed", getErrorMessage(err));
    if (key) avatarCache.set(key, undefined);
    return undefined;
  }
}

async function downloadSenderAvatar(msg: MessageContext, entity?: any): Promise<Buffer | undefined> {
  const client = await getGlobalClient().catch((e) => { logger.warn("[quote] downloadSenderAvatar: getGlobalClient failed", getErrorMessage(e)); return null; });
  return downloadEntityAvatar(client, entity ?? await senderEntity(msg));
}

async function waitForStableFile(filePath: string, timeoutMs = 8000): Promise<Buffer | undefined> {
  const start = Date.now();
  let lastSize = -1;
  let stable = 0;
  while (Date.now() - start < timeoutMs) {
    try {
      if (fs.existsSync(filePath)) {
        const size = fs.statSync(filePath).size;
        if (size > 0 && size === lastSize) {
          stable += 1;
          if (stable >= 2) return fs.readFileSync(filePath);
        } else {
          stable = 0;
          lastSize = size;
        }
      }
    } catch (_: unknown) { logger.debug("[quote] file stability check failed, continuing poll", _); }
    await sleepMs(120);
  }
  try {
    if (fs.existsSync(filePath) && fs.statSync(filePath).size > 0) return fs.readFileSync(filePath);
  } catch (_: unknown) { logger.debug("[quote] final fallback read failed", _); }
  return undefined;
}

async function downloadMediaToBuffer(client: TelegramClient, target: { media?: unknown } | null): Promise<Buffer | undefined> {
  if (!client || !target) return undefined;
  try {
    const media = target.media || target;
    if (!media) return undefined;
    const buffer = await client.downloadAsBuffer(media as Parameters<typeof client.downloadAsBuffer>[0]);
    return buffer && buffer.length > 0 ? Buffer.from(buffer) : undefined;
  } catch (err: unknown) {
    logger.warn("quote media download failed", getErrorMessage(err));
    return undefined;
  }
}

async function downloadMessageMedia(msg: MessageContext, enabled: boolean): Promise<Buffer | undefined> {
  if (!enabled || !msg.media) return undefined;
  const client = await getGlobalClient().catch((e) => { logger.warn("[quote] downloadMessageMedia: getGlobalClient failed", getErrorMessage(e)); return null; });
  if (!client) return undefined;
  return downloadMediaToBuffer(client, msg);
}

async function mediaBufferToCanvas(buffer: Buffer | undefined, kind: string | undefined): Promise<any | undefined> {
  if (!buffer || buffer.length === 0) return undefined;
  try {
    let imageBuffer = buffer;
    const isVideoLike = kind === "animation" || kind === "video" || kind === "round" || looksLikeAnimatedEmoji(buffer);
    if (isVideoLike) {
      const converted = await convertAnimatedEmojiToPng(buffer);
      if (converted) imageBuffer = converted;
    } else if (kind === "sticker") {
      imageBuffer = await (await getSharp())(buffer, { animated: false }).ensureAlpha().png({ force: true }).toBuffer();
    }
    const { createCanvas, loadImage } = await getCanvas();
    const img = await loadImage(imageBuffer);
    const canvas = createCanvas(img.width, img.height);
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    return canvas;
  } catch (err: unknown) {
    logger.warn("quote media canvas failed", kind, getErrorMessage(err));
    return undefined;
  }
}

async function prepareQuoteMedia(msg: MessageContext, args: QuoteArgs): Promise<{
  mediaBuffer?: Buffer;
  mediaCanvas?: any;
  mediaType?: string;
  mediaMaxSize?: number;
  mediaCrop?: boolean;
  mediaDuration?: number;
  voice?: { waveform: number[]; duration?: number };
  document?: { file_name: string; file_size?: number };
  audio?: { title?: string; performer?: string; duration?: number; thumb?: any };
}> {
  const kind = getMediaKind(msg);
  const waveform = kind === "voice" ? voiceWaveform(msg) : undefined;
  const voiceAttr = audioAttribute(msg);
  const duration = Number(voiceAttr?.duration ?? voiceAttr?.voiceDuration ?? 0) || undefined;
  const videoAttr = getDocumentAttributes(msg).find((a: any) =>
    (a.className || a.constructor?.name || a._ || "").toString().includes("Video") || a._ === "documentAttributeVideo"
  ) as LooseDocAttr | undefined;
  const mediaDuration =
    kind === "video" || kind === "animation" || kind === "round"
      ? Number(videoAttr?.duration ?? 0) || undefined
      : kind === "voice" || kind === "audio"
        ? duration
        : undefined;

  const wantsVisual =
    args.media ||
    args.img ||
    kind === "photo" ||
    kind === "sticker" ||
    kind === "animation" ||
    kind === "video" ||
    kind === "round";
  const mediaBuffer = await downloadMessageMedia(msg, !!wantsVisual);
  const mediaCanvas = await mediaBufferToCanvas(mediaBuffer, kind);
  const isSticker = kind === "sticker";

  let document: { file_name: string; file_size?: number } | undefined;
  let audio: { title?: string; performer?: string; duration?: number; thumb?: any } | undefined;
  if (kind === "document") {
    const doc = (msg as any).document ?? (msg as any).media?.document;
    const attrs = Array.isArray(doc?.attributes) ? doc.attributes : getDocumentAttributes(msg);
    const fn = attrs.find(
      (a: any) =>
        (a.className || a.constructor?.name || a._ || "").toString().includes("Filename") ||
        a.fileName ||
        a.file_name,
    );
    const name = String(fn?.fileName || fn?.file_name || "file");
    document = { file_name: name, file_size: Number(doc?.size ?? 0) || undefined };
  } else if (kind === "audio") {
    const title = voiceAttr?.title || voiceAttr?.fileName || voiceAttr?.file_name || "Audio";
    const performer = voiceAttr?.performer || voiceAttr?.artist;
    audio = { title, performer, duration };
  }

  let mediaType = mediaCanvas ? (kind || "photo") : kind;
  if (mediaType === "animation") mediaType = "gif";
  if (mediaType === "round") mediaType = "video";

  return {
    mediaBuffer,
    mediaCanvas,
    mediaType,
    mediaMaxSize: isSticker ? 220 * (args.scale || 2) : undefined,
    mediaCrop: isSticker ? false : args.crop,
    mediaDuration,
    voice: waveform ? { waveform, duration } : undefined,
    document,
    audio,
  };
}


function execFileAsync(cmd: string, args: string[], timeout = 10000): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout }, (err: any) => err ? reject(err) : resolve());
  });
}

type AnimatedFrameSet = { frames: Buffer[]; fps: number; duration: number; cacheKey?: string };

function parseFps(value: string | undefined, fallback = 12): number {
  if (!value) return fallback;
  const raw = value.trim();
  if (!raw) return fallback;
  if (raw.includes("/")) {
    const [a, b] = raw.split("/").map(Number);
    if (Number.isFinite(a) && Number.isFinite(b) && b > 0) return a / b;
    return fallback;
  }
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function execFileCaptureAsync(cmd: string, args: string[], timeout = 10000): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout }, (err: any, stdout: string, stderr: string) => err ? reject(err) : resolve(stdout || stderr || ""));
  });
}


async function runWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(Math.max(1, limit), items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

async function probeAnimatedInfo(buffer: Buffer): Promise<{ fps: number; duration: number }> {
  const tmpBase = path.join(os.tmpdir(), `telebox_quote_probe_${Date.now()}_${Math.random().toString(16).slice(2)}`);
  const input = `${tmpBase}.bin`;
  try {
    fs.writeFileSync(input, buffer);
    const out = await execFileCaptureAsync("ffprobe", [
      "-v", "error",
      "-select_streams", "v:0",
      "-show_entries", "stream=avg_frame_rate,r_frame_rate,duration:format=duration",
      "-of", "default=noprint_wrappers=1:nokey=0",
      input,
    ], 10000);
    const data = new Map<string, string>();
    out.split(/\r?\n/).forEach((line) => {
      const idx = line.indexOf("=");
      if (idx > 0) data.set(line.slice(0, idx), line.slice(idx + 1));
    });
    const fps = Math.max(1, Math.min(60, parseFps(data.get("avg_frame_rate"), parseFps(data.get("r_frame_rate"), 12))));
    const durationRaw = Number(data.get("duration") || data.get("TAG:DURATION") || data.get("format.duration"));
    const duration = Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : 2;
    return { fps, duration };
  } catch (err: unknown) {
    logger.warn("quote animated probe failed", getErrorMessage(err));
    return { fps: 12, duration: 2 };
  } finally {
    try { if (fs.existsSync(input)) fs.unlinkSync(input); } catch (_: unknown) { logger.debug("[quote] cleanup: input already removed", _); }
  }
}

function looksLikeAnimatedEmoji(buffer: Buffer | undefined): boolean {
  if (!buffer || buffer.length < 16) return false;
  const head = buffer.subarray(0, 64).toString("utf8");
  if (isAnimatedRasterBuffer(buffer)) return true;
  // WebM (EBML header + "webm" string): 0x1A 0x45 0xDF 0xA3 + "webm" in first 64 bytes
  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3 && head.includes("webm")) return true;
  // Lottie JSON: starts with {"v" or has "layers"
  if (head.trimStart().startsWith("{\"v\"") || head.includes("\"layers\"")) return true;
  // .tgs gzip/lottie
  if (buffer[0] === 0x1f && buffer[1] === 0x8b) return true;
  return false;
}

async function convertAnimatedEmojiToPng(buffer: Buffer): Promise<Buffer | undefined> {
  const tmpBase = path.join(os.tmpdir(), `telebox_quote_emoji_${Date.now()}_${Math.random().toString(16).slice(2)}`);
  const input = `${tmpBase}.bin`;
  const output = `${tmpBase}.png`;
  try {
    fs.writeFileSync(input, buffer);
    // ffmpeg handles webm/video stickers. It may not handle tgs/lottie; those will fall back below.
    await execFileAsync("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-y",
      "-c:v", "libvpx-vp9",
      "-i", input,
      "-frames:v", "1",
      "-vf", "scale=128:128:force_original_aspect_ratio=decrease:flags=lanczos,format=rgba",
      "-f", "image2", output
    ], 12000);
    if (fs.existsSync(output)) {
      const png = fs.readFileSync(output);
      if (png.length > 0) {
        return await (await getSharp())(png, { animated: false }).ensureAlpha().png({ force: true }).toBuffer();
      }
    }
  } catch (_: unknown) { logger.warn(`[quote] keep fallback quiet; normal static buffers and unsupported tgs land here:`, _) } finally {
    try { if (fs.existsSync(input)) fs.unlinkSync(input); } catch (_: unknown) { logger.debug("[quote] cleanup: input already removed", _); }
    try { if (fs.existsSync(output)) fs.unlinkSync(output); } catch (_: unknown) { logger.debug("[quote] cleanup: output already removed", _); }
  }

  try {
    // Some animated emoji downloads are tgs/lottie. Sharp cannot render lottie,
    // but if Telegram provided a raster thumbnail this path is not used.
    return await (await getSharp())(buffer, { animated: false }).resize(128, 128, { fit: "inside" }).png({ force: true }).toBuffer();
  } catch (_: unknown) {
    return undefined;
  }
}


async function extractAnimatedFrames(buffer: Buffer, size: number, frameCount: number, fps: number): Promise<Buffer[]> {
  const tmpBase = path.join(os.tmpdir(), `telebox_quote_anim_${Date.now()}_${Math.random().toString(16).slice(2)}`);
  const input = `${tmpBase}.bin`;
  const dir = `${tmpBase}_frames`;
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(input, buffer);
    await execFileAsync("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-y",
      "-stream_loop", "-1",
      "-i", input,
      "-vf", `fps=${fps},scale=${size}:${size}:force_original_aspect_ratio=decrease:flags=lanczos,format=rgba`,
      "-frames:v", String(frameCount),
      path.join(dir, "frame_%03d.png"),
    ], 20000);
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".png")).sort();
    return files.map((f) => fs.readFileSync(path.join(dir, f))).filter((b) => b.length > 0);
  } catch (err: unknown) {
    logger.warn("quote animated frame extract failed", getErrorMessage(err));
    return [];
  } finally {
    try { if (fs.existsSync(input)) fs.unlinkSync(input); } catch (_: unknown) { logger.debug("[quote] cleanup: input already removed", _); }
    try { if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true }); } catch (_: unknown) { logger.debug("[quote] cleanup: dir already removed", _); }
  }
}

async function bufferToCanvas(buffer: Buffer): Promise<any | undefined> {
  try {
    const { createCanvas, loadImage } = await getCanvas();
    const img = await loadImage(buffer);
    const canvas = createCanvas(img.width, img.height);
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    return canvas;
  } catch (_: unknown) {
    return undefined;
  }
}

function collectAnimatedEmojiIds(messages: any[]): string[] {
  const ids = new Set<string>();
  const scanEntity = (entity: any) => {
    const id = entity?.custom_emoji_id;
    if (id && animatedCustomEmojiCache.get(String(id))) ids.add(String(id));
  };
  const scanMessage = (message: any) => {
    if (!message) return;
    (message.entities || []).forEach(scanEntity);
    (message.caption_entities || []).forEach(scanEntity);
    // Do not let sender emoji_status alone turn a pure-text quote into animated WebM.
    // It is already rendered from customEmojiCache as a static first frame.
    if (message.replyMessage) scanMessage(message.replyMessage);
    if (message.forward) scanMessage(message.forward);
  };
  messages.forEach(scanMessage);
  return Array.from(ids);
}

function applyCustomEmojiFrame(messages: any[], id: string, frame: Buffer): void {
  const applyEntity = (entity: any) => {
    if (String(entity?.custom_emoji_id || "") === id) entity.customEmojiBuffer = frame;
  };
  const scanMessage = (message: any) => {
    if (!message) return;
    (message.entities || []).forEach(applyEntity);
    (message.caption_entities || []).forEach(applyEntity);
    const statusId = message.from?.emoji_status?.custom_emoji_id || message.from?.emoji_status?.customEmojiId || message.emoji_status?.custom_emoji_id || message.emoji_status?.customEmojiId;
    if (String(statusId || "") === id) {
      if (message.from?.emoji_status) message.from.emoji_status.customEmojiBuffer = frame;
      if (message.emoji_status) message.emoji_status.customEmojiBuffer = frame;
    }
    if (message.replyMessage) scanMessage(message.replyMessage);
    if (message.forward) scanMessage(message.forward);
  };
  messages.forEach(scanMessage);
}

function isWebmBuffer(buffer: Buffer | undefined): boolean {
  return !!buffer && buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
}

function isGifBuffer(buffer: Buffer | undefined): boolean {
  return !!buffer && buffer.length >= 6 && (buffer.subarray(0, 6).toString("ascii") === "GIF87a" || buffer.subarray(0, 6).toString("ascii") === "GIF89a");
}

function isAnimatedRasterBuffer(buffer: Buffer | undefined): boolean {
  return isWebmBuffer(buffer) || isGifBuffer(buffer);
}

function bufferKind(buffer: Buffer | undefined): string {
  if (!buffer) return "none";
  if (isGifBuffer(buffer)) return "gif";
  if (isWebmBuffer(buffer)) return "webm";
  if (buffer.length >= 8 && buffer.subarray(1, 4).toString("ascii") === "PNG") return "png";
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return "jpg";
  if (buffer[0] === 0x1f && buffer[1] === 0x8b) return "gzip/tgs";
  return `other:${buffer.subarray(0, 8).toString("hex")}`;
}

async function probeWebmAlpha(buffer: Buffer): Promise<string> {
  const tmpBase = path.join(os.tmpdir(), `telebox_quote_alpha_${Date.now()}_${Math.random().toString(16).slice(2)}`);
  const input = `${tmpBase}.webm`;
  try {
    fs.writeFileSync(input, buffer);
    const out = await execFileCaptureAsync("ffprobe", [
      "-v", "error",
      "-select_streams", "v:0",
      "-show_entries", "stream=pix_fmt,width,height,duration:stream_tags=alpha_mode:format=duration",
      "-of", "default=noprint_wrappers=1",
      input,
    ], 10000);
    return out.trim().replace(/\s+/g, " ") || "empty-ffprobe";
  } catch (err: unknown) {
    return `probe-failed:${getErrorMessage(err)}`;
  } finally {
    try { if (fs.existsSync(input)) fs.unlinkSync(input); } catch (_: unknown) { logger.debug("[quote] cleanup: input already removed", _); }
  }
}

function customEmojiThumbs(doc: any): any[] {
  return [
    ...(Array.isArray(doc?.videoThumbs) ? doc.videoThumbs : []),
    ...(Array.isArray(doc?.video_thumbs) ? doc.video_thumbs : []),
    ...(Array.isArray(doc?.thumbs) ? doc.thumbs : []),
  ];
}

/**
 * Pick the largest static raster thumbnail of a document (raw TL or mtcute).
 * Skips vector path thumbs (photoPathSize) and video thumbs — only plain
 * photoSize entries are raster images sharp can decode.
 */
function bestStaticThumb(doc: any): { type: string; size: number } | undefined {
  const thumbs = Array.isArray(doc?.thumbs) ? doc.thumbs : Array.isArray(doc?.raw?.thumbs) ? doc.raw.thumbs : [];
  const candidates: Array<{ type: string; size: number }> = [];
  for (const t of thumbs) {
    const cls = String(t?.className || t?._ || "");
    if (!/photosize/i.test(cls) || /path/i.test(cls)) continue;
    const type = String(t?.type || "");
    if (!type) continue;
    const size = Number(t?.size || (Array.isArray(t?.sizes) ? t.sizes[0]?.size : 0) || 0);
    candidates.push({ type, size });
  }
  if (!candidates.length) return undefined;
  candidates.sort((a, b) => b.size - a.size);
  return candidates[0];
}

/**
 * Download a document's static raster thumbnail. Lottie (.tgs) emoji
 * originals cannot be rasterized by ffmpeg/sharp, so the thumbnail Telegram
 * ships with the document is the only usable image.
 */
async function downloadCustomEmojiThumb(client: any, doc: any): Promise<Buffer | undefined> {
  if (!client || !doc) return undefined;
  const thumb = bestStaticThumb(doc);
  if (!thumb) return undefined;
  const raw = doc?._ === "document" ? doc : doc?.raw;
  if (!raw || raw._ !== "document") return undefined;
  const location: any = {
    _: "inputDocumentFileLocation",
    id: toTlLong(raw.id),
    accessHash: toTlLong(raw.accessHash),
    fileReference: raw.fileReference,
    thumbSize: thumb.type,
  };
  try {
    const { FileLocation } = await import("@mtcute/core");
    const data = await client.downloadAsBuffer(new FileLocation(location, thumb.size || undefined, raw.dcId));
    return data && data.length > 0 ? Buffer.from(data) : undefined;
  } catch {
    try {
      const data = await client.downloadAsBuffer(location, { dcId: raw.dcId, fileSize: thumb.size } as any);
      return data && data.length > 0 ? Buffer.from(data) : undefined;
    } catch (e: unknown) {
      logger.warn("quote custom emoji thumb download failed", getErrorMessage(e));
      return undefined;
    }
  }
}

async function downloadCustomEmojiAnimatedPreferred(client: any, doc: any): Promise<Buffer | undefined> {
  const t0 = Date.now();
  // Accept either mtcute Sticker/FileLocation OR raw TL document
  const id = String(doc?.raw?.id ?? doc?.id ?? doc?.documentId ?? doc?.document_id ?? "");
  const mime = doc?.mimeType || doc?.mime_type || doc?.raw?.mimeType || "";
  // Lottie (.tgs) originals are gzip JSON — neither ffmpeg nor sharp can
  // rasterize them. Use the static raster thumbnail instead of downloading
  // an original that would only fail normalization downstream.
  if (mime === "application/x-tgsticker") {
    const thumb = await downloadCustomEmojiThumb(client, doc).catch(() => undefined);
    if (thumb && thumb.length > 0) {
      logger.warn("quote emoji source selected", id, "thumb", thumb.length, bufferKind(thumb), "mode", "tgs-static-thumb", "totalMs", quoteMs(t0));
      return thumb;
    }
  }
  logger.warn("quote emoji source scan", id, "docMime", mime, "mode", "native-download");
  const td = Date.now();
  try {
    let data: Uint8Array | Buffer | undefined;
    // If it's already a FileLocation-like object (has downloadable location), use directly
    if (doc && (typeof doc.location !== "undefined" || doc.constructor?.name === "Sticker" || doc.constructor?.name === "Document" || doc.constructor?.name === "RawDocument")) {
      data = await client.downloadAsBuffer(doc);
    } else if (doc && doc._ === "document") {
      const location: any = {
        _: "inputDocumentFileLocation",
        id: toTlLong(doc.id),
        accessHash: toTlLong(doc.accessHash),
        fileReference: doc.fileReference,
        thumbSize: "",
      };
      try {
        const { FileLocation } = await import("@mtcute/core");
        data = await client.downloadAsBuffer(new FileLocation(location, Number(doc.size) || undefined, doc.dcId));
      } catch {
        data = await client.downloadAsBuffer(location, { dcId: doc.dcId, fileSize: doc.size } as any);
      }
    } else {
      data = await client.downloadAsBuffer(doc);
    }
    const original = data && data.length > 0 ? Buffer.from(data) : undefined;
    logger.warn("quote emoji source selected", id, "original", original?.length || 0, bufferKind(original), "downloadMs", quoteMs(td), "totalMs", quoteMs(t0));
    return original;
  } catch (e) {
    logger.warn("[quote] custom emoji download failed", id, getErrorMessage(e));
    logger.warn("quote emoji source selected", id, "original", 0, "none", "downloadMs", quoteMs(td), "totalMs", quoteMs(t0));
    return undefined;
  }
}
function collectAnimatedMediaMessages(messages: any[]): any[] {
  const out: any[] = [];
  const scan = (message: any) => {
    if (!message) return;
    if (message.mediaBuffer && isAnimatedRasterBuffer(message.mediaBuffer)) out.push(message);
    if (message.replyMessage) scan(message.replyMessage);
    if (message.forward) scan(message.forward);
  };
  messages.forEach(scan);
  return out;
}

async function encodeFramesToWebm(frames: Buffer[], fps = TG_STICKER_FPS): Promise<Buffer> {
  const t0 = Date.now();
  const tmpBase = path.join(os.tmpdir(), `telebox_quote_webm_${Date.now()}_${Math.random().toString(16).slice(2)}`);
  const dir = `${tmpBase}_frames`;
  const outputFor = (crf: number) => `${tmpBase}_${crf}.webm`;
  const outputs: string[] = [];
  try {
    fs.mkdirSync(dir, { recursive: true });
    const tw = Date.now();
    frames.forEach((frame, i) => fs.writeFileSync(path.join(dir, `frame_${String(i + 1).padStart(3, "0")}.png`), frame));
    quoteTiming("webm.write_frames", tw, { frames: frames.length });

    let best: Buffer | undefined;
    let bestCrf = WEBM_CRF_STEPS[0];
    for (const crf of WEBM_CRF_STEPS) {
      const output = outputFor(crf);
      outputs.push(output);
      const te = Date.now();
      await execFileAsync("ffmpeg", [
        "-hide_banner", "-loglevel", "error", "-y",
        "-framerate", String(fps),
        "-i", path.join(dir, "frame_%03d.png"),
        "-vf", "split[v][a];[a]alphaextract[alpha];[v][alpha]alphamerge,format=yuva420p",
        "-an", "-c:v", "libvpx-vp9",
        "-deadline", "good", "-cpu-used", "4",
        "-b:v", "0", "-crf", String(crf),
        "-row-mt", "1", "-tile-columns", "1",
        "-auto-alt-ref", "0", "-pix_fmt", "yuva420p",
        "-metadata:s:v:0", "alpha_mode=1",
        output,
      ], 30000);
      const encoded = fs.readFileSync(output);
      quoteTiming("webm.ffmpeg_encode", te, { frames: frames.length, fps, crf, bytes: encoded.length });
      best = encoded;
      bestCrf = crf;
      if (encoded.length <= TG_STICKER_MAX_BYTES) break;
    }
    quoteTiming("webm.encode_total", t0, { frames: frames.length, bytes: best?.length || 0, crf: bestCrf });
    return best || Buffer.alloc(0);
  } finally {
    for (const output of outputs) try { if (fs.existsSync(output)) fs.unlinkSync(output); } catch (_: unknown) { logger.debug("[quote] cleanup: output already removed", _); }
    try { if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true }); } catch (_: unknown) { logger.debug("[quote] cleanup: dir already removed", _); }
  }
}
async function generateAnimatedQuoteWebm(quoteMessages: any[], args: QuoteArgs): Promise<{ image: Buffer; ext: string; width?: number; height?: number; duration?: number }> {
  const t0 = Date.now();
  const emojiIds = collectAnimatedEmojiIds(quoteMessages);
  const mediaMessages = collectAnimatedMediaMessages(quoteMessages);
  const sources: { kind: "emoji" | "media"; key: string | any; raw: Buffer; size: number; info: { fps: number; duration: number } }[] = [];

  const rawSources = [
    ...emojiIds.map((id) => ({ kind: "emoji" as const, key: id, raw: animatedCustomEmojiCache.get(id), size: 128 })),
    ...mediaMessages.map((message) => ({ kind: "media" as const, key: message, raw: message.mediaBuffer, size: 512 })),
  ].filter((source) => !!source.raw) as { kind: "emoji" | "media"; key: string | any; raw: Buffer; size: number }[];
  const tsources = Date.now();
  const probedSources = await runWithConcurrency(rawSources, ANIMATED_FRAME_CONCURRENCY, async (source) => ({
    ...source,
    info: await probeAnimatedInfo(source.raw),
  }));
  sources.push(...probedSources);
  quoteTiming("animated.collect_sources", tsources, { emojis: emojiIds.length, media: mediaMessages.length, sources: sources.length });

  if (!sources.length) return await (await getQuoteGen()).generateQuote({
    messages: quoteMessages,
    type: "quote",
    format: "png",
    scale: args.scale,
    backgroundColor: args.backgroundColor,
    emojiBrand: args.emojiBrand,
  });

  const longest = sources.reduce((best, item) => item.info.duration > best.info.duration ? item : best, sources[0]);
  const fps = TG_STICKER_FPS;
  const oneLoopDuration = longest ? Math.max(0.1, Math.min(longest.info.duration, TG_STICKER_MAX_DURATION)) : 2;
  const duration = Math.min(TG_STICKER_MAX_DURATION, oneLoopDuration);
  const frameCount = Math.max(1, Math.min(TG_STICKER_MAX_FRAMES, Math.ceil(duration * fps)));

  const emojiFrames = new Map<string, AnimatedFrameSet>();
  const mediaFrames = new Map<any, AnimatedFrameSet>();
  const textract = Date.now();
  const extractedSources = await runWithConcurrency(sources, ANIMATED_FRAME_CONCURRENCY, async (source) => {
    const cacheKey = `${source.kind}:${String(source.key)}:${source.size}:${fps}:${frameCount}`;
    const cached = source.kind === "emoji" ? animatedFrameCache.get(cacheKey) : undefined;
    if (cached?.frames?.length) {
      quoteTiming("animated.extract_source_cached", Date.now(), { kind: source.kind, key: String(source.key), frames: cached.frames.length });
      return { source, frameSet: cached };
    }
    const tx = Date.now();
    const frames = await extractAnimatedFrames(source.raw, source.size, frameCount, fps);
    quoteTiming("animated.extract_source", tx, { kind: source.kind, key: String(source.key), frames: frames.length, size: source.size, rawKind: bufferKind(source.raw), rawBytes: source.raw.length });
    const frameSet: AnimatedFrameSet = { frames, fps, duration: source.info.duration, cacheKey };
    if (source.kind === "emoji" && frames.length) animatedFrameCache.set(cacheKey, frameSet);
    return { source, frameSet };
  });
  quoteTiming("animated.extract_all", textract, { sources: sources.length, frameCount });
  for (const { source, frameSet } of extractedSources) {
    if (source.kind === "emoji") emojiFrames.set(String(source.key), frameSet);
    else mediaFrames.set(source.key, frameSet);
  }

  const rendered: Buffer[] = [];
  const trenderAll = Date.now();
  for (let i = 0; i < frameCount; i++) {
    const trenderFrame = Date.now();
    for (const [id, set] of emojiFrames) if (set.frames.length) applyCustomEmojiFrame(quoteMessages, id, set.frames[i % set.frames.length]);
    for (const [message, set] of mediaFrames) {
      if (!set.frames.length) continue;
      const canvas = await bufferToCanvas(set.frames[i % set.frames.length]);
      if (canvas) message.mediaCanvas = canvas;
    }
    const frame = await (await getQuoteGen()).generateQuote({
      messages: quoteMessages,
      type: "quote",
      format: "png",
      scale: args.scale,
      backgroundColor: args.backgroundColor,
      emojiBrand: args.emojiBrand,
    });
    const framed = await (await getSharp())(frame.image)
      .ensureAlpha()
      .png({ force: true })
      .toBuffer();
    rendered.push(framed);
    if (i === 0 || i === frameCount - 1 || (i + 1) % 25 === 0) quoteTiming("animated.render_frame", trenderFrame, { frame: i + 1, total: frameCount });
  }
  quoteTiming("animated.render_all", trenderAll, { frames: rendered.length });
  let width = 512;
  let height = 512;
  try {
    const { loadImage } = await getCanvas();
    const probe = await loadImage(rendered[0]);
    width = probe.width;
    height = probe.height;
  } catch (err: unknown) {
    logger.debug("quote: canvas probe failed, using defaults", err);
  }
  const encoded = await encodeFramesToWebm(rendered, fps);
  const tprobe = Date.now();
  const alphaProbe = await probeWebmAlpha(encoded);
  quoteTiming("webm.alpha_probe", tprobe);
  logger.warn("quote webm generated", "bytes", encoded.length, "fps", fps, "frames", rendered.length, "size", `${width}x${height}`, "alpha", alphaProbe);
  quoteTiming("animated.total", t0, { frames: rendered.length, bytes: encoded.length });
  return { image: encoded, ext: "webm", width, height, duration: Math.ceil(duration) };
}

async function normalizeCustomEmojiBuffer(buffer: Buffer | undefined): Promise<Buffer | undefined> {
  if (!buffer || buffer.length === 0) return undefined;
  if (looksLikeAnimatedEmoji(buffer)) {
    const converted = await convertAnimatedEmojiToPng(buffer);
    if (converted && converted.length > 0) return converted;
  }
  try {
    return await (await getSharp())(buffer, { animated: false }).resize(128, 128, { fit: "inside" }).png({ force: true }).toBuffer();
  } catch (_: unknown) {
    return buffer;
  }
}

async function getCustomEmojiDocuments(client: any, ids: string[]): Promise<Array<{ id: string; doc: any }>> {
  const unique = Array.from(new Set(ids.map(String).filter((id) => id && id !== "0" && id !== "undefined")));
  if (!client || unique.length === 0) return [];
  const out: Array<{ id: string; doc: any }> = [];
  const have = new Set<string>();

  // Prefer raw TL first: getCustomEmojis filters non-sticker docs to null and loses index alignment.
  try {
    const docs = await withTimeout(
      client.call({
        _: "messages.getCustomEmojiDocuments",
        documentId: unique.map((id) => toTlLong(id)),
      }),
      QUOTE_RPC_TIMEOUT_MS,
      "getCustomEmojiDocuments.raw",
    );
    const list = Array.isArray(docs) ? docs : [];
    for (let i = 0; i < unique.length; i++) {
      const d = list[i];
      if (d && (d._ === "document" || d.mimeType || d.mime_type || d.accessHash || d.access_hash)) {
        out.push({ id: unique[i], doc: d });
        have.add(unique[i]);
      } else {
        logger.warn("quote custom emoji raw empty", unique[i], d?._, d?.id?.toString?.());
      }
    }
  } catch (err: unknown) {
    logger.warn("quote custom emoji raw fetch failed", getErrorMessage(err));
  }

  // Fallback: high-level getCustomEmojis for any still missing (returns Sticker/FileLocation)
  const missing = unique.filter((id) => !have.has(id));
  if (missing.length > 0) {
    try {
      const stickers = (await withTimeout(
        client.getCustomEmojis(missing.map((id) => toTlLong(id))),
        QUOTE_RPC_TIMEOUT_MS,
        "getCustomEmojiDocuments.hl",
      )) as any[] | null | undefined;
      for (let i = 0; i < missing.length; i++) {
        const sticker = stickers?.[i];
        if (sticker) {
          out.push({ id: missing[i], doc: sticker });
          have.add(missing[i]);
        }
      }
    } catch (err: unknown) {
      logger.warn("quote getCustomEmojis failed", getErrorMessage(err));
    }
  }

  for (const id of unique) {
    if (!have.has(id)) logger.warn("quote custom emoji document missing", id);
  }
  return out;
}

async function hydrateCustomEmojiBuffers(client: any, messages: any[]): Promise<void> {
  const ids: string[] = [];
  const pushId = (raw: unknown) => {
    if (raw == null || raw === "") return;
    const id = String(raw);
    if (id && id !== "0" && !customEmojiCache.get(id) && !ids.includes(id)) ids.push(id);
  };
  const scanEntity = (entity: any) => {
    pushId(entity?.custom_emoji_id ?? entity?.customEmojiId);
  };
  const scanMessage = (message: any) => {
    if (!message) return;
    (message.entities || []).forEach(scanEntity);
    (message.caption_entities || []).forEach(scanEntity);
    const status = message.from?.emoji_status ?? message.emoji_status;
    if (status != null) {
      if (typeof status === "object") {
        pushId(status.custom_emoji_id ?? status.customEmojiId ?? status.documentId ?? status.id);
      } else {
        pushId(status);
      }
    }
    if (message.replyMessage) scanMessage(message.replyMessage);
    if (message.forward) scanMessage(message.forward);
  };
  messages.forEach(scanMessage);
  logger.warn("quote hydrate custom emoji ids", { count: ids.length, ids: ids.slice(0, 10) });
  if (ids.length === 0) return;

  const docs = await getCustomEmojiDocuments(client, ids);
  await runWithConcurrency(docs, EMOJI_FETCH_CONCURRENCY, async (entry: { id: string; doc: any }) => {
    const id = entry.id;
    try {
      let rawBuffer = await downloadCustomEmojiAnimatedPreferred(client, entry.doc);
      const wasAnimated = looksLikeAnimatedEmoji(rawBuffer);
      if (isAnimatedRasterBuffer(rawBuffer)) animatedCustomEmojiCache.set(id, rawBuffer);
      let buffer = await normalizeCustomEmojiBuffer(rawBuffer);
      // Safety net: normalization failed (tgs original without a usable thumb,
      // or ffmpeg missing for webm). Raw animated bytes would fail the vendor's
      // sharp and drop the emoji to a text glyph — try the static thumb.
      if (!buffer || looksLikeAnimatedEmoji(buffer)) {
        const thumb = await downloadCustomEmojiThumb(client, entry.doc).catch(() => undefined);
        const normalizedThumb = await normalizeCustomEmojiBuffer(thumb);
        if (normalizedThumb && !looksLikeAnimatedEmoji(normalizedThumb)) {
          buffer = normalizedThumb;
          logger.warn("quote custom emoji thumb fallback", id, buffer.length);
        }
      }
      customEmojiCache.set(id, buffer);
      logger.warn(
        "quote custom emoji loaded",
        id,
        buffer ? buffer.length : 0,
        wasAnimated ? "animated-converted" : "static",
        "source",
        isGifBuffer(rawBuffer) ? "gif" : isWebmBuffer(rawBuffer) ? "webm" : bufferKind(rawBuffer),
      );
    } catch (err: unknown) {
      logger.warn("quote custom emoji load failed", id, getErrorMessage(err));
      customEmojiCache.set(id, undefined);
    }
  });

  const applyEntity = (entity: any) => {
    const id = entity?.custom_emoji_id ?? entity?.customEmojiId;
    if (id == null) return;
    const key = String(id);
    const buffer = customEmojiCache.get(key);
    if (buffer) {
      entity.custom_emoji_id = key; // normalize to string for vendor map lookup
      entity.customEmojiBuffer = buffer;
    } else {
      logger.warn("quote custom emoji apply missing", key);
    }
  };
  const applyMessage = (message: any) => {
    if (!message) return;
    (message.entities || []).forEach(applyEntity);
    (message.caption_entities || []).forEach(applyEntity);
    const status = message.from?.emoji_status ?? message.emoji_status;
    if (status != null) {
      let key: string | undefined;
      if (typeof status === "object") {
        key = String(status.custom_emoji_id ?? status.customEmojiId ?? status.documentId ?? status.id ?? "");
      } else {
        key = String(status);
      }
      if (key && key !== "undefined" && key !== "") {
        const buffer = customEmojiCache.get(key);
        const payload = { custom_emoji_id: key, ...(buffer ? { customEmojiBuffer: buffer } : {}) };
        if (message.from) message.from.emoji_status = payload;
        message.emoji_status = payload;
        if (buffer) logger.warn("quote sender emoji status cached", key, buffer.length);
        else logger.warn("quote sender emoji status missing", key);
      }
    }
    if (message.replyMessage) applyMessage(message.replyMessage);
    if (message.forward) applyMessage(message.forward);
  };
  messages.forEach(applyMessage);
}

async function replyPreview(msg: MessageContext, includeReply: boolean, args: QuoteArgs): Promise<any | undefined> {
  if (!includeReply) return undefined;
  const reply = await safeGetReplyMessage(msg).catch((e) => {
    logger.debug('[quote] safeGetReplyMessage failed:', e);
    return undefined;
  });
  if (!reply) return undefined;
  // safeGetReplyMessage returns Message, but downstream fns expect MessageContext
  const replyCtx = reply as MtcuteMessageContext;
  const entity = await senderEntity(replyCtx);
  const name = displayName(entity);
  return {
    chatId: senderIdNumber(replyCtx),
    from: { id: senderIdNumber(replyCtx), name, first_name: name, photo: {}, emoji_status: emojiStatusPayload(entity) },
    name,
    text: messageText(replyCtx),
    entities: convertEntities(replyCtx),
    ...await prepareQuoteMedia(replyCtx, args),
  };
}

async function forwardPreview(msg: MessageContext): Promise<any | undefined> {
  const rawFwd = (msg.raw as { fwdFrom?: unknown })?.fwdFrom;
  if (!rawFwd) return undefined;
  const fwd: any = rawFwd;
  const src = await forwardedSource(msg);
  const name = src?.name || "Forwarded";
  const client = await getGlobalClient().catch((e) => { logger.warn("[quote] toQuoteMessage: getGlobalClient failed", getErrorMessage(e)); return null; });
  const avatarBuffer = src?.entity && !src.anonymous ? await downloadEntityAvatar(client, src.entity) : undefined;
  return {
    chatId: peerIdNumber(src?.peer || src?.entity),
    from: { id: peerIdNumber(src?.peer || src?.entity), name, first_name: name, photo: {}, emoji_status: src?.anonymous ? undefined : emojiStatusPayload(src?.entity) },
    name,
    text: `Forwarded from ${name}`,
    entities: [],
    avatar: !!avatarBuffer,
    avatarBuffer,
    avatarScale: 2,
    date: fwd.date,
    channelPost: fwd.channelPost ?? fwd.channel_post,
    anonymous: !!src?.anonymous,
  };
}

async function senderRankInChat(client: any | null, msg: MessageContext, entity: any): Promise<string | undefined> {
  if (!entity?.accessHash) return undefined;
  const effectiveClient = client || await getGlobalClient().catch(() => null);
  if (!effectiveClient) return undefined;
  try {
    const inputUser = { _: "inputUser", userId: entity.id, accessHash: entity.accessHash };
    const result = await withTimeout(
      effectiveClient.call({
        _: "channels.getParticipant",
        channel: msg.chat,
        participant: inputUser,
      }),
      QUOTE_RPC_TIMEOUT_MS,
      "senderRank.channels.getParticipant",
    );
    return (result as any)?.participant?.rank?.trim() || undefined;
  } catch {
    return undefined;
  }
}

async function toQuoteMessage(msg: MessageContext, args: QuoteArgs): Promise<any> {
  const entity = await senderEntity(msg);
  const fwd = await forwardedSource(msg);
  const effectiveEntity = fwd?.entity ?? entity;
  const effectiveName = fwd?.name || displayName(effectiveEntity);
  // 造谣模式：保留发送者信息，替换消息文本为自定义内容
  const text = args.fabricateText || messageText(msg);
  const entities = args.fabricateText ? [] as any[] : convertEntities(msg);
  const caption = args.fabricateText ? text : messageText(msg);
  const caption_entities = args.fabricateText ? [] as any[] : convertEntities(msg);
  const [avatarBuffer, media, replyMessage] = await Promise.all([
    fwd && !fwd.anonymous && fwd.entity
      ? downloadEntityAvatar(await getGlobalClient().catch((e) => { logger.warn("[quote] emojiStatus: getGlobalClient failed", getErrorMessage(e)); return null; }), fwd.entity)
      : downloadSenderAvatar(msg, entity),
    prepareQuoteMedia(msg, args),
    replyPreview(msg, args.reply, args),
    Promise.resolve(undefined),
  ]);
  // Buffer is filled later by hydrateCustomEmojiBuffers — only attach the id here.
  const emojiId = emojiStatusIdFromEntity(effectiveEntity);
  if (emojiId) logger.warn("quote sender emoji status id", emojiId);
  const user: QuoteUser = {
    id: fwd?.peer ? peerIdNumber(fwd.peer) : senderIdNumber(msg),
    name: args.hidden ? false : effectiveName,
    first_name: args.hidden ? false : effectiveName,
    photo: {},
    emoji_status: args.hidden || fwd?.anonymous ? undefined : emojiStatusPayload(effectiveEntity),
  };
  return {
    chatId: fwd?.peer ? peerIdNumber(fwd.peer) : senderIdNumber(msg),
    message_id: msg.id,
    from: user,
    name: user.name,
    avatar: !args.hidden && !!avatarBuffer,
    avatarBuffer: args.hidden ? undefined : avatarBuffer,
    avatarScale: args.scale,
    text,
    entities,
    caption,
    caption_entities,
    replyMessage,
    forward: fwd ? { label: fwd.name || "Forwarded message" } : undefined,
    mediaBuffer: media.mediaBuffer,
    mediaCanvas: media.mediaCanvas,
    mediaType: media.mediaType,
    mediaMaxSize: media.mediaMaxSize,
    mediaCrop: media.mediaCrop,
    mediaDuration: media.mediaDuration,
    voice: media.voice,
    document: media.document,
    audio: media.audio,
    emoji_status: args.hidden || fwd?.anonymous ? undefined : emojiStatusPayload(effectiveEntity),
    date: messageDate(msg),
    via_bot: msg.viaBot?.id,
    senderTag: fwd ? undefined : await senderRankInChat(null, msg, entity),
  };
}

async function collectMessages(msg: MessageContext, args: QuoteArgs): Promise<any[]> {
  const reply = await withTimeout(safeGetReplyMessage(msg), QUOTE_RPC_TIMEOUT_MS, "collectMessages.getReply").catch((e) => {
    logger.debug('[quote] collectMessages safeGetReplyMessage failed:', e);
    return undefined;
  });
  // 造谣模式：只取回复的那一条消息，不管 count 参数
  if (args.fabricateText) {
    return reply ? [reply] : [msg];
  }
  const count = args.count || 1;

  const peer = msg.chat;
  const client = await getGlobalClient().catch((e) => { logger.warn("[quote] collectMessages: getGlobalClient failed", getErrorMessage(e)); return null; });
  if (!peer || !client) return [reply || msg];

  if (reply) {
    const baseId = reply.id;
    if (!baseId || Math.abs(count) <= 1) return [reply];
    // minId/maxId 都不包含边界 id 本身，所以额外拉 limit-1 条再把 reply 拼回去
    const limit = Math.min(Math.abs(count), MAX_QUOTE_MESSAGES);
    const extra = Math.max(0, limit - 1);
    const messages = count > 0
      ? await withTimeout(client.getHistory(peer, { minId: baseId, limit: extra, reverse: true }), QUOTE_RPC_TIMEOUT_MS, "collectMessages.getMessages.reply").catch(() => [] as Message[])
      : await withTimeout(client.getHistory(peer, { maxId: baseId, limit: extra }), QUOTE_RPC_TIMEOUT_MS, "collectMessages.getMessages.reply").catch(() => [] as Message[]);
    const others = (Array.isArray(messages) ? messages : []).filter(isApiMessage).filter((m: any) => Number(m.id) !== Number(baseId));
    const result = count > 0
      ? [reply, ...others].sort((a: any, b: any) => a.id - b.id).slice(0, limit)
      : [...others, reply].sort((a: any, b: any) => a.id - b.id).slice(-limit);
    logger.warn("quote collect messages", { reply: true, count, baseId, got: result.map((m: any) => m.id) });
    return result.length ? result : [reply];
  }

  const commandId = msg.id;
  if (!commandId || Math.abs(count) <= 1) return [msg];
  const limit = Math.min(Math.abs(count), MAX_QUOTE_MESSAGES);
  const messages = count > 0
    ? await withTimeout(client.getHistory(peer, { minId: commandId, limit }), QUOTE_RPC_TIMEOUT_MS, "collectMessages.getMessages.command").catch(() => [] as Message[])
    : await withTimeout(client.getHistory(peer, { maxId: commandId, limit }), QUOTE_RPC_TIMEOUT_MS, "collectMessages.getMessages.command").catch(() => [] as Message[]);
  const result = (Array.isArray(messages) ? messages : []).filter(isApiMessage).sort((a: any, b: any) => a.id - b.id);
  logger.warn("quote collect messages", { reply: false, count, commandId, got: result.map((m: any) => m.id) });
  return result.length ? result : [msg];
}

function hasExplicitCount(argsText: string): boolean {
  return /(?:^|\s)[+-]?\d+(?:\s|$)/.test(argsText.trim());
}

async function quoteStickerReplyTargetId(commandMsg: MessageContext, quoteMessages: any[], argsText: string): Promise<any> {
  const replied = await withTimeout(safeGetReplyMessage(commandMsg), QUOTE_RPC_TIMEOUT_MS, "quoteStickerReplyTargetId.getReply").catch((e) => {
    logger.debug('[quote] quoteStickerReplyTargetId safeGetReplyMessage failed:', e);
    return undefined;
  });
  if (replied?.id) return replied.id;

  // Direct `.q <number>` quotes surrounding messages, so there is no single referenced message.
  // Keep the old behavior there and reply to the command itself.
  if (hasExplicitCount(argsText)) return commandMsg.id;

  return quoteMessages[0]?.id ?? commandMsg.id;
}

async function editProgress(msg: MessageContext, text: string, asHtml = false): Promise<void> {
  const payload = asHtml ? { text: html(text) } : { text };
  try {
    if (typeof msg.edit === "function") await withTimeout(msg.edit(payload as any), QUOTE_RPC_TIMEOUT_MS, "editProgress.edit");
    else {
      const client = await getGlobalClient().catch((e) => { logger.warn("[quote] editProgress: getGlobalClient failed", getErrorMessage(e)); return null; });
      if (client) await withTimeout(client.editMessage({
        chatId: msg.chat.id,
        message: msg.id,
        text: asHtml ? html(text) as any : text,
      }), QUOTE_RPC_TIMEOUT_MS, "editProgress.editMessage");
    }
  } catch (err: unknown) {
    logger.warn("quote: reply with media failed, falling back to text", err);
    try {
      await withTimeout(
        asHtml ? msg.replyText(html(text) as any) : msg.replyText(text),
        QUOTE_RPC_TIMEOUT_MS,
        "editProgress.reply",
      );
    } catch (_: unknown) { logger.warn("[quote] fallback reply also failed", _); }
  }
}

export class QuotePlugin {
  // 完整 helptext：.help quote / .q help 共用；help 详情页整段进可折叠「功能描述」
  description = buildQuoteHelpText();
  cmdHandlers = {
    q: async (msg: MessageContext) => this.handleQuote(msg, "q"),
    quote: async (msg: MessageContext) => this.handleQuote(msg, "quote"),
  };

  private async handleQuote(msg: MessageContext, command: "q" | "quote") {
      const rawText = msg.text || "";
      const argsText = getCommandArgsText(msg, command);
      if (wantsQuoteHelp(argsText)) {
        await editProgress(msg, buildQuoteHelpText(), true);
        return;
      }
      const args = parseArgs(argsText);
      const quoteStartedAt = Date.now();
      logger.warn("quote command triggered", { command, text: rawText, argsText, out: msg.isOutgoing, replyTo: !!msg.replyToMessage, backgroundColor: args.backgroundColor });
      await editProgress(msg, quoteResourcesReady() ? "⏳ 正在生成 quote…" : "⏳ 首次使用，正在初始化 quote 资源…");

      try {
        // Hard ceiling on the entire pipeline. Even if some future await inside
        // here lacks its own timeout (vendor render, on-demand npm install, an
        // RPC we forgot to wrap), this guarantees the command cannot hang forever:
        // it rejects after QUOTE_TOTAL_TIMEOUT_MS and the catch below reports it.
        await withTimeout((async () => {
        const tCollect = Date.now();
        const messages = await collectMessages(msg, args);
        quoteTiming("main.collect_messages", tCollect, { count: messages.length, ids: messages.map((m: any) => m.id) });
        const tQuoteMsg = Date.now();
        const quoteMessages = await runWithConcurrency(messages, QUOTE_MESSAGE_CONCURRENCY, (item) => toQuoteMessage(item, args));
        quoteTiming("main.to_quote_messages", tQuoteMsg, { count: quoteMessages.length });
        const tEmoji = Date.now();
        const client = await getGlobalClient();
        await hydrateCustomEmojiBuffers(client, quoteMessages);
        quoteTiming("main.hydrate_custom_emoji", tEmoji, { count: quoteMessages.length });

        const hasAnimated = false;
        const tGenerate = Date.now();
  const outType = args.stories ? "stories" : args.png ? "image" : "quote";
  const outFormat = args.png || args.stories ? "png" : "webp";
  const result = await (await getQuoteGen()).generateQuote({
    messages: quoteMessages,
    type: outType,
    format: outFormat,
    scale: args.scale,
    backgroundColor: args.backgroundColor,
    emojiBrand: args.emojiBrand,
  });
        quoteTiming("main.generate_result", tGenerate, { ext: result.ext, bytes: result.image?.length || 0, hasAnimated });

        const dir = createDirectoryInTemp("telebox_quote");
        const output = path.join(dir, `quote.${result.ext}`);
        fs.writeFileSync(output, result.image);

        const replyTargetId = await quoteStickerReplyTargetId(msg, messages, argsText);
        await editProgress(msg, "✅ quote 已生成，正在发送…");

        const sendClient = await getGlobalClient();

        if (result.ext === "webm") {
          const width = result.width || 512;
          const height = result.height || 512;
          const duration = result.duration || 2;
          const sendOptions: any = {
            type: "document",
            file: result.image,
            fileName: "quote.webm",
            mimeType: "video/webm",
            replyTo: replyTargetId,
            attributes: [
              {
                _: 'documentAttributeSticker',
                alt: args.emojiSuffix || "💜",
                stickerset: { _: 'inputStickerSetEmpty' },
                mask: false,
              },
              {
                _: 'documentAttributeFilename',
                file_name: "quote.webm",
              },
            ],
          };
          logger.warn("quote webm send options", { bytes: result.image.length, mimeType: sendOptions.mimeType, width, height, duration });
          await withTimeout(sendClient.sendMedia(msg.chat.id, sendOptions), QUOTE_RPC_TIMEOUT_MS, "main.send_reply");
        } else if (result.ext === "webp") {
          const sendOptions: any = {
            type: "sticker",
            file: output,
            fileName: "quote.webp",
            fileMime: "image/webp",
            alt: args.emojiSuffix || "💜",
            replyTo: replyTargetId,
          };
          await withTimeout(sendClient.sendMedia(msg.chat.id, sendOptions), QUOTE_RPC_TIMEOUT_MS, "main.send_reply");
        } else {
          const sendOptions: any = {
            type: "photo",
            file: output,
            replyTo: replyTargetId,
          };
          await withTimeout(sendClient.sendMedia(msg.chat.id, sendOptions), QUOTE_RPC_TIMEOUT_MS, "main.send_reply");
        }

        const tSend = Date.now();
        quoteTiming("main.send_reply", tSend, { ext: result.ext, bytes: result.image?.length || 0 });
        try {
          await withTimeout(msg.delete(), QUOTE_RPC_TIMEOUT_MS, "main.delete_source");
          logger.warn("quote command source deleted", { id: msg.id });
        } catch (deleteErr: unknown) {
          logger.warn("quote command source delete failed", getErrorMessage(deleteErr));
        }
        logger.warn("quote command finished", { ms: Date.now() - quoteStartedAt, bytes: result.image?.length, ext: result.ext, replyTo: replyTargetId });
        })(), QUOTE_TOTAL_TIMEOUT_MS, "handleQuote.pipeline");
      } catch (err: unknown) {
        logger.error("quote command failed", (err as { stack?: string })?.stack || getErrorMessage(err));
        await editProgress(msg, `❌ quote 失败：${getErrorMessage(err)}`);
      }
  }
}

export default new QuotePlugin();
