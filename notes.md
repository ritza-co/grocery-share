# Setup & Implementation Notes

> **Branch:** main (UI Shell)
> **Platform:** N/A (Static UI only)
> **Date:** 2025-11-06

---

## Setup Experience

### Initial Setup

- ✅ Created React 19 + TypeScript + Vite project
- ✅ Installed Tailwind CSS v4
- ✅ Configured shadcn/ui (New York variant)
- ✅ Installed React Router for navigation

**Time taken:** ~30 minutes

**Pain points:** None - standard setup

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

## For the Article

**Key points to mention:**
- Clean separation of UI and backend logic
- Component-first approach makes BaaS swapping easy
- TypeScript interfaces define the data contract
- URL structure supports multi-user sharing patterns
