# PawPal

**A two-sided pet-care marketplace for Argentina and Uruguay (web, Android and iOS). It runs Claude-powered agents that answer Instagram and WhatsApp DMs, support tickets and in-app feedback, and onboard partner businesses, with a person stepping in whenever an agent escalates.**

Live at [pawpal.lat](https://pawpal.lat) · Android package `lat.pawpal.app` · Built solo, with Claude Code as the main development tool.

---

## The problem

In Buenos Aires and Montevideo, people still find someone to walk, board or look after their pet mostly through word of mouth, WhatsApp groups and Instagram. Owners can't easily compare sitters, read reviews or book. Sitters have no profile, calendar or payment rail. Local pet businesses (vets, pet shops, groomers, daycares) have no shared channel to reach those owners.

**Who it serves:** pet owners and independent sitters/walkers in Argentina (launch focus on Buenos Aires) and Uruguay, plus local pet businesses ("aliados"). The UI and the agents are in River Plate Spanish.

A marketplace like this has a cold-start problem. For a one-person team the expensive part is not the code. It is the operations: answering every DM, support ticket and "something's broken" message, and onboarding partners one at a time. PawPal hands that operational layer to AI agents and keeps a person in the loop for anything the agent should not decide.

## What it does

- **Pet owners:** browse sitters and walkers by city and neighborhood on a map (Leaflet), with profiles, services, prices, availability and reviews; book, chat with the sitter, add pets, leave reviews, save favorites.
- **Sitters:** free profile with services, zones, prices, an availability calendar (blocked dates, vacation mode), optional ID verification and a dashboard.
- **Partner businesses:** a public listing at `/aliados` and rotation through the app's ad slots, with links to Instagram, WhatsApp and Maps.
- **Operator:** admin panel (users, bookings, reviews, moderation, partners, verification, settings) and scheduled jobs for onboarding reminders, booking housekeeping, a weekly funnel email, a weekly feedback digest and "stuck user" detection.
- **Notifications:** push (FCM on Android, APNs on iOS) and transactional email (Resend).

## Architecture and stack

```mermaid
flowchart LR
    subgraph Clients
        W[Web app<br/>React 19 + Vite on Vercel]
        A[Android app<br/>Capacitor]
        I[iOS app<br/>Capacitor, built on Codemagic]
    end

    subgraph Convex["Convex backend (queries, mutations, actions, crons, HTTP)"]
        DB[(Convex DB<br/>59 tables)]
        BOTS[AI agents<br/>igBot / waBot / supportBot /<br/>feedbackBot / igOutreach / aliados]
        HTTP[HTTP routes<br/>/ig/webhook · /wa/webhook ·<br/>/mercadopago/webhook]
    end

    W & A & I <-->|realtime queries| Convex
    META[Meta Graph API<br/>Instagram + WhatsApp Cloud] -->|signed webhooks| HTTP
    HTTP --> BOTS
    BOTS -->|Messages API,<br/>JSON-schema output| CLAUDE[Anthropic API<br/>claude-haiku-5-5]
    BOTS -->|replies| META
    BOTS -->|escalations| RESEND[Resend email]
    Convex --> PUSH[FCM / APNs]
    Convex --> MP[MercadoPago Marketplace]
```

| Layer | Tech |
|---|---|
| Frontend | React 19, TypeScript, Vite 7, Tailwind CSS 4, shadcn/Radix UI, React Router 7, React Hook Form + Zod, Zustand, Leaflet |
| Mobile | Capacitor 8 (Android and iOS) wrapping the same web build; push, geolocation, splash and status-bar plugins |
| Backend | Convex: database, server functions, scheduler, crons, HTTP actions, file storage |
| Auth | Convex Auth (`@convex-dev/auth`): email/password, Google OAuth, Sign in with Apple (iOS) |
| AI | Anthropic Messages API, `claude-haiku-5-5`, called with `fetch` from Convex actions |
| Messaging | Meta Graph API (Instagram DMs, WhatsApp Business Cloud API), Resend, FCM / APNs |
| Payments | MercadoPago Checkout Pro and Marketplace (built, currently frozen) |
| Hosting / CI | Vercel (frontend), Convex Cloud (backend), Codemagic (iOS builds) |

```
src/          React app (pages/, components/, components/ui/ = shadcn)
convex/       Backend: schema.ts, domain functions, AI agents, http.ts, crons.ts, _helpers/
android/ ios/ Capacitor native shells (capacitor.config.ts, codemagic.yaml)
MOBILE.md     Android build, push and release notes
```

## How it uses AI

### In the product

Every AI feature is a Convex action that calls the Anthropic Messages API directly with `fetch`, model **`claude-haiku-5-5`**, a domain-specific system prompt and a **JSON-schema structured output** (`output_config.format`). The model returns typed decisions (`reply`, `escalate`, `reason`, `decision`, `intent`, `action`), and deterministic code decides what actually gets sent. A shared knowledge block (`PAWPAL_KNOWLEDGE` in `convex/supportBot.ts`) is injected into the support, Instagram and WhatsApp prompts, so every channel answers from the same facts.

| Agent | File | Trigger | Model output | What the code does |
|---|---|---|---|---|
| Instagram DM bot | `convex/igBot.ts` | Meta webhook `/ig/webhook` | `{reply, escalate, reason}` from the conversation history | Sends via Graph API, logs every message, emails the team on escalation |
| WhatsApp bot | `convex/waBot.ts` | Meta webhook `/wa/webhook` | Same contract as the Instagram bot | Same flow over the WhatsApp Cloud API |
| Outreach classifier | `convex/igOutreach.ts` | A reply to a DM the team sent first | `intent` ∈ `si / pasa_mail / auto_respuesta / otro`, plus email and name if written | Answers only with pre-approved fixed texts; anything else goes to a person |
| Outreach FAQ | `convex/igOutreach.ts` | Follow-up questions in those chats | `action` ∈ `responder / responder_y_escalar / escalar / nada` | Replies only from an approved FAQ (`convex/outreachFaq.ts`), otherwise escalates |
| Support bot | `convex/supportBot.ts` | New in-app support message | `{reply, escalate}` using facts about the user's own account | Replies in the ticket thread, escalates by email |
| Feedback triage | `convex/feedbackBot.ts` | New "tell us what to improve" form | `decision` ∈ `basura / responder / escalar`, plus subject and email body | Closes junk silently, emails an answer, or escalates with context |
| Partner onboarding | `convex/aliados.ts` | A business accepts the partnership in DMs | Extracts name, category, address, neighborhood, city and WhatsApp; reads consent to be advertised | Creates a partner record for admin review; publishes it only with a banner and a "yes" |

**Grounding**
- Support and feedback agents get a plain-text summary of the user's own account read from the database at that moment (`convex/_helpers/diagnostico.ts`), so they can say "your availability is switched off" instead of reciting a checklist.
- In outreach chats the model classifies; it does not write. Replies are fixed, human-approved strings or FAQ answers.
- The partner extractor leaves a field empty if it isn't written. An email returned by the classifier is used only if it literally appears in the person's message.

**Guardrails**
- Prompt rules: no invented features, prices, deadlines or user counts; never claim all sitters are verified; never promise reminders or actions the bot can't take; never name a team member.
- Post-processing before sending (`limpiarRespuesta`) strips team names and makes the "I've passed this to the team" line appear once per conversation.
- Defensive parsing: unknown enum values fall back to `escalar` / `otro`; a plain-text answer is still usable if JSON is missing.
- Hard limits in code: 3 bot replies per support thread, 10 automatic answers per outreach chat, a 60-day outreach window, a daily cap on WhatsApp template sends with no re-contact within 60 days, and a daily email quota for escalations (`callResendConCupo`).
- Meta webhooks are verified with `X-Hub-Signature-256` before any message is processed; the MercadoPago webhook fails closed without a valid HMAC signature.

**Human in the loop**
- Escalation is a field the model sets. Collaborations, press, complaints, booking problems, safety, data deletion and anything uncertain are escalated; the team gets an email with the message, the bot's reply and the reason.
- When a person answers an Instagram chat by hand (detected from Meta echo events), the bot stays quiet in that chat for the rest of the day. A human reply in a support thread ends the bot's turn.
- If a chat is already escalated and still unanswered, the bot does not escalate again; the team gets a "still waiting" email.
- Partner records the bot creates are flagged for review in the admin panel and stay switched off until complete.

**Reliability**
- One retry on HTTP 429/5xx or when the answer is cut off or empty (`stop_reason !== "end_turn"`).
- `max_tokens` leaves room for Haiku's default thinking; a lower cap was observed to run out before any text and was raised.
- If the model fails, a fixed fallback message is still sent and the chat is escalated, so no DM goes unanswered.
- Without an Anthropic key every agent is a no-op and tickets wait for a human.
- Escalation emails go out from a scheduled action, so a slow email provider never delays the DM reply.

**Testing the agents.** `igBot.preview` runs the full decision logic on a hand-written conversation without storing or sending anything. A scripted regression suite (kept in the private repo) runs conversations through it and checks replies with regex assertions (no repeated greetings mid-chat, no promises of non-existent features, no fallback replies), exiting non-zero on regression.

**Product feedback loop.** A weekly cron (`convex/feedbackDigest.ts`) emails a digest of the last 7 days of feedback, support tickets and DMs. A scheduled Claude routine outside this repo reads it and drafts a proposed release for a human to approve.

### In how it was built

PawPal was built solo with [Claude Code](https://claude.com/claude-code) as the main development tool. [`CLAUDE.md`](CLAUDE.md) holds the project context and conventions the agent follows (two-step deploy, import aliases, user-resolution helper, pricing units, design tokens, honest-copy rules). [`AGENTS.md`](AGENTS.md) documents the React/Convex template the app started from.

## Running it locally

Prerequisites: [Bun](https://bun.sh), Node.js and a free [Convex](https://convex.dev) account.

```bash
bun install
npx convex dev        # terminal 1: Convex dev backend
bun run dev           # terminal 2: Vite frontend
```

Copy `.env.example` to `.env.local` (gitignored; never commit it) and fill in:

```
CONVEX_DEPLOYMENT=dev:<your-deployment-slug>
VITE_CONVEX_URL=https://<your-deployment-slug>.convex.cloud
VITE_CONVEX_SITE_URL=https://<your-deployment-slug>.convex.site
VITE_MP_PUBLIC_KEY=<mercadopago-public-key>
```

Other scripts:

```bash
bun run typecheck     # tsc --noEmit
bun run build         # production web build
bun run build:cap     # web build for Capacitor (CAPACITOR_BUILD=true)
bun run cap:sync      # sync web assets and plugins to the Android project
bun run cap:open      # open Android Studio
```

See [`MOBILE.md`](MOBILE.md) for Android SDK setup, push notifications, icons, signed release builds and Windows/OneDrive caveats.

## Production deployment

Deploy backend and frontend together, every time. Vercel only deploys the frontend, so shipping it without the matching Convex functions breaks production.

1. **Backend:** `npx convex deploy` pushes all functions and the schema to the production deployment.
2. **Convex environment variables** (Convex dashboard → Settings → Environment Variables):

   | Variable | Purpose |
   |---|---|
   | `JWT_PRIVATE_KEY`, `JWKS` | Convex Auth key pair (generate with `npx @convex-dev/auth generate-keys`) |
   | `SITE_URL` | Production frontend URL, used by Convex Auth |
   | `APP_URL` | Production frontend URL, used for email links and MercadoPago redirects |
   | `CONVEX_SITE_URL` | Convex HTTP actions URL (`https://<slug>.convex.site`) |
   | `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` | MercadoPago Checkout Pro |
   | `MP_MARKETPLACE_CLIENT_ID`, `MP_MARKETPLACE_CLIENT_SECRET`, `MP_MARKETPLACE_ACCESS_TOKEN`, `MP_MARKETPLACE_FEE_PERCENT` | MercadoPago Marketplace (split payments to sitters) |
   | `ADMIN_PIN` | Admin panel PIN (required, no default) |
   | `RESEND_API_KEY` | Transactional email |

   The AI agents and the Instagram, WhatsApp, push and Google sign-in integrations read further backend variables (see the `Env:` comments at the top of each file in `convex/`). Each feature switches itself off when its variables are missing.

3. **Frontend:** `vercel --prod`, or connect the repo in Vercel (build command `bun run build`, output `dist`). Set `VITE_CONVEX_URL` and `VITE_MP_PUBLIC_KEY` in Vercel. `VITE_CONVEX_SITE_URL` is only needed locally.
4. **Verify:** `bun run build && bun run preview` before pushing.

## Technical decisions and trade-offs

- **Convex as the whole backend.** One service covers the database, realtime queries, functions, scheduler, crons, file storage, webhook endpoints and auth, so a solo builder runs no separate API server, queue or cron host. The cost is Convex-specific limits that shaped the code: large tables are read with `.take(n)` instead of `.collect()`, slow side effects such as email go through `ctx.scheduler.runAfter(0, ...)` so they never block a webhook response, and a kill switch (`CRONS_APAGADOS`) turns scheduled jobs off in dev to save plan quota.
- **Capacitor instead of native apps.** One React build ships to web, Google Play and the App Store. The cost is webview quirks (some Radix pickers ignore touch inside the Capacitor webview and were replaced) and iOS builds on Codemagic CI, since development happens on Windows.
- **Haiku with structured output instead of a larger model or an agent framework.** The agents make narrow decisions: reply or escalate, classify an intent, extract six fields. A small model with a strict JSON schema is cheap, fast enough for DMs and easy to validate. Effort is set per task (`medium` for conversations, `low` for extraction).
- **Code decides; the model advises.** Quotas, windows, "a human answered, so stay quiet", approved texts for outreach and "no invented email addresses" are enforced in deterministic code, which keeps behavior predictable in a public channel.
- **Plain `fetch` to the Anthropic API.** No SDK in the backend bundle; retries and error handling stay explicit in each agent.
- **Cost controls.** Daily email quotas, WhatsApp template caps (Meta charges per business-initiated conversation) and per-thread reply caps.
- **Honest copy as a product rule.** Prompts and UI avoid claims the platform can't back, such as "all sitters verified" or invented ratings; verification is optional and labeled as such.
- **Payments frozen, not removed.** The MercadoPago Marketplace integration (checkout, webhook, split payments) is built but paused during cold start.

## Results

What the code and config evidence:

- **Live web app** at [pawpal.lat](https://pawpal.lat), backend on Convex Cloud.
- **Android:** `lat.pawpal.app` at version **1.0.17** (versionCode 17), with release bundles built from this repo since 1.0.3. The agents' prompts direct users to Google Play and the App Store.
- **iOS:** built and uploaded through Codemagic (`codemagic.yaml`, auto-incremented build numbers), with Sign in with Apple and APNs push.
- **Six AI agents in production code** covering Instagram DMs, WhatsApp, support, feedback triage, outreach and partner onboarding, each with an escalation path to a person.
- **Operational automation:** 24 scheduled jobs (`convex/crons.ts`) over 59 tables (`convex/schema.ts`).
- **Quality tracking:** an internal audit tracker (129 items, 107 fixed at last update) and two security patch rounds, kept in the private repo.

Usage (production data, December 2026; seed, test and team accounts excluded):

- **~400 registered users** (402 on 16 Dec 2026; accounts can hold both roles: 192 owners, 299 sitters).
- **~20 partner businesses** (pet shops, vets, groomers) listed as allies.
- **Bookings:** early stage. The first real booking has been completed; most booking attempts so far were cancelled before confirmation, which is the current focus.
- **Agents:** the Instagram, WhatsApp and support agents answer inbound messages around the clock and hand off to a person when they can't resolve the request.
- **Stores:** live on Google Play (Argentina and Uruguay) and the App Store (Argentina).

## Limitations and roadmap

- No unit-test suite for the web app or backend; agent behavior is regression-tested through the preview script, not CI.
- Payments are frozen; the marketplace currently runs without in-app payment.
- Spanish only.
- The repository root still holds many one-off operational scripts and should be cleaned up.
