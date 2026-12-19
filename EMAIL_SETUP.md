# Email Setup & Provider Guide

This project separates email identities cleanly while keeping your existing Cloudflare Email Routing intact and avoiding hardcoded credentials or fake live delivery claims.

---

## 1. Authorised Email Identities

| Identity | Display Name | Email Address | Purpose | Default Reply-To |
| --- | --- | --- | --- | --- |
| Official | `Salikram Timalsina` | `info@salikramtimalsina.com.np` | Personal correspondence, replies to visitors, manual outreach | `info@salikramtimalsina.com.np` |
| Automated | `Salikram Timalsina Website` | `website@salikramtimalsina.com.np` | Automatic acknowledgments, contact alerts, confirmation & system alerts | `info@salikramtimalsina.com.np` |

The server enforces an allowlist — arbitrary unverified `From:` addresses are rejected.

---

## 2. Preserving Existing Cloudflare Email Routing

- Your existing Cloudflare Email Routing rule for `info@salikramtimalsina.com.np` continues to work unchanged.
- Private forwarding destination addresses are **never** stored in public config, returned in public API responses, or placed in frontend code.
- If you want website contact alerts forwarded to a specific verified mailbox, set the Worker secret `ADMIN_NOTIFICATION_EMAIL` manually via Wrangler (`wrangler secret put ADMIN_NOTIFICATION_EMAIL`).

---

## 3. Cloudflare Workers `send_email` Binding (Free Plan Notes)

`wrangler.toml` defines:

```toml
[[send_email]]
name = "EMAIL"
```

Important Free Plan / Cloudflare limitations:
1. Native Workers `send_email` can only deliver to **verified destination addresses** registered in Cloudflare Email Routing (it does not support arbitrary public visitor email addresses out of the box).
2. Therefore, the safe default configuration in `wrangler.toml` is `EMAIL_PROVIDER = "disabled"` and `EMAIL_SENDING_MODE = "disabled"`.
3. Once your destination address is verified in Cloudflare Dashboard → Email → Email Routing → Destination addresses, you may update `EMAIL_PROVIDER = "cloudflare_email"` and `EMAIL_SENDING_MODE = "verified_admin_only"` for real admin alerts.
4. For **arbitrary visitor auto-replies**, replies from `info@salikramtimalsina.com.np`, or **double opt-in confirmation emails**, configure an external transactional provider (see Section 4).
5. For **bulk newsletter campaigns**, configure an approved bulk email provider secret (`NEWSLETTER_PROVIDER_API_KEY`). Cloudflare Email Routing / `send_email` is **not** intended for bulk newsletters.

---

## 4. Optional External Transactional & Bulk Newsletter Providers

Set secrets in Cloudflare Workers (never in Git):

```bash
# Optional verified admin notification recipient
npx wrangler secret put ADMIN_NOTIFICATION_EMAIL

# Optional external transactional provider API key (e.g., Resend / Postmark / Brevo)
npx wrangler secret put EMAIL_PROVIDER_API_KEY

# Optional bulk newsletter provider API key
npx wrangler secret put NEWSLETTER_PROVIDER_API_KEY
```

Verify your domain DNS records (`SPF`, `DKIM`, and `DMARC`) with whichever provider you choose before enabling live sending.

---

## 5. Development Preview vs Production

- In local development (`npm run dev` / `/__preview/admin`), the provider automatically uses `development_preview`. Every outgoing message is clearly labelled **`PREVIEW ONLY — NO REAL EMAIL SENT`** and no real email leaves the machine.
- In production (`salikramtimalsina.com.np` / `admin.salikramtimalsina.com.np`), `development_preview` is **strictly blocked**. If no provider is configured, emails remain honestly marked `blocked_by_config` or `queued` instead of falsely claiming `sent`.

---

## 6. Optional Inbound Email Worker (Manual Setup)

`src/workers/index.ts` exports an optional `email()` handler (`handleInboundEmailWorker`) that:
- Prevents auto-reply loops (`Auto-Submitted`, `X-Auto-Response-Suppress`, mailer-daemon checks).
- Safely sanitizes and caps plain-text previews at `100 KB`.
- Deduplicates messages by `Message-ID`.
- Inserts incoming correspondence into the CMS `messages` & `admin_notifications` tables.

To enable inbound capture later:
1. In Cloudflare Dashboard → Email → Email Routing → Routing rules, add a custom rule targeting your Worker `salikram-timalsina-web` for `website@salikramtimalsina.com.np` (keep `info@salikramtimalsina.com.np` forwarding untouched or configure forwarding explicitly).
2. Verify loop protection using a test message from an external mailbox before relying on it for production inquiries.

---

## 7. Honest Capability Check

- Storing contact submissions, creating persistent admin notifications, composing drafts, and generating `ST-YYYYMMDD-NNNN` reference IDs work immediately once migration `0006_phase3_communication.sql` is applied.
- Live outbound email delivery requires **explicit manual configuration** of either verified Cloudflare `send_email` destinations or an external provider secret.
