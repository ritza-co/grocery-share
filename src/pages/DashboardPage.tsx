import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Plus, ShoppingCart, ChevronRight } from 'lucide-react';
import { mockLists, mockUser } from '@/data/mockData';

export function DashboardPage() {
  const [newListName, setNewListName] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    console.log('TODO: Create List', newListName);
    setNewListName('');
    setShowCreateForm(false);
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
          <div className="text-sm text-muted-foreground">{mockUser.email}</div>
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
                  />
                </div>
                <Button type="submit">Create</Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCreateForm(false)}
                >
                  Cancel
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Lists Grid */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {mockLists.map((list) => (
            <Link key={list.id} to={`/${list.ownerId}/${list.id}`}>
              <Card className="transition-colors hover:bg-accent cursor-pointer h-full">
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    {list.name}
                    <ChevronRight className="h-5 w-5 text-muted-foreground" />
                  </CardTitle>
                  <CardDescription>
                    {list.ownerId === mockUser.uid ? 'Owned by you' : 'Shared with you'}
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

        {mockLists.length === 0 && (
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
