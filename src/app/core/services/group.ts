import { Injectable, signal, computed } from '@angular/core';
import { ApiService } from './api.service';
import { Observable, Subject } from 'rxjs';
import { tap } from 'rxjs/operators';
import { AuthService } from './auth-service';
import { Group } from '../models/group.model'; 

export interface InviteMemberPayload {
  name: string;
  email: string;
}

export interface CreateRoomPayload {
  name: string;
  members: InviteMemberPayload[];
}

export interface AddMemberPayload {
  roomId: number;
  name: string;
  email: string;
}

interface GroupState {
  groups: Group[];
  isLoading: boolean;
  error: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class GroupService {

  // ✅ Modern Signal State
  private state = signal<GroupState>({
    groups: [],
    isLoading: false,
    error: null
  });

  // ✅ Public computed signals for components to consume
  public groups = computed(() => this.state().groups);
  public isLoading = computed(() => this.state().isLoading);
  public error = computed(() => this.state().error);

  constructor(
    private apiService: ApiService,
    private authService: AuthService
  ) {
    this.authService.logout$.subscribe(() => {
      this.clearState();
    });
  }

  // ================================
  // STATE MANAGEMENT
  // ================================

  public clearState(): void {
    this.state.set({
      groups: [],
      isLoading: false,
      error: null
    });
  }

  // Global Refresh Stream (Backward Compatibility during migration)
  private refreshSubject = new Subject<void>();
  public refresh$ = this.refreshSubject.asObservable();

  public loadGroups(): void {
    this.state.update(s => ({ ...s, isLoading: true, error: null }));
    this.refreshGroups(true).subscribe();
  }

  public refreshGroups(updateLoading = false): Observable<any> {
    if (updateLoading) {
      this.state.update(s => ({ ...s, isLoading: true, error: null }));
    }

    return this.apiService.get<any>(`rooms`).pipe(
      tap({
        next: (res: any) => {
          const data = Array.isArray(res) ? res : res?.data;
          const success = Array.isArray(res) ? true : res?.success;
          if (success) {
            this.state.update(s => ({ ...s, groups: data || [], isLoading: false, error: null }));
          } else if (updateLoading) {
            this.state.update(s => ({ ...s, isLoading: false, error: 'Failed to load groups' }));
          }
        },
        error: (err) => {
          if (updateLoading) {
            this.state.update(s => ({ ...s, isLoading: false, error: err?.message || 'Error loading groups' }));
          }
        }
      })
    );
  }

  // ✅ Trigger a reload of state and notify listeners
  public triggerRefresh(): void {
    this.refreshSubject.next();
    this.loadGroups();
  }

  // ================================
  // API METHODS
  // ================================

  getGroups(): Observable<any> {
    return this.apiService.get<any>(`rooms`);
  }

  getGroupById(id: number, month?: string): Observable<any> {
    const endpoint = month ? `rooms/${id}/ledger?month=${encodeURIComponent(month)}` : `rooms/${id}/ledger`;
    return this.apiService.get<any>(endpoint);
  }

  createGroup(payload: CreateRoomPayload): Observable<any> {
    return this.apiService.post<any>(`rooms`, payload).pipe(
      tap(() => this.triggerRefresh())
    );
  }

  updateGroup(id: number, group: Partial<Group>): Observable<any> {
    return this.apiService.put<any>(`rooms/${id}`, { name: group.name }).pipe(
      tap(() => this.triggerRefresh())
    );
  }

  leaveGroup(roomId: number): Observable<any> {
    return this.apiService.post<any>(`rooms/${roomId}/leave`, {}).pipe(
      tap(() => this.triggerRefresh())
    );
  }

  addMember(payload: AddMemberPayload): Observable<any> {
    return this.apiService.post<any>(`rooms/${payload.roomId}/members`, payload).pipe(
      tap(() => this.triggerRefresh())
    );
  }

  removeMember(roomId: number, memberId: number): Observable<any> {
    return this.apiService.delete<any>(`rooms/${roomId}/members/${memberId}`).pipe(
      tap(() => this.triggerRefresh())
    );
  }

  deleteGroup(roomId: number): Observable<any> {
    return this.apiService.delete<any>(`rooms/${roomId}`).pipe(
      tap(() => this.triggerRefresh())
    );
  }

  getInvitationDetails(token: string): Observable<any> {
    return this.apiService.get<any>(`invitations/${encodeURIComponent(token)}`);
  }

  acceptInvitation(token: string): Observable<any> {
    return this.apiService.post<any>(`invitations/accept`, { token }).pipe(
      tap(() => this.triggerRefresh())
    );
  }

  getPendingInvitations(): Observable<any> {
    return this.apiService.get<any>(`invitations/pending`);
  }

  getRoomInvitations(roomId: number): Observable<any> {
    return this.apiService.get<any>(`rooms/${roomId}/invitations`);
  }

  resendInvitation(invitationId: number): Observable<any> {
    return this.apiService.post<any>(`invitations/${invitationId}/resend`, {});
  }

  revokeInvitation(invitationId: number): Observable<any> {
    return this.apiService.delete<any>(`invitations/${invitationId}`).pipe(
      tap(() => this.triggerRefresh())
    );
  }
}