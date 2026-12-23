import Script from 'next/script';

export function PublicRuntimeConfigScript() {
  return (
    <Script
      id="ihl-public-runtime-config"
      src="/public-runtime-config.js"
      strategy="beforeInteractive"
    />
  );
}
