# Vetrik Brand Studio – design pack

Everything the HRMS "Brand Studio" module needs. Give `BUILD_PROMPT.md` to Claude Code.

| Folder / file | What it is |
| --- | --- |
| `manifest.json` | Every template: canvas size, layers, photo slots, text slots (font, size, colour, position), print size, export names, brand colours, fonts, company details |
| `templates/profile-frame/` | TEAM VETRIK and WE'RE HIRING frames (1080×1080, transparent centre) |
| `templates/id-card/` | ID card front and back, dark and light (638×1016 px = 54×86 mm at 300 dpi), no text: the app adds name, photo, QR etc. |
| `templates/posts/` | "Welcome new team member" and "I've joined Team Vetrik" backgrounds (1080×1350) |
| `templates/email-signature/` | Signature HTML with {{placeholders}}, dark animated GIF banner, light PNG banner |
| `fonts/` | League Spartan (headings) and Inter (body), free OFL licence |
| `logos/` | Vector logos and icons (SVG) |
| `downloads/` | Ready files for the Downloads tab: logo PNGs, meeting backgrounds, wallpapers, LinkedIn banners, brand guides |
| `reference-previews/` | What each template must look like when filled (sample data) |
| `reference/render_preview.py` | Reference renderer: `python3 reference/render_preview.py` regenerates the previews from the manifest (needs Pillow + qrcode) |

Coordinates: pixels at the template's native size; text `y` = top of the text box. See `manifest.json` → `units` for the stack and text-fit rules.
