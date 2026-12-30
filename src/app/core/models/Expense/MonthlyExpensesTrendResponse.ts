import { CategoryExpenses } from "./CategoryExpenses";
import { MemberExpenses } from "./MemberExpenses";
import { TopSpend } from "./TopSpend";
import { HistoryMonthOption } from "./HistoryFeed";

export interface MonthlyExpensesTrendResponse {
    months: string[];
    selectedMonthCode?: string;
    selectedMonthLabel?: string;
    previousMonthCode?: string;
    previousMonthLabel?: string;
    nextMonthCode?: string;
    nextMonthLabel?: string;
    canNavigateNext?: boolean;
    availableMonthOptions?: HistoryMonthOption[];
    monthlyTotal?: number;
    topCategoryName?: string | null;
    topCategoryAmount?: number;
    topCategoryIcon?: string | null;
    topSpenderName?: string | null;
    topSpenderAmount?: number;
    latestActiveMonthCode?: string | null;
    latestActiveMonthLabel?: string | null;
    hasData?: boolean;
    isRemovedMember?: boolean;
    members: MemberExpenses[];
    categoryExpenses: CategoryExpenses[];
    topSpends: TopSpend[];
}