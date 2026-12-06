import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";
import { getUser } from "@/lib/auth";
import { unitsToCredits } from "@/lib/config";
import LogoutButton from "./components/LogoutButton";
import Logo from "./components/Logo";

export const metadata = {
  title: "Pixel Game Wall: own pixels, AI builds your game",
  description: "A wall of one million pixels. Claim a plot for 1 € per pixel, describe a game, AI builds it, and everyone can play it.",
  openGraph: {
    title: "Pixel Game Wall",
    description: "Claim pixels for 1 € each. Describe a game, AI builds it, everyone plays it.",
    type: "website",
  },
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await getUser();
  return (
    <html lang="en">
      <body>
        <header className="top">
          <Link href="/" className="brand" aria-label="Pixel Game Wall home"><Logo /></Link>
          <Link href="/games">All games</Link>
          <span className="spacer" />
          {user ? (
            <>
              <Link href="/credits" className="balance">{unitsToCredits(user.balance_units)} credits</Link>
              <Link href="/me">My plots</Link>
              {user.is_admin && <Link href="/admin">Admin</Link>}
              <LogoutButton />
            </>
          ) : (
            <>
              <Link href="/login">Sign in</Link>
              <Link href="/#wall" className="btn btn-sm">Claim pixels</Link>
            </>
          )}
        </header>
        {children}
      </body>
    </html>
  );
}
