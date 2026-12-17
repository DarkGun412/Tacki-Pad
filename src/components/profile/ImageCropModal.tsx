import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

export type ImageCropMode = 'avatar' | 'cover';

interface ImageCropModalProps {
  isOpen: boolean;
  file: File | null;
  mode: ImageCropMode;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void;
}

const AVATAR_OUTPUT = { width: 256, height: 256 };
const COVER_OUTPUT = { width: 768, height: 240 };

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  isOpen,
  file,
  mode,
  onCancel,
  onConfirm,
}) => {
  const [imageUrl, setImageUrl] = useState<string>('');
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [stageWidth, setStageWidth] = useState(420);

  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragOriginRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);

  // Create/revoke object URL for selected file
  useEffect(() => {
    if (!isOpen || !file) {
      setImageUrl('');
      setNaturalSize(null);
      setLoadError('');
      return;
    }
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setNaturalSize(null);
    setLoadError('');
    return () => URL.revokeObjectURL(url);
  }, [isOpen, file]);

  // Measure responsive stage width so crop frame scales cleanly on small mobile screens
  useEffect(() => {
    if (!isOpen) return;
    const measure = () => {
      if (stageRef.current) {
        setStageWidth(stageRef.current.clientWidth || 420);
      }
    };
    measure();
    const raf = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
    };
  }, [isOpen]);

  const outputSize = mode === 'avatar' ? AVATAR_OUTPUT : COVER_OUTPUT;
  const aspect = outputSize.width / outputSize.height;

  // Compute exact display frame size inside the dark stage
  const frameW =
    mode === 'avatar'
      ? Math.min(220, Math.max(168, stageWidth - 64))
      : Math.min(400, Math.max(240, stageWidth - 28));
  const frameH = Math.round(frameW / aspect);
  const stageH = mode === 'avatar' ? frameH + 56 : Math.max(200, frameH + 84);

  const baseScale = naturalSize
    ? Math.max(frameW / naturalSize.w, frameH / naturalSize.h)
    : 1;
  const currentScale = baseScale * zoom;
  const dispW = naturalSize ? naturalSize.w * currentScale : frameW;
  const dispH = naturalSize ? naturalSize.h * currentScale : frameH;

  const clampOffset = useCallback(
    (x: number, y: number, targetZoom: number) => {
      if (!naturalSize) return { x: 0, y: 0 };
      const sc = Math.max(frameW / naturalSize.w, frameH / naturalSize.h) * targetZoom;
      const maxX = Math.max(0, (naturalSize.w * sc - frameW) / 2);
      const maxY = Math.max(0, (naturalSize.h * sc - frameH) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, x)),
        y: Math.max(-maxY, Math.min(maxY, y)),
      };
    },
    [naturalSize, frameW, frameH]
  );

  // Keep offset clamped whenever zoom or frame dimensions change
  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom));
  }, [zoom, clampOffset]);

  const handleZoomChange = useCallback(
    (nextZoomRaw: number) => {
      setZoom((prevZoom) => {
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoomRaw));
        if (nextZoom === prevZoom) return prevZoom;
        const ratio = nextZoom / prevZoom;
        setOffset((prev) => clampOffset(prev.x * ratio, prev.y * ratio, nextZoom));
        return nextZoom;
      });
    },
    [clampOffset]
  );

  // Non-passive wheel zoom so scrolling over the crop stage zooms smoothly without scrolling the page
  useEffect(() => {
    const el = stageRef.current;
    if (!isOpen || !el || !naturalSize) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = -e.deltaY * 0.0018;
      setZoom((prevZoom) => {
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prevZoom + delta));
        if (nextZoom === prevZoom) return prevZoom;
        const ratio = nextZoom / prevZoom;
        setOffset((prev) => clampOffset(prev.x * ratio, prev.y * ratio, nextZoom));
        return nextZoom;
      });
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, [isOpen, naturalSize, clampOffset]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragOriginRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOffsetX: offset.x,
      startOffsetY: offset.y,
    };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    const dx = e.clientX - origin.startX;
    const dy = e.clientY - origin.startY;
    setOffset(clampOffset(origin.startOffsetX + dx, origin.startOffsetY + dy, zoom));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragOriginRef.current?.pointerId === e.pointerId) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if capture already released
      }
      dragOriginRef.current = null;
      setDragging(false);
    }
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleConfirmCrop = async () => {
    const img = imgRef.current;
    if (!img || !naturalSize || processing) return;
    setProcessing(true);
    try {
      const imgLeftInFrame = frameW / 2 - dispW / 2 + offset.x;
      const imgTopInFrame = frameH / 2 - dispH / 2 + offset.y;

      const sx = Math.max(0, (0 - imgLeftInFrame) / currentScale);
      const sy = Math.max(0, (0 - imgTopInFrame) / currentScale);
      const sw = Math.min(naturalSize.w - sx, frameW / currentScale);
      const sh = Math.min(naturalSize.h - sy, frameH / currentScale);

      const canvas = document.createElement('canvas');
      canvas.width = outputSize.width;
      canvas.height = outputSize.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('เบราว์เซอร์ไม่รองรับการประมวลผลรูปภาพ');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('ไม่สามารถสร้างรูปที่ปรับตำแหน่งได้');

      const baseName = mode === 'avatar' ? 'profile_avatar.png' : 'profile_cover.png';
      const croppedFile = new File([blob], baseName, {
        type: 'image/png',
        lastModified: Date.now(),
      });
      onConfirm(croppedFile);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'ไม่สามารถปรับตำแหน่งรูปภาพได้ กรุณาลองใหม่'
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen && Boolean(file)}
      onClose={onCancel}
      size="md"
      title={mode === 'avatar' ? 'ปรับตำแหน่งรูปโปรไฟล์' : 'ปรับตำแหน่งรูปปกหลัง'}
      subtitle="ลากภาพเพื่อจัดตำแหน่ง และเลื่อนแถบด้านล่างเพื่อซูมเข้า-ออก"
    >
      <div className="space-y-4">
        {loadError && (
          <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-500">
            {loadError}
          </div>
        )}

        {/* Interactive Crop Stage */}
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ height: stageH }}
          className={`relative w-full rounded-2xl bg-[#121212] border border-line/70 overflow-hidden select-none touch-none flex items-center justify-center ${
            dragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {/* Draggable / Zoomable Image */}
          {imageUrl && (
            <img
              ref={imgRef}
              src={imageUrl}
              alt="ปรับตำแหน่งรูปภาพ"
              draggable={false}
              onLoad={(e) => {
                const target = e.currentTarget;
                if (target.naturalWidth && target.naturalHeight) {
                  setNaturalSize({ w: target.naturalWidth, h: target.naturalHeight });
                }
              }}
              onError={() =>
                setLoadError('ไม่สามารถอ่านไฟล์รูปภาพนี้ได้ กรุณาเลือกไฟล์ JPG, PNG หรือ WebP')
              }
              style={{
                width: dispW,
                height: dispH,
                maxWidth: 'none',
                maxHeight: 'none',
                transform: `translate(-50%, -50%) translate3d(${offset.x}px, ${offset.y}px, 0)`,
              }}
              className="absolute left-1/2 top-1/2 pointer-events-none select-none will-change-transform"
            />
          )}

          {/* Dimmed Outside Mask + Crisp Crop Viewport Cutout */}
          <div
            aria-hidden="true"
            style={{
              width: frameW,
              height: frameH,
              boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.58)',
            }}
            className={`relative z-10 pointer-events-none border border-white/85 ${
              mode === 'avatar' ? 'rounded-full' : 'rounded-xl'
            }`}
          >
            {/* Subtle rule-of-thirds alignment grid while dragging */}
            <div
              className={`absolute inset-0 overflow-hidden transition-opacity duration-150 ${
                mode === 'avatar' ? 'rounded-full' : 'rounded-xl'
              } ${dragging ? 'opacity-100' : 'opacity-0'}`}
            >
              <span className="absolute left-1/3 inset-y-0 w-px bg-white/30" />
              <span className="absolute left-2/3 inset-y-0 w-px bg-white/30" />
              <span className="absolute top-1/3 inset-x-0 h-px bg-white/30" />
              <span className="absolute top-2/3 inset-x-0 h-px bg-white/30" />
            </div>

            {/* Subtle Avatar overlap guide in Cover mode so users know where their avatar sits */}
            {mode === 'cover' && (
              <span
                aria-hidden="true"
                className="absolute left-3 -bottom-5 w-12 h-12 rounded-full border border-dashed border-white/50 bg-black/25 pointer-events-none"
              />
            )}
          </div>

          {/* Drag hint pill */}
          <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white/90">
            <Move className="w-3 h-3" />
            <span>ลากเพื่อขยับตำแหน่งภาพ</span>
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-3 px-1">
          <button
            type="button"
            onClick={() => handleZoomChange(zoom - 0.15)}
            disabled={!naturalSize || zoom <= MIN_ZOOM}
            aria-label="ซูมออก"
            className="w-8 h-8 rounded-lg border border-line bg-surface text-muted hover:text-ink hover:bg-elevated disabled:opacity-40 flex items-center justify-center transition-colors shrink-0"
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            disabled={!naturalSize}
            onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
            aria-label="ปรับระดับการซูม"
            className="mono-slider flex-1"
          />

          <button
            type="button"
            onClick={() => handleZoomChange(zoom + 0.15)}
            disabled={!naturalSize || zoom >= MAX_ZOOM}
            aria-label="ซูมเข้า"
            className="w-8 h-8 rounded-lg border border-line bg-surface text-muted hover:text-ink hover:bg-elevated disabled:opacity-40 flex items-center justify-center transition-colors shrink-0"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <span className="w-11 text-right text-xs font-code font-medium text-muted tabular-nums shrink-0">
            {Math.round(zoom * 100)}%
          </span>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 pt-3 border-t border-line/60">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleReset}
            disabled={!naturalSize || (zoom === 1 && offset.x === 0 && offset.y === 0)}
            icon={<RotateCcw className="w-3.5 h-3.5" />}
          >
            รีเซ็ตตำแหน่ง
          </Button>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={onCancel}>
              ยกเลิก
            </Button>
            <Button
              type="button"
              size="sm"
              loading={processing}
              disabled={!naturalSize || Boolean(loadError)}
              icon={<Check className="w-3.5 h-3.5" />}
              onClick={handleConfirmCrop}
            >
              ใช้รูปนี้
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
