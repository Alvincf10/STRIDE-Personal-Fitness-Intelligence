"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Panel,
  Select,
} from "@/components/shared/ui";
import { apiGet, apiSend } from "@/lib/client/api";
import { SUGGESTED_QUESTIONS } from "@/modules/ai/intent";

type EvidenceSnapshot = {
  id: string;
  label: string;
  value: number | string | null;
  unit?: string;
  source: string;
  detail?: string;
  observedAt?: string;
};

type Message = {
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

type Conversation = {
  id: string;
  title: string;
  status: string;
  messageCount: number;
  lastMessageAt: string | null;
};

type ContextSummary = {
  contextVersion: string;
  dateRange: { start: string; end: string; label: string };
  intent: string;
  dataSufficiency: string;
  sources: string[];
  limitations: string[];
  evidenceCount: number;
};

type CoachRecommendation = {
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

type CoachConflict = {
  hasConflict: boolean;
  severity: "none" | "info" | "warning";
  message: string;
  coach: CoachRecommendation;
  aiHints: string[];
};

type ChatResponse = {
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

type Goal = {
  _id: string;
  title: string;
  status: string;
  targetDate?: string | null;
};

type Proposal = {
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

function formatValue(evidence: EvidenceSnapshot) {
  if (evidence.value == null) return "—";
  const value =
    typeof evidence.value === "number"
      ? evidence.value.toLocaleString("id-ID", { maximumFractionDigits: 2 })
      : evidence.value;
  return `${value}${evidence.unit ? ` ${evidence.unit}` : ""}`;
}

function sufficiencyTone(value: string) {
  if (value === "sufficient") return "accent" as const;
  if (value === "limited") return "warning" as const;
  return "neutral" as const;
}

const UI_LABELS: Record<string, string> = {
  sufficient: "cukup",
  limited: "terbatas",
  insufficient: "belum cukup",
  approved: "disetujui",
  rejected: "ditolak",
  expired: "kedaluwarsa",
  draft: "draf",
  pending_approval: "menunggu persetujuan",
  proposed: "diusulkan",
};

function uiLabel(value: string) {
  return UI_LABELS[value] ?? value.replaceAll("_", " ");
}

export default function AICoachPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [context, setContext] = useState<ContextSummary | null>(null);
  const [coachRecommendation, setCoachRecommendation] =
    useState<CoachRecommendation | null>(null);
  const [coachConflict, setCoachConflict] = useState<CoachConflict | null>(null);

  const [goals, setGoals] = useState<Goal[]>([]);
  const [goalId, setGoalId] = useState("");
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [proposalBusy, setProposalBusy] = useState(false);
  const [proposalNotice, setProposalNotice] = useState<string | null>(null);

  async function loadConversations() {
    const list = await apiGet<Conversation[]>("/api/v1/ai/conversations");
    setConversations(list);
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [list, proposalList, goalList] = await Promise.all([
          apiGet<Conversation[]>("/api/v1/ai/conversations"),
          apiGet<Proposal[]>("/api/v1/ai/plan/proposals"),
          apiGet<Goal[]>("/api/v1/goals").catch(() => [] as Goal[]),
        ]);
        if (cancelled) return;
        setConversations(list);
        setProposals(proposalList);
        const active = goalList.filter(
          (goal) => goal.status === "active" && goal.targetDate
        );
        setGoals(active);
        if (active[0]) setGoalId(active[0]._id);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Gagal memuat AI Coach");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function openConversation(id: string) {
    setActiveId(id);
    setHistoryLoading(true);
    setError(null);
    setNotice(null);
    try {
      const result = await apiGet<{
        conversation: Conversation;
        messages: Message[];
      }>(`/api/v1/ai/conversations/${id}`);
      setMessages(result.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat percakapan");
    } finally {
      setHistoryLoading(false);
    }
  }

  function startNewChat() {
    setActiveId(null);
    setMessages([]);
    setContext(null);
    setCoachRecommendation(null);
    setCoachConflict(null);
    setNotice(null);
    setError(null);
    setInput("");
  }

  async function deleteConversation(id: string) {
    if (!window.confirm("Hapus percakapan ini?")) return;
    try {
      await apiSend(`/api/v1/ai/conversations/${id}`, "DELETE");
      setConversations((prev) => prev.filter((conversation) => conversation.id !== id));
      if (activeId === id) startNewChat();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat menghapus percakapan");
    }
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || sending) return;
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const response = await apiSend<ChatResponse>("/api/v1/ai/chat", "POST", {
        message,
        conversationId: activeId ?? undefined,
      });
      setActiveId(response.conversation.id);
      setMessages((prev) => [...prev, response.userMessage, response.message]);
      setContext(response.context);
      setCoachRecommendation(response.coachRecommendation ?? null);
      setCoachConflict(response.coachConflict ?? null);
      if (response.notice) setNotice(response.notice);
      else if (!response.aiAvailable) {
        setNotice(
          "AI belum dikonfigurasi atau tidak tersedia. Ringkasan deterministik STRIDE ditampilkan."
        );
      }
      setInput("");
      await loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat mengirim pesan");
    } finally {
      setSending(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void send(input);
  }

  async function generateProposal() {
    if (!goalId || proposalBusy) return;
    setProposalBusy(true);
    setProposalNotice(null);
    try {
      const proposal = await apiSend<Proposal>("/api/v1/ai/plan/proposals", "POST", {
        goalId,
      });
      setProposals((prev) => [proposal, ...prev]);
      setProposalNotice(
        proposal.changes.length
          ? `Usulan siap dengan ${proposal.changes.length} perubahan. Tinjau dan setujui sebelum diterapkan.`
          : "Rencana sudah sesuai dengan kondisi saat ini. Tidak ada perubahan yang diusulkan."
      );
    } catch (err) {
      setProposalNotice(
        err instanceof Error ? err.message : "Tidak dapat membuat usulan"
      );
    } finally {
      setProposalBusy(false);
    }
  }

  async function decide(proposal: Proposal, decision: "approve" | "reject") {
    try {
      const updated = await apiSend<Proposal>(
        `/api/v1/ai/plan/proposals/${proposal.id}/${decision}`,
        "POST"
      );
      setProposals((prev) =>
        prev.map((item) => (item.id === proposal.id ? updated : item))
      );
    } catch (err) {
      setProposalNotice(
        err instanceof Error ? err.message : "Tidak dapat memperbarui usulan"
      );
    }
  }

  const suggested = SUGGESTED_QUESTIONS.id;

  return (
    <div>
      <PageHeader
        eyebrow="AI Coach"
        title="Tanyakan data lari Anda"
        description="Analisis percakapan berdasarkan data STRIDE Anda. AI menafsirkan; STRIDE tetap menghitung angkanya."
        actions={
          <Button variant="ghost" onClick={startNewChat}>
            Percakapan baru
          </Button>
        }
      />
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} /> : null}

      <div className="grid gap-4 md:grid-cols-[240px_1fr]">
        <Panel className="h-fit">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Percakapan</h2>
            <Badge>{conversations.length}</Badge>
          </div>
          {conversations.length === 0 ? (
            <p className="mt-3 text-xs text-[var(--muted)]">
              Belum ada percakapan. Mulai dengan pertanyaan yang disarankan.
            </p>
          ) : (
            <ul className="mt-3 space-y-1">
              {conversations.map((conversation) => (
                <li key={conversation.id} className="flex items-start gap-1">
                  <button
                    type="button"
                    onClick={() => void openConversation(conversation.id)}
                    className={`min-h-10 flex-1 rounded-[0.75rem] px-2.5 py-2 text-left text-xs font-medium transition ${
                      activeId === conversation.id
                        ? "bg-[var(--accent)] text-[#07140F]"
                        : "text-[var(--muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
                    }`}
                  >
                    <span className="line-clamp-2">{conversation.title}</span>
                    <span className="mt-1 block text-[0.65rem] opacity-70">
                      {conversation.messageCount} pesan
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Hapus ${conversation.title}`}
                    className="pressable mt-1 rounded px-1.5 py-1 text-[0.65rem] text-[var(--muted)] hover:text-[var(--danger)]"
                    onClick={() => void deleteConversation(conversation.id)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel hero className="min-h-[320px]">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold">Percakapan dengan Coach</h2>
              {context ? (
                <>
                  <Badge tone={sufficiencyTone(context.dataSufficiency)}>
                    data: {uiLabel(context.dataSufficiency)}
                  </Badge>
                  <Badge>tujuan: {uiLabel(context.intent)}</Badge>
                  <Badge>{context.evidenceCount} data pendukung</Badge>
                  <Badge>konteks v{context.contextVersion}</Badge>
                </>
              ) : (
                <Badge>Konteks dimuat untuk setiap pertanyaan</Badge>
              )}
            </div>

            {notice ? (
              <p className="mt-3 rounded-[0.75rem] border border-[var(--warning)]/40 px-3 py-2 text-xs text-[var(--warning)]">
                {notice}
              </p>
            ) : null}

            {coachRecommendation ? (
              <div className="mt-3 rounded-[0.9rem] border border-[var(--accent)]/35 bg-[var(--accent)]/8 px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="accent">Coach Deterministik</Badge>
                  <Badge>{coachRecommendation.workoutType}</Badge>
                  {coachRecommendation.safety ? (
                    <Badge tone="warning">keamanan</Badge>
                  ) : null}
                  <span className="text-[0.65rem] text-[var(--muted)]">
                    {coachRecommendation.ruleId}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-[var(--text)]">
                  {coachRecommendation.title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                  {coachRecommendation.description}
                </p>
              </div>
            ) : null}

            {coachConflict?.hasConflict ? (
              <div
                className="mt-3 rounded-[0.9rem] border border-[var(--warning)]/50 px-3 py-2.5"
                role="status"
              >
                <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-[var(--warning)]">
                  Konflik rekomendasi
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text)]">
                  {coachConflict.message}
                </p>
              </div>
            ) : coachConflict && !coachConflict.hasConflict ? (
              <p className="mt-2 text-[0.65rem] text-[var(--muted)]">
                {coachConflict.message}
              </p>
            ) : null}

            {historyLoading ? <LoadingState label="Memuat percakapan…" /> : null}

            {!historyLoading && messages.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="Tanyakan data Anda sendiri"
                  body="STRIDE hanya mengirim data terstruktur yang diperlukan untuk pertanyaan Anda. AI tidak pernah menghitung ulang metrik dan tidak dapat mengubah rencana Anda."
                />
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {suggested.map((item) => (
                    <button
                      key={item.question}
                      type="button"
                      onClick={() => void send(item.question)}
                      disabled={sending}
                      className="pressable rounded-[0.9rem] border border-[var(--border)] bg-[var(--surface-raised)]/40 px-3 py-2 text-left text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]/40 disabled:opacity-50"
                    >
                      {item.question}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="mt-4 space-y-3">
              {messages.map((message) => (
                <article
                  key={message.id}
                  className={`rounded-[1rem] border px-3 py-3 ${
                    message.role === "assistant"
                      ? "border-[var(--border)] bg-[var(--surface)]/60"
                      : "ml-4 border-[var(--accent)]/30 bg-[var(--accent)]/10 sm:ml-10"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={message.role === "assistant" ? "accent" : "neutral"}>
                      {message.role === "assistant" ? "STRIDE AI" : "Anda"}
                    </Badge>
                    {message.fallback ? <Badge tone="warning">deterministik</Badge> : null}
                    {message.model ? (
                      <span className="text-[0.65rem] text-[var(--muted)]">
                        {message.model}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text)]">
                    {message.content}
                  </p>
                  {message.limitations.length ? (
                    <div className="mt-2 rounded-[0.75rem] border border-[var(--warning)]/30 px-2.5 py-2">
                      <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-[var(--warning)]">
                        Keterbatasan
                      </p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-[var(--muted)]">
                        {message.limitations.map((limitation) => (
                          <li key={limitation}>{limitation}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {message.evidence.length ? (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs font-semibold text-[var(--accent)]">
                        Data pendukung ({message.evidence.length})
                      </summary>
                      <ul className="mt-2 space-y-1">
                        {message.evidence.map((evidence) => (
                          <li
                            key={evidence.id}
                            className="flex flex-wrap justify-between gap-2 rounded-[0.6rem] border border-[var(--border)]/70 px-2.5 py-1.5 text-xs"
                          >
                            <span className="text-[var(--muted)]">{evidence.label}</span>
                            <span className="metric-figure font-semibold">
                              {formatValue(evidence)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </article>
              ))}
              {sending ? (
                <div className="flex items-center gap-2 rounded-[1rem] border border-[var(--border)] px-3 py-3">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--accent)]" />
                  <p className="text-xs text-[var(--muted)]">
                    Membaca konteks STRIDE dan bertanya kepada DeepSeek…
                  </p>
                </div>
              ) : null}
            </div>

            <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={onSubmit}>
              <input
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="Tanya tentang pace, pemulihan, kesiapan lomba…"
                maxLength={2000}
                aria-label="Pertanyaan"
                className="min-h-11 w-full rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-raised)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--muted)]"
              />
              <Button type="submit" disabled={sending || !input.trim()}>
                {sending ? "Berpikir…" : "Tanya"}
              </Button>
            </form>
            {context?.limitations.length ? (
              <details className="mt-3">
                <summary className="cursor-pointer text-xs font-semibold text-[var(--warning)]">
                  Keterbatasan konteks
                </summary>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-[var(--muted)]">
                  {context.limitations.map((limitation) => (
                    <li key={limitation}>{limitation}</li>
                  ))}
                </ul>
              </details>
            ) : null}
          </Panel>

          <Panel>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold">Usulan penyesuaian rencana</h2>
              <Badge tone="warning">perlu persetujuan</Badge>
            </div>
            <p className="mt-1 text-sm text-[var(--muted)]">
              STRIDE memeriksa pemulihan dan beban, mengusulkan perubahan terbatas, dan tidak pernah
              mengubah rencana Anda tanpa persetujuan.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Select
                value={goalId}
                onChange={(event) => setGoalId(event.target.value)}
                aria-label="Target"
              >
                {goals.length === 0 ? (
                  <option value="">Tidak ada target aktif dengan tanggal lomba</option>
                ) : (
                  goals.map((goal) => (
                    <option key={goal._id} value={goal._id}>
                      {goal.title}
                    </option>
                  ))
                )}
              </Select>
              <Button
                onClick={() => void generateProposal()}
                disabled={!goalId || proposalBusy}
              >
                {proposalBusy ? "Memeriksa…" : "Usulkan penyesuaian"}
              </Button>
            </div>
            {proposalNotice ? (
              <p className="mt-3 text-xs text-[var(--accent)]" role="status">
                {proposalNotice}
              </p>
            ) : null}
            {proposals.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--muted)]">
                Belum ada usulan.
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {proposals.slice(0, 8).map((proposal) => (
                  <li
                    key={proposal.id}
                    className="rounded-[1rem] border border-[var(--border)] px-3 py-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        tone={
                          proposal.status === "approved"
                            ? "accent"
                            : proposal.status === "rejected" ||
                                proposal.status === "expired"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {uiLabel(
                          proposal.status === "proposed"
                            ? "pending_approval"
                            : proposal.status
                        )}
                      </Badge>
                      <span className="text-sm font-semibold">
                        {proposal.goalTitle}
                      </span>
                      <span className="ml-auto text-[0.65rem] text-[var(--muted)]">
                        {proposal.model}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-medium">{proposal.summary}</p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                      {proposal.rationale}
                    </p>
                    {proposal.changes.length ? (
                      <ul className="mt-2 space-y-1 text-xs">
                        {proposal.changes.slice(0, 8).map((change, index) => (
                          <li
                            key={`${change.date}-${change.field}-${index}`}
                            className="flex flex-wrap justify-between gap-2 rounded-[0.6rem] border border-[var(--border)]/70 px-2 py-1"
                          >
                            <span>
                              {change.date ?? "minggu"} · {change.field}
                            </span>
                            <span className="metric-figure">
                              {change.from ?? "—"} → {change.to ?? "—"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-1">
                      {proposal.safetyChecks.map((check) => (
                        <Badge
                          key={check.id}
                          tone={
                            check.status === "fail"
                              ? "danger"
                              : check.status === "warn"
                                ? "warning"
                                : "accent"
                          }
                        >
                          {check.label}
                        </Badge>
                      ))}
                    </div>
                    {proposal.validationErrors?.length ? (
                      <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-[var(--warning)]">
                        {proposal.validationErrors.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    ) : null}
                    {proposal.status === "proposed" ||
                    proposal.status === "pending_approval" ? (
                      <div className="mt-3 flex gap-2">
                        <Button
                          onClick={() => void decide(proposal, "approve")}
                        >
                          Setujui
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => void decide(proposal, "reject")}
                        >
                          Tolak
                        </Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
