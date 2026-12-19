// ============================================================
// 全局类型定义
// Env 里的 BUCKET / DB 是 Cloudflare 绑定资源；
// 其余来自 wrangler.toml 的 [vars] 或 wrangler secret put。
// v2 安全模型：无账号密码体系，只有一把共享访问密钥 ACCESS_KEY。
// ============================================================

export interface Env {
  BUCKET: R2Bucket;
  DB: D1Database;

  MAX_FILE_SIZE: string;
  DEFAULT_LINK_TTL: string;
  R2_BUCKET_NAME: string;

  // 以下四项由 wrangler secret put 写入，绝不会出现在本文件、前端或 APK 之外的任何地方
  R2_ACCOUNT_ID: string;
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;

  // 共享访问密钥：APP 内置同一把，用于校验 X-Cloud-Key 请求头
  ACCESS_KEY: string;
}

// 统一 API 返回体
export interface ApiResult<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

// 文件条目（返回给 APP）
export interface FileItem {
  id: string;
  name: string;
  path: string;
  parent: string;
  is_dir: boolean;
  size: number;
  mime: string | null;
  created_at: number;
  updated_at: number;
}

// 直链条目
export interface LinkItem {
  token: string;          // 明文能力凭证（URL 里用的那段），列表可再次复制
  token_hash: string;     // SHA-256，用于下载时快速校验
  file_path: string;
  file_name: string;
  created_at: number;
  expires_at: number | null;
  status: 'active' | 'revoked';
  revoked_at: number | null;
}
