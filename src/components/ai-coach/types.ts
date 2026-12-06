export type EvidenceSnapshot = {
  id: string;
  label: string;
  value: number | string | null;
  unit?: string;
  source: string;
  detail?: string;
  observedAt?: string;
};

export type Message = {
  id: string;
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  evidenceIds: string[];
  evidence: EvidenceSnapshot[];
  limitations: string[];
  fallback: boolean;
  createdAt: string | null;
  model?: string | null;
};

export type Conversation = {
  id: string;
  title: string;
  status: string;
  messageCount: number;
  lastMessageAt: string | null;
};

export type ContextSummary = {
  contextVersion: string;
  dateRange: { start: string; end: string; label: string };
  intent: string;
  dataSufficiency: string;
  sources: string[];
  limitations: string[];
  evidenceCount: number;
};

export type CoachRecommendation = {
  ruleId: string;
  ruleVersion: string;
  priority: number;
  safety: boolean;
  workoutType: string;
  title: string;
  description: string;
  suggestedZone?: string;
  confidence: string;
  dataSufficiency: string;
};

export type CoachConflict = {
  hasConflict: boolean;
  severity: "none" | "info" | "warning";
  message: string;
  coach: CoachRecommendation;
  aiHints: string[];
};

export type ChatResponse = {
  conversation: Conversation;
  userMessage: Message;
  message: Message;
  fallback: boolean;
  aiAvailable: boolean;
  notice: string | null;
  validationErrors: string[];
  intent: string;
  context: ContextSummary;
  contextEvidence: EvidenceSnapshot[];
  coachRecommendation?: CoachRecommendation | null;
  coachConflict?: CoachConflict | null;
};

export type Goal = {
  _id: string;
  title: string;
  status: string;
  targetDate?: string | null;
};

export type Proposal = {
  id: string;
  goalId: string;
  goalTitle: string;
  status:
    | "draft"
    | "pending_approval"
    | "proposed"
    | "approved"
    | "rejected"
    | "expired";
  summary: string;
  rationale: string;
  changes: Array<{
    date?: string;
    field: string;
    from?: string;
    to?: string;
    reason: string;
  }>;
  safetyChecks: Array<{
    id: string;
    label: string;
    status: "pass" | "warn" | "fail";
    detail?: string;
  }>;
  validationErrors?: string[];
  model: string;
  createdAt: string | null;
};
