import { Depth } from "@/components/depth";
import { Header, BottomNav } from "@/components/shell/header";
import { Footer } from "@/components/shell/footer";
import { StoreProvider } from "@/components/store-provider";
import { getCategoryTree, getSettings } from "@/lib/catalog";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [categories, settings] = await Promise.all([getCategoryTree(), getSettings()]);
  return (
    <StoreProvider whatsapp={settings.contact.whatsapp}>
      <Depth />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded focus:bg-white focus:p-3">Skip to content</a>
      <Header categories={categories} announcement={settings.announcement} photoSearch={Boolean(process.env.ANTHROPIC_API_KEY)} />
      <main id="main" className="min-h-[60dvh]">{children}</main>
      <Footer categories={categories} contact={settings.contact} />
      <BottomNav />
    </StoreProvider>
  );
}
