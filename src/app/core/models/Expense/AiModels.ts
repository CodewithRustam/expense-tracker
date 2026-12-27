import { DashboardRange } from './DashboardAnalytics';

export interface AiRoomHint {
  roomId: number;
  name: string;
}

export interface AiMemberHint {
  memberId: number;
  name: string;
  isCurrentUser: boolean;
}

export interface ParseExpenseAiRequest {
  text: string;
  roomId?: number;
  rooms?: AiRoomHint[];
  members?: AiMemberHint[];
}

export interface AiParsedSplitItem {
  memberId: number;
  memberName: string;
  value?: number | null;
}

export interface ParsedExpenseAiResponse {
  item: string;
  amount: number | null;
  date: string;
  category: string;
  iconName: string;
  roomId?: number | null;
  roomName?: string | null;
  splitType: number;
  participantMemberIds: number[];
  splits: AiParsedSplitItem[];
  confidence: number;
  source: 'ai' | 'local';
  note: string;
}

export interface AiInsight {
  roomId: number;
  roomName: string;
  range: DashboardRange;
  periodLabel: string;
  headline: string;
  summary: string;
  highlights: string[];
  actionTip: string;
  sentiment: 'positive' | 'warning' | 'neutral';
  source: 'ai' | 'local';
  generatedAt: string;
}
