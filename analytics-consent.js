(() => {
  const measurementId = 'G-KDCX6XW5FF';
  const storageKey = 'heicglide_analytics_consent';
  let analyticsLoaded = false;
  let banner;

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };

  window.gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    functionality_storage: 'granted',
    security_storage: 'granted',
    wait_for_update: 500
  });
  if (currentChoice() === 'accepted') window.gtag('consent', 'update', { analytics_storage: 'granted' });
  window.gtag('set', 'ads_data_redaction', true);

  function currentChoice() {
    try { return localStorage.getItem(storageKey); } catch (_) { return null; }
  }

  function saveChoice(value) {
    try { localStorage.setItem(storageKey, value); } catch (_) {}
  }

  // Google Consent Mode v2, advanced implementation:
  // the tag always loads with storage denied (cookieless, anonymous pings
  // that let Google model visits), and switches to full measurement
  // only after the visitor accepts.
  function loadTag() {
    if (analyticsLoaded) return;
    analyticsLoaded = true;
    window.gtag('js', new Date());
    window.gtag('config', measurementId, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(measurementId);
    script.dataset.heicGlideAnalytics = 'true';
    document.head.appendChild(script);
  }

  function loadAnalytics() {
    window.gtag('consent', 'update', { analytics_storage: 'granted' });
    loadTag();
  }

  window.trackHeicGlideEvent = (name, parameters = {}) => {
    if (!analyticsLoaded) return;
    window.gtag('event', name, parameters);
  };

  function hideBanner() {
    if (banner) banner.hidden = true;
  }

  function showBanner() {
    if (banner) {
      banner.hidden = false;
      const heading = banner.querySelector('h2');
      if (heading) heading.focus({ preventScroll: true });
    }
  }

  function choose(value) {
    saveChoice(value);
    if (value === 'accepted') {
      loadAnalytics();
    } else {
      window.gtag('consent', 'update', { analytics_storage: 'denied' });
    }
    hideBanner();
  }

  function buildControls() {
    if (!document.getElementById('hg-consent-css')) {
      const style = document.createElement('style');
      style.id = 'hg-consent-css';
      style.textContent = '.consent-banner{position:fixed;left:24px;right:24px;bottom:24px;z-index:1000;display:flex;align-items:center;justify-content:space-between;gap:24px;max-width:920px;margin:0 auto;padding:18px 20px;background:#fff;border:1px solid #e5e7eb;border-radius:14px;box-shadow:0 16px 48px rgba(32,33,31,.16);font-family:inherit}.consent-banner[hidden]{display:none}.consent-copy{max-width:650px}.consent-copy h2{font-size:17px;margin:0 0 5px;color:#111827}.consent-copy h2:focus{outline:none}.consent-copy p{font-size:13px;line-height:1.55;color:#4b5563;margin:0}.consent-copy a{font-weight:700}.consent-actions{display:flex;gap:8px;flex:0 0 auto}.consent-button{min-height:44px;padding:0 15px;border-radius:9px;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit}.consent-button.primary{border:1px solid #111827;background:#111827;color:#fff}.consent-button.secondary{border:1px solid #d1d5db;background:#fff;color:#374151}.privacy-choice-button{border:0;background:none;color:#6b7280;font:inherit;font-size:13px;padding:0;cursor:pointer}@media(max-width:680px){.consent-banner{left:12px;right:12px;bottom:12px;display:block;padding:17px}.consent-actions{margin-top:14px;display:grid;grid-template-columns:1fr 1fr}.consent-button{width:100%}}';
      document.head.insertBefore(style, document.head.firstChild);
    }
    banner = document.createElement('section');
    banner.className = 'consent-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-modal', 'false');
    banner.setAttribute('aria-labelledby', 'consent-title');
    banner.innerHTML = `
      <div class="consent-copy">
        <h2 id="consent-title" tabindex="-1">Your privacy choices</h2>
        <p>We use Google Analytics only with your permission to understand visits and improve HEIC Glide. Your photos and filenames are never sent to analytics. <a href="/privacy.html">Learn more</a>.</p>
      </div>
      <div class="consent-actions">
        <button type="button" class="consent-button secondary" data-consent="declined">Decline</button>
        <button type="button" class="consent-button primary" data-consent="accepted">Accept analytics</button>
      </div>`;
    banner.querySelectorAll('[data-consent]').forEach((button) => {
      button.addEventListener('click', () => choose(button.dataset.consent));
    });
    document.body.appendChild(banner);

    const privacyButton = document.createElement('button');
    privacyButton.type = 'button';
    privacyButton.className = 'privacy-choice-button';
    privacyButton.textContent = 'Privacy choices';
    privacyButton.addEventListener('click', showBanner);
    const footerNav = document.querySelector('.site-footer nav');
    if (footerNav) footerNav.appendChild(privacyButton);
    else document.body.appendChild(privacyButton);

    const choice = currentChoice();
    if (choice !== 'accepted') loadTag();
    if (choice === 'accepted') {
      hideBanner();
      loadAnalytics();
    } else if (choice === 'declined') {
      hideBanner();
    } else {
      showBanner();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildControls, { once: true });
  } else {
    buildControls();
  }
})();
