export interface User {
  uid: string;
  email: string;
}

export interface ShoppingList {
  id: string;
  name: string;
  ownerId: string;
}

export interface ShoppingItem {
  id: string;
  listId: string;
  name: string;
  checked: boolean;
}
