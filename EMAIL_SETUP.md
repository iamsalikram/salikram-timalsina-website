# Email Setup & Runtime Configuration Guide (Phase 3.1)

This guide documents the exact accepted values, Cloudflare secret placement, provider limits, and all seven supported email operating scenarios for `salikramtimalsina.com.np` and `admin.salikramtimalsina.com.np`.

No private credentials, forwarding addresses, or API keys are committed to Git or exposed in public API responses.

---

## 1. Authorised Email Identities

| Identity | Display Name | Email Address | Purpose | Default Reply-To |
| --- | --- | --- | --- | --- |
| Official | `Salikram Timalsina` | `info@salikramtimalsina.com.np` | Official replies, manual correspondence, visitor replies | `info@salikramtimalsina.com.np` |
| Automated | `Salikram Timalsina Website` | `website@salikramtimalsina.com.np` | Contact acknowledgments, admin alerts, newsletter double opt-in confirmations, system alerts | `info@salikramtimalsina.com.np` |

The server strictly enforces this sender allowlist and rejects arbitrary unverified `From:` addresses.

---

## 2. Exact Accepted Runtime Values & Where to Set Them

| Variable / Secret | Where Set | Accepted Values | Purpose |
| --- | --- | --- | --- |
| `EMAIL_PROVIDER` | `wrangler.toml` `[vars]` | `disabled` \| `development_preview` (local dev only) \| `cloudflare_email` \| `external_transactional` | Selects the server-side email transport ceiling |
| `EMAIL_SENDING_MODE` | `wrangler.toml` `[vars]` | `disabled` \| `development_preview` (local dev only) \| `verified_admin_only` \| `transactional_enabled` \| `external_provider_enabled` | Controls maximum outbound capability ceiling |
| `ADMIN_NOTIFICATION_EMAIL` | **Cloudflare Secret** (`wrangler secret put`) | Verified destination email address | Private recipient for admin alerts and `Test Administrator Email` (never exposed publicly) |
| `OFFICIAL_EMAIL_FROM` | `wrangler.toml` `[vars]` | `info@salikramtimalsina.com.np` | Authorised official sender identity |
| `AUTOMATED_EMAIL_FROM` | `wrangler.toml` `[vars]` | `website@salikramtimalsina.com.np` | Authorised automated website sender identity |
| `EMAIL_REPLY_TO` | `wrangler.toml` `[vars]` | `info@salikramtimalsina.com.np` | Default Reply-To address on automated emails |
| `CONTACT_RECIPIENT_EMAIL` | `wrangler.toml` `[vars]` | `info@salikramtimalsina.com.np` | Public contact correspondence inbox address |
| `EXTERNAL_EMAIL_API_KEY` (alias: `EMAIL_PROVIDER_API_KEY`) | **Cloudflare Secret** (`wrangler secret put`) | Provider API key | API key for external transactional provider |
| `EXTERNAL_EMAIL_ENDPOINT` | **Cloudflare Secret** or `[vars]` | HTTPS provider endpoint URL | Endpoint for external transactional email delivery |
| `NEWSLETTER_PROVIDER_API_KEY` | **Cloudflare Secret** (`wrangler secret put`) | Bulk provider API key | API key for approved bulk newsletter delivery |

### Strict Precedence Rules

- Explicit `EMAIL_SENDING_MODE = "disabled"` or `EMAIL_PROVIDER = "disabled"` **always disables outbound sending** regardless of CMS settings.
- Invalid or contradictory combinations (for example `EMAIL_PROVIDER = "cloudflare_email"` with `EMAIL_SENDING_MODE = "external_provider_enabled"`) fail safely to `disabled` and show a configuration warning in **Integrations**.
- `development_preview` is **strictly blocked in production** from both environment variables and CMS settings.
- Administration Console toggles can **only restrict** delivery (e.g., downgrade `transactional_enabled` → `verified_admin_only` or `disabled`). They can never expand beyond the environment ceiling.

---

## 3. All Seven Supported Operating Scenarios

### Scenario 1 — Disabled (Safe Fail-Closed Fallback)
- **Where:** `wrangler.toml` `[vars]`
- **Values:**
  - `EMAIL_PROVIDER = "disabled"`
  - `EMAIL_SENDING_MODE = "disabled"`
- **Behavior:** Contact submissions are stored in D1 with `ST-YYYYMMDD-NNNN` reference numbers and persistent unread admin notifications. Outbound emails are logged as `blocked_by_config`. Newsletter signups remain `pending` (never auto-verified). Resending confirmation returns: `"Email delivery is not configured. Confirmation has not been sent."`

### Scenario 2 — Development Preview (Local Only)
- **Where:** Local `.env` / dev defaults (`NODE_ENV !== "production"`)
- **Values:**
  - `EMAIL_PROVIDER = "development_preview"`
  - `EMAIL_SENDING_MODE = "development_preview"`
- **Behavior:** Captures emails locally in the preview outbox labeled **`PREVIEW ONLY — NO REAL EMAIL SENT`**. Strictly blocked in production.

### Scenario 3 — Verified Admin Notifications (Cloudflare Free Plan)
- **Where:** `wrangler.toml` `[vars]` + **Cloudflare Secret**
- **Values:**
  - `EMAIL_PROVIDER = "cloudflare_email"`
  - `EMAIL_SENDING_MODE = "verified_admin_only"`
  - Secret: `npx wrangler secret put ADMIN_NOTIFICATION_EMAIL`
  - Binding: `[[send_email]] name = "EMAIL"` (already configured)
- **Behavior:** Sends real contact alerts and `Test Administrator Email` checks solely to verified destination addresses via native `cloudflare:email` `EmailMessage`. Visitor auto-replies, arbitrary manual sends, confirmation links, and bulk newsletters are cleanly blocked without retrying.
- **Note:** Empty destination allowlists **block** delivery rather than allowing arbitrary recipients.

### Scenario 4 — Transactional Visitor Replies (Cloudflare Email Sending Upgraded)
- **Where:** `wrangler.toml` `[vars]` + **Cloudflare Secret**
- **Values:**
  - `EMAIL_PROVIDER = "cloudflare_email"`
  - `EMAIL_SENDING_MODE = "transactional_enabled"`
  - Secret: `npx wrangler secret put ADMIN_NOTIFICATION_EMAIL`
- **Behavior:** Enables native `send_email` delivery for contact acknowledgments, official manual replies, and double opt-in newsletter confirmation emails. Bulk newsletters remain blocked.

### Scenario 5 — External Transactional Email Provider (Resend — Currently Active in `wrangler.toml`)
- **Where:** `wrangler.toml` `[vars]` + **Cloudflare Secrets**
- **Values:**
  - `EMAIL_PROVIDER = "external_transactional"`
  - `EMAIL_SENDING_MODE = "external_provider_enabled"`
  - Secret: `npx wrangler secret put EXTERNAL_EMAIL_API_KEY` (or `EMAIL_PROVIDER_API_KEY`)
  - Secret: `npx wrangler secret put EXTERNAL_EMAIL_ENDPOINT`
  - Secret: `npx wrangler secret put ADMIN_NOTIFICATION_EMAIL`
- **Behavior:** Delivers admin alerts, visitor auto-replies, manual correspondence, and double opt-in newsletter confirmation emails through your external transactional API. Verify `SPF`, `DKIM`, and `DMARC` records for `salikramtimalsina.com.np` first.

### Scenario 6 — Bulk Newsletter Provider
- **Where:** **Cloudflare Secret** + Administration Console (**Newsletter Centre**)
- **Values:**
  - Secret: `npx wrangler secret put NEWSLETTER_PROVIDER_API_KEY`
  - Admin Console: Toggle **Bulk Newsletter Provider** status in Newsletter settings
- **Behavior:** Cloudflare Email Routing and `send_email` are **not** intended for bulk newsletters. Configure a dedicated bulk provider before dispatching campaigns to verified subscribers.

### Scenario 7 — Optional Inbound Email Sync (Manual Cloudflare Setup)
- **Where:** Cloudflare Dashboard → Email → Email Routing → Routing Rules
- **Code:** `src/workers/index.ts` exports `email()` invoking `handleInboundEmailWorker`.
- **Setup:** Keep your existing forwarding rule for `info@salikramtimalsina.com.np` untouched. Optionally route `website@salikramtimalsina.com.np` to the `salikram-timalsina-web` Worker. Loop protection (`Auto-Submitted`, `Precedence`, `X-Loop`), `Message-ID` deduplication, and 100 KB plain-text sanitization are enabled automatically.

---

## 4. Newsletter Double Opt-In & Token Security

- Confirmation emails use:
  - **From:** `Salikram Timalsina Website <website@salikramtimalsina.com.np>`
  - **Reply-To:** `info@salikramtimalsina.com.np`
  - **Subject:** `Confirm Your Newsletter Subscription`
  - **CTA:** `Confirm My Subscription`
- Confirmation tokens are cryptographically random, **expire** (default `48` hours, configurable `1–168` hours in Admin settings), and are **single-use** (`confirmation_token` is cleared upon confirmation).
- Expired links return HTTP `410` with a helpful message; invalid or already-used links return HTTP `404`.
- Pending subscribers never get auto-verified when email delivery is disabled or unavailable.
- Unsubscribing strictly requires the subscriber's personal `unsubscribe_token` (`POST /api/public/newsletter/unsubscribe` with `{ token }`). Email-only requests return HTTP `400`; invalid tokens return HTTP `404`; repeated unsubscribes with a valid token succeed safely.

---

## 5. Preserving Existing Cloudflare Infrastructure

- Existing forwarding for `info@salikramtimalsina.com.np` remains untouched.
- Public endpoints (`/api/public/bootstrap` normal & maintenance, `/api/admin/public-preview`) serialize only an explicit public allowlist (`serializePublicSiteSettings`), excluding `communication`, `integrations`, `templateDraft`, `templateHistory`, `articleDefaults`, admin destination emails, credentials, and tokens.
