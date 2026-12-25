import type { Metadata } from 'next';
import AboutPageContent from '@/components/AboutPage';

export const metadata: Metadata = {
  title: 'About',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AboutPage() {
  return <AboutPageContent />;
}
