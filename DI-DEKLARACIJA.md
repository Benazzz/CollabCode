# Dirbtinio intelekto (DI) naudojimo žymėjimas

Projektas „CollabCode“, modulis „Interaktyvios interneto technologijos“, KTU.
Autoriai: Benas Subačius, Gustas Čemerka.

Naudoti DI įrankiai:

- **ChatGPT** (OpenAI), modelis Astra
- **Claude** (Anthropic), modelis Opus 5.5

## Su DI sukurtas ir į projektą perkeltas turinys

| Projekto dalis | Vieta repozitorijoje | Įrankis | Kaip naudota |
|---|---|---|---|
| Kliento programos kodas (React, TypeScript) | `web/src/` | ChatGPT | Kodas generuotas pagal mūsų suformuluotas užduotis ir specifikacijas, peržiūrėtas ir ištestuotas autorių |
| Stiliai (CSS) | `web/src/index.css` | ChatGPT | Sugeneruoti, peržiūrėti ir koreguoti autorių |
| Duomenų bazės migracijos (lentelės, RLS politikos, trigeriai, funkcijos) | `supabase/migrations/` | ChatGPT | Sugeneruotos pagal mūsų duomenų modelio sprendimus, patikrintos testuojant |
| Edge Function GitHub integracijai | `supabase/functions/provision-github/` | ChatGPT | Sugeneruota, patikrinta testuojant |
| Pagalbiniai skriptai | `scripts/` | ChatGPT | Sugeneruoti |
| Dokumentacija | `README.md`, `docs/`, `AGENTS.md` | ChatGPT, Claude | Sugeneruota, peržiūrėta autorių |
| Galutinio etapo funkcionalumo specifikacija (kvietimai, Maintainer rolė, komentarai, SEO failai) | — | Claude | Specifikacija, pagal kurią sugeneruotas kodas |
| HTML5 validacijos klaidų pataisymai | `web/src/components/ui/avatar.tsx`, `web/src/features/tasks/components/task-comments.tsx`, `web/src/features/notifications/components/notification-center.tsx`, `web/src/app/routes/workspace.tsx` | Claude | Pataisymai pasiūlyti, įvesti ir patikrinti autorių |

## Ką atliko autoriai

- Sistemos idėja, funkcionalumo ir duomenų modelio sprendimai, užduočių DI įrankiams formulavimas.
- Sugeneruoto kodo peržiūra, integravimas, testavimas keliomis paskyromis ir klaidų taisymas.
- Diegimas (Vercel, Supabase), sistemos analizė (Google Trends, SEO, HTML5 validacija, PageSpeed Insights, pritaikymas mobiliems).
- UML diagramos (MagicDraw).

Už visą pateiktą turinį atsakingi autoriai.
