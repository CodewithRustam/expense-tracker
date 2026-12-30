export interface TopSpend {
    categoryName: string;
    monthlyTotals: number[];
    totalAmount?: number;
    totalSpent?: number;
    percentage?: number;
    dateLabel?: string;
    iconName: string;
    colorHex?: string;
    badgeClass?: string;
    gradientClass?: string;
}