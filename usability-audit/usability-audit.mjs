import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKSPACE_ROOT = path.resolve(__dirname, '..');
const REPORTS_ROOT = path.join(__dirname, 'reports');

const HEURISTICS = {
  H1: 'Visibility of System Status',
  H2: 'Match Between System and the Real World',
  H3: 'User Control and Freedom',
  H4: 'Consistency and Standards',
  H5: 'Error Prevention',
  H6: 'Recognition Rather Than Recall',
  H7: 'Flexibility and Efficiency of Use',
  H8: 'Aesthetic and Minimalist Design',
  H9: 'Help Users Recognize, Diagnose, and Recover from Errors',
  H10: 'Help and Documentation',
};

const VIEWPORTS = [
  { name: 'desktop', width: 1356, height: 690, isMobile: false, hasTouch: false },
  { name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true },
];

const SEVERITY_WEIGHT = { critical: 3, major: 2, minor: 1 };
const STATUS_SCORE = { pass: 1, warn: 0.5, fail: 0 };

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

/**
 * Single helper for recording every heuristic check finding.
 * @param {object} audit
 * @param {string} heuristicId - H1..H10
 * @param {string} checkId
 * @param {string} title
 * @param {'pass'|'warn'|'fail'|'info'} status
 * @param {{severity?: 'critical'|'major'|'minor', evidence?: string, recommendation?: string}} opts
 */
export function addCheck(audit, heuristicId, checkId, title, status, opts = {}) {
  const validStatuses = new Set(['pass', 'warn', 'fail', 'info']);
  const validSeverities = new Set(['critical', 'major', 'minor']);
  const normalizedStatus = validStatuses.has(status) ? status : 'info';
  const normalizedSeverity = validSeverities.has(opts.severity) ? opts.severity : 'minor';

  audit.checks.push({
    heuristicId,
    heuristic: `${heuristicId}: ${HEURISTICS[heuristicId] || heuristicId}`,
    checkId,
    title,
    status: normalizedStatus,
    severity: normalizedSeverity,
    evidence: opts.evidence || '',
    recommendation: opts.recommendation || '',
  });
}

async function startStaticServer(rootDir) {
  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let relPath = decodeURIComponent(reqUrl.pathname);
      if (relPath === '/' || relPath === '') relPath = '/index.html';

      const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(rootDir, safePath);

      const stat = await fs.stat(filePath).catch(() => null);
      if (stat && stat.isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }

      const data = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
  };
}

async function findHtmlFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await findHtmlFiles(full)));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.html')) {
      files.push(full);
    }
  }
  return files.sort();
}

async function discoverTemplates(targetArg) {
  const entries = await fs.readdir(WORKSPACE_ROOT, { withFileTypes: true });
  const skip = new Set(['usability-audit', 'node_modules', '.git']);
  const templates = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || skip.has(entry.name)) continue;
    if (targetArg && entry.name !== targetArg) continue;

    const topDir = path.join(WORKSPACE_ROOT, entry.name);
    const htmlFiles = await findHtmlFiles(topDir);
    if (htmlFiles.length === 0) continue;

    // If zip extraction created a nested folder with the same name containing index.html, serve from there.
    const nestedDir = path.join(topDir, entry.name);
    let serveRoot = topDir;
    const nestedIndex = await fs.stat(path.join(nestedDir, 'index.html')).catch(() => null);
    if (nestedIndex && nestedIndex.isFile()) {
      serveRoot = nestedDir;
    }

    const servedHtmlFiles = (await findHtmlFiles(serveRoot)).map((f) =>
      path.relative(serveRoot, f).replace(/\\/g, '/')
    );

    templates.push({
      name: entry.name,
      serveRoot,
      htmlFiles: servedHtmlFiles,
    });
  }
  return templates;
}

function inspectStaticHtmlInventory(html, fileName) {
  const matchCount = (re) => (html.match(re) || []).length;
  const htmlTagMatch = html.match(/<html\b([^>]*)>/i);
  const langMatch = htmlTagMatch?.[1]?.match(/\blang\s*=\s*["']([^"']*)["']/i);
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const metaRefreshMatch = html.match(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/i);

  return {
    file: fileName,
    title: titleMatch ? titleMatch[1].trim() : '',
    htmlLang: langMatch ? langMatch[1].trim() : null,
    metaRefresh: metaRefreshMatch ? metaRefreshMatch[0] : null,
    counts: {
      menus: matchCount(/<nav\b|class\s*=\s*["'][^"']*(mobile-menu|navbar|header__nav)[^"']*["']/gi),
      slideContainers: matchCount(/class\s*=\s*["'][^"']*(carousel|slideshow|slider|track)[^"']*["']/gi),
      popupsAndDialogs: matchCount(/role\s*=\s*["']dialog["']|aria-modal\s*=\s*["']true["']|class\s*=\s*["'][^"']*(modal|popup)[^"']*["']/gi),
      timersAndClocks: matchCount(/http-equiv\s*=\s*["']?refresh["']?|utcClock|countdown|timer/gi),
      forms: matchCount(/<form\b/gi),
      links: matchCount(/<a\b/gi),
      images: matchCount(/<img\b/gi),
    },
  };
}

async function autoScrollPage(page) {
  await page.evaluate(async () => {
    const total = document.body ? document.body.scrollHeight : 0;
    const step = Math.max(400, window.innerHeight);
    for (let y = 0; y <= total; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 80));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(350);
}

async function collectDomSnapshot(page) {
  return page.evaluate(() => {
    const isVisible = (el) => {
      if (!el || !el.isConnected) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const parseColor = (str) => {
      if (!str) return null;
      const m = str.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/i);
      if (!m) return null;
      return {
        r: Number(m[1]),
        g: Number(m[2]),
        b: Number(m[3]),
        a: m[4] !== undefined ? Number(m[4]) : 1,
      };
    };

    const blendOver = (fg, bg) => {
      const a = fg.a ?? 1;
      return {
        r: Math.round(fg.r * a + bg.r * (1 - a)),
        g: Math.round(fg.g * a + bg.g * (1 - a)),
        b: Math.round(fg.b * a + bg.b * (1 - a)),
        a: 1,
      };
    };

    const luminance = ({ r, g, b }) => {
      const toLin = (c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
    };

    const contrastRatio = (c1, c2) => {
      const l1 = luminance(c1);
      const l2 = luminance(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    const getEffectiveBg = (el) => {
      const layers = [];
      let cur = el;
      let hasImageBg = false;
      while (cur && cur.nodeType === 1) {
        const st = window.getComputedStyle(cur);
        if (st.backgroundImage && st.backgroundImage !== 'none') {
          hasImageBg = true;
        }
        const bg = parseColor(st.backgroundColor);
        if (bg && bg.a > 0) {
          layers.unshift(bg);
          if (bg.a >= 0.99) break;
        }
        cur = cur.parentElement;
      }
      let result = { r: 255, g: 255, b: 255, a: 1 };
      for (const layer of layers) {
        result = blendOver(layer, result);
      }
      return { bg: result, hasImageBg };
    };

    const htmlLang = document.documentElement.getAttribute('lang');
    const title = document.title.trim();

    // H1 status checks
    const liveRegions = Array.from(document.querySelectorAll('[aria-live], [role="status"], [role="alert"]')).length;
    const navLinksAll = Array.from(document.querySelectorAll('nav a, header nav a, .nav-links a'));
    const visibleNavLinks = navLinksAll.filter(isVisible);
    const ariaCurrentCount = document.querySelectorAll('[aria-current]').length;
    const activeCssNavCount = visibleNavLinks.filter((a) => a.classList.contains('active')).length;

    // Slide / carousel detection (distinguish sequential slideshows from CSS hover panels)
    const carouselRoot = document.querySelector('.carousel-section, .carousel, [class*="carousel"], [class*="slideshow"]');
    const slideCards = Array.from(document.querySelectorAll('.phone-card, .carousel-item, .slide, article.panel'));
    const prevBtn = document.querySelector('#carouselPrev, .carousel-prev, [aria-label*="previous" i], [aria-label*="prev" i]');
    const nextBtn = document.querySelector('#carouselNext, .carousel-next, [aria-label*="next" i]');
    const isSlideshow = Boolean(carouselRoot) || Boolean(prevBtn && nextBtn);
    const dots = Array.from(document.querySelectorAll('.carousel-dot, .zoom-pip, .carousel-indicators button, .carousel-indicators li'));
    const slideCounters = Array.from(document.querySelectorAll('.panel__index, [class*="slide-count"], [class*="indicator"]'))
      .filter(isVisible)
      .map((el) => el.innerText.trim());

    // Skip link
    const firstFocusable = Array.from(document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]'))
      .filter((el) => !el.disabled && el.getAttribute('tabindex') !== '-1')
      .slice(0, 3);
    const hasSkipLink = Boolean(
      document.querySelector('a.skip-link, a[href="#main"], a[href="#content"], a[href="#main-content"]') ||
        firstFocusable.some((el) => /skip/i.test(el.textContent || ''))
    );

    // Visible links & dead links
    const allLinks = Array.from(document.querySelectorAll('a'));
    const visibleLinks = allLinks.filter(isVisible);
    const deadLinks = [];
    const brokenAnchors = [];
    for (const a of visibleLinks) {
      const href = (a.getAttribute('href') || '').trim();
      const label = (a.innerText || a.getAttribute('aria-label') || a.getAttribute('title') || '').trim().slice(0, 40);
      if (!href || href === '#' || href === '#!' || href.toLowerCase().startsWith('javascript:')) {
        deadLinks.push({ href: href || '(empty)', label });
      } else if (href.startsWith('#') && href.length > 1) {
        const targetId = href.slice(1);
        if (!document.getElementById(targetId) && !document.querySelector(`[name="${CSS.escape(targetId)}"]`)) {
          brokenAnchors.push({ href, label });
        }
      }
    }

    // Link vs button semantics
    const semanticIssues = [];
    for (const el of visibleLinks) {
      const href = (el.getAttribute('href') || '').trim();
      const cls = el.className || '';
      if ((href === '#' || href === '#!' || el.getAttribute('role') === 'button') && /\bbtn|button|cta\b/i.test(String(cls))) {
        semanticIssues.push(`<a href="${href}"> styled/acting as button ("${(el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30)}")`);
      }
    }
    const nativeInteractiveTags = new Set(['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY']);
    const clickableNonButtons = Array.from(document.querySelectorAll('div[role="button"], span[role="button"], div[role="switch"], .carousel-dot, .zoom-pip, .faq-question'))
      .filter((el) => !nativeInteractiveTags.has(el.tagName) && isVisible(el));
    for (const el of clickableNonButtons) {
      semanticIssues.push(`<${el.tagName.toLowerCase()} class="${String(el.className).trim()}"> used as interactive control instead of <button>/<input>`);
    }

    // Duplicate/unclear visible menu items (check ONLY visible links within active nav/menu to avoid desktop+mobile duplicate false positives)
    const menuItems = visibleNavLinks.map((a) => ({
      text: (a.innerText || '').trim(),
      href: (a.getAttribute('href') || '').trim(),
    }));
    const seenMenuText = new Map();
    const duplicateMenuEntries = [];
    for (const item of menuItems) {
      const key = item.text.toLowerCase();
      if (!key) continue;
      if (seenMenuText.has(key)) {
        duplicateMenuEntries.push(item.text);
      } else {
        seenMenuText.set(key, item.href);
      }
    }
    const vagueMenuLabels = menuItems
      .filter((m) => /^(click here|more|link|page|item|menu)$/i.test(m.text))
      .map((m) => m.text);

    // Controls recognition (H6) - every visible control must have visible text or aria-label/labelledby/title/alt
    const controls = Array.from(document.querySelectorAll('button, a, input, select, textarea, [role="button"], [role="switch"], .carousel-dot, .zoom-pip'));
    const unlabeledControls = [];
    for (const ctrl of controls) {
      if (!isVisible(ctrl)) continue;
      const tag = ctrl.tagName.toLowerCase();
      const ariaLabel = (ctrl.getAttribute('aria-label') || '').trim();
      const ariaLabelledBy = (ctrl.getAttribute('aria-labelledby') || '').trim();
      const titleAttr = (ctrl.getAttribute('title') || '').trim();
      const innerTxt = (ctrl.innerText || '').trim();
      const valueTxt = (tag === 'input' && ['submit', 'button', 'reset'].includes(ctrl.type)) ? (ctrl.value || '').trim() : '';
      const placeholderTxt = ctrl.getAttribute('placeholder') || '';
      const id = ctrl.id;
      const hasForLabel = id ? Boolean(document.querySelector(`label[for="${CSS.escape(id)}"]`)) : false;
      const insideLabel = Boolean(ctrl.closest('label'));
      const imgAlt = ctrl.querySelector('img[alt]')?.getAttribute('alt')?.trim() || '';

      const hasAccessibleName = Boolean(
        ariaLabel || ariaLabelledBy || titleAttr || innerTxt || valueTxt || hasForLabel || insideLabel || imgAlt ||
        (['input', 'textarea'].includes(tag) && placeholderTxt)
      );
      if (!hasAccessibleName) {
        unlabeledControls.push(`<${tag}${ctrl.id ? '#' + ctrl.id : ''}${ctrl.className ? '.' + String(ctrl.className).trim().split(/\s+/).join('.') : ''}>`);
      }
    }

    // Touch targets (H7) - standalone visible interactive controls (exclude inline paragraph links)
    const smallTouchTargets = [];
    for (const ctrl of controls) {
      if (!isVisible(ctrl)) continue;
      if (ctrl.tagName.toLowerCase() === 'a' && ctrl.closest('p, li > span, .footer-copy')) {
        // Inline prose links are exempt from 44x44 touch target rule unless standalone
        if (!ctrl.closest('nav, .footer-links, .footer-legal, .footer-socials, .actions, .hero-actions, .cta-actions')) {
          continue;
        }
      }
      const rect = ctrl.getBoundingClientRect();
      if (rect.width < 44 || rect.height < 44) {
        const label = (ctrl.innerText || ctrl.getAttribute('aria-label') || ctrl.className || ctrl.tagName).toString().trim().slice(0, 30);
        smallTouchTargets.push({
          label,
          w: Math.round(rect.width),
          h: Math.round(rect.height),
        });
      }
    }

    // Contrast check (H4) on visible leaf text elements
    const textEls = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6,p,a,button,label,span,li,div'));
    const lowContrast = [];
    const seenSamples = new Set();
    for (const el of textEls) {
      if (!isVisible(el)) continue;
      // Only check leaf-ish text containers so parent containers aren't double-counted
      const hasElementChildrenWithText = Array.from(el.children).some((c) => isVisible(c) && (c.innerText || '').trim().length > 0);
      if (hasElementChildrenWithText && el.tagName !== 'A' && el.tagName !== 'BUTTON') continue;

      const txt = (el.innerText || '').trim();
      if (!txt) continue;

      const st = window.getComputedStyle(el);
      const fgRaw = parseColor(st.color);
      if (!fgRaw || fgRaw.a === 0) continue;

      const { bg, hasImageBg } = getEffectiveBg(el);
      if (hasImageBg && parseColor(st.backgroundColor)?.a === 0) {
        // Background image underneath transparent text cannot be measured statically without pixel sampling; skip to prevent false positives
        continue;
      }

      const fg = fgRaw.a < 1 ? blendOver(fgRaw, bg) : fgRaw;
      const ratio = contrastRatio(fg, bg);
      const fontSize = parseFloat(st.fontSize) || 16;
      const fontWeight = parseInt(st.fontWeight, 10) || 400;
      const isLarge = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
      const threshold = isLarge ? 3.0 : 4.5;

      if (ratio < threshold) {
        const key = `${el.tagName}|${txt.slice(0, 25)}|${ratio.toFixed(2)}`;
        if (!seenSamples.has(key)) {
          seenSamples.add(key);
          lowContrast.push({
            tag: el.tagName.toLowerCase(),
            text: txt.slice(0, 35),
            ratio: Number(ratio.toFixed(2)),
            threshold,
            fg: `rgb(${fg.r},${fg.g},${fg.b})`,
            bg: `rgb(${bg.r},${bg.g},${bg.b})`,
          });
        }
      }
    }

    // Forms (H5 / H9)
    const forms = Array.from(document.querySelectorAll('form'));
    const formFields = Array.from(document.querySelectorAll('input, textarea, select')).filter(isVisible);
    const formIssues = [];
    for (const field of formFields) {
      const tag = field.tagName.toLowerCase();
      const type = (field.getAttribute('type') || 'text').toLowerCase();
      if (['hidden', 'submit', 'button', 'reset'].includes(type)) continue;
      const nameOrId = `${field.name || ''} ${field.id || ''} ${field.placeholder || ''}`.toLowerCase();
      if (tag === 'input' && type === 'text') {
        if (/\b(email|e-mail)\b/.test(nameOrId)) {
          formIssues.push(`Input "${field.name || field.id || field.placeholder}" uses type="text" instead of type="email"`);
        } else if (/\b(phone|tel|mobile)\b/.test(nameOrId)) {
          formIssues.push(`Input "${field.name || field.id || field.placeholder}" uses type="text" instead of type="tel"`);
        }
      }
      const id = field.id;
      const hasLabel = (id && document.querySelector(`label[for="${CSS.escape(id)}"]`)) || field.closest('label') || field.getAttribute('aria-label');
      if (!hasLabel) {
        formIssues.push(`Field <${tag} name="${field.name || field.id || ''}"> has no associated <label> or aria-label`);
      }
    }
    const anyRequiredField = formFields.some((f) => f.hasAttribute('required') || f.getAttribute('aria-required') === 'true');

    // Headings & text density (H8)
    const headings = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6')).filter(isVisible);
    const h1Count = headings.filter((h) => h.tagName === 'H1').length;
    const skippedHeadings = [];
    let prevLevel = 0;
    for (const h of headings) {
      const lvl = Number(h.tagName.slice(1));
      if (prevLevel > 0 && lvl > prevLevel + 1) {
        skippedHeadings.push(`h${prevLevel} -> h${lvl} ("${(h.innerText || '').trim().slice(0, 30)}")`);
      }
      prevLevel = lvl;
    }
    const emptyHeadings = headings.filter((h) => !(h.innerText || '').trim()).length;

    const bodyText = (document.body?.innerText || '').trim();
    const words = bodyText ? bodyText.split(/\s+/).length : 0;
    const paragraphs = Array.from(document.querySelectorAll('p')).filter(isVisible);
    const maxParagraphWords = paragraphs.reduce((max, p) => {
      const wc = (p.innerText || '').trim().split(/\s+/).filter(Boolean).length;
      return Math.max(max, wc);
    }, 0);

    // Images (H8) - exclude intentionally hidden placeholder images (e.g. display:none before action)
    const imgs = Array.from(document.querySelectorAll('img'));
    const brokenImages = [];
    const missingAltImages = [];
    const genericAltImages = [];
    for (const img of imgs) {
      const st = window.getComputedStyle(img);
      const src = img.getAttribute('src') || '';
      const hiddenPlaceholder = st.display === 'none' && !src;
      if (!hiddenPlaceholder && (!img.complete || img.naturalWidth === 0)) {
        brokenImages.push(src || '(empty src)');
      }
      if (!img.hasAttribute('alt')) {
        missingAltImages.push(src || '(img)');
      } else {
        const alt = img.getAttribute('alt').trim();
        if (alt === '...' || /^(image|img|photo|picture|placeholder)$/i.test(alt)) {
          genericAltImages.push(`${src} (alt="${alt}")`);
        } else if (alt === '' && !img.closest('[aria-hidden="true"]') && isVisible(img)) {
          const r = img.getBoundingClientRect();
          if (r.width >= 80 && r.height >= 80) {
            genericAltImages.push(`${src} (empty alt="" on large ${Math.round(r.width)}x${Math.round(r.height)} image)`);
          }
        }
      }
    }

    // Plain language / placeholder text (H2)
    const hasLoremIpsum = /\blorem ipsum\b|\baenean ornare\b|\bquisque\b/i.test(bodyText);
    const plainControlsIssues = controls
      .filter(isVisible)
      .map((c) => (c.innerText || '').trim())
      .filter((t) => /^[+\-×÷<>|•]+$/.test(t))
      .length;

    // Horizontal overflow
    const horizontalOverflow = document.documentElement.scrollWidth > window.innerWidth + 2;

    // Help / FAQ / shortcut hints (H10)
    const helpSection = Boolean(document.querySelector('#faq, [id*="help" i], [id*="support" i], .faq-section'));
    const helpLinks = visibleLinks
      .filter((a) => /\b(help|faq|support|documentation|docs|contact|guide)\b/i.test(a.innerText || ''))
      .map((a) => ({ text: (a.innerText || '').trim(), href: (a.getAttribute('href') || '').trim() }));
    const hasShortcutHints = /\b(esc|escape|arrow|shortcut|keyboard|swipe)\b/i.test(bodyText);

    return {
      htmlLang,
      title,
      liveRegions,
      visibleNavCount: visibleNavLinks.length,
      ariaCurrentCount,
      activeCssNavCount,
      hasCarousel: Boolean(carouselRoot) || slideCards.length > 1,
      slideCount: slideCards.length,
      hasPrevBtn: Boolean(prevBtn && isVisible(prevBtn)),
      hasNextBtn: Boolean(nextBtn && isVisible(nextBtn)),
      dotCount: dots.length,
      slideCounters,
      hasSkipLink,
      visibleLinkCount: visibleLinks.length,
      deadLinks,
      brokenAnchors,
      semanticIssues,
      menuItems,
      duplicateMenuEntries,
      vagueMenuLabels,
      unlabeledControls,
      smallTouchTargets,
      lowContrast,
      formCount: forms.length,
      formFieldCount: formFields.length,
      formIssues,
      anyRequiredField,
      h1Count,
      skippedHeadings,
      emptyHeadings,
      words,
      maxParagraphWords,
      totalImages: imgs.length,
      brokenImages,
      missingAltImages,
      genericAltImages,
      hasLoremIpsum,
      plainControlsIssues,
      horizontalOverflow,
      helpSection,
      helpLinks,
      hasShortcutHints,
    };
  });
}

async function runInteractiveProbes(page, templateName, viewport, screenshotsDir) {
  const probes = {
    menuFound: false,
    menuOpened: false,
    menuClosedByEsc: null,
    slidesDetected: 0,
    nextChangesSlide: null,
    prevChangesSlide: null,
    arrowKeyChangesSlide: null,
    spaceKeyChangesSlide: null,
    swipeChangesSlide: null,
    modalFound: false,
    modalClosedByEsc: null,
    focusVisibleTested: false,
    focusHasVisibleIndicator: null,
    slideScreenshots: [],
    menuScreenshot: null,
  };

  // 1. Mobile/drawer menu open + Esc close + open-menu screenshot
  const menuToggle = page.locator('#hamburger, #mobileToggle, #headerBurger, .navbar-toggler, a[href="#sidebar"].toggle, .nav-hamburger').first();
  if ((await menuToggle.count()) > 0 && (await menuToggle.isVisible().catch(() => false))) {
    probes.menuFound = true;
    await menuToggle.click().catch(() => {});
    await page.waitForTimeout(350);

    const openDrawer = page.locator('#mobileMenu.open, #mobileMenu.active, #headerNav.open, #navbarSupportedContent.show, #sidebar:not(.inactive)').first();
    probes.menuOpened = (await openDrawer.count()) > 0 && (await openDrawer.isVisible().catch(() => false));

    if (probes.menuOpened) {
      const menuShotName = `${viewport.name}-menu-open.png`;
      await page.screenshot({ path: path.join(screenshotsDir, menuShotName) });
      probes.menuScreenshot = `screenshots/${menuShotName}`;

      await page.keyboard.press('Escape');
      await page.waitForTimeout(350);
      const stillOpen = (await openDrawer.count()) > 0 && (await openDrawer.isVisible().catch(() => false));
      probes.menuClosedByEsc = !stillOpen;
    }
  }

  // 2. Hash modal test (e.g., compression template)
  const modalTrigger = page.locator('a[href^="#modal"], .btn-view[href^="#"]').first();
  if ((await modalTrigger.count()) > 0 && (await modalTrigger.isVisible().catch(() => false))) {
    const href = await modalTrigger.getAttribute('href');
    if (href && href.length > 1) {
      probes.modalFound = true;
      await modalTrigger.click().catch(() => {});
      await page.waitForTimeout(300);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      const hashAfterEsc = await page.evaluate(() => window.location.hash);
      probes.modalClosedByEsc = !hashAfterEsc || hashAfterEsc === '#';
    }
  }

  // 3. Slide / carousel / panel probes + per-slide screenshots (captured once on desktop)
  const nextBtn = page.locator('#carouselNext, .carousel-next, [aria-label*="next" i]').first();
  const prevBtn = page.locator('#carouselPrev, .carousel-prev, [aria-label*="prev" i]').first();
  const phoneCards = page.locator('.phone-card');
  const panelCards = page.locator('article.panel');

  if ((await phoneCards.count()) > 0 && (await nextBtn.count()) > 0) {
    const totalSlides = await phoneCards.count();
    probes.slidesDetected = totalSlides;

    const getCenterIdx = () =>
      page.evaluate(() => {
        const c = document.querySelector('.phone-card[data-pos="center"]');
        return c ? c.getAttribute('data-index') : null;
      });

    await nextBtn.scrollIntoViewIfNeeded().catch(() => {});
    await page.waitForTimeout(250);
    const startIdx = await getCenterIdx();

    if (viewport.name === 'desktop') {
      // Capture each slide
      for (let i = 0; i < totalSlides; i++) {
        const shotName = `slide-${String(i + 1).padStart(2, '0')}.png`;
        await page.screenshot({ path: path.join(screenshotsDir, shotName) });
        probes.slideScreenshots.push(`screenshots/${shotName}`);
        await nextBtn.click();
        await page.waitForTimeout(780);
      }
    }

    const beforeNext = await getCenterIdx();
    await nextBtn.click();
    await page.waitForTimeout(780);
    const afterNext = await getCenterIdx();
    probes.nextChangesSlide = beforeNext !== null && afterNext !== null && beforeNext !== afterNext;

    if ((await prevBtn.count()) > 0) {
      await prevBtn.click();
      await page.waitForTimeout(780);
      const afterPrev = await getCenterIdx();
      probes.prevChangesSlide = afterPrev === beforeNext;
    }

    // Keyboard ArrowRight & Space on carousel stage
    const stage = page.locator('#carouselStage, .carousel-section').first();
    await stage.focus().catch(() => {});
    const beforeArrow = await getCenterIdx();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(780);
    const afterArrow = await getCenterIdx();
    probes.arrowKeyChangesSlide = beforeArrow !== afterArrow;

    const beforeSpace = await getCenterIdx();
    await page.keyboard.press('Space');
    await page.waitForTimeout(780);
    const afterSpace = await getCenterIdx();
    probes.spaceKeyChangesSlide = beforeSpace !== afterSpace;

    // Swipe test on mobile
    if (viewport.isMobile && (await stage.count()) > 0) {
      const box = await stage.boundingBox();
      if (box) {
        const beforeSwipe = await getCenterIdx();
        await page.evaluate(
          ({ x, y }) => {
            const el = document.querySelector('#carouselStage');
            if (!el) return;
            const mkTouch = (cx) => new Touch({ identifier: 1, target: el, clientX: cx, clientY: y });
            el.dispatchEvent(new TouchEvent('touchstart', { touches: [mkTouch(x + 100)], bubbles: true }));
            el.dispatchEvent(new TouchEvent('touchend', { changedTouches: [mkTouch(x - 60)], bubbles: true }));
          },
          { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        );
        await page.waitForTimeout(780);
        const afterSwipe = await getCenterIdx();
        probes.swipeChangesSlide = beforeSwipe !== afterSwipe;
      }
    }
    void startIdx;
  } else if ((await panelCards.count()) > 1 && viewport.name === 'desktop') {
    // Panel-based layout (e.g. compression)
    const totalPanels = await panelCards.count();
    probes.slidesDetected = totalPanels;
    for (let i = 0; i < totalPanels; i++) {
      await panelCards.nth(i).hover().catch(() => {});
      await page.waitForTimeout(350);
      const shotName = `slide-${String(i + 1).padStart(2, '0')}.png`;
      await page.screenshot({ path: path.join(screenshotsDir, shotName) });
      probes.slideScreenshots.push(`screenshots/${shotName}`);
    }
  }

  // 4. Keyboard Tab focus visibility indicator check
  await page.keyboard.press('Tab');
  const focusInfo = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return { focused: false, visibleOutline: false };
    const st = window.getComputedStyle(el);
    const hasOutline = st.outlineStyle !== 'none' && parseFloat(st.outlineWidth) > 0;
    const hasShadow = st.boxShadow && st.boxShadow !== 'none';
    return { focused: true, visibleOutline: hasOutline || hasShadow, tag: el.tagName.toLowerCase() };
  });
  probes.focusVisibleTested = focusInfo.focused;
  probes.focusHasVisibleIndicator = focusInfo.visibleOutline;

  return probes;
}

function evaluateAuditChecks(audit, template, inventory, snapshots, probeResults, telemetry) {
  const desktop = snapshots.desktop?.['index.html'] || Object.values(snapshots.desktop || {})[0];
  const mobile = snapshots.mobile?.['index.html'] || Object.values(snapshots.mobile || {})[0];
  const dProbes = probeResults.desktop || {};
  const mProbes = probeResults.mobile || {};

  // H1: Visibility of system status
  if (desktop.hasCarousel || desktop.formCount > 0 || desktop.liveRegions > 0) {
    addCheck(
      audit,
      'H1',
      'H1-aria-live',
      'Live status announcements (aria-live / role="status")',
      desktop.liveRegions > 0 ? 'pass' : 'fail',
      {
        severity: 'major',
        evidence: `Found ${desktop.liveRegions} aria-live/status/alert regions on index.html (hasCarousel=${desktop.hasCarousel}).`,
        recommendation: 'Add an aria-live="polite" status region to announce slide changes, async actions, or form feedback to assistive technology.',
      }
    );
  } else {
    addCheck(audit, 'H1', 'H1-aria-live', 'Live status announcements (aria-live)', 'info', {
      severity: 'minor',
      evidence: `No dynamic carousel or form widgets detected; ${desktop.liveRegions} aria-live regions present.`,
      recommendation: 'Add aria-live="polite" if dynamic status updates are introduced.',
    });
  }

  if (desktop.hasCarousel) {
    const hasIndicator = desktop.dotCount > 0 || desktop.slideCounters.length > 0;
    addCheck(
      audit,
      'H1',
      'H1-slide-indicator',
      'Visible slide / panel position indicator',
      hasIndicator ? 'pass' : 'fail',
      {
        severity: 'major',
        evidence: `Slides detected: ${desktop.slideCount}; indicator dots: ${desktop.dotCount}; counters: ${JSON.stringify(desktop.slideCounters)}.`,
        recommendation: 'Provide clear slide position indicators (e.g. "Slide 3 of 7" and active dot markers).',
      }
    );
  } else {
    addCheck(audit, 'H1', 'H1-slide-indicator', 'Slide position indicator', 'info', {
      severity: 'minor',
      evidence: 'No multi-slide carousel detected on index.html.',
      recommendation: 'N/A for non-slideshow pages.',
    });
  }

  addCheck(
    audit,
    'H1',
    'H1-aria-current',
    'Current location marked with aria-current',
    desktop.ariaCurrentCount > 0 ? 'pass' : 'warn',
    {
      severity: 'minor',
      evidence: `Found ${desktop.ariaCurrentCount} [aria-current] attribute(s); CSS .active nav items: ${desktop.activeCssNavCount}.`,
      recommendation: 'Set aria-current="page" on active navigation links and aria-current="true" on the active slide indicator.',
    }
  );

  // H2: Match between system and the real world
  const missingLangPages = inventory.filter((p) => !p.htmlLang).map((p) => p.file);
  addCheck(
    audit,
    'H2',
    'H2-html-lang',
    'Valid <html lang> attribute on all pages',
    missingLangPages.length === 0 ? 'pass' : 'fail',
    {
      severity: 'major',
      evidence: missingLangPages.length === 0
        ? `All ${inventory.length} HTML page(s) declare a non-empty lang attribute.`
        : `Missing <html lang> on: ${missingLangPages.join(', ')}.`,
      recommendation: 'Add lang="en" (or the appropriate BCP-47 language tag) to the <html> element of every HTML page.',
    }
  );

  const genericTitles = inventory.filter((p) => !p.title || /^(timer|document|untitled)$/i.test(p.title)).map((p) => `${p.file} ("${p.title}")`);
  const plainPass = !desktop.hasLoremIpsum && desktop.plainControlsIssues === 0 && genericTitles.length === 0;
  addCheck(
    audit,
    'H2',
    'H2-plain-language',
    'Plain-language labels, real copy, and descriptive titles',
    plainPass ? 'pass' : desktop.hasLoremIpsum ? 'fail' : 'warn',
    {
      severity: desktop.hasLoremIpsum ? 'major' : 'minor',
      evidence: `Lorem/placeholder copy: ${desktop.hasLoremIpsum}; symbol-only unlabeled controls: ${desktop.plainControlsIssues}; generic/empty titles: ${genericTitles.length ? genericTitles.join(', ') : 'none'}.`,
      recommendation: 'Replace placeholder Latin copy with domain text, give every page a descriptive <title>, and clarify symbol-only controls.',
    }
  );

  // H3: User control and freedom
  if (mProbes.menuFound || dProbes.modalFound) {
    const escWorks = (mProbes.menuOpened ? mProbes.menuClosedByEsc === true : true) &&
      (dProbes.modalFound ? dProbes.modalClosedByEsc === true : true);
    addCheck(
      audit,
      'H3',
      'H3-esc-close',
      'Escape key dismisses opened menus / modals',
      escWorks ? 'pass' : 'fail',
      {
        severity: 'major',
        evidence: `Mobile menu opened=${mProbes.menuOpened}, closedByEsc=${mProbes.menuClosedByEsc}; modalFound=${dProbes.modalFound}, modalClosedByEsc=${dProbes.modalClosedByEsc}.`,
        recommendation: 'Bind the Escape key and a visible Close button to dismiss every drawer, menu, and modal dialog and return focus to the trigger.',
      }
    );
  } else {
    addCheck(audit, 'H3', 'H3-esc-close', 'Escape key dismisses opened menus / modals', 'info', {
      severity: 'minor',
      evidence: 'No interactive drawer or modal trigger detected at tested viewports.',
      recommendation: 'Ensure any future overlays support Escape key dismissal.',
    });
  }

  const refreshPages = inventory.filter((p) => p.metaRefresh).map((p) => `${p.file}: ${p.metaRefresh}`);
  addCheck(
    audit,
    'H3',
    'H3-meta-refresh',
    'No forced <meta http-equiv="refresh"> auto-redirects',
    refreshPages.length === 0 ? 'pass' : 'fail',
    {
      severity: 'critical',
      evidence: refreshPages.length === 0
        ? 'Zero pages contain <meta http-equiv="refresh">.'
        : `Forced meta-refresh found in ${refreshPages.join(' | ')}.`,
      recommendation: 'Remove <meta http-equiv="refresh"> immediate redirects or replace with user-initiated links and clear context.',
    }
  );

  if (desktop.hasCarousel && dProbes.slidesDetected > 0) {
    const prevWorks = desktop.hasPrevBtn && dProbes.prevChangesSlide !== false;
    addCheck(
      audit,
      'H3',
      'H3-prev-back',
      'Previous / Back navigation works for slides/pages',
      prevWorks ? 'pass' : 'fail',
      {
        severity: 'major',
        evidence: `hasPrevBtn=${desktop.hasPrevBtn}, nextChangesSlide=${dProbes.nextChangesSlide}, prevChangesSlide=${dProbes.prevChangesSlide}.`,
        recommendation: 'Provide working Previous and Next buttons so users can freely step backward and forward.',
      }
    );
  } else {
    addCheck(
      audit,
      'H3',
      'H3-prev-back',
      'Previous / Back navigation on multi-page flows',
      inventory.length > 1 ? 'pass' : 'info',
      {
        severity: 'minor',
        evidence: `HTML pages in template: ${inventory.map((i) => i.file).join(', ')}.`,
        recommendation: 'Ensure all subpages keep clear navigation links back to the home page.',
      }
    );
  }

  // H4: Consistency and standards
  const contrastFailures = [...desktop.lowContrast, ...mobile.lowContrast];
  const uniqueContrast = Array.from(new Map(contrastFailures.map((c) => [`${c.tag}|${c.text}`, c])).values());
  addCheck(
    audit,
    'H4',
    'H4-color-contrast',
    'WCAG AA color contrast (>= 4.5:1 normal, >= 3.0:1 large)',
    uniqueContrast.length === 0 ? 'pass' : 'fail',
    {
      severity: 'major',
      evidence: uniqueContrast.length === 0
        ? 'All measured visible text elements meet WCAG AA contrast thresholds.'
        : `${uniqueContrast.length} low-contrast element(s), e.g. ${uniqueContrast.slice(0, 4).map((c) => `<${c.tag}> "${c.text}" (${c.ratio}:1 < ${c.threshold}:1, ${c.fg} on ${c.bg})`).join('; ')}.`,
      recommendation: 'Darken light foreground text or increase background contrast so normal text reaches >= 4.5:1 and large text >= 3.0:1.',
    }
  );

  addCheck(
    audit,
    'H4',
    'H4-dead-links',
    'No dead href="#" / empty links or broken anchors',
    desktop.deadLinks.length === 0 && desktop.brokenAnchors.length === 0 ? 'pass' : 'fail',
    {
      severity: 'major',
      evidence: `Found ${desktop.deadLinks.length} dead href="#"/"#!" link(s) out of ${desktop.visibleLinkCount} visible links (e.g. ${desktop.deadLinks.slice(0, 5).map((l) => `"${l.label || l.href}"`).join(', ') || 'none'}) and ${desktop.brokenAnchors.length} broken #anchor(s).`,
      recommendation: 'Replace placeholder href="#"/"#!" links with real routes/sections or semantic <button> elements if they trigger in-page actions.',
    }
  );

  addCheck(
    audit,
    'H4',
    'H4-link-vs-button',
    'Consistent link (<a>) vs action button (<button>) semantics',
    desktop.semanticIssues.length === 0 ? 'pass' : 'warn',
    {
      severity: 'minor',
      evidence: desktop.semanticIssues.length === 0
        ? 'No link-vs-button semantic mismatches found.'
        : `${desktop.semanticIssues.length} mismatch(es): ${desktop.semanticIssues.slice(0, 4).join('; ')}.`,
      recommendation: 'Use native <button type="button"> for UI controls (carousel dots, zoom pips, toggles, FAQ triggers) and <a> only for navigation.',
    }
  );

  // H5: Error prevention
  const dupIssues = [...desktop.duplicateMenuEntries, ...mobile.duplicateMenuEntries];
  const vagueIssues = [...desktop.vagueMenuLabels, ...mobile.vagueMenuLabels];
  addCheck(
    audit,
    'H5',
    'H5-duplicate-menu',
    'No duplicate or vague entries in visible navigation menus',
    dupIssues.length === 0 && vagueIssues.length === 0 ? 'pass' : 'warn',
    {
      severity: 'minor',
      evidence: `Desktop visible nav items: ${desktop.visibleNavCount}; duplicates: ${dupIssues.length ? dupIssues.join(', ') : 'none'}; vague labels: ${vagueIssues.length ? vagueIssues.join(', ') : 'none'}.`,
      recommendation: 'Keep visible menu labels unique, concise, and descriptive of their destination.',
    }
  );

  if (desktop.formFieldCount > 0) {
    const formOk = desktop.formIssues.length === 0 && desktop.anyRequiredField;
    addCheck(
      audit,
      'H5',
      'H5-form-inputs',
      'Form inputs use semantic types, labels, and required constraints',
      formOk ? 'pass' : desktop.formIssues.length > 0 ? 'fail' : 'warn',
      {
        severity: 'major',
        evidence: `Visible form fields: ${desktop.formFieldCount}; required present: ${desktop.anyRequiredField}; issues: ${desktop.formIssues.length ? desktop.formIssues.slice(0, 4).join('; ') : 'none'}.`,
        recommendation: 'Associate every form input with a <label>, use specific types (email, tel), and mark mandatory fields with required.',
      }
    );
  } else {
    addCheck(audit, 'H5', 'H5-form-inputs', 'Form input types and required validation', 'info', {
      severity: 'minor',
      evidence: 'No visible form inputs found on index.html.',
      recommendation: 'When adding forms, include explicit <label>, semantic input types, and required validation.',
    });
  }

  // H6: Recognition rather than recall
  const allUnlabeled = Array.from(new Set([...desktop.unlabeledControls, ...mobile.unlabeledControls]));
  addCheck(
    audit,
    'H6',
    'H6-control-labels',
    'Every visible interactive control has visible text or aria-label',
    allUnlabeled.length === 0 ? 'pass' : 'fail',
    {
      severity: 'major',
      evidence: allUnlabeled.length === 0
        ? 'All visible interactive controls expose text or an accessible label.'
        : `${allUnlabeled.length} unlabeled control(s): ${allUnlabeled.slice(0, 6).join(', ')}.`,
      recommendation: 'Add visible text or descriptive aria-label attributes (e.g. "Go to slide 1", "Zoom level 3") to all icon-only controls and indicators.',
    }
  );

  // H7: Flexibility and efficiency of use
  if (desktop.hasCarousel && dProbes.slidesDetected > 0) {
    const keysWork = Boolean(dProbes.arrowKeyChangesSlide || dProbes.spaceKeyChangesSlide);
    addCheck(
      audit,
      'H7',
      'H7-keyboard-shortcuts',
      'Keyboard shortcuts (Arrow / Space) navigate slideshow',
      keysWork ? 'pass' : 'fail',
      {
        severity: 'major',
        evidence: `ArrowRight changed slide: ${dProbes.arrowKeyChangesSlide}; Space changed slide: ${dProbes.spaceKeyChangesSlide}; Tab focus indicator visible: ${dProbes.focusHasVisibleIndicator}.`,
        recommendation: 'Add Left/Right Arrow key navigation on the carousel container and ensure visible :focus-visible outlines.',
      }
    );

    addCheck(
      audit,
      'H7',
      'H7-swipe-support',
      'Touch swipe gesture supported on mobile slideshow',
      mProbes.swipeChangesSlide ? 'pass' : 'warn',
      {
        severity: 'minor',
        evidence: `Mobile touchstart/touchend swipe changed slide: ${mProbes.swipeChangesSlide}; mobile horizontal overflow: ${mobile.horizontalOverflow}.`,
        recommendation: 'Support horizontal touch/pointer swipe gestures on mobile carousels without horizontal page overflow.',
      }
    );
  } else {
    addCheck(
      audit,
      'H7',
      'H7-keyboard-shortcuts',
      'Keyboard navigation & visible focus indicator',
      dProbes.focusHasVisibleIndicator ? 'pass' : 'warn',
      {
        severity: 'minor',
        evidence: `Tab focus tested: ${dProbes.focusVisibleTested}; visible focus outline/ring: ${dProbes.focusHasVisibleIndicator}; mobile overflow: ${mobile.horizontalOverflow}.`,
        recommendation: 'Preserve clear :focus-visible styles and keyboard shortcuts where appropriate.',
      }
    );
  }

  addCheck(
    audit,
    'H7',
    'H7-skip-links',
    'Skip-to-content link for keyboard efficiency',
    desktop.hasSkipLink ? 'pass' : 'warn',
    {
      severity: 'minor',
      evidence: `Skip link detected near top of DOM: ${desktop.hasSkipLink}.`,
      recommendation: 'Add a visually hidden "Skip to main content" link as the first focusable element in <body>.',
    }
  );

  addCheck(
    audit,
    'H7',
    'H7-touch-targets',
    'Mobile touch targets >= 44x44px',
    mobile.smallTouchTargets.length === 0 ? 'pass' : 'fail',
    {
      severity: 'major',
      evidence: mobile.smallTouchTargets.length === 0
        ? 'All checked standalone interactive controls on 390x844 mobile meet >= 44x44px.'
        : `${mobile.smallTouchTargets.length} undersized target(s) on 390x844: ${mobile.smallTouchTargets.slice(0, 5).map((t) => `"${t.label}" (${t.w}x${t.h}px)`).join(', ')}.`,
      recommendation: 'Increase hit area / padding of mobile buttons, dots, and nav links to at least 44x44px.',
    }
  );

  // H8: Aesthetic and minimalist design
  const headingOk = desktop.h1Count === 1 && desktop.skippedHeadings.length === 0 && desktop.emptyHeadings === 0;
  addCheck(
    audit,
    'H8',
    'H8-heading-hierarchy',
    'Clean heading hierarchy (single H1, no skipped levels)',
    headingOk ? 'pass' : 'warn',
    {
      severity: 'minor',
      evidence: `H1 count=${desktop.h1Count}, emptyHeadings=${desktop.emptyHeadings}, skippedLevels=${desktop.skippedHeadings.length ? desktop.skippedHeadings.join('; ') : 'none'}.`,
      recommendation: 'Use exactly one <h1> per page and nest headings sequentially (h1 -> h2 -> h3) without skipping levels.',
    }
  );

  const densityStatus = desktop.words > 1500 || desktop.maxParagraphWords > 120 ? 'warn' : 'pass';
  addCheck(
    audit,
    'H8',
    'H8-text-density',
    'Balanced visible text density',
    densityStatus,
    {
      severity: 'minor',
      evidence: `Visible word count on index.html: ${desktop.words} words; longest paragraph: ${desktop.maxParagraphWords} words.`,
      recommendation: 'Keep copy scannable with concise paragraphs (< 80 words) and clear visual hierarchy.',
    }
  );

  addCheck(
    audit,
    'H8',
    'H8-broken-images',
    'All visible images load cleanly (no broken images)',
    desktop.brokenImages.length === 0 ? 'pass' : 'fail',
    {
      severity: 'critical',
      evidence: desktop.brokenImages.length === 0
        ? `All ${desktop.totalImages} <img> element(s) loaded cleanly (naturalWidth > 0).`
        : `${desktop.brokenImages.length} broken image(s): ${desktop.brokenImages.join(', ')}.`,
      recommendation: 'Fix broken image paths or bundle local fallback assets instead of unreliable external URLs.',
    }
  );

  const altIssuesCount = desktop.missingAltImages.length + desktop.genericAltImages.length;
  addCheck(
    audit,
    'H8',
    'H8-missing-alt',
    'Descriptive alt attributes on images',
    altIssuesCount === 0 ? 'pass' : 'fail',
    {
      severity: 'major',
      evidence: `Total images: ${desktop.totalImages}; missing alt: ${desktop.missingAltImages.length}; generic/empty content alt: ${desktop.genericAltImages.length}${desktop.genericAltImages.length ? ` (${desktop.genericAltImages.slice(0, 3).join(', ')})` : ''}.`,
      recommendation: 'Provide concise, meaningful alt text describing each content image (use alt="" only for purely decorative images).',
    }
  );

  // H9: Help users recognize, diagnose, and recover from errors
  const jsErrorCount = telemetry.consoleErrors.length + telemetry.pageErrors.length;
  addCheck(
    audit,
    'H9',
    'H9-console-errors',
    'Zero runtime console or uncaught page errors',
    jsErrorCount === 0 ? 'pass' : 'fail',
    {
      severity: 'critical',
      evidence: jsErrorCount === 0
        ? '0 console.error messages and 0 uncaught pageerror exceptions across desktop and mobile.'
        : `${jsErrorCount} error(s): ${[...telemetry.consoleErrors, ...telemetry.pageErrors].slice(0, 3).join(' | ')}.`,
      recommendation: 'Resolve all JavaScript runtime errors and console warnings before deployment.',
    }
  );

  const localFailures = telemetry.failedRequests.filter((r) => r.isLocal);
  const externalFailures = telemetry.failedRequests.filter((r) => !r.isLocal);
  addCheck(
    audit,
    'H9',
    'H9-failed-requests',
    'Zero failed network / asset requests',
    localFailures.length > 0 ? 'fail' : externalFailures.length > 0 ? 'warn' : 'pass',
    {
      severity: localFailures.length > 0 ? 'critical' : 'minor',
      evidence: `Local failed/4xx-5xx requests: ${localFailures.length}; external CDN failed requests: ${externalFailures.length}${telemetry.failedRequests.length ? ` (${telemetry.failedRequests.slice(0, 3).map((r) => `${r.status || 'ERR'} ${r.url}`).join('; ')})` : ''}.`,
      recommendation: 'Ensure every local asset returns HTTP 200 and external dependencies degrade gracefully.',
    }
  );

  const hasHelpfulRecovery = desktop.formCount === 0 ? desktop.deadLinks.length === 0 : desktop.formIssues.length === 0;
  addCheck(
    audit,
    'H9',
    'H9-helpful-messages',
    'Helpful error recovery and actionable states',
    hasHelpfulRecovery ? 'pass' : 'warn',
    {
      severity: 'minor',
      evidence: desktop.formCount > 0
        ? `Form fields: ${desktop.formFieldCount}; validation/label issues: ${desktop.formIssues.length}.`
        : `${desktop.deadLinks.length} dead CTA/nav link(s) give no error or destination feedback when clicked.`,
      recommendation: 'Provide clear inline validation messages on forms and ensure interactive buttons either perform an action or display helpful status.',
    }
  );

  // H10: Help and documentation
  const workingHelpLinks = desktop.helpLinks.filter((l) => l.href && l.href !== '#' && l.href !== '#!');
  const hasVisibleHelp = desktop.helpSection || workingHelpLinks.length > 0;
  addCheck(
    audit,
    'H10',
    'H10-help-hints',
    'Visible help / FAQ / documentation or shortcut hints',
    hasVisibleHelp && desktop.hasShortcutHints ? 'pass' : hasVisibleHelp ? 'warn' : 'fail',
    {
      severity: 'minor',
      evidence: `Help/FAQ section: ${desktop.helpSection}; working help links: ${workingHelpLinks.length} (total help-labeled links: ${desktop.helpLinks.length}); keyboard/gesture hints visible: ${desktop.hasShortcutHints}.`,
      recommendation: 'Provide working Help/FAQ/Documentation destinations and subtle keyboard/navigation hints (e.g. "Use Arrow keys or swipe") near interactive widgets.',
    }
  );
}

function computeScores(checks) {
  const perHeuristic = {};
  for (const hId of Object.keys(HEURISTICS)) {
    perHeuristic[hId] = { id: hId, name: HEURISTICS[hId], pass: 0, warn: 0, fail: 0, info: 0, earned: 0, total: 0, score: null };
  }

  let totalEarned = 0;
  let totalWeight = 0;
  const counts = { pass: 0, warn: 0, fail: 0, info: 0 };

  for (const c of checks) {
    counts[c.status] = (counts[c.status] || 0) + 1;
    const h = perHeuristic[c.heuristicId];
    if (h) h[c.status] = (h[c.status] || 0) + 1;

    if (c.status === 'info') continue;
    const w = SEVERITY_WEIGHT[c.severity] || 1;
    const earned = w * (STATUS_SCORE[c.status] ?? 0);
    totalEarned += earned;
    totalWeight += w;
    if (h) {
      h.earned += earned;
      h.total += w;
    }
  }

  for (const h of Object.values(perHeuristic)) {
    h.score = h.total > 0 ? Math.round((h.earned / h.total) * 100) : 100;
  }

  const overallScore = totalWeight > 0 ? Math.round((totalEarned / totalWeight) * 100) : 100;
  const label = overallScore >= 80 ? 'Good' : overallScore >= 50 ? 'Needs attention' : 'Poor';
  return { overallScore, label, counts, perHeuristic };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderMarkdownReport(report) {
  const lines = [];
  lines.push(`# Usability Audit Report — ${report.template}`);
  lines.push('');
  lines.push(`- **Generated:** ${report.generatedAt}`);
  lines.push(`- **Overall Score:** **${report.scoring.overallScore} / 100 (${report.scoring.label})**`);
  lines.push(`- **Checks Summary:** ${report.scoring.counts.pass} pass, ${report.scoring.counts.warn} warn, ${report.scoring.counts.fail} fail, ${report.scoring.counts.info} info`);
  lines.push('');
  lines.push('## 1. Template UI Inventory');
  lines.push('');
  lines.push('| Page | Title | `<html lang>` | Meta Refresh | Menus | Slides | Popups/Dialogs | Timers | Forms | Links | Images |');
  lines.push('| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const p of report.inventory) {
    lines.push(
      `| \`${p.file}\` | ${p.title || '*(empty)*'} | ${p.htmlLang || '*(missing)*'} | ${p.metaRefresh ? 'Yes' : 'No'} | ${p.counts.menus} | ${p.counts.slideContainers} | ${p.counts.popupsAndDialogs} | ${p.counts.timersAndClocks} | ${p.counts.forms} | ${p.counts.links} | ${p.counts.images} |`
    );
  }
  lines.push('');
  lines.push('## 2. Per-Heuristic Score (H1–H10)');
  lines.push('');
  lines.push('| Heuristic | Score | Pass | Warn | Fail | Info |');
  lines.push('| --- | ---: | ---: | ---: | ---: | ---: |');
  for (const h of Object.values(report.scoring.perHeuristic)) {
    lines.push(`| **${h.id}**: ${h.name} | ${h.score}/100 | ${h.pass} | ${h.warn} | ${h.fail} | ${h.info} |`);
  }
  lines.push('');
  lines.push('## 3. Detailed Findings');
  lines.push('');
  for (const c of report.checks) {
    lines.push(`### [${c.status.toUpperCase()}] ${c.checkId} — ${c.title}`);
    lines.push(`- **Heuristic:** ${c.heuristic}`);
    lines.push(`- **Status:** ${c.status} (${c.severity})`);
    lines.push(`- **Evidence:** ${c.evidence}`);
    lines.push(`- **Recommendation:** ${c.recommendation}`);
    lines.push('');
  }
  lines.push('## 4. Captured Screenshots');
  lines.push('');
  for (const s of report.screenshots) {
    lines.push(`- [${path.basename(s)}](${s})`);
  }
  lines.push('');
  lines.push('## 5. Limitations');
  lines.push('');
  lines.push('Automated DOM and interaction checks cannot evaluate domain content quality, brand voice, visual aesthetics, or real end-to-end user task success; findings should be paired with manual expert review and usability testing.');
  lines.push('');
  return lines.join('\n');
}

function renderHtmlReport(report) {
  const badgeColor = (status) =>
    ({ pass: '#166534', warn: '#92400e', fail: '#991b1b', info: '#1e40af' }[status] || '#374151');
  const badgeBg = (status) =>
    ({ pass: '#dcfce7', warn: '#fef3c7', fail: '#fee2e2', info: '#dbeafe' }[status] || '#f3f4f6');

  const heuristicRows = Object.values(report.scoring.perHeuristic)
    .map(
      (h) => `<tr>
        <td><strong>${escapeHtml(h.id)}</strong> — ${escapeHtml(h.name)}</td>
        <td><strong>${h.score}</strong>/100</td>
        <td>${h.pass}</td><td>${h.warn}</td><td>${h.fail}</td><td>${h.info}</td>
      </tr>`
    )
    .join('\n');

  const checkRows = report.checks
    .map(
      (c) => `<tr>
        <td>${escapeHtml(c.heuristic)}</td>
        <td><code>${escapeHtml(c.checkId)}</code><br>${escapeHtml(c.title)}</td>
        <td><span class="badge" style="color:${badgeColor(c.status)};background:${badgeBg(c.status)}">${escapeHtml(c.status.toUpperCase())}</span><br><small>${escapeHtml(c.severity)}</small></td>
        <td>${escapeHtml(c.evidence)}</td>
        <td>${escapeHtml(c.recommendation)}</td>
      </tr>`
    )
    .join('\n');

  const shotCards = report.screenshots
    .map(
      (s) => `<figure class="shot">
        <a href="${escapeHtml(s)}" target="_blank"><img src="${escapeHtml(s)}" alt="${escapeHtml(path.basename(s))}" loading="lazy"></a>
        <figcaption>${escapeHtml(path.basename(s))}</figcaption>
      </figure>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Usability Audit Report — ${escapeHtml(report.template)}</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; margin: 0; padding: 32px; background: #f8fafc; color: #0f172a; line-height: 1.5; }
    .wrap { max-width: 1200px; margin: 0 auto; }
    .header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 16px; background: #fff; padding: 24px; border-radius: 12px; border: 1px solid #e2e8f0; margin-bottom: 24px; }
    .score-box { text-align: right; }
    .score-num { font-size: 2.2rem; font-weight: 800; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin-bottom: 24px; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.92rem; }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 600; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-weight: 700; font-size: 0.78rem; }
    .shots { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px; }
    .shot { margin: 0; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; background: #fff; }
    .shot img { width: 100%; height: 180px; object-fit: cover; display: block; }
    .shot figcaption { padding: 8px 10px; font-size: 0.82rem; color: #475569; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="header">
      <div>
        <h1 style="margin:0 0 4px">Usability Audit: ${escapeHtml(report.template)}</h1>
        <div style="color:#475569">Generated ${escapeHtml(report.generatedAt)} · Viewports: 1356×690 (Desktop), 390×844 (Mobile)</div>
      </div>
      <div class="score-box">
        <div class="score-num">${report.scoring.overallScore} / 100</div>
        <div><strong>${escapeHtml(report.scoring.label)}</strong> · ${report.scoring.counts.pass} pass / ${report.scoring.counts.warn} warn / ${report.scoring.counts.fail} fail</div>
      </div>
    </div>

    <div class="card">
      <h2>Per-Heuristic Scores (H1–H10)</h2>
      <table>
        <thead><tr><th>Heuristic</th><th>Score</th><th>Pass</th><th>Warn</th><th>Fail</th><th>Info</th></tr></thead>
        <tbody>${heuristicRows}</tbody>
      </table>
    </div>

    <div class="card">
      <h2>Findings</h2>
      <table>
        <thead><tr><th>Heuristic</th><th>Check</th><th>Status</th><th>Evidence</th><th>Recommendation</th></tr></thead>
        <tbody>${checkRows}</tbody>
      </table>
    </div>

    <div class="card">
      <h2>Screenshots</h2>
      <div class="shots">${shotCards}</div>
    </div>

    <div class="card">
      <h2>Limitations</h2>
      <p>Automated DOM and interaction checks cannot evaluate content quality, brand voice, or real user task completion. Manual expert review and user testing remain necessary.</p>
    </div>
  </div>
</body>
</html>`;
}

async function auditTemplate(browser, template) {
  const reportDir = path.join(REPORTS_ROOT, template.name);
  const screenshotsDir = path.join(reportDir, 'screenshots');
  await fs.mkdir(screenshotsDir, { recursive: true });

  const inventory = [];
  for (const relFile of template.htmlFiles) {
    const html = await fs.readFile(path.join(template.serveRoot, relFile), 'utf8');
    inventory.push(inspectStaticHtmlInventory(html, relFile));
  }

  const { server, baseUrl } = await startStaticServer(template.serveRoot);
  const telemetry = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  const snapshots = { desktop: {}, mobile: {} };
  const probeResults = {};
  const screenshots = [];

  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        hasTouch: vp.hasTouch,
      });
      const page = await context.newPage();

      page.on('console', (msg) => {
        if (msg.type() === 'error') telemetry.consoleErrors.push(`[${vp.name}] ${msg.text()}`);
      });
      page.on('pageerror', (err) => {
        telemetry.pageErrors.push(`[${vp.name}] ${err.message}`);
      });
      page.on('requestfailed', (req) => {
        const url = req.url();
        telemetry.failedRequests.push({
          viewport: vp.name,
          url,
          status: 0,
          isLocal: url.startsWith(baseUrl),
        });
      });
      page.on('response', (res) => {
        if (res.status() >= 400) {
          const url = res.url();
          telemetry.failedRequests.push({
            viewport: vp.name,
            url,
            status: res.status(),
            isLocal: url.startsWith(baseUrl),
          });
        }
      });

      // Audit primary page + non-meta-refresh secondary HTML pages
      const testablePages = template.htmlFiles.filter((f) => {
        const inv = inventory.find((i) => i.file === f);
        return !inv?.metaRefresh;
      });
      const pagesToVisit = testablePages.length > 0 ? testablePages : ['index.html'];

      for (const relPage of pagesToVisit) {
        const targetUrl = `${baseUrl}/${relPage}`;
        await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
        await page.waitForTimeout(500);
        await autoScrollPage(page);

        const safeSlug = relPage.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
        const shotName = `${vp.name}-${safeSlug}.png`;
        await page.screenshot({ path: path.join(screenshotsDir, shotName) });
        screenshots.push(`screenshots/${shotName}`);

        snapshots[vp.name][relPage] = await collectDomSnapshot(page);

        if (relPage === 'index.html' || relPage === pagesToVisit[0]) {
          const probes = await runInteractiveProbes(page, template.name, vp, screenshotsDir);
          probeResults[vp.name] = probes;
          if (probes.menuScreenshot) screenshots.push(probes.menuScreenshot);
          for (const s of probes.slideScreenshots) screenshots.push(s);
        }
      }

      await context.close();
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  const audit = {
    template: template.name,
    generatedAt: new Date().toISOString(),
    viewports: VIEWPORTS.map((v) => `${v.name} (${v.width}x${v.height})`),
    inventory,
    checks: [],
    screenshots: Array.from(new Set(screenshots)),
  };

  evaluateAuditChecks(audit, template, inventory, snapshots, probeResults, telemetry);
  audit.scoring = computeScores(audit.checks);

  await fs.writeFile(path.join(reportDir, 'report.json'), JSON.stringify(audit, null, 2), 'utf8');
  await fs.writeFile(path.join(reportDir, 'report.md'), renderMarkdownReport(audit), 'utf8');
  await fs.writeFile(path.join(reportDir, 'report.html'), renderHtmlReport(audit), 'utf8');

  return audit;
}

async function main() {
  const args = process.argv.slice(2);
  const targetIdx = args.indexOf('--target');
  const targetArg = targetIdx !== -1 ? args[targetIdx + 1] : args.find((a) => !a.startsWith('-'));

  const templates = await discoverTemplates(targetArg);
  if (templates.length === 0) {
    console.error('No templates found to audit.');
    process.exit(1);
  }

  await fs.mkdir(REPORTS_ROOT, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const summaries = [];

  try {
    for (const template of templates) {
      console.log(`Auditing ${template.name} (${template.htmlFiles.join(', ')})...`);
      const report = await auditTemplate(browser, template);
      summaries.push({
        template: report.template,
        score: report.scoring.overallScore,
        label: report.scoring.label,
        counts: report.scoring.counts,
        perHeuristic: Object.fromEntries(
          Object.entries(report.scoring.perHeuristic).map(([k, v]) => [k, v.score])
        ),
        reportDir: `reports/${report.template}`,
      });
      console.log(
        `  -> Score: ${report.scoring.overallScore}/100 (${report.scoring.label}) | ` +
          `pass=${report.scoring.counts.pass}, warn=${report.scoring.counts.warn}, fail=${report.scoring.counts.fail}, info=${report.scoring.counts.info}`
      );
    }
  } finally {
    await browser.close();
  }

  await fs.writeFile(path.join(REPORTS_ROOT, 'summary.json'), JSON.stringify(summaries, null, 2), 'utf8');
}

main().catch((err) => {
  console.error('Audit failed:', err);
  process.exit(1);
});
