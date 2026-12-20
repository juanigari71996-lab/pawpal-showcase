# PawPal — Claude Code Instructions

## DEPLOYMENT — READ THIS FIRST

After every `git push`, you MUST also deploy Convex backend to production:

```bash
npx convex deploy --yes
```

Vercel auto-deploys the frontend from GitHub, but **Convex production must be deployed separately**.

- Dev deployment: `<dev-deployment>` (auto-synced by `npx convex dev`)
- Prod deployment: `<prod-deployment>` (only updated by `npx convex deploy --yes`)

If you skip this step, the frontend will reference Convex functions/tables/indexes that don't exist in production, causing server errors.

## Tech Stack

- **Frontend**: React + Vite + Tailwind CSS, deployed on Vercel
- **Backend**: Convex (serverless DB + functions)
- **Payments**: MercadoPago (Argentina/Uruguay)
- **Auth**: Convex Auth (Password provider)
- **Email**: Resend

## Key Conventions

- All prices stored in full ARS units (not cents)
- Error messages in Spanish (AR/UY users)
- Use `resolveUser()` from `convex/_helpers/auth.ts` to resolve authenticated users — never use `ctx.db.get(authUserId as Id<"users">)` directly
- Use `Instrument Serif` font for headlines on public-facing pages
- Use `pp-*` color tokens (pp-green, pp-mint, pp-bg, pp-text, pp-muted, pp-border)
