import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Copy, Share2, UserPlus } from 'lucide-react';

interface ShareModalProps {
  userId: string;
  listId: string;
  listName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ShareModal({ userId, listId, listName, open, onOpenChange }: ShareModalProps) {
  const [inviteEmail, setInviteEmail] = useState('');
  const [publicLink, setPublicLink] = useState('');

  const handleInviteUser = (e: React.FormEvent) => {
    e.preventDefault();
    console.log('TODO: Invite', listId, inviteEmail);
    setInviteEmail('');
  };

  const handleGetPublicLink = () => {
    const mockUrl = `${window.location.origin}/${userId}/${listId}`;
    setPublicLink(mockUrl);
    console.log('TODO: Get Public Link', listId);
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(publicLink);
    console.log('Link copied to clipboard');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Share2 className="h-5 w-5" />
            Share "{listName}"
          </DialogTitle>
          <DialogDescription>
            Invite collaborators or create a public link to share this list
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Private Invite Section */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <UserPlus className="h-4 w-4" />
              Private Invite
            </div>
            <form onSubmit={handleInviteUser} className="flex gap-2">
              <div className="flex-1 space-y-1">
                <Label htmlFor="invite-email" className="sr-only">
                  Email address
                </Label>
                <Input
                  id="invite-email"
                  type="email"
                  placeholder="friend@example.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  required
                />
              </div>
              <Button type="submit">Invite</Button>
            </form>
            <p className="text-xs text-muted-foreground">
              Invited users can view and edit this list
            </p>
          </div>

          <div className="border-t" />

          {/* Public Link Section */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Copy className="h-4 w-4" />
              Public Read-Only Link
            </div>

            {!publicLink ? (
              <Button onClick={handleGetPublicLink} variant="outline" className="w-full">
                Get Public Share Link
              </Button>
            ) : (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <Input value={publicLink} readOnly className="text-sm" />
                  <Button onClick={handleCopyLink} variant="outline" size="icon">
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Anyone with this link can view this list
                </p>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
