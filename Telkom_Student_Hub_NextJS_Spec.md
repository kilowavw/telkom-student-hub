# Telkom Student Hub — Next.js Product & Agent Specification

## 1. Product Vision

Build a mobile-first student community platform initially focused on **Telkom University and the surrounding student area**.

The first core service is **student ride sharing**.

The architecture must intentionally allow the platform to expand into other student-to-student services, especially:

- Ride sharing
- Titip / penitipan barang
- Titip makanan
- Jasa antar barang
- Jasa kecil antar mahasiswa
- Other trusted peer-to-peer services

The product should feel like a **simple student utility**, not a complicated marketplace.

Working name:

**Telkom Student Hub**

Possible branding/name can be changed later.

---

# 2. Most Important Product Problem

## Login and Access Friction

A major concern is that students often dislike applications that require:

- Long registration forms
- Complicated passwords
- Repeated login
- Too many verification steps
- Unnecessary profile information
- Having to remember another account

Therefore:

> **Authentication friction is a first-class product problem.**

The application must make the first interaction extremely easy while still maintaining enough trust and safety for peer-to-peer services.

Do NOT design the system around a traditional "register → fill 10 fields → verify everything → finally enter app" flow.

---

# 3. Authentication Strategy

Use **Supabase Auth**.

The preferred login experience should support several authentication methods.

## Primary

### Magic Link / Email OTP

User enters:

```text
Email
```

Then:

```text
[ Kirim kode ]
```

or magic-link authentication.

Avoid forcing users to create and remember a password unless necessary.

---

## Student Verification

If institutional email verification is available, support it.

However:

**Do not make institutional email the only possible login mechanism.**

Students may have difficulty accessing institutional accounts or may prefer another authentication method.

The architecture should allow:

```text
Google
Email OTP / Magic Link
Phone OTP (future)
```

The account can later receive a:

```text
✓ Student Verified
```

badge.

---

# 4. Guest-First Experience

Users should be able to browse useful information **before logging in**.

For example:

Guest can:

- View available ride listings
- Search rides
- View general ride details
- Browse service categories

Login should only be required when performing an action that needs identity.

Examples:

```text
Browse rides       → No login
Search rides       → No login
View ride          → No login
Book ride          → Login required
Create ride        → Login required
Chat               → Login required
Create service     → Login required
```

This is intentional.

The goal is to let students understand the value of the application before asking them to authenticate.

---

# 5. Onboarding

Keep onboarding extremely short.

First visit:

```text
Welcome to Telkom Student Hub

Cari tumpangan.
Berbagi perjalanan.
Bantu sesama mahasiswa.

[ Mulai ]
```

Then directly show the home/search experience.

Do not force a long tutorial carousel.

After authentication, ask for additional profile information progressively.

For example:

```text
Nama
Foto
Nomor HP
Area tinggal
```

Only request information when it becomes necessary.

---

# 6. Recommended Stack

## Frontend

- Next.js
- TypeScript
- App Router
- Tailwind CSS
- Responsive mobile-first UI

## Backend / Platform

- Supabase
- Supabase Auth
- PostgreSQL
- Supabase Storage
- Supabase Realtime

Use Next.js Server Components where appropriate.

Use Client Components only when interaction/state requires them.

---

# 7. Architecture Principle

Use a modular service architecture.

The ride-sharing system should NOT become the entire application architecture.

Conceptually:

```text
                 TELKOM STUDENT HUB
                         │
          ┌──────────────┼──────────────┐
          │              │              │
          ▼              ▼              ▼
       RIDESHARE       TITIP          FUTURE
          │              │              │
          ▼              ▼              ▼
       Listings       Listings       Services
       Booking        Requests       Booking
       Trip           Delivery       Orders
       Rating         Rating         Rating
```

The common platform layer should provide:

- Users
- Profiles
- Authentication
- Verification
- Messaging
- Ratings
- Reports
- Notifications
- Service listings
- Bookings/orders

Individual services should build on these shared components.

---

# 8. MVP — Ride Sharing

## Passenger

Passenger can:

- Search rides
- Filter rides
- View ride details
- See driver profile
- See vehicle
- See price
- See available seats
- Request seats
- Cancel request
- View booking status
- View history
- Rate driver

## Driver

Driver can:

- Add vehicle
- Create ride
- Set origin
- Set destination
- Set departure date/time
- Set available seats
- Set suggested/contribution price
- Accept/reject passenger
- Cancel ride
- Start ride
- Complete ride
- Rate passengers

---

# 9. Ride Search UX

The search experience should be extremely simple.

Home:

```text
Mau pergi ke mana?

[ Dari mana? ]
[ Ke mana? ]

[Tanggal] [Jam]

[ Cari Tumpangan ]
```

Do not immediately expose advanced filters.

Advanced filters can be hidden under:

```text
Filter lainnya
```

Possible filters:

- Price
- Available seats
- Departure time
- Distance
- Rating

---

# 10. Ride Card

Each ride should be understandable at a glance.

Example:

```text
┌────────────────────────────────┐
│ 👤 Andi                  ★ 4.8 │
│                                │
│ Buahbatu  →  Telkom University │
│ 07:00                          │
│                                │
│ 2 kursi tersedia               │
│ Rp5.000 / orang               │
│                                │
│ [ Lihat perjalanan ]           │
└────────────────────────────────┘
```

Avoid displaying too much information.

---

# 11. Ride Creation

Driver flow:

```text
Buat perjalanan

Dari
[ __________________ ]

Ke
[ __________________ ]

Tanggal
[ ______ ]

Jam berangkat
[ ______ ]

Kursi tersedia
[ 2 ]

Kontribusi
[ Rp ______ ]

[ Publikasikan ]
```

Vehicle details should be selected separately rather than repeatedly entered.

---

# 12. Booking

Passenger selects:

```text
Jumlah kursi

[-] 1 [+]
```

Then:

```text
Total kontribusi
Rp5.000
```

Confirm:

```text
[ Ajukan booking ]
```

The exact payment mechanism is intentionally not part of the first MVP.

Do not force a payment gateway into the initial release.

---

# 13. Important Trust Model

This is a peer-to-peer student platform.

Trust should be visible without making the interface intimidating.

Profile can show:

```text
Andi
✓ Student Verified

★ 4.8
32 perjalanan

Bergabung sejak 2026
```

Do not expose sensitive student information.

Never publicly expose:

- Student ID number
- Private phone number
- Authentication email
- Exact home address

---

# 14. Safety

Users should be able to report:

- User
- Ride
- Service
- Message
- Suspicious behavior
- Incorrect vehicle information

Report flow:

```text
Laporkan

Alasan:
○ Perilaku tidak sesuai
○ Informasi palsu
○ Penipuan
○ Pelecehan
○ Lainnya

[ Kirim laporan ]
```

Admin can review reports.

---

# 15. Ratings

After a completed interaction:

```text
Bagaimana pengalamanmu?

☆ ☆ ☆ ☆ ☆

Tulis ulasan (opsional)

[ Kirim ]
```

Ratings are reusable across services.

For example:

```text
Ride → rating
Titip → rating
Delivery → rating
```

Use a common rating system rather than creating completely separate implementations.

---

# 16. Future Expansion — Jasa Penitipan

The architecture must support **titip / penitipan** without redesigning the entire application.

Examples:

### Titip Barang

Student A:

> "Saya bisa titip barang dari Bandung ke Telkom University."

Student B:

> "Saya ingin menitipkan barang."

### Titip Makanan

Example:

```text
Saya ke kantin X
Ada yang mau titip?
```

### Penitipan Barang Sementara

Example:

```text
Saya punya ruang untuk menitipkan barang selama 1 hari.
```

These should eventually become different service types under a common service platform.

---

# 17. Generic Service Model

Do not create the database so tightly coupled to rides that future services become difficult.

Conceptually:

```text
service_categories
    │
    ├── ride
    ├── titip_barang
    ├── titip_makanan
    └── future_service

service_listings
    │
    ├── provider
    ├── category
    ├── origin
    ├── destination
    ├── schedule
    ├── price
    └── status

service_orders
    │
    ├── customer
    ├── listing
    ├── quantity
    ├── status
    └── price
```

Ride-specific data can remain in ride-specific tables or metadata.

Do not force every service into identical fields.

---

# 18. Suggested Database Structure

## profiles

- id
- auth_user_id
- display_name
- avatar_url
- phone
- student_verified
- university
- bio
- rating_average
- rating_count
- created_at
- updated_at

## vehicles

- id
- owner_id
- brand
- model
- color
- license_plate
- capacity
- created_at
- updated_at

## service_categories

- id
- slug
- name
- description
- active
- created_at
- updated_at

Initial categories:

```text
ride
titip_barang
titip_makanan
```

Only `ride` is MVP-active.

## service_listings

- id
- provider_id
- category_id
- title
- description
- origin
- destination
- origin_lat
- origin_lng
- destination_lat
- destination_lng
- scheduled_at
- price
- capacity
- available_capacity
- status
- created_at
- updated_at

## service_orders

- id
- listing_id
- customer_id
- quantity
- total_price
- status
- note
- created_at
- updated_at

## ratings

- id
- order_id
- from_user_id
- to_user_id
- rating
- review
- created_at
- updated_at

## reports

- id
- reporter_id
- reported_user_id
- listing_id
- order_id
- reason
- description
- status
- created_at
- updated_at

---

# 19. Authentication/Profile Separation

Do not store all profile information directly in the Supabase Auth user object.

Use:

```text
Supabase Auth
      │
      ▼
profiles table
```

Authentication identity remains separate from public profile data.

This makes future authentication providers easier to support.

---

# 20. Navigation

Mobile navigation should be minimal.

Suggested:

```text
┌───────────────────────────────┐
│                               │
│          PAGE CONTENT         │
│                               │
├────────┬────────┬───────┬─────┤
│ Home   │ Search │ Activity│ Me│
└────────┴────────┴───────┴─────┘
```

Do not expose every feature in the bottom navigation.

Services can appear under Home/Search.

---

# 21. Home Screen

The home screen should prioritize actions.

Example:

```text
Halo, Andi 👋

Mau melakukan apa?

[ 🚗 Cari tumpangan ]

[ 📦 Titip barang ]

──────────────

Perjalanan di sekitar kamu

[ Ride Card ]

[ Ride Card ]
```

Future services can appear without redesigning the entire home screen.

---

# 22. Progressive Authentication

The application should not repeatedly interrupt users with login prompts.

Rules:

### Anonymous

Can:

- Browse
- Search
- View

### Authenticated

Can:

- Book
- Create listing
- Chat
- Rate
- Report

### Verified

Can access trust-sensitive functionality depending on future policy.

Examples:

- Creating certain services
- Becoming a driver
- Handling physical goods

Verification requirements should be introduced only when needed.

---

# 23. Mobile/WebView Requirements

The website must work well in:

- Chrome Android
- Desktop browser
- Android WebView

Avoid:

- Hover-only interactions
- Tiny buttons
- Complex desktop tables for user-facing pages
- Browser APIs unavailable in WebView unless feature-detected
- Mandatory desktop layouts

Buttons should generally be touch-friendly.

Important actions should be reachable with one hand.

---

# 24. PWA

Prepare the application to become a PWA.

Include architecture for:

- Web manifest
- App icons
- Installable experience
- Responsive layout

Do not require PWA installation to use the application.

---

# 25. Notifications

Initial MVP:

- In-app notifications

Future:

- Web push
- Android push notifications

Examples:

```text
Booking diterima
Booking ditolak
Perjalanan akan segera dimulai
Pesan baru
Laporan diproses
```

---

# 26. Realtime

Supabase Realtime can later support:

- Booking status updates
- Chat
- Notifications
- Ride changes

Do not implement realtime everywhere by default.

Use it where live updates materially improve the experience.

---

# 27. Maps

Maps are useful but should not block the MVP.

Design the data model to support:

- Latitude
- Longitude
- Location name

The first version can use text-based locations.

Later integrate a map provider.

Do not tightly couple the application to a single maps provider.

---

# 28. Payments

Do NOT require online payment for MVP.

Initially:

```text
Harga / kontribusi
+
Booking
+
Status
```

Payment can later support:

- Cash
- Bank transfer
- QRIS
- Payment gateway

The payment layer should be designed as an optional module.

---

# 29. Admin

Admin features:

- User list
- User details
- Verification management
- Ride/listing management
- Order/booking management
- Reports
- Suspend/restore user
- Disable listing
- Basic statistics

Admin UI does not need to be mobile-first to the same extent as the public application.

---

# 30. Security

Use:

- Supabase Row Level Security
- Server-side authorization
- Input validation
- Protected mutations
- Secure storage policies
- Rate limiting where appropriate
- Ownership checks

Never trust client-side role information.

Example:

A user must not be able to change:

```text
provider_id
owner_id
order.customer_id
```

by simply modifying the request.

---

# 31. Agent Development Instructions

Before coding:

1. Inspect the repository.
2. Check whether a Next.js project already exists.
3. Check installed dependencies.
4. Do not overwrite existing work unnecessarily.
5. Identify environment variables required.
6. Create a clear project structure.
7. Create the database schema/migrations before dependent features.

Use TypeScript strictly.

Prefer reusable components.

Avoid unnecessary abstraction.

Do not build future features unless they affect the MVP architecture.

---

# 32. Suggested Next.js Structure

```text
app/
├── (public)/
│   ├── page.tsx
│   ├── search/
│   └── rides/
│
├── (auth)/
│   ├── login/
│   └── callback/
│
├── dashboard/
│
├── rides/
│   ├── create/
│   ├── [id]/
│   └── bookings/
│
├── profile/
│
├── activity/
│
├── admin/
│
└── api/

components/
├── ui/
├── auth/
├── rides/
├── profile/
├── services/
└── navigation/

lib/
├── supabase/
├── auth/
├── services/
├── validation/
└── utils/

types/
```

This is a guideline, not a rigid requirement.

---

# 33. UX Principles

The application must follow these principles:

### 1. Value before login

Let users see what the application does before authentication.

### 2. Minimum required information

Only ask for information when needed.

### 3. One primary action per screen

Avoid overwhelming students with options.

### 4. Mobile first

Assume most users are on phones.

### 5. Fast

Avoid unnecessary loading and large client-side bundles.

### 6. Familiar

Use common patterns students already understand.

### 7. Trust without bureaucracy

Verification should increase trust without making onboarding painful.

### 8. Expandable

Adding a new student service should not require rebuilding authentication, profiles, ratings, orders, or reports.

---

# 34. MVP Definition

MVP is complete when a student can:

1. Open the site without logging in.
2. Browse/search rides.
3. Understand the service without an onboarding tutorial.
4. Authenticate with minimal friction.
5. Complete their profile progressively.
6. Create a vehicle.
7. Create a ride.
8. Find another student's ride.
9. Request a seat.
10. Accept/reject the request.
11. Complete the trip.
12. Rate the other participant.
13. Report a problem.
14. Use the entire flow comfortably on a smartphone.

---

# 35. Important Product Constraint

Do not optimize the first version for feature count.

Optimize for this flow:

```text
Open app
    ↓
Understand immediately
    ↓
Find useful ride
    ↓
Login only when necessary
    ↓
Book
    ↓
Ride
    ↓
Done
```

The user should never feel:

> "I have to register first before I can even see whether this app is useful."

---

# 36. Future Platform Direction

Eventually the application can become:

```text
             TELKOM STUDENT HUB
                     │
       ┌─────────────┼─────────────┐
       ▼             ▼             ▼
    RIDE SHARE      TITIP        SERVICES
       │             │             │
       ▼             ▼             ▼
    Transport      Goods         Student
                                Services
```

The common identity, trust, rating, messaging, reporting, notification, and order infrastructure should be reusable across all services.

---

# 37. Development Priority

### Phase 1 — Foundation

- Next.js setup
- Supabase setup
- Authentication
- Guest access
- Profiles
- Mobile navigation
- Home

### Phase 2 — Ride MVP

- Vehicle
- Create ride
- Search ride
- Ride details
- Booking
- Driver approval
- Trip completion

### Phase 3 — Trust

- Ratings
- Reports
- Verification badge
- Basic moderation

### Phase 4 — Mobile

- PWA
- WebView compatibility
- Push notification preparation

### Phase 5 — Expansion

Only after the ride flow is stable:

- Titip barang
- Titip makanan
- Other peer-to-peer services

---

# 38. Definition of Done

A feature is complete only when:

- UI exists
- Database support exists
- Validation exists
- Authorization exists
- Mobile layout works
- Loading state exists where needed
- Empty state exists where needed
- Error state exists where needed
- Success feedback exists
- No obvious console/runtime errors exist
- Normal user flow has been tested



---

# 39. UI Component System — shadcn/ui

Use **shadcn/ui** as the primary reusable UI component system.

The goal is to produce a polished, consistent, accessible interface without building every component from scratch.

## Installation

Use the official shadcn/ui setup compatible with the selected Next.js project.

Preferred stack:

- Next.js
- TypeScript
- Tailwind CSS
- shadcn/ui
- Radix UI primitives through shadcn components
- Lucide icons

Do not install an additional large component library such as Material UI, Chakra UI, Ant Design, or DaisyUI unless explicitly requested.

The project should have one coherent UI system.

---

## 39.1 Components to Use

Prefer shadcn/ui components for common interactions.

Initial components:

- Button
- Input
- Label
- Textarea
- Select
- Checkbox
- Radio Group
- Switch
- Dialog
- Drawer
- Sheet
- Dropdown Menu
- Navigation Menu
- Tabs
- Card
- Badge
- Avatar
- Separator
- Skeleton
- Alert
- Alert Dialog
- Toast / Sonner
- Tooltip
- Popover
- Command
- Calendar
- Table
- Form

Only add components when they are actually needed.

---

## 39.2 Mobile-First Component Behavior

The UI must be designed for smartphone usage first.

Use:

- `Sheet` or `Drawer` for mobile filters
- `Dialog` for confirmation
- `Popover` for compact selectors
- `Command` for searchable location/user selection
- `Calendar` for dates
- Large touch targets
- Sticky bottom actions where appropriate

Avoid forcing desktop-style modals onto small screens.

Example:

```text
Desktop:
[ Filter sidebar ]

Mobile:
[ Filter ] → opens Sheet
```

---

## 39.3 Ride Card

Build a reusable:

```text
<RideCard />
```

using shadcn components.

Example structure:

```text
Card
 ├── Avatar
 ├── Driver name
 ├── Badge
 ├── Rating
 ├── Route
 ├── Departure time
 ├── Available seats
 ├── Price
 └── Button
```

Do not create a separate card implementation for every page.

---

## 39.4 Authentication UI

Use shadcn components for the login experience.

The login page should remain extremely simple.

Example:

```text
┌─────────────────────────────┐
│                             │
│       Telkom Student Hub    │
│                             │
│  Masuk untuk melanjutkan    │
│                             │
│  [ email@example.com      ] │
│                             │
│  [ Kirim kode              ] │
│                             │
│  ───────── atau ─────────   │
│                             │
│  [ Continue with Google ]    │
│                             │
└─────────────────────────────┘
```

Do not add unnecessary fields.

Use:

- Input
- Button
- Separator
- Alert
- Form
- Toast/Sonner

---

## 39.5 Forms

Use shadcn/ui form patterns with proper validation.

Preferred approach:

- React Hook Form
- Zod
- shadcn/ui Form components

Example:

```text
Form
 ├── FormField
 │    ├── FormLabel
 │    ├── FormControl
 │    ├── Input
 │    └── FormMessage
```

Validation must exist on both:

- Client side for immediate feedback
- Server side for security

Do not rely only on client validation.

---

## 39.6 Feedback

Every important action should provide feedback.

Examples:

### Success

```text
✓ Perjalanan berhasil dibuat
```

### Error

```text
Tidak dapat membuat perjalanan.
Coba lagi.
```

### Loading

Use:

```text
Skeleton
```

or button loading states.

Do not leave users staring at a frozen interface.

Use Sonner/toast for lightweight feedback.

Use Alert Dialog when user confirmation is required.

---

## 39.7 Empty States

Every major list needs an intentional empty state.

Example:

```text
Belum ada perjalanan

Belum ada perjalanan yang sesuai
dengan pencarianmu.

[ Ubah pencarian ]
```

Avoid blank pages.

---

## 39.8 Navigation

Use shadcn-compatible navigation patterns.

Desktop:

```text
Logo
Home
Cari
Aktivitas
Profile
```

Mobile:

```text
┌─────────────────────────────┐
│                             │
│          Content            │
│                             │
├──────┬──────┬───────┬──────┤
│ Home │ Cari │Aktivitas│ Me │
└──────┴──────┴───────┴──────┘
```

Use icons from Lucide.

Do not use icons alone for unfamiliar actions; pair them with labels when necessary.

---

## 39.9 Design Language

The visual design should feel:

- Modern
- Friendly
- Lightweight
- Student-oriented
- Trustworthy
- Not corporate-heavy

Avoid:

- Excessive gradients
- Excessive shadows
- Tiny text
- Too many cards
- Dense dashboards
- Excessive animations

Use whitespace and hierarchy rather than decoration.

---

## 39.10 Theme

Support:

- Light mode
- Dark mode

Use CSS variables / shadcn theme tokens.

Do not hard-code colors throughout components.

Prefer semantic tokens such as:

```text
background
foreground
primary
secondary
muted
accent
destructive
border
input
ring
card
```

This makes future branding changes easier.

---

## 39.11 Accessibility

Use shadcn/Radix accessibility primitives correctly.

Requirements:

- Keyboard accessible
- Visible focus states
- Proper labels
- Accessible dialogs
- Accessible dropdowns
- Sufficient contrast
- Do not rely on color alone
- Buttons must have meaningful labels

Mobile accessibility is also important.

---

## 39.12 Component Rules for the Coding Agent

When implementing UI:

1. Check whether a shadcn/ui component already exists before creating a custom equivalent.
2. Reuse existing components.
3. Do not duplicate component implementations.
4. Keep domain components separate from generic UI components.
5. Put generic components under:

```text
components/ui/
```

6. Put ride-specific components under:

```text
components/rides/
```

7. Put service-specific components under:

```text
components/services/
```

8. Put authentication components under:

```text
components/auth/
```

Example:

```text
components/
├── ui/
│   ├── button.tsx
│   ├── card.tsx
│   ├── dialog.tsx
│   └── ...
│
├── auth/
│   ├── login-form.tsx
│   └── otp-form.tsx
│
├── rides/
│   ├── ride-card.tsx
│   ├── ride-search.tsx
│   ├── ride-form.tsx
│   └── booking-dialog.tsx
│
└── services/
    ├── service-card.tsx
    └── service-category.tsx
```

---

## 39.13 Avoid UI Overengineering

shadcn/ui is a component toolkit, not a reason to use every component.

For a simple action:

```text
<Button>Booking</Button>
```

is preferable to creating a complex custom interaction.

Use the smallest component composition that provides a good UX.

---

## 39.14 Suggested Initial shadcn Components

Before implementing the main UI, install only the components likely to be needed:

```text
button
card
input
label
form
textarea
select
badge
avatar
separator
sheet
dialog
alert-dialog
dropdown-menu
tabs
calendar
popover
command
skeleton
alert
sonner
```

The agent may add additional shadcn components later when a real feature requires them.

---

## 39.15 UI Acceptance Criteria

The UI is considered complete when:

- All major screens use the same design language.
- Repeated UI patterns use reusable shadcn components.
- Forms have consistent validation.
- Loading states are visible.
- Empty states are intentional.
- Errors are understandable.
- Mobile interactions work with touch.
- Dialogs and sheets work correctly on small screens.
- Light/dark mode does not break readability.
- No major page introduces a completely different component library.


---

# 40. Deployment — Vercel Demo

The project must be designed so it can be deployed as a **Vercel application** for demonstration and early testing.

The first deployment target is:

```text
Next.js
    ↓
Vercel
    ↓
Supabase
```

The application should NOT require a dedicated VPS for the MVP/demo.

---

## 40.1 Vercel Compatibility

The project must use Next.js features that are compatible with Vercel's standard deployment model.

Prefer:

- Next.js App Router
- Server Components where appropriate
- Server Actions where appropriate
- Route Handlers when an API endpoint is needed
- Static generation where appropriate
- Vercel-compatible serverless execution

Avoid dependencies that require:

- A permanently running Node.js process
- Custom server configuration
- Local filesystem persistence
- Docker-only deployment
- Long-running background processes
- In-memory application state that must survive requests

The application must remain functional when individual serverless executions are short-lived.

---

# 40.2 Supabase as Persistent Backend

Persistent application data must live in Supabase/PostgreSQL.

Do NOT use:

```text
local JSON files
local SQLite files
server memory
temporary filesystem storage
```

for production/demo application state.

Use Supabase for:

- Authentication
- PostgreSQL database
- Storage
- Realtime when required

This allows the Vercel deployment to remain stateless.

---

# 40.3 Environment Variables

All credentials and deployment-specific configuration must use environment variables.

Example:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

Never commit secrets to Git.

Never place the Supabase service-role key in client-side code.

Use Vercel Environment Variables for:

- Production
- Preview
- Development

Only expose variables prefixed with:

```text
NEXT_PUBLIC_
```

when they are genuinely safe for browser use.

---

# 40.4 Vercel Project Setup

The repository should be deployable by connecting it to Vercel.

Expected flow:

```text
GitHub Repository
       ↓
     Vercel
       ↓
   Build Next.js
       ↓
    Deploy
       ↓
   Live Demo
```

The agent should ensure:

```text
npm run build
```

passes before considering the project deployable.

Also verify:

```text
npm run lint
```

when linting is configured.

---

# 40.5 Demo Stability Target

The application is intended to remain available as a demo for approximately **6 months**.

The architecture should therefore prioritize:

- Low maintenance
- Low operational complexity
- Stateless hosting
- Managed database
- Minimal dependencies
- No manually maintained server
- No required local machine
- Automatic deployment from Git

The project should not depend on the developer's personal computer being online.

---

# 40.6 Free/Low-Cost Service Awareness

The agent should prefer services that have a practical free or low-cost tier for a student demo.

Primary architecture:

```text
Vercel
+
Supabase
+
GitHub
```

Do not introduce paid infrastructure unless explicitly requested.

However, the agent must NOT assume that a free tier guarantees six months of uninterrupted service.

Before deployment, document:

- Expected resource usage
- Free-tier limitations
- Storage usage
- Database usage
- Authentication limits
- Realtime usage
- Any expiration or inactivity policy that could affect the demo

The application itself should remain portable if a provider needs to be changed later.

---

# 40.7 Prevent Unnecessary Resource Consumption

For a student demonstration, optimize for low usage.

Avoid:

- Aggressive polling
- Infinite realtime subscriptions
- Unnecessary image uploads
- Large files
- High-frequency GPS tracking
- Constant background requests
- Automatically refreshing pages every few seconds

Use event-driven/realtime updates only when needed.

For example:

```text
Booking status
    ↓
Realtime update when status changes
```

instead of:

```text
Every 2 seconds:
GET /booking/status
```

---

# 40.8 Image/File Storage

User-uploaded files should use Supabase Storage.

Examples:

- Profile photo
- Vehicle photo
- Future verification documents

Do not store uploaded files inside the Next.js project filesystem.

Implement reasonable file constraints:

- Maximum file size
- Accepted MIME types
- Image optimization/compression where appropriate

Do not allow arbitrary file uploads.

---

# 40.9 Database Reliability

Use PostgreSQL constraints and indexes where appropriate.

Important indexes may include:

- service_listings.status
- service_listings.scheduled_at
- service_listings.provider_id
- service_orders.customer_id
- service_orders.listing_id
- profiles.student_verified

Use foreign keys where appropriate.

Use database-level constraints for important integrity rules rather than relying entirely on frontend validation.

---

# 40.10 Row Level Security

Supabase Row Level Security must be enabled for application tables containing user data.

Examples:

A user can:

```text
Read public ride listings
```

but cannot:

```text
Modify another user's ride
```

A passenger can:

```text
Create their own booking
Read their own booking
```

but cannot:

```text
Change another passenger's booking
```

Admin access must be handled securely.

Do not trust a client-supplied:

```text
role = admin
```

---

# 40.11 Authentication in Vercel

Authentication must work correctly across:

- Local development
- Vercel Preview
- Vercel Production

Configure Supabase redirect URLs for the deployed domains.

The agent should document the required Supabase Auth configuration.

Example concept:

```text
Development
http://localhost:3000

Vercel Preview
https://<preview-domain>

Production
https://<production-domain>
```

Do not hard-code localhost callback URLs into production logic.

---

# 40.12 Domain

A custom domain is optional.

The first demo can use the Vercel-provided domain:

```text
<project-name>.vercel.app
```

If a custom domain is later available, the application should support it without code changes.

---

# 40.13 Build Verification

Before deployment, the agent must verify:

```bash
npm install
npm run lint
npm run build
```

If tests exist:

```bash
npm test
```

The agent must resolve build-blocking errors before declaring deployment-ready.

---

# 40.14 Deployment Documentation

Create a separate:

```text
DEPLOYMENT.md
```

containing:

1. Requirements
2. Supabase project creation
3. Required environment variables
4. Local development setup
5. GitHub setup
6. Vercel import/deployment
7. Supabase redirect configuration
8. Database migration/setup
9. Storage setup
10. Demo verification checklist
11. How to redeploy
12. How to troubleshoot authentication issues

The documentation should be understandable to a student developer.

---

# 40.15 Demo Seed Data

The project should optionally provide safe demo/seed data.

Example:

```text
Demo Driver
Demo Passenger
Several example rides
Example vehicles
Example completed trip
Example ratings
```

Do not put real student personal information into seed data.

Seed data must be clearly identifiable as demo data.

If seed scripts are provided, document how to reset or recreate demo data safely.

---

# 40.16 Six-Month Maintenance Strategy

The project should be designed for low-maintenance operation.

Do:

- Keep dependencies reasonably current
- Avoid unnecessary packages
- Use managed services
- Keep database schema documented
- Keep deployment instructions documented
- Use Git version control
- Keep environment variables documented
- Keep demo data reproducible

Do NOT:

- Depend on a local server
- Depend on manual cron jobs running on a personal PC
- Store persistent state in memory
- Require manual database edits for normal operation
- Use undocumented external APIs as critical dependencies

---

# 40.17 Portability

Although Vercel is the primary demo host, avoid unnecessary vendor lock-in.

Business logic should remain mostly in:

- Next.js
- PostgreSQL
- Supabase-compatible APIs

The application should theoretically be movable to another Next.js-compatible hosting provider later.

Do not build the core product around Vercel-only proprietary functionality unless there is a clear benefit.

---

# 40.18 Deployment Definition of Done

The project is deployment-ready when:

- `npm run build` succeeds
- Environment variables are documented
- No secrets are committed
- Supabase database is configured
- RLS policies are active
- Authentication works on the deployed domain
- Guest pages work without login
- Login works from Vercel
- Ride search works
- Ride creation works
- Booking works
- Rating works
- Mobile layout works
- Vercel deployment succeeds
- `DEPLOYMENT.md` exists
- A fresh developer can reproduce the deployment using the documentation

---

# 40.19 Important Agent Rule

Do not optimize the application around an assumption that Vercel or Supabase free-tier limits will remain unchanged for six months.

Instead:

1. Keep resource usage low.
2. Document current provider limits at deployment time.
3. Avoid unnecessary background workloads.
4. Keep the application portable.
5. Make provider-dependent features modular.

The six-month goal means:

> **The project should be capable of being maintained as a low-traffic demo for approximately six months with minimal operational work.**

It does NOT mean the agent should assume guaranteed free hosting for six months.
