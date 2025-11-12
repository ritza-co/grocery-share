import { useState, useEffect } from 'react';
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
import { Copy, Share2, UserPlus, CheckCircle2 } from 'lucide-react';
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  updateDoc,
  arrayUnion,
  getDoc
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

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
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [inviteSuccess, setInviteSuccess] = useState('');
  const [generatingLink, setGeneratingLink] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  // Check if list is already public and set the link
  useEffect(() => {
    const checkPublicStatus = async () => {
      if (!listId) return;

      try {
        const listDoc = await getDoc(doc(db, 'lists', listId));
        if (listDoc.exists()) {
          const listData = listDoc.data();
          if (listData.publicReadable && listData.publicId) {
            setPublicLink(`${window.location.origin}/${userId}/${listId}`);
          }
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
      // Look up user by email in the users collection
      const usersQuery = query(
        collection(db, 'users'),
        where('email', '==', inviteEmail.trim().toLowerCase())
      );

      const querySnapshot = await getDocs(usersQuery);

      if (querySnapshot.empty) {
        setInviteError('No user found with that email address');
        setInviting(false);
        return;
      }

      const userDoc = querySnapshot.docs[0];
      const invitedUserId = userDoc.id;

      // Add the user to the collaborators array
      await updateDoc(doc(db, 'lists', listId), {
        collaborators: arrayUnion(invitedUserId)
      });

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
      // Generate a random publicId (using timestamp + random string)
      const publicId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

      // Update the list to be publicly readable
      await updateDoc(doc(db, 'lists', listId), {
        publicReadable: true,
        publicId: publicId
      });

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
                  disabled={inviting}
                  required
                />
              </div>
              <Button type="submit" disabled={inviting}>
                {inviting ? 'Inviting...' : 'Invite'}
              </Button>
            </form>
            {inviteError && (
              <p className="text-xs text-destructive">{inviteError}</p>
            )}
            {inviteSuccess && (
              <div className="flex items-center gap-2 text-xs text-green-600">
                <CheckCircle2 className="h-3 w-3" />
                {inviteSuccess}
              </div>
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
                    {linkCopied ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {linkCopied ? '✓ Link copied to clipboard!' : 'Anyone with this link can view this list'}
                </p>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
