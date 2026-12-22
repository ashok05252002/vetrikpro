# Build prompt: "Brand Studio" module for the Vetrik HRMS

Copy everything below the line into Claude Code, run from the root of the HRMS repo, with this folder (`vetrik-brand-studio/`) copied into the repo first (for example at `assets/brand-studio/`).

---

You are adding a **Brand Studio** module to our HRMS app. It lets every employee create and download their own Vetrik-branded items (profile picture, email signature, ID card, social posts, digital visiting card) from their HRMS profile, without design software. HR/admins can also generate them for any employee.

## 0. Before you write code
1. Read this repo first: stack, folder structure, auth and roles, how the employee profile is stored, how files and images are uploaded, the UI component library, routing, and how tests run. **Follow the existing conventions.** Don't add a new framework.
2. Read `assets/brand-studio/README.md`, `manifest.json`, and look at every image in `reference-previews/`. The previews are the target look; `reference/render_preview.py` is a working reference renderer (Python/Pillow) that shows exactly how the manifest is meant to be interpreted.
3. Write a short plan (files to add or change, data model changes, libraries you'll add) and show it to me before you start building.

## 1. The template engine (core)
Build one generic renderer that draws any template from `manifest.json`. **Do not hard-code the layouts.** Adding or changing a template must only need a manifest edit plus new background images.

- Render in the browser on an HTML `<canvas>` at the template's native `size` (e.g. 1080×1080). Show it scaled down responsively in the UI; export at full size.
- Load the brand fonts from `fonts/` with the `FontFace` API and `await document.fonts.ready` **before** drawing (League Spartan = headings, Inter = body). Text drawn before fonts load is a bug.
- Layer types (drawn in order):
  - `fill`: solid colour over the whole canvas.
  - `image`: a static image (`src`), or an uploaded one bound to a `field` (`fit: contain`, skip if `optional` and empty). `{variant}` in `src` is replaced with `dark` or `light`.
  - `photo`: the employee photo clipped to the `shape` (circle at `cx`, `cy`, `r`). When `userAdjust` is true the user can **drag to pan** and **zoom with a slider / pinch / mouse wheel**; minimum zoom = the photo fully covers the circle; default = centred cover. Respect EXIF orientation.
  - `text`: from `text` (static), `field` (employee data) or `template` (`{field}` placeholders). Use `x`, `y` (TOP of the text box), `align`, `maxWidth`, `font`, `weight`, `fontSize`, `color`, `letterSpacing`, `lineHeight`, `maxLines`, `minFontSize`, `hideIfEmpty`.
    **Fit rule:** first shrink from `fontSize` toward `minFontSize` to fit on ONE line; only if it still doesn't fit, wrap onto up to `maxLines` lines at the largest size where every line fits. Never overflow `maxWidth`, never cut words with "…".
  - `stack`: a vertical group starting at `y`, sharing `x` and `align`; each item's top = previous item's bottom + its `gapAfter`. This is how a two-line name pushes the role and ID lines down.
  - `qr`: QR code of the bound field (`size`, `color`, `background`, `errorCorrection`), drawn crisp (no blur when scaled).
- Text marked `editable: true` (e.g. the "I've joined" sentence) is pre-filled but the user can edit it before downloading.
- Write unit tests for the fit rule and stack layout, plus a visual check: render each template with the same sample data used in `reference/render_preview.py` and compare against `reference-previews/` (small anti-aliasing differences are fine; positions and sizes must match).

## 2. Features
### 2.1 Profile picture maker
Templates `profile-frame-team` and `profile-frame-hiring`. The user uploads a photo (or uses their HRMS profile photo), adjusts pan/zoom, previews, and downloads a 1080×1080 PNG. Name the file per `export.filename`.

### 2.2 Email signature generator
- Fill `templates/email-signature/signature.html` (`{{fullName}}`, `{{designation}}`, `{{phone}}`, `{{phoneDigits}}` = digits with + for `tel:`, `{{email}}`, `{{bannerUrl}}`).
- Serve the banner images from a **public HTTPS URL** in our app (for example `/brand-assets/email/banner-dark.gif`). Email clients can't load images that need a login.
- Dark (animated GIF) and light (PNG) variants.
- Buttons: **Copy signature** (copy as rich text using `ClipboardItem` with `text/html` plus a plain-text fallback), **Download .html**, plus a "How to add it" panel with steps for Outlook (web and desktop), Gmail and Zoho Mail.
- Show a live preview. Escape all user values in the HTML.

### 2.3 ID card generator
- Template `id-card`, front and back, `dark` and `light` variants.
- Prefill from the employee profile. Fields that don't exist yet in our data model (`bloodGroup`, `emergencyContact`, `validTill`) get added as **optional** profile fields (with a migration) that the employee or HR can fill.
- The QR on the back points to the employee's digital visiting card URL (2.5).
- The authorised signatory image comes from Brand Studio settings (admin uploads one transparent PNG). Empty means a blank line, as in the preview.
- Export **one PDF** with page 1 = front and page 2 = back, each exactly **54 × 86 mm** with the 638×1016 px image placed at 300 dpi. Also offer PNG of each side.
- HR/admin: select several employees, generate a single PDF of all cards (two pages each), for the ID card printer.

### 2.4 Social post makers
- `post-i-joined` (any employee) and `post-new-team-member` (HR/admin only, flagged `adminOnly`). Download PNG 1080×1350.

### 2.5 Digital visiting card (public page)
- Public route, for example `/card/:slug` (slug = short readable id, not the database id). Mobile-first, Vetrik colours and fonts, logo at top, photo, name, role, and buttons: **Call**, **WhatsApp** (`https://wa.me/<digits>`), **Email**, **Website**, **Save contact** (generates a `.vcf` vCard 3.0: name, org "Vetrik Solution Private Limited", title, phone, email, website, work address), **Share** (Web Share API, fallback copy link).
- The employee chooses which fields are public (phone, WhatsApp, email). Default: work email and company phone only.
- If the employee is deactivated in HRMS, the page shows "This person is no longer with Vetrik" with the company contact details instead.
- Add basic Open Graph tags so the link previews nicely on WhatsApp.

### 2.6 Downloads tab
- List the files in `downloads/` grouped by folder (logos, meeting backgrounds, wallpapers, LinkedIn, guides), with thumbnails and download buttons. Read the folder list from `manifest.json` → `downloads.folders`.

## 3. UI
- New sidebar item **Brand Studio** with tabs: Profile picture · Email signature · ID card · Posts · Digital card · Downloads.
- Each maker has a left panel (inputs: photo upload + pan/zoom, variant toggle dark/light, editable fields) and a right live preview, plus a primary **Download** button. It must work on a phone (stacked layout, pinch-zoom on the photo).
- Use our brand colours from `manifest.json` → `brand.colors` for this module's accents.
- Loading states while fonts and images load, and clear errors (photo too small, wrong file type, max 10 MB, JPG/PNG/WebP/HEIC if our stack supports it).

## 4. Permissions and data
- Employees: only their own items. HR/admin: any employee, bulk ID cards, the new-team-member post, and Brand Studio settings (signature image, default variant, which templates are enabled).
- Don't store generated images on the server unless the user saves them. If the user uploads a new profile photo here, ask whether to also update their HRMS profile photo.
- Serve template assets and fonts from the app (no external CDNs), with long cache headers.

## 5. Done means
- All templates render to match `reference-previews/` with real employee data, including a very long name (test: "Arunachallampillai Chenbagavelli Maharasi").
- Downloads have the exact pixel sizes and PDF page size stated in the manifest.
- Copy-to-clipboard signature pastes correctly into Gmail and Outlook web.
- The public card page works on a phone and "Save contact" adds the contact on Android and iPhone.
- Tests pass, and a short `docs/brand-studio.md` explains how to add a new template (drop images in `templates/`, add an entry to `manifest.json`).

Work in small steps, run the app and tests after each feature, and show me the result (screenshots of each maker) before moving on.
