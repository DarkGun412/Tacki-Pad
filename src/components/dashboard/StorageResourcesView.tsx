import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Database,
  ExternalLink,
  FileCode2,
  FileText,
  Film,
  HardDrive,
  Image as ImageIcon,
  Laptop,
  LayoutGrid,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  StickyNote,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { isGunSuperAdmin } from '../../services/authService';
import { deleteBoardPermanently } from '../../services/boardService';
import {
  BoardStorageStat,
  RESOURCE_QUOTAS,
  StorageUsageReport,
  clearCachedStorageReport,
  formatPercent,
  formatStorageBytes,
  getCachedStorageReport,
  scanWorkspaceStorage,
} from '../../services/storageStatsService';
import { formatFullDateTime } from '../../utils/format';
import { BoardIcon } from '../ui/BoardIcon';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';

function getToneByRatio(ratio: number): {
  bar: string;
  badge: string;
  dot: string;
  label: string;
} {
  if (ratio >= 0.85) {
    return {
      bar: 'bg-[#A35757] dark:bg-[#D48A8A]',
      badge: 'bg-[#A35757]/[0.12] dark:bg-[#D48A8A]/[0.16] text-[#8E4343] dark:text-[#E8A7A7]',
      dot: 'bg-[#A35757] dark:bg-[#D48A8A]',
      label: 'ใกล้เต็ม',
    };
  }
  if (ratio >= 0.6) {
    return {
      bar: 'bg-[#A67C37] dark:bg-[#D4B06A]',
      badge: 'bg-[#A67C37]/[0.12] dark:bg-[#D4B06A]/[0.16] text-[#8C6526] dark:text-[#E4C782]',
      dot: 'bg-[#A67C37] dark:bg-[#D4B06A]',
      label: 'ปานกลาง',
    };
  }
  return {
    bar: 'bg-neutral-900 dark:bg-white',
    badge: 'bg-[#4D7A61]/[0.12] dark:bg-[#84B399]/[0.16] text-[#3A634C] dark:text-[#96C2A9]',
    dot: 'bg-[#4D7A61] dark:bg-[#84B399]',
    label: 'ปกติ',
  };
}

export const StorageResourcesView: React.FC = () => {
  const { profile, firebaseUser } = useAuth();
  const { showToast } = useToast();
  const isSuperAdmin = isGunSuperAdmin(profile, firebaseUser?.email);

  const [report, setReport] = useState<StorageUsageReport | null>(() =>
    getCachedStorageReport()
  );
  const [loading, setLoading] = useState<boolean>(() => !getCachedStorageReport());
  const [error, setError] = useState<string | null>(null);
  const [boardFilter, setBoardFilter] = useState<'all' | 'active' | 'trashed'>('all');
  const [showAllBoards, setShowAllBoards] = useState(false);

  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [deletingSingleBoard, setDeletingSingleBoard] = useState<BoardStorageStat | null>(null);
  const [cleanupBusy, setCleanupBusy] = useState(false);

  const runScan = useCallback(
    async (forceRefresh = false) => {
      if (!isSuperAdmin) return;
      setLoading(true);
      setError(null);
      try {
        const next = await scanWorkspaceStorage(profile?.uid, forceRefresh);
        setReport(next);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'ไม่สามารถสแกนข้อมูลพื้นที่จัดเก็บได้');
      } finally {
        setLoading(false);
      }
    },
    [isSuperAdmin, profile?.uid]
  );

  useEffect(() => {
    if (!isSuperAdmin) return;
    if (!getCachedStorageReport()) {
      void runScan(false);
    }
  }, [isSuperAdmin, runScan]);

  const filteredBoards = useMemo(() => {
    if (!report) return [];
    if (boardFilter === 'active') return report.topBoards.filter((b) => !b.isTrashed);
    if (boardFilter === 'trashed') return report.topBoards.filter((b) => b.isTrashed);
    return report.topBoards;
  }, [report, boardFilter]);

  const visibleBoards = showAllBoards ? filteredBoards : filteredBoards.slice(0, 8);
  const maxBoardBytes = Math.max(1, report?.topBoards[0]?.totalBytes || 1);

  const trashReclaimFirestore = useMemo(
    () => (report?.trashedBoards || []).reduce((s, b) => s + b.firestoreBytes, 0),
    [report]
  );
  const trashReclaimCloud = useMemo(
    () => (report?.trashedBoards || []).reduce((s, b) => s + b.cloudinaryBytes, 0),
    [report]
  );

  const handleDeleteSingleTrashed = async () => {
    if (!deletingSingleBoard || cleanupBusy) return;
    setCleanupBusy(true);
    try {
      await deleteBoardPermanently(deletingSingleBoard.boardId);
      showToast({
        type: 'success',
        title: `ลบ "${deletingSingleBoard.title}" ถาวรเรียบร้อยแล้ว`,
      });
      setDeletingSingleBoard(null);
      clearCachedStorageReport();
      await runScan(true);
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถลบกระดานได้ โปรดลองใหม่อีกครั้ง' });
    } finally {
      setCleanupBusy(false);
    }
  };

  const handleEmptyAllTrash = async () => {
    if (!report || report.trashedBoards.length === 0 || cleanupBusy) return;
    setCleanupBusy(true);
    let deleted = 0;
    try {
      for (const b of report.trashedBoards) {
        await deleteBoardPermanently(b.boardId);
        deleted += 1;
      }
      showToast({
        type: 'success',
        title: `ล้างถังขยะแล้ว ${deleted} กระดาน`,
        description: 'สแกนพื้นที่จัดเก็บล่าสุดเรียบร้อยแล้ว',
      });
      setConfirmEmptyTrash(false);
      clearCachedStorageReport();
      await runScan(true);
    } catch {
      showToast({
        type: 'error',
        title: deleted > 0 ? `ลบได้ ${deleted} กระดาน และพบข้อผิดพลาดบางรายการ` : 'ล้างถังขยะไม่สำเร็จ',
      });
      setConfirmEmptyTrash(false);
      clearCachedStorageReport();
      await runScan(true);
    } finally {
      setCleanupBusy(false);
    }
  };

  if (!isSuperAdmin) return null;

  const fsRatio = report ? report.totalFirestoreBytes / RESOURCE_QUOTAS.firestoreStorageBytes : 0;
  const fsTone = getToneByRatio(fsRatio);

  const cloudRatio = report
    ? report.cloudinary.totalTrackedBytes / RESOURCE_QUOTAS.cloudinaryStorageBytes
    : 0;
  const cloudTone = getToneByRatio(cloudRatio);

  const docRatio = report ? report.largestDocBytes / RESOURCE_QUOTAS.firestoreMaxDocBytes : 0;
  const docTone = getToneByRatio(docRatio);

  const localRatio = report
    ? report.localStorage.usedBytes / RESOURCE_QUOTAS.localStorageBytes
    : 0;
  const localTone = getToneByRatio(localRatio);

  const firebaseProjectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const firebaseConsoleUrl = firebaseProjectId
    ? `https://console.firebase.google.com/project/${encodeURIComponent(firebaseProjectId)}/firestore/usage`
    : 'https://console.firebase.google.com/';

  return (
    <div className="max-w-5xl space-y-5">
      {/* Header Panel */}
      <div className="p-5 sm:p-6 rounded-3xl card-3d-static space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-bold text-lg text-ink flex items-center gap-2">
                <HardDrive className="w-5 h-5 text-ink shrink-0" />
                <span>พื้นที่จัดเก็บ &amp; ทรัพยากร</span>
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#5B6799]/[0.12] dark:bg-[#96A2D4]/[0.16] text-[#495585] dark:text-[#B3BEE6] ring-1 ring-inset ring-[#5B6799]/20 dark:ring-[#96A2D4]/25">
                <ShieldCheck className="w-3 h-3" />
                เฉพาะผู้ดูแล (กันต์)
              </span>
            </div>
            <p className="text-xs sm:text-sm text-muted leading-relaxed">
              สรุปปริมาณข้อมูลจริงที่ใช้เทียบกับโควต้าสูงสุดของแผนฟรี (Firebase Spark &amp; Cloudinary) พร้อมตรวจสุขภาพเอกสารและล้างถังขยะ
            </p>
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={() => void runScan(true)}
            disabled={loading}
            icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
            className="shrink-0 self-start sm:self-center rounded-xl"
          >
            {loading ? 'กำลังสแกน...' : 'สแกนข้อมูลใหม่'}
          </Button>
        </div>

        {report && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-3 border-t border-line/60 text-[11.5px] text-muted">
            <span>
              สแกนล่าสุด: <strong className="text-ink font-medium">{formatFullDateTime(report.scannedAt)}</strong>
            </span>
            <span className="tabular-nums">ใช้เวลา {report.durationMs} ms</span>
            {report.isLiveFirestore ? (
              <span className="tabular-nums">
                ใช้โควต้าอ่านรอบนี้ประมาณ{' '}
                <strong className="text-ink font-medium">
                  {report.approxReadsUsed.toLocaleString()} reads
                </strong>{' '}
                ({formatPercent(report.approxReadsUsed, RESOURCE_QUOTAS.firestoreDailyReads)} ของ 50,000/วัน)
              </span>
            ) : (
              <span className="text-[#A67C37] dark:text-[#D4B06A]">
                โหมดออฟไลน์ / ยังไม่ได้เชื่อมต่อ Firebase
              </span>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-[#A35757]/[0.1] border border-[#A35757]/30 text-sm text-[#8E4343] dark:text-[#E8A7A7] flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Initial Loading Skeleton */}
      {loading && !report ? (
        <div className="space-y-4 animate-pulse" aria-label="กำลังสแกนพื้นที่จัดเก็บ">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-40 rounded-3xl card-3d-static p-5 space-y-3">
                <div className="h-4 w-40 rounded-lg bg-elevated" />
                <div className="h-7 w-48 rounded-lg bg-elevated" />
                <div className="h-2.5 w-full rounded-full bg-elevated" />
                <div className="h-3 w-56 rounded-lg bg-elevated" />
              </div>
            ))}
          </div>
          <div className="h-56 rounded-3xl card-3d-static" />
        </div>
      ) : report ? (
        <>
          {/* 4 Main Quota Progress Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 1. Firestore Database Storage */}
            <div className="p-5 rounded-3xl card-3d-static flex flex-col justify-between gap-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-elevated flex items-center justify-center shrink-0 text-ink">
                    <Database className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-display font-bold text-ink truncate">
                      ฐานข้อมูล Firestore
                    </h3>
                    <p className="text-[11px] text-muted">แผนฟรี Firebase Spark</p>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums shrink-0 ${fsTone.badge}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${fsTone.dot}`} />
                  {formatPercent(report.totalFirestoreBytes, RESOURCE_QUOTAS.firestoreStorageBytes)}
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display font-extrabold text-2xl text-ink tabular-nums">
                    {formatStorageBytes(report.totalFirestoreBytes)}
                  </span>
                  <span className="text-xs text-muted tabular-nums">
                    จากสูงสุด <strong className="text-ink/85 font-semibold">1.00 GB</strong> (1,024 MiB)
                  </span>
                </div>
                <div className="h-2.5 rounded-full field-3d overflow-hidden flex">
                  {report.totalFirestoreBytes > 0 ? (
                    <div
                      style={{
                        width: `${Math.max(1.5, Math.min(100, fsRatio * 100))}%`,
                      }}
                      className={`h-full rounded-full transition-all duration-500 ${fsTone.bar}`}
                    />
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-muted">
                <span className="tabular-nums">
                  ทั้งหมด <strong className="text-ink font-medium">{report.totalFirestoreDocs.toLocaleString()}</strong> เอกสาร
                </span>
                <span className="tabular-nums">
                  คงเหลือ {formatStorageBytes(Math.max(0, RESOURCE_QUOTAS.firestoreStorageBytes - report.totalFirestoreBytes))}
                </span>
              </div>
            </div>

            {/* 2. Cloudinary Media Storage */}
            <div className="p-5 rounded-3xl card-3d-static flex flex-col justify-between gap-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-elevated flex items-center justify-center shrink-0 text-ink">
                    <Cloud className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-display font-bold text-ink truncate">
                      สื่อและไฟล์แนบ (Cloudinary)
                    </h3>
                    <p className="text-[11px] text-muted">
                      {report.isCloudinaryActive ? 'เชื่อมต่อคลาวด์แล้ว · แผนฟรี 25 Credits/เดือน' : 'ยังไม่ได้ตั้งค่า Cloudinary'}
                    </p>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums shrink-0 ${cloudTone.badge}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${cloudTone.dot}`} />
                  {formatPercent(report.cloudinary.totalTrackedBytes, RESOURCE_QUOTAS.cloudinaryStorageBytes)}
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display font-extrabold text-2xl text-ink tabular-nums">
                    {formatStorageBytes(report.cloudinary.totalTrackedBytes)}
                  </span>
                  <span className="text-xs text-muted tabular-nums">
                    เทียบสูงสุด <strong className="text-ink/85 font-semibold">25.0 GB</strong>
                  </span>
                </div>
                <div className="h-2.5 rounded-full field-3d overflow-hidden">
                  {report.cloudinary.totalTrackedBytes > 0 && (
                    <div
                      style={{
                        width: `${Math.max(1.5, Math.min(100, cloudRatio * 100))}%`,
                      }}
                      className={`h-full rounded-full transition-all duration-500 ${cloudTone.bar}`}
                    />
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <ImageIcon className="w-3 h-3" /> รูป {report.cloudinary.imagesCount} ({formatStorageBytes(report.cloudinary.imagesBytes)})
                </span>
                <span className="inline-flex items-center gap-1">
                  <Film className="w-3 h-3" /> วิดีโอ {report.cloudinary.videosCount} ({formatStorageBytes(report.cloudinary.videosBytes)})
                </span>
                <span className="inline-flex items-center gap-1">
                  <FileText className="w-3 h-3" /> ไฟล์ {report.cloudinary.filesCount} ({formatStorageBytes(report.cloudinary.filesBytes)})
                </span>
              </div>
              {report.cloudinary.untrackedAssetCount > 0 && (
                <p className="text-[10.5px] text-muted/85 -mt-1.5">
                  * นับจากไฟล์ที่บันทึกขนาดไว้ ({report.cloudinary.trackedFileCount} ไฟล์) และมีอีก {report.cloudinary.untrackedAssetCount} รูปโปรไฟล์/ปก/แชทบนคลาวด์ที่ไม่มีค่าขนาดในเอกสาร
                </p>
              )}
            </div>

            {/* 3. Largest Single Document vs 1 MiB limit */}
            <div className="p-5 rounded-3xl card-3d-static flex flex-col justify-between gap-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-elevated flex items-center justify-center shrink-0 text-ink">
                    <FileCode2 className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-display font-bold text-ink truncate">
                      เอกสารขนาดใหญ่สุด
                    </h3>
                    <p className="text-[11px] text-muted">เพดาน Firestore ต่อ 1 เอกสาร</p>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums shrink-0 ${docTone.badge}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${docTone.dot}`} />
                  {formatPercent(report.largestDocBytes, RESOURCE_QUOTAS.firestoreMaxDocBytes)} · {docTone.label}
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display font-extrabold text-2xl text-ink tabular-nums">
                    {formatStorageBytes(report.largestDocBytes)}
                  </span>
                  <span className="text-xs text-muted tabular-nums">
                    จากสูงสุด <strong className="text-ink/85 font-semibold">1.00 MB</strong> / เอกสาร
                  </span>
                </div>
                <div className="h-2.5 rounded-full field-3d overflow-hidden">
                  {report.largestDocBytes > 0 && (
                    <div
                      style={{
                        width: `${Math.max(1.5, Math.min(100, docRatio * 100))}%`,
                      }}
                      className={`h-full rounded-full transition-all duration-500 ${docTone.bar}`}
                    />
                  )}
                </div>
              </div>

              <p className="text-[11.5px] text-muted truncate">
                {report.heaviestDocs[0]
                  ? `ใหญ่สุดตอนนี้: ${report.heaviestDocs[0].label}`
                  : 'ยังไม่มีข้อมูลเอกสาร'}
              </p>
            </div>

            {/* 4. Local Browser Storage */}
            <div className="p-5 rounded-3xl card-3d-static flex flex-col justify-between gap-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-elevated flex items-center justify-center shrink-0 text-ink">
                    <Laptop className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-display font-bold text-ink truncate">
                      พื้นที่บนเบราว์เซอร์นี้
                    </h3>
                    <p className="text-[11px] text-muted">localStorage (มุมมอง, ธีม, ตำแหน่งแถบ)</p>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums shrink-0 ${localTone.badge}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${localTone.dot}`} />
                  {formatPercent(report.localStorage.usedBytes, RESOURCE_QUOTAS.localStorageBytes)}
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display font-extrabold text-2xl text-ink tabular-nums">
                    {formatStorageBytes(report.localStorage.usedBytes)}
                  </span>
                  <span className="text-xs text-muted tabular-nums">
                    จากสูงสุด ~<strong className="text-ink/85 font-semibold">5.00 MB</strong>
                  </span>
                </div>
                <div className="h-2.5 rounded-full field-3d overflow-hidden">
                  {report.localStorage.usedBytes > 0 && (
                    <div
                      style={{
                        width: `${Math.max(1.5, Math.min(100, localRatio * 100))}%`,
                      }}
                      className={`h-full rounded-full transition-all duration-500 ${localTone.bar}`}
                    />
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-muted tabular-nums">
                <span>
                  TackiPad: {report.localStorage.tackiKeys} คีย์ ({formatStorageBytes(report.localStorage.tackiUsedBytes)})
                </span>
                {typeof report.localStorage.browserEstimateUsage === 'number' &&
                  typeof report.localStorage.browserEstimateQuota === 'number' && (
                    <span>
                      แคชเว็บรวม {formatStorageBytes(report.localStorage.browserEstimateUsage)}
                    </span>
                  )}
              </div>
            </div>
          </div>

          {/* 4 Quick Entity Counter Tiles */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl card-3d-static flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-elevated flex items-center justify-center text-muted shrink-0">
                <LayoutGrid className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-lg font-display font-bold text-ink tabular-nums leading-tight">
                  {(report.activeBoardCount + report.trashedBoardCount).toLocaleString()}
                </div>
                <div className="text-[11px] text-muted truncate">
                  กระดาน ({report.activeBoardCount} ใช้ · {report.trashedBoardCount} ถังขยะ)
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl card-3d-static flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-elevated flex items-center justify-center text-muted shrink-0">
                <StickyNote className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-lg font-display font-bold text-ink tabular-nums leading-tight">
                  {report.totalPostCount.toLocaleString()}
                </div>
                <div className="text-[11px] text-muted truncate">โพสต์ &amp; โน้ตทั้งหมด</div>
              </div>
            </div>

            <div className="p-4 rounded-2xl card-3d-static flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-elevated flex items-center justify-center text-muted shrink-0">
                <MessageCircle className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-lg font-display font-bold text-ink tabular-nums leading-tight">
                  {report.totalChatMessages.toLocaleString()}
                </div>
                <div className="text-[11px] text-muted truncate">ข้อความแชทในกระดาน</div>
              </div>
            </div>

            <div className="p-4 rounded-2xl card-3d-static flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-elevated flex items-center justify-center text-muted shrink-0">
                <Users className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-lg font-display font-bold text-ink tabular-nums leading-tight">
                  {report.totalUserCount.toLocaleString()}
                </div>
                <div className="text-[11px] text-muted truncate">บัญชีสมาชิกในระบบ</div>
              </div>
            </div>
          </div>

          {/* Inline Base64 Legacy Audit Strip */}
          {report.inlineBase64.totalBytes > 0 ? (
            <div className="p-4 sm:p-5 rounded-2xl bg-[#A67C37]/[0.1] dark:bg-[#D4B06A]/[0.1] border border-[#A67C37]/25 dark:border-[#D4B06A]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <AlertTriangle className="w-4 h-4 text-[#8C6526] dark:text-[#DFC178] shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-1">
                  <p className="text-xs sm:text-sm font-display font-bold text-ink">
                    พบไฟล์แบบฝังในฐานข้อมูล (Base64 เดิม) รวม{' '}
                    <span className="tabular-nums">{formatStorageBytes(report.inlineBase64.totalBytes)}</span>
                  </p>
                  <p className="text-[11.5px] text-muted flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums">
                    {report.inlineBase64.postMediaCount > 0 && (
                      <span>โพสต์ {report.inlineBase64.postMediaCount} ({formatStorageBytes(report.inlineBase64.postMediaBytes)})</span>
                    )}
                    {report.inlineBase64.boardBgCount > 0 && (
                      <span>พื้นหลังบอร์ด {report.inlineBase64.boardBgCount} ({formatStorageBytes(report.inlineBase64.boardBgBytes)})</span>
                    )}
                    {report.inlineBase64.userImageCount > 0 && (
                      <span>รูปโปรไฟล์/ปก {report.inlineBase64.userImageCount} ({formatStorageBytes(report.inlineBase64.userImageBytes)})</span>
                    )}
                    {report.inlineBase64.chatImageCount > 0 && (
                      <span>ภาพในแชท {report.inlineBase64.chatImageCount} ({formatStorageBytes(report.inlineBase64.chatImageBytes)})</span>
                    )}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#8C6526] dark:text-[#DFC178] shrink-0 tabular-nums">
                {formatPercent(report.inlineBase64.totalBytes, Math.max(1, report.totalFirestoreBytes))} ของ Firestore
              </span>
            </div>
          ) : (
            <div className="px-4 py-3 rounded-2xl bg-[#4D7A61]/[0.1] dark:bg-[#84B399]/[0.1] border border-[#4D7A61]/20 dark:border-[#84B399]/20 flex items-center gap-2.5 text-xs text-[#3A634C] dark:text-[#96C2A9]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>ไม่พบไฟล์ Base64 ค้างใน Firestore — สื่อใหม่ทั้งหมดถูกส่งเก็บผ่านคลาวด์อย่างประหยัดพื้นที่แล้ว</span>
            </div>
          )}

          {/* Detailed Two-Column Section: Collections & Heaviest Docs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Collection Breakdown */}
            <section className="p-5 rounded-3xl card-3d-static space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-line/60">
                <div>
                  <h3 className="text-sm font-display font-bold text-ink">
                    สัดส่วนข้อมูลตามคอลเลกชัน
                  </h3>
                  <p className="text-[11px] text-muted mt-0.5">
                    คำนวณตามสูตรขนาดเอกสารจริงของ Firestore (UTF-8 + metadata)
                  </p>
                </div>
                <span className="text-xs font-semibold text-ink tabular-nums shrink-0">
                  {formatStorageBytes(report.totalFirestoreBytes)}
                </span>
              </div>

              {/* Stacked Color Bar */}
              {report.totalFirestoreBytes > 0 && (
                <div className="h-3 rounded-full field-3d overflow-hidden flex gap-px p-0.5">
                  {report.collections
                    .filter((c) => c.bytes > 0)
                    .map((c) => {
                      const pct = (c.bytes / report.totalFirestoreBytes) * 100;
                      if (pct < 0.8) return null;
                      return (
                        <div
                          key={c.id}
                          style={{ width: `${pct}%`, backgroundColor: c.color }}
                          className="h-full first:rounded-l-full last:rounded-r-full transition-all"
                          aria-label={`${c.label}: ${formatStorageBytes(c.bytes)}`}
                        />
                      );
                    })}
                </div>
              )}

              <div className="space-y-2.5">
                {report.collections.map((c) => {
                  const share =
                    report.totalFirestoreBytes > 0 ? (c.bytes / report.totalFirestoreBytes) * 100 : 0;
                  return (
                    <div key={c.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: c.color }}
                          />
                          <span className="font-medium text-ink truncate">{c.label}</span>
                          {c.scope === 'own-only' && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-elevated text-muted shrink-0">
                              เฉพาะบัญชีนี้
                            </span>
                          )}
                          {c.scope === 'restricted' && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-[#A35757]/[0.12] text-[#A35757] dark:text-[#E8A7A7] shrink-0">
                              {c.error || 'จำกัดสิทธิ์'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums text-[11.5px]">
                          <span className="text-muted">{c.docCount.toLocaleString()} รายการ</span>
                          <span className="font-semibold text-ink min-w-[62px] text-right">
                            {formatStorageBytes(c.bytes)}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 rounded-full bg-elevated/80 overflow-hidden">
                        <div
                          style={{
                            width: c.bytes > 0 ? `${Math.max(1.5, share)}%` : '0%',
                            backgroundColor: c.color,
                          }}
                          className="h-full rounded-full opacity-85"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Heaviest Individual Documents (1 MiB Watchlist) */}
            <section className="p-5 rounded-3xl card-3d-static space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-line/60">
                <div>
                  <h3 className="text-sm font-display font-bold text-ink">
                    เอกสารที่ใหญ่ที่สุด (เทียบเพดาน 1 MB)
                  </h3>
                  <p className="text-[11px] text-muted mt-0.5">
                    เฝ้าระวังห้องแชทหรือโพสต์ไม่ให้เกิน 1,048,576 ไบต์ต่อเอกสาร
                  </p>
                </div>
                <span className="text-[11px] text-muted tabular-nums shrink-0">Top 8</span>
              </div>

              {report.heaviestDocs.length === 0 ? (
                <p className="py-10 text-center text-xs text-muted">ยังไม่มีเอกสารให้ตรวจสอบ</p>
              ) : (
                <div className="space-y-2.5">
                  {report.heaviestDocs.map((d) => {
                    const tone = getToneByRatio(d.ratioOfLimit);
                    return (
                      <div
                        key={`${d.collection}/${d.id}`}
                        className="p-2.5 rounded-xl bg-elevated/45 border border-line/50 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          {d.boardId ? (
                            <Link
                              to={`/board/${d.boardId}`}
                              className="font-medium text-ink hover:underline truncate inline-flex items-center gap-1 min-w-0"
                            >
                              <span className="truncate">{d.label}</span>
                              <ExternalLink className="w-3 h-3 text-muted shrink-0" />
                            </Link>
                          ) : (
                            <span className="font-medium text-ink truncate">{d.label}</span>
                          )}
                          <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                            <span className="text-[11.5px] font-semibold text-ink">
                              {formatStorageBytes(d.bytes)}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${tone.badge}`}>
                              {formatPercent(d.bytes, RESOURCE_QUOTAS.firestoreMaxDocBytes)}
                            </span>
                          </div>
                        </div>
                        <div className="h-1.5 rounded-full bg-surface overflow-hidden">
                          <div
                            style={{
                              width: `${Math.max(1.5, Math.min(100, d.ratioOfLimit * 100))}%`,
                            }}
                            className={`h-full rounded-full ${tone.bar}`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Top Boards by Total Storage */}
          <section className="p-5 rounded-3xl card-3d-static space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-line/60">
              <div>
                <h3 className="text-sm font-display font-bold text-ink">
                  กระดานที่ใช้พื้นที่มากที่สุด
                </h3>
                <p className="text-[11px] text-muted mt-0.5">
                  รวมขนาดเอกสารใน Firestore (โพสต์ + คอมเมนต์ + รีแอคชัน + แชท) และไฟล์บน Cloudinary
                </p>
              </div>
              <div className="inline-flex p-1 rounded-xl field-3d text-xs self-start sm:self-center">
                {(
                  [
                    { id: 'all', label: `ทั้งหมด (${report.topBoards.length})` },
                    { id: 'active', label: `ใช้งาน (${report.activeBoardCount})` },
                    { id: 'trashed', label: `ถังขยะ (${report.trashedBoardCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setBoardFilter(tab.id);
                      setShowAllBoards(false);
                    }}
                    className={`px-2.5 h-7 rounded-lg font-medium transition-all tabular-nums ${
                      boardFilter === tab.id
                        ? 'pill-3d text-ink font-semibold'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {visibleBoards.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted">ไม่พบกระดานในหมวดหมู่นี้</p>
            ) : (
              <div className="space-y-2">
                {visibleBoards.map((b, idx) => {
                  const fsW = (b.firestoreBytes / maxBoardBytes) * 100;
                  const cloudW = (b.cloudinaryBytes / maxBoardBytes) * 100;
                  return (
                    <div
                      key={b.boardId}
                      className="p-3 rounded-2xl bg-elevated/40 hover:bg-elevated/70 border border-line/50 transition-colors flex flex-col sm:flex-row sm:items-center gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="w-5 text-center text-[11px] font-semibold text-muted tabular-nums shrink-0">
                          {idx + 1}
                        </span>
                        <span className="w-9 h-9 rounded-xl bg-surface border border-line/70 flex items-center justify-center shrink-0">
                          <BoardIcon name={b.icon} className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <Link
                              to={`/board/${b.boardId}`}
                              className="text-xs sm:text-sm font-display font-bold text-ink hover:underline truncate"
                            >
                              {b.title}
                            </Link>
                            {b.isTrashed && (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-[#A35757]/[0.14] text-[#8E4343] dark:text-[#E8A7A7] shrink-0">
                                ถังขยะ
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted tabular-nums mt-0.5">
                            <span>โดย {b.ownerName}</span>
                            <span>· {b.postCount} โพสต์</span>
                            <span>· {b.chatMessageCount} แชท</span>
                            {b.mediaFileCount > 0 && <span>· {b.mediaFileCount} สื่อแนบ</span>}
                          </div>
                        </div>
                      </div>

                      <div className="sm:w-56 shrink-0 space-y-1 pl-8 sm:pl-0">
                        <div className="flex items-center justify-between text-[11px] tabular-nums">
                          <span className="text-muted">
                            DB {formatStorageBytes(b.firestoreBytes)}
                            {b.cloudinaryBytes > 0
                              ? ` · Cloud ${formatStorageBytes(b.cloudinaryBytes)}`
                              : ''}
                          </span>
                          <span className="font-bold text-ink">
                            {formatStorageBytes(b.totalBytes)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-surface overflow-hidden flex">
                          {b.firestoreBytes > 0 && (
                            <div
                              style={{ width: `${Math.max(2, fsW)}%` }}
                              className="h-full bg-[#5B6799] dark:bg-[#96A2D4]"
                            />
                          )}
                          {b.cloudinaryBytes > 0 && (
                            <div
                              style={{ width: `${Math.max(2, cloudW)}%` }}
                              className="h-full bg-[#4D7A61] dark:bg-[#84B399]"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {filteredBoards.length > 8 && (
              <div className="pt-1 flex justify-center">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowAllBoards((p) => !p)}
                  className="text-xs"
                >
                  {showAllBoards
                    ? 'ย่อรายการ'
                    : `แสดงทั้งหมด (${filteredBoards.length} กระดาน)`}
                </Button>
              </div>
            )}
          </section>

          {/* Trash Cleanup + Quotas & Console Shortcuts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Trash Cleanup */}
            <section className="p-5 rounded-3xl card-3d-static flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-line/60">
                  <div className="flex items-center gap-2">
                    <Trash2 className="w-4 h-4 text-[#A35757] dark:text-[#D48A8A]" />
                    <h3 className="text-sm font-display font-bold text-ink">
                      จัดการถังขยะ &amp; คืนพื้นที่
                    </h3>
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-elevated text-muted tabular-nums">
                    {report.trashedBoards.length} กระดาน
                  </span>
                </div>

                {report.trashedBoards.length === 0 ? (
                  <div className="py-6 text-center text-xs text-muted space-y-1">
                    <CheckCircle2 className="w-5 h-5 mx-auto text-[#4D7A61] dark:text-[#84B399]" />
                    <p>ถังขยะว่างเปล่า ไม่มีกระดานค้างอยู่ในระบบ</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto chat-scroll pr-0.5">
                    {report.trashedBoards.map((b) => (
                      <div
                        key={b.boardId}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-elevated/50 border border-line/50"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-ink truncate">{b.title}</div>
                          <div className="text-[10.5px] text-muted tabular-nums">
                            โดย {b.ownerName} · {b.postCount} โพสต์ · {formatStorageBytes(b.totalBytes)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDeletingSingleBoard(b)}
                          disabled={cleanupBusy}
                          className="shrink-0 px-2.5 h-7 rounded-lg text-[11px] font-semibold text-[#A35757] dark:text-[#E8A7A7] hover:bg-[#A35757]/[0.12] transition-colors"
                        >
                          ลบถาวร
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {report.trashedBoards.length > 0 && (
                <div className="pt-3 border-t border-line/60 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="text-[11px] text-muted tabular-nums">
                    คืนพื้นที่ DB ได้{' '}
                    <strong className="text-ink font-semibold">
                      {formatStorageBytes(trashReclaimFirestore)}
                    </strong>
                    {trashReclaimCloud > 0 && (
                      <span> (อ้างอิงสื่อ {formatStorageBytes(trashReclaimCloud)})</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmEmptyTrash(true)}
                    disabled={cleanupBusy}
                    className="h-8 px-3 rounded-xl text-xs font-semibold bg-[#A35757] hover:bg-[#914949] text-white dark:bg-[#D48A8A] dark:hover:bg-[#DE9B9B] dark:text-neutral-950 transition-colors inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ล้างถังขยะทั้งหมด</span>
                  </button>
                </div>
              )}
            </section>

            {/* Plan Limits Reference & External Consoles */}
            <section className="p-5 rounded-3xl card-3d-static flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="pb-3 border-b border-line/60">
                  <h3 className="text-sm font-display font-bold text-ink">
                    ขีดจำกัดที่ตั้งไว้ &amp; ลิงก์คอนโซลจริง
                  </h3>
                  <p className="text-[11px] text-muted mt-0.5">
                    โควต้ารายวันฝั่งเซิร์ฟเวอร์ (reads/writes/bandwidth) ดูได้จากคอนโซลผู้ให้บริการโดยตรง
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11.5px] tabular-nums">
                  <div className="px-3 py-2 rounded-xl bg-elevated/50 border border-line/50">
                    <div className="text-muted text-[10.5px]">อัปโหลดรูปภาพสูงสุด</div>
                    <div className="font-bold text-ink mt-0.5">
                      {formatStorageBytes(RESOURCE_QUOTAS.cloudinaryMaxImageBytes, 0)} / รูป
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-elevated/50 border border-line/50">
                    <div className="text-muted text-[10.5px]">อัปโหลดไฟล์สูงสุด</div>
                    <div className="font-bold text-ink mt-0.5">
                      {formatStorageBytes(RESOURCE_QUOTAS.cloudinaryMaxFileBytes, 0)} / ไฟล์
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-elevated/50 border border-line/50">
                    <div className="text-muted text-[10.5px]">อัปโหลดวิดีโอสูงสุด</div>
                    <div className="font-bold text-ink mt-0.5">
                      {formatStorageBytes(RESOURCE_QUOTAS.cloudinaryMaxVideoBytes, 0)} / คลิป
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-elevated/50 border border-line/50">
                    <div className="text-muted text-[10.5px]">ประวัติแชทต่อกระดาน</div>
                    <div className="font-bold text-ink mt-0.5">สูงสุด 180 ข้อความ</div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-3 border-t border-line/60">
                <a
                  href={firebaseConsoleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 px-3 rounded-xl text-xs font-medium btn-3d btn-3d-light text-ink inline-flex items-center gap-1.5"
                >
                  <span>Firebase Usage</span>
                  <ExternalLink className="w-3 h-3 text-muted" />
                </a>
                <a
                  href="https://console.cloudinary.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 px-3 rounded-xl text-xs font-medium btn-3d btn-3d-light text-ink inline-flex items-center gap-1.5"
                >
                  <span>Cloudinary</span>
                  <ExternalLink className="w-3 h-3 text-muted" />
                </a>
                <a
                  href={
                    import.meta.env.VITE_VERCEL_PROJECT_URL || 'https://vercel.com/dashboard'
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 px-3 rounded-xl text-xs font-medium btn-3d btn-3d-light text-ink inline-flex items-center gap-1.5"
                >
                  <span>Vercel</span>
                  <ExternalLink className="w-3 h-3 text-muted" />
                </a>
              </div>
            </section>
          </div>
        </>
      ) : null}

      {/* Confirm Delete Single Trashed Board */}
      <ConfirmDialog
        isOpen={Boolean(deletingSingleBoard)}
        onClose={() => !cleanupBusy && setDeletingSingleBoard(null)}
        onConfirm={handleDeleteSingleTrashed}
        loading={cleanupBusy}
        title="ลบกระดานนี้อย่างถาวร?"
        message={`"${deletingSingleBoard?.title || ''}" รวมถึงโพสต์ คอมเมนต์ และแชททั้งหมดในกระดานนี้จะถูกลบถาวรและไม่สามารถกู้คืนได้`}
        confirmLabel="ลบถาวร"
      />

      {/* Confirm Empty All Trash */}
      <ConfirmDialog
        isOpen={confirmEmptyTrash}
        onClose={() => !cleanupBusy && setConfirmEmptyTrash(false)}
        onConfirm={handleEmptyAllTrash}
        loading={cleanupBusy}
        title={`ล้างถังขยะทั้งหมด (${report?.trashedBoards.length || 0} กระดาน)?`}
        message="กระดานทุกอันที่อยู่ในถังขยะรวมถึงโพสต์และความคิดเห็นทั้งหมดจะถูกลบออกจากฐานข้อมูลอย่างถาวร และไม่สามารถกู้คืนได้"
        confirmLabel="ล้างถังขยะทั้งหมด"
      />
    </div>
  );
};

export default StorageResourcesView;
