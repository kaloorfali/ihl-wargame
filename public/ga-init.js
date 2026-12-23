// Google Analytics initialization, loaded only when a measurement id is configured.
// Externalized to comply with CSP (Content Security Policy).
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', document.getElementById('ga-init')?.dataset.gaId);
