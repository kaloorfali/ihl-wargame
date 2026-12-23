import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { getLearnCategories } from '@/lib/content';

export const metadata: Metadata = {
  title: 'Learn IHL & Wargaming',
  description:
    'Learn International Humanitarian Law through wargaming. Understand distinction, proportionality, and precautions in attack through interactive tactical scenarios.',
  keywords: [
    'learn IHL',
    'international humanitarian law education',
    'IHL training',
    'wargaming education',
    'Geneva Conventions training',
    'law of armed conflict',
    'military law education',
    'scenario-based legal training',
  ],
  openGraph: {
    title: 'Learn IHL & Wargaming | IHL Wargame',
    description:
      'Learn International Humanitarian Law through wargaming. Interactive education covering distinction, proportionality, and precautions.',
  },
  alternates: {
    canonical: '/learn',
  },
};

const LearnPage = dynamic(() => import('@/components/LearnPage'), {
  loading: () => (
    <div className="flex min-h-dvh items-center justify-center bg-[#0a0a0a] px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-[calc(var(--safe-top)+1rem)]">
      <div className="animate-pulse flex flex-col items-center gap-4">
        <div className="w-16 h-16 bg-blue-500/20 rounded-full" />
        <div className="w-48 h-4 bg-gray-800 rounded" />
      </div>
    </div>
  ),
});

export default function LearnPageRoute() {
  const topicGuides = getLearnCategories().map((category) => ({
    title: category.title,
    description: category.description,
    url: category.url,
    articleCount: category.articles.length,
  }));

  return <LearnPage topicGuides={topicGuides} />;
}
