"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  Badge,
  Button,
  ErrorState,
  Input,
  LoadingState,
  Panel,
  Select,
} from "@/components/shared/ui";
import { apiGet, apiSend } from "@/lib/client/api";
import {
  validateZones,
  type HrZoneBoundary,
} from "@/modules/settings/hr-zone-validation";

type HrZoneMethod = "custom" | "max_hr" | "heart_rate_reserve";

type HrZoneConfig = {
  method: HrZoneMethod;
  maxHeartRateBpm?: number;
  restingHeartRateBpm?: number;
  zones: HrZoneBoundary[];
};

export function HrZonesEditor() {
  const [draft, setDraft] = useState<HrZoneConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiGet<HrZoneConfig>("/api/v1/settings/hr-zones");
      setDraft({
        method: data.method,
        maxHeartRateBpm: data.maxHeartRateBpm,
        restingHeartRateBpm: data.restingHeartRateBpm,
        zones: [...data.zones]
          .sort((a, b) => a.zone - b.zone)
          .map((z) => ({
            zone: z.zone,
            minBpm: z.minBpm,
            maxBpm: z.maxBpm,
            label: z.label,
          })),
      });
    } catch (err) {
      setDraft(null);
      setLoadError(
        err instanceof Error ? err.message : "Failed to load HR zones"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function updateZone(
    zoneNumber: number,
    patch: Partial<Pick<HrZoneBoundary, "label" | "minBpm" | "maxBpm">>
  ) {
    if (!draft) return;
    setSuccess(null);
    setFormError(null);
    setDraft({
      ...draft,
      zones: draft.zones.map((z) =>
        z.zone === zoneNumber ? { ...z, ...patch } : z
      ),
    });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || saving) return;
    setSuccess(null);
    setFormError(null);

    const clientError = validateZones(draft.zones);
    if (clientError) {
      setFormError(clientError);
      return;
    }
    if (
      draft.method === "max_hr" &&
      (draft.maxHeartRateBpm == null || draft.maxHeartRateBpm <= 0)
    ) {
      setFormError("Max HR method needs a positive max heart rate (BPM).");
      return;
    }
    if (
      draft.method === "heart_rate_reserve" &&
      (draft.maxHeartRateBpm == null ||
        draft.maxHeartRateBpm <= 0 ||
        draft.restingHeartRateBpm == null ||
        draft.restingHeartRateBpm <= 0)
    ) {
      setFormError(
        "Heart-rate reserve method needs positive max and resting HR (BPM)."
      );
      return;
    }

    setSaving(true);
    try {
      const payload: HrZoneConfig = {
        method: draft.method,
        zones: draft.zones.map((z) => ({
          zone: z.zone,
          minBpm: z.minBpm,
          maxBpm: z.maxBpm,
          label: z.label.trim(),
        })),
      };
      if (draft.maxHeartRateBpm != null && draft.maxHeartRateBpm > 0) {
        payload.maxHeartRateBpm = draft.maxHeartRateBpm;
      }
      if (draft.restingHeartRateBpm != null && draft.restingHeartRateBpm > 0) {
        payload.restingHeartRateBpm = draft.restingHeartRateBpm;
      }
      const saved = await apiSend<HrZoneConfig>(
        "/api/v1/settings/hr-zones",
        "PUT",
        payload
      );
      setDraft({
        method: saved.method,
        maxHeartRateBpm: saved.maxHeartRateBpm,
        restingHeartRateBpm: saved.restingHeartRateBpm,
        zones: [...saved.zones].sort((a, b) => a.zone - b.zone),
      });
      setSuccess(
        "HR zones saved. STRIDE will refresh load and zone metrics on next read."
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Couldn’t save HR zones.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold">HR zones</h2>
        <Badge>BPM</Badge>
      </div>
      <p className="text-sm text-[var(--muted)]">
        Used by training load, zone distribution, Coach, and Training Decision.
        Bounds stay as you set them — STRIDE does not invent zones from age or
        max HR.
      </p>

      {loading ? <LoadingState label="Loading HR zones…" /> : null}
      {loadError ? (
        <div className="mt-3 space-y-2">
          <ErrorState message={loadError} />
          <Button type="button" variant="ghost" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      ) : null}

      {draft && !loading ? (
        <form className="mt-4 space-y-4" onSubmit={save}>
          <label className="block space-y-1 text-sm">
            <span className="text-[var(--muted)]">Method</span>
            <Select
              value={draft.method}
              disabled={saving}
              onChange={(e) => {
                setSuccess(null);
                setFormError(null);
                setDraft({
                  ...draft,
                  method: e.target.value as HrZoneMethod,
                });
              }}
            >
              <option value="custom">Custom bounds</option>
              <option value="max_hr">Max HR reference</option>
              <option value="heart_rate_reserve">Heart-rate reserve</option>
            </Select>
          </label>

          {draft.method !== "custom" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm">
                <span className="text-[var(--muted)]">Max HR (BPM)</span>
                <Input
                  type="number"
                  min={1}
                  step={1}
                  disabled={saving}
                  value={draft.maxHeartRateBpm ?? ""}
                  onChange={(e) => {
                    setSuccess(null);
                    setFormError(null);
                    setDraft({
                      ...draft,
                      maxHeartRateBpm: e.target.value
                        ? Number(e.target.value)
                        : undefined,
                    });
                  }}
                />
              </label>
              {draft.method === "heart_rate_reserve" ? (
                <label className="block space-y-1 text-sm">
                  <span className="text-[var(--muted)]">Resting HR (BPM)</span>
                  <Input
                    type="number"
                    min={1}
                    step={1}
                    disabled={saving}
                    value={draft.restingHeartRateBpm ?? ""}
                    onChange={(e) => {
                      setSuccess(null);
                      setFormError(null);
                      setDraft({
                        ...draft,
                        restingHeartRateBpm: e.target.value
                          ? Number(e.target.value)
                          : undefined,
                      });
                    }}
                  />
                </label>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-3">
            {draft.zones.map((z) => (
              <div
                key={z.zone}
                className="rounded-[1rem] border border-[var(--border)] px-3 py-3"
              >
                <p className="section-label">Zone {z.zone}</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <label className="block space-y-1 text-sm sm:col-span-1">
                    <span className="text-[var(--muted)]">Label</span>
                    <Input
                      disabled={saving}
                      value={z.label}
                      onChange={(e) =>
                        updateZone(z.zone, { label: e.target.value })
                      }
                    />
                  </label>
                  <label className="block space-y-1 text-sm">
                    <span className="text-[var(--muted)]">Min BPM</span>
                    <Input
                      type="number"
                      min={1}
                      step={1}
                      disabled={saving}
                      value={Number.isFinite(z.minBpm) ? z.minBpm : ""}
                      onChange={(e) =>
                        updateZone(z.zone, {
                          minBpm: e.target.value
                            ? Number(e.target.value)
                            : Number.NaN,
                        })
                      }
                    />
                  </label>
                  <label className="block space-y-1 text-sm">
                    <span className="text-[var(--muted)]">Max BPM</span>
                    <Input
                      type="number"
                      min={1}
                      step={1}
                      disabled={saving}
                      value={Number.isFinite(z.maxBpm) ? z.maxBpm : ""}
                      onChange={(e) =>
                        updateZone(z.zone, {
                          maxBpm: e.target.value
                            ? Number(e.target.value)
                            : Number.NaN,
                        })
                      }
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>

          {formError ? (
            <p className="text-sm text-[var(--danger)]" role="alert">
              {formError}
            </p>
          ) : null}
          {success ? (
            <p className="text-sm font-medium text-[var(--accent)]" role="status">
              {success}
            </p>
          ) : null}

          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save HR zones"}
          </Button>
        </form>
      ) : null}
    </Panel>
  );
}
