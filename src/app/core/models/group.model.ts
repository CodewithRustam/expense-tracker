export interface Group {
  roomId: number;
  name: string;
  type: string;
  totalAmount: number;
  userExpenseCount?: number;
  recent10DayExpenseCount?: number;
  lastUserExpenseDate?: string | null;
  createdDate: string;
  memberNames: string;
  iconName: string;
  status: string;
  month: string;
  latestActiveMonthCode?: string | null;
  isDisabled?: boolean;
  canAddExpense?: boolean;
  isPreferred?: boolean;
}
