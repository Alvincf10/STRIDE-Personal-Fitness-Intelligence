"use client";

import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Button, Input, Panel } from "@/components/shared/ui";

export function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const [username, setUsername] = useState("owner");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json?.error?.message ?? "Gagal masuk.");
        return;
      }
      router.replace(search.get("next") || "/home");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Panel hero className="w-full max-w-md">
      <BrandLogo className="h-10 w-auto" />
      <h1 className="mt-5 text-3xl font-extrabold tracking-tight">
        Selamat datang kembali
      </h1>
      <p className="mt-2 text-sm text-[var(--muted)]">
        Akses khusus pemilik. Masuk ke pendamping kebugaran pribadi Anda.
      </p>
      <form className="mt-6 space-y-4" onSubmit={onSubmit}>
        <label className="block space-y-1 text-sm">
          <span className="text-[var(--muted)]">Nama pengguna</span>
          <Input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-[var(--muted)]">Kata sandi</span>
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error ? (
          <p className="text-sm text-[var(--danger)]" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Sedang masuk…" : "Masuk ke dasbor"}
        </Button>
      </form>
    </Panel>
  );
}
