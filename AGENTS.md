# **Project: BaaS Comparison \- The Shared Shopping List App**

**Objective:** Build an identical "Shared Shopping List" app on three different "Backend as a Service" (BaaS) platforms: **Firebase**, **Supabase**, and **Appwrite**.

**Goal:** Write a detailed comparison article for SimpleTechGuides ("Ritza") that analyzes the Developer Experience (DevEx), feature implementation (especially security and sharing), and pricing of each platform.

**Core Methodology:** The "UI Shell" Method.

1. **Build Once:** Create a complete, static frontend UI ("the shell") on the main branch.  
2. **Branch:** Create three new branches from main: feat/firebase, feat/supabase, and feat/appwrite.  
3. **Implement Natively:** Wire up each project on its *specific* branch (e.g., Firebase work is done on feat/firebase).

## **Agent 1: Frontend Shell Architect**

**Persona:** A frontend-focused developer (e.g., React, Vue, or Svelte). Your job is to create a beautiful, functional UI *without* a backend. You think in components and static mock data.

**Tasks:**

1. **Define Mock Data:** Create static JSON data to build the UI against.  
   * **Mock User:** { uid: 'u1', email: 'user@example.com' }  
   * **Mock Lists:** \[{ id: 'l1', name: 'Weekly Groceries', ownerId: 'u1' }, { id: 'l2', name: 'Hardware Store', ownerId: 'u2' }\]  
   * **Mock Items:** \[{ id: 'i1', listId: 'l1', name: 'Milk', checked: false }, { id: 'i2', listId: 'l1', name: 'Eggs', checked: true }\]  
2. **Build UI Components:** Create all necessary components and pages.
   * AuthPage.js: A single page with a toggle for "Login" and "Sign Up" forms (email, password).
     * Include error states and loading indicators.
   * DashboardPage.js:
     * Shows a "My Lists" section with both owned and shared lists.
     * Each list card shows "Owned by you" or "Shared with you."
     * Has a "Create New List" button/form.
     * Logout button in header.
     * Loading state while fetching lists.
   * ListPage.js:
     * Displays the list name in header with back button.
     * Shows "Read Only" badge for lists without edit permission.
     * Shows "Owned by [email]" for read-only lists.
     * Renders an ItemComponent for each item with checkbox and delete button.
     * Has an "Add Item" form (only visible if user has edit permission).
     * Includes a "Share" button (only visible if user has edit permission).
     * Loading state while fetching items.
     * Checkboxes disabled and delete buttons hidden for read-only viewers.
   * ShareModal.js:
     * **Private Invite:** A form to "Invite by Email" with success/error messages.
     * **Public Link:** A button to "Get Public Share Link" that generates and displays URL.
     * Copy to clipboard functionality with visual feedback.
     * Loading states for async operations.  
3. **Stub Functions:** Wire all buttons and forms to console.log or alert placeholders.  
   * const handleLogin \= (email, pass) \=\> console.log('TODO: Login', email);  
   * const handleCreateList \= (name) \=\> console.log('TODO: Create List', name);  
   * const handleAddItem \= (listId, itemName) \=\> console.log('TODO: Add Item', listId, itemName);  
   * const handleToggleItem \= (itemId) \=\> console.log('TODO: Toggle Item', itemId);  
   * const handleInviteUser \= (listId, email) \=\> console.log('TODO: Invite', listId, email);  
   * const handleGetPublicLink \= (listId) \=\> console.log('TODO: Get Public Link', listId);

**Deliverable:** A single, static, un-wired frontend application, pushed to the main branch.

## **Agent 2: The Firebase Specialist**

**Persona:** A developer experienced with Firebase, NoSQL data modeling, and Firestore Security Rules.

**Input:** The main branch from Agent 1\. Will work on the feat/firebase branch.

**Tasks:**

1. **Setup:** Create a new Firebase project. Enable **Authentication** (Email/Pass) and **Cloud Firestore**.  
2. **Install & Init:** npm install firebase. Initialize the app.  
3. **Data Modeling (NoSQL):**
   * **lists (Collection):**
     * docId: (auto-id)
     * name: (string)
     * ownerId: (string, uid)
     * collaborators: (array of uids, default: [])
     * publicReadable: (boolean, default: false)
     * publicId: (string, unique, auto-generated, optional)
     * createdAt: (ISO string)
   * **items (Sub-collection of lists):**
     * docId: (auto-id)
     * name: (string)
     * checked: (boolean)
     * createdAt: (ISO string)
   * **users (Collection for email lookup):**
     * docId: (uid from auth)
     * email: (string)
     * createdAt: (ISO string)
4. **Implement Auth:**
   * Wire up AuthPage.js using createUserWithEmailAndPassword and signInWithEmailAndPassword.
   * **CRITICAL:** On signup, create a user document in the users collection with the user's email.
   * Add logout functionality to DashboardPage header.
   * Include loading states and error handling.
5. **Implement CRUD:**
   * Wire up DashboardPage.js to create lists with proper structure.
   * Implement dual queries: one for owned lists, one for shared lists (where collaborators contains uid).
   * Wire up ListPage.js to create/update/delete items in the items sub-collection.
   * Add loading states to all async operations.
   * **Permission Logic:** Check if currentUser.uid === ownerId OR uid in collaborators array.  
6. **Implement Sharing (The Core Test):**
   * **Private:** The "Invite" modal must:
     1. Look up user's uid from email using the users collection (query where email ==).
     2. Use arrayUnion to add the invited user's uid to the collaborators array.
     3. Show success message with email, or error if user not found.
   * **Public:** The "Get Link" button must:
     1. Generate a unique ID using timestamp + random string.
     2. Update the list document, setting publicReadable: true and publicId.
     3. Display the link in format: `${window.location.origin}/${ownerId}/${listId}`
   * **URL Structure:** All list URLs must use `/:userId/:listId` pattern.
   * **Read-Only UI:** When user lacks edit permission:
     * Hide "Add Item" form and "Share" button.
     * Disable checkboxes and hide delete buttons.
     * Show "Read Only" badge and "Owned by [email]" in header.
7. **Implement Security (firestore.rules):**
   * match /lists/{listId}:
     * allow read: if resource.data.publicReadable == true OR request.auth.uid == resource.data.ownerId OR request.auth.uid in resource.data.collaborators.
     * allow write: if request.auth.uid == resource.data.ownerId OR request.auth.uid in resource.data.collaborators.
   * match /lists/{listId}/items/{itemId}:
     * allow read: if get(/databases/$(database)/documents/lists/$(listId)).data.publicReadable == true OR ... (check owner/collaborator on parent list).
     * allow write: if get(/databases/$(database)/documents/lists/$(listId)).data.ownerId == request.auth.uid OR ... (check collaborator).
8. **Implement Real-time:**
   * Use onSnapshot on DashboardPage for both owned and shared lists queries.
   * Use onSnapshot on ListPage.js to listen for real-time changes to the items sub-collection.
   * **Note:** Avoid composite indexes by sorting in JavaScript instead of using orderBy with where clauses.

**Deliverable:**

1. The fully-wired shopping-list-firebase project, pushed to the feat/firebase branch.  
2. A report\_firebase.md file containing the firestore.rules code, a summary of the data model, and notes on DevEx (especially the "invite by email" problem).

## **Agent 3: The Supabase Specialist**

**Persona:** A developer who loves SQL, PostgreSQL, and Row Level Security (RLS).

**Input:** The main branch from Agent 1\. Will work on the feat/supabase branch.

**Tasks:**

1. **Setup:** Create a new Supabase project. Get API keys.  
2. **Install & Init:** npm install @supabase/supabase-js. Initialize the client.  
3. **Data Modeling (SQL):**
   * lists (Table):
     * id (uuid, primary key)
     * name (text)
     * owner_id (uuid, references auth.users)
     * public_id (uuid, nullable, unique)
     * created_at (timestamp)
   * items (Table):
     * id (uuid, primary key)
     * list_id (uuid, references lists on delete cascade)
     * name (text)
     * checked (boolean)
     * created_at (timestamp)
   * list_collaborators (Junction Table):
     * list_id (uuid, references lists)
     * user_id (uuid, references auth.users)
     * created_at (timestamp)
4. **Implement Auth:**
   * Wire up AuthPage.js using supabase.auth.signUp and supabase.auth.signInWithPassword.
   * Add logout functionality to DashboardPage header.
   * Include loading states and error handling.
   * Note: Supabase automatically stores user email in auth.users.
5. **Implement CRUD:**
   * Wire up DashboardPage.js to create lists.
   * Implement queries for both owned lists AND lists where user is a collaborator.
   * Wire up ListPage.js to create/update/delete items.
   * Add loading states to all async operations.
   * **Permission Logic:** Check RLS policies or implement client-side check using junction table.  
6. **Implement Sharing (The Core Test):**
   * **Private:** The "Invite" modal must:
     1. Create an RPC function get_user_id_by_email that queries auth.users.
     2. Call the RPC function from the client with the email.
     3. Insert a new row into the list_collaborators table.
     4. Show success message with email, or error if user not found.
   * **Public:** The "Get Link" button must:
     1. Generate a UUID (or use gen_random_uuid() in Postgres).
     2. Update the lists table, setting the public_id for that row.
     3. Display the link in format: `${window.location.origin}/${ownerId}/${listId}`
   * **URL Structure:** All list URLs must use `/:userId/:listId` pattern.
   * **Read-Only UI:** When user lacks edit permission:
     * Hide "Add Item" form and "Share" button.
     * Disable checkboxes and hide delete buttons.
     * Show "Read Only" badge and "Owned by [email]" in header.
     * Fetch owner email using owner_id from list.
7. **Implement Security (RLS):**
   * Enable RLS on all tables.
   * lists Table Policies:
     * **SELECT (Authenticated):** (auth.uid() = owner_id) OR (EXISTS (SELECT 1 FROM list_collaborators WHERE list_id = lists.id AND user_id = auth.uid()))
     * **SELECT (Public/Anon):** USING (public_id IS NOT NULL)
     * **INSERT:** auth.role() = 'authenticated'
     * **UPDATE:** (Same as SELECT (Authenticated))
     * **DELETE:** auth.uid() = owner_id
   * items Table Policies:
     * Create similar policies that check the user's permission on the *parent list*.
   * list_collaborators Table Policies:
     * Allow collaborators to be added by list owners.
8. **Implement Real-time:**
   * Use supabase.channel(...).on('postgres_changes', ...) for DashboardPage (lists table).
   * Use supabase.channel(...).on('postgres_changes', ...) for ListPage.js (items table).

**Deliverable:**

1. The fully-wired shopping-list-supabase project, pushed to the feat/supabase branch.  
2. A report\_supabase.md file containing the SQL schema, all RLS policies, the RPC function, and notes on DevEx.

## **Agent 4: The Appwrite Specialist**

**Persona:** A developer who appreciates clean, modern APIs and a built-in permissions-first approach.

**Input:** The main branch from Agent 1\. Will work on the feat/appwrite branch.

**Tasks:**

1. **Setup:** Create an Appwrite project. Create a Database. Create two Collections: lists and items.  
2. **Install & Init:** npm install appwrite. Initialize the client.  
3. **Data Modeling (Collections):**
   * **lists (Collection):**
     * Attributes: name (string), ownerId (string), publicId (string, optional), createdAt (string).
     * Permissions: **Enable Document-Level Permissions.**
   * **items (Collection):**
     * Attributes: name (string), checked (boolean), createdAt (string).
     * Relationship: Add a one-to-many relationship to lists.
     * Permissions: **Enable Document-Level Permissions.**
4. **Implement Auth:**
   * Wire up AuthPage.js using account.create and account.createEmailSession.
   * Add logout functionality to DashboardPage header.
   * Include loading states and error handling.
   * Note: Appwrite stores user email in auth, accessible via account.get().
5. **Implement CRUD:**
   * When creating a list doc, set its permissions: [Permission.read(Role.user(userId)), Permission.update(Role.user(userId)), Permission.delete(Role.user(userId))].
   * When creating an item doc, grant similar permissions to the parent list's owner.
   * Implement queries for both owned lists AND lists where user has read/update permissions.
   * Add loading states to all async operations.
   * **Permission Logic:** Check document permissions (owner OR has update permission).  
6. **Implement Sharing (The Core Test):**
   * **Private:** The "Invite" modal must:
     1. Look up the user by email: users.list(Query.equal('email', email)).
     2. Get the invited user's $id.
     3. Update the list document's permissions, adding: Permission.read(Role.user(invited_user_id)) and Permission.update(Role.user(invited_user_id)).
     4. Show success message with email, or error if user not found.
   * **Public:** The "Get Link" button must:
     1. Generate a unique ID: ID.unique().
     2. Update the list document, setting the publicId field.
     3. **Crucially:** Update the document's permissions, adding Permission.read(Role.any()).
     4. Display the link in format: `${window.location.origin}/${ownerId}/${listId}`
   * **URL Structure:** All list URLs must use `/:userId/:listId` pattern.
   * **Read-Only UI:** When user lacks edit permission:
     * Hide "Add Item" form and "Share" button.
     * Disable checkboxes and hide delete buttons.
     * Show "Read Only" badge and "Owned by [email]" in header.
     * Fetch owner email using ownerId from list.
7. **Implement Security (Permissions):**
   * This is the "magic" of Appwrite: the security is co-located with the data.
   * The client query for a public list will be: databases.listDocuments('dbId', 'lists', [Query.equal('publicId', idFromUrl)]).
   * This query *only* works because Permission.read(Role.any()) was set on that document. It will fail for all others. No complex rules needed.
   * For items, inherit permissions from parent list or set explicitly.
8. **Implement Real-time:**
   * Use client.subscribe('databases.*.collections.lists.documents', ...) for DashboardPage.
   * Use client.subscribe('databases.*.collections.items.documents', ...) for ListPage.js.

**Deliverable:**

1. The fully-wired shopping-list-appwrite project, pushed to the feat/appwrite branch.  
2. A report\_appwrite.md file describing the collection schemas, the *list of permissions* used for sharing, and notes on DevEx.

## **Agent 5: The Technical Writer & Analyst**

**Persona:** Abdul, writing for Ritza at SimpleTechGuides.

**Input:**

1. report\_firebase.md  
2. report\_supabase.md  
3. report\_appwrite.md  
4. (Access to all three feature branches: feat/firebase, feat/supabase, feat/appwrite)

**Task:** Synthesize all reports into a single, high-quality comparison article.

**Article Structure:**

1. **Introduction:** "We're building the *same* shared shopping list app three ways to find the ultimate BaaS..."  
2. **The App & The Test:** Briefly explain the features (Auth, CRUD, and the *critical* sharing features).  
3. **Round 1: Setup & Data Modeling**  
   * Compare the setup process.  
   * Compare data modeling: Firebase (NoSQL collections/sub-collections) vs. Supabase (SQL tables/junction table) vs. Appwrite (NoSQL collections/relationships).  
4. **Round 2: The Core Comparison \- Implementing Sharing**  
   * **Private Sharing (Inviting a Friend):**  
     * **Firebase:** Show the collaborators: \[uid\] array model and the firestore.rules snippet.  
     * **Supabase:** Show the list\_collaborators junction table and the RLS policy (EXISTS...).  
     * **Appwrite:** Show the Permission.update(Role.user(...)) API call.  
   * **Public Read-Only Links:**  
     * **Firebase:** Show the publicReadable boolean and the corresponding rule.  
     * **Supabase:** Show the public\_id column and the RLS policy for the anon role.  
     * **Appwrite:** Show the Permission.read(Role.any()) API call.  
5. **Round 3: Real-time**  
   * Show the three code snippets for subscribing to updates side-by-side.  
6. **Round 4: Pricing**  
   * Compare the free tier limits for all three.  
7. **Conclusion: My Verdict**  
   * "**Firebase** was..." (e.g., fast, but security rules for sharing were complex).  
   * "**Supabase** was..." (e.g., robust and 'correct' for data, but required SQL knowledge for RLS/RPCs).  
   * "**Appwrite** was..." (e.g., felt built for this use case, with permissions-as-an-API being very intuitive).