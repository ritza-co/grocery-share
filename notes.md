# Setup & Implementation Notes

> **Branch:** feat/appwrite
> **Platform:** Appwrite (Document Database + Real-time)
> **Date:** 2025-11-09

---

## Setup Experience

### Appwrite Project Setup

1. **Install Appwrite SDK**
   ```bash
   npm install appwrite
   npm install node-appwrite --save-dev  # For server-side setup scripts
   npm install -g appwrite-cli  # For database management
   ```

2. **Configure Appwrite Client**
   - Created `.appwrite/config.js` with project credentials
   - Added to `.gitignore` to keep credentials secure
   - Initialized Appwrite client in `src/lib/appwrite.ts`

3. **Database Setup via Node SDK**
   - Created setup script using `node-appwrite`
   - Created `lists` and `items` collections
   - Set up attributes and relationship between collections
   - Configured collection-level permissions

**Time taken:** ~15 minutes (fastest of all three platforms)

**Pain points:**
- Collection permissions not obvious at first (needed `Permission.create(Role.users())`)
- User lookup by email requires fetching from Users API endpoint
- No declarative security rules file (permissions are imperative)

---

## Database Structure

### Collections Created

**`lists` collection:**
```typescript
{
  $id: string (auto-generated UUID),
  name: string (required),
  ownerId: string (required),
  publicId: string (optional),  // Not used - permissions handle public access
  createdAt: datetime,
  $permissions: string[]  // Document-level permissions
}
```

**`items` collection:**
```typescript
{
  $id: string (auto-generated UUID),
  name: string (required),
  checked: boolean (default: false),
  list: relationship (many-to-one with lists),
  createdAt: datetime,
  $permissions: string[]  // Inherited from parent list
}
```

**Key Design Decisions:**
- Used built-in relationship attributes (no manual foreign keys needed)
- `CASCADE DELETE` handled automatically by relationship
- Permissions co-located with each document (`$permissions` field)
- No separate `publicId` needed - permissions handle public access
- Collection-level permissions: `Permission.create(Role.users())` for authenticated creation
- Document-level permissions set at creation time

---

## Permissions Model

### Collection-Level Permissions

Set once per collection, controls who can **create** documents:

```typescript
await databases.updateCollection(
  databaseId,
  collectionId,
  'lists',
  [Permission.create(Role.users())],  // Any authenticated user can create
  true,  // documentSecurity enabled
  true   // collection enabled
);
```

### Document-Level Permissions

Set per document at creation time, controls read/update/delete:

```typescript
// Owner gets full access
await databases.createDocument(
  databaseId,
  collectionId,
  ID.unique(),
  { name: 'My List', ownerId: userId },
  [
    Permission.read(Role.user(userId)),
    Permission.update(Role.user(userId)),
    Permission.delete(Role.user(userId)),
  ]
);

// Share with collaborator - add their user ID
const newPermissions = [
  ...existingPermissions,
  Permission.read(Role.user(collaboratorId)),
  Permission.update(Role.user(collaboratorId)),
];

// Make public (read-only)
const publicPermissions = [
  ...existingPermissions,
  Permission.read(Role.any()),  // Anyone can read
];
```

**Key characteristics:**
- **Imperative**: Set permissions in code at creation/update time
- **Co-located**: Permissions stored with the data in `$permissions` field
- **Flexible**: Can add/remove permissions dynamically
- **Inheritance**: Items inherit parent list permissions
- **No rules file**: Unlike Firebase/Supabase, no separate security rules

---

## Authentication Implementation

### AuthContext Setup

Created `src/contexts/AuthContext.tsx` using Appwrite Account API:

```typescript
import { account } from '@/lib/appwrite';
import { ID } from 'appwrite';

const signup = async (email: string, password: string) => {
  await account.create(ID.unique(), email, password);
  await login(email, password);  // Auto-login after signup
};

const login = async (email: string, password: string) => {
  await account.createEmailPasswordSession(email, password);
  const user = await account.get();
  setCurrentUser(user);
};

const logout = async () => {
  await account.deleteSession('current');
  setCurrentUser(null);
};

// Check existing session on mount
useEffect(() => {
  const checkSession = async () => {
    try {
      const user = await account.get();
      setCurrentUser(user);
    } catch (error) {
      setCurrentUser(null);
    } finally {
      setLoading(false);
    }
  };
  checkSession();
}, []);
```

**Key points:**
- Appwrite handles user creation automatically (stored in `auth.users`)
- Session management with JWT tokens
- Simple async/await API (no callbacks)
- User object has `$id` field (not `uid` like Firebase)

---

## CRUD Operations

### Creating Lists (DashboardPage.tsx:65)

```typescript
const handleCreateList = async (e: React.FormEvent) => {
  e.preventDefault();

  await databases.createDocument(
    config.databaseId,
    config.collections.lists,
    ID.unique(),
    {
      name: newListName.trim(),
      ownerId: currentUser.$id,
      createdAt: new Date().toISOString(),
    },
    [
      Permission.read(Role.user(currentUser.$id)),
      Permission.update(Role.user(currentUser.$id)),
      Permission.delete(Role.user(currentUser.$id)),
    ]
  );

  await fetchLists();
};
```

**Note:** Permissions are set at document creation. The owner gets full access.

### Fetching Lists (DashboardPage.tsx:28)

```typescript
const fetchLists = async () => {
  // Fetch all lists where user has permissions
  const { documents } = await databases.listDocuments(
    config.databaseId,
    config.collections.lists,
    [Query.orderDesc('$createdAt')]
  );

  setLists(documents);
};
```

**Why so simple?**
- Appwrite automatically filters documents based on permissions
- No need for dual queries (owned + shared) like Supabase
- Backend handles permission checking

### Adding Items (ListPage.tsx:131)

```typescript
const handleAddItem = async (e: React.FormEvent) => {
  e.preventDefault();

  // Inherit permissions from the parent list
  await databases.createDocument(
    config.databaseId,
    config.collections.items,
    ID.unique(),
    {
      name: newItemName.trim(),
      checked: false,
      list: listId,
      createdAt: new Date().toISOString(),
    },
    list.$permissions  // Same permissions as parent list
  );

  await fetchItems();
};
```

**Key pattern:** Items inherit parent list permissions for consistency.

### Toggling Items (ListPage.tsx:160)

```typescript
const handleToggleItem = async (itemId: string) => {
  const item = items.find((i) => i.$id === itemId);

  await databases.updateDocument(
    config.databaseId,
    config.collections.items,
    itemId,
    { checked: !item.checked }
  );

  await fetchItems();
};
```

### Deleting Items (ListPage.tsx:180)

```typescript
const handleDeleteItem = async (itemId: string) => {
  await databases.deleteDocument(
    config.databaseId,
    config.collections.items,
    itemId
  );

  await fetchItems();
};
```

---

## Real-time Subscriptions

### Dashboard Real-time Updates (DashboardPage.tsx:53)

```typescript
useEffect(() => {
  fetchLists();

  // Subscribe to all changes in lists collection
  const unsubscribe = client.subscribe(
    `databases.${config.databaseId}.collections.${config.collections.lists}.documents`,
    () => {
      fetchLists();  // Refresh on any change
    }
  );

  return () => {
    unsubscribe();
  };
}, [currentUser]);
```

**Key features:**
- Channel-based subscriptions (like Pusher/Ably)
- Subscribe to entire collection or specific documents
- Simple callback-based API
- Auto-cleanup with unsubscribe function

### List Items Real-time Updates (ListPage.tsx:115)

```typescript
useEffect(() => {
  fetchList();
  fetchItems();

  // Subscribe to items collection, filter in callback
  const unsubscribe = client.subscribe(
    `databases.${config.databaseId}.collections.${config.collections.items}.documents`,
    (response) => {
      // Only refresh if item belongs to this list
      const payload = response.payload as any;
      if (payload.list === listId) {
        fetchItems();
      }
    }
  );

  return () => {
    unsubscribe();
  };
}, [listId, currentUser]);
```

**Note:** Subscriptions deliver all events, so we filter in the callback.

---

## Sharing Implementation

### Permission Checking (ListPage.tsx:56)

```typescript
const fetchList = async () => {
  const listDoc = await databases.getDocument(
    config.databaseId,
    config.collections.lists,
    listId
  );

  setList(listDoc);

  // Check if user can edit by looking at permissions
  if (currentUser) {
    const isOwner = listDoc.ownerId === currentUser.$id;

    if (isOwner) {
      setCanEdit(true);
    } else {
      // Check if user has update permission in $permissions array
      const hasUpdatePerm = listDoc.$permissions.some(
        (perm: string) =>
          perm.includes('update') && perm.includes(`user:${currentUser.$id}`)
      );
      setCanEdit(hasUpdatePerm);
    }
  }
};
```

**Permission string format:** `"update(\"user:[userId]\")"`

### Private Sharing - Email Invite (ShareModal.tsx:62)

```typescript
const handleInviteUser = async (e: React.FormEvent) => {
  e.preventDefault();

  // Look up user by email using Appwrite Users API
  const users = await fetch(
    `${config.endpoint}/users?queries[]=${encodeURIComponent(
      Query.equal('email', inviteEmail.trim().toLowerCase())
    )}`,
    {
      headers: {
        'X-Appwrite-Project': config.projectId,
      },
    }
  );

  const userData = await users.json();
  if (!userData.users || userData.users.length === 0) {
    setInviteError('No user found with that email address');
    return;
  }

  const invitedUserId = userData.users[0].$id;

  // Get current list document
  const listDoc = await databases.getDocument(
    config.databaseId,
    config.collections.lists,
    listId
  );

  // Add update permission for invited user
  const newPermissions = [
    ...listDoc.$permissions,
    Permission.read(Role.user(invitedUserId)),
    Permission.update(Role.user(invitedUserId)),
  ];

  await databases.updateDocument(
    config.databaseId,
    config.collections.lists,
    listId,
    {},
    newPermissions
  );

  setInviteSuccess(`${inviteEmail} has been invited!`);
};
```

**Flow:**
1. Fetch Users API to get user ID from email
2. Get current list document with its permissions
3. Add new permissions for the invited user
4. Update document with new permissions array

**Challenge:** Client-side user lookup requires hitting the Users API endpoint directly (not available in SDK for security reasons).

### Public Sharing - Read-Only Link (ShareModal.tsx:136)

```typescript
const handleGetPublicLink = async () => {
  // Get current list document
  const listDoc = await databases.getDocument(
    config.databaseId,
    config.collections.lists,
    listId
  );

  // Add public read permission
  const newPermissions = [
    ...listDoc.$permissions,
    Permission.read(Role.any()),  // Anyone can read
  ];

  await databases.updateDocument(
    config.databaseId,
    config.collections.lists,
    listId,
    {},
    newPermissions
  );

  const url = `${window.location.origin}/${userId}/${listId}`;
  setPublicLink(url);
};
```

**How it works:**
1. Add `Permission.read(Role.any())` to the document
2. Now anyone can call `getDocument()` without authentication
3. No separate `publicId` field needed (permissions handle it)
4. Read-only because we only added `read`, not `update`

---

## Developer Experience Notes

### What Went Well

1. **Fastest setup**: Database creation via SDK was quickest of all three
2. **Document-level permissions**: Very flexible, co-located with data
3. **Built-in relationships**: No manual foreign key management
4. **Simple real-time API**: Subscribe to channels with callbacks
5. **Type safety**: SDK returns typed responses
6. **Auto-filtering**: `listDocuments()` automatically filters by permissions
7. **No schema migrations**: Attributes added via SDK calls
8. **Clean SDK**: Consistent async/await API throughout

### Challenges

1. **Imperative permissions**: Must set permissions in code (no declarative rules file)
2. **Permission string format**: Hard to read/debug (`"update(\"user:[id]\")"`)
3. **User lookup**: No built-in email lookup in SDK (must use REST API)
4. **Collection permissions**: Not obvious that `Permission.create()` is needed
5. **Real-time filtering**: Subscribe to whole collection, filter in callback
6. **Learning curve**: Understanding collection vs document permissions
7. **No auto-generated types**: Unlike Supabase, types not generated from schema

### Comparison with Firebase and Supabase

| Feature | Firebase | Supabase | Appwrite |
|---------|----------|----------|----------|
| **Data Model** | NoSQL (documents) | SQL (relational tables) | NoSQL (documents) |
| **Schema** | Schema-less | Strict schema with migrations | Attributes via SDK |
| **Collaborators** | Array in document | Junction table | Document permissions |
| **Security** | Firestore rules file | RLS policies (SQL) | Document-level permissions |
| **User lookup** | Separate users collection | RPC functions | REST API endpoint |
| **Real-time** | `onSnapshot` on queries | Postgres change subscriptions | Channel subscriptions |
| **Type safety** | Manual interfaces | Auto-generated types | Manual interfaces |
| **Permissions** | Declarative rules file | Database-level RLS | Imperative per-document |
| **Foreign keys** | Manual references | Built-in with CASCADE | Built-in relationships |
| **Queries** | Where + orderBy | SQL with Query builder | Query builder |

**Appwrite advantages:**
- Fastest to set up (no migrations, no rules file editing)
- Permissions are extremely flexible (can change per-document)
- Auto-filtering by permissions (no manual security checks)
- Built-in relationships with cascade delete
- Simple, consistent SDK API

**Appwrite disadvantages:**
- Imperative permissions harder to audit than declarative rules
- No auto-generated TypeScript types
- Must manually propagate permission changes to related documents
- User email lookup more cumbersome than Supabase RPC

---

## Code Snippets / Learnings

### 1. Document-Level Permissions Pattern

```typescript
// Creating a document with owner permissions
await databases.createDocument(
  databaseId,
  collectionId,
  ID.unique(),
  { name: 'My Document' },
  [
    Permission.read(Role.user(userId)),
    Permission.update(Role.user(userId)),
    Permission.delete(Role.user(userId)),
  ]
);

// Sharing with another user (add to permissions array)
const doc = await databases.getDocument(databaseId, collectionId, docId);
const newPerms = [
  ...doc.$permissions,
  Permission.read(Role.user(otherUserId)),
  Permission.update(Role.user(otherUserId)),
];
await databases.updateDocument(databaseId, collectionId, docId, {}, newPerms);

// Making public (read-only)
const publicPerms = [...doc.$permissions, Permission.read(Role.any())];
await databases.updateDocument(databaseId, collectionId, docId, {}, publicPerms);
```

**Key insight:** Permissions are just arrays of strings. You can manipulate them like any JavaScript array.

### 2. Built-in Relationships

```typescript
// Create relationship attribute
await databases.createRelationshipAttribute(
  databaseId,
  itemsCollectionId,
  listsCollectionId,
  'manyToOne',
  false,       // two-way relationship
  'list',      // key for items → lists
  'items',     // key for lists → items (reverse)
  'cascade'    // on delete action
);

// Query items by relationship
const { documents } = await databases.listDocuments(
  databaseId,
  itemsCollectionId,
  [Query.equal('list', listId)]
);
```

**Advantage:** No manual foreign key management, cascade delete handled automatically.

### 3. Real-time Subscription Pattern

```typescript
const unsubscribe = client.subscribe(
  `databases.${dbId}.collections.${collId}.documents`,
  (response) => {
    if (response.events.includes('databases.*.collections.*.documents.*')) {
      // Any document change in this collection
      refetchData();
    }
  }
);

// Cleanup
return () => unsubscribe();
```

**Note:** Subscribe to collection, filter events in callback if needed.

### 4. Permission Checking in Client

```typescript
// Check if user can edit
const canEdit = list.$permissions.some(
  (perm) => perm.includes('update') && perm.includes(`user:${userId}`)
);

// Or simpler: check if owner
const isOwner = list.ownerId === currentUser.$id;
const canEdit = isOwner || list.$permissions.some(
  (p) => p.includes('update') && p.includes(`user:${currentUser.$id}`)
);
```

**Permission string examples:**
- `"read(\"user:abc123\")"`
- `"update(\"user:abc123\")"`
- `"delete(\"user:abc123\")"`
- `"read(\"any\")"`

### 5. User Email Lookup via REST API

```typescript
// Client-side user lookup (requires API endpoint)
const response = await fetch(
  `${endpoint}/users?queries[]=${encodeURIComponent(
    Query.equal('email', email)
  )}`,
  {
    headers: { 'X-Appwrite-Project': projectId },
  }
);

const data = await response.json();
const userId = data.users?.[0]?.$id;
```

**Why needed:** SDK doesn't expose Users API for security reasons. Must use REST API directly.

---

## For the Article

### Key Points to Mention

1. **Imperative permissions**: Unique approach - set permissions in code, not in a rules file
2. **Fastest setup**: No migrations, no separate rules file to configure
3. **Co-located security**: Permissions live with the data in `$permissions` field
4. **Built-in relationships**: Cleaner than Firebase, simpler than Supabase's SQL
5. **Auto-filtering**: SDK automatically filters documents by user permissions
6. **Flexible sharing**: Add/remove permissions dynamically per-document
7. **Simple real-time**: Channel-based subscriptions with callbacks

### DevEx Highlights

**Pros:**
- Fastest to set up (15 minutes)
- Very flexible permissions model
- Clean, consistent SDK API
- Built-in relationships with cascade
- Auto-filtering by permissions

**Cons:**
- Imperative permissions harder to audit
- No auto-generated TypeScript types
- User email lookup more complex
- Permission strings hard to read
- Must manually propagate changes

### Code Comparison: Sharing Implementation

**Firebase - Add collaborator:**
```typescript
await updateDoc(doc(db, 'lists', listId), {
  collaborators: arrayUnion(userId)
});
```

**Supabase - Add collaborator:**
```sql
INSERT INTO list_collaborators (list_id, user_id)
VALUES (listId, userId);
```

**Appwrite - Add collaborator:**
```typescript
const list = await databases.getDocument(dbId, collId, listId);
await databases.updateDocument(dbId, collId, listId, {}, [
  ...list.$permissions,
  Permission.read(Role.user(userId)),
  Permission.update(Role.user(userId)),
]);
```

**Appwrite is most explicit** but also most flexible - permissions are directly on the document.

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
CREATE POLICY "Users can view their lists"
  ON lists FOR SELECT
  USING (
    owner_id = auth.uid() OR
    EXISTS (SELECT 1 FROM list_collaborators WHERE list_id = lists.id AND user_id = auth.uid()) OR
    public_id IS NOT NULL
  );
```

**Appwrite:**
```typescript
// Set on each document
[
  Permission.read(Role.user(ownerId)),
  Permission.update(Role.user(ownerId)),
  Permission.read(Role.user(collaboratorId)),
  Permission.update(Role.user(collaboratorId)),
  Permission.read(Role.any()),  // public
]
```

**Key difference:** Firebase and Supabase use **declarative** rules (define once, apply to all documents). Appwrite uses **imperative** permissions (set per-document, maximum flexibility).

---

## Next Steps for Article

- Create `report_appwrite.md` with schema, permissions, and code snippets
- Screenshot Appwrite console showing collections and attributes
- Compare final LOC and complexity vs Firebase and Supabase
- Document permission model differences
- Test sharing workflow with multiple accounts
- Test real-time updates across multiple browser windows
- Measure setup time comparison across all three platforms
