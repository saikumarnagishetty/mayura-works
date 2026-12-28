# MAYURA WORKS

A cinematic 3D website for the agency, a founder dashboard at `/admin`, and a client portal at `/client`.

Built with Next.js, TypeScript, Tailwind CSS, React Three Fiber, GSAP, Lenis and Motion. It runs on Cloudflare: Workers, D1 and Workers KV.

## See it on Windows

Install [Node.js](https://nodejs.org) 22.18 or newer, then double-click `start-mayura.bat`.

The first start takes a few minutes because it installs the packages and builds the site. It uses a private database on your own computer, in the `.local` folder, separate from the online one. Nothing is sent anywhere, and emails are saved as files in `.local\outbox`.

To look around with made-up records, run this on a fresh copy:

```powershell
npm run local -- --sample
```

The sample logins are at the top of `scripts/local/sample-data.mjs`. They exist only in the local database.

## Put it online

Follow [docs/SETUP.md](docs/SETUP.md): email, Cloudflare and the first founder login.

## Commands

| Command | What it does |
| --- | --- |
| `npm run local` | Everything on this computer, with a local database |
| `npm run local -- --fast` | The same, but the built version visitors get |
| `npm run cloudflare:deploy` | Puts it online, or updates it |
| `npm run founder:create -- "Full Name" email` | Creates a founder login (add `--local` for the local database) |
| `npm test` | Tests the database access rules and the PDF fonts |
| `npm run typecheck`, `npm run lint` | Code checks |
| `npm run assets` | Rebuilds the 3D models and textures (needs Blender) |

## Where things are

| Folder | Contents |
| --- | --- |
| `src/app` | Pages, dashboards, server actions and downloads |
| `src/three` | The 3D scene |
| `src/content` | Services, concepts and default website text |
| `db/migrations` | Tables and business rules |
| `src/lib/db` | The database code, logins, and who can see what (`rules.ts`) |
| `scripts/assets` | The scripts that make the peacock, hall and feathers |
| `scripts/local` | The local database and sample records |
| `DESIGN.md` | Colours, type and design rules |

## 3D quality

The site picks a version by itself. Good laptops get the full scene, phones a lighter one, and still pictures appear when there is no WebGL, or the visitor asks for reduced motion or data saving. To force one, add `?quality=high`, `?quality=lite` or `?quality=static` to the address.

On a laptop with two graphics chips, such as an HP Victus, set your browser to "High performance" in Windows Settings > System > Display > Graphics. Otherwise Windows may run the scene on the slower chip.

## Good to know

- The Idea Lab projects are concepts, and are labelled that way. The site contains no invented clients, testimonials or revenue.
- Founder panels show initials until you upload real photos.
- Invoice PDFs support English letters only. Telugu text in an invoice prints as question marks.
- The privacy policy and terms are starting drafts. Have someone qualified read them before launch.

## Licences

The peacock, hall, feathers and textures were made for this project by the scripts in `scripts/assets`. The fonts, Marcellus and Jost, use the SIL Open Font License. The Draco and Basis decoders in `public/decoders` use the Apache 2.0 licence. The Basis one is changed by `scripts/assets/basis-decoder.mjs` so that it runs under the site's security policy.
