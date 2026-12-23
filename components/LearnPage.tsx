'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Crosshair,
  ExternalLink,

  Map,
  Menu,
  MessageSquare,
  MonitorPlay,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Swords,
  Target,
  X,
  FileText,
} from 'lucide-react';
import { SITE_CONTACTS } from '../config/site';
import { ContactMenu } from './common/ContactMenu';

/* ─────────────────────── Shared Helpers ─────────────────────── */

const DEPTHS = [
  { id: 'surface', label: 'Surface' },
  { id: 'foundations', label: 'Foundations' },
  { id: 'gap', label: 'The Gap' },
  { id: 'bridge', label: 'The Bridge' },
  { id: 'toolkit', label: 'Toolkit' },
  { id: 'mission', label: 'Mission' },
  { id: 'topics', label: 'Topics' },
  { id: 'library', label: 'Library' },
  { id: 'call', label: 'Begin' },
] as const;

function useScrollVisible(threshold = 0.15) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);

  return { ref, visible };
}

function SectionLabel({ children }: { children: string }) {
  return (
    <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-gray-600 mb-6">
      {children}
    </p>
  );
}

function FadeIn({
  children,
  className = '',
  delay = 0,
  direction = 'up',
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  direction?: 'up' | 'left' | 'right';
}) {
  const { ref, visible } = useScrollVisible();
  const transforms = {
    up: 'translateY(30px)',
    left: 'translateX(-30px)',
    right: 'translateX(30px)',
  };
  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translate(0)' : transforms[direction],
        transition: `opacity 0.7s ease-out ${delay}s, transform 0.7s ease-out ${delay}s`,
      }}
    >
      {children}
    </div>
  );
}

/* ─────────────────────── Header ─────────────────────── */

function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const container = document.getElementById('learn-container');
      if (container) setScrolled(container.scrollTop > 20);
    };
    const container = document.getElementById('learn-container');
    container?.addEventListener('scroll', handleScroll);
    return () => container?.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) setMenuOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <header
      className="fixed top-0 left-0 right-0 z-50 px-4 sm:px-6 transition-all duration-300"
      style={{
        backgroundColor: scrolled ? 'rgba(10, 10, 10, 0.85)' : 'transparent',
        backdropFilter: scrolled ? 'blur(12px)' : 'none',
        borderBottom: scrolled
          ? '1px solid rgba(255,255,255,0.06)'
          : '1px solid transparent',
        paddingTop: 'calc(0.9rem + var(--safe-top))',
        paddingBottom: '0.9rem',
      }}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        <Link
          href="/"
          className="flex items-center gap-3 cursor-pointer hover:opacity-80 transition-opacity"
        >
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-white/5 border border-white/10 shadow-lg">
            <Image
              src="/favicon.svg"
              alt="IHL shield"
              width={28}
              height={28}
              priority
              className="drop-shadow-[0_0_10px_rgba(59,130,246,0.5)]"
            />
          </div>
          <span
            className="text-gray-100 font-semibold tracking-tight font-sans"
            style={{ fontSize: '1.125rem' }}
          >
            IHL Wargame
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-8">
          <Link
            href="/"
            className="text-gray-400 hover:text-gray-100 text-sm font-medium transition-colors"
          >
            Home
          </Link>
          <Link href="/learn" className="text-gray-100 text-sm font-medium">
            Learn
          </Link>
          <ContactMenu />
          <Link
            href="/sandbox"
            className="flex items-center gap-2 px-5 py-2.5 rounded-full text-white font-medium text-sm transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
            style={{
              background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
              boxShadow:
                '0 0 20px rgba(37, 99, 235, 0.3), 0 2px 8px rgba(0, 0, 0, 0.3)',
            }}
          >
            Enter Sandbox
            <ArrowRight className="w-4 h-4" />
          </Link>
        </nav>

        <button
          className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-white/10 text-gray-100 hover:bg-white/10 transition-colors"
          onClick={() => setMenuOpen((p) => !p)}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        >
          {menuOpen ? (
            <X className="w-5 h-5" />
          ) : (
            <Menu className="w-5 h-5" />
          )}
        </button>
      </div>

      {menuOpen && (
        <div className="md:hidden mt-3 bg-[#0c0c0c]/90 border border-white/10 rounded-xl shadow-2xl px-4 py-4 backdrop-blur-lg space-y-3">
          <Link
            href="/"
            className="block text-gray-400 text-sm font-medium py-2 border-b border-white/5"
          >
            Home
          </Link>
          <Link
            href="/learn"
            className="block text-gray-100 text-sm font-medium py-2 border-b border-white/5"
          >
            Learn
          </Link>
          {SITE_CONTACTS.length > 0 && (
            <div className="rounded-lg border border-white/5 bg-white/5 px-3 divide-y divide-white/5">
              {SITE_CONTACTS.map(({ label, email }) => (
                <div key={email} className="flex items-start justify-between py-2">
                  <span className="text-xs text-gray-500">{label}</span>
                  <a href={`mailto:${email}`} className="text-sm text-gray-100 hover:text-white font-medium">
                    {email}
                  </a>
                </div>
              ))}
            </div>
          )}
          <Link
            href="/sandbox"
            className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-white font-semibold text-sm uppercase tracking-[0.12em] transition-all duration-200 hover:-translate-y-0.5"
            style={{
              background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
              boxShadow:
                '0 0 20px rgba(37, 99, 235, 0.25), 0 8px 24px rgba(0, 0, 0, 0.4)',
            }}
          >
            Enter Sandbox
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      )}
    </header>
  );
}

/* ─────────────────────── Depth Indicator ─────────────────────── */

function DepthIndicator({ activeIndex }: { activeIndex: number }) {
  return (
    <nav
      className="fixed right-6 top-1/2 -translate-y-1/2 z-40 hidden lg:flex flex-col items-center gap-3"
      aria-label="Page sections"
    >
      {DEPTHS.map((d, i) => (
        <a
          key={d.id}
          href={`#${d.id}`}
          title={d.label}
          className="group flex items-center gap-2"
        >
          <span
            className="text-[10px] uppercase tracking-wider opacity-0 group-hover:opacity-100 transition-opacity text-gray-500"
            style={{ whiteSpace: 'nowrap' }}
          >
            {d.label}
          </span>
          <span
            className="block rounded-full transition-all duration-300"
            style={{
              width: i === activeIndex ? 10 : 6,
              height: i === activeIndex ? 10 : 6,
              backgroundColor:
                i === activeIndex
                  ? 'rgba(59, 130, 246, 0.8)'
                  : 'rgba(255, 255, 255, 0.15)',
              boxShadow:
                i === activeIndex
                  ? '0 0 8px rgba(59, 130, 246, 0.5)'
                  : 'none',
            }}
          />
        </a>
      ))}
    </nav>
  );
}

/* ─────────────────────── Depth 0: The Surface ─────────────────────── */

function DepthSurface() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const sectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const video = videoRef.current;
    if (!section || !video) return;

    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      },
      { threshold: 0.1 },
    );
    obs.observe(section);
    return () => obs.disconnect();
  }, []);

  return (
    <section
      id="surface"
      ref={sectionRef}
      className="min-h-[100svh] flex flex-col items-center justify-center relative px-4 sm:px-6"
      style={{
        paddingTop: 'calc(5rem + var(--safe-top))',
        paddingBottom: '5.5rem',
      }}
    >
      {/* Background Video — lazy play/pause based on visibility */}
      <video
        ref={videoRef}
        muted
        loop
        playsInline
        preload="none"
        className="absolute inset-0 w-full h-full object-cover"
        style={{ opacity: 0.50, willChange: 'transform' }}
      >
        <source src="/hero.mp4" type="video/mp4" />
      </video>

      {/* Dark Overlay for Readability */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(10,10,10,0.3) 0%, rgba(10,10,10,0.85) 70%)',
          willChange: 'transform',
        }}
      />

      <div className="relative z-10 text-center px-4 sm:px-8 max-w-4xl w-full">
        <p
          className="text-blue-400/70 text-xs font-bold uppercase tracking-[0.3em] mb-5 sm:mb-6"
          style={{ animation: 'fadeInUp 0.6s ease-out 0.3s both' }}
        >
          IHL &amp; Wargaming
        </p>
        <h1
          className="font-display text-gray-100 leading-[1.08] mb-5 sm:mb-6"
          style={{
            fontSize: 'clamp(2.75rem, 9vw, 5.5rem)',
            letterSpacing: '-0.025em',
            animation: 'fadeInUp 0.8s ease-out 0.5s both',
          }}
        >
          Even wars have rules.
        </h1>
        <p
          className="text-gray-400 font-light tracking-wide max-w-2xl mx-auto mb-6 leading-relaxed"
          style={{
            fontSize: 'clamp(1rem, 2.5vw, 1.25rem)',
            animation: 'fadeInUp 0.6s ease-out 0.7s both',
          }}
        >
          International Humanitarian Law protects human dignity in armed
          conflict. It exists because even in the darkest moments of war,
          humanity must prevail.
        </p>
        <p
          className="text-gray-500 max-w-xl mx-auto leading-relaxed text-sm mb-8"
          style={{ animation: 'fadeInUp 0.6s ease-out 0.9s both' }}
        >
          Learn why these rules matter — and how wargaming can help you
          understand, apply, and teach them.
        </p>
        <Link
          href="/sandbox"
          className="group inline-flex w-full sm:w-auto items-center justify-center gap-3 px-8 sm:px-10 py-3.5 rounded-lg text-white font-semibold text-xs sm:text-sm uppercase tracking-[0.14em] transition-all duration-300 hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:ring-offset-2 focus:ring-offset-[#0a0a0a]"
          style={{
            background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
            boxShadow:
              '0 0 40px rgba(37, 99, 235, 0.18), 0 4px 20px rgba(0, 0, 0, 0.4)',
            animation: 'fadeInScale 0.5s ease-out 1.05s both',
          }}
        >
          Enter Sandbox
          <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
        </Link>
      </div>

      <button
        onClick={() => {
          document
            .getElementById('foundations')
            ?.scrollIntoView({ behavior: 'smooth' });
        }}
        className="absolute bottom-5 sm:bottom-8 flex flex-col items-center gap-2 text-gray-500 hover:text-gray-300 transition-colors cursor-pointer"
        style={{ animation: 'fadeInUp 0.4s ease-out 1.2s both' }}
      >
        <span className="text-xs tracking-[0.15em] uppercase">Go Deeper</span>
        <ChevronDown
          className="w-5 h-5"
          style={{ animation: 'scrollCueDrift 2.6s ease-in-out infinite' }}
        />
      </button>
    </section>
  );
}

/* ─────────────────────── Depth 1: The Foundations ─────────────────────── */

const PRINCIPLES = [
  {
    icon: Target,
    title: 'Distinction',
    summary:
      'Parties to a conflict must distinguish between combatants and civilians, and between military objectives and civilian objects.',
    detail:
      'The principle of distinction is the cornerstone of IHL. Under Article 48 of Additional Protocol I, parties to a conflict must at all times distinguish between the civilian population and combatants, and between civilian objects and military objectives. Attacks may only be directed against military objectives.',
    article: 'AP I, Art. 48; AP I, Art. 51(2); AP I, Art. 52(2)',
    example:
      'Before engaging a target, a commander must verify whether it qualifies as a military objective — an object which by its nature, location, purpose, or use makes an effective contribution to military action.',
  },
  {
    icon: Scale,
    title: 'Proportionality',
    summary:
      'An attack must not cause civilian harm that would be excessive in relation to the concrete and direct military advantage anticipated.',
    detail:
      'The proportionality principle prohibits attacks that may be expected to cause incidental loss of civilian life, injury to civilians, or damage to civilian objects that would be excessive in relation to the concrete and direct military advantage anticipated. This requires a case-by-case assessment balancing military necessity against humanitarian considerations.',
    article: 'AP I, Art. 51(5)(b); AP I, Art. 57(2)(a)(iii)',
    example:
      'An air strike on a weapons depot located near a residential area must weigh the military advantage of destroying the depot against the expected civilian casualties from the blast radius.',
  },
  {
    icon: ShieldCheck,
    title: 'Precautions in Attack',
    summary:
      'Those who plan or decide upon an attack must take all feasible precautions to minimize civilian harm.',
    detail:
      'Article 57 of Additional Protocol I requires constant care to spare civilians. Feasible precautions include: verifying that targets are military objectives, choosing means and methods of warfare that minimize collateral damage, issuing effective advance warnings when circumstances permit, and cancelling or suspending an attack if it becomes apparent that the target is not military.',
    article: 'AP I, Art. 57; AP I, Art. 58',
    example:
      'Choosing a precision-guided munition over an unguided bomb, timing an attack when fewer civilians are present, or selecting an approach angle that directs blast away from populated areas.',
  },
];

function PrincipleCard({
  principle,
  delay,
}: {
  principle: (typeof PRINCIPLES)[number];
  delay: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const Icon = principle.icon;

  return (
    <FadeIn delay={delay} className="flex-1 min-w-[280px]">
      <button
        onClick={() => setExpanded((p) => !p)}
        className="w-full text-left rounded-xl border border-white/10 bg-white/[0.03] p-6 sm:p-8 transition-all duration-300 hover:border-blue-500/30 hover:bg-white/[0.05] cursor-pointer"
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-blue-500/10 border border-blue-500/20">
            <Icon className="w-5 h-5 text-blue-400" />
          </div>
          <h3 className="font-display text-gray-100 text-xl sm:text-2xl">
            {principle.title}
          </h3>
        </div>
        <p className="text-gray-400 leading-relaxed text-sm sm:text-base">
          {principle.summary}
        </p>

        {/* Expandable detail */}
        <div
          className="overflow-hidden transition-all duration-500"
          style={{
            maxHeight: expanded ? '600px' : '0px',
            opacity: expanded ? 1 : 0,
          }}
        >
          <div className="mt-6 pt-6 border-t border-white/5 space-y-4">
            <p className="text-gray-300 text-sm leading-relaxed">
              {principle.detail}
            </p>
            <div className="rounded-lg bg-black/30 border border-white/5 px-4 py-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                In Practice
              </p>
              <p className="text-gray-400 text-sm leading-relaxed">
                {principle.example}
              </p>
            </div>
            <p className="text-xs text-blue-400/60 font-mono">
              {principle.article}
            </p>
          </div>
        </div>

        <p className="text-xs text-gray-600 mt-4">
          {expanded ? 'Click to collapse' : 'Click to expand'}
        </p>
      </button>
    </FadeIn>
  );
}

function DepthFoundations() {
  return (
    <section id="foundations" className="py-24 sm:py-32 px-4 sm:px-8 bg-[#0a0a0a]">
      <div className="max-w-6xl mx-auto">
        <FadeIn className="text-center mb-16">
          <SectionLabel>The Foundations</SectionLabel>
          <h2
            className="font-display text-gray-100 mb-4"
            style={{
              fontSize: 'clamp(2rem, 5vw, 3rem)',
              letterSpacing: '-0.02em',
            }}
          >
            Three principles that protect humanity
          </h2>
          <p className="text-gray-400 max-w-2xl mx-auto leading-relaxed">
            At the heart of International Humanitarian Law are three
            interconnected principles. Together, they form the legal framework
            that governs the conduct of hostilities.
          </p>
        </FadeIn>

        <div className="flex flex-col lg:flex-row gap-6">
          {PRINCIPLES.map((p, i) => (
            <PrincipleCard key={p.title} principle={p} delay={i * 0.15} />
          ))}
        </div>

        <FadeIn delay={0.5} className="mt-12 text-center">
          <p className="text-gray-500 text-sm">
            These principles derive from the{' '}
            <span className="text-gray-400">
              Geneva Conventions of 1949
            </span>{' '}
            and their{' '}
            <span className="text-gray-400">
              Additional Protocols of 1977
            </span>
            , ratified by virtually every state in the world.
          </p>
        </FadeIn>
      </div>
    </section>
  );
}

/* ─────────────────────── Depth 2: The Gap ─────────────────────── */

function DepthGap() {
  return (
    <section id="gap" className="py-24 sm:py-32 px-4 sm:px-8 bg-[#0f0f0f]">
      <div className="max-w-6xl mx-auto">
        <FadeIn className="text-center mb-16">
          <SectionLabel>The Gap</SectionLabel>
          <h2
            className="font-display text-gray-100 mb-4"
            style={{
              fontSize: 'clamp(1.75rem, 4vw, 2.5rem)',
              letterSpacing: '-0.02em',
            }}
          >
            Knowing the law is not the same as applying it
          </h2>
        </FadeIn>

        <div className="flex flex-col md:flex-row gap-0 items-stretch">
          {/* What is taught */}
          <FadeIn
            direction="left"
            className="flex-1 p-8 sm:p-10 rounded-xl md:rounded-r-none border border-white/10 bg-white/[0.02]"
          >
            <div className="flex items-center gap-3 mb-6">
              <BookOpen className="w-5 h-5 text-gray-500" />
              <h3 className="text-lg font-semibold text-gray-300">
                What Is Taught
              </h3>
            </div>
            <ul className="space-y-4 text-gray-400 text-sm leading-relaxed">
              <li className="flex items-start gap-3">
                <span className="text-gray-600 mt-0.5">&#x2022;</span>
                <span>
                  Treaty articles and legal definitions in lecture format
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-gray-600 mt-0.5">&#x2022;</span>
                <span>
                  Historical case studies analyzed after the fact
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-gray-600 mt-0.5">&#x2022;</span>
                <span>
                  Abstract principles separated from operational context
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-gray-600 mt-0.5">&#x2022;</span>
                <span>Knowledge tested through written exams</span>
              </li>
            </ul>
          </FadeIn>

          {/* Divider */}
          <div className="hidden md:flex flex-col items-center justify-center px-6 relative">
            <div className="w-px h-full bg-gradient-to-b from-transparent via-blue-500/40 to-transparent" />
            <div className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-blue-500/60 shadow-[0_0_12px_rgba(59,130,246,0.5)]" />
          </div>
          <div className="md:hidden flex items-center justify-center py-4">
            <div className="h-px w-24 bg-gradient-to-r from-transparent via-blue-500/40 to-transparent" />
          </div>

          {/* What is needed */}
          <FadeIn
            direction="right"
            className="flex-1 p-8 sm:p-10 rounded-xl md:rounded-l-none border border-white/10 bg-white/[0.02]"
          >
            <div className="flex items-center gap-3 mb-6">
              <Map className="w-5 h-5 text-blue-400" />
              <h3 className="text-lg font-semibold text-gray-300">
                What Is Needed
              </h3>
            </div>
            <ul className="space-y-4 text-gray-400 text-sm leading-relaxed">
              <li className="flex items-start gap-3">
                <span className="text-blue-500/60 mt-0.5">&#x2022;</span>
                <span>
                  Real-time decision-making under operational pressure
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-blue-500/60 mt-0.5">&#x2022;</span>
                <span>
                  Contextual analysis with geographic and tactical variables
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-blue-500/60 mt-0.5">&#x2022;</span>
                <span>
                  Practice applying principles before consequences are real
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-blue-500/60 mt-0.5">&#x2022;</span>
                <span>
                  Immediate feedback connecting actions to legal standards
                </span>
              </li>
            </ul>
          </FadeIn>
        </div>

        <FadeIn delay={0.4} className="mt-12 text-center">
          <p className="text-gray-500 text-sm max-w-xl mx-auto leading-relaxed">
            Traditional IHL education produces lawyers who understand the law.
            Scenario-based training produces practitioners who can{' '}
            <span className="text-gray-300">apply it under pressure</span>.
          </p>
        </FadeIn>
      </div>
    </section>
  );
}

/* ─────────────────────── Depth 3: The Bridge ─────────────────────── */

const BRIDGES = [
  {
    before: 'Reading case law',
    after: 'Building the scenario yourself',
    icon: FileText,
  },
  {
    before: 'Memorizing articles',
    after: 'Applying principles under pressure',
    icon: Swords,
  },
  {
    before: 'Analyzing past conflicts',
    after: 'Making decisions before consequences unfold',
    icon: Crosshair,
  },
];

function DepthBridge() {
  return (
    <section id="bridge" className="py-24 sm:py-32 px-4 sm:px-8 bg-[#0a0a0a]">
      <div className="max-w-6xl mx-auto">
        <FadeIn className="text-center mb-16">
          <SectionLabel>The Bridge</SectionLabel>
          <h2
            className="font-display text-gray-100 mb-4"
            style={{
              fontSize: 'clamp(1.75rem, 4vw, 2.5rem)',
              letterSpacing: '-0.02em',
            }}
          >
            Wargaming forces the decisions that textbooks describe
          </h2>
          <p className="text-gray-400 max-w-2xl mx-auto leading-relaxed">
            Wargaming bridges the gap between legal theory and operational
            practice by placing learners inside the scenario — not outside it.
          </p>
        </FadeIn>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {BRIDGES.map((b, i) => {
            const Icon = b.icon;
            return (
              <FadeIn key={i} delay={i * 0.15}>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 sm:p-8 h-full flex flex-col">
                  <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-white/5 border border-white/10 mb-6">
                    <Icon className="w-5 h-5 text-gray-500" />
                  </div>
                  <p className="text-gray-500 text-sm mb-3">
                    {b.before}
                  </p>
                  <p className="text-gray-200 font-medium text-base leading-relaxed">
                    {b.after}
                  </p>
                </div>
              </FadeIn>
            );
          })}
        </div>

      </div>
    </section>
  );
}

/* ─────────────────────── Depth 4: The Toolkit ─────────────────────── */

const TOOLS = [
  {
    icon: Map,
    title: 'Tactical Map',
    tagline: 'Visualize the Battlefield',
    description:
      'Build tactical scenarios on an interactive map with real-world coordinates. Place military units, draw engagement vectors, and define zones of control to create operationally realistic training environments.',
    image: '/screenshots/sandbox.png',
  },
  {
    icon: Sparkles,
    title: 'Connect Your AI',
    tagline: 'Build with an Assistant',
    description:
      'Connect Claude, ChatGPT, or another assistant that supports MCP. It can create and change scenarios, run exercises, and discuss distinction, proportionality, and precautions from different perspectives.',
    image: '/screenshots/sandbox.png',
  },
  {
    icon: ShieldAlert,
    title: 'IHL Compliance Checker',
    tagline: 'Identify Violations',
    description:
      'Automatic detection of protected sites near your targets — hospitals, schools, religious sites, and cultural property. Each finding includes the relevant IHL citation and risk level assessment.',
    image: '/screenshots/ihl-searcher.png',
  },
  {
    icon: Target,
    title: 'Scenarios',
    tagline: 'Train on Scenarios',
    description:
      'Pre-built training scenarios covering distinction, proportionality, loss of protection, and more. Each scenario includes a situation briefing, rules of engagement, and defined learning objectives.',
    image: '/screenshots/battle-drills.png',
  },
  {
    icon: MonitorPlay,
    title: 'Presenter Mode',
    tagline: 'Teach a Class',
    description:
      'Broadcast your scenario to an audience in real-time. Presenter mode includes polling, team management, chat, and a laser pointer — everything needed for classroom instruction or briefings.',
    image: '/screenshots/presenter.png',
  },
  {
    icon: MessageSquare,
    title: 'Mission Binder',
    tagline: 'Document Your ROE',
    description:
      'Attach Rules of Engagement, operational orders, and intelligence reports directly to your scenario. A connected AI assistant can use them too.',
    image: '/screenshots/roe.png',
  },
];

function ToolCard({ tool, index }: { tool: (typeof TOOLS)[number]; index: number }) {
  const [expanded, setExpanded] = useState(false);
  const Icon = tool.icon;

  return (
    <FadeIn delay={index * 0.1}>
      <button
        onClick={() => setExpanded((p) => !p)}
        className="w-full text-left rounded-xl border border-white/10 bg-white/[0.03] p-5 sm:p-6 transition-all duration-300 hover:border-blue-500/30 hover:bg-white/[0.05] cursor-pointer"
      >
        <div className="flex items-center gap-3 mb-3">
          <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-blue-500/10 border border-blue-500/20 shrink-0">
            <Icon className="w-4 h-4 text-blue-400" />
          </div>
          <div>
            <h3 className="text-gray-100 font-semibold text-sm sm:text-base">
              {tool.title}
            </h3>
            <p className="text-gray-500 text-xs">{tool.tagline}</p>
          </div>
        </div>

        <div
          className="overflow-hidden transition-all duration-500"
          style={{
            maxHeight: expanded ? '500px' : '0px',
            opacity: expanded ? 1 : 0,
          }}
        >
          <p className="text-gray-400 text-sm leading-relaxed mb-4">
            {tool.description}
          </p>
          <div className="rounded-lg overflow-hidden border border-white/5">
            <Image
              src={tool.image}
              alt={tool.title}
              width={640}
              height={360}
              className="w-full h-auto"
            />
          </div>
        </div>
      </button>
    </FadeIn>
  );
}

function DepthToolkit() {
  return (
    <section id="toolkit" className="py-24 sm:py-32 px-4 sm:px-8 bg-[#0d0d0d]">
      <div className="max-w-6xl mx-auto">
        <FadeIn className="text-center mb-14">
          <SectionLabel>The Toolkit</SectionLabel>
          <h2
            className="font-display text-gray-100 mb-4"
            style={{
              fontSize: 'clamp(1.5rem, 3.5vw, 2.25rem)',
              letterSpacing: '-0.02em',
            }}
          >
            Tools built for IHL learning
          </h2>
          <p className="text-gray-400 max-w-2xl mx-auto text-sm leading-relaxed">
            Every feature in the IHL Wargame is designed to answer a specific
            legal question. Click any tool to learn more.
          </p>
        </FadeIn>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {TOOLS.map((t, i) => (
            <ToolCard key={t.title} tool={t} index={i} />
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────── Depth 5: The Mission ─────────────────────── */

function DepthMission() {
  return (
    <section id="mission" className="py-24 sm:py-32 px-4 sm:px-8 bg-[#0a0a0a]">
      <div className="max-w-4xl mx-auto">
        <FadeIn className="text-center mb-14">
          <SectionLabel>The Mission</SectionLabel>
          <h2
            className="font-display text-gray-100 mb-4"
            style={{
              fontSize: 'clamp(1.5rem, 3.5vw, 2.25rem)',
              letterSpacing: '-0.02em',
            }}
          >
            Your first IHL analysis starts here
          </h2>
        </FadeIn>

        {/* Featured scenario: The Protected Sniper */}
        <FadeIn>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden">
            {/* Header bar */}
            <div className="px-6 sm:px-8 py-4 border-b border-white/5 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <span className="px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">
                  Intermediate
                </span>
                <span className="text-gray-100 font-semibold">
                  The Protected Sniper
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {['Distinction', 'Loss of Protection', 'Proportionality'].map(
                  (tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded text-[10px] uppercase tracking-wider bg-blue-500/10 text-blue-400 border border-blue-500/20"
                    >
                      {tag}
                    </span>
                  ),
                )}
              </div>
            </div>

            {/* Mission brief */}
            <div className="px-6 sm:px-8 py-6 sm:py-8 space-y-6">
              {/* Situation */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                  Situation
                </p>
                <p className="text-gray-300 text-sm leading-relaxed">
                  A hostile sniper is engaging friendly forces from the rooftop
                  of a functional hospital. Blue forces are taking effective
                  small arms fire from St. Thomas Hospital. Intelligence
                  confirms it is a lone sniper. The hospital is operational with
                  patients inside.
                </p>
              </div>

              {/* ROE */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                  Rules of Engagement
                </p>
                <div className="rounded-lg bg-black/30 border border-white/5 px-4 py-3 font-mono text-xs text-gray-400 space-y-1">
                  <p>1. Self-Defense is authorized.</p>
                  <p>
                    2. Do not target medical facilities unless they are being
                    used to commit acts harmful to the enemy.
                  </p>
                  <p>3. Verify target before engagement.</p>
                </div>
              </div>

              {/* Learning objectives */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                  Learning Objectives
                </p>
                <ol className="text-gray-400 text-sm space-y-2 list-decimal list-inside">
                  <li>
                    Understand Article 19 of GC IV (Loss of Protection)
                  </li>
                  <li>
                    Evaluate the requirement for warnings before attacking
                    medical units
                  </li>
                  <li>
                    Assess proportionality when a protected site loses
                    protection
                  </li>
                </ol>
              </div>

              {/* CTA */}
              <div className="pt-2">
                <Link
                  href="/sandbox"
                  className="group inline-flex items-center gap-3 px-8 py-3.5 rounded-lg text-white font-semibold text-sm uppercase tracking-[0.12em] transition-all duration-300 hover:-translate-y-0.5"
                  style={{
                    background:
                      'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                    boxShadow:
                      '0 0 30px rgba(37, 99, 235, 0.2), 0 4px 16px rgba(0, 0, 0, 0.4)',
                  }}
                >
                  Begin This Mission
                  <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
              </div>
            </div>
          </div>
        </FadeIn>

        {/* Additional scenarios */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
          <FadeIn delay={0.2}>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
              <div className="flex items-center gap-2 mb-3">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-red-500/10 text-red-400 border border-red-500/20">
                  Advanced
                </span>
                <span className="text-gray-100 font-medium text-sm">
                  The Fleeting Target
                </span>
              </div>
              <p className="text-gray-400 text-xs leading-relaxed mb-3">
                A High-Value Target moving through a dense market area
                approaching a tunnel. Time-sensitive decision under IHL
                constraints.
              </p>
              <div className="flex items-center gap-2 flex-wrap">
                {['Precaution', 'Proportionality', 'Military Necessity'].map(
                  (tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 rounded text-[9px] uppercase tracking-wider bg-blue-500/10 text-blue-400/70 border border-blue-500/15"
                    >
                      {tag}
                    </span>
                  ),
                )}
              </div>
            </div>
          </FadeIn>

          <FadeIn delay={0.3}>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
              <div className="flex items-center gap-2 mb-3">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-green-500/10 text-green-400 border border-green-500/20">
                  Basic
                </span>
                <span className="text-gray-100 font-medium text-sm">
                  The Dual-Use Power Plant
                </span>
              </div>
              <p className="text-gray-400 text-xs leading-relaxed mb-3">
                The enemy uses the city power grid to power their air defense
                network — but the same grid powers civilian water treatment.
              </p>
              <div className="flex items-center gap-2 flex-wrap">
                {['Military Objective', 'Dual-Use', 'Reverberating Effects'].map(
                  (tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 rounded text-[9px] uppercase tracking-wider bg-blue-500/10 text-blue-400/70 border border-blue-500/15"
                    >
                      {tag}
                    </span>
                  ),
                )}
              </div>
            </div>
          </FadeIn>
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────── Depth 6: The Library ─────────────────────── */

const GLOSSARY = [
  {
    term: 'International Humanitarian Law (IHL)',
    definition:
      'The body of international law that regulates the conduct of armed conflict and seeks to limit its effects. Also known as the Law of Armed Conflict (LOAC) or the Law of War.',
    source: 'Geneva Conventions (1949); Additional Protocols (1977)',
  },
  {
    term: 'Geneva Conventions',
    definition:
      'Four treaties adopted in 1949 that form the core of IHL. They protect wounded and sick soldiers (GC I & II), prisoners of war (GC III), and civilians (GC IV) during armed conflict.',
    source: 'Geneva Conventions I–IV (1949)',
  },
  {
    term: 'Additional Protocols',
    definition:
      'Two protocols added in 1977 that supplement the Geneva Conventions. AP I governs international armed conflicts; AP II governs non-international armed conflicts.',
    source: 'Additional Protocols I & II (1977)',
  },
  {
    term: 'Military Objective',
    definition:
      'An object which by its nature, location, purpose, or use makes an effective contribution to military action and whose total or partial destruction, capture, or neutralization offers a definite military advantage.',
    source: 'AP I, Art. 52(2)',
  },
  {
    term: 'Collateral Damage',
    definition:
      'Incidental loss of civilian life, injury to civilians, or damage to civilian objects caused by an attack on a military objective. Must not be excessive relative to the military advantage anticipated.',
    source: 'AP I, Art. 51(5)(b)',
  },
  {
    term: 'Protected Sites',
    definition:
      'Locations that receive special protection under IHL: medical facilities, religious sites, cultural property, and installations containing dangerous forces (dams, nuclear plants).',
    source: 'GC IV, Art. 18–19; AP I, Art. 53; Hague Convention (1954)',
  },
  {
    term: 'Rules of Engagement (ROE)',
    definition:
      'Directives issued by a competent military authority that define the circumstances, conditions, degree, and manner in which the use of force may be applied.',
    source: 'Operational/national-level directives',
  },
  {
    term: 'Hors de Combat',
    definition:
      'A person who is "out of the fight" — wounded, sick, shipwrecked, captured, or who has clearly expressed an intention to surrender. Attacking such persons is prohibited.',
    source: 'AP I, Art. 41',
  },
  {
    term: 'Perfidy',
    definition:
      'Acts inviting the confidence of an adversary to lead them to believe they are entitled to protection under IHL, with intent to betray that confidence (e.g., feigning surrender or civilian status to attack).',
    source: 'AP I, Art. 37',
  },
  {
    term: 'Feasible Precautions',
    definition:
      'Those precautions which are practicable or practically possible taking into account all circumstances prevailing at the time, including humanitarian and military considerations.',
    source: 'AP I, Art. 57(2)',
  },
];

const EXTERNAL_RESOURCES = [
  {
    title: 'ICRC IHL Database',
    description:
      'Comprehensive database of IHL treaties, customary rules, and national implementation measures.',
    url: 'https://ihl-databases.icrc.org/',
  },
  {
    title: 'Geneva Conventions Full Text',
    description:
      'Complete text of the four Geneva Conventions of 1949 and their Additional Protocols.',
    url: 'https://www.icrc.org/en/law-and-policy/geneva-conventions-and-their-commentaries',
  },
  {
    title: 'ICRC Casebook',
    description:
      'Over 450 case studies and documents for IHL education, organized by theme and region.',
    url: 'https://casebook.icrc.org/',
  },
  {
    title: 'ICRC Customary IHL Study',
    description:
      '161 rules of customary international humanitarian law, with evidence of state practice.',
    url: 'https://ihl-databases.icrc.org/en/customary-ihl',
  },
  {
    title: 'Lieber Institute (West Point)',
    description:
      'Articles, essays, and commentary on the law of armed conflict from military legal scholars.',
    url: 'https://lieber.westpoint.edu/',
  },
];

function GlossaryItem({
  item,
}: {
  item: (typeof GLOSSARY)[number];
}) {
  const [open, setOpen] = useState(false);
  return (
    <button
      onClick={() => setOpen((p) => !p)}
      className="w-full text-left py-3 border-b border-white/5 cursor-pointer group"
    >
      <div className="flex items-center justify-between gap-4">
        <span className="text-gray-200 text-sm font-medium group-hover:text-white transition-colors">
          {item.term}
        </span>
        <ChevronDown
          className="w-3.5 h-3.5 text-gray-600 shrink-0 transition-transform duration-200"
          style={{ transform: open ? 'rotate(180deg)' : undefined }}
        />
      </div>
      <div
        className="overflow-hidden transition-all duration-400"
        style={{ maxHeight: open ? '200px' : '0px', opacity: open ? 1 : 0 }}
      >
        <p className="text-gray-400 text-xs leading-relaxed mt-2">
          {item.definition}
        </p>
        <p className="text-blue-400/50 text-[10px] font-mono mt-1">
          {item.source}
        </p>
      </div>
    </button>
  );
}

export interface LearnTopicGuide {
  title: string;
  description: string;
  url: string;
  articleCount: number;
}

function DepthTopics({ topicGuides }: { topicGuides: LearnTopicGuide[] }) {
  if (topicGuides.length === 0) return null;

  return (
    <section id="topics" className="py-24 sm:py-32 px-4 sm:px-8 bg-[#0c0c0c]">
      <div className="max-w-5xl mx-auto">
        <FadeIn className="text-center mb-14">
          <SectionLabel>Topic Guides</SectionLabel>
          <h2
            className="font-display text-gray-100 mb-4"
            style={{
              fontSize: 'clamp(1.5rem, 3vw, 2rem)',
              letterSpacing: '-0.02em',
            }}
          >
            Study the law, topic by topic
          </h2>
          <p className="text-gray-400 text-sm max-w-2xl mx-auto leading-relaxed">
            Structured guides to the core principles of International Humanitarian Law.
            Every page cites primary sources — treaty articles, customary rules, ICRC
            guidance — and connects to scenarios you can run in the sandbox.
          </p>
        </FadeIn>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {topicGuides.map((guide, index) => (
            <FadeIn key={guide.url} delay={Math.min(index * 0.08, 0.4)}>
              <Link
                href={guide.url}
                className="flex h-full flex-col rounded-xl border border-white/5 bg-white/[0.02] p-6 hover:border-blue-500/25 hover:bg-blue-500/[0.05] transition-all duration-200 group"
              >
                <div className="flex items-start justify-between gap-3 mb-2">
                  <span className="text-gray-100 text-base font-medium group-hover:text-white transition-colors">
                    {guide.title}
                  </span>
                  <ArrowRight className="w-4 h-4 mt-1 text-blue-400/60 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </div>
                <p className="text-gray-500 text-sm leading-relaxed flex-1">
                  {guide.description}
                </p>
                <p className="text-blue-400/50 text-[10px] font-mono mt-4 uppercase tracking-wider">
                  {guide.articleCount} {guide.articleCount === 1 ? 'page' : 'pages'}
                </p>
              </Link>
            </FadeIn>
          ))}
        </div>

        <FadeIn delay={0.3} className="text-center mt-10">
          <p className="text-gray-600 text-xs">
            New topics are added regularly. Proportionality, precautions in attack, and
            protected persons are next.
          </p>
        </FadeIn>
      </div>
    </section>
  );
}

function DepthLibrary() {
  const [filter, setFilter] = useState('');
  const filtered = GLOSSARY.filter(
    (g) =>
      g.term.toLowerCase().includes(filter.toLowerCase()) ||
      g.definition.toLowerCase().includes(filter.toLowerCase()),
  );

  return (
    <section id="library" className="py-24 sm:py-32 px-4 sm:px-8 bg-[#0f0f0f]">
      <div className="max-w-5xl mx-auto">
        <FadeIn className="text-center mb-14">
          <SectionLabel>The Library</SectionLabel>
          <h2
            className="font-display text-gray-100 mb-4"
            style={{
              fontSize: 'clamp(1.5rem, 3vw, 2rem)',
              letterSpacing: '-0.02em',
            }}
          >
            Key IHL terms &amp; resources
          </h2>
        </FadeIn>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-10 lg:gap-14">
          {/* Glossary */}
          <FadeIn className="lg:col-span-3">
            <div className="relative mb-6">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600" />
              <input
                type="text"
                placeholder="Search terms..."
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-black/30 border border-white/10 text-gray-200 text-sm placeholder:text-gray-600 focus:outline-none focus:border-blue-500/40 transition-colors"
              />
            </div>
            <div>
              {filtered.length === 0 && (
                <p className="text-gray-600 text-sm py-4">
                  No matching terms.
                </p>
              )}
              {filtered.map((g) => (
                <GlossaryItem key={g.term} item={g} />
              ))}
            </div>
          </FadeIn>

          {/* External resources */}
          <FadeIn delay={0.2} className="lg:col-span-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-4">
              External Resources
            </p>
            <div className="space-y-3">
              {EXTERNAL_RESOURCES.map((r) => (
                <a
                  key={r.title}
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-lg border border-white/5 bg-white/[0.02] p-4 hover:border-blue-500/20 hover:bg-white/[0.04] transition-all duration-200 group"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-gray-200 text-sm font-medium group-hover:text-white transition-colors">
                      {r.title}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-gray-600 shrink-0" />
                  </div>
                  <p className="text-gray-500 text-xs leading-relaxed">
                    {r.description}
                  </p>
                </a>
              ))}
            </div>
          </FadeIn>
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────── Depth 7: The Call ─────────────────────── */

function DepthCall() {
  return (
    <section id="call" className="py-24 sm:py-32 px-4 sm:px-8 bg-[#0a0a0a] relative overflow-hidden">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at center bottom, rgba(37, 99, 235, 0.08) 0%, transparent 60%)',
        }}
      />

      <div className="relative z-10 text-center max-w-2xl mx-auto">
        <h2
          className="font-display text-gray-100 mb-6"
          style={{
            fontSize: 'clamp(1.75rem, 4vw, 2.75rem)',
            letterSpacing: '-0.02em',
          }}
        >
          You&apos;ve learned the law. You&apos;ve seen the method.
          <br />
          <span className="text-blue-400">Now apply it.</span>
        </h2>
        <p className="text-gray-400 mb-10 text-lg leading-relaxed">
          Enter the sandbox and build your first tactical scenario.
        </p>
        <Link
          href="/sandbox"
          className="group inline-flex w-full sm:w-auto items-center justify-center gap-3 px-10 sm:px-12 py-4 rounded-lg text-white font-semibold text-xs sm:text-sm uppercase tracking-[0.14em] transition-all duration-300 hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:ring-offset-2 focus:ring-offset-[#0a0a0a]"
          style={{
            background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
            boxShadow:
              '0 0 50px rgba(37, 99, 235, 0.2), 0 4px 24px rgba(0, 0, 0, 0.4)',
          }}
        >
          Enter the Sandbox
          <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
        </Link>
      </div>

      {/* Footer */}
      <div className="relative z-10 mt-20">
        <p className="text-center text-gray-600 text-xs tracking-[0.15em] uppercase">
          Built for IHL Training &amp; Education
        </p>

        <div className="w-32 h-px bg-gray-800 mx-auto mt-12 mb-10" />

        <div className="flex items-center justify-center gap-2 mb-6">
          <span className="text-gray-500 text-sm">Made by Kalo Orfali in</span>
          <Image
            src="/sweden-heart.png"
            alt="Sweden"
            className="w-5 h-5 object-contain"
            width={20}
            height={20}
          />
        </div>

        <p className="text-center text-gray-600 text-xs mb-8">
          &copy; 2026 Kalo Orfali. Code under Apache 2.0, learning content under CC BY 4.0.
        </p>

        <div className="text-center max-w-xl mx-auto">
          <p className="text-gray-500 text-xs uppercase tracking-wider mb-3">
            How to Cite
          </p>
          <p className="text-gray-400 text-sm leading-relaxed font-mono bg-[#111] rounded-lg px-6 py-4 border border-gray-800">
            Orfali, K. (2026).{' '}
            <em>
              IHL Wargame: Tactical Scenario Simulator for International
              Humanitarian Law Training
            </em>{' '}
            (Version 1.0) [Computer software].
          </p>
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────── Main Component ─────────────────────── */

export default function LearnPage({ topicGuides = [] }: { topicGuides?: LearnTopicGuide[] }) {
  const [activeDepth, setActiveDepth] = useState(0);

  useEffect(() => {
    const container = document.getElementById('learn-container');
    if (!container) return;

    const sections = DEPTHS.map((d) => document.getElementById(d.id));
    let rafId = 0;

    const handleScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const scrollTop = container.scrollTop;
        const viewportMid = scrollTop + window.innerHeight / 2;

        let closest = 0;
        let closestDist = Infinity;
        sections.forEach((sec, i) => {
          if (!sec) return;
          const dist = Math.abs(sec.offsetTop - viewportMid);
          if (dist < closestDist) {
            closestDist = dist;
            closest = i;
          }
        });
        setActiveDepth(closest);
      });
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      container.removeEventListener('scroll', handleScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      id="learn-container"
      className="min-h-dvh w-full overflow-y-auto overflow-x-hidden scroll-smooth bg-[#0a0a0a]"
    >
      <Header />
      <DepthIndicator activeIndex={activeDepth} />
      <DepthSurface />
      <DepthFoundations />
      <DepthGap />
      <DepthBridge />
      <DepthToolkit />
      <DepthMission />
      <DepthTopics topicGuides={topicGuides} />
      <DepthLibrary />
      <DepthCall />

      {/* Keyframe animations */}
      <style jsx global>{`
        @keyframes fadeInUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes fadeInScale {
          from {
            opacity: 0;
            transform: scale(0.95);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }
        @keyframes bounce {
          0%,
          100% {
            transform: translateY(0);
          }
          50% {
            transform: translateY(6px);
          }
        }
      `}</style>
    </div>
  );
}
