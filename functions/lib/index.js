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
exports.triggerManualNotificationSync = exports.scheduledNotificationFetch = void 0;
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const messaging_1 = require("firebase-admin/messaging");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const crypto = __importStar(require("crypto"));
const dns = __importStar(require("dns"));
const http = __importStar(require("http"));
const https = __importStar(require("https"));
const rss_parser_1 = __importDefault(require("rss-parser"));
const nodemailer_1 = __importDefault(require("nodemailer"));
dns.setDefaultResultOrder('ipv4first');
const firebaseApp = (0, app_1.initializeApp)();
const DATABASE_ID = 'ai-studio-bffe21e3-480d-43e3-9077-da3fd9738b84';
const db = (0, firestore_1.getFirestore)(firebaseApp, DATABASE_ID);
const BOOTSTRAPPED_ADMIN_EMAIL = 'nareshkumar782828@gmail.com';
const BOOTSTRAPPED_OWNER_UID = '7tTSsC9Sv0fuTBiNrU905aspwhZ2';
const rssParser = new rss_parser_1.default({ timeout: 8000 });
const BROWSER_FETCH_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, application/json, text/html;q=0.9, */*;q=0.8',
    'Accept-Language': 'en-IN,en;q=0.9,hi;q=0.8',
};
function isSafeHttpUrl(raw) {
    try {
        const u = new URL(raw.trim());
        if (u.protocol !== 'http:' && u.protocol !== 'https:')
            return false;
        const h = u.hostname.toLowerCase();
        if (h === 'localhost' ||
            h === '0.0.0.0' ||
            h === '::1' ||
            h === '[::1]' ||
            h.startsWith('127.') ||
            h.startsWith('10.') ||
            h.startsWith('192.168.') ||
            h.startsWith('169.254.') ||
            h.endsWith('.local') ||
            h.endsWith('.internal') ||
            h.endsWith('.localhost')) {
            return false;
        }
        const m172 = h.match(/^172\.(\d+)\./);
        if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31)
            return false;
        return true;
    }
    catch {
        return false;
    }
}
function canonicalizeUrl(rawUrl) {
    try {
        const u = new URL(rawUrl.trim());
        for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid']) {
            u.searchParams.delete(k);
        }
        u.hash = '';
        const cleaned = u.toString();
        return cleaned.endsWith('/') && u.pathname !== '/' ? cleaned.slice(0, -1) : cleaned;
    }
    catch {
        return rawUrl.trim();
    }
}
function makeUniqueId(sourceId, url, title) {
    const hash = crypto
        .createHash('sha256')
        .update(`${sourceId}::${url.toLowerCase()}::${title.trim().toLowerCase()}`)
        .digest('hex');
    return `gn_${hash.slice(0, 28)}`;
}
function stripHtml(raw) {
    return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 900);
}
function decodeHtmlEntities(input) {
    return input
        .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
        const cp = parseInt(hex, 16);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
        .replace(/&#(\d+);/g, (_m, dec) => {
        const cp = parseInt(dec, 10);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
        .replace(/&nbsp;/g, ' ')
        .replace(/&ndash;|&mdash;/g, '-')
        .replace(/\\u0026/g, '&')
        .replace(/\\"/g, '"')
        .replace(/\\\\\//g, '/');
}
function slugToReadableTitle(rawUrl) {
    try {
        const u = new URL(rawUrl);
        const parts = u.pathname.split('/').filter(Boolean);
        const pdfSegment = [...parts].reverse().find((p) => /\.pdf$/i.test(p));
        const tail = pdfSegment || parts[parts.length - 1] || u.hostname;
        const cleaned = decodeURIComponent(tail.replace(/\+/g, ' '))
            .replace(/\.(html?|aspx?|php|jsp|pdf)$/i, '')
            .replace(/[-_]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        if (!cleaned || cleaned.length < 3)
            return u.hostname;
        return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase()).slice(0, 180);
    }
    catch {
        return rawUrl.slice(0, 180);
    }
}
function classifyNetworkFailure(err) {
    if (!err || typeof err !== 'object')
        return { isBlocked: false, message: 'Unknown network failure' };
    const e = err;
    const code = e.cause?.code || e.code || '';
    if (e.name === 'AbortError' || code === 'UND_ERR_CONNECT_TIMEOUT' || code === 'ETIMEDOUT' || e.message === 'TIMEOUT') {
        return { isBlocked: true, message: 'Cloud IP Blocked / Timeout — official portal did not answer TCP/TLS handshake' };
    }
    if (code === 'ECONNRESET' || code === 'ERR_SSL_UNEXPECTED_MESSAGE') {
        return { isBlocked: true, message: `Blocked / Connection reset (${code}) by official firewall` };
    }
    if (code === 'EAI_AGAIN' || code === 'ENOTFOUND') {
        return { isBlocked: false, message: `DNS lookup failed (${code}) — verify portal domain or official URL` };
    }
    if (code === 'ECONNREFUSED') {
        return { isBlocked: false, message: 'Connection refused by official server (ECONNREFUSED)' };
    }
    return { isBlocked: false, message: (e.cause?.message || e.message || 'Network request failed').slice(0, 260) };
}
function fetchViaNodeHttp1(targetUrl, timeoutMs, acceptHeader, redirectsLeft = 3) {
    return new Promise((resolve, reject) => {
        if (!isSafeHttpUrl(targetUrl)) {
            reject(new Error('Unsafe redirect URL blocked'));
            return;
        }
        const parsed = new URL(targetUrl);
        const transport = parsed.protocol === 'https:' ? https : http;
        const req = transport.get(targetUrl, {
            timeout: timeoutMs,
            headers: {
                ...BROWSER_FETCH_HEADERS,
                ...(acceptHeader ? { Accept: acceptHeader } : {}),
            },
        }, (res) => {
            const status = res.statusCode || 0;
            const location = res.headers.location;
            if (status >= 300 && status < 400 && location && redirectsLeft > 0) {
                res.resume();
                try {
                    const nextUrl = new URL(location, targetUrl).toString();
                    fetchViaNodeHttp1(nextUrl, timeoutMs, acceptHeader, redirectsLeft - 1).then(resolve).catch(reject);
                }
                catch (err) {
                    reject(err);
                }
                return;
            }
            const chunks = [];
            res.on('data', (chunk) => chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk));
            res.on('end', () => {
                resolve({ status, contentType: String(res.headers['content-type'] || ''), text: Buffer.concat(chunks).toString('utf8') });
            });
        });
        req.on('timeout', () => {
            const err = new Error('TIMEOUT');
            err.code = 'ETIMEDOUT';
            req.destroy(err);
        });
        req.on('error', reject);
    });
}
async function fetchTextWithTimeout(url, timeoutMs = 9500, acceptHeader) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            method: 'GET',
            redirect: 'follow',
            signal: controller.signal,
            headers: {
                ...BROWSER_FETCH_HEADERS,
                ...(acceptHeader ? { Accept: acceptHeader } : {}),
            },
        });
        const contentType = res.headers.get('content-type') || '';
        const text = await res.text();
        return { status: res.status, contentType, text };
    }
    catch (err) {
        const e = err;
        const code = e?.cause?.code || e?.code || '';
        if (code === 'ERR_SSL_UNEXPECTED_MESSAGE' ||
            (e?.message && /unexpected message|ALPN|HTTP\/2/i.test(e.message))) {
            return fetchViaNodeHttp1(url, timeoutMs, acceptHeader);
        }
        throw err;
    }
    finally {
        clearTimeout(timer);
    }
}
async function checkRobotsAllowed(targetUrl) {
    try {
        const parsed = new URL(targetUrl);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2000);
        try {
            const res = await fetch(`${parsed.origin}/robots.txt`, {
                method: 'GET',
                signal: controller.signal,
                headers: { 'User-Agent': BROWSER_FETCH_HEADERS['User-Agent'] },
            });
            clearTimeout(timer);
            if (!res.ok)
                return { allowed: true };
            const text = await res.text();
            const starMatch = text.match(/User-agent:\s*\*([\s\S]*?)(?=User-agent:|$)/i);
            const starBody = starMatch ? starMatch[1] : '';
            const disallows = [...starBody.matchAll(/^Disallow:\s*([^\r\n#]*)/gim)]
                .map((m) => m[1].trim())
                .filter(Boolean);
            if (disallows.some((p) => p === '/')) {
                return { allowed: false, reason: 'robots.txt specifies Disallow: / for automated agents' };
            }
            const reqPath = parsed.pathname || '/';
            const blocked = disallows.find((p) => p !== '/' && p.startsWith('/') && reqPath.startsWith(p));
            if (blocked) {
                return { allowed: false, reason: `robots.txt disallows path ${blocked}` };
            }
            return { allowed: true };
        }
        catch {
            clearTimeout(timer);
            return { allowed: true };
        }
    }
    catch {
        return { allowed: true };
    }
}
async function fetchSourceItems(src, nowIso) {
    const sourceType = String(src.sourceType || 'manual');
    const sourceName = String(src.departmentName || 'Official Source');
    const officialUrl = String(src.officialUrl || '').trim();
    const feedUrl = String(src.rssFeedUrl || '').trim();
    const apiEndpoint = String(src.apiEndpoint || '').trim();
    if (sourceType === 'manual') {
        return {
            status: 'manual',
            connectionStatus: 'manual',
            items: [],
            errorMessage: 'Manual Source — verify directly on official portal or configure RSS/API URL',
        };
    }
    if (sourceType === 'rss' && !feedUrl) {
        return {
            status: 'needs_config',
            connectionStatus: 'needs_config',
            items: [],
            errorMessage: 'Needs Configuration: RSS Feed URL is not specified',
        };
    }
    if (sourceType === 'api' && !apiEndpoint && !officialUrl) {
        return {
            status: 'needs_config',
            connectionStatus: 'needs_config',
            items: [],
            errorMessage: 'Needs Configuration: Official API Endpoint URL is not specified',
        };
    }
    let fetchTarget = officialUrl;
    if (sourceType === 'rss')
        fetchTarget = feedUrl;
    else if (sourceType === 'api')
        fetchTarget = apiEndpoint || officialUrl;
    else if (sourceType === 'sitemap') {
        if (feedUrl)
            fetchTarget = feedUrl;
        else if (officialUrl && isSafeHttpUrl(officialUrl)) {
            fetchTarget = `${new URL(officialUrl).origin}/sitemap.xml`;
        }
    }
    else if (sourceType === 'html') {
        fetchTarget = apiEndpoint || feedUrl || officialUrl;
    }
    if (!fetchTarget || !isSafeHttpUrl(fetchTarget)) {
        return {
            status: 'needs_config',
            connectionStatus: 'needs_config',
            items: [],
            errorMessage: 'Needs Configuration: Invalid or non-HTTP(S) official URL',
        };
    }
    const robots = await checkRobotsAllowed(fetchTarget);
    if (!robots.allowed) {
        return {
            status: 'unsupported',
            connectionStatus: 'unsupported',
            items: [],
            errorMessage: `Unsupported RSS/API (${robots.reason || 'robots.txt restricted'})`,
        };
    }
    const items = [];
    try {
        if (sourceType === 'rss') {
            const { status, text } = await fetchTextWithTimeout(fetchTarget, 8000, 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5');
            if (status < 200 || status >= 400) {
                return {
                    status: 'error',
                    connectionStatus: 'failed',
                    items: [],
                    errorMessage: `HTTP ${status} while fetching official RSS feed`,
                };
            }
            if (!/<(?:rss|feed|rdf:RDF)\b/i.test(text)) {
                return {
                    status: 'unsupported',
                    connectionStatus: 'unsupported',
                    items: [],
                    errorMessage: 'Unsupported RSS/API: Endpoint returned HTML or non-RSS payload',
                };
            }
            const feed = await rssParser.parseString(text);
            for (const item of (feed.items || []).slice(0, 12)) {
                const title = stripHtml(item.title || '');
                const rawLink = decodeHtmlEntities((item.link || officialUrl).trim());
                if (!title || !isSafeHttpUrl(rawLink))
                    continue;
                const canonical = canonicalizeUrl(rawLink);
                const pdfUrl = /\.pdf(\?|$)/i.test(canonical) ? canonical : '';
                items.push({
                    title: title.slice(0, 340),
                    description: stripHtml(item.contentSnippet || item.content || ''),
                    sourceUrl: canonical.slice(0, 950),
                    pdfUrl,
                    publishDate: String(item.isoDate || item.pubDate || nowIso).slice(0, 58),
                    verificationMethod: 'rss',
                });
            }
            return { status: 'success', connectionStatus: 'connected', items, errorMessage: '' };
        }
        if (sourceType === 'api') {
            const { status, contentType, text } = await fetchTextWithTimeout(fetchTarget, 7500, 'application/json, text/plain;q=0.5');
            if (status < 200 || status >= 400) {
                return {
                    status: 'error',
                    connectionStatus: 'failed',
                    items: [],
                    errorMessage: `HTTP ${status} from official API endpoint`,
                };
            }
            if (!contentType.includes('application/json') && !text.trim().startsWith('{') && !text.trim().startsWith('[')) {
                return {
                    status: 'unsupported',
                    connectionStatus: 'unsupported',
                    items: [],
                    errorMessage: `Unsupported RSS/API: Received ${contentType || 'non-JSON'} instead of JSON`,
                };
            }
            const jsonData = JSON.parse(text);
            let rows = [];
            if (Array.isArray(jsonData))
                rows = jsonData.slice(0, 12);
            else if (jsonData && typeof jsonData === 'object') {
                const obj = jsonData;
                if (obj.statusCode && String(obj.statusCode) !== '200' && obj.error) {
                    return {
                        status: 'error',
                        connectionStatus: 'failed',
                        items: [],
                        errorMessage: `API Error (${obj.statusCode}): ${String(obj.error)}`.slice(0, 260),
                    };
                }
                if (Array.isArray(obj.data))
                    rows = obj.data.slice(0, 12);
                else if (Array.isArray(obj.items))
                    rows = obj.items.slice(0, 12);
                else if (Array.isArray(obj.results))
                    rows = obj.results.slice(0, 12);
            }
            for (const row of rows) {
                if (!row || typeof row !== 'object')
                    continue;
                const rec = row;
                const title = stripHtml(String(rec.headline || rec.title || rec.name || rec.subject || '').trim());
                const candidateUrl = String(rec.redirectUrl || rec.url || rec.link || '').trim();
                let resolvedUrl = officialUrl;
                if (candidateUrl) {
                    try {
                        resolvedUrl = new URL(candidateUrl, officialUrl).toString();
                    }
                    catch {
                        resolvedUrl = officialUrl;
                    }
                }
                if (!title || !isSafeHttpUrl(resolvedUrl))
                    continue;
                const canonical = canonicalizeUrl(resolvedUrl);
                const pdfDirect = String(rec.pdfUrl || rec.pdf || rec.file_url || '').trim();
                const pdfUrl = pdfDirect && isSafeHttpUrl(pdfDirect) ? pdfDirect.slice(0, 950) : '';
                items.push({
                    title: title.slice(0, 340),
                    description: stripHtml(String(rec.description || rec.summary || '')),
                    sourceUrl: canonical.slice(0, 950),
                    pdfUrl,
                    publishDate: String(rec.createdAt || rec.publishDate || rec.date || nowIso).slice(0, 58),
                    verificationMethod: 'api',
                });
            }
            return { status: 'success', connectionStatus: 'connected', items, errorMessage: '' };
        }
        if (sourceType === 'sitemap') {
            const { status, text } = await fetchTextWithTimeout(fetchTarget, 7000, 'application/xml, text/xml;q=0.9, */*;q=0.5');
            if (status < 200 || status >= 400) {
                return {
                    status: 'error',
                    connectionStatus: 'failed',
                    items: [],
                    errorMessage: `HTTP ${status} fetching sitemap XML`,
                };
            }
            let xmlText = text;
            if (!/<(?:urlset|sitemapindex)\b/i.test(xmlText)) {
                return {
                    status: 'unsupported',
                    connectionStatus: 'unsupported',
                    items: [],
                    errorMessage: 'Unsupported RSS/API: Portal did not expose a valid XML sitemap',
                };
            }
            if (/<sitemapindex\b/i.test(xmlText)) {
                const childMatch = xmlText.match(/<sitemap>[\s\S]*?<loc>\s*([^<\s]+)\s*<\/loc>/i);
                if (childMatch && isSafeHttpUrl(childMatch[1])) {
                    const childRes = await fetchTextWithTimeout(childMatch[1], 6000, 'application/xml, text/xml');
                    if (childRes.status >= 200 && childRes.status < 400 && /<urlset\b/i.test(childRes.text)) {
                        xmlText = childRes.text;
                    }
                }
            }
            const urlBlocks = [...xmlText.matchAll(/<url>([\s\S]*?)<\/url>/gi)]
                .map((m) => ({
                loc: decodeHtmlEntities(m[1].match(/<loc>\s*([^<\s]+)\s*<\/loc>/i)?.[1]?.trim() || ''),
                lastmod: m[1].match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i)?.[1]?.trim() || '',
            }))
                .filter((b) => isSafeHttpUrl(b.loc))
                .slice(0, 10);
            for (const entry of urlBlocks) {
                const canonical = canonicalizeUrl(entry.loc);
                const readable = slugToReadableTitle(canonical);
                items.push({
                    title: `${readable} — ${sourceName.split('(')[0].trim()}`.slice(0, 340),
                    description: `Official page indexed via XML sitemap (${canonical}).`,
                    sourceUrl: canonical.slice(0, 950),
                    pdfUrl: /\.pdf(\?|$)/i.test(canonical) ? canonical.slice(0, 950) : '',
                    publishDate: (entry.lastmod || nowIso).slice(0, 58),
                    verificationMethod: 'sitemap',
                });
            }
            return { status: 'success', connectionStatus: 'connected', items, errorMessage: '' };
        }
        // HTML / Public Notice Extractor
        const { status, text } = await fetchTextWithTimeout(fetchTarget, 9500, 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8');
        if (status === 403 || status === 406 || status === 429) {
            return {
                status: 'blocked',
                connectionStatus: 'blocked',
                items: [],
                errorMessage: `Blocked (HTTP ${status}) — Official firewall or WAF denied automated access`,
            };
        }
        if (status < 200 || status >= 400) {
            return {
                status: 'error',
                connectionStatus: 'failed',
                items: [],
                errorMessage: `HTTP ${status} from official portal`,
            };
        }
        if (text.length < 3000 &&
            /<title>\s*(?:Error|Access Denied|Blocked|403 Forbidden)\s*<\/title>|This page can['’]t be displayed|Incident ID is:|Access Denied|Attention Required! \| Cloudflare/i.test(text)) {
            return {
                status: 'blocked',
                connectionStatus: 'blocked',
                items: [],
                errorMessage: 'Blocked by Portal Firewall / WAF ("This page can\'t be displayed" / Access Denied)',
            };
        }
        const seen = new Set();
        const pushHtmlNotice = (rawTitle, rawHref, dateHint = '', explicitPdf = '') => {
            if (items.length >= 12)
                return;
            let cleanTitle = stripHtml(decodeHtmlEntities(rawTitle));
            if (!cleanTitle || cleanTitle.length < 6)
                return;
            if (cleanTitle.includes('{{') || cleanTitle.includes('}}') || /histats\.com|document\.write/i.test(cleanTitle)) {
                return;
            }
            if (/^(?:rate card|business policy(?:\s*\d+)?|amendment in discount structure.*|new advertisement policy|advertise on en.*|e-?subscription|e-employment news subscription|print employment news subscription|buy books.*|click here to become.*|privacy policy|terms\s*&?\s*condition.*|copyright policy|hyperlink policy|feedback\/grievance|digilocker policy|circulars|tender notices?|tenders notices?|exam calendar|recruitment results(?:\s*&\s*archive)?|exam dashboard|recruitment advertisements|press notes|explore more categories|more about digilocker|view more|read more\.{0,3}|see all|view all|more(?:\s*>+)?)$/i.test(cleanTitle)) {
                return;
            }
            if (/^(?:↗\s*)?(?:view more|read more|see all|view all|more\s*>{1,})$/i.test(cleanTitle)) {
                return;
            }
            let absUrl = '';
            try {
                absUrl = new URL(decodeHtmlEntities(rawHref), fetchTarget).toString();
            }
            catch {
                return;
            }
            if (!isSafeHttpUrl(absUrl))
                return;
            const canonical = canonicalizeUrl(absUrl);
            if (/\.pdf(\?|$)/i.test(canonical) &&
                (/^(?:english|hindi|view|download|click here|pdf|corrigendum|biodata|notice|circular)(?:\s*\([^)]+\))?$/i.test(cleanTitle) ||
                    /^click here to view/i.test(cleanTitle))) {
                const derived = slugToReadableTitle(canonical).replace(/\+/g, ' ');
                if (derived && derived.length > 6 && !/^download$/i.test(derived)) {
                    cleanTitle = `${derived} (${cleanTitle})`.slice(0, 340);
                }
            }
            const dedupKey = `${canonical.toLowerCase()}::${cleanTitle.toLowerCase()}`;
            if (seen.has(dedupKey))
                return;
            seen.add(dedupKey);
            let pdfUrl = '';
            if (explicitPdf) {
                try {
                    const pAbs = new URL(decodeHtmlEntities(explicitPdf), fetchTarget).toString();
                    if (isSafeHttpUrl(pAbs))
                        pdfUrl = pAbs;
                }
                catch {
                    // ignore
                }
            }
            else if (/\.pdf(\?|$)/i.test(canonical)) {
                pdfUrl = canonical;
            }
            items.push({
                title: cleanTitle.slice(0, 340),
                description: `Verified notice extracted from official portal (${fetchTarget}).`,
                sourceUrl: canonical.slice(0, 950),
                pdfUrl: pdfUrl.slice(0, 950),
                publishDate: (dateHint || nowIso).slice(0, 58),
                verificationMethod: 'html',
            });
        };
        const normalizedJsonStream = text.replace(/\\"/g, '"').replace(/\\\\\//g, '/');
        for (const m of normalizedJsonStream.matchAll(/"title"\s*:\s*"([^"]{6,220})"\s*,\s*"category"\s*:\s*"([^"]{1,80})"\s*,\s*"date"\s*:\s*"([^"]{4,40})"[^}]{0,220}?"url"\s*:\s*"([^"]+)"/g)) {
            pushHtmlNotice(`${m[1].trim()} (${m[2].trim()})`, m[4].trim(), m[3].trim(), m[4].trim());
        }
        for (const m of normalizedJsonStream.matchAll(/"name"\s*:\s*"([^"]{6,260})"[^{}]{0,260}?"file_url"\s*:\s*"(https?:\/\/[^"]+\.pdf[^"]*)"[^{}]{0,220}?"updated_date"\s*:\s*"([^"]{4,40})"/g)) {
            pushHtmlNotice(m[1].trim(), m[2].trim(), m[3].trim(), m[2].trim());
        }
        for (const m of text.matchAll(/<(?:h[1-6]|div|p|td|span)[^>]*>([^<]{8,180})<\/(?:h[1-6]|div|p|td|span)>[\s\S]{0,300}?href=["']([^"']+\.pdf[^"']*)["']/gi)) {
            if (items.length >= 12)
                break;
            const headingText = stripHtml(decodeHtmlEntities(m[1] || ''));
            const pdfHref = (m[2] || '').trim();
            if (headingText.length >= 8 &&
                !headingText.includes('{{') &&
                !/^(?:circulars|notices|download|view policy|pdf)$/i.test(headingText)) {
                pushHtmlNotice(headingText, pdfHref, '', pdfHref);
            }
        }
        for (const m of text.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
            if (items.length >= 12)
                break;
            const href = (m[1] || '').trim();
            if (!href || href.startsWith('#') || /^javascript:/i.test(href) || /^mailto:/i.test(href))
                continue;
            const anchorText = stripHtml(decodeHtmlEntities(m[2] || ''));
            const isPdf = /\.pdf(\?|$|\/)/i.test(href);
            if (!anchorText ||
                (!isPdf && anchorText.length < 7) ||
                anchorText.includes('{{') ||
                anchorText.includes('}}') ||
                /<img\b/i.test(m[2] || '') ||
                /^(home|about|contact|login|skip to|feedback|menu|search|read more\.{0,3}|view more|see all|more\s*>+)$/i.test(anchorText) ||
                (!isPdf && /^(english|hindi)$/i.test(anchorText))) {
                continue;
            }
            const isNotice = /notice|notification|order|circular|recruit|vacancy|exam|admit|result|scholar|scheme|release|gazette|memorandum|press|advisory|corrigendum|empanelment|advt|crp-|अधिसूचना|आदेश|भर्ती|परिपत्र|योजना|छात्रवृत्ति|प्रोत्साहन|पाठ्य\s*पुस्तक/i.test(`${anchorText} ${href}`);
            if (isPdf || isNotice) {
                pushHtmlNotice(anchorText, href);
            }
        }
        if (items.length > 0) {
            return { status: 'success', connectionStatus: 'connected', items, errorMessage: '' };
        }
        return {
            status: 'unsupported',
            connectionStatus: 'unsupported',
            items: [],
            errorMessage: 'Unsupported RSS/API — Portal has no public RSS, JSON API, or static notice links',
        };
    }
    catch (err) {
        const net = classifyNetworkFailure(err);
        return {
            status: net.isBlocked ? 'blocked' : 'error',
            connectionStatus: net.isBlocked ? 'blocked' : 'failed',
            items: [],
            errorMessage: net.message,
        };
    }
}
async function runNotificationCycle(triggeredBy) {
    const settingsSnap = await db.doc('notification_settings/global').get();
    const settings = settingsSnap.data() || {};
    if (triggeredBy === 'scheduler' && settings.autoCheckEnabled === false) {
        return { checked: 0, added: 0 };
    }
    const sourcesSnap = await db.collection('government_sources').where('isEnabled', '==', true).get();
    let checked = 0;
    let added = 0;
    const nowIso = new Date().toISOString();
    const newlyAddedAlerts = [];
    for (const srcDoc of sourcesSnap.docs) {
        const src = srcDoc.data();
        checked++;
        const startMs = Date.now();
        const res = await fetchSourceItems(src, nowIso);
        const durationMs = Date.now() - startMs;
        let newItemsAdded = 0;
        let duplicatesSkipped = 0;
        for (const item of res.items) {
            const uniqueId = makeUniqueId(srcDoc.id, item.sourceUrl, item.title);
            const existingRef = db.collection('government_notifications').doc(uniqueId);
            const existingSnap = await existingRef.get();
            if (existingSnap.exists) {
                duplicatesSkipped++;
                continue;
            }
            await existingRef.set({
                uniqueId,
                title: item.title,
                description: item.description.slice(0, 1200),
                department: String(src.departmentName || 'Official Source').slice(0, 180),
                category: String(src.category || 'Department Notices').slice(0, 100),
                govLevel: src.govLevel === 'State' ? 'State' : 'Central',
                state: String(src.state || 'All India').slice(0, 80),
                sourceId: srcDoc.id,
                sourceUrl: item.sourceUrl,
                pdfUrl: item.pdfUrl,
                applyUrl: '',
                importantDates: '',
                publishDate: item.publishDate,
                detectedAt: nowIso,
                verificationMethod: item.verificationMethod,
                status: 'new',
                reviewedBy: '',
                createdPostId: '',
                emailSent: false,
                pushSent: false,
                createdBy: 'system',
                createdAt: firestore_1.FieldValue.serverTimestamp(),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            });
            newItemsAdded++;
            added++;
            newlyAddedAlerts.push({
                id: uniqueId,
                title: item.title,
                department: String(src.departmentName || 'Official Source'),
                category: String(src.category || 'Department Notices'),
                state: String(src.state || 'All India'),
                govLevel: src.govLevel === 'State' ? 'State' : 'Central',
                sourceUrl: item.sourceUrl,
                pdfUrl: item.pdfUrl,
            });
        }
        await srcDoc.ref.update({
            lastCheckedAt: nowIso,
            lastSuccessfulFetch: res.status === 'success' ? nowIso : String(src.lastSuccessfulFetch || ''),
            connectionStatus: res.connectionStatus,
            errorMessage: res.errorMessage.slice(0, 480),
            failureCount: res.status === 'error' || res.status === 'blocked' ? firestore_1.FieldValue.increment(1) : 0,
            lastItemsFound: res.items.length,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        await db.collection('notification_logs').add({
            sourceId: srcDoc.id,
            sourceName: String(src.departmentName || srcDoc.id).slice(0, 180),
            status: res.status,
            itemsFound: res.items.length,
            newItemsAdded,
            duplicatesSkipped,
            errorMessage: res.errorMessage.slice(0, 480),
            durationMs,
            checkedAt: nowIso,
            triggeredBy,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        });
    }
    if (newlyAddedAlerts.length > 0) {
        if (settings.gmailAlertsEnabled &&
            settings.gmailRecipient &&
            process.env.GMAIL_USER &&
            process.env.GMAIL_APP_PASSWORD) {
            const transporter = nodemailer_1.default.createTransport({
                service: 'gmail',
                auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
            });
            for (const item of newlyAddedAlerts.slice(0, 5)) {
                const subject = `[GOVT NOTIFICATION] ${item.title}`.slice(0, 290);
                try {
                    await transporter.sendMail({
                        from: `"MP SARKARI UPDATE Alerts" <${process.env.GMAIL_USER}>`,
                        to: String(settings.gmailRecipient),
                        subject,
                        html: `<p><strong>${item.title}</strong></p><p>${item.department} • ${item.category} • ${item.state}</p><p><a href="${item.sourceUrl}">${item.sourceUrl}</a></p>`,
                    });
                    await db.doc(`government_notifications/${item.id}`).update({ emailSent: true });
                    await db.collection('email_logs').add({
                        notificationId: item.id,
                        recipient: String(settings.gmailRecipient).slice(0, 200),
                        subject,
                        eventType: 'alert',
                        status: 'sent',
                        errorMessage: '',
                        sentAt: new Date().toISOString(),
                        createdBy: 'system',
                        createdAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                }
                catch (err) {
                    await db.collection('email_logs').add({
                        notificationId: item.id,
                        recipient: String(settings.gmailRecipient).slice(0, 200),
                        subject,
                        eventType: 'alert',
                        status: 'failed',
                        errorMessage: (err instanceof Error ? err.message : 'SMTP error').slice(0, 480),
                        sentAt: new Date().toISOString(),
                        createdBy: 'system',
                        createdAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                }
            }
        }
        if (settings.browserPushEnabled) {
            const subSnap = await db.collection('push_subscriptions').where('isActive', '==', true).get();
            const subDocs = subSnap.docs.filter((d) => Boolean(d.data().token));
            const tokens = subDocs.map((d) => String(d.data().token));
            if (tokens.length > 0) {
                const first = newlyAddedAlerts[0];
                const batchTokens = tokens.slice(0, 100);
                const batchDocs = subDocs.slice(0, 100);
                const pushResp = await (0, messaging_1.getMessaging)(firebaseApp).sendEachForMulticast({
                    tokens: batchTokens,
                    notification: {
                        title: `${first.department}: ${first.category}`.slice(0, 140),
                        body: (newlyAddedAlerts.length > 1
                            ? `${first.title} (+${newlyAddedAlerts.length - 1} more)`
                            : first.title).slice(0, 240),
                    },
                });
                for (let idx = 0; idx < pushResp.responses.length; idx++) {
                    const r = pushResp.responses[idx];
                    const code = r.error?.code || '';
                    if (!r.success &&
                        (code.includes('registration-token-not-registered') ||
                            code.includes('invalid-registration-token'))) {
                        await batchDocs[idx].ref.update({ isActive: false, updatedAt: firestore_1.FieldValue.serverTimestamp() });
                    }
                }
                if (pushResp.successCount > 0) {
                    for (const item of newlyAddedAlerts) {
                        await db.doc(`government_notifications/${item.id}`).update({ pushSent: true });
                    }
                }
            }
        }
    }
    return { checked, added };
}
exports.scheduledNotificationFetch = (0, scheduler_1.onSchedule)('every 30 minutes', async () => {
    await runNotificationCycle('scheduler');
});
exports.triggerManualNotificationSync = (0, https_1.onCall)(async (request) => {
    if (!request.auth || request.auth.token.email_verified !== true) {
        throw new https_1.HttpsError('unauthenticated', 'Verified Admin authentication required.');
    }
    const email = request.auth.token.email || '';
    const isStrictOwner = request.auth.uid === BOOTSTRAPPED_OWNER_UID &&
        email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
    if (!isStrictOwner) {
        const adminDoc = await db.doc(`admins/${request.auth.uid}`).get();
        if (!adminDoc.exists || adminDoc.data()?.isActive !== true) {
            throw new https_1.HttpsError('permission-denied', 'Admin privileges required.');
        }
    }
    return runNotificationCycle(email || request.auth.uid);
});
//# sourceMappingURL=index.js.map