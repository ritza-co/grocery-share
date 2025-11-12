import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { databases, client, config } from '@/lib/appwrite';
import { ID, Permission, Role, Query } from 'appwrite';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Plus, ShoppingCart, ChevronRight, LogOut } from 'lucide-react';

interface ShoppingList {
  $id: string;
  name: string;
  ownerId: string;
  publicId?: string;
  createdAt: string;
}

export function DashboardPage() {
  const { currentUser, logout } = useAuth();
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [loading, setLoading] = useState(true);
  const [newListName, setNewListName] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);

  const fetchLists = async () => {
    if (!currentUser) return;

    try {
      // Fetch all lists where user is owner or has permissions
      const { documents } = await databases.listDocuments(
        config.databaseId,
        config.collections.lists,
        [Query.orderDesc('$createdAt')]
      );

      setLists(documents as unknown as ShoppingList[]);
    } catch (error) {
      console.error('Error fetching lists:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!currentUser) return;

    fetchLists();

    // Subscribe to real-time changes
    const unsubscribe = client.subscribe(
      `databases.${config.databaseId}.collections.${config.collections.lists}.documents`,
      () => {
        fetchLists();
      }
    );

    return () => {
      unsubscribe();
    };
  }, [currentUser]);

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !newListName.trim()) return;

    setCreating(true);
    try {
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

      setNewListName('');
      setShowCreateForm(false);
      await fetchLists();
    } catch (error) {
      console.error('Error creating list:', error);
    } finally {
      setCreating(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error('Error logging out:', error);
    }
  };

  return (
    <div className="min-h-screen bg-muted/40">
      {/* Header */}
      <header className="border-b bg-background">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-6 w-6" />
            <h1 className="text-xl font-bold">Grocery Share</h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-sm text-muted-foreground">{currentUser?.email}</div>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="mr-2 h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto p-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold">My Lists</h2>
            <p className="text-muted-foreground">Manage your shopping lists</p>
          </div>
          <Button onClick={() => setShowCreateForm(!showCreateForm)}>
            <Plus className="mr-2 h-4 w-4" />
            New List
          </Button>
        </div>

        {/* Create New List Form */}
        {showCreateForm && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Create New List</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateList} className="flex gap-2">
                <div className="flex-1">
                  <Label htmlFor="new-list-name" className="sr-only">
                    List Name
                  </Label>
                  <Input
                    id="new-list-name"
                    placeholder="e.g., Weekly Groceries"
                    value={newListName}
                    onChange={(e) => setNewListName(e.target.value)}
                    required
                    disabled={creating}
                  />
                </div>
                <Button type="submit" disabled={creating}>
                  {creating ? 'Creating...' : 'Create'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCreateForm(false)}
                  disabled={creating}
                >
                  Cancel
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Loading State */}
        {loading && (
          <div className="flex justify-center py-12">
            <div className="text-muted-foreground">Loading lists...</div>
          </div>
        )}

        {/* Lists Grid */}
        {!loading && lists.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {lists.map((list) => (
              <Link key={list.$id} to={`/${list.ownerId}/${list.$id}`}>
                <Card className="transition-colors hover:bg-accent cursor-pointer h-full">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      {list.name}
                      <ChevronRight className="h-5 w-5 text-muted-foreground" />
                    </CardTitle>
                    <CardDescription>
                      {list.ownerId === currentUser?.$id ? 'Owned by you' : 'Shared with you'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">
                      Click to view items
                    </p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}

        {/* Empty State */}
        {!loading && lists.length === 0 && (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <ShoppingCart className="mb-4 h-12 w-12 text-muted-foreground" />
              <h3 className="mb-2 text-lg font-semibold">No lists yet</h3>
              <p className="mb-4 text-sm text-muted-foreground">
                Create your first shopping list to get started
              </p>
              <Button onClick={() => setShowCreateForm(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Create List
              </Button>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
