import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Plus, ShoppingCart, ChevronRight } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import type { ShoppingList } from '@/types';

export function DashboardPage() {
  const { currentUser, logout } = useAuth();
  const [newListName, setNewListName] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  // Fetch lists owned by or shared with the current user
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

      // Fetch shared lists (via junction table)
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
            <Button variant="outline" size="sm" onClick={handleLogout}>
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
                    disabled={creating}
                    required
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
            <p className="text-muted-foreground">Loading lists...</p>
          </div>
        )}

        {/* Lists Grid */}
        {!loading && lists.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {lists.map((list) => (
              <Link key={list.id} to={`/${list.ownerId}/${list.id}`}>
                <Card className="transition-colors hover:bg-accent cursor-pointer h-full">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      {list.name}
                      <ChevronRight className="h-5 w-5 text-muted-foreground" />
                    </CardTitle>
                    <CardDescription>
                      {list.ownerId === currentUser?.id ? 'Owned by you' : 'Shared with you'}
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
