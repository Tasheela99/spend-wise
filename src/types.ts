export interface Expense {
  id: string;
  amount: number;
  category: string;
  date: string;
  description: string;
  userId: string;
  groupId?: string; // Optional: if linked to a group
  isShared?: boolean;
  splitCount?: number; // If shared, number of members used to split the total equally
}

export interface Group {
  id: string;
  name: string;
  createdBy: string;
  members: string[]; // Array of UIDs
  createdAt: string;
}

export interface Invitation {
  id: string;
  groupId: string;
  groupName: string;
  inviteeEmail: string;
  invitedByEmail: string;
  invitedByName: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
}

export interface Budget {
  id: string;
  amount: number;
  category: string;
  month: string; // YYYY-MM
  userId: string;
}

export type ExpenseCategory = 
  | 'Food' 
  | 'Transport' 
  | 'Entertainment' 
  | 'Health' 
  | 'Shopping' 
  | 'Utilities' 
  | 'Others';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Food',
  'Transport',
  'Entertainment',
  'Health',
  'Shopping',
  'Utilities',
  'Others'
];
