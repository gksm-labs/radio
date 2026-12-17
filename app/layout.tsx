import type { Metadata } from "next";
import "@fontsource-variable/space-grotesk/index.css";
import "./style.css";

export const metadata: Metadata = {
  title: "Rádio Gympel | GKŠM",
  description: "Vyber pesničku pre školské rádio Gymnázia Karola Štúra v Modre a pridaj venovanie.",
  icons: { icon: "/gksm.webp" }
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="sk"><body>{children}</body></html>;
}
