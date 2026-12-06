import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";
import { getUser } from "@/lib/auth";
import { unitsToCredits } from "@/lib/config";
import LogoutButton from "./components/LogoutButton";

export const metadata = {
  title: "Pixel Game Wall",
  description: "Buy pixels, describe a game, AI builds it. Play everyone's games on one wall.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await getUser();
  return (
    <html lang="en">
      <body>
        <header className="top">
          <Link href="/" className="brand">Pixel Game Wall</Link>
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
            <Link href="/login">Sign in</Link>
          )}
        </header>
        {children}
      </body>
    </html>
  );
}
