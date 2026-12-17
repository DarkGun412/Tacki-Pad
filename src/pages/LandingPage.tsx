import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Users,
  Layers,
  Zap,
  Shield,
  MessageSquareHeart,
  Compass,
  Heart,
  MessageCircle,
  Sun,
  Check,
  Sparkles,
  FileText,
} from 'lucide-react';
import { Logo } from '../components/ui/Logo';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { Button } from '../components/ui/Button';
import { Avatar } from '../components/ui/Avatar';
import { useAuth } from '../contexts/AuthContext';
import { isFirebaseConfigured } from '../config/firebase';

const FEATURES = [
  {
    icon: Layers,
    title: 'รูปแบบกระดาน 5 สไตล์',
    desc: 'ทั้งแมสนารี, คอลัมน์ (Kanban), กระดานวาดรูป (Whiteboard), ป้ายขั้นตอน และปฏิทิน สลับมุมมองได้ทันทีโดยไม่เสียเนื้อหา',
  },
  {
    icon: Zap,
    title: 'ซิงค์ข้อมูลเรียลไทม์',
    desc: 'โพสต์ พิกัดบนกระดาน การตอบกลับ และความคิดเห็นอัปเดตแบบทันทีสำหรับผู้ร่วมงานทุกคน',
  },
  {
    icon: Users,
    title: 'กำหนดสิทธิ์การเข้าถึง',
    desc: 'เชิญผู้ร่วมงานในฐานะเจ้าของ (Owner) ผู้แก้ไข (Editor) หรือผู้ดู (Viewer) พร้อมแชร์ผ่านลิงก์ส่วนตัวหรือสาธารณะ',
  },
  {
    icon: MessageSquareHeart,
    title: 'รองรับสื่อหลากประเภท',
    desc: 'ข้อความ กระดาษโน้ตสี รูปภาพ วิดีโอ ลิงก์พรีวิว และไฟล์แนบ ครบจบในพื้นที่ทำงานเดียว',
  },
  {
    icon: Shield,
    title: 'ความปลอดภัยมาตรฐาน',
    desc: 'ทำงานร่วมกับระบบความปลอดภัย Cloud Storage และ Firestore หรือทดลองใช้งานผ่าน Offline Mock ในตัว',
  },
  {
    icon: Sun,
    title: 'โหมดสว่างและโหมดมืด',
    desc: 'ดีไซน์ขาวดำสไตล์มินิมอล โมเดิร์นซอฟต์ UI สบายตา เหมาะแก่การโฟกัสทำงานอย่างต่อเนื่อง',
  },
];

const HERO_BULLETS = [
  'เริ่มต้นใช้งานได้ฟรี',
  'ทำงานร่วมกันแบบเรียลไทม์',
  'กำหนดบทบาทและสิทธิ์การแชร์',
  'รองรับโหมดสว่างและโหมดมืด',
];

const delayStyle = (ms: number): React.CSSProperties =>
  ({ '--delay': `${ms}ms` }) as React.CSSProperties;

/** Hook that reveals a below-the-fold section once it enters the viewport */
function useInView<T extends HTMLElement>(threshold = 0.14) {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold, rootMargin: '0px 0px -40px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);

  return { ref, visible };
}

export const LandingPage: React.FC = () => {
  const { profile, loginAsDemo } = useAuth();
  const navigate = useNavigate();

  const featuresView = useInView<HTMLElement>(0.12);
  const ctaView = useInView<HTMLElement>(0.18);

  const handleDemoAccess = () => {
    loginAsDemo();
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink overflow-x-hidden">
      {/* Navigation */}
      <header
        style={delayStyle(0)}
        className="sticky top-0 z-30 bg-surface/90 backdrop-blur-md reveal-down"
      >
        <div className="accent-line" />
        <div className="border-b border-line/60">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <Link to="/">
              <Logo size="md" />
            </Link>

            <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-muted">
              <a href="#features" className="hover:text-ink transition-colors">
                คุณสมบัติ
              </a>
              <a href="#showcase" className="hover:text-ink transition-colors">
                ตัวอย่างกระดาน
              </a>
              <Link to="/explore" className="hover:text-ink transition-colors">
                สำรวจกระดานสาธารณะ
              </Link>
            </nav>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <ThemeToggle />
              {profile ? (
                <Link to="/dashboard">
                  <Button size="sm" icon={<ArrowRight className="w-4 h-4" />}>
                    ไปที่แดชบอร์ด
                  </Button>
                </Link>
              ) : isFirebaseConfigured ? (
                <Link to="/auth">
                  <Button size="sm" icon={<ArrowRight className="w-4 h-4" />}>
                    เข้าสู่พื้นที่ทำงาน
                  </Button>
                </Link>
              ) : (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleDemoAccess}
                    icon={<Sparkles className="w-3.5 h-3.5" />}
                  >
                    โหมดทดลอง (Demo)
                  </Button>
                  <Link to="/auth?mode=login">
                    <Button variant="ghost" size="sm">
                      เข้าสู่ระบบ
                    </Button>
                  </Link>
                  <Link to="/auth?mode=register">
                    <Button size="sm">เริ่มต้นใช้งาน</Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-neutral-200/30 to-transparent dark:from-neutral-900/30 pointer-events-none" />
        <div className="absolute -top-32 -right-24 w-[520px] h-[520px] rounded-full bg-neutral-300/20 dark:bg-neutral-800/20 blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 relative grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <div style={delayStyle(90)} className="reveal-up">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full card-3d-static text-xs font-semibold text-muted">
                <span className="w-2 h-2 rounded-full bg-neutral-900 dark:bg-white" />
                ความคิดของคุณ พื้นที่ของคุณ
              </span>
            </div>

            <h1
              style={delayStyle(180)}
              className="mt-5 text-4xl sm:text-5xl lg:text-6xl font-display font-extrabold tracking-tight leading-[1.28] reveal-up"
            >
              รวบรวมทุกไอเดีย <span className="text-gradient">ไว้ในที่เดียว</span>
            </h1>

            <p
              style={delayStyle(280)}
              className="mt-5 text-base sm:text-lg text-muted max-w-xl leading-relaxed reveal-up"
            >
              TackiPad คือแพลตฟอร์มกระดานดิจิทัลสำหรับการทำงานร่วมกันแบบเรียลไทม์ ออกแบบมาสำหรับทีม นักออกแบบ และคนทำงาน จัดการความคิด วางแผนโปรเจกต์ และแลกเปลี่ยนความรู้ในพื้นที่ทำงานโทนขาวดำสไตล์มินิมอลที่เรียบหรู
            </p>

            <div
              style={delayStyle(380)}
              className="mt-8 flex flex-wrap items-center gap-3 reveal-up"
            >
              {isFirebaseConfigured ? (
                <Link to={profile ? '/dashboard' : '/auth'}>
                  <Button size="lg" icon={<ArrowRight className="w-4 h-4" />}>
                    {profile ? 'ไปที่แดชบอร์ด' : 'เข้าสู่พื้นที่ทำงาน'}
                  </Button>
                </Link>
              ) : (
                <>
                  <Button
                    size="lg"
                    onClick={handleDemoAccess}
                    icon={<Sparkles className="w-4 h-4" />}
                  >
                    เข้าใช้งานโหมดทดลอง (Demo Mode)
                  </Button>
                  <Link to={profile ? '/dashboard' : '/auth?mode=register'}>
                    <Button size="lg" variant="outline" icon={<ArrowRight className="w-4 h-4" />}>
                      สมัครใช้งาน
                    </Button>
                  </Link>
                </>
              )}
              <Link to="/explore">
                <Button size="lg" variant="ghost" icon={<Compass className="w-4 h-4" />}>
                  สำรวจกระดาน
                </Button>
              </Link>
            </div>

            <ul className="mt-8 grid sm:grid-cols-2 gap-2.5 text-sm text-muted">
              {HERO_BULLETS.map((t, idx) => (
                <li
                  key={t}
                  style={delayStyle(480 + idx * 75)}
                  className="flex items-center gap-2 reveal-up"
                >
                  <span className="w-5 h-5 rounded-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>

          {/* Board preview — frame enters first, then each card pops onto the board one by one */}
          <div id="showcase" className="relative">
            <div
              style={delayStyle(260)}
              className="rounded-3xl surface-3d overflow-hidden reveal-card"
            >
              <div className="accent-line" />
              <div
                style={delayStyle(420)}
                className="px-5 py-3.5 border-b border-line/60 flex items-center justify-between reveal-up"
              >
                <div className="flex items-center gap-3">
                  <Avatar name="วางแผนผลิตภัณฑ์ Q3" story size="md" />
                  <div>
                    <p className="text-sm font-display font-bold">วางแผนโครงสร้างผลิตภัณฑ์ Q3</p>
                    <p className="text-[11px] text-muted">พื้นที่ทำงานสด • สมาชิก 4 คน</p>
                  </div>
                </div>
                <div className="flex -space-x-2">
                  <Avatar name="กานต์ ชัยเจริญ" size="sm" />
                  <Avatar name="พลอย มงคล" size="sm" />
                  <Avatar name="สมศักดิ์ สุขใจ" size="sm" />
                </div>
              </div>

              <div className="p-5 bg-dot-grid space-y-4">
                {/* Post 1 */}
                <div style={delayStyle(540)} className="reveal-card">
                  <div className="rounded-2xl card-3d-static p-4 space-y-2">
                    <div className="flex items-center gap-2">
                      <Avatar name="กานต์ ชัยเจริญ" story size="xs" />
                      <span className="text-xs font-semibold">กานต์ ชัยเจริญ</span>
                      <span className="text-[10px] text-muted">เมื่อสักครู่</span>
                    </div>
                    <h4 className="font-display font-bold text-sm">
                      ทิศทางการออกแบบ Monochrome & Soft UI
                    </h4>
                    <p className="text-xs text-muted leading-relaxed">
                      เน้นพื้นผิวคอนทราสต์ที่สะอาดตา เมตาฟอร์ของสมุดกระดาษโน้ตที่ลอกมุมได้ และการจัดวางตัวอักษรที่ตัดสิ่งรบกวนสายตาออกทั้งหมด
                    </p>
                    <div className="flex items-center gap-4 pt-1 text-xs text-muted">
                      <span className="inline-flex items-center gap-1 font-medium text-ink">
                        <Heart className="w-3.5 h-3.5 fill-current" /> 18
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle className="w-3.5 h-3.5" /> 4
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {/* Post 2 */}
                  <div style={delayStyle(680)} className="reveal-card">
                    <div className="rounded-2xl overflow-hidden card-3d-static h-full">
                      <div className="h-24 bg-gradient-to-br from-neutral-900 to-neutral-700 flex items-center justify-center">
                        <FileText className="w-8 h-8 text-white/90" />
                      </div>
                      <div className="p-3">
                        <p className="text-xs font-display font-bold">คู่มือแนวทางการออกแบบ</p>
                        <p className="text-[11px] text-muted mt-0.5">8 โน้ต • อัปเดตวันนี้</p>
                      </div>
                    </div>
                  </div>

                  {/* Post 3 */}
                  <div style={delayStyle(810)} className="reveal-card">
                    <div className="rounded-2xl card-3d-static p-3 h-full flex flex-col justify-between">
                      <div>
                        <span className="text-[11px] font-semibold text-muted">
                          กระดาษโน้ตด่วน
                        </span>
                        <p className="text-xs font-display font-bold mt-1">
                          ทบทวนเป้าหมายสปรินต์ร่วมกับทีม
                        </p>
                      </div>
                      <div className="flex items-center gap-1 pt-2 text-[11px] text-muted">
                        <Check className="w-3.5 h-3.5" /> ความสำคัญอันดับ 1
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features (scroll-triggered staggered reveal) */}
      <section
        id="features"
        ref={featuresView.ref}
        className="py-16 sm:py-24 border-t border-line/60 bg-surface/40"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <p
              style={delayStyle(0)}
              className={`text-xs font-bold uppercase tracking-widest text-muted inline-block scroll-reveal ${
                featuresView.visible ? 'is-visible' : ''
              }`}
            >
              ฟังก์ชันเด่น
            </p>
            <h2
              style={delayStyle(80)}
              className={`mt-2 text-3xl font-display font-extrabold scroll-reveal ${
                featuresView.visible ? 'is-visible' : ''
              }`}
            >
              ทุกสิ่งที่คุณต้องการเพื่อการทำงานอย่างเป็นภาพ
            </h2>
            <p
              style={delayStyle(160)}
              className={`text-muted mt-2 scroll-reveal ${
                featuresView.visible ? 'is-visible' : ''
              }`}
            >
              เครื่องมือที่พัฒนาขึ้นเพื่อการทำงานร่วมกันที่เป็นระบบ โปร่งใส และมีประสิทธิภาพ
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((f, idx) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  style={delayStyle(200 + idx * 80)}
                  className={`scroll-reveal ${featuresView.visible ? 'is-visible' : ''}`}
                >
                  <div className="group p-6 rounded-2xl card-3d h-full">
                    <div className="w-11 h-11 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center mb-4 shadow-soft">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-display font-bold text-base">{f.title}</h3>
                    <p className="text-sm text-muted mt-1.5 leading-relaxed">{f.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA band (scroll-triggered staggered reveal) */}
      <section ref={ctaView.ref} className="px-4 sm:px-6 lg:px-8 py-16">
        <div
          style={delayStyle(0)}
          className={`max-w-5xl mx-auto scroll-reveal ${ctaView.visible ? 'is-visible' : ''}`}
        >
          <div className="rounded-3xl surface-3d p-8 sm:p-12 text-center">
            <h2
              style={delayStyle(100)}
              className={`text-2xl sm:text-3xl font-display font-extrabold scroll-reveal ${
                ctaView.visible ? 'is-visible' : ''
              }`}
            >
              พร้อมที่จะสร้างกระดานแรกของคุณแล้วหรือยัง?
            </h2>
            <p
              style={delayStyle(180)}
              className={`text-muted mt-2 scroll-reveal ${
                ctaView.visible ? 'is-visible' : ''
              }`}
            >
              เริ่มต้นจากแม่แบบสำเร็จรูปหรือสร้างจากกระดานเปล่าได้ในไม่กี่วินาที
            </p>
            <div
              style={delayStyle(260)}
              className={`mt-6 flex flex-wrap justify-center gap-3 scroll-reveal ${
                ctaView.visible ? 'is-visible' : ''
              }`}
            >
              {isFirebaseConfigured ? (
                <Link to={profile ? '/dashboard' : '/auth'}>
                  <Button size="lg" icon={<ArrowRight className="w-4 h-4" />}>
                    {profile ? 'ไปที่แดชบอร์ด' : 'เข้าสู่พื้นที่ทำงาน'}
                  </Button>
                </Link>
              ) : (
                <>
                  <Button size="lg" onClick={handleDemoAccess} icon={<Sparkles className="w-4 h-4" />}>
                    ทดลองใช้งานทันที (Demo Mode)
                  </Button>
                  <Link to={profile ? '/dashboard' : '/auth?mode=register'}>
                    <Button size="lg" variant="outline">
                      สร้างพื้นที่ทำงานของคุณ
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-line/60 bg-surface/50 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <Logo size="sm" showTagline />
          <p className="text-xs text-muted">
            © {new Date().getFullYear()} TackiPad. สงวนลิขสิทธิ์ทั้งหมด
          </p>
        </div>
      </footer>
    </div>
  );
};
