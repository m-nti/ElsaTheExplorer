# Decisions (owner-delegated, 2026-11-22)

The owner delegated the remaining open decisions with one instruction: **best-in-class,
no shortcuts, no time or budget constraint.** These rulings are binding.

## D-01 â€” PWA: yes

Installable, offline-first. The collection shell, tokens/CSS/JS, the copy deck and the
already-viewed derivatives are cached; the app opens offline and shows the last known
catalogue with an "offline" state. No push notifications, no analytics, no background sync
of personal data. Update flow: new version detected â†’ quiet prompt â†’ reload on confirm.
Recorded in ADR-0009.

## D-02 â€” Chase card: `elsa-01` ("Blickkontakt-Expertin")

Placeholder for **Das HauptprÃ¤trait / The Portrait of Record** until the owner uploads and
selects the final portrait. Always holo, gold-glint keystone frame, keystone of the
PortrÃ¤tsaal set. `chase: true` in the manifest.

## D-03 â€” Epithets: yes, two surfaces

One epithet line appears on the **card back** and in the **reading-room meta line**. Not on
the card face â€” the face's zone budget belongs to photo, name, story and stats. Epithet copy
comes from `design/narrative/greek-origin.md` Â§2.

## D-04 â€” Capstone line (Greek origin)

Approved:
- DE: **"Drei Tage Fahrt, dann blieb sie. Die Sammlung ist vollstÃ¤ndig."**
- EN: **"Three days on the road, then she stayed. The collection is complete."**
Used on the Ehrenmensch certificate, under the name.

## D-04b â€” Collection naming: Die Sammlung / The Collection

The binder/collection entity is **Die Sammlung / The Collection**, not "Die Sammlung / The
Catalogue". Applies to the binder title, progress/completion copy, the tile location badge
("In der Sammlung" / "In the collection"), the series label (**Sammlung I** / **Collection I**),
and the capstone. "Sammlung/catalogue" survives only where it names the archival *concept*
(catalogue number, catalogue register, catalogue-certificate) â€” never the product entity.

## D-05 â€” Copy deck Â§12 closures

| Item | Ruling |
|---|---|
| Reset body | Keep the ratified `reset.body` verbatim; frames are covered by "RÃ¤ume samt Fortschritt" and are not named separately. |
| 50 % / 75 % outfit clauses | Approved: "Leselampe angezÃ¼ndet." / "Samtband gespannt." (reading lamp lit / velvet rope strung) |
| `demo.mixed` | "Ein paar Karten sind noch Platzhalter. Die echten Fotos kommen dazu, sobald sie da sind." / "A few cards are still placeholders. The real photos join them as they arrive." |
| `capstone.date` | "Eingetragen am {date}." / "Entered on {date}." |
| `stage.cta` register | Keep **"Pack Ã¶ffnen" / "Open a pack"** â€” neutral; expedition language belongs to Elsa, not the visitor. |
| `state.error.catalogue` | "Die Sammlung kommt gleich wieder." / "The collection will be back shortly." (no `!`) |

## D-06 â€” Gotcha Day ritual

Approved: **"Um zwei wird eine Kerze angezÃ¼ndet â€” die Stunde des Empfangs, sonst nichts."** /
"At two, a candle is lit â€” the hour of the reception, nothing else." No counter, no reward.

## D-07 â€” Provisional set assignment (build fixtures only)

Until the owner's editorial pass:

| Room | Provisional cards |
|---|---|
| Ruhesaal | img-0018, img-0132, img-0155, img-2092, img-9949 |
| AuÃŸenstelle Garten | 233a150f |
| Abfahrtsaal | â€” |
| Ballsaal | â€” |
| PortrÃ¤tsaal | **elsa-01 (chase)**, img-9319 |
| Wachsaal | img-2225, img-9454 |
| NeuzugÃ¤nge | everything unassigned |

These are sample data, not canon. The manifest's optional `set` field is authoritative;
unknown/absent â†’ NeuzugÃ¤nge.

## D-08 â€” Quality bar

No technical shortcuts. Full typed stack, real tests, real CI gates, PWA, image derivatives,
Standard+ accessibility. If a decision is between faster and better, choose better.

## D-09 â€” Domain

Assumed for now: **elsatheexplorer** (repo name). Confirm the public domain before deploy.

## D-10 - Contrast is advisory (owner decision, 2026-12-06)

The measured token contrast gate and axe's `color-contrast` rule are **advisory**: they
report failures and no longer fail the build. The Standard tier still targets 4.5:1 for
text and 3:1 for large/UI, and the report remains the evidence; the owner chooses what to
ship. The contrast library contract (`assertContrastPairs` throws on a bad pair), its
maths/negative tests and every non-contrast axe rule stay blocking. Scope: #156.
