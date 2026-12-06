"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import {
  Badge,
  Button,
  ErrorState,
  LoadingState,
  Select,
} from "@/components/shared/ui";
import type {
  ChatResponse,
  CoachConflict,
  CoachRecommendation,
  ContextSummary,
  Conversation,
  EvidenceSnapshot,
  Goal,
  Message,
  Proposal,
} from "@/components/ai-coach/types";
import { apiGet, apiSend } from "@/lib/client/api";
import { useLocale } from "@/lib/i18n";
import { SUGGESTED_QUESTIONS } from "@/modules/ai/intent";
import { cn } from "@/lib/utils/cn";

function formatValue(evidence: EvidenceSnapshot) {
  if (evidence.value == null) return "—";
  const value =
    typeof evidence.value === "number"
      ? evidence.value.toLocaleString("id-ID", { maximumFractionDigits: 2 })
      : evidence.value;
  return `${value}${evidence.unit ? ` ${evidence.unit}` : ""}`;
}

function statusLabel(
  status: string,
  locale: string
): string {
  const id: Record<string, string> = {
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
  const en: Record<string, string> = {
    sufficient: "sufficient",
    limited: "limited",
    insufficient: "insufficient",
    approved: "approved",
    rejected: "rejected",
    expired: "expired",
    draft: "draft",
    pending_approval: "pending approval",
    proposed: "proposed",
  };
  return (locale === "en" ? en : id)[status] ?? status.replaceAll("_", " ");
}

export function AICoachDesk() {
  const { locale, aiCoach: t } = useLocale();
  const suggested = SUGGESTED_QUESTIONS[locale] ?? SUGGESTED_QUESTIONS.id;
  const feedRef = useRef<HTMLDivElement>(null);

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
  const [coachConflict, setCoachConflict] = useState<CoachConflict | null>(
    null
  );
  const [goals, setGoals] = useState<Goal[]>([]);
  const [goalId, setGoalId] = useState("");
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [proposalBusy, setProposalBusy] = useState(false);
  const [proposalNotice, setProposalNotice] = useState<string | null>(null);
  const [pendingOpen, setPendingOpen] = useState(false);
  const [threadsOpen, setThreadsOpen] = useState(false);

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
        if (proposalList.some((p) => p.status === "proposed" || p.status === "pending_approval")) {
          setPendingOpen(true);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t.loadError);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, sending, historyLoading]);

  async function openConversation(id: string) {
    setActiveId(id);
    setHistoryLoading(true);
    setError(null);
    setNotice(null);
    setThreadsOpen(false);
    try {
      const result = await apiGet<{
        conversation: Conversation;
        messages: Message[];
      }>(`/api/v1/ai/conversations/${id}`);
      setMessages(result.messages);
      setContext(null);
      setCoachRecommendation(null);
      setCoachConflict(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.loadChatError);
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
    setThreadsOpen(false);
  }

  async function deleteConversation(id: string) {
    if (!window.confirm(t.deleteConfirm)) return;
    try {
      await apiSend(`/api/v1/ai/conversations/${id}`, "DELETE");
      setConversations((prev) =>
        prev.filter((conversation) => conversation.id !== id)
      );
      if (activeId === id) startNewChat();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.deleteError);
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
      else if (!response.aiAvailable) setNotice(t.aiUnavailable);
      setInput("");
      await loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.sendError);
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
    setPendingOpen(true);
    try {
      const proposal = await apiSend<Proposal>("/api/v1/ai/plan/proposals", "POST", {
        goalId,
      });
      setProposals((prev) => [proposal, ...prev]);
      setProposalNotice(
        proposal.changes.length
          ? `${t.proposeReady} (${proposal.changes.length})`
          : t.proposeNone
      );
    } catch (err) {
      setProposalNotice(
        err instanceof Error ? err.message : t.proposeError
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
        err instanceof Error ? err.message : t.decideError
      );
    }
  }

  const dataPill =
    context?.dataSufficiency === "sufficient"
      ? t.dataSufficient
      : context?.dataSufficiency === "limited"
        ? t.dataLimited
        : context
          ? t.dataInsufficient
          : null;

  return (
    <div className="-mx-4 flex h-[calc(100dvh-7.5rem)] flex-col overflow-hidden sm:-mx-5 md:mx-0 md:h-[calc(100dvh-3rem)] md:max-w-none">
      {loading ? (
        <div className="px-4 pt-2 md:px-0">
          <LoadingState label={t.loadingPage} />
        </div>
      ) : null}
      {error ? (
        <div className="shrink-0 px-4 pt-2 md:px-0">
          <ErrorState message={error} />
        </div>
      ) : null}

      {!loading ? (
        <div className="grid min-h-0 flex-1 md:grid-cols-[15.5rem_minmax(0,1fr)] lg:grid-cols-[16rem_minmax(0,1fr)]">
          {/* Mobile threads backdrop */}
          {threadsOpen ? (
            <button
              type="button"
              className="fixed inset-x-0 bottom-[4.25rem] top-14 z-30 bg-black/45 md:hidden"
              aria-label="Close"
              onClick={() => setThreadsOpen(false)}
            />
          ) : null}

          {/* Thread rail */}
          <aside
            className={cn(
              "z-40 flex min-h-0 flex-col border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_88%,transparent)]",
              "fixed top-14 bottom-[4.25rem] left-0 w-[min(88vw,20rem)] border-r transition-transform duration-[var(--duration-sheet)] ease-[var(--ease-out)] md:static md:inset-auto md:top-auto md:bottom-auto md:w-auto md:translate-x-0 md:border-r",
              threadsOpen ? "translate-x-0" : "-translate-x-[105%] md:translate-x-0"
            )}
            aria-label={t.history}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-3">
              <h2 className="text-[0.78rem] font-bold uppercase tracking-[0.1em] text-[var(--muted)]">
                {t.history}
              </h2>
              <span className="grid h-5 min-w-5 place-items-center rounded-full border border-[var(--border)] bg-[var(--surface-raised)] px-1.5 text-[0.7rem] font-bold">
                {conversations.length}
              </span>
            </div>
            <button
              type="button"
              onClick={startNewChat}
              className="pressable mx-3 mt-3 min-h-10 rounded-[0.85rem] border border-[color-mix(in_srgb,var(--accent)_35%,var(--border))] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] px-3 text-sm font-bold text-[var(--accent)]"
            >
              {t.newChat}
            </button>
            <div className="mt-2 flex-1 overflow-y-auto px-2 pb-4">
              {conversations.length === 0 ? (
                <p className="px-2 pt-3 text-xs text-[var(--muted)]">
                  {t.noHistory}
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {conversations.map((conversation) => (
                    <li
                      key={conversation.id}
                      className={cn(
                        "grid grid-cols-[1fr_auto] items-start gap-0.5 rounded-[0.75rem]",
                        activeId === conversation.id
                          ? "bg-[var(--surface-raised)] shadow-[inset_2px_0_0_var(--accent)]"
                          : "hover:bg-[color-mix(in_srgb,var(--surface-raised)_70%,transparent)]"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => void openConversation(conversation.id)}
                        className="min-h-11 px-2.5 py-2 text-left"
                      >
                        <span className="line-clamp-2 text-[0.8rem] font-semibold leading-snug text-[var(--text)]">
                          {conversation.title}
                        </span>
                        <span className="mt-1 block text-[0.68rem] text-[var(--muted)]">
                          {conversation.messageCount} {t.messagesCount}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`${t.deleteLabel}: ${conversation.title}`}
                        className="pressable m-1 inline-flex min-h-11 min-w-11 items-center justify-center rounded-[0.65rem] text-lg text-[var(--muted)] hover:bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] hover:text-[var(--danger)]"
                        onClick={() => void deleteConversation(conversation.id)}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>

          {/* Chat stage */}
          <section
            className="flex min-h-0 min-w-0 flex-1 flex-col border-[var(--border)] md:border-l"
            aria-label={t.pageTitle}
          >
            <header className="shrink-0 border-b border-[var(--border)] px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 max-w-2xl">
                  <div className="mb-2 flex items-center gap-2 md:hidden">
                    <button
                      type="button"
                      className="pressable inline-flex min-h-9 items-center gap-1.5 rounded-[0.7rem] border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 text-xs font-bold"
                      onClick={() => setThreadsOpen(true)}
                    >
                      {t.historyShort} · {conversations.length}
                    </button>
                  </div>
                  <p className="section-label">{t.eyebrow}</p>
                  <h1 className="mt-1 text-[clamp(1.25rem,2.4vw,1.65rem)] font-extrabold tracking-[-0.03em]">
                    {t.pageTitle}
                  </h1>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">
                    {t.pageDescription}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {dataPill ? (
                    <span className="inline-flex min-h-6 items-center rounded-full border border-[color-mix(in_srgb,var(--accent)_40%,var(--border))] px-2 text-[0.68rem] font-semibold text-[var(--accent)]">
                      {dataPill}
                    </span>
                  ) : null}
                  {context ? (
                    <>
                      <span className="inline-flex min-h-6 items-center rounded-full border border-[var(--border)] px-2 text-[0.68rem] font-semibold text-[var(--muted)]">
                        {t.intentLabel}: {context.intent}
                      </span>
                      <span className="inline-flex min-h-6 items-center rounded-full border border-[var(--border)] px-2 text-[0.68rem] font-semibold text-[var(--muted)]">
                        {context.evidenceCount} {t.evidenceCount}
                      </span>
                      <span className="inline-flex min-h-6 items-center rounded-full border border-[color-mix(in_srgb,var(--warning)_40%,var(--border))] px-2 text-[0.68rem] font-semibold text-[var(--warning)]">
                        {t.contextWindow} {context.dateRange.label}
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
            </header>

            <div
              ref={feedRef}
              className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5"
            >
              {notice ? (
                <p className="mb-3 rounded-[0.75rem] border border-[var(--warning)]/40 px-3 py-2 text-xs text-[var(--warning)]">
                  {notice}
                </p>
              ) : null}

              {coachRecommendation ? (
                <div className="mb-3 rounded-[0.9rem] border border-[var(--accent)]/35 bg-[var(--accent)]/8 px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="accent">{t.coachDeterministic}</Badge>
                    <Badge>{coachRecommendation.workoutType}</Badge>
                    {coachRecommendation.safety ? (
                      <Badge tone="warning">{t.safety}</Badge>
                    ) : null}
                  </div>
                  <p className="mt-1.5 text-sm font-semibold">
                    {coachRecommendation.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                    {coachRecommendation.description}
                  </p>
                </div>
              ) : null}

              {coachConflict?.hasConflict ? (
                <div
                  className="mb-3 rounded-[0.9rem] border border-[var(--warning)]/50 px-3 py-2.5"
                  role="status"
                >
                  <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-[var(--warning)]">
                    {t.conflict}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed">
                    {coachConflict.message}
                  </p>
                </div>
              ) : null}

              {historyLoading ? (
                <LoadingState label={t.loadingChat} />
              ) : null}

              {!historyLoading && messages.length === 0 ? (
                <div className="mx-auto flex max-w-xl flex-col justify-center py-6">
                  <h2 className="text-[1.3rem] font-extrabold tracking-[-0.03em]">
                    {t.emptyTitle}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                    {t.emptyBody}
                  </p>
                  <div className="mt-5 border-t border-[var(--border)]">
                    {suggested.map((item, index) => (
                      <button
                        key={item.question}
                        type="button"
                        disabled={sending}
                        onClick={() => void send(item.question)}
                        className="pressable grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 border-b border-[var(--border)] py-3.5 text-left transition hover:text-[var(--accent)] disabled:opacity-50"
                      >
                        <span className="metric-figure text-xs font-bold text-[var(--muted)]">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="text-[0.95rem] font-semibold tracking-[-0.01em]">
                          {item.question}
                        </span>
                        <span className="font-extrabold text-[var(--accent)] opacity-70">
                          →
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="mx-auto flex max-w-3xl flex-col gap-4">
                {messages.map((message) => (
                  <article
                    key={message.id}
                    className={cn(
                      "max-w-2xl",
                      message.role === "user" && "ml-auto max-w-xl"
                    )}
                  >
                    <p
                      className={cn(
                        "mb-1.5 text-[0.68rem] font-bold uppercase tracking-[0.08em] text-[var(--muted)]",
                        message.role === "user" &&
                          "text-right text-[var(--accent)]"
                      )}
                    >
                      {message.role === "assistant" ? t.strideAi : t.you}
                      {message.fallback ? ` · ${t.fallback}` : ""}
                      {message.model ? ` · ${message.model}` : ""}
                    </p>
                    <div
                      className={cn(
                        "rounded-[1rem] border px-3.5 py-3 text-sm leading-relaxed",
                        message.role === "assistant"
                          ? "border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_70%,transparent)]"
                          : "border-[color-mix(in_srgb,var(--accent)_28%,var(--border))] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]"
                      )}
                    >
                      <p className="whitespace-pre-wrap">{message.content}</p>
                      {message.limitations.length ? (
                        <div className="mt-2 border-t border-[var(--warning)]/25 pt-2">
                          <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-[var(--warning)]">
                            {t.limitations}
                          </p>
                          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-[var(--muted)]">
                            {message.limitations.map((limitation) => (
                              <li key={limitation}>{limitation}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      {message.evidence.length ? (
                        <details className="mt-2 border-t border-[var(--border)] pt-2">
                          <summary className="cursor-pointer text-xs font-bold text-[var(--accent)]">
                            {t.evidence} ({message.evidence.length})
                          </summary>
                          <ul className="mt-2 space-y-1">
                            {message.evidence.map((evidence) => (
                              <li
                                key={evidence.id}
                                className="flex justify-between gap-3 border-b border-dashed border-[var(--border)]/70 py-1.5 text-xs last:border-0"
                              >
                                <span className="text-[var(--muted)]">
                                  {evidence.label}
                                </span>
                                <span className="metric-figure font-bold">
                                  {formatValue(evidence)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </details>
                      ) : null}
                    </div>
                  </article>
                ))}
                {sending ? (
                  <div className="flex items-center gap-2 rounded-[1rem] border border-[var(--border)] px-3 py-3">
                    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--accent)]" />
                    <p className="text-xs text-[var(--muted)]">
                      {t.thinkingDetail}
                    </p>
                  </div>
                ) : null}
              </div>
            </div>

            <footer className="shrink-0 border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] px-4 py-3 sm:px-5">
              <form
                className="flex flex-col gap-2 sm:flex-row sm:items-end"
                onSubmit={onSubmit}
              >
                <textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder={t.askPlaceholder}
                  maxLength={2000}
                  rows={1}
                  aria-label={t.askPlaceholder}
                  className="min-h-12 w-full resize-none rounded-[0.9rem] border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-3 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline focus:outline-2 focus:outline-[color-mix(in_srgb,var(--accent)_45%,transparent)]"
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void send(input);
                    }
                  }}
                />
                <Button
                  type="submit"
                  className="min-h-12 shrink-0 sm:min-w-[5.5rem]"
                  disabled={sending || !input.trim()}
                >
                  {sending ? t.thinking : t.ask}
                </Button>
              </form>
              <p className="mt-2 text-[0.72rem] text-[var(--muted)]">
                {t.composerNote}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[0.9rem] border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface-raised)_50%,transparent)] px-3 py-2.5">
                <span className="text-[0.72rem] font-bold uppercase tracking-[0.06em] text-[var(--warning)]">
                  {t.planStrip}
                </span>
                <Select
                  value={goalId}
                  onChange={(event) => setGoalId(event.target.value)}
                  aria-label="Goal"
                  className="min-h-9 max-w-[14rem] text-sm"
                >
                  {goals.length === 0 ? (
                    <option value="">{t.noGoals}</option>
                  ) : (
                    goals.map((goal) => (
                      <option key={goal._id} value={goal._id}>
                        {goal.title}
                      </option>
                    ))
                  )}
                </Select>
                <Button
                  className="min-h-9"
                  onClick={() => void generateProposal()}
                  disabled={!goalId || proposalBusy}
                >
                  {proposalBusy ? t.proposing : t.propose}
                </Button>
                <Button
                  variant="ghost"
                  className="min-h-9"
                  onClick={() => setPendingOpen((v) => !v)}
                >
                  {pendingOpen ? t.hidePending : t.viewPending}
                  {proposals.length ? ` (${proposals.length})` : ""}
                </Button>
              </div>

              {proposalNotice ? (
                <p className="mt-2 text-xs text-[var(--accent)]" role="status">
                  {proposalNotice}
                </p>
              ) : null}

              {pendingOpen ? (
                <div className="mt-3 max-h-64 overflow-y-auto border-t border-[var(--border)] pt-3">
                  {proposals.length === 0 ? (
                    <p className="text-xs text-[var(--muted)]">{t.noProposals}</p>
                  ) : (
                    <ul className="space-y-2">
                      {proposals.slice(0, 8).map((proposal) => (
                        <li
                          key={proposal.id}
                          className="rounded-[0.9rem] border border-[var(--border)] px-3 py-3"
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
                              {statusLabel(
                                proposal.status === "proposed"
                                  ? "pending_approval"
                                  : proposal.status,
                                locale
                              )}
                            </Badge>
                            <span className="text-sm font-semibold">
                              {proposal.goalTitle}
                            </span>
                            <span className="ml-auto text-[0.65rem] text-[var(--muted)]">
                              {proposal.model}
                            </span>
                          </div>
                          <p className="mt-2 text-sm font-medium">
                            {proposal.summary}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                            {proposal.rationale}
                          </p>
                          {proposal.changes.length ? (
                            <ul className="mt-2 space-y-1 text-xs">
                              {proposal.changes.slice(0, 8).map((change, index) => (
                                <li
                                  key={`${change.date}-${change.field}-${index}`}
                                  className="flex flex-wrap justify-between gap-2 border-b border-dashed border-[var(--border)]/70 py-1"
                                >
                                  <span>
                                    {change.date ?? "week"} · {change.field}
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
                          {proposal.status === "proposed" ||
                          proposal.status === "pending_approval" ? (
                            <div className="mt-3 flex gap-2">
                              <Button
                                onClick={() => void decide(proposal, "approve")}
                              >
                                {t.approve}
                              </Button>
                              <Button
                                variant="ghost"
                                onClick={() => void decide(proposal, "reject")}
                              >
                                {t.reject}
                              </Button>
                            </div>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}

              {context?.limitations.length ? (
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-[var(--warning)]">
                    {t.contextLimitations}
                  </summary>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-[var(--muted)]">
                    {context.limitations.map((limitation) => (
                      <li key={limitation}>{limitation}</li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </footer>
          </section>
        </div>
      ) : null}
    </div>
  );
}
