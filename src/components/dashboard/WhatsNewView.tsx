import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  MessageSquarePlus,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  CHANGELOG_RELEASES,
  ChangelogBadgeType,
  LATEST_RELEASE,
  markWhatsNewModalSeenLocal,
  markWhatsNewSeen,
} from '../../config/changelog';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { Button } from '../ui/Button';

const BADGE_META: Record<
  ChangelogBadgeType,
  {
    label: string;
    icon: React.FC<{ className?: string }>;
    className: string;
    filterActiveClass: string;
  }
> = {
  new: {
    label: 'ฟีเจอร์ใหม่',
    icon: Sparkles,
    className:
      'bg-[#5B6799]/12 dark:bg-[#96A2D4]/15 text-[#495585] dark:text-[#A5B1DE] border-[#5B6799]/25 dark:border-[#96A2D4]/25',
    filterActiveClass:
      'bg-[#5B6799]/15 dark:bg-[#96A2D4]/20 text-[#495585] dark:text-[#B5C0E8] border-[#5B6799]/35 dark:border-[#96A2D4]/35',
  },
  improved: {
    label: 'ปรับปรุง',
    icon: Zap,
    className:
      'bg-[#A88332]/12 dark:bg-[#D6B466]/14 text-[#8A6A22] dark:text-[#DFC178] border-[#A88332]/25 dark:border-[#D6B466]/25',
    filterActiveClass:
      'bg-[#A88332]/15 dark:bg-[#D6B466]/20 text-[#8A6A22] dark:text-[#E6CC8C] border-[#A88332]/35 dark:border-[#D6B466]/35',
  },
  fix: {
    label: 'แก้ไข',
    icon: Wrench,
    className:
      'bg-[#4D7A61]/12 dark:bg-[#84B399]/14 text-[#3A634C] dark:text-[#96C2A9] border-[#4D7A61]/25 dark:border-[#84B399]/25',
    filterActiveClass:
      'bg-[#4D7A61]/15 dark:bg-[#84B399]/20 text-[#3A634C] dark:text-[#A8CEB8] border-[#4D7A61]/35 dark:border-[#84B399]/35',
  },
};

const FILTERS: Array<{ id: 'all' | ChangelogBadgeType; label: string }> = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'new', label: 'ฟีเจอร์ใหม่' },
  { id: 'improved', label: 'ปรับปรุง' },
  { id: 'fix', label: 'แก้ไข' },
];

interface WhatsNewViewProps {
  onOpenFeedback?: () => void;
}

export const WhatsNewView: React.FC<WhatsNewViewProps> = ({ onOpenFeedback }) => {
  const { profile } = useAuth();
  const ws = useWorkspace();
  const [filter, setFilter] = useState<'all' | ChangelogBadgeType>('all');

  useEffect(() => {
    markWhatsNewSeen();
    if (profile) {
      markWhatsNewModalSeenLocal(profile, LATEST_RELEASE.version);
      if (
        db &&
        !profile.uid.startsWith('demo-') &&
        profile.seenWhatsNewVersion !== LATEST_RELEASE.version
      ) {
        void setDoc(
          doc(db, 'users', profile.uid),
          { seenWhatsNewVersion: LATEST_RELEASE.version },
          { merge: true }
        ).catch(() => {});
      }
    }
    ws.markUpdatesSeen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.uid]);

  const q = ws.search.trim().toLowerCase();

  const filteredReleases = useMemo(() => {
    return CHANGELOG_RELEASES.map((release) => {
      const releaseMatchesQuery =
        !q ||
        release.version.toLowerCase().includes(q) ||
        release.date.toLowerCase().includes(q) ||
        release.title.toLowerCase().includes(q) ||
        release.summary.toLowerCase().includes(q);

      const items = release.items.filter((item) => {
        if (filter !== 'all' && item.type !== filter) return false;
        if (!q) return true;
        return releaseMatchesQuery || item.text.toLowerCase().includes(q);
      });

      return { ...release, items };
    }).filter((r) => r.items.length > 0);
  }, [filter, q]);

  const totalItems = useMemo(
    () => CHANGELOG_RELEASES.reduce((sum, r) => sum + r.items.length, 0),
    []
  );

  return (
    <div className="w-full space-y-5 section-enter">
      {/* Latest Update Hero Banner */}
      <div className="p-5 sm:p-6 rounded-3xl card-3d-static flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <span className="w-11 h-11 rounded-2xl bg-[#5B6799]/12 dark:bg-[#96A2D4]/15 text-[#5B6799] dark:text-[#96A2D4] ring-1 ring-inset ring-[#5B6799]/20 dark:ring-[#96A2D4]/25 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                อัปเดตล่าสุด
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-code font-semibold bg-[#5B6799]/12 dark:bg-[#96A2D4]/15 text-[#495585] dark:text-[#A5B1DE] border border-[#5B6799]/25 dark:border-[#96A2D4]/25">
                {LATEST_RELEASE.version}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-muted">
                <CalendarDays className="w-3.5 h-3.5" />
                {LATEST_RELEASE.date}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-display font-bold text-ink mt-1 leading-snug">
              {LATEST_RELEASE.title}
            </h2>
            <p className="text-xs sm:text-sm text-muted mt-1 leading-relaxed">
              {LATEST_RELEASE.summary}
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="md"
          icon={<MessageSquarePlus className="w-4 h-4" />}
          onClick={() => (onOpenFeedback ? onOpenFeedback() : ws.goToSection('settings'))}
          className="shrink-0 self-start sm:self-center"
        >
          เสนอฟีเจอร์ / แจ้งปัญหา
        </Button>
      </div>

      {/* Category Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {FILTERS.map((f) => {
            const active = filter === f.id;
            const activeStyle =
              f.id === 'all'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 border-transparent shadow-soft'
                : BADGE_META[f.id].filterActiveClass;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`h-8 px-3.5 rounded-full text-xs font-semibold border transition-all ${
                  active
                    ? activeStyle
                    : 'bg-surface text-muted border-line hover:text-ink hover:bg-elevated'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted tabular-nums">
          {CHANGELOG_RELEASES.length} รอบการอัปเดต · {totalItems} รายการ
        </p>
      </div>

      {/* Timeline List */}
      {filteredReleases.length === 0 ? (
        <div className="py-12 px-4 text-center rounded-3xl border border-dashed border-line space-y-2">
          <Sparkles className="w-7 h-7 mx-auto text-muted/60" />
          <p className="text-sm font-semibold text-ink">ไม่พบรายการอัปเดตที่ตรงกับตัวกรอง</p>
          <p className="text-xs text-muted">ลองเลือกหมวดหมู่ทั้งหมดหรือล้างคำค้นหา</p>
        </div>
      ) : (
        <div className="relative pl-6 sm:pl-7 space-y-6 before:content-[''] before:absolute before:left-[7px] before:top-3 before:bottom-3 before:w-px before:bg-line">
          {filteredReleases.map((release) => {
            const isLatest = release.version === LATEST_RELEASE.version;
            return (
              <section key={release.version} className="relative">
                <span
                  aria-hidden="true"
                  className={`absolute -left-6 sm:-left-7 top-5 w-3.5 h-3.5 rounded-full ring-4 ring-canvas ${
                    isLatest
                      ? 'bg-[#5B6799] dark:bg-[#96A2D4]'
                      : 'bg-neutral-400 dark:bg-neutral-500'
                  }`}
                />

                <div className="rounded-3xl card-3d-static p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-lg text-xs font-code font-bold bg-elevated border border-line text-ink">
                        {release.version}
                      </span>
                      {isLatest && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#5B6799]/12 dark:bg-[#96A2D4]/15 text-[#495585] dark:text-[#A5B1DE] border border-[#5B6799]/25 dark:border-[#96A2D4]/25">
                          <CheckCircle2 className="w-3 h-3" />
                          อัปเดตล่าสุด
                        </span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted font-medium">
                      <CalendarDays className="w-3.5 h-3.5" />
                      {release.date}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base sm:text-lg font-display font-bold text-ink leading-snug">
                      {release.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-muted mt-1 leading-relaxed">
                      {release.summary}
                    </p>
                  </div>

                  <ul className="space-y-2.5 pt-1 border-t border-line/60">
                    {release.items.map((item, i) => {
                      const badge = BADGE_META[item.type];
                      const BadgeIcon = badge.icon;
                      return (
                        <li
                          key={i}
                          className="flex items-start gap-2.5 text-xs sm:text-sm text-ink/90 leading-relaxed pt-1"
                        >
                          <span
                            className={`mt-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${badge.className}`}
                          >
                            <BadgeIcon className="w-3 h-3" />
                            {badge.label}
                          </span>
                          <span className="flex-1 min-w-0">{item.text}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
