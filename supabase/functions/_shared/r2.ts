import { HttpError } from "./auth.ts";

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  endpoint: string;
  region: string;
}

export function getR2Config(): R2Config {
  const accountId = Deno.env.get("R2_ACCOUNT_ID")?.trim() ?? "";
  const accessKeyId = Deno.env.get("R2_ACCESS_KEY_ID")?.trim() ?? "";
  const secretAccessKey = Deno.env.get("R2_SECRET_ACCESS_KEY")?.trim() ?? "";
  const bucketName = Deno.env.get("R2_BUCKET_NAME")?.trim() ?? "";
  const rawEndpoint = Deno.env.get("R2_ENDPOINT")?.trim() ?? "";
  const region = Deno.env.get("R2_REGION")?.trim() || "auto";

  if (!accessKeyId || !secretAccessKey || !bucketName) {
    throw new HttpError(
      503,
      "r2_not_configured",
      "Cloudflare R2 storage credentials are not configured.",
    );
  }

  const endpoint = rawEndpoint
    ? rawEndpoint.replace(/\/+$/, "")
    : accountId
    ? `https://${accountId}.r2.cloudflarestorage.com`
    : "";

  if (!endpoint) {
    throw new HttpError(
      503,
      "r2_not_configured",
      "Cloudflare R2 endpoint is not configured.",
    );
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    endpoint,
    region,
  };
}

const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === "string" ? encoder.encode(data) : data;
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return toHex(hash);
}

async function hmacSha256(
  key: Uint8Array | ArrayBuffer,
  data: string,
): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(data));
}

async function getSigningKey(
  secretAccessKey: string,
  dateStamp: string,
  region: string,
  service = "s3",
): Promise<ArrayBuffer> {
  const kDate = await hmacSha256(
    encoder.encode(`AWS4${secretAccessKey}`),
    dateStamp,
  );
  const kRegion = await hmacSha256(kDate, region);
  const kService = await hmacSha256(kRegion, service);
  return hmacSha256(kService, "aws4_request");
}

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeS3Key(key: string): string {
  return key
    .replace(/^\/+/, "")
    .split("/")
    .map((segment) => encodeRfc3986(segment))
    .join("/");
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

function canonicalQuery(params: Record<string, string>): string {
  return Object.keys(params)
    .sort()
    .map((k) => `${encodeRfc3986(k)}=${encodeRfc3986(params[k])}`)
    .join("&");
}

export async function presignR2Url(options: {
  method: "GET" | "PUT" | "HEAD" | "DELETE";
  key: string;
  expiresInSeconds: number;
  queryParams?: Record<string, string>;
  contentType?: string;
  responseContentDisposition?: string;
}): Promise<string> {
  const config = getR2Config();
  const endpointUrl = new URL(config.endpoint);
  const host = endpointUrl.host;
  const canonicalUri = `/${encodeRfc3986(config.bucketName)}/${encodeS3Key(options.key)}`;
  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;

  const query: Record<string, string> = {
    ...(options.queryParams ?? {}),
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${config.accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(Math.min(Math.max(options.expiresInSeconds, 60), 86400)),
    "X-Amz-SignedHeaders": "host",
  };

  if (options.responseContentDisposition) {
    query["response-content-disposition"] = options.responseContentDisposition;
  }
  if (options.contentType && options.method === "GET") {
    query["response-content-type"] = options.contentType;
  }

  const qs = canonicalQuery(query);
  const canonicalHeaders = `host:${host}\n`;
  const canonicalRequest = [
    options.method,
    canonicalUri,
    qs,
    canonicalHeaders,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = await getSigningKey(
    config.secretAccessKey,
    dateStamp,
    config.region,
  );
  const signature = toHex(await hmacSha256(signingKey, stringToSign));

  return `${config.endpoint}${canonicalUri}?${qs}&X-Amz-Signature=${signature}`;
}

async function signedR2Fetch(options: {
  method: "GET" | "POST" | "PUT" | "HEAD" | "DELETE";
  key: string;
  queryParams?: Record<string, string>;
  body?: string;
  contentType?: string;
}): Promise<Response> {
  const config = getR2Config();
  const endpointUrl = new URL(config.endpoint);
  const host = endpointUrl.host;
  const canonicalUri = `/${encodeRfc3986(config.bucketName)}/${encodeS3Key(options.key)}`;
  const qs = options.queryParams ? canonicalQuery(options.queryParams) : "";
  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const payloadHash = await sha256Hex(options.body ?? "");

  const headersToSign: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (options.contentType) {
    headersToSign["content-type"] = options.contentType;
  }

  const sortedHeaderKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedHeaderKeys
    .map((k) => `${k}:${headersToSign[k]}\n`)
    .join("");
  const signedHeaders = sortedHeaderKeys.join(";");

  const canonicalRequest = [
    options.method,
    canonicalUri,
    qs,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = await getSigningKey(
    config.secretAccessKey,
    dateStamp,
    config.region,
  );
  const signature = toHex(await hmacSha256(signingKey, stringToSign));

  const requestHeaders: Record<string, string> = {
    ...headersToSign,
    Authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  delete requestHeaders.host;

  const url = qs
    ? `${config.endpoint}${canonicalUri}?${qs}`
    : `${config.endpoint}${canonicalUri}`;

  return fetch(url, {
    method: options.method,
    headers: requestHeaders,
    body: options.body,
  });
}

export async function headR2Object(key: string): Promise<{
  exists: boolean;
  contentLength: number;
  contentType: string | null;
}> {
  const res = await signedR2Fetch({ method: "HEAD", key });
  if (res.status === 404) {
    return { exists: false, contentLength: 0, contentType: null };
  }
  if (!res.ok) {
    throw new HttpError(
      502,
      "r2_head_failed",
      `Unable to verify uploaded object in storage (HTTP ${res.status}).`,
    );
  }
  const len = Number(res.headers.get("content-length") ?? "0");
  return {
    exists: true,
    contentLength: Number.isFinite(len) ? len : 0,
    contentType: res.headers.get("content-type"),
  };
}

export async function deleteR2Object(key: string): Promise<void> {
  const res = await signedR2Fetch({ method: "DELETE", key });
  if (res.status === 404 || res.status === 204 || res.ok) {
    return;
  }
  throw new HttpError(
    502,
    "r2_delete_failed",
    `Failed to delete object from R2 storage (HTTP ${res.status}).`,
  );
}

export async function createMultipartUpload(
  key: string,
  contentType: string,
): Promise<string> {
  const res = await signedR2Fetch({
    method: "POST",
    key,
    queryParams: { uploads: "" },
    contentType,
  });
  const xml = await res.text();
  if (!res.ok) {
    throw new HttpError(
      502,
      "r2_multipart_init_failed",
      `Failed to initialize multipart upload (HTTP ${res.status}).`,
    );
  }
  const match = xml.match(/<UploadId>([^<]+)<\/UploadId>/);
  if (!match?.[1]) {
    throw new HttpError(
      502,
      "r2_multipart_init_failed",
      "R2 did not return a multipart upload ID.",
    );
  }
  return match[1];
}

export async function presignMultipartPart(
  key: string,
  uploadId: string,
  partNumber: number,
  expiresInSeconds = 3600,
): Promise<string> {
  return presignR2Url({
    method: "PUT",
    key,
    expiresInSeconds,
    queryParams: {
      partNumber: String(partNumber),
      uploadId,
    },
  });
}

export async function completeMultipartUpload(
  key: string,
  uploadId: string,
  parts: Array<{ partNumber: number; etag: string }>,
): Promise<void> {
  const sorted = [...parts].sort((a, b) => a.partNumber - b.partNumber);
  const partsXml = sorted
    .map(
      (p) =>
        `<Part><PartNumber>${p.partNumber}</PartNumber><ETag>${p.etag.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</ETag></Part>`,
    )
    .join("");
  const body = `<CompleteMultipartUpload>${partsXml}</CompleteMultipartUpload>`;

  const res = await signedR2Fetch({
    method: "POST",
    key,
    queryParams: { uploadId },
    body,
    contentType: "application/xml",
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new HttpError(
      502,
      "r2_multipart_complete_failed",
      `Failed to finalize multipart upload (HTTP ${res.status}): ${errText.slice(0, 200)}`,
    );
  }
}

export async function abortMultipartUpload(
  key: string,
  uploadId: string,
): Promise<void> {
  await signedR2Fetch({
    method: "DELETE",
    key,
    queryParams: { uploadId },
  }).catch(() => {});
}
