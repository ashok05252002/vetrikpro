# Brand Studio

Sidebar → **Brand Studio**. Every signed-in employee makes their own Vetrik items; a role with
**Brand Studio → manage** (HR has it) can make them for anyone, print ID cards in bulk, make the
"Welcome new team member" post, and change the settings.

| Tab | What it makes |
| --- | --- |
| Profile picture | 1080×1080 PNG with the TEAM VETRIK or WE'RE HIRING frame |
| Email signature | HTML signature: Copy (rich text) or Download .html; also as a picture for Outlook: animated GIF (Chrome/Edge), sharp PNG, or Copy as image (still); set-up steps for Outlook, Gmail, Zoho |
| ID card | 2-page PDF (front, back), each page 54 × 86 mm; PNG of each side; HR: one PDF for many people |
| Posts | 1080×1350 PNG: "I've joined" (anyone, editable text), "Welcome new team member" (HR) |
| Digital card | The public page `/card/{slug}` with Call, WhatsApp, Email, Website, Save contact (vCard 3.0), Share |
| Downloads | The files in `public/brand-assets/downloads/<folder>`, for the folders in the manifest |
| Settings (HR) | Authorised signatory PNG, default dark/light, which templates are on |

## Where things are

- `public/brand-assets/` — the brand pack: `manifest.json`, `templates/`, `fonts/`, `logos/`, `downloads/`.
  Served publicly, because email apps load the signature banner without a login.
- `resources/brand-studio/` — the pack's README, build prompt, reference renderer and reference previews (not served).
- `resources/js/brand-studio/` — the renderer (`engine.ts`), fit and stack rules (`fit.ts`, tested in `fit.test.ts`), the makers.
- `app/Support/BrandStudio.php` — the data each template is filled with, from the employee record and the
  Configuration hub's company settings (the manifest's company values are used only where a setting is empty).
- `app/Http/Controllers/BrandStudio/` — the pages, the details/photo/settings saves, and the public card.

Data: `employees` gained `photo_path` (private disk), `blood_group`, `emergency_contact_name`,
`emergency_contact_phone`, `id_valid_till`, `card_slug`, `card_public`. Generated images are made in
the browser and never stored; a photo is stored only when the person says "Yes, save it".

## Adding or changing a template

1. Put the background image(s) under `public/brand-assets/templates/<folder>/`.
2. Add an entry to `templates` in `public/brand-assets/manifest.json`: `id`, `name`, `category`
   (`profile` or `social` appear in those tabs automatically), `size`, `export.filename`, and `layers`.
   Layer types: `fill`, `image` (`src`, or `field` for an uploaded image; `{variant}` in `src` becomes
   `dark`/`light`), `photo` (circle `cx`, `cy`, `r`, `userAdjust`), `text` (`text` | `field` | `template`
   with `{field}` placeholders; `editable: true` lets people change it), `stack` (text items laid out
   top to bottom with `gapAfter`), `qr`. Coordinates are pixels at the template's size; text `y` is the
   top of the text box. Fields available: see `fields` in the manifest.
3. Open `/brand-studio/check` (local only) to see every template drawn with the reference sample data.
   To compare a new template against a reference, add its preview to `resources/brand-studio/reference-previews/`
   as `prev_<id>.png` (or regenerate them with `python3 resources/brand-studio/reference/render_preview.py`).
4. No code change is needed for a new `profile` or `social` template.

Text fit rule: shrink from `fontSize` toward `minFontSize` to fit one line in `maxWidth`; only if that
fails, wrap onto up to `maxLines` lines at the largest size where every line fits. Words are never cut;
if even `minFontSize` cannot hold them, the text keeps shrinking.

## Tests

- `php artisan test --filter=BrandStudioTest` — permissions, own-only access, photo storage, public card, vCard, settings.
- `npm run test:js` — the fit rule and stack layout (vitest).

## Live server (nginx)

Add long caching for the brand assets inside the site's `server` block:

```nginx
location /brand-assets/ {
    expires 30d;
    add_header Cache-Control "public";
    try_files $uri =404;
}
```

The photo upload limit is 10 MB, so nginx `client_max_body_size` must be at least 11m for the photo save to work.
The email banner URL is built from `APP_URL`, which must be the public HTTPS address.
