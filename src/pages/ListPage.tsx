import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { ShareModal } from '@/components/ShareModal';
import { ArrowLeft, Plus, Share2, ShoppingCart, Trash2 } from 'lucide-react';
import { mockLists, mockItems } from '@/data/mockData';

export function ListPage() {
  const { userId, listId } = useParams<{ userId: string; listId: string }>();
  const [newItemName, setNewItemName] = useState('');
  const [showShareModal, setShowShareModal] = useState(false);

  const list = mockLists.find((l) => l.id === listId);
  const items = mockItems.filter((item) => item.listId === listId);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    console.log('TODO: Add Item', listId, newItemName);
    setNewItemName('');
  };

  const handleToggleItem = (itemId: string) => {
    console.log('TODO: Toggle Item', itemId);
  };

  const handleDeleteItem = (itemId: string) => {
    console.log('TODO: Delete Item', itemId);
  };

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
          </div>
          <Button onClick={() => setShowShareModal(true)} variant="outline">
            <Share2 className="mr-2 h-4 w-4" />
            Share
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto max-w-3xl p-4 py-8">
        {/* Add Item Form */}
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
                />
              </div>
              <Button type="submit">
                <Plus className="mr-2 h-4 w-4" />
                Add
              </Button>
            </form>
          </CardContent>
        </Card>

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
                    />
                    <Label
                      htmlFor={item.id}
                      className={`flex-1 cursor-pointer ${
                        item.checked ? 'text-muted-foreground line-through' : ''
                      }`}
                    >
                      {item.name}
                    </Label>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDeleteItem(item.id)}
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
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
