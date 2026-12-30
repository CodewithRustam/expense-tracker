export interface HistoryMonthOption {
  code: string;
  label: string;
}

export interface HistoryRoomBreakdown {
  roomId: number;
  roomName: string;
  totalAmount: number;
  percentage: number;
  count: number;
}

export interface HistoryFeedItem {
  expenseId?: number | null;
  settlementId?: number | null;
  roomId: number;
  roomName: string;
  title: string;
  subtitle: string;
  category: string;
  iconName: string;
  colorHex: string;
  badgeClass: string;
  gradientClass: string;
  amount: number;
  direction: 'credit' | 'debit';
  entryType: 'expense' | 'settlement';
  date: string;
  dateIso: string;
  isRemovedRoom: boolean;
}

export interface HistoryDateGroup {
  dateKey: string;
  label: string;
  totalAmount: number;
  count: number;
  items: HistoryFeedItem[];
}

export interface UserHistoryFeed {
  availableMonthOptions: HistoryMonthOption[];
  selectedMonthCode: string;
  selectedMonthLabel: string;
  previousMonthCode: string;
  previousMonthLabel: string;
  nextMonthCode: string;
  nextMonthLabel: string;
  hasPrevious: boolean;
  hasNext: boolean;
  activeType: 'all' | 'credit' | 'debit';
  selectedRoomId?: number | null;
  searchQuery: string;
  totalCount: number;
  totalActivity: number;
  totalSpent: number;
  totalReceived: number;
  netFlow: number;
  largestEntry?: HistoryFeedItem | null;
  roomBreakdown: HistoryRoomBreakdown[];
  dateGroups: HistoryDateGroup[];
}
