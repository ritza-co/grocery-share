import type { User, ShoppingList, ShoppingItem } from '@/types';

export const mockUser: User = {
  uid: 'u1',
  email: 'user@example.com'
};

export const mockLists: ShoppingList[] = [
  { id: 'l1', name: 'Weekly Groceries', ownerId: 'u1' },
  { id: 'l2', name: 'Hardware Store', ownerId: 'u2' }
];

export const mockItems: ShoppingItem[] = [
  { id: 'i1', listId: 'l1', name: 'Milk', checked: false },
  { id: 'i2', listId: 'l1', name: 'Eggs', checked: true },
  { id: 'i3', listId: 'l1', name: 'Bread', checked: false },
  { id: 'i4', listId: 'l1', name: 'Butter', checked: false },
  { id: 'i5', listId: 'l2', name: 'Hammer', checked: false },
  { id: 'i6', listId: 'l2', name: 'Nails', checked: true }
];
