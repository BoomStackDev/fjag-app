import Link from "next/link";
import { LoginForm } from "./login-form";

import { Suspense } from "react";

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <Suspense>
      <Login {...props} />
    </Suspense>
  );
}

async function Login({ searchParams }: PageProps<"/login">) {
  const { inactive, link } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center bg-forest p-6">
      <div className="w-full max-w-sm rounded-2xl bg-paper p-8 shadow-xl">
        <div className="mb-6 text-center">
          <div className="font-serif text-2xl font-bold leading-tight text-forest">
            Foreclosure Justice
            <br />
            Advocacy Group
          </div>
          <div className="mt-1 text-sm text-muted">Case hub sign-in</div>
        </div>
        {inactive && (
          <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            This account has been turned off. Ask Patrick to turn it back on.
          </p>
        )}
        {link && (
          <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            That link has expired or was already used. Sign in, or ask for a new one.
          </p>
        )}
        <LoginForm />
        <Link href="/forgot-password" className="mt-4 block text-center text-sm text-muted underline">
          Forgot your password?
        </Link>
      </div>
    </main>
  );
}
