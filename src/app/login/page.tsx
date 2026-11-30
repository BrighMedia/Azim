import { redirect } from "next/navigation";
import { authDisabled, getSession } from "@/lib/auth";
import LoginForm from "./LoginForm";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const sp = await searchParams;
  if (authDisabled() || (await getSession())) redirect("/");
  return (
    <div className="flex min-h-screen items-center justify-center bg-side p-6">
      <div className="w-full max-w-[400px] rounded-2xl bg-white p-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-brand text-[16px] font-bold text-white">SS</span>
          <div>
            <h1 className="text-[20px] font-bold leading-tight">S.S Tradings</h1>
            <p className="text-[13px] text-muted">Sign in to continue</p>
          </div>
        </div>
        {sp.denied ? (
          <p role="alert" className="mb-4 rounded-xl border border-warn-line bg-warn-bg px-4 py-3 text-[13px] text-warn-ink">
            That login is correct, but it has not been given access to this system. Ask the owner to approve it, or sign in with another account.
          </p>
        ) : null}
        <LoginForm />
      </div>
    </div>
  );
}
