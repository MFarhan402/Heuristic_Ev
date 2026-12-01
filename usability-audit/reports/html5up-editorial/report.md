# Usability Audit Report — html5up-editorial

- **Generated:** 2026-12-01T13:04:27.796Z
- **Overall Score:** **41 / 100 (Poor)**
- **Checks Summary:** 8 pass, 5 warn, 11 fail, 1 info

## 1. Template UI Inventory

| Page | Title | `<html lang>` | Meta Refresh | Menus | Slides | Popups/Dialogs | Timers | Forms | Links | Images |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `elements.html` | Elements - Editorial by HTML5 UP | *(missing)* | No | 1 | 0 | 0 | 0 | 2 | 69 | 15 |
| `generic.html` | Generic - Editorial by HTML5 UP | *(missing)* | No | 1 | 0 | 0 | 0 | 1 | 29 | 4 |
| `html5up-arcana/index.html` | Arcana by HTML5 UP | *(missing)* | No | 1 | 0 | 0 | 0 | 1 | 44 | 4 |
| `html5up-arcana/left-sidebar.html` | Left Sidebar - Arcana by HTML5 UP | *(missing)* | No | 1 | 0 | 0 | 0 | 1 | 45 | 1 |
| `html5up-arcana/no-sidebar.html` | No Sidebar - Arcana by HTML5 UP | *(missing)* | No | 1 | 0 | 0 | 0 | 1 | 37 | 1 |
| `html5up-arcana/right-sidebar.html` | Right Sidebar - Arcana by HTML5 UP | *(missing)* | No | 1 | 0 | 0 | 0 | 1 | 45 | 1 |
| `html5up-arcana/two-sidebar.html` | Two Sidebar - Arcana by HTML5 UP | *(missing)* | No | 1 | 0 | 0 | 0 | 1 | 53 | 1 |
| `index.html` | Editorial by HTML5 UP | *(missing)* | No | 1 | 0 | 0 | 0 | 1 | 42 | 10 |

## 2. Per-Heuristic Score (H1–H10)

| Heuristic | Score | Pass | Warn | Fail | Info |
| --- | ---: | ---: | ---: | ---: | ---: |
| **H1**: Visibility of System Status | 17/100 | 0 | 1 | 1 | 1 |
| **H2**: Match Between System and the Real World | 0/100 | 0 | 0 | 2 | 0 |
| **H3**: User Control and Freedom | 67/100 | 2 | 0 | 1 | 0 |
| **H4**: Consistency and Standards | 10/100 | 0 | 1 | 2 | 0 |
| **H5**: Error Prevention | 33/100 | 1 | 0 | 1 | 0 |
| **H6**: Recognition Rather Than Recall | 0/100 | 0 | 0 | 1 | 0 |
| **H7**: Flexibility and Efficiency of Use | 25/100 | 0 | 2 | 1 | 0 |
| **H8**: Aesthetic and Minimalist Design | 71/100 | 3 | 0 | 1 | 0 |
| **H9**: Help Users Recognize, Diagnose, and Recover from Errors | 90/100 | 2 | 1 | 0 | 0 |
| **H10**: Help and Documentation | 0/100 | 0 | 0 | 1 | 0 |

## 3. Detailed Findings

### [FAIL] H1-aria-live — Live status announcements (aria-live / role="status")
- **Heuristic:** H1: Visibility of System Status
- **Status:** fail (major)
- **Evidence:** Found 0 aria-live/status/alert regions on index.html (hasCarousel=false).
- **Recommendation:** Add an aria-live="polite" status region to announce slide changes, async actions, or form feedback to assistive technology.

### [INFO] H1-slide-indicator — Slide position indicator
- **Heuristic:** H1: Visibility of System Status
- **Status:** info (minor)
- **Evidence:** No multi-slide carousel detected on index.html.
- **Recommendation:** N/A for non-slideshow pages.

### [WARN] H1-aria-current — Current location marked with aria-current
- **Heuristic:** H1: Visibility of System Status
- **Status:** warn (minor)
- **Evidence:** Found 0 [aria-current] attribute(s); CSS .active nav items: 0.
- **Recommendation:** Set aria-current="page" on active navigation links and aria-current="true" on the active slide indicator.

### [FAIL] H2-html-lang — Valid <html lang> attribute on all pages
- **Heuristic:** H2: Match Between System and the Real World
- **Status:** fail (major)
- **Evidence:** Missing <html lang> on: elements.html, generic.html, html5up-arcana/index.html, html5up-arcana/left-sidebar.html, html5up-arcana/no-sidebar.html, html5up-arcana/right-sidebar.html, html5up-arcana/two-sidebar.html, index.html.
- **Recommendation:** Add lang="en" (or the appropriate BCP-47 language tag) to the <html> element of every HTML page.

### [FAIL] H2-plain-language — Plain-language labels, real copy, and descriptive titles
- **Heuristic:** H2: Match Between System and the Real World
- **Status:** fail (major)
- **Evidence:** Lorem/placeholder copy: true; symbol-only unlabeled controls: 0; generic/empty titles: none.
- **Recommendation:** Replace placeholder Latin copy with domain text, give every page a descriptive <title>, and clarify symbol-only controls.

### [FAIL] H3-esc-close — Escape key dismisses opened menus / modals
- **Heuristic:** H3: User Control and Freedom
- **Status:** fail (major)
- **Evidence:** Mobile menu opened=true, closedByEsc=false; modalFound=false, modalClosedByEsc=null.
- **Recommendation:** Bind the Escape key and a visible Close button to dismiss every drawer, menu, and modal dialog and return focus to the trigger.

### [PASS] H3-meta-refresh — No forced <meta http-equiv="refresh"> auto-redirects
- **Heuristic:** H3: User Control and Freedom
- **Status:** pass (critical)
- **Evidence:** Zero pages contain <meta http-equiv="refresh">.
- **Recommendation:** Remove <meta http-equiv="refresh"> immediate redirects or replace with user-initiated links and clear context.

### [PASS] H3-prev-back — Previous / Back navigation on multi-page flows
- **Heuristic:** H3: User Control and Freedom
- **Status:** pass (minor)
- **Evidence:** HTML pages in template: elements.html, generic.html, html5up-arcana/index.html, html5up-arcana/left-sidebar.html, html5up-arcana/no-sidebar.html, html5up-arcana/right-sidebar.html, html5up-arcana/two-sidebar.html, index.html.
- **Recommendation:** Ensure all subpages keep clear navigation links back to the home page.

### [FAIL] H4-color-contrast — WCAG AA color contrast (>= 4.5:1 normal, >= 3.0:1 large)
- **Heuristic:** H4: Consistency and Standards
- **Status:** fail (major)
- **Evidence:** 12 low-contrast element(s), e.g. <a> "Editorial by HTML5 UP" (3.61:1 < 4.5:1, rgb(127,136,143) on rgb(255,255,255)); <p> "A FREE AND FULLY RESPONSIVE SITE TE" (3.61:1 < 4.5:1, rgb(127,136,143) on rgb(255,255,255)); <p> "Aenean ornare velit lacus, ac variu" (3.33:1 < 4.5:1, rgb(127,136,143) on rgb(245,246,247)); <a> "LEARN MORE" (2.94:1 < 4.5:1, rgb(245,106,106) on rgb(255,255,255)).
- **Recommendation:** Darken light foreground text or increase background contrast so normal text reaches >= 4.5:1 and large text >= 3.0:1.

### [FAIL] H4-dead-links — No dead href="#" / empty links or broken anchors
- **Heuristic:** H4: Consistency and Standards
- **Status:** fail (major)
- **Evidence:** Found 28 dead href="#"/"#!" link(s) out of 35 visible links (e.g. "#", "#", "#", "#", "#") and 0 broken #anchor(s).
- **Recommendation:** Replace placeholder href="#"/"#!" links with real routes/sections or semantic <button> elements if they trigger in-page actions.

### [WARN] H4-link-vs-button — Consistent link (<a>) vs action button (<button>) semantics
- **Heuristic:** H4: Consistency and Standards
- **Status:** warn (minor)
- **Evidence:** 8 mismatch(es): <a href="#"> styled/acting as button ("LEARN MORE"); <a href="#"> styled/acting as button ("MORE"); <a href="#"> styled/acting as button ("MORE"); <a href="#"> styled/acting as button ("MORE").
- **Recommendation:** Use native <button type="button"> for UI controls (carousel dots, zoom pips, toggles, FAQ triggers) and <a> only for navigation.

### [PASS] H5-duplicate-menu — No duplicate or vague entries in visible navigation menus
- **Heuristic:** H5: Error Prevention
- **Status:** pass (minor)
- **Evidence:** Desktop visible nav items: 8; duplicates: none; vague labels: none.
- **Recommendation:** Keep visible menu labels unique, concise, and descriptive of their destination.

### [FAIL] H5-form-inputs — Form inputs use semantic types, labels, and required constraints
- **Heuristic:** H5: Error Prevention
- **Status:** fail (major)
- **Evidence:** Visible form fields: 1; required present: false; issues: Field <input name="query"> has no associated <label> or aria-label.
- **Recommendation:** Associate every form input with a <label>, use specific types (email, tel), and mark mandatory fields with required.

### [FAIL] H6-control-labels — Every visible interactive control has visible text or aria-label
- **Heuristic:** H6: Recognition Rather Than Recall
- **Status:** fail (major)
- **Evidence:** 6 unlabeled control(s): <a.icon.brands.fa-twitter>, <a.icon.brands.fa-facebook-f>, <a.icon.brands.fa-snapchat-ghost>, <a.icon.brands.fa-instagram>, <a.icon.brands.fa-medium-m>, <a.image>.
- **Recommendation:** Add visible text or descriptive aria-label attributes (e.g. "Go to slide 1", "Zoom level 3") to all icon-only controls and indicators.

### [WARN] H7-keyboard-shortcuts — Keyboard navigation & visible focus indicator
- **Heuristic:** H7: Flexibility and Efficiency of Use
- **Status:** warn (minor)
- **Evidence:** Tab focus tested: false; visible focus outline/ring: false; mobile overflow: false.
- **Recommendation:** Preserve clear :focus-visible styles and keyboard shortcuts where appropriate.

### [WARN] H7-skip-links — Skip-to-content link for keyboard efficiency
- **Heuristic:** H7: Flexibility and Efficiency of Use
- **Status:** warn (minor)
- **Evidence:** Skip link detected near top of DOM: false.
- **Recommendation:** Add a visually hidden "Skip to main content" link as the first focusable element in <body>.

### [FAIL] H7-touch-targets — Mobile touch targets >= 44x44px
- **Heuristic:** H7: Flexibility and Efficiency of Use
- **Status:** fail (major)
- **Evidence:** 24 undersized target(s) on 390x844: "Editorial by HTML5 UP" (337x28px), "icon brands fa-twitter" (17x18px), "icon brands fa-facebook-f" (10x18px), "icon brands fa-snapchat-ghost" (17x18px), "icon brands fa-instagram" (15x18px).
- **Recommendation:** Increase hit area / padding of mobile buttons, dots, and nav links to at least 44x44px.

### [PASS] H8-heading-hierarchy — Clean heading hierarchy (single H1, no skipped levels)
- **Heuristic:** H8: Aesthetic and Minimalist Design
- **Status:** pass (minor)
- **Evidence:** H1 count=1, emptyHeadings=0, skippedLevels=none.
- **Recommendation:** Use exactly one <h1> per page and nest headings sequentially (h1 -> h2 -> h3) without skipping levels.

### [PASS] H8-text-density — Balanced visible text density
- **Heuristic:** H8: Aesthetic and Minimalist Design
- **Status:** pass (minor)
- **Evidence:** Visible word count on index.html: 430 words; longest paragraph: 47 words.
- **Recommendation:** Keep copy scannable with concise paragraphs (< 80 words) and clear visual hierarchy.

### [PASS] H8-broken-images — All visible images load cleanly (no broken images)
- **Heuristic:** H8: Aesthetic and Minimalist Design
- **Status:** pass (critical)
- **Evidence:** All 10 <img> element(s) loaded cleanly (naturalWidth > 0).
- **Recommendation:** Fix broken image paths or bundle local fallback assets instead of unreliable external URLs.

### [FAIL] H8-missing-alt — Descriptive alt attributes on images
- **Heuristic:** H8: Aesthetic and Minimalist Design
- **Status:** fail (major)
- **Evidence:** Total images: 10; missing alt: 0; generic/empty content alt: 10 (images/pic10.jpg (empty alt="" on large 446x439 image), images/pic01.jpg (empty alt="" on large 402x248 image), images/pic02.jpg (empty alt="" on large 402x248 image)).
- **Recommendation:** Provide concise, meaningful alt text describing each content image (use alt="" only for purely decorative images).

### [PASS] H9-console-errors — Zero runtime console or uncaught page errors
- **Heuristic:** H9: Help Users Recognize, Diagnose, and Recover from Errors
- **Status:** pass (critical)
- **Evidence:** 0 console.error messages and 0 uncaught pageerror exceptions across desktop and mobile.
- **Recommendation:** Resolve all JavaScript runtime errors and console warnings before deployment.

### [PASS] H9-failed-requests — Zero failed network / asset requests
- **Heuristic:** H9: Help Users Recognize, Diagnose, and Recover from Errors
- **Status:** pass (minor)
- **Evidence:** Local failed/4xx-5xx requests: 0; external CDN failed requests: 0.
- **Recommendation:** Ensure every local asset returns HTTP 200 and external dependencies degrade gracefully.

### [WARN] H9-helpful-messages — Helpful error recovery and actionable states
- **Heuristic:** H9: Help Users Recognize, Diagnose, and Recover from Errors
- **Status:** warn (minor)
- **Evidence:** Form fields: 1; validation/label issues: 1.
- **Recommendation:** Provide clear inline validation messages on forms and ensure interactive buttons either perform an action or display helpful status.

### [FAIL] H10-help-hints — Visible help / FAQ / documentation or shortcut hints
- **Heuristic:** H10: Help and Documentation
- **Status:** fail (minor)
- **Evidence:** Help/FAQ section: false; working help links: 0 (total help-labeled links: 0); keyboard/gesture hints visible: false.
- **Recommendation:** Provide working Help/FAQ/Documentation destinations and subtle keyboard/navigation hints (e.g. "Use Arrow keys or swipe") near interactive widgets.

## 4. Captured Screenshots

- [desktop-elements-html.png](screenshots/desktop-elements-html.png)
- [desktop-generic-html.png](screenshots/desktop-generic-html.png)
- [desktop-html5up-arcana-index-html.png](screenshots/desktop-html5up-arcana-index-html.png)
- [desktop-html5up-arcana-left-sidebar-html.png](screenshots/desktop-html5up-arcana-left-sidebar-html.png)
- [desktop-html5up-arcana-no-sidebar-html.png](screenshots/desktop-html5up-arcana-no-sidebar-html.png)
- [desktop-html5up-arcana-right-sidebar-html.png](screenshots/desktop-html5up-arcana-right-sidebar-html.png)
- [desktop-html5up-arcana-two-sidebar-html.png](screenshots/desktop-html5up-arcana-two-sidebar-html.png)
- [desktop-index-html.png](screenshots/desktop-index-html.png)
- [mobile-elements-html.png](screenshots/mobile-elements-html.png)
- [mobile-menu-open.png](screenshots/mobile-menu-open.png)
- [mobile-generic-html.png](screenshots/mobile-generic-html.png)
- [mobile-html5up-arcana-index-html.png](screenshots/mobile-html5up-arcana-index-html.png)
- [mobile-html5up-arcana-left-sidebar-html.png](screenshots/mobile-html5up-arcana-left-sidebar-html.png)
- [mobile-html5up-arcana-no-sidebar-html.png](screenshots/mobile-html5up-arcana-no-sidebar-html.png)
- [mobile-html5up-arcana-right-sidebar-html.png](screenshots/mobile-html5up-arcana-right-sidebar-html.png)
- [mobile-html5up-arcana-two-sidebar-html.png](screenshots/mobile-html5up-arcana-two-sidebar-html.png)
- [mobile-index-html.png](screenshots/mobile-index-html.png)

## 5. Limitations

Automated DOM and interaction checks cannot evaluate domain content quality, brand voice, visual aesthetics, or real end-to-end user task success; findings should be paired with manual expert review and usability testing.
