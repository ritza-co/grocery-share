# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a **BaaS Comparison Project** for SimpleTechGuides (Ritza). The goal is to build an identical "Shared Shopping List" app on three different Backend-as-a-Service platforms (Firebase, Supabase, and Appwrite) to compare their Developer Experience, security implementation, and pricing.

### The "UI Shell" Methodology

This project uses a specific branching strategy:

1. **`main` branch**: Contains the complete, static frontend UI (the "shell") with mock data and stubbed functions
2. **`feat/firebase`**: Firebase implementation branched from main
3. **`feat/supabase`**: Supabase implementation branched from main
4. **`feat/appwrite`**: Appwrite implementation branched from main

**Critical**: When working on BaaS-specific features, ensure you're on the correct feature branch. The main branch should remain a pure, unwired frontend.

## Development Commands

```bash
# Start development server with HMR
npm run dev

# Build for production (runs TypeScript compiler + Vite build)
npm run build

# Run ESLint
npm run lint

# Preview production build locally
npm run preview

# Add shadcn/ui components
npx shadcn@latest add <component-name>
```

## Tech Stack

- **Framework**: React 19 + TypeScript + Vite
- **Styling**: Tailwind CSS v4 (using @tailwindcss/vite plugin)
- **UI Components**: shadcn/ui with "new-york" style variant
- **Icons**: lucide-react
- **Path Aliases**: `@/` maps to `src/`

## shadcn/ui Configuration

The project uses shadcn/ui with the following configuration:

- **Style**: `new-york`
- **Base Color**: `neutral`
- **CSS Variables**: Enabled (defined in `src/index.css`)
- **Icon Library**: `lucide-react`

Components are installed to `src/components/ui/`. Use the `cn()` utility from `src/lib/utils.ts` for conditional className merging.

## Mock Data Structure (for main branch)

When building UI components on the main branch, use this mock data structure:

```typescript
// Mock User
{ uid: 'u1', email: 'user@example.com' }

// Mock Lists
[
  { id: 'l1', name: 'Weekly Groceries', ownerId: 'u1' },
  { id: 'l2', name: 'Hardware Store', ownerId: 'u2' }
]

// Mock Items
[
  { id: 'i1', listId: 'l1', name: 'Milk', checked: false },
  { id: 'i2', listId: 'l1', name: 'Eggs', checked: true }
]
```

## Required Components (main branch)

The static UI shell requires these components/pages:

### Pages
- **AuthPage**: Toggle between "Login" and "Sign Up" forms (email/password)
  - Include error states and loading indicators
- **DashboardPage**:
  - Shows "My Lists" section with both owned and shared lists
  - Each list card shows "Owned by you" or "Shared with you"
  - "Create New List" button/form
  - Logout button in header
  - Loading state while fetching lists
- **ListPage**:
  - Displays list name in header with back button
  - Shows "Read Only" badge for lists without edit permission
  - Shows "Owned by [email]" for read-only lists
  - Renders ItemComponent for each item with checkbox and delete button
  - "Add Item" form (only visible if user has edit permission)
  - "Share" button (only visible if user has edit permission)
  - Loading state while fetching items
  - Checkboxes disabled and delete buttons hidden for read-only viewers

### Components
- **ShareModal**:
  - Private Invite: "Invite by Email" form with success/error messages
  - Public Link: "Get Public Share Link" button that generates and displays URL
  - Copy to clipboard functionality with visual feedback
  - Loading states for async operations

### Stubbed Functions (main branch only)

All interactive functions should be stubbed with console.log on the main branch:

```typescript
const handleLogin = (email, pass) => console.log('TODO: Login', email);
const handleCreateList = (name) => console.log('TODO: Create List', name);
const handleAddItem = (listId, itemName) => console.log('TODO: Add Item', listId, itemName);
const handleToggleItem = (itemId) => console.log('TODO: Toggle Item', itemId);
const handleInviteUser = (listId, email) => console.log('TODO: Invite', listId, email);
const handleGetPublicLink = (listId) => console.log('TODO: Get Public Link', listId);
```

## URL Structure

All implementations must use the `/:userId/:listId` pattern for list URLs:
- Better semantics showing list ownership
- More shareable URLs
- RESTful structure
- Example: `http://localhost:5173/abc123/list456`

## BaaS Implementation Notes

### Firebase (feat/firebase branch)
- **Data Model**: Firestore collections with `lists` collection and `items` subcollection
  - Lists: `{ name, ownerId, collaborators: [], publicReadable: false, publicId?, createdAt }`
  - Items subcollection: `{ name, checked, createdAt }`
  - Users collection: `{ email, createdAt }` (created on signup for email lookup)
- **Sharing**:
  - Private: Uses `collaborators: [uid]` array, users added via email lookup
  - Public: Uses `publicReadable: boolean` and unique `publicId`
- **Real-time**: `onSnapshot` on both lists and items collections
- **Permission Logic**: Client-side check (owner OR in collaborators array)
- **Security**: Implemented via `firestore.rules`
- **Challenge**: Looking up users by email requires separate users collection created on signup
- **Note**: Avoid composite indexes by sorting in JavaScript instead of using `orderBy` with `where`

### Supabase (feat/supabase branch)
- **Data Model**: PostgreSQL tables (`lists`, `items`, `list_collaborators` junction table)
  - Lists: `{ name, owner_id, public_id?, created_at }`
  - Items: `{ list_id, name, checked, created_at }`
  - list_collaborators: `{ list_id, user_id }` (junction table)
- **Sharing**:
  - Private: Junction table with user lookups via RPC function
  - Public: `public_id` UUID column for public links
- **Real-time**: `supabase.channel().on('postgres_changes', ...)`
- **Permission Logic**: Implemented via RLS policies on database level
- **Security**: Row Level Security (RLS) policies
- **Challenge**: Requires RPC function `get_user_id_by_email` for invite feature
- **Note**: RLS policies must check parent list permissions for items table

### Appwrite (feat/appwrite branch)
- **Data Model**: Collections with one-to-many relationships
  - Lists: `{ name, ownerId, publicId?, createdAt }`
  - Items: `{ name, checked, createdAt }` (with relationship to lists)
- **Sharing**:
  - Private: Document permissions with `Permission.update(Role.user(userId))`
  - Public: `Permission.read(Role.any())` for public access
- **Real-time**: `client.subscribe('databases.*.collections.*.documents', ...)`
- **Permission Logic**: Co-located with data via permission APIs
- **Security**: Document-level permissions set at creation/update time
- **Advantage**: Built-in user lookup by email via `users.list(Query.equal('email', email))`
- **Note**: Security is imperative (set permissions in code) vs declarative (separate rules files)

## Key Architecture Decisions

1. **Real-time Updates**: All three implementations use their respective real-time subscription APIs
   - Lists must update in real-time on Dashboard
   - Items must update in real-time on ListPage
   - Changes from other users should appear immediately
2. **Read-Only Access**: Public links grant view-only permissions
   - Checkboxes disabled for read-only viewers
   - Add/delete buttons hidden for read-only viewers
   - "Read Only" badge and owner email displayed in header
3. **Dual List Queries**: Dashboard must show both owned AND shared lists
   - Separate queries for `ownerId == uid` and `collaborators contains uid`
   - Merge results and remove duplicates
   - Sort by creation date (newest first)
4. **Sharing is the Core Test**: The complexity of implementing private invites and public read-only links is the primary comparison metric
5. **Security Models**: Each platform's approach to securing shared data is fundamentally different:
   - Firebase: Declarative rules in a separate file (`firestore.rules`)
   - Supabase: SQL-based RLS policies with PostgreSQL functions
   - Appwrite: Imperative permission APIs at document creation/update time

## Implementation Requirements

All implementations must include:

1. **User Creation on Signup**: Store user email in database for email lookup functionality
2. **Loading States**: Show loading indicators during async operations
3. **Error Handling**: Display user-friendly error messages for failed operations
4. **Success Feedback**: Show success messages for sharing actions (3-second auto-dismiss)
5. **Permission Checking**: Client-side logic to determine if user can edit a list
6. **Copy to Clipboard**: Visual feedback when copying public links
7. **Logout**: Logout button in dashboard header

## TypeScript Configuration

- **Strict Mode**: Enabled
- **Build Info**: Stored in `node_modules/.tmp/`
- **Target**: ES2022
- **Module Resolution**: Bundler mode (Vite-optimized)

## Article Deliverables

Each feature branch should produce a `report_<platform>.md` file containing:
- Data model/schema
- Security rules/policies/permissions
- Code snippets for sharing implementation
- DevEx notes and challenges encountered
