# Version 2.0 — CMS Management Guide

The Administration Console preserves all **24 existing V1 modules** and adds **8 new V2 modules** under the deep-navy sidebar (`CORE` and `EDITORIAL & V2`).

## New V2 Administration Modules
| Module | Key | Purpose |
|---|---|---|
| **Version Manager** | `version-manager` | Compare V1.0 Classic and V2.0 Himalayan Editorial, preview V2, confirm and publish V2 live, schedule a launch timestamp (Asia/Kathmandu), cancel schedule, or roll back instantly to V1.0. |
| **Welcome & Clock** | `v2-welcome` | Edit Welcome screen English/नेपाली eyebrow, headline, subtitle, CTA label, backdrop/portrait/signature URLs, visibility toggles, and visitor clock/weather defaults (`device` local timezone vs fixed timezone override, 12h/24h, Bikram Sambat, Nepali numerals). |
| **Literature** | `literature` | Full CRUD for Nepali & English poems, ghazals, muktaks, essays, stories, featured work flag, quote highlight, cover image, and draft/published status. |
| **Travel Diaries** | `travel` | Manage destinations (name EN/NE, province, coordinates for the interactive Nepal SVG map, altitude, duration, difficulty, itinerary steps, budget breakdown, photos, video link). |
| **Social Wall** | `social-wall` | Curate posts from Instagram, YouTube, TikTok, X, Facebook, and LinkedIn with platform tags, captions, thumbnails, and outbound links. |
| **Guestbook** | `guestbook` | Review, approve, hide, or delete visitor guestbook notes submitted through `/contact` (Turnstile-protected; notes never appear publicly until approved). |
| **Life Lately** | `life-lately` | Manage Picture Quote of the Day, Currently Reading items (with progress %), Listening Lately tracks, On This Day memories, and Favourite Places. |
| **Languages** | `languages` | Search and override any English or नेपाली interface label stored in `V2_BASE_DICT` without changing code. |

## Existing V1 Modules (Fully Preserved)
Dashboard (`overview`), Home Manager (`home-manager`), Articles Manager (`articles`), Pages Manager (`pages`), Videos (`videos`), Gallery (`gallery`), Documents (`documents`), Media Library (`media`), Comments (`comments`), Template Editor (`template-editor`), Announcements (`announcements`), Analytics (`analytics`), Advertisements (`ads`), SEO & Redirects (`seo`), Messages & Email (`messages`), Newsletter (`newsletter`), Users & Roles (`users`), Integrations (`integrations`), Maintenance Centre (`maintenance`), Backup & Restore (`backup`), Security (`security`), Activity Logs (`activity-logs`), General Settings (`settings`), and My Profile (`profile`).

## Timezone Rules
- **Admin Console schedules, reports, and email automation**: `Asia/Kathmandu` (NPT, UTC+05:45).
- **Public visitor clock (V2 header & Welcome screen)**: Visitor's **device local timezone** by default, switchable to a fixed timezone inside **Welcome & Clock**.
