# Implementation Documentation

This directory contains detailed implementation notes for the Grocery Share BaaS comparison project.

## Overview

The Grocery Share project implements the same "Shared Shopping List" application on three different Backend-as-a-Service platforms to compare their Developer Experience, security implementation, and overall approach.

## Documentation Files

### [notes-ui-shell.md](./notes-ui-shell.md)
**Branch:** `main`
**Platform:** N/A (Static UI only)

Documents the creation of the static UI shell with mock data. This shell was used as the foundation for all three BaaS implementations.

**Key Highlights:**
- React 19 + TypeScript + Vite setup
- shadcn/ui component library configuration
- Static UI components with stubbed functions
- Routing structure (`/:userId/:listId`)

---

### [notes-firebase.md](./notes-firebase.md)
**Branch:** `feat/firebase`
**Platform:** Firebase (Firestore + Authentication)

Documents the Firebase implementation with Firestore NoSQL database and declarative security rules.

**Key Highlights:**
- Firestore collections with subcollections
- Declarative `firestore.rules` security model
- Array-based collaborators approach
- Real-time updates with `onSnapshot`
- Server timestamp for consistency
- Composite index avoidance strategy

**Security Model:** Separate rules file with declarative logic

---

### [notes-supabase.md](./notes-supabase.md)
**Branch:** `feat/supabase`
**Platform:** Supabase (PostgreSQL + Real-time)

Documents the Supabase implementation with PostgreSQL database and Row Level Security policies.

**Key Highlights:**
- PostgreSQL schema with junction tables
- Row Level Security (RLS) policies in SQL
- RPC functions for email lookup
- Real-time subscriptions via Postgres NOTIFY/LISTEN
- Dual query pattern for owned + shared lists
- Circular dependency resolution in RLS policies

**Security Model:** Database-level RLS policies with SQL

**Critical Issue Solved:** Infinite recursion in RLS policies (error 42P17)

---

### [notes-appwrite.md](./notes-appwrite.md)
**Branch:** `feat/appwrite`
**Platform:** Appwrite (Document Database + Real-time)

Documents the Appwrite implementation with document-level permissions and built-in relationships.

**Key Highlights:**
- Document database with relationship attributes
- Imperative document-level permissions
- Permissions co-located with data (`$permissions` field)
- Auto-filtering by permissions (no dual queries)
- Built-in relationships with cascade delete
- Fastest setup time (15 minutes)

**Security Model:** Imperative permissions set per-document in code

---

## Comparison Summary

| Feature | Firebase | Supabase | Appwrite |
|---------|----------|----------|----------|
| **Data Model** | NoSQL (documents) | SQL (relational) | NoSQL (documents) |
| **Security** | Declarative rules file | Database RLS policies | Imperative per-document |
| **Collaborators** | Array in document | Junction table | Document permissions |
| **User Lookup** | Separate collection | RPC functions | REST API endpoint |
| **Real-time** | `onSnapshot` | Postgres subscriptions | Channel subscriptions |
| **Setup Time** | ~25 minutes | ~20 minutes | ~15 minutes |
| **Learning Curve** | Medium | Steep (RLS) | Medium |

## Project Structure

```
grocery-share/
├── main (UI Shell)
├── feat/firebase (Firebase implementation)
├── feat/supabase (Supabase implementation)
└── feat/appwrite (Appwrite implementation)
```

## Key Learnings

### Firebase
- **Pros:** Simple NoSQL model, great for rapid prototyping, familiar to many developers
- **Cons:** Separate users collection needed, composite indexes can be tricky, array-based collaborators less scalable

### Supabase
- **Pros:** Powerful SQL, strong data integrity, RLS is database-level security
- **Cons:** Steep learning curve, RLS circular dependencies are hard to debug, requires understanding of PostgreSQL

### Appwrite
- **Pros:** Fastest setup, flexible permissions, auto-filtering, built-in relationships
- **Cons:** Imperative permissions harder to audit, no auto-generated types, manual permission propagation

## For the Article

Each notes file contains detailed sections for:
- Setup experience and pain points
- Database schema / data model
- Security implementation
- Authentication setup
- CRUD operations with code examples
- Real-time subscriptions
- Sharing implementation (private + public)
- Developer experience highlights
- Code comparisons
- Critical issues and fixes

These notes form the basis for a comprehensive comparison article covering all three platforms.
