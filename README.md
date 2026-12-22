# Salikram Timalsina — Digital Space

Official personal website and administration console (`IAMSALIKRAM`, Version `1.0.0`).

- **Public Website**: `https://salikramtimalsina.com.np`
- **Administration Console**: `https://admin.salikramtimalsina.com.np`
- **Media Domain**: `https://media.salikramtimalsina.com.np`
- **Official Correspondence**: `info@salikramtimalsina.com.np`
- **Automated Email**: `website@salikramtimalsina.com.np`

See [DIGITAL_SPACE_1_0_0.md](./DIGITAL_SPACE_1_0_0.md) for the official Version 1.0.0 architecture summary, preserved Cloudflare infrastructure, and CMS publishing workflow.

## Verification Commands
```bash
npm run lint
npm run build
npx --yes tsx --test tests/unit/*.test.ts
node tests/verify-app.mjs
npx wrangler deploy --dry-run
```
