export interface AppNotification {
  id: number;
  title: string;
  body: string;
  sentAt: string;
  receivedAt?: string;
  isRead: boolean;
}