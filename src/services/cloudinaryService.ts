const CLOUDINARY_CLOUD_NAME = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
const CLOUDINARY_UPLOAD_PRESET = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();

export const isCloudinaryEnabled = Boolean(
  CLOUDINARY_CLOUD_NAME && CLOUDINARY_UPLOAD_PRESET
);

export const CLOUDINARY_MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const CLOUDINARY_MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const CLOUDINARY_MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB

export function isCloudinaryUrl(url: string | null | undefined): boolean {
  return Boolean(url && url.includes('res.cloudinary.com/'));
}

export function isUploadedMediaUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return url.startsWith('data:') || isCloudinaryUrl(url);
}

let cachedWebpSupport: boolean | null = null;

function supportsWebpEncode(): boolean {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  if (typeof document === 'undefined') {
    cachedWebpSupport = false;
    return false;
  }
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    cachedWebpSupport = c.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

function replaceFileExt(name: string, ext: string): string {
  const clean = (name || 'image').replace(/\.[^.]+$/, '');
  return `${clean || 'image'}.${ext}`;
}

export interface ImageOptimizeOptions {
  /** Fit image proportionally within maxDim × maxDim */
  maxDim?: number;
  /** Center-crop to exact target width × height (e.g. avatar or cover banner) */
  cropWidth?: number;
  cropHeight?: number;
  /** Compression quality 0..1 (default 0.84) */
  quality?: number;
}

/**
 * Optimizes an image file on Canvas and outputs a lightweight WebP (or JPEG fallback) Blob.
 * Animated GIFs and SVGs are kept untouched so animations/vectors remain intact.
 */
export async function optimizeImageToBlob(
  file: File,
  options: ImageOptimizeOptions = {}
): Promise<{ blob: Blob; filename: string }> {
  const { maxDim = 1600, cropWidth, cropHeight, quality = 0.84 } = options;

  // Preserve animated GIFs and vector SVGs as-is
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') {
    return { blob: file, filename: file.name || 'image.gif' };
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('เบราว์เซอร์ไม่รองรับการประมวลผลรูปภาพ'));
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        if (cropWidth && cropHeight) {
          const targetRatio = cropWidth / cropHeight;
          const srcRatio = img.width / img.height;
          let sx = 0;
          let sy = 0;
          let sw = img.width;
          let sh = img.height;
          if (srcRatio > targetRatio) {
            sw = img.height * targetRatio;
            sx = (img.width - sw) / 2;
          } else {
            sh = img.width / targetRatio;
            sy = (img.height - sh) / 2;
          }
          canvas.width = cropWidth;
          canvas.height = cropHeight;
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cropWidth, cropHeight);
        } else {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }
          canvas.width = width;
          canvas.height = height;
          ctx.drawImage(img, 0, 0, width, height);
        }

        const useWebp = supportsWebpEncode();
        const mime = useWebp ? 'image/webp' : 'image/jpeg';
        const ext = useWebp ? 'webp' : 'jpg';

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              reject(new Error('ไม่สามารถบีบอัดรูปภาพได้'));
              return;
            }
            resolve({
              blob,
              filename: replaceFileExt(file.name, ext),
            });
          },
          mime,
          quality
        );
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('ไฟล์นี้ไม่ใช่รูปภาพที่รองรับ'));
    };
    img.src = objectUrl;
  });
}

/**
 * Picks optimal Data URL MIME ('image/webp' when supported, else 'image/jpeg') for local/fallback compression.
 */
export function getPreferredImageDataUrl(canvas: HTMLCanvasElement, quality: number): string {
  if (supportsWebpEncode()) {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) return webp;
  }
  return canvas.toDataURL('image/jpeg', quality);
}

export interface CloudinaryUploadOptions {
  folder: string;
  filename?: string;
  resourceType?: 'image' | 'video' | 'raw' | 'auto';
}

export interface CloudinaryUploadResult {
  url: string;
  bytes: number;
  format?: string;
}

async function postToCloudinary(
  file: File | Blob,
  endpoint: string,
  filename: string | undefined,
  folder: string | undefined
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const formData = new FormData();
  if (filename) {
    formData.append('file', file, filename);
  } else {
    formData.append('file', file);
  }
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  if (folder) {
    formData.append('folder', folder);
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 45_000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, data };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

/**
 * Uploads an image, video, or raw file directly to Cloudinary using the configured unsigned upload preset.
 */
export async function uploadToCloudinary(
  file: File | Blob,
  options: CloudinaryUploadOptions
): Promise<CloudinaryUploadResult> {
  if (!isCloudinaryEnabled) {
    throw new Error('ยังไม่ได้ตั้งค่า Cloudinary');
  }

  const resourceType = options.resourceType || 'auto';
  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
    CLOUDINARY_CLOUD_NAME
  )}/${resourceType}/upload`;

  let response = await postToCloudinary(file, endpoint, options.filename, options.folder);

  // If preset disallows custom folder override in unsigned mode, retry cleanly using preset's default folder
  if (!response.ok && options.folder) {
    const errMsg = String(
      (response.data?.error as { message?: string } | undefined)?.message || ''
    ).toLowerCase();
    if (errMsg.includes('folder') || errMsg.includes('not allowed')) {
      response = await postToCloudinary(file, endpoint, options.filename, undefined);
    }
  }

  if (!response.ok) {
    const errMsg = String(
      (response.data?.error as { message?: string } | undefined)?.message || ''
    );
    if (errMsg.toLowerCase().includes('file size too large')) {
      throw new Error('ไฟล์มีขนาดใหญ่เกินกำหนด (ไม่เกิน 10MB สำหรับรูป/ไฟล์)');
    }
    throw new Error(errMsg || `อัปโหลดไปยัง Cloudinary ไม่สำเร็จ (${response.status})`);
  }

  const secureUrl = String(response.data.secure_url || response.data.url || '');
  if (!secureUrl) {
    throw new Error('ไม่ได้รับลิงก์ไฟล์จาก Cloudinary');
  }

  return {
    url: secureUrl,
    bytes: Number(response.data.bytes || file.size || 0),
    format: typeof response.data.format === 'string' ? response.data.format : undefined,
  };
}
