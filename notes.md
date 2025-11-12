# Setup & Implementation Notes - Firebase

> **Branch:** feat/firebase
> **Platform:** Firebase (Auth + Firestore)
> **Date:** 2025-11-06

---

## Setup Experience

### Initial Setup

- ✅ Branched from `main` (UI shell complete)
- ✅ Installed Firebase SDK (`npm install firebase`)
- ✅ Created Firebase project in console (grocery-share-app)
- ✅ Enabled Authentication (Email/Password)
- ✅ Created Firestore database
- ✅ Set up Firebase config in `src/lib/firebase.ts`

**Time taken:** ~10 minutes (Firebase console + npm install)

**Pain points:**
- TBD - will document as implementation progresses

---

## UI Components Built

### Pages
- [x] AuthPage - Login/Sign Up with tabs
- [x] DashboardPage - List overview with create functionality
- [x] ListPage - Individual list items with CRUD operations

### Components
- [x] ShareModal - Private invite & public link UI

### Mock Data
- [x] Mock users, lists, and items
- [x] TypeScript interfaces for data models

---

## Routing Structure

**Decided on:** `/:userId/:listId` pattern
- Better semantics (shows ownership)
- More shareable URLs
- RESTful structure

Example: `http://localhost:5173/u1/l1`

---

## Developer Experience Notes

### What Went Well
- shadcn/ui components worked perfectly with Tailwind v4
- TypeScript strict mode caught issues early
- Hot reload was instant
- Component composition felt natural

### Challenges
- None for the static shell

### Design Decisions
- Used stubbed `console.log()` functions for all interactions
- Set `isAuthenticated = true` to bypass auth for UI testing
- Clean, minimal design to make BaaS integration easier

---

## Next Steps

This shell will be used as the base for three feature branches:
1. `feat/firebase` - Firebase implementation
2. `feat/supabase` - Supabase implementation
3. `feat/appwrite` - Appwrite implementation

Each branch should copy this file and document their specific setup experience.

---

## Screenshots / Visual Notes

(Add screenshots of key pages here when needed)

---

## Questions / Decisions Made

- **Q:** Should we use `/list/:id` or `/:userId/:listId`?
  - **A:** Chose `/:userId/:listId` for better semantics and shareability

---

## Code Snippets / Learnings

```typescript
// Stubbed function pattern used throughout
const handleLogin = (email, pass) => console.log('TODO: Login', email);
```

---

## Firebase-Specific Implementation

### Data Model (Firestore)

```
collections/
├── lists/
│   ├── {listId}
│   │   ├── name: string
│   │   ├── ownerId: string
│   │   ├── collaborators: string[] (array of uids)
│   │   ├── publicReadable: boolean
│   │   └── publicId: string (optional)
│   └── items/ (subcollection)
│       └── {itemId}
│           ├── name: string
│           └── checked: boolean
└── users/
    └── {uid}
        └── email: string
```

### Security Rules

Status: [ ] Not implemented yet

### Sharing Implementation

**Private Sharing (Invite by Email):**
- [ ] Look up user by email from `users` collection
- [ ] Add user's UID to `collaborators` array in list document

**Public Sharing (Read-Only Link):**
- [ ] Generate unique `publicId`
- [ ] Set `publicReadable: true` on list document
- [ ] Security rules allow anonymous read if `publicReadable === true`

### Real-time Updates

- [ ] Use `onSnapshot` on items subcollection
- [ ] Real-time sync for collaborative editing

---

## For the Article

**Key points to mention:**
- Firebase setup was quick (SDK install + console config)
- Firestore subcollections vs flat tables
- Security rules are separate from application code
- Challenge: Looking up users by email requires custom `users` collection
- Real-time with `onSnapshot` is straightforward
