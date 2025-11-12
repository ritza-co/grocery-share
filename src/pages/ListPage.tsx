import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { ShareModal } from '@/components/ShareModal';
import { ArrowLeft, Plus, Share2, ShoppingCart, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  doc,
  getDoc,
  collection,
  addDoc,
  deleteDoc,
  updateDoc,
  onSnapshot,
  query,
  orderBy
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { ShoppingList, ShoppingItem } from '@/types';

export function ListPage() {
  const { userId, listId } = useParams<{ userId: string; listId: string }>();
  const { currentUser } = useAuth();
  const [newItemName, setNewItemName] = useState('');
  const [showShareModal, setShowShareModal] = useState(false);
  const [list, setList] = useState<ShoppingList | null>(null);
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState<string>('');

  // Check if current user has edit permissions
  const hasEditPermission = () => {
    if (!currentUser || !list) return false;

    // Owner always has edit permission
    if (list.ownerId === currentUser.uid) return true;

    // Check if user is in collaborators array
    if (list.collaborators && list.collaborators.includes(currentUser.uid)) {
      return true;
    }

    return false;
  };

  const canEdit = hasEditPermission();

  // Fetch list data
  useEffect(() => {
    if (!listId) return;

    const fetchList = async () => {
      try {
        const listDoc = await getDoc(doc(db, 'lists', listId));
        if (listDoc.exists()) {
          const listData = { id: listDoc.id, ...listDoc.data() } as ShoppingList;
          setList(listData);

          // Fetch owner's email
          const ownerDoc = await getDoc(doc(db, 'users', listData.ownerId));
          if (ownerDoc.exists()) {
            setOwnerEmail(ownerDoc.data().email || '');
          }
        } else {
          setList(null);
        }
      } catch (error) {
        console.error('Error fetching list:', error);
        setList(null);
      }
    };

    fetchList();
  }, [listId]);

  // Subscribe to real-time updates for items
  useEffect(() => {
    if (!listId) return;

    const itemsQuery = query(
      collection(db, 'lists', listId, 'items'),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(itemsQuery, (snapshot) => {
      const fetchedItems = snapshot.docs.map((doc) => ({
        id: doc.id,
        listId: listId,
        ...doc.data()
      })) as ShoppingItem[];

      setItems(fetchedItems);
      setLoading(false);
    }, (error) => {
      console.error('Error fetching items:', error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [listId]);

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listId || !newItemName.trim()) return;

    setAdding(true);
    try {
      await addDoc(collection(db, 'lists', listId, 'items'), {
        name: newItemName.trim(),
        checked: false,
        createdAt: new Date().toISOString()
      });

      setNewItemName('');
    } catch (error) {
      console.error('Error adding item:', error);
    } finally {
      setAdding(false);
    }
  };

  const handleToggleItem = async (itemId: string) => {
    if (!listId) return;

    const item = items.find((i) => i.id === itemId);
    if (!item) return;

    try {
      await updateDoc(doc(db, 'lists', listId, 'items', itemId), {
        checked: !item.checked
      });
    } catch (error) {
      console.error('Error toggling item:', error);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!listId) return;

    try {
      await deleteDoc(doc(db, 'lists', listId, 'items', itemId));
    } catch (error) {
      console.error('Error deleting item:', error);
    }
  };

  if (loading && !list) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Card>
          <CardContent className="pt-6">
            <p className="text-muted-foreground">Loading list...</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!loading && !list) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Card>
          <CardContent className="pt-6">
            <p className="text-muted-foreground">List not found</p>
            <Link to="/">
              <Button className="mt-4" variant="outline">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Dashboard
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!list) return null;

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
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-6 w-6" />
                <h1 className="text-xl font-bold">{list.name}</h1>
                {!canEdit && (
                  <span className="rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                    Read Only
                  </span>
                )}
              </div>
              {!canEdit && ownerEmail && (
                <p className="text-sm text-muted-foreground ml-8">
                  Owned by {ownerEmail}
                </p>
              )}
            </div>
          </div>
          {canEdit && (
            <Button onClick={() => setShowShareModal(true)} variant="outline">
              <Share2 className="mr-2 h-4 w-4" />
              Share
            </Button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto max-w-3xl p-4 py-8">
        {/* Add Item Form - Only show if user has edit permission */}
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
                    disabled={adding}
                    required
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
            <CardTitle>
              Items ({items.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <p className="text-muted-foreground">No items yet</p>
                <p className="text-sm text-muted-foreground">
                  Add your first item to get started
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-accent"
                  >
                    <Checkbox
                      id={item.id}
                      checked={item.checked}
                      onCheckedChange={() => handleToggleItem(item.id)}
                      disabled={!canEdit}
                    />
                    <Label
                      htmlFor={item.id}
                      className={`flex-1 ${canEdit ? 'cursor-pointer' : 'cursor-default'} ${
                        item.checked ? 'text-muted-foreground line-through' : ''
                      }`}
                    >
                      {item.name}
                    </Label>
                    {canEdit && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDeleteItem(item.id)}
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
      <ShareModal
        userId={userId!}
        listId={list.id}
        listName={list.name}
        open={showShareModal}
        onOpenChange={setShowShareModal}
      />
    </div>
  );
}
