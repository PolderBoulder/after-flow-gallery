import Link from "next/link";

export const metadata = { title: "No access", robots: { index: false } };

export default function Forbidden() {
  return (
    <main className="grid min-h-dvh place-items-center px-5 text-center">
      <div>
        <p className="eyebrow">403</p>
        <h1 className="mt-3 display-md">You don’t have access to this area.</h1>
        <p className="mt-3 text-muted">Ask the owner of this site to give your account the right role.</p>
        <div className="mt-8 flex justify-center gap-6 text-sm">
          <Link className="text-accent hover:underline" href="/">Home</Link>
          <Link className="text-muted hover:text-fg" href="/account">Your account</Link>
        </div>
      </div>
    </main>
  );
}
