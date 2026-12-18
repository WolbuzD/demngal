"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorText, Logo } from "@/components/ui";
import { config, isDemo } from "@/lib/config";
import { adminBackend } from "@/lib/services/admin";

export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState(isDemo ? config.demoAdminEmail : "");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="screen flex items-center justify-center bg-cream px-4">
      <form
        className="w-full max-w-sm space-y-4 rounded-2xl border border-line bg-white p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setErr("");
          setBusy(true);
          try {
            await adminBackend.signIn(email, password);
            router.replace("/admin");
          } catch {
            setErr("Wrong email or password.");
            setBusy(false);
          }
        }}
      >
        <Logo className="mx-auto h-auto w-40" />
        <h1 className="text-center text-lg font-semibold">Admin sign-in</h1>
        {isDemo && (
          <p className="rounded-lg bg-flag-yellow/40 px-3 py-2 text-[13px]">
            Demo: {config.demoAdminEmail} / <b>{config.demoAdminPassword}</b>
          </p>
        )}
        <input className="field" type="email" autoComplete="username" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="field" type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <ErrorText>{err}</ErrorText>
        <button className="btn btn-primary w-full" disabled={busy}>
          Sign in
        </button>
      </form>
    </div>
  );
}
