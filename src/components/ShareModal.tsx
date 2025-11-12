import { useState, useEffect } from 'react';
import { databases, config } from '@/lib/appwrite';
import { Permission, Role, Query } from 'appwrite';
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
  const [inviteError, setInviteError] = useState('');
  const [inviteSuccess, setInviteSuccess] = useState('');
  const [inviting, setInviting] = useState(false);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
    const checkPublicStatus = async () => {
      if (!listId || !open) return;

      try {
        const listDoc = await databases.getDocument(
          config.databaseId,
          config.collections.lists,
          listId
        );

        // Check if list has public read permission
        const hasPublicRead = listDoc.$permissions.some(
          (perm: string) => perm.includes('read') && perm.includes('any()')
        );

        if (hasPublicRead) {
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

  const handleInviteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError('');
    setInviteSuccess('');
    setInviting(true);

    try {
      // Look up user by email using Appwrite Users MCP
      const users = await fetch(`${config.endpoint}/users?queries[]=${encodeURIComponent(Query.equal('email', inviteEmail.trim().toLowerCase()))}`, {
        headers: {
          'X-Appwrite-Project': config.projectId,
        },
      });

      if (!users.ok) {
        throw new Error('Failed to lookup user');
      }

      const userData = await users.json();

      if (!userData.users || userData.users.length === 0) {
        setInviteError('No user found with that email address');
        setInviting(false);
        return;
      }

      const invitedUserId = userData.users[0].$id;

      // Get current list document
      const listDoc = await databases.getDocument(
        config.databaseId,
        config.collections.lists,
        listId
      );

      // Check if user already has permission
      const hasPermission = listDoc.$permissions.some(
        (perm: string) => perm.includes(`user:${invitedUserId}`)
      );

      if (hasPermission) {
        setInviteError('This user already has access to this list');
        setInviting(false);
        return;
      }

      // Add update permission for the invited user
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

  const handleGetPublicLink = async () => {
    setGeneratingLink(true);

    try {
      // Get current list document
      const listDoc = await databases.getDocument(
        config.databaseId,
        config.collections.lists,
        listId
      );

      // Add public read permission
      const newPermissions = [
        ...listDoc.$permissions,
        Permission.read(Role.any()),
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
    } catch (error) {
      console.error('Error generating public link:', error);
    } finally {
      setGeneratingLink(false);
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(publicLink);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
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
                  disabled={inviting}
                />
              </div>
              <Button type="submit" disabled={inviting}>
                {inviting ? 'Inviting...' : 'Invite'}
              </Button>
            </form>
            {inviteError && (
              <p className="text-sm text-destructive">{inviteError}</p>
            )}
            {inviteSuccess && (
              <p className="text-sm text-green-600">{inviteSuccess}</p>
            )}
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
              <Button
                onClick={handleGetPublicLink}
                variant="outline"
                className="w-full"
                disabled={generatingLink}
              >
                {generatingLink ? 'Generating...' : 'Get Public Share Link'}
              </Button>
            ) : (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <Input value={publicLink} readOnly className="text-sm" />
                  <Button onClick={handleCopyLink} variant="outline" size="icon">
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
                {linkCopied && (
                  <p className="text-sm text-green-600">Link copied!</p>
                )}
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
