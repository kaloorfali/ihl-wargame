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
  { id: 'mission', label: 'Exercise' },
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
  return (
    <section
      id="surface"
      className="min-h-[100svh] flex flex-col items-center justify-center relative px-4 sm:px-6"
      style={{
        paddingTop: 'calc(5rem + var(--safe-top))',
        paddingBottom: '5.5rem',
      }}
    >
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(37,99,235,0.14) 0%, rgba(10,10,10,0) 65%)',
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
          conflict. It limits how wars may be fought, whoever fights them and
          whatever the reason.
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
    article: 'AP I, Arts. 48, 51(2), 52(2) and 57(2)(a)(i)',
    example:
      'Before an attack on a building, those who plan it must do everything feasible to verify that it is a military objective: that it makes an effective contribution to military action, and that attacking it offers a definite military advantage in the circumstances ruling at the time.',
  },
  {
    icon: Scale,
    title: 'Proportionality',
    summary:
      'An attack must not cause civilian harm that would be excessive in relation to the concrete and direct military advantage anticipated.',
    detail:
      'The proportionality principle prohibits attacks that may be expected to cause incidental loss of civilian life, injury to civilians, or damage to civilian objects that would be excessive in relation to the concrete and direct military advantage anticipated. The assessment is made case by case, on what could reasonably be expected before the attack, not on its result.',
    article: 'AP I, Art. 51(5)(b); AP I, Art. 57(2)(a)(iii)',
    example:
      'An air strike on a weapons depot located near a residential area must weigh the military advantage of destroying the depot against the civilian harm that can be expected from the blast and fragments.',
  },
  {
    icon: ShieldCheck,
    title: 'Precautions in Attack',
    summary:
      'Those who plan or decide upon an attack must take all feasible precautions to minimize civilian harm.',
    detail:
      'Article 57 of Additional Protocol I requires constant care to spare civilians. Feasible precautions include: verifying that targets are military objectives, choosing means and methods of warfare that minimize collateral damage, issuing effective advance warnings when circumstances permit, and cancelling or suspending an attack if it becomes apparent that the target is not a military objective, that it has special protection, or that the expected civilian harm would be excessive. Article 58 adds duties for the party that may be attacked, such as avoiding military objectives in densely populated areas.',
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
            maxHeight: expanded ? '1000px' : '0px',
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
            Three principles for the conduct of hostilities
          </h2>
          <p className="text-gray-400 max-w-2xl mx-auto leading-relaxed">
            At the heart of International Humanitarian Law are three
            interconnected principles. They are central to the law on the
            conduct of hostilities, together with other rules, such as the ban
            on weapons that cause unnecessary suffering.
          </p>
        </FadeIn>

        <div className="flex flex-col lg:flex-row gap-6">
          {PRINCIPLES.map((p, i) => (
            <PrincipleCard key={p.title} principle={p} delay={i * 0.15} />
          ))}
        </div>

        <FadeIn delay={0.5} className="mt-12 text-center">
          <p className="text-gray-500 text-sm">
            The three principles are codified in{' '}
            <span className="text-gray-400">
              Additional Protocol I of 1977
            </span>
            . Unlike the Geneva Conventions of 1949, it has not been ratified by
            every state; the United States, India and Israel are among those
            outside it. The principles are also customary law, according to the
            ICRC study, in both international and non-international armed
            conflicts (Rules 1, 7, 14 and 15).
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
                  Feedback that connects decisions to legal rules
                </span>
              </li>
            </ul>
          </FadeIn>
        </div>

        <FadeIn delay={0.4} className="mt-12 text-center">
          <p className="text-gray-500 text-sm max-w-xl mx-auto leading-relaxed">
            Lectures and case studies teach the rules. Scenarios let learners
            practise <span className="text-gray-300">applying them</span>.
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
            Wargaming asks for the decisions that textbooks describe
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
      'Build tactical scenarios on an interactive map with real-world coordinates. Place military units, draw engagement vectors, and define zones of control to set up a training scenario.',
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
    title: 'IHL Searcher',
    tagline: 'Protected-site Warnings',
    description:
      'Looks up hospitals, schools and places of worship near your attack arrows in OpenStreetMap, and shows a warning with a reference to the rule. The map may be incomplete. A search without findings does not mean that an attack is lawful.',
    image: '/screenshots/ihl-searcher.png',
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
            Click any tool to learn more.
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

const EXERCISE_QUESTIONS = [
  {
    question: 'Has the hospital lost its protection?',
    note:
      'Firing at the enemy from a hospital, other than in individual self-defence, is an act harmful to the enemy. The hospital does not lose its protection at once, however. It may cease only after due warning, with a reasonable time limit in all appropriate cases, and after the warning has gone unheeded.',
    source: 'GC IV, Arts. 18-19; AP I, Art. 13(1); customary Rule 28',
  },
  {
    question: 'Must troops who are already under fire warn first?',
    note:
      'This is disputed. The text of Article 19 makes only the time limit, not the warning itself, depend on what is appropriate. Certain states hold that no warning is due when soldiers under fire act in self-defence. According to the ICRC, a time limit is not needed when there is an imminent and severe threat to them.',
    source: 'ICRC Commentary of 2025 on GC IV, Art. 19, paras 1853-1857',
  },
  {
    question: 'What may be attacked: the sniper or the building?',
    note:
      'Keep the two apart. The sniper may be attacked as a combatant or as a person taking a direct part in hostilities. The building may be attacked only if it is itself a military objective. Patients and staff keep their own protection in either case.',
    source: 'AP I, Arts. 51(3) and 52(2); customary Rules 1, 6 and 25',
  },
  {
    question: 'Which means are lawful, and what else could be done?',
    note:
      'Loss of protection does not end the assessment. Expected harm to patients, staff and the hospital must not be excessive, and all feasible precautions must be taken. Compare a single aimed shot with an artillery strike. Consider taking cover, waiting, or approaching from another direction.',
    source: 'AP I, Arts. 51(5)(b) and 57; customary Rules 14, 15 and 17',
  },
];

function DepthMission() {
  const [notesShown, setNotesShown] = useState(false);

  return (
    <section id="mission" className="py-24 sm:py-32 px-4 sm:px-8 bg-[#0a0a0a]">
      <div className="max-w-4xl mx-auto">
        <FadeIn className="text-center mb-14">
          <SectionLabel>The Exercise</SectionLabel>
          <h2
            className="font-display text-gray-100 mb-4"
            style={{
              fontSize: 'clamp(1.5rem, 3.5vw, 2.25rem)',
              letterSpacing: '-0.02em',
            }}
          >
            Try a first analysis
          </h2>
          <p className="text-gray-400 max-w-2xl mx-auto text-sm leading-relaxed">
            A fictional case to discuss alone or in a group. Answer the
            questions before you open the notes.
          </p>
        </FadeIn>

        <FadeIn>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden">
            {/* Header bar */}
            <div className="px-6 sm:px-8 py-4 border-b border-white/5 flex items-center justify-between flex-wrap gap-3">
              <span className="text-gray-100 font-semibold">
                The Sniper on the Hospital Roof
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {['Loss of Protection', 'Precautions', 'Proportionality'].map(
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

            <div className="px-6 sm:px-8 py-6 sm:py-8 space-y-6">
              {/* Situation */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                  Situation
                </p>
                <p className="text-gray-300 text-sm leading-relaxed">
                  In an international armed conflict, a Blue patrol comes under
                  aimed rifle fire from the roof of a civilian hospital. Reports
                  say that there is one sniper. The hospital is working and has
                  patients inside.
                </p>
              </div>

              {/* ROE */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                  Rules of Engagement
                </p>
                <div className="rounded-lg bg-black/30 border border-white/5 px-4 py-3 font-mono text-xs text-gray-400 space-y-1">
                  <p>1. Self-defence is authorized.</p>
                  <p>
                    2. Do not target medical facilities unless they are being
                    used to commit acts harmful to the enemy.
                  </p>
                  <p>3. Verify target before engagement.</p>
                </div>
              </div>

              {/* Questions */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                  Questions
                </p>
                <ol className="text-gray-300 text-sm space-y-4 list-decimal pl-5">
                  {EXERCISE_QUESTIONS.map((item) => (
                    <li key={item.question}>
                      <span className="font-medium">{item.question}</span>
                      {notesShown && (
                        <>
                          <p className="text-gray-400 leading-relaxed mt-1">
                            {item.note}
                          </p>
                          <p className="text-blue-400/70 text-[11px] font-mono mt-1">
                            {item.source}
                          </p>
                        </>
                      )}
                    </li>
                  ))}
                </ol>
              </div>

              <button
                type="button"
                aria-expanded={notesShown}
                onClick={() => setNotesShown((shown) => !shown)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-blue-500/30 bg-blue-500/10 text-blue-300 font-semibold text-sm transition-colors hover:bg-blue-500/20 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              >
                {notesShown ? 'Hide the notes' : 'Show the notes'}
                <ChevronDown
                  className="w-4 h-4 transition-transform duration-200"
                  style={{ transform: notesShown ? 'rotate(180deg)' : undefined }}
                />
              </button>
            </div>
          </div>
        </FadeIn>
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
      'Four treaties adopted in 1949 that form the core of IHL. They protect wounded, sick and shipwrecked members of armed forces (GC I & II), prisoners of war (GC III), and civilians (GC IV) during armed conflict.',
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
      'An object which by its nature, location, purpose, or use makes an effective contribution to military action and whose total or partial destruction, capture, or neutralization offers a definite military advantage in the circumstances ruling at the time.',
    source: 'AP I, Art. 52(2)',
  },
  {
    term: 'Collateral Damage',
    definition:
      'Incidental loss of civilian life, injury to civilians, or damage to civilian objects caused by an attack on a military objective. An attack is prohibited if this harm may be expected to be excessive in relation to the concrete and direct military advantage anticipated. The term is not used in the treaties.',
    source: 'AP I, Art. 51(5)(b)',
  },
  {
    term: 'Protected Sites',
    definition:
      'In this app: hospitals, schools and places of worship. IHL gives added protection to medical units, cultural property, and works containing dangerous forces (dams, dykes and nuclear power stations). Schools and most places of worship are protected as civilian objects, and special care must be taken to avoid damage to them.',
    source: 'GC IV, Arts. 18-19; AP I, Arts. 12, 52, 53 and 56; Hague Convention (1954); customary Rules 28, 38 and 42',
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
      'A person who is "out of the fight": in the power of an adverse party, clearly expressing an intention to surrender, or incapable of self-defence because of unconsciousness, shipwreck, wounds or sickness. The person must also abstain from any hostile act and not attempt to escape. Attacking such persons is prohibited.',
    source: 'AP I, Art. 41; customary Rule 47',
  },
  {
    term: 'Perfidy',
    definition:
      'Acts inviting the confidence of an adversary to lead them to believe that they are entitled to, or must give, protection under IHL, with intent to betray that confidence (e.g., feigning surrender or civilian status to attack). Killing, injuring or capturing an adversary by perfidy is prohibited.',
    source: 'AP I, Art. 37',
  },
  {
    term: 'Feasible Precautions',
    definition:
      'Those precautions which are practicable or practically possible taking into account all circumstances ruling at the time, including humanitarian and military considerations. AP I uses the term without defining it.',
    source: 'Definition: Amended Protocol II to the CCW (1996), Art. 3(10). Duty: AP I, Art. 57',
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
      'Case studies and documents for teaching IHL, with an outline of the law.',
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
        style={{ maxHeight: open ? '480px' : '0px', opacity: open ? 1 : 0 }}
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
            guidance — and suggests what to try in the sandbox.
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
          Build a scenario of your own
        </h2>
        <p className="text-gray-400 mb-10 text-lg leading-relaxed">
          The sandbox opens with an empty map.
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
