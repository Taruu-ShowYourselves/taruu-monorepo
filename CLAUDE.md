# CLAUDE.md - Sync Project Guide

## Project Overview

**Sync** (סינק) is a civic consensus platform for Israeli municipalities. Citizens vote on local affairs with blockchain verification, GPS pinning, and financial authentication.

## Quick Start

```bash
# Install dependencies
pnpm install

# Run all apps in development
pnpm dev

# Run specific app
pnpm dev --filter @sync/web
pnpm dev --filter @sync/mobile
pnpm dev --filter @sync/real-time-diffusion-ui-poc   # the canvas at :3200/zero; see its README

# Build all packages
pnpm build

# Run linting
pnpm lint

# Run type checking
pnpm typecheck
```

## Monorepo Structure

```
/
├── apps/
│   ├── web/                    # Next.js 17 website
│   │   ├── app/                # App router pages
│   │   ├── components/         # React components
│   │   │   ├── ui/             # Base UI components
│   │   │   ├── layout/         # Layout components
│   │   │   ├── sections/       # Page sections
│   │   │   └── animations/     # Animation components
│   │   ├── lib/                # Utilities and helpers
│   │   ├── styles/             # Global styles and tokens
│   │   ├── hooks/              # Custom React hooks
│   │   └── providers/          # Context providers
│   │
│   └── mobile/                 # Expo React Native app
│       ├── app/                # Expo Router screens
│       │   ├── (auth)/         # Auth flow screens
│       │   ├── (tabs)/         # Main tab screens
│       │   ├── settings/       # Settings screens
│       │   └── vote/           # Vote detail screens
│       ├── src/
│       │   ├── hooks/          # Custom React hooks
│       │   └── lib/            # Utilities
│       └── assets/             # Images and fonts
│
│   └── real-time-diffusion-ui-poc/  # The homepage as one canvas, every pixel model-painted
│       ├── src/                # tokens -> text -> layout -> components -> paint -> pages -> runtime
│       ├── server/             # dev server (one origin, proxies the web app) and the bundle
│       ├── tests/e2e/          # browser acceptance A1-A6 (docs/REAL_TIME_DIFFUSION_UI.md)
│       └── DESIGN.md           # the canvas's design language
│
├── packages/
│   ├── shared/                 # Shared types, constants, utils
│   │   └── src/
│   │       ├── types/          # TypeScript types
│   │       ├── constants/      # App constants
│   │       └── utils/          # Helper functions
│   │
│   ├── api-client/             # API client library
│   │   └── src/
│   │       ├── client.ts       # Base API client
│   │       ├── votes.ts        # Votes API
│   │       ├── users.ts        # Users API
│   │       └── payments.ts     # Payments API
│   │
│   ├── design-tokens/          # Shared design tokens
│   │   └── src/
│   │       ├── colors.ts       # Color palette
│   │       ├── typography.ts   # Font scales (typeScale: 1.2 minor third)
│   │       ├── press.ts        # The press palette, faces, rules, radii
│   │       ├── spacing.ts      # Spacing scale
│   │       └── animations.ts   # Animation config
│   │
│   └── civic/                  # What the site and the canvas both print: copy, locale, civic compositions
│       └── src/
│           ├── i18n/           # Locale config
│           ├── press/          # *.copy.ts modules of the press sections
│           ├── living-consensus/ # ballot, closed record, pressure, civic-format, compositions
│           ├── knesset/        # print run, bill titles
│           ├── launch.ts, locality.ts
│
└── docs/                       # Documentation
    └── PRD.md                  # Product Requirements
```

## Tech Stack

### Web (apps/web)

| Layer | Technology | Purpose |
|-------|------------|---------|
| Framework | Next.js 17 | Web application |
| Animations | Framer Motion | Motion and transitions |
| Smooth Scroll | Lenis | Silky scroll experience |
| Styling | CSS Modules | Scoped component styles |

### Mobile (apps/mobile)

| Layer | Technology | Purpose |
|-------|------------|---------|
| Framework | Expo SDK 52 | React Native runtime |
| Navigation | Expo Router v4 | File-based routing |
| Styling | NativeWind | Tailwind for RN |
| State | Zustand | State management |
| Animations | Reanimated | Native animations |
| Location | expo-location | GPS verification |
| Browser | expo-web-browser | Payment redirect |

### Shared

| Layer | Technology | Purpose |
|-------|------------|---------|
| Database | Supabase | PostgreSQL with RLS, primary data storage |
| Auth | Supabase Auth | User authentication via OAuth (Google, social) |
| Blockchain | Qubik | Vote recording & tokens |
| Payments | Green Invoice (morning) | Israeli Merchant-of-Record for vote fees (ILS) |
| Email | Resend | Transactional emails |
| Hosting | Vercel | Deployment platform |

## Packages

### @sync/shared

Shared types, constants, and utilities:

```typescript
// Types
import type { Vote, UserProfile, PaymentIntent } from '@sync/shared';

// Constants
import { VOTE_COST, CREATE_VOTE_COST, MUNICIPALITIES } from '@sync/shared';

// Utils
import { formatCurrency, formatDate, getTimeRemaining } from '@sync/shared';
```

### @sync/api-client

API client for all endpoints:

```typescript
import { initializeApiClient, votesApi, usersApi, paymentsApi } from '@sync/api-client';

// Initialize with auth token
initializeApiClient({
  baseUrl: 'https://api.taruu.co.il',
  getToken: async () => await getAuthToken(),
});

// Use APIs
const votes = await votesApi.getActiveVotes();
const profile = await usersApi.getProfile();
```

### @sync/design-tokens

Shared design tokens:

```typescript
import { colors, typography, spacing, animations } from '@sync/design-tokens';

// Use in NativeWind config or CSS-in-JS
const primaryColor = colors.primary[600]; // '#2563EB'
```

### @sync/civic

Pure TypeScript both surfaces need and neither owns (docs/REAL_TIME_DIFFUSION_UI.md §2):
the press copy modules, the locale config, the civic compositions. Source-exported;
`apps/web` keeps one-line shims at its old paths.

```typescript
import { CIVIC_VOTES_COPY } from '@sync/civic/press/CivicVotes.copy';
import { composeQueue } from '@sync/civic/living-consensus/civic-votes';
import { localePath } from '@sync/civic/i18n/config';
```

## Design System

### CRITICAL: No Hardcoded Values

**NEVER** use hardcoded colors, sizes, or spacing. Always use design tokens:

```tsx
// ❌ WRONG - Web
<div style={{ color: '#2563EB', padding: '16px' }}>

// ✅ CORRECT - Web
<div className={styles.container}>
// With CSS: color: var(--color-primary); padding: var(--space-4);

// ❌ WRONG - Mobile
<View style={{ backgroundColor: '#2563EB' }}>

// ✅ CORRECT - Mobile
<View className="bg-primary-600">
```

### Typography Scale (1.2 - Minor Third)

```css
--text-xs:    0.694rem   /* 11.1px */
--text-sm:    0.833rem   /* 13.3px */
--text-base:  1rem       /* 16px   */
--text-lg:    1.2rem     /* 19.2px */
--text-xl:    1.44rem    /* 23px   */
--text-2xl:   1.728rem   /* 27.6px */
--text-3xl:   2.074rem   /* 33.2px */
--text-4xl:   2.488rem   /* 39.8px */
--text-5xl:   2.986rem   /* 47.8px */
--text-6xl:   3.583rem   /* 57.3px */
--text-7xl:   4.3rem     /* 68.8px */
```

### Fonts

- **Primary**: Heebo (Hebrew-optimized, headings)
- **Secondary**: Assistant (UI text)
- **Direction**: RTL only (Hebrew)

### Colors

```css
/* Primary - Trust Blue */
--color-primary: #2563EB;
--color-primary-light: #3B82F6;
--color-primary-dark: #1D4ED8;

/* Secondary - Growth Green */
--color-secondary: #10B981;
--color-secondary-light: #34D399;
--color-secondary-dark: #059669;

/* Accent - Innovation Purple */
--color-accent: #8B5CF6;

/* Neutrals */
--color-neutral-50 through --color-neutral-900
```

### Spacing

```css
--space-1:  0.25rem  /* 4px   */
--space-2:  0.5rem   /* 8px   */
--space-3:  0.75rem  /* 12px  */
--space-4:  1rem     /* 16px  */
--space-6:  1.5rem   /* 24px  */
--space-8:  2rem     /* 32px  */
--space-12: 3rem     /* 48px  */
--space-16: 4rem     /* 64px  */
--space-24: 6rem     /* 96px  */
```

## Mobile App Screens

### Auth Flow (`apps/mobile/app/(auth)/`)
- `index.tsx` - Welcome screen
- `sign-in.tsx` - Sign in with Google OAuth (Supabase Auth)
- `sign-up.tsx` - Sign up with email/OAuth
- `onboarding.tsx` - Municipality selection

### Main Tabs (`apps/mobile/app/(tabs)/`)
- `index.tsx` - Home/Active Votes
- `votes.tsx` - All Votes (with filters)
- `create.tsx` - Create Vote (3-step wizard)
- `profile.tsx` - User Profile & Stats

### Vote Detail (`apps/mobile/app/vote/`)
- `[id].tsx` - Vote details, GPS verification, voting

### Settings (`apps/mobile/app/settings/`)
- `profile.tsx` - Edit profile
- `municipality.tsx` - Change municipality
- `notifications.tsx` - Notification preferences
- `verification.tsx` - Identity verification

## API Routes

### Authentication
- `GET /api/auth/session` - Get current session
- `POST /api/auth/session` - Verify session
- `DELETE /api/auth/session` - Sign out
- `POST /api/auth/session/refresh` - Refresh session token
- `GET /api/auth/callback` - OAuth callback handler

### Votes
- `GET /api/votes` - List votes (with municipality filter)
- `GET /api/votes/[id]` - Get vote details
- `POST /api/votes` - Create new vote (₪50)
- `POST /api/votes/[id]/participate` - Cast vote (₪1)
- `POST /api/votes/[id]/verify-location` - GPS verification

### Phone verification (multi-channel OTP)
- `POST /api/user/phone/send-code` - issue a code, deliver over the first configured channel
- `POST /api/user/phone/verify` - check the code; `users.phone_verified` is set **only** when the delivering channel proves handset ownership (SMS/WhatsApp). An email-delivered code records the number as claimed.
- `GET /api/user/phone/status` - current verification status

### Identity Documents (issue #32 — on-device scan, fields-only storage)
- `POST /api/verification/document` - Submit fields extracted on-device (never images)
- `GET /api/verification/document` - Current document verification status
- `DELETE /api/verification/document` - Erase identity fields (PPL §14 right)

### User
- `GET /api/user/profile` - Get user profile
- `POST /api/user/profile` - Create profile
- `PATCH /api/user/profile` - Update profile
- `GET /api/user/votes` - User's voting history
- `GET /api/user/tokens` - Token balance
- `POST /api/user/verify-location` - Verify user location

### Payments
- `POST /api/payments/create` - Create payment intent
- `GET /api/payments/[id]/status` - Check payment status
- `POST /api/payments/webhook` - Green Invoice webhook (accrues ILS to per-vote treasury ledger)

## Secrets & Tokens — READ BEFORE ASKING FOR ANY TOKEN

**Single source of truth: `apps/web/.dev.vars`** (gitignored). direnv loads it
into the shell there (`apps/web/.envrc` → `dotenv .dev.vars`), `wrangler dev`
reads it, and two sync scripts fan it out:

```bash
apps/web/scripts/sync-secrets.sh       # .dev.vars -> Cloudflare worker runtime secrets
apps/web/scripts/sync-gh-secrets.sh    # .dev.vars ops tokens -> GitHub Actions secrets
```

Ops tokens (CLOUDFLARE_API_TOKEN, OPENAI_API_KEY, TELEGRAM_*) live in the same
file but are on sync-secrets.sh's SKIP list — they go to gh, never to the
worker. `.dev.vars.example` (committed) documents every key.

Rules: (1) **fetch, don't ask** — check fill state without exposing values:
`grep -c '^NAME=.' apps/web/.dev.vars` (1 = set, 0 = empty). Only if empty, ask
the user to fill that line in `.dev.vars` — never to paste the value into chat.
(2) Never print, log, or commit values; consume them via direnv env or by
piping. (3) New secret = add the key to `.dev.vars` AND `.dev.vars.example`,
then run the relevant sync script.

## Environment Variables

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# JWT Sessions
JWT_SECRET=
JWT_EXPIRY=7d

# Identity documents — HMAC key for one-way ID-number hashing (falls back to JWT_SECRET)
IDENTITY_HASH_SECRET=

# Google OAuth
NEXT_PUBLIC_GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# Qubik Blockchain
QUBIK_API_KEY=
QUBIK_NETWORK=mainnet

# Green Invoice (morning) — Israeli Merchant of Record
GREENINVOICE_ENV=sandbox
GREENINVOICE_API_KEY_ID=
GREENINVOICE_API_SECRET=
GREENINVOICE_PLUGIN_ID=
GREENINVOICE_WEBHOOK_SECRET=

# Resend
RESEND_API_KEY=

# Phone OTP delivery. Codes are generated/hashed/verified in-app (Workers KV,
# binding OTP_KV); these only configure the transport. Delivery walks a channel
# registry in preference order - see apps/web/src/services/otp/channels/.
#   twilio    Programmable SMS   - proves phone ownership; PRIMARY
#   sms019    019 Mobile (Israeli carrier) - proves ownership; ~30x cheaper
#             per message to Israeli numbers, built and tested, not primary
#   http-sms  Generic JSON gateway - proves phone ownership
#   email     Resend to the account address - does NOT prove phone ownership
#   dev       Logs the code; non-production only
OTP_CHANNELS=twilio,sms019,http-sms,email,dev
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_MESSAGING_SERVICE_SID=   # or TWILIO_FROM
TWILIO_FROM=
SMS019_USERNAME=
SMS019_TOKEN=
SMS019_SENDER=
SMS_API_URL=
SMS_API_KEY=
SMS_FROM=

# App
NEXT_PUBLIC_APP_URL=https://taruu.co.il
EXPO_PUBLIC_API_URL=https://api.taruu.co.il
```

## Mobile Development

### Running the app

```bash
# Start Expo development server
cd apps/mobile
npx expo start

# Run on iOS simulator
npx expo run:ios

# Run on Android emulator
npx expo run:android
```

### Building for production

```bash
# Build iOS
eas build --platform ios

# Build Android
eas build --platform android
```

## Code Style

### TypeScript
- Strict mode enabled
- No `any` types - use proper typing
- Interface for objects, type for unions

### Imports (Web)
```tsx
// Order: React, Next, external, internal, styles
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/Button';
import styles from './Component.module.css';
```

### Imports (Mobile)
```tsx
// Order: React, React Native, Expo, external, internal
import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';
import { votesApi } from '@sync/api-client';
```

### Naming Conventions
- Components: PascalCase (`VoteCard.tsx`)
- Hooks: camelCase with `use` prefix (`useVotes.ts`)
- Utils: camelCase (`formatCurrency.ts`)
- CSS Modules: camelCase (`styles.container`)
- NativeWind: Tailwind classes (`className="bg-primary-600"`)
- Design tokens: kebab-case (`--color-primary`)

## Common Tasks

### Adding a New Web Page
1. Create file in `apps/web/app/[route]/page.tsx`
2. Add metadata export
3. Use design system tokens only
4. Implement RTL layout

### Adding a New Mobile Screen
1. Create file in `apps/mobile/app/[route].tsx`
2. Use NativeWind for styling
3. Import from shared packages
4. Add RTL support with `flex-row-reverse`

### Adding a Shared Type
1. Add to `packages/shared/src/types/`
2. Export from `packages/shared/src/types/index.ts`
3. Re-export from `packages/shared/src/index.ts`

### Adding an API Endpoint
1. Add method to appropriate file in `packages/api-client/src/`
2. Use proper TypeScript types from `@sync/shared`

## Troubleshooting

### Common Issues

**Hebrew text not displaying correctly**
- Web: Ensure `dir="rtl"` on html element
- Mobile: Use `flex-row-reverse` for RTL layouts

**NativeWind classes not working**
- Check `tailwind.config.js` content paths
- Verify `global.css` is imported in `_layout.tsx`
- Run `npx expo start -c` to clear cache

**Shared packages not resolving**
- Run `pnpm install` at root
- Check `metro.config.js` for monorepo setup
- Verify package `main` field in package.json

**Expo location not working**
- Check location permissions in `app.json`
- Request permissions before accessing location
- Test on physical device (simulators have limited GPS)

---

*Last Updated: January 2025*
