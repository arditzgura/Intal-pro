# Detyrë për Claude Code – INTAL PRO: dizajn i ri për faturën e printerit 80mm

Përditëso pamjen e faturës që printohet në **printerin termik 80mm**. Të dhënat që shfaqen
mbeten **të njëjtat** si sot; ndryshon vetëm dizajni. Mos prek faturën A4 (as template-in klasik,
as "Intal v2").

## Skedarët e gatshëm (në këtë folder)
- `receipt-80mm.js` – `renderReceipt80(invoice, options)` → string HTML i faturës 80mm. Pa varësi.
- `receipt-80mm.css` – stilet (klasat me prefiks `.r80-`), vetëm e zezë, me `@page { size: 80mm auto; margin: 0 }`.
- `assets/intal-logo-black.png` – logoja "intal® UNDERWEAR" në të zezë, transparente.
- `preview.html` – të 3 rastet e pjesës së totaleve, me artikujt e faturës #4005.

## Çfarë duhet bërë
1. **Gjej** në projekt kodin që gjeneron dhe printon faturën 80mm sot (ajo me "INTAL ALBANIA", "MBETJA", "✕ PA PAGUAR").
2. **Kopjo** skedarët në një vend të përshtatshëm (p.sh. `src/invoice-templates/receipt-80mm/`) dhe rregullo path-in e logos (`options.company.logoUrl`) që të ngarkohet edhe në dritaren e printimit.
3. **Zëvendëso** HTML/CSS-në ekzistuese të faturës 80mm me `renderReceipt80`. Ruaj rrjedhën ekzistuese të printimit (butonin, dritaren, `window.print()` etj.); ndrysho vetëm pamjen.
   - Nëse preferon ta mbash të vjetrën si rezervë: shto cilësimin "Pamja e faturës 80mm": "Klasike" / "Intal 80mm (e re)", me parazgjedhje "Intal 80mm (e re)".
4. **Mapping i të dhënave** (përdor saktësisht vlerat që faturës 80mm i jep sot aplikacioni):

| Fusha | Në faturë | Nga ku |
|---|---|---|
| `number` | FATURË NR. | nr. i faturës, pa "#" |
| `date` | DATA | data e faturës |
| `client.name`, `client.city` | KLIENTI: JONA · Tiranë | emri dhe qyteti i klientit |
| `loyaltyPoints` | PIKË | gjendja e pikëve të klientit |
| `items[]` → `name, qty, price, total?` | ARTIKULLI · SASIA · ÇMIMI · SHUMA | artikujt e faturës |
| `previousBalance` | GJENDJA | borxhi i papaguar i klientit **para** kësaj fature (0 nëse s'ka) |
| `grandTotal` | GJITHËSEJ (sot quhet "SHUMA") | e njëjta vlerë që shfaqet sot si SHUMA (= artikujt + gjendja). Nëse mungon, llogaritet vetë |
| `paid` | PAGUAR | pagesa |
| `due` | MBETJA | e njëjta vlerë që shfaqet sot si MBETJA (ose grandTotal − paid) |

5. **Pjesa e totaleve ka 3 raste** (i trajton vetë `renderReceipt80`, mjafton të kalosh të dhënat e sakta):

| Rasti | Kur | Rreshtat që shfaqen | Statusi |
|---|---|---|---|
| 1 | pa gjendje të mëparshme, nuk paguhet plotësisht | GJITHËSEJ · PAGUAR · MBETJA | ✕ PA PAGUAR |
| 2 | klienti ka gjendje të mëparshme të papaguar (`previousBalance > 0`), nuk paguhet plotësisht | GJENDJA · GJITHËSEJ · PAGUAR · MBETJA | ✕ PA PAGUAR |
| 3 | paguhet plotësisht i gjithë GJITHËSEJ-i (`due <= 0`) | vetëm GJITHËSEJ (pa GJENDJA, PAGUAR, MBETJA 0) | ✓ PAGUAR |

   Statusi është gjithmonë brenda kornizës së zezë (jo sfond i zi, për të kursyer letrën termike).
6. **Fontet para printimit:** dizajni përdor Google Fonts (Instrument Sans, Schibsted Grotesk). Para `window.print()` prit `await document.fonts.ready` dhe ngarkimin e logos, që faturat e para të mos dalin me font rezervë ose pa logo.

## Rregullat e dizajnit (mos i ndrysho)
- Gjerësia 302px = 80mm; padding 18px/16px (zona e printimit ~72mm).
- Vetëm `#000` mbi `#FFF` – pa gri, pa ngjyra (printer termik).
- Emri i artikullit është në të njëjtin rresht me sasinë/çmimin/shumën. Kur është më i gjatë se kolona ARTIKULLI, kalon vetë në rreshtin e dytë; numrat mbeten në rreshtin e parë.
- Shuma e rreshtit nuk ndahet kurrë në dy rreshta.

## Kontrollo
- Printo faturën #4005 (ose një tjetër reale) dhe krahasoje me `preview.html`.
- Provo një faturë me emra shumë të gjatë artikujsh dhe me 15+ artikuj (gjatësia e letrës rritet vetë).
- Provo të 3 rastet: pa gjendje, me gjendje të mëparshme, dhe e paguar plotësisht (vetëm GJITHËSEJ + "✓ PAGUAR", pa rreshtin MBETJA).
- Kontrollo që teksti nuk pritet në anët e letrës në printerin real.
