/**
 * Short-lived links to Recite's sealed pack parts in Cloudflare R2 (Revisely Dev; handbook/dev-stack.md, "Recite's pack
 * on R2"). R2 charges nothing for downloads, where Storage charges for each GB past its free 100 GB a month. The parts
 * are sealed (format.ts) and the key is only ever sent wrapped to a device key (handler.ts), so a link to a part gives
 * nothing away; it still lasts only as long as Storage's signed URLs did.
 *
 * A query-string presigned S3 request (AWS Signature Version 4), which R2's S3 API takes as it is: region "auto",
 * path-style `https://<account>.r2.cloudflarestorage.com/<bucket>/<key>`. Plain `crypto`, no SDK, so nothing changes
 * in the functions' dependencies.
 */
import { createHash, createHmac } from 'crypto';

/** The most a presigned link may last (SigV4's own limit). */
export const MAX_EXPIRES_S = 7 * 24 * 3600;

export interface S3Presign {
  method: 'GET' | 'PUT';
  /** Host only: `examplebucket.s3.amazonaws.com`, `<account>.r2.cloudflarestorage.com`. */
  host: string;
  /** The object's path from the host's root, unencoded: `/bucket/packs/recite/x/core.rcpk`. */
  path: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Seconds the link works, 1 to MAX_EXPIRES_S. */
  expiresIn: number;
  /** When it is signed, ms since the epoch. */
  now: number;
}

/** RFC 3986 encoding, as SigV4 wants it: everything but A-Z a-z 0-9 - . _ ~ escaped. */
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const hmac = (key: Buffer | string, data: string) => createHmac('sha256', key).update(data).digest();
const sha256hex = (data: string) => createHash('sha256').update(data).digest('hex');

/** `20130524T000000Z`. */
export function amzDate(now: number): string {
  return new Date(now).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** A presigned URL for one request (only `host` is signed, so a Range header for a resumed download still matches). */
export function presignS3(p: S3Presign): string {
  if (!Number.isInteger(p.expiresIn) || p.expiresIn < 1 || p.expiresIn > MAX_EXPIRES_S) {
    throw new Error(`expiresIn must be 1 to ${MAX_EXPIRES_S} seconds`);
  }
  if (!p.path.startsWith('/')) throw new Error('path starts with /');
  const date = amzDate(p.now);
  const scope = `${date.slice(0, 8)}/${p.region}/s3/aws4_request`;
  const query: [string, string][] = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${p.accessKeyId}/${scope}`],
    ['X-Amz-Date', date],
    ['X-Amz-Expires', String(p.expiresIn)],
    ['X-Amz-SignedHeaders', 'host'],
  ];
  const canonicalQuery = query
    .map(([k, v]) => [enc(k), enc(v)])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  const canonicalPath = p.path.split('/').map(enc).join('/');
  const canonical = [p.method, canonicalPath, canonicalQuery, `host:${p.host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const toSign = ['AWS4-HMAC-SHA256', date, scope, sha256hex(canonical)].join('\n');
  const kDate = hmac(`AWS4${p.secretAccessKey}`, date.slice(0, 8));
  const kSigning = hmac(hmac(hmac(kDate, p.region), 's3'), 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(toSign).digest('hex');
  return `https://${p.host}${canonicalPath}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

/** recitePacks/r2 (closed to clients): the bucket and a key that may only read it. */
export interface R2Settings {
  account: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

/** recitePacks/r2's data, checked; null when absent or malformed (both mean: sign with Storage instead). */
export function parseR2Settings(raw: unknown): R2Settings | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { account, bucket, accessKeyId, secretAccessKey } = raw as Record<string, unknown>;
  if (typeof account !== 'string' || !/^[0-9a-f]{32}$/.test(account)) return null;
  if (typeof bucket !== 'string' || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)) return null;
  if (typeof accessKeyId !== 'string' || !/^[0-9a-f]{32}$/.test(accessKeyId)) return null;
  if (typeof secretAccessKey !== 'string' || !/^[0-9a-f]{64}$/.test(secretAccessKey)) return null;
  return { account, bucket, accessKeyId, secretAccessKey };
}

/** A presigned link to an object of the R2 bucket, working until `expiresAt` (ms since the epoch). */
export function r2Url(s: R2Settings, key: string, expiresAt: number, now: number, method: 'GET' | 'PUT' = 'GET'): string {
  return presignS3({
    method,
    host: `${s.account}.r2.cloudflarestorage.com`,
    path: `/${s.bucket}/${key}`,
    region: 'auto',
    accessKeyId: s.accessKeyId,
    secretAccessKey: s.secretAccessKey,
    expiresIn: Math.min(MAX_EXPIRES_S, Math.max(1, Math.ceil((expiresAt - now) / 1000))),
    now,
  });
}
