export interface PortfolioOverview {
  greetingText: string;
  serverTodayIst: string;
  currentMonthLabel: string;
  totalManagedVolume: number;
  thisMonthGroupSpend: number;
  thisMonthYourPaid: number;
  yourNetBalance: number;
  owedToYouTotal: number;
  youOweTotal: number;
  activeGroupsCount: number;
  removedGroupsCount: number;
  totalGroupsCount: number;
  pendingInvitationsCount: number;
}
