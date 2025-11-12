import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { databases, client, config } from '@/lib/appwrite';
import { ID, Permission, Role, Query } from 'appwrite';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { ShareModal } from '@/components/ShareModal';
import { ArrowLeft, Plus, Share2, ShoppingCart, Trash2 } from 'lucide-react';

interface ShoppingList {
  $id: string;
  $permissions: string[];
  name: string;
  ownerId: string;
  publicId?: string;
  createdAt: string;
}

interface Item {
  $id: string;
  name: string;
  checked: boolean;
  list: string;
  createdAt: string;
}

export function ListPage() {
  const { currentUser } = useAuth();
  const { listId } = useParams<{ listId: string }>();
  const [list, setList] = useState<ShoppingList | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [canEdit, setCanEdit] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [adding, setAdding] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);

  const fetchList = async () => {
    if (!listId) return;

    try {
      const listDoc = await databases.getDocument(
        config.databaseId,
        config.collections.lists,
        listId
      );

      setList(listDoc as unknown as ShoppingList);

      // Check if user can edit
      if (currentUser) {
        const isOwner = listDoc.ownerId === currentUser.$id;
        if (isOwner) {
          setCanEdit(true);
        } else {
          // Check if user has update permission
          const hasUpdatePerm = listDoc.$permissions.some(
            (perm: string) =>
              perm.includes('update') && perm.includes(`user:${currentUser.$id}`)
          );
          setCanEdit(hasUpdatePerm);
        }

        // Fetch owner email using Users API
        if (!isOwner) {
          try {
            // For now, just show the owner ID
            // In production, you'd use the Users API or store emails separately
            setOwnerEmail(listDoc.ownerId);
          } catch (error) {
            console.error('Error fetching owner:', error);
          }
        }
      } else {
        // Not logged in, can only view public lists
        setCanEdit(false);
      }
    } catch (error) {
      console.error('Error fetching list:', error);
      setList(null);
    }
  };

  const fetchItems = async () => {
    if (!listId) return;

    try {
      const { documents } = await databases.listDocuments(
        config.databaseId,
        config.collections.items,
        [Query.equal('list', listId), Query.orderAsc('$createdAt')]
      );

      setItems(documents as unknown as Item[]);
    } catch (error) {
      console.error('Error fetching items:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!listId) return;

    fetchList();
    fetchItems();

    // Subscribe to real-time changes for items
    const unsubscribe = client.subscribe(
      `databases.${config.databaseId}.collections.${config.collections.items}.documents`,
      (response) => {
        // Only refresh if the item belongs to this list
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

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listId || !newItemName.trim() || !list) return;

    setAdding(true);
    try {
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
        list.$permissions
      );

      setNewItemName('');
      await fetchItems();
    } catch (error) {
      console.error('Error adding item:', error);
    } finally {
      setAdding(false);
    }
  };

  const handleToggleItem = async (itemId: string) => {
    const item = items.find((i) => i.$id === itemId);
    if (!item) return;

    try {
      await databases.updateDocument(
        config.databaseId,
        config.collections.items,
        itemId,
        {
          checked: !item.checked,
        }
      );

      await fetchItems();
    } catch (error) {
      console.error('Error toggling item:', error);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    try {
      await databases.deleteDocument(
        config.databaseId,
        config.collections.items,
        itemId
      );

      await fetchItems();
    } catch (error) {
      console.error('Error deleting item:', error);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (!list) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Card>
          <CardContent className="pt-6">
            <p className="text-muted-foreground">List not found</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/40">
      {/* Header */}
      <header className="border-b bg-background">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-4">
            <Link to="/">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div className="flex items-center gap-2">
              <ShoppingCart className="h-6 w-6" />
              <h1 className="text-xl font-bold">{list.name}</h1>
            </div>
            {!canEdit && (
              <Badge variant="secondary">Read Only</Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            {!canEdit && ownerEmail && (
              <span className="text-sm text-muted-foreground">
                Owned by {ownerEmail}
              </span>
            )}
            {canEdit && (
              <Button onClick={() => setShowShareModal(true)} variant="outline">
                <Share2 className="mr-2 h-4 w-4" />
                Share
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto max-w-3xl p-4 py-8">
        {/* Add Item Form - only show if user can edit */}
        {canEdit && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="text-lg">Add Item</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddItem} className="flex gap-2">
                <div className="flex-1">
                  <Label htmlFor="new-item-name" className="sr-only">
                    Item Name
                  </Label>
                  <Input
                    id="new-item-name"
                    placeholder="e.g., Milk, Eggs, Bread..."
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                    required
                    disabled={adding}
                  />
                </div>
                <Button type="submit" disabled={adding}>
                  <Plus className="mr-2 h-4 w-4" />
                  {adding ? 'Adding...' : 'Add'}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Items List */}
        <Card>
          <CardHeader>
            <CardTitle>Items ({items.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <p className="text-muted-foreground">No items yet</p>
                <p className="text-sm text-muted-foreground">
                  {canEdit
                    ? 'Add your first item to get started'
                    : 'This list is empty'}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {items.map((item) => (
                  <div
                    key={item.$id}
                    className="flex items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-accent"
                  >
                    <Checkbox
                      id={item.$id}
                      checked={item.checked}
                      onCheckedChange={() => handleToggleItem(item.$id)}
                      disabled={!canEdit}
                    />
                    <Label
                      htmlFor={item.$id}
                      className={`flex-1 cursor-pointer ${
                        item.checked ? 'text-muted-foreground line-through' : ''
                      }`}
                    >
                      {item.name}
                    </Label>
                    {canEdit && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDeleteItem(item.$id)}
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      {/* Share Modal */}
      {canEdit && (
        <ShareModal
          userId={list.ownerId}
          listId={list.$id}
          listName={list.name}
          open={showShareModal}
          onOpenChange={setShowShareModal}
        />
      )}
    </div>
  );
}
