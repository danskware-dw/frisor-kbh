import { loyaltyEnabled } from "@/lib/loyalty/config";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";

export default function PrivatlivspolitikLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Header showLoyalty={loyaltyEnabled()} />
      {children}
      <Footer />
    </>
  );
}
