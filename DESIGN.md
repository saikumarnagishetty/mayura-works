# MAYURA WORKS design system

An Indian peacock in a lamp-lit marble hall at night. The bird and the hall carry the richness;
type, forms and dashboards stay calm so people can read and work.

The values below live in `src/app/globals.css` (`@theme`). Use the names, not raw values.

## Colour

| Token | Value | Role |
| --- | --- | --- |
| `ink` | `#050706` | Midnight black. Page base, text on gold |
| `deep` | `#020e13` | Shade laid over the hall behind words |
| `ink-2` | `#06191c` | Panels, side navigation, footer on inner pages |
| `ink-3` | `#0a2a2d` | Raised surfaces: dialogs, menus |
| `peacock` | `#005f73` | Peacock blue. Fills, first founder panel |
| `emerald` | `#008f72` | Emerald. Fills, second founder panel |
| `sapphire` | `#1649a5` | Royal sapphire. Fills, third founder panel |
| `gold` | `#d4af37` | Champagne gold. The main action, focus rings, the current item |
| `ivory` | `#f5f2ea` | Text |
| `mute` | `#a7b8b4` | Supporting text (at least 7:1 on `ink-2`) |
| `teal`, `plume`, `azure` | `#58c7d2`, `#46c9a5`, `#8fb4ff` | The three feather colours when they have to be read as text |
| `alert` | `#ff9d8a` | Errors and overdue |
| `line` | `#8fd0cf2e` | Borders and dividers |

Shade behind text is always deep peacock, never grey, so the hall keeps its colour underneath.

## Type

| Face | Use |
| --- | --- |
| Marcellus, 400 | Headlines, names, page titles. Class `.display` with `-xl -lg -md -sm`. It has one weight; use size for emphasis |
| Jost, 400 to 600 | Everything else. Body is 18 px, dashboards 17 px. `.tnum` for figures |

Marcellus is drawn from letters cut in stone, so it belongs in the hall. Sentence case everywhere;
only the name MAYURA WORKS is in capitals. Lines stay under 75 characters.

`.foil` (gold leaf) is for the studio's name and the founders' initials. Nothing else wears it.

## Space and shape

- Spacing follows Tailwind's 4 px scale. Page width is `.wrap` (100 rem at most).
- Site buttons are pills with one sharp corner, the quill end of a feather.
- Dashboard panels have a 12 px radius, controls 8 px. No shadows, except a soft gold one under the main button.

## Components

- `.btn-gold` main action, once per view. `.btn-line` second action. `.text-link` in running text.
- `.field` is a line to write on (website forms). `.dfield` is a box (dashboards).
- `.panel`, `.dbtn`, `.dbtn-main`, `.dbtn-danger`, `.dtable` for dashboards.
- Focus is a 2 px gold outline. Targets are at least 44 px high on touch screens.

## Imagery

- The hall is `scripts/assets/build_palace.py`, rendered in Blender. The same render lights the bird, so its reflections match what is behind it.
- Each homepage scene is one floor of the hall. The first is bright; floors where people read are dim and soft.
- `public/textures/bay.webp` is the still for pages without 3D, such as sign-in.
- Founder panels show initials until a real photo is added. Never use a generated face.
- No icon set. Words are clearer here, and the only symbol is the three-eyed feather mark.

## Motion

One moment per scene, driven by scrolling or by the visitor's hand. Everything stops for people who
ask for reduced motion, who get still pictures of the same scenes.
