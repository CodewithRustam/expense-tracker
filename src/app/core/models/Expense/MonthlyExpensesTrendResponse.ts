import { CategoryExpenses } from "./CategoryExpenses";
import { MemberExpenses } from "./MemberExpenses";
import { TopSpend } from "./TopSpend";

export interface MonthlyExpensesTrendResponse {
    months: string[];
    selectedMonthCode?: string;
    selectedMonthLabel?: string;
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