import { Injectable } from '@angular/core';
import { ApiService } from './api.service';
import { Observable, Subject, throwError } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { Group } from '../models/group.model';
import { AddExpenseResponse } from '../models/Expense/AddExpenseResponse';
import { ApiExpense } from '../models/Expense/ApiExpense';
import { ExpenseResponse } from '../models/Expense/ExpenseResponse';
import { MonthlyExpensesTrendResponse } from '../models/Expense/MonthlyExpensesTrendResponse';
import { UserExpenseResponse } from '../models/Expense/UserExpenseResponse';
import { Settlement } from '../models/Settlement/Settlement';
import { SettlementDetail } from '../models/Settlement/SettlementDetail';
import { DashboardAnalytics, DashboardRange } from '../models/Expense/DashboardAnalytics';
import { AiInsight, ParseExpenseAiRequest, ParsedExpenseAiResponse } from '../models/Expense/AiModels';
import { PortfolioOverview } from '../models/Expense/PortfolioOverview';
import { UserHistoryFeed } from '../models/Expense/HistoryFeed';

@Injectable({
  providedIn: 'root'
})
export class ExpenseService {

  // ✅ Single Global Refresh Stream
  private refreshSubject = new Subject<void>();
  refresh$ = this.refreshSubject.asObservable();

  constructor(
    private apiService: ApiService
  ) { }

  // =====================================
  // Helpers
  // =====================================

  private handleError(defaultMessage: string) {
    return (err: any) => {
      return throwError(() => ({
        success: false,
        message: err?.error?.message || defaultMessage
      }));
    };
  }

  private triggerRefresh() {
    this.refreshSubject.next();
  }

  // =====================================
  // API Methods
  // =====================================

  getExpenseMonths(): Observable<{ success: boolean; message: string; data: string[] }> {
    return this.apiService.get<{ success: boolean; message: string; data: string[] }>(
      `history/months`
    );
  }

  getGroups(): Observable<{ success: boolean; data?: Group[] }> {
    return this.apiService.get<{ success: boolean; data?: Group[] }>(
      `rooms`
    );
  }

  getExpenses(roomId: number, month?: string): Observable<ExpenseResponse> {
    let url = `rooms/${roomId}/ledger`;
    if (month) url += `?month=${encodeURIComponent(month)}`;

    return this.apiService.get<ExpenseResponse>(url);
  }

  addExpense(expense: ApiExpense): Observable<AddExpenseResponse> {
    return this.apiService.post<AddExpenseResponse>(
      `expenses`,
      expense
    ).pipe(
      tap(() => this.triggerRefresh()),
      catchError(this.handleError('Network error. Please try again.'))
    );
  }

  updateExpense(expense: ApiExpense): Observable<AddExpenseResponse> {
    return this.apiService.put<AddExpenseResponse>(
      `expenses/${expense.expenseId}`,
      expense
    ).pipe(
      tap(() => this.triggerRefresh()),
      catchError(this.handleError('Failed to update expense.'))
    );
  }

  deleteExpense(id: number): Observable<{ success: boolean; message: string }> {
    return this.apiService.delete<{ success: boolean; message: string }>(
      `expenses/${id}`
    ).pipe(
      tap(() => this.triggerRefresh()),
      catchError(this.handleError('Failed to delete expense.'))
    );
  }

  getUserExpenses(month: string): Observable<{ userExpenseResponse: UserExpenseResponse[] }> {
    return this.apiService.get<ExpenseResponse>(
      `history/expenses?month=${encodeURIComponent(month)}`
    ).pipe(
      map(response => ({
        userExpenseResponse: response.data as UserExpenseResponse[]
      }))
    );
  }

  getHistoryFeed(params?: {
    month?: string | null;
    type?: 'all' | 'credit' | 'debit';
    roomId?: number | null;
    search?: string;
  }): Observable<{ success: boolean; data?: UserHistoryFeed; message?: string }> {
    const query = new URLSearchParams();
    if (params?.month) query.set('month', params.month);
    if (params?.type) query.set('type', params.type);
    if (params?.roomId) query.set('roomId', String(params.roomId));
    if (params?.search?.trim()) query.set('search', params.search.trim());
    const qs = query.toString();
    return this.apiService.get<{ success: boolean; data?: UserHistoryFeed; message?: string }>(
      qs ? `history/feed?${qs}` : `history/feed`
    );
  }

  getPortfolioOverview(): Observable<{ success: boolean; data?: PortfolioOverview; message?: string }> {
    return this.apiService.get<{ success: boolean; data?: PortfolioOverview; message?: string }>(
      `analytics/portfolio`
    );
  }

  getMonthlyExpensesTrend(roomId: number, month: string): Observable<MonthlyExpensesTrendResponse> {
    return this.apiService.get<{ data: MonthlyExpensesTrendResponse }>(
      `analytics/monthly?roomId=${roomId}&month=${encodeURIComponent(month)}`
    ).pipe(
      map(response => response.data)
    );
  }

  getSettlementDetails(roomId: number, memberId: number, month?: string): Observable<any> {
    let url = `rooms/${roomId}/settlements/preview?memberId=${memberId}`;
    if (month) url += `&month=${encodeURIComponent(month)}`;

    return this.apiService.get<any>(url);
  }

  settleBalance(selectedMember: SettlementDetail, roomId: number, payerName: string, monthLabel: string): Observable<any> {
    const payload: Settlement = {
      roomId: roomId,
      payerName: payerName,
      receiverName: selectedMember.toMemberName,
      settlementAmount: selectedMember.amount,
      monthLabel: monthLabel,
      settlementMonth: new Date()
    };

    return this.apiService.post<any>(
      `rooms/${roomId}/settlements`,
      payload
    ).pipe(
      tap(() => this.triggerRefresh()),
      catchError(this.handleError('Settlement failed.'))
    );
  }

  getRoomSettlements(roomId: number, month?: string): Observable<{ success: boolean; message: string; data?: any[] }> {
    let url = `rooms/${roomId}/settlements`;
    if (month) url += `?month=${encodeURIComponent(month)}`;
    return this.apiService.get<any>(url);
  }

  deleteSettlement(settlementId: number): Observable<{ success: boolean; message: string }> {
    return this.apiService.delete<{ success: boolean; message: string }>(`settlements/${settlementId}`).pipe(
      tap(() => this.triggerRefresh()),
      catchError(this.handleError('Failed to delete settlement.'))
    );
  }

  exportRoomReport(roomId: number, month: string | undefined, format: 'pdf' | 'csv'): Observable<Blob> {
    const params = new URLSearchParams({ format });
    if (month) params.set('month', month);
    return this.apiService.getBlob(`rooms/${roomId}/export?${params.toString()}`);
  }

  createExportDownloadLink(
    roomId: number,
    month: string | undefined,
    format: 'pdf' | 'csv'
  ): Observable<{ success: boolean; downloadUrl?: string; data?: { token: string; path: string; fileName: string }; message?: string }> {
    const params = new URLSearchParams({ format });
    if (month) params.set('month', month);
    return this.apiService.post<any>(`rooms/${roomId}/export-link?${params.toString()}`, {}).pipe(
      map((res) => ({
        ...res,
        downloadUrl: res?.data?.path ? this.apiService.getFullUrl(res.data.path) : undefined
      })),
      catchError(this.handleError(`Failed to prepare ${format.toUpperCase()} download.`))
    );
  }

  getDashboardAnalytics(
    roomId: number,
    range: DashboardRange = '6m',
    summaryOnly: boolean = false
  ): Observable<{ success: boolean; data?: DashboardAnalytics; message?: string }> {
    return this.apiService.get<{ success: boolean; data?: DashboardAnalytics; message?: string }>(
      `analytics/dashboard?roomId=${roomId}&range=${range}&summaryOnly=${summaryOnly}`
    );
  }

  parseExpenseWithAi(
    payload: ParseExpenseAiRequest
  ): Observable<{ success: boolean; data?: ParsedExpenseAiResponse; message?: string }> {
    return this.apiService.post<{ success: boolean; data?: ParsedExpenseAiResponse; message?: string }>(
      `ai/parse-expense`,
      payload
    ).pipe(
      catchError(this.handleError('Could not parse expense text.'))
    );
  }

  getAiInsights(
    roomId: number,
    range: DashboardRange = '6m',
    refresh: boolean = false
  ): Observable<{ success: boolean; data?: AiInsight; message?: string }> {
    return this.apiService.get<{ success: boolean; data?: AiInsight; message?: string }>(
      `ai/insights?roomId=${roomId}&range=${range}&refresh=${refresh}`
    ).pipe(
      catchError(this.handleError('Could not load AI insights.'))
    );
  }
}

export { MonthlyExpensesTrendResponse };