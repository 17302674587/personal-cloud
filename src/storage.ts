// ============================================================
// R2 存储层
// - 上传：用 R2 的 S3 兼容 API 生成预签名 PUT URL，前端/安卓直传 R2，
//   文件主体不经过 Worker（绕开 Worker 请求体大小限制，也更快）。
//   S3 密钥只存在于 Worker 环境变量，绝不下发到前端。
// - 读取/删除：用 Worker 的 R2 绑定完成（Bucket 默认私有，无公共访问）。
// ============================================================

import { AwsClient } from 'aws4fetch';
import type { Env } from './types';

function s3Client(env: Env): AwsClient {
  return new AwsClient({
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    service: 's3',
    region: 'auto',
  });
}

/** 对 key 的每一段做 URL 编码，但保留 / 分隔 */
function encodeKey(key: string): string {
  return key.split('/').map(encodeURIComponent).join('/');
}

/**
 * 生成有效期较短的预签名上传 URL（默认 1 小时）。
 * 注意：签名绑定了 Content-Type，前端 PUT 时必须带相同的值。
 */
export async function presignUpload(
  env: Env,
  key: string,
  mime: string,
): Promise<string> {
  const endpoint = `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${env.R2_BUCKET_NAME}/${encodeKey(key)}`;
  const signed = await s3Client(env).sign(
    endpoint,
    {
      method: 'PUT',
      headers: { 'Content-Type': mime || 'application/octet-stream' },
      aws: { signQuery: true },
    },
  );
  return signed.url;
}

/** 读取对象（可传 Range，支持断点续传/拖进度条） */
export async function getObject(
  bucket: R2Bucket,
  key: string,
  range?: { offset: number; length: number },
): Promise<R2ObjectBody | null> {
  return await bucket.get(key, range ? { range } : {});
}

/** 批量删除对象 */
export async function deleteObjects(bucket: R2Bucket, keys: string[]): Promise<void> {
  if (keys.length > 0) await bucket.delete(keys);
}

/**
 * 在 R2 内部复制对象（S3 CopyObject）。
 * 用于重命名/移动：文件字节不经过 Worker，避免大文件传输超时。
 */
export async function copyObject(env: Env, sourceKey: string, destKey: string): Promise<boolean> {
  const endpoint = `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${env.R2_BUCKET_NAME}/${encodeKey(destKey)}`;
  const signed = await s3Client(env).sign(endpoint, {
    method: 'PUT',
    headers: { 'x-amz-copy-source': `/${env.R2_BUCKET_NAME}/${encodeKey(sourceKey)}` },
  });
  const resp = await fetch(signed.url, { method: 'PUT', headers: signed.headers });
  return resp.ok;
}

/** 复制后立即删除源对象，构成一次"移动" */
export async function moveObject(env: Env, sourceKey: string, destKey: string): Promise<boolean> {
  const ok = await copyObject(env, sourceKey, destKey);
  if (!ok) return false;
  await deleteObjects(env.BUCKET, [sourceKey]);
  return true;
}
