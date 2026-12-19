# Notifications, Moving Ticker & Automations Setup

This guide covers the persistent Administration Console Notification Centre, the moving Latest Updates ticker, notice banners, optional popup announcements, and event-driven automation rules introduced in Phase 3.

---

## 1. Database Migration

Apply the strictly additive Phase 3 migration before deploying:

```bash
# Local development (handled automatically by ensurePhase3SqliteSchema)
# Production Cloudflare D1:
npx wrangler d1 migrations apply salikram-cms-db --remote
```

Migration `migrations/0006_phase3_communication.sql` preserves all existing tables and rows and adds:
- Extended columns on `messages`, `newsletter_subscribers`, `newsletter_campaigns`, and `announcements`.
- New tables: `email_outbox`, `email_delivery_attempts`, `email_templates`, `admin_notifications`, `notification_reads`, `automation_rules`, `automation_executions`, and `rate_limits`.

---

## 2. Persistent Notification Centre

- Notifications are stored in `admin_notifications`, with per-administrator read and archive state stored in `notification_reads` so one administrator reading an alert does not dismiss it for another.
- The Administration Console top bar polls `/api/admin/notifications` every **45 seconds** only when the browser tab is visible (`document.hidden === false`), avoiding unnecessary D1 reads on the Cloudflare Workers Free plan.
- Supported categories include: `contact_message`, `comment`, `newsletter_subscriber`, `article_review`, `article_published`, `backup_completed`, `maintenance_*`, `ad_campaign_*`, `email_delivery_failed`, `integration_error`, and `storage_warning`.

---

## 3. Moving Latest Updates Ticker & Notice Banners

- **Seamless Infinite Marquee**: Uses pure CSS `@keyframes ticker-scroll-rtl` and `ticker-scroll-ltr` with a duplicate `aria-hidden` track (`tabIndex={-1}` on duplicate links), hover/focus pause, an accessible **Pause / Resume** button, mobile speed control, and automatic `prefers-reduced-motion: reduce` support.
- **Empty State**: Hides cleanly when disabled or when zero active announcements match.
- **Single Item**: Displays statically by default when only one update is active (`staticWhenSingle: true`).
- **Notice Banner Slots**: Supported above header, below header, below ticker, and above footer, with dismiss buttons and page targeting.
- **Popup Announcement**: **Disabled by default.** Supports scheduling, desktop/mobile visibility, Escape key dismissal, and versioned dismissal storage (`once_per_session`, `once_per_day`, `once_per_version`, `every_visit`).

---

## 4. Website Automations

Event-driven automation rules are managed in **Integrations → Website Automation Rules** (`automation_rules` table):
- Publishing an **article**, **video**, **gallery album**, or **document** triggers an idempotent auto-update announcement in the ticker and an admin notification.
- Draft content is **never** announced publicly.
- Unpublishing content hides its auto-generated ticker entry cleanly.
- Every execution is logged in `automation_executions` for auditability.
