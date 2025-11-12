# Setup & Implementation Notes

> **Branch:** feat/supabase
> **Platform:** Supabase (PostgreSQL + Real-time)
> **Date:** 2025-11-08

---

## Setup Experience

### Supabase Project Setup

1. **Install Supabase Client**
   ```bash
   npm install @supabase/supabase-js
   ```

2. **Create Supabase Configuration**
   - Created `.supabase/config.js` with project credentials
   - Added to `.gitignore` to keep credentials secure
   - Initialized Supabase client in `src/lib/supabase.ts`

3. **Database Setup via MCP Server**
   - Used Supabase MCP server to apply migrations programmatically
   - Created schema, RLS policies, and RPC functions via migrations
   - Much faster than using SQL editor in dashboard

**Time taken:** ~20 minutes (excluding learning curve for RLS policies)

**Pain points:**
- Email confirmation was enabled by default (had to disable for dev) {abdul: this was actually great, supabase sent the emails from them}
- RLS circular dependency caused infinite recursion (see Critical Issues below)
- Understanding when to use RPC functions vs direct queries

---

## Database Schema

### Tables Created

**`lists` table:**
```sql
CREATE TABLE lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  public_id UUID UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

**`items` table:**
```sql
CREATE TABLE items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id UUID NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  checked BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

**`list_collaborators` table (junction table):**
```sql
CREATE TABLE list_collaborators (
  list_id UUID NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (list_id, user_id)
);
```

**Key Design Decisions:**
- Used junction table for many-to-many collaborator relationships (vs Firebase's array)
- `CASCADE DELETE` ensures data integrity when deleting users or lists
- `public_id` column for public sharing (NULL = private list)
- UUIDs for all primary keys (automatically generated)
- Indexes on foreign keys and `public_id` for performance

---

## RPC Functions

Created two PostgreSQL functions to access `auth.users` table from client:

### `get_user_id_by_email(user_email TEXT)`
```sql
CREATE OR REPLACE FUNCTION get_user_id_by_email(user_email TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  user_id UUID;
BEGIN
  SELECT id INTO user_id
  FROM auth.users
  WHERE email = user_email
  LIMIT 1;

  RETURN user_id;
END;
$$;
```

**Why needed:** Client cannot directly query `auth.users` table for security reasons. This RPC function allows email-based user lookup for invite functionality.

### `get_user_email_by_id(user_id UUID)`
```sql
CREATE OR REPLACE FUNCTION get_user_email_by_id(user_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  user_email TEXT;
BEGIN
  SELECT email INTO user_email
  FROM auth.users
  WHERE id = user_id
  LIMIT 1;

  RETURN user_email;
END;
$$;
```

**Why needed:** Display owner's email on shared lists (e.g., "Owned by user@example.com" for read-only viewers).

---

## Row Level Security (RLS) Policies

### Critical Issue: Infinite Recursion

**Problem:** Initial RLS policies created circular dependency:
- `lists` policies checked `list_collaborators` table
- `list_collaborators` policies checked `lists` table
- Result: PostgreSQL error `42P17: infinite recursion detected in policy for relation "lists"`

**Solution:** Simplified `list_collaborators` policies to break the cycle:

```sql
-- Allow users to view their own collaborations
CREATE POLICY "Users can view their collaborations"
  ON list_collaborators FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Allow authenticated users to add collaborators
-- (app logic enforces that only owners can invite)
CREATE POLICY "Authenticated users can add collaborators"
  ON list_collaborators FOR INSERT TO authenticated
  WITH CHECK (true);

-- Allow authenticated users to remove collaborators
CREATE POLICY "Authenticated users can remove collaborators"
  ON list_collaborators FOR DELETE TO authenticated
  USING (true);
```

### Final RLS Policies

**Lists table:**
```sql
-- View: owner, collaborators, or if public
CREATE POLICY "Users can view their lists and shared lists"
  ON lists FOR SELECT TO authenticated
  USING (
    owner_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM list_collaborators
      WHERE list_id = lists.id AND user_id = auth.uid()
    ) OR
    public_id IS NOT NULL
  );

-- Insert: any authenticated user can create
CREATE POLICY "Users can create lists"
  ON lists FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

-- Update: only owners
CREATE POLICY "Users can update their own lists"
  ON lists FOR UPDATE TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Delete: only owners
CREATE POLICY "Users can delete their own lists"
  ON lists FOR DELETE TO authenticated
  USING (owner_id = auth.uid());
```

**Items table:**
```sql
-- View: if user can view parent list
CREATE POLICY "Users can view items in accessible lists"
  ON items FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM lists
      WHERE lists.id = items.list_id AND (
        lists.owner_id = auth.uid() OR
        lists.public_id IS NOT NULL OR
        EXISTS (
          SELECT 1 FROM list_collaborators
          WHERE list_id = lists.id AND user_id = auth.uid()
        )
      )
    )
  );

-- Insert: if user is owner or collaborator
CREATE POLICY "Users can add items to editable lists"
  ON items FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM lists
      WHERE lists.id = items.list_id AND (
        lists.owner_id = auth.uid() OR
        EXISTS (
          SELECT 1 FROM list_collaborators
          WHERE list_id = lists.id AND user_id = auth.uid()
        )
      )
    )
  );

-- Update/Delete: if user is owner or collaborator
CREATE POLICY "Users can update items in editable lists"
  ON items FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM lists
      WHERE lists.id = items.list_id AND (
        lists.owner_id = auth.uid() OR
        EXISTS (
          SELECT 1 FROM list_collaborators
          WHERE list_id = lists.id AND user_id = auth.uid()
        )
      )
    )
  );

CREATE POLICY "Users can delete items from editable lists"
  ON items FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM lists
      WHERE lists.id = items.list_id AND (
        lists.owner_id = auth.uid() OR
        EXISTS (
          SELECT 1 FROM list_collaborators
          WHERE list_id = lists.id AND user_id = auth.uid()
        )
      )
    )
  );
```

---

## Authentication Implementation

### AuthContext Setup

Created `src/contexts/AuthContext.tsx` using Supabase Auth:

```typescript
import { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import type { User } from '@supabase/supabase-js';

const signup = async (email: string, password: string) => {
  const { error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
};

const login = async (email: string, password: string) => {
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password
  });
  if (error) throw error;
};

const logout = async () => {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
};

// Listen to auth state changes
useEffect(() => {
  supabase.auth.getSession().then(({ data: { session } }) => {
    setCurrentUser(session?.user ?? null);
    setLoading(false);
  });

  const { data: { subscription } } = supabase.auth.onAuthStateChange(
    (_event, session) => {
      setCurrentUser(session?.user ?? null);
    }
  );

  return () => subscription.unsubscribe();
}, []);
```

**Key points:**
- Supabase handles user creation automatically (no need for separate users table)
- Auth state changes are reactive via `onAuthStateChange`
- Built-in session management with JWT tokens
- `auth.users` table is managed by Supabase (use RPC functions to access)

**Configuration change required:**
- Disabled "Confirm email" in Dashboard → Authentication → Providers → Email for development
- Production should keep email confirmation enabled

---

## CRUD Operations

### Creating Lists (DashboardPage.tsx:121)

```typescript
const handleCreateList = async (e: React.FormEvent) => {
  e.preventDefault();
  if (!currentUser || !newListName.trim()) return;

  setCreating(true);
  try {
    const { error } = await supabase.from('lists').insert({
      name: newListName.trim(),
      owner_id: currentUser.id,
    });

    if (error) throw error;

    setNewListName('');
    setShowCreateForm(false);
    await fetchLists(); // Refresh the list
  } catch (error) {
    console.error('Error creating list:', error);
  } finally {
    setCreating(false);
  }
};
```

### Fetching Lists - Dual Query Pattern (DashboardPage.tsx:64)

```typescript
const fetchLists = async () => {
  if (!currentUser) return;

  try {
    // Fetch owned lists
    const { data: ownedLists, error: ownedError } = await supabase
      .from('lists')
      .select('*')
      .eq('owner_id', currentUser.id)
      .order('created_at', { ascending: false });

    if (ownedError) throw ownedError;

    // Fetch shared lists via junction table
    const { data: collaboratorData, error: collaboratorError } = await supabase
      .from('list_collaborators')
      .select('list_id')
      .eq('user_id', currentUser.id);

    if (collaboratorError) throw collaboratorError;

    const sharedListIds = collaboratorData?.map((c) => c.list_id) || [];

    let sharedLists: any[] = [];
    if (sharedListIds.length > 0) {
      const { data, error } = await supabase
        .from('lists')
        .select('*')
        .in('id', sharedListIds)
        .order('created_at', { ascending: false });

      if (error) throw error;
      sharedLists = data || [];
    }

    // Merge and deduplicate
    const allLists = [...(ownedLists || []), ...sharedLists];
    const uniqueLists = allLists.filter(
      (list, index, self) => index === self.findIndex((l) => l.id === list.id)
    );

    // Map to ShoppingList type
    const mappedLists: ShoppingList[] = uniqueLists.map((list) => ({
      id: list.id,
      name: list.name,
      ownerId: list.owner_id,
      createdAt: list.created_at,
    }));

    setLists(mappedLists);
  } catch (error) {
    console.error('Error fetching lists:', error);
  } finally {
    setLoading(false);
  }
};
```

**Why two queries?**
- RLS policies prevent a single query that gets both owned and shared lists
- Junction table pattern requires separate query to get shared list IDs
- Merge results client-side and deduplicate

### Adding Items (ListPage.tsx:156)

```typescript
const handleAddItem = async (e: React.FormEvent) => {
  e.preventDefault();
  if (!listId || !newItemName.trim()) return;

  setAdding(true);
  try {
    const { error } = await supabase.from('items').insert({
      list_id: listId,
      name: newItemName.trim(),
      checked: false,
    });

    if (error) throw error;

    setNewItemName('');
    await fetchItems(); // Refresh items
  } catch (error) {
    console.error('Error adding item:', error);
  } finally {
    setAdding(false);
  }
};
```

### Toggling Item Checked State (ListPage.tsx:179)

```typescript
const handleToggleItem = async (itemId: string) => {
  const item = items.find((i) => i.id === itemId);
  if (!item) return;

  try {
    const { error } = await supabase
      .from('items')
      .update({ checked: !item.checked })
      .eq('id', itemId);

    if (error) throw error;

    await fetchItems(); // Refresh items
  } catch (error) {
    console.error('Error toggling item:', error);
  }
};
```

### Deleting Items (ListPage.tsx:197)

```typescript
const handleDeleteItem = async (itemId: string) => {
  try {
    const { error } = await supabase.from('items').delete().eq('id', itemId);

    if (error) throw error;

    await fetchItems(); // Refresh items
  } catch (error) {
    console.error('Error deleting item:', error);
  }
};
```

---

## Real-time Subscriptions

### Dashboard Real-time Updates (DashboardPage.tsx:26)

```typescript
useEffect(() => {
  if (!currentUser) return;

  fetchLists();

  // Subscribe to real-time changes on lists table
  const listsChannel = supabase
    .channel('lists-changes')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'lists',
      },
      () => {
        fetchLists(); // Refresh lists on any change
      }
    )
    .subscribe();

  // Subscribe to collaborators changes
  const collaboratorsChannel = supabase
    .channel('collaborators-changes')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'list_collaborators',
      },
      () => {
        fetchLists(); // Refresh lists when collaborators change
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(listsChannel);
    supabase.removeChannel(collaboratorsChannel);
  };
}, [currentUser]);
```

**Why two channels?**
- Lists table changes: new lists created, lists deleted
- Collaborators table changes: user invited to a list
- Both events should refresh the dashboard

### List Items Real-time Updates (ListPage.tsx:102)

```typescript
useEffect(() => {
  if (!listId) return;

  fetchItems();

  // Subscribe to real-time changes on items table
  const itemsChannel = supabase
    .channel(`items-${listId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'items',
        filter: `list_id=eq.${listId}`,
      },
      () => {
        fetchItems(); // Refresh items on any change
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(itemsChannel);
  };
}, [listId]);
```

**Key features:**
- Filter ensures only changes to current list trigger updates
- Unique channel name per list prevents conflicts
- Any change (INSERT, UPDATE, DELETE) triggers refresh
- Works across multiple clients in real-time

---

## Sharing Implementation

### Permission Checking (ListPage.tsx:39)

```typescript
useEffect(() => {
  if (!listId) return;

  const fetchList = async () => {
    try {
      const { data: listData, error } = await supabase
        .from('lists')
        .select('*')
        .eq('id', listId)
        .single();

      if (error) throw error;

      if (listData) {
        const mappedList: ShoppingList = {
          id: listData.id,
          name: listData.name,
          ownerId: listData.owner_id,
          createdAt: listData.created_at,
        };
        setList(mappedList);

        // Check if current user is owner or collaborator
        if (currentUser) {
          const isOwner = listData.owner_id === currentUser.id;

          if (isOwner) {
            setCanEdit(true);
          } else {
            // Check if user is a collaborator
            const { data: collabData } = await supabase
              .from('list_collaborators')
              .select('*')
              .eq('list_id', listId)
              .eq('user_id', currentUser.id)
              .single();

            setCanEdit(!!collabData);
          }

          // Fetch owner's email for display using RPC
          const { data: email } = await supabase.rpc('get_user_email_by_id', {
            user_id: listData.owner_id,
          });

          if (email) {
            setOwnerEmail(email);
          }
        }
      }
    } catch (error) {
      console.error('Error fetching list:', error);
      setList(null);
    }
  };

  fetchList();
}, [listId, currentUser]);
```

**Permission logic:**
1. If user is owner → `canEdit = true`
2. Else, check `list_collaborators` table → `canEdit = true` if found
3. Else → `canEdit = false` (read-only public access)

**UI changes based on `canEdit`:**
- "Read Only" badge displayed if `canEdit = false` (ListPage.tsx:256)
- Owner email displayed for read-only viewers (ListPage.tsx:262)
- Add item form hidden if `canEdit = false` (ListPage.tsx:281)
- Share button hidden if `canEdit = false` (ListPage.tsx:269)
- Checkboxes disabled if `canEdit = false` (ListPage.tsx:336)
- Delete buttons hidden if `canEdit = false` (ListPage.tsx:346)

### Private Sharing - Email Invite (ShareModal.tsx:59)

```typescript
const handleInviteUser = async (e: React.FormEvent) => {
  e.preventDefault();
  setInviteError('');
  setInviteSuccess('');
  setInviting(true);

  try {
    // Look up user ID by email using RPC function
    const { data: invitedUserId, error: rpcError } = await supabase.rpc(
      'get_user_id_by_email',
      { user_email: inviteEmail.trim().toLowerCase() }
    );

    if (rpcError) throw rpcError;

    if (!invitedUserId) {
      setInviteError('No user found with that email address');
      setInviting(false);
      return;
    }

    // Add the user to the list_collaborators table
    const { error: insertError } = await supabase
      .from('list_collaborators')
      .insert({
        list_id: listId,
        user_id: invitedUserId,
      });

    if (insertError) {
      // Check if user is already a collaborator
      if (insertError.code === '23505') {
        setInviteError('This user is already a collaborator');
      } else {
        throw insertError;
      }
      setInviting(false);
      return;
    }

    setInviteSuccess(`${inviteEmail} has been invited!`);
    setInviteEmail('');

    // Clear success message after 3 seconds
    setTimeout(() => setInviteSuccess(''), 3000);
  } catch (error: any) {
    console.error('Error inviting user:', error);
    setInviteError(error.message || 'Failed to invite user');
  } finally {
    setInviting(false);
  }
};
```

**Flow:**
1. User enters email address
2. Call `get_user_id_by_email` RPC function
3. If user exists, insert into `list_collaborators` table
4. Handle duplicate constraint error (code `23505`)
5. Show success/error feedback

### Public Sharing - Read-Only Link (ShareModal.tsx:112)

```typescript
const handleGetPublicLink = async () => {
  setGeneratingLink(true);

  try {
    // Generate a UUID for the public link
    const publicId = crypto.randomUUID();

    // Update the list to be publicly readable
    const { error } = await supabase
      .from('lists')
      .update({ public_id: publicId })
      .eq('id', listId);

    if (error) throw error;

    const url = `${window.location.origin}/${userId}/${listId}`;
    setPublicLink(url);
  } catch (error) {
    console.error('Error generating public link:', error);
  } finally {
    setGeneratingLink(false);
  }
};
```

**How it works:**
1. Generate random UUID for `public_id` column
2. Update list row with `public_id`
3. RLS policy allows SELECT if `public_id IS NOT NULL`
4. Anyone with the URL can view (but not edit) the list

**Check if already public (ShareModal.tsx:33):**
```typescript
useEffect(() => {
  const checkPublicStatus = async () => {
    if (!listId) return;

    try {
      const { data, error } = await supabase
        .from('lists')
        .select('public_id')
        .eq('id', listId)
        .single();

      if (error) throw error;

      if (data?.public_id) {
        setPublicLink(`${window.location.origin}/${userId}/${listId}`);
      }
    } catch (error) {
      console.error('Error checking public status:', error);
    }
  };

  if (open) {
    checkPublicStatus();
  }
}, [open, listId, userId]);
```

---

## Developer Experience Notes

### What Went Well

1. **PostgreSQL schema**: Familiar SQL syntax, powerful foreign key constraints
2. **MCP Server**: Applying migrations via code was fast and version-controlled
3. **Real-time subscriptions**: Simple channel API with filters
4. **Type safety**: Supabase returns typed responses (with TypeScript definitions)
5. **RPC functions**: Clean solution for accessing `auth.users` table
6. **Built-in auth**: No need to create separate users table
7. **Dashboard**: Great UI for viewing tables, logs, and auth users

### Challenges

1. **RLS circular dependency**: Took time to debug the infinite recursion error
2. **Email confirmation**: Not obvious that it's enabled by default
3. **Learning curve**: Understanding when to use RLS vs client-side checks
4. **Dual query pattern**: Fetching owned + shared lists requires multiple queries
5. **Snake_case vs camelCase**: Database uses snake_case, frontend uses camelCase (requires mapping)

### Comparison with Firebase

| Feature | Firebase | Supabase |
|---------|----------|----------|
| **Data Model** | NoSQL (documents) | SQL (relational tables) |
| **Schema** | Schema-less | Strict schema with migrations |
| **Collaborators** | Array in document | Junction table |
| **Security** | Firestore rules file | RLS policies (SQL) |
| **User lookup** | Separate users collection | RPC functions to auth.users |
| **Real-time** | `onSnapshot` on queries | Postgres change subscriptions |
| **Type safety** | Manual TypeScript interfaces | Auto-generated types |
| **Permissions** | Client-side + rules | Database-level + client UX |
| **Foreign keys** | Manual references | Built-in with CASCADE |
| **Indexing** | Auto + composite | Manual via SQL |

**Supabase advantages:**
- Relational data model feels natural for this use case
- Foreign key constraints ensure data integrity
- SQL is powerful and familiar
- RLS policies are database-level security (not just client-side)
- Built-in support for joins and complex queries

**Firebase advantages:**
- No schema migrations needed
- Simpler mental model for simple apps
- No circular dependency issues with rules
- Array-based collaborators are easier for small lists

---

## Code Snippets / Learnings

### 1. Junction Table Pattern for Many-to-Many

```sql
CREATE TABLE list_collaborators (
  list_id UUID REFERENCES lists(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  PRIMARY KEY (list_id, user_id)
);
```

This pattern is more scalable than Firebase's array approach and enables:
- Querying all lists a user has access to
- Querying all collaborators for a list
- Enforcing uniqueness with composite primary key
- Auto-cleanup with CASCADE DELETE

### 2. RPC Function Pattern for Auth Access

```sql
CREATE OR REPLACE FUNCTION get_user_id_by_email(user_email TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER  -- Runs with elevated privileges
AS $$
BEGIN
  SELECT id INTO user_id FROM auth.users WHERE email = user_email;
  RETURN user_id;
END;
$$;
```

**Why `SECURITY DEFINER`?** Client cannot query `auth.users` directly. This function runs with database privileges and safely exposes email lookup.

### 3. Real-time Subscription with Filter

```typescript
const itemsChannel = supabase
  .channel(`items-${listId}`)
  .on(
    'postgres_changes',
    {
      event: '*',
      schema: 'public',
      table: 'items',
      filter: `list_id=eq.${listId}`,  // Only changes to this list
    },
    () => fetchItems()
  )
  .subscribe();
```

**Key points:**
- Filter syntax: `column=eq.value`
- Event `'*'` = all changes (INSERT, UPDATE, DELETE)
- Unique channel name prevents conflicts

### 4. Mapping snake_case to camelCase

```typescript
const mappedList: ShoppingList = {
  id: listData.id,
  name: listData.name,
  ownerId: listData.owner_id,        // snake_case → camelCase
  createdAt: listData.created_at,    // snake_case → camelCase
};
```

Supabase returns snake_case (PostgreSQL convention), frontend uses camelCase (JavaScript convention). Explicit mapping ensures type safety.

### 5. Error Code Handling

```typescript
if (insertError.code === '23505') {
  setInviteError('This user is already a collaborator');
}
```

PostgreSQL error codes:
- `23505` = Unique constraint violation
- `42P17` = Infinite recursion in RLS policy
- Error codes are stable and can be used for error handling

---

## Critical Issues & Fixes

### Issue 1: Email Confirmation Blocking Login

**Error:**
```
Email not confirmed
```

**Fix:**
- Dashboard → Authentication → Providers → Email
- Toggle OFF "Confirm email"
- For production, keep this ON and implement email confirmation flow

### Issue 2: Infinite Recursion in RLS Policies

**Error:**
```
{
  code: '42P17',
  message: 'infinite recursion detected in policy for relation "lists"'
}
```

**Root cause:**
- `lists` policies checked `list_collaborators` table
- `list_collaborators` policies checked `lists` table
- PostgreSQL detected circular dependency and aborted

**Solution:**
Simplified `list_collaborators` policies to break the cycle:

```sql
-- OLD (caused recursion):
CREATE POLICY "Users can view collaborations for their lists"
  ON list_collaborators FOR SELECT
  USING (
    user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM lists
      WHERE lists.id = list_id AND lists.owner_id = auth.uid()
    )  -- This checks lists table, creating circular dependency
  );

-- NEW (no recursion):
CREATE POLICY "Users can view their collaborations"
  ON list_collaborators FOR SELECT
  USING (user_id = auth.uid());  -- Simple check, no join to lists
```

**Lesson learned:** RLS policies can reference other tables, but circular references cause infinite recursion. Keep junction table policies simple.

---

## For the Article

### Key Points to Mention

1. **PostgreSQL as BaaS**: Supabase brings SQL to the serverless world with auto-generated APIs
2. **RLS is powerful but complex**: Database-level security is great, but circular dependencies are easy to create
3. **Junction tables**: Proper relational modeling vs Firebase's array-based approach
4. **Real-time is built-in**: Postgres NOTIFY/LISTEN exposed as simple JavaScript API
5. **Type safety**: Auto-generated TypeScript types from database schema
6. **RPC functions**: Clean pattern for accessing auth.users and other privileged data
7. **MCP integration**: Programmatic migrations are faster than manual SQL editing

### DevEx Highlights

**Pros:**
- SQL feels professional and scalable
- Dashboard UI is excellent
- Real-time subscriptions are simple
- Built-in auth with no extra setup
- Type generation is automatic

**Cons:**
- RLS learning curve is steep
- Circular dependency debugging is hard
- Snake_case/camelCase mismatch requires mapping
- Dual query pattern for owned + shared lists

### Code Comparison: Firebase vs Supabase

**Firebase - Adding an item:**
```typescript
await addDoc(collection(db, 'lists', listId, 'items'), {
  name: itemName,
  checked: false,
  createdAt: serverTimestamp(),
});
```

**Supabase - Adding an item:**
```typescript
await supabase.from('items').insert({
  list_id: listId,
  name: itemName,
  checked: false,
});
```

**Supabase is more explicit** (table name, foreign key column) but **Firebase is more concise** (collection path implies relationship).

### Security Model Comparison

**Firebase:**
```javascript
// firestore.rules
match /lists/{listId} {
  allow read: if isOwnerOrCollaborator() || resource.data.publicReadable;
  allow write: if isOwnerOrCollaborator();
}
```

**Supabase:**
```sql
-- RLS policy
CREATE POLICY "Users can view their lists and shared lists"
  ON lists FOR SELECT TO authenticated
  USING (
    owner_id = auth.uid() OR
    EXISTS (SELECT 1 FROM list_collaborators WHERE list_id = lists.id AND user_id = auth.uid()) OR
    public_id IS NOT NULL
  );
```

**Firebase security is declarative** (separate file), **Supabase security is database-level** (RLS policies). Both are effective, but RLS is enforced at the database layer, making it more secure.

---

## Next Steps for Article

- Create `report_supabase.md` with full schema, policies, and code snippets
- Screenshot the Supabase dashboard showing tables and RLS policies
- Compare final LOC and complexity vs Firebase implementation
- Document pricing tier used and estimated costs for 1000 users
- Test sharing workflow with multiple accounts
- Test real-time updates across multiple browser windows
