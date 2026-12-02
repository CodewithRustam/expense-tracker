export type DashboardRange = '6m' | '9m' | '1y';

export interface DashboardTrendPoint {
  label: string;
  tooltipLabel: string;
  total: number;
  yourPaid: number;
  expenseCount: number;
}

export interface DashboardCategoryItem {
  categoryName: string;
  totalAmount: number;
  percentage: number;
  count: number;
  iconName: string;
}

export interface DashboardMemberItem {
  memberId: number;
  memberName: string;
  totalPaid: number;
  fairShare: number;
  netAmount: number;
  expenseCount: number;
  isCurrentUser: boolean;
}

export interface DashboardRecentExpense {
  expenseId: number;
  item: string;
  category: string;
  iconName: string;
  amount: number;
  date: string;
  payerName: string;
  splitType: string;
}

export interface DashboardAnalytics {
  roomId: number;
  roomName: string;
  range: DashboardRange;
  periodLabel: string;
  totalSpent: number;
  previousPeriodTotal: number;
  percentageChange: number | null;
  yourTotalPaid: number;
  yourTotalShare: number;
  yourPeriodNet: number;
  expenseCount: number;
  averageSpend: number;
  peakPeriodLabel: string;
  peakPeriodAmount: number;
  trend: DashboardTrendPoint[];
  categories: DashboardCategoryItem[];
  members: DashboardMemberItem[];
  recentExpenses: DashboardRecentExpense[];
}
