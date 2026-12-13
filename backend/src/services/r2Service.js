// Cloudflare R2 through its S3-compatible API. Browsers upload straight to R2 with presigned URLs;
// the API only signs requests and checks uploaded objects.
//
// Buckets: R2_PUBLIC_BUCKET holds visualizer textures (served from R2_PUBLIC_BASE_URL).
// R2_PRIVATE_BUCKET holds customer room photos and rendered design images (owner-only, signed GETs).

let client;
let sdk;

function env(name) {
  return (process.env[name] || '').trim();
}

function loadSdk() {
  if (!sdk) {
    sdk = {
      ...require('@aws-sdk/client-s3'),
      ...require('@aws-sdk/s3-request-presigner'),
    };
  }
  return sdk;
}

function getClient() {
  if (!client) {
    const { S3Client } = loadSdk();
    client = new S3Client({
      region: 'auto',
      // Path-style URLs (https://<account>.r2.cloudflarestorage.com/<bucket>/<key>) keep uploads on one origin,
      // which the frontend's Content-Security-Policy allows through NEXT_PUBLIC_R2_UPLOAD_ORIGIN.
      forcePathStyle: true,
      endpoint: `https://${env('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: env('R2_ACCESS_KEY_ID'), secretAccessKey: env('R2_SECRET_ACCESS_KEY') },
    });
  }
  return client;
}

exports.buckets = {
  get public() {
    return env('R2_PUBLIC_BUCKET');
  },
  get private() {
    return env('R2_PRIVATE_BUCKET');
  },
};

/** True when credentials, the public bucket and its public URL are set. */
exports.isConfigured = () =>
  Boolean(
    env('R2_ACCOUNT_ID') &&
      env('R2_ACCESS_KEY_ID') &&
      env('R2_SECRET_ACCESS_KEY') &&
      env('R2_PUBLIC_BUCKET') &&
      env('R2_PUBLIC_BASE_URL')
  );

/** True when credentials and the private bucket (saved designs) are set. */
exports.isPrivateConfigured = () =>
  Boolean(env('R2_ACCOUNT_ID') && env('R2_ACCESS_KEY_ID') && env('R2_SECRET_ACCESS_KEY') && env('R2_PRIVATE_BUCKET'));

/** Public URL of an object in the public bucket, or null when R2_PUBLIC_BASE_URL is not set. */
exports.publicUrl = (key) => {
  const base = env('R2_PUBLIC_BASE_URL').replace(/\/+$/, '');
  return base && key ? `${base}/${key}` : null;
};

/** Presigned PUT. The browser must send the same Content-Type. Size and type are re-checked with headObject. */
exports.presignPut = async ({
  bucket,
  key,
  contentType,
  contentLength,
  expiresIn = 300,
  cacheControl = 'public, max-age=31536000, immutable',
}) => {
  const { PutObjectCommand, getSignedUrl } = loadSdk();
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType,
    ContentLength: contentLength,
    CacheControl: cacheControl,
  });
  return getSignedUrl(getClient(), command, { expiresIn });
};

exports.presignGet = async ({ bucket, key, expiresIn = 600 }) => {
  const { GetObjectCommand, getSignedUrl } = loadSdk();
  return getSignedUrl(getClient(), new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn });
};

/** { contentLength, contentType } of an uploaded object, or null when it does not exist. */
exports.headObject = async ({ bucket, key }) => {
  const { HeadObjectCommand } = loadSdk();
  try {
    const r = await getClient().send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { contentLength: Number(r.ContentLength || 0), contentType: r.ContentType || '' };
  } catch (err) {
    if (err && (err.name === 'NotFound' || err.$metadata?.httpStatusCode === 404)) return null;
    throw err;
  }
};

/** Deletes objects; failures are logged and not thrown (an orphaned object is harmless). */
exports.deleteObjects = async ({ bucket, keys }) => {
  if (!keys || keys.length === 0) return;
  const { DeleteObjectsCommand } = loadSdk();
  try {
    await getClient().send(
      new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true } })
    );
  } catch (err) {
    console.error('R2 delete failed:', err.message);
  }
};
