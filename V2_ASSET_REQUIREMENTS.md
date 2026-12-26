# Asset Requirements — Salikram Timalsina — Digital Space v1.0.0

This website ships with all **50 permanent personal photographs, brand marks, video clips, and posters** already bundled under `public/assets/salikram/`. See [`ASSETS.md`](./ASSETS.md) for the full folder breakdown.

## Replacing or Extending Assets via CMS

You do not need to edit code or overwrite files in `public/assets/salikram/` to update visuals:

1. Open **CMS → Site Identity** (or **Website Designer**).
2. On any slot, click **Replace Image** / **Media Library** to upload a custom image to Cloudflare R2.
3. Click **Hide** to suppress a slot cleanly without deleting the original built-in template asset.
4. Click **Restore Original** at any time to revert to the built-in `/assets/salikram/...` image.

## Recommended Dimensions

| Slot | Recommended Size | Format |
|------|------------------|--------|
| Circular Portrait Logo / Avatar | `512 × 512 px` | PNG / WebP |
| Favicon / Apple Touch Icon | `64 × 64 px` / `180 × 180 px` | PNG |
| Welcome / Hero Desktop Backdrop | `1920 × 1080 px` (16:9) | WebP / JPG |
| Welcome / Login Mobile Backdrop | `1080 × 1920 px` (9:16) | WebP / JPG |
| Page Header Banners | `1920 × 640 px` (3:1) | WebP / JPG |
| Personal Portraits | `800 × 1000 px` (4:5) | WebP / JPG |
| Social Sharing (OpenGraph) | `1200 × 630 px` | WebP / JPG |
| Ambient Video + Poster | 720p MP4 (muted, `preload="none"`) + WebP poster | MP4 + WebP |
