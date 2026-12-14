# Detyrë për Claude Code – INTAL PRO: template i dytë (opsional) i faturës

Shto në INTAL PRO një template të dytë faturash, **"Intal v2"**, si zgjedhje opsionale.
Template-i ekzistues **nuk preket** dhe mbetet parazgjedhja.

## Skedarët e gatshëm (në këtë folder)
- `invoice-template-v2.js` – `renderInvoiceV2(invoice, options)` → string HTML i një faqeje A4. Pa varësi.
- `invoice-template-v2.css` – stilet (të gjitha klasat me prefiks `.iv2-`, nuk përplasen me stilet ekzistuese). Përfshin `@media print` për A4 dhe `print-color-adjust: exact`.
- `InvoiceTemplateV2.jsx` – mbështjellës React (përdore vetëm nëse projekti është React).
- `assets/intal-logo-white.png` – logoja e bardhë (transparente) për kokën e kuqe.
- `preview.html` – pamja e të dy gjendjeve me të dhëna shembull, për krahasim vizual.

## Çfarë duhet bërë
1. **Lexo projektin** dhe gjej: (a) ku gjenerohet/printohet/eksportohet fatura sot (template-i ekzistues), (b) ku ruhen cilësimet (Cilësimet), (c) formën e objektit të faturës dhe të klientit.
2. **Kopjo skedarët** në një vend të përshtatshëm (p.sh. `src/invoice-templates/intal-v2/`), bashkë me logon. Rregullo path-in e logos (`options.company.logoUrl`) që të funksionojë edhe në printim/PDF.
3. **Cilësimi i ri** te Cilësimet → seksioni i faturës:
   - Etiketa: **"Template i faturës"**
   - Opsionet: `"classic"` → "Klasik (ekzistues)" · `"intal-v2"` → "Intal v2 (i ri)"
   - Parazgjedhja: `"classic"`. Ruaje aty ku ruhen cilësimet e tjera të aplikacionit (Firestore/Supabase/localStorage – ndiq mënyrën ekzistuese).
4. **Zgjedhja e template-it**: në çdo vend ku fatura shfaqet, printohet ose shkarkohet si PDF, lexo cilësimin dhe përdor ose template-in ekzistues ose `renderInvoiceV2`. Mos dupliko logjikën e printimit; shto vetëm degëzimin e template-it.
5. **Mapping i të dhënave** nga fatura ekzistuese te `renderInvoiceV2`:

| Fusha v2 | Kuptimi | Nga ku |
|---|---|---|
| `number` | Nr. i faturës | nr. ekzistues (mos e gjenero përsëri) |
| `date`, `time` | Data dhe ora | `Date` ose "DD/MM/YYYY" + "HH:MM" |
| `client.name`, `client.city` | Klienti, qyteti | klienti i faturës |
| `loyaltyPoints` | Gjendja e pikëve të besnikërisë të klientit | sistemi i pikëve |
| `items[]` → `code, name, qty, price, total?` | Rreshtat | artikujt e faturës; `code` = kodi numerik i artikullit (p.sh. 320) |
| `subtotal` | SHUMA e kësaj fature | totali i artikujve |
| `previousBalance` | GJENDJA – borxhi i klientit **para** kësaj fature | gjendja e mëparshme |
| `paid` | PAGUAR në këtë faturë | pagesa e regjistruar |
| `due` | DETYRIMI = subtotal + previousBalance − paid | nëse aplikacioni e ka të llogaritur, kaloje direkt |
| `currency` | "LEK" (parazgjedhje), "EUR", "USD" | monedha e faturës |

6. **Statusi i pagesës** trajtohet automatikisht nga template-i:
   - `due > 0` → kutia e detyrimit lart djathtas dhe blloku DETYRIMI poshtë janë **të kuqe** (#CB2030, tekst i bardhë).
   - `due <= 0` → fatura merr klasën `is-paid`: të dyja bëhen **jeshile e çelët** (sfond #ECFDF5, kornizë #D1FAE5, tekst #059669, kënde 10px) dhe shfaqin "0 LEKË". Kjo përputhet me statusin "E paguar" (pa borxh të mbetur).
7. **Kontrollo** me të paktën dy fatura reale: një me detyrim > 0 dhe një të paguar plotësisht. Krahasoji me `preview.html`. Kontrollo edhe printimin (Ctrl+P → A4, pa margjina) dhe PDF-në, dhe një faturë me shumë artikuj (tabela kalon në faqen e dytë, koka e tabelës përsëritet).

## Mos ndrysho
- Template-in ekzistues, numërimin e faturave, llogaritjet e bilancit dhe të pikëve.
- Ngjyrat dhe madhësitë e template-it v2 (janë dizajni përfundimtar i aprovuar).
