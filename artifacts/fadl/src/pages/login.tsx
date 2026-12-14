import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Loader2 } from "lucide-react";
import { useLoginAccount } from "@workspace/api-client-react";
import { Wordmark } from "@/components/brand";
import { DemoButtons } from "@/pages/landing";
import { useRefreshSession, errMsg } from "@/lib/fadl";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const login = useLoginAccount();
  const refresh = useRefreshSession();
  const [, nav] = useLocation();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    login.mutate({ data: { email, password } }, {
      onSuccess: async (u) => { await refresh(); nav(u.role === "receiver" ? "/find" : "/tonight"); },
    });
  };

  return (
    <div className="mx-auto min-h-[100dvh] max-w-md px-5 py-8">
      <div className="flex items-center justify-between gap-2">
        <Wordmark />
        <Link href="/about" className="tap rounded-full px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground">
          About
        </Link>
      </div>
      <h1 className="font-display mt-10 text-4xl font-semibold rise">Assalamu alaikum.</h1>
      <p className="mt-2 text-muted-foreground">Sign in to see tonight's food.</p>
      <form onSubmit={submit} className="mt-8 space-y-4">
        <label className="block"><span className="mb-1.5 block text-sm font-medium">Email</span>
          <input data-testid="input-email" type="email" required autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="block"><span className="mb-1.5 block text-sm font-medium">Password</span>
          <input data-testid="input-password" type="password" required autoComplete="current-password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {login.isError && <p data-testid="text-login-error" className="rounded-xl bg-[hsl(4_60%_94%)] p-3 text-sm text-destructive">{errMsg(login.error)}</p>}
        <button data-testid="button-login" disabled={login.isPending} className="tap btn-navy flex w-full items-center justify-center">
          {login.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : "Sign in"}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-muted-foreground">New here? <Link href="/signup" data-testid="link-signup" className="font-semibold text-foreground underline decoration-[hsl(40_80%_55%)] decoration-2 underline-offset-4">Create an account</Link></p>
      <div className="my-8 flex items-center gap-3 text-xs uppercase tracking-widest text-muted-foreground"><span className="h-px flex-1 bg-border" />or try a demo<span className="h-px flex-1 bg-border" /></div>
      <DemoButtons />
      <footer className="mt-10 border-t border-border pt-6 text-center text-xs text-muted-foreground space-y-2">
        <div className="flex items-center justify-center gap-4 font-medium">
          <Link href="/" className="hover:text-foreground">Home</Link>
          <Link href="/open-tables" className="hover:text-foreground">Open tables</Link>
          <Link href="/about" className="hover:text-foreground">About</Link>
        </div>
        <p>Built for the Ramadan Global Buildathon 2026.</p>
      </footer>
    </div>
  );
}
