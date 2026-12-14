import { MessageCircle } from "lucide-react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { getPublicSettings } from "@/lib/site";
import { whatsappLink } from "@/lib/env";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const settings = await getPublicSettings();
  return (
    <div className="ui-body">
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
      <a
        className="ui-wa-float"
        href={whatsappLink("Hello Kurinji Creations! I have a question.", settings.store.whatsapp_number)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with Kurinji Creations on WhatsApp"
      >
        <MessageCircle size={22} strokeWidth={1.7} />
      </a>
    </div>
  );
}
