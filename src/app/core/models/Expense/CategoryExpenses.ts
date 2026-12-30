export interface CategoryExpenses {
    categoryName: string;
    monthlyTotals: number[];
    percentage?: number;
    monthLabel?: string;
    iconName: string;
    colorHex?: string;
    badgeClass?: string;
    gradientClass?: string;
}