import Image from "next/image";
import Link from "next/link";
import { Instagram, MessageCircle } from "lucide-react";
import { getCategories } from "@/lib/catalog";
import { CONTENT_PAGES, getPublicSettings } from "@/lib/site";
import { BRAND, whatsappLink } from "@/lib/env";

export async function SiteFooter() {
  const [{ data: categories }, settings] = await Promise.all([getCategories(), getPublicSettings()]);
  const store = settings.store;
  const whatsapp = whatsappLink("Hello Kurinji Creations! I have a question.", store.whatsapp_number);
  return (
    <footer className="ui-footer">
      <div className="ui-container">
        <div className="ui-footer__grid">
          <div className="ui-footer__brand">
            <Image src={BRAND.logo} alt={store.name} width={98} height={112} style={{ width: "auto" }} />
            <p>{store.tagline}</p>
            <div className="ui-footer__social">
              {settings.social.instagram_url && (
                <a className="ui-icon-btn" href={settings.social.instagram_url} target="_blank" rel="noopener noreferrer" aria-label="Kurinji Creations on Instagram">
                  <Instagram size={19} strokeWidth={1.6} />
                </a>
              )}
              <a className="ui-icon-btn" href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label="Chat with us on WhatsApp">
                <MessageCircle size={19} strokeWidth={1.6} />
              </a>
            </div>
          </div>
          <nav aria-label="Shop">
            <h2>Shop</h2>
            <ul>
              <li><Link href="/shop">All jewellery</Link></li>
              <li><Link href="/category/new-arrivals">New arrivals</Link></li>
              {categories.slice(0, 6).map((category) => (
                <li key={category.id}><Link href={`/category/${category.slug}`}>{category.name}</Link></li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Help">
            <h2>Help</h2>
            <ul>
              <li><Link href="/track-order">Track your order</Link></li>
              <li><Link href="/account">My account</Link></li>
              {CONTENT_PAGES.filter((p) => p.group === "help").map((page) => (
                <li key={page.slug}><Link href={`/${page.slug}`}>{page.title}</Link></li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Policies">
            <h2>Policies</h2>
            <ul>
              <li><Link href="/about">About us</Link></li>
              {CONTENT_PAGES.filter((p) => p.group === "policy").map((page) => (
                <li key={page.slug}><Link href={`/${page.slug}`}>{page.title}</Link></li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="ui-footer__base">
          <span>© {new Date().getFullYear()} {store.legal_name || store.name}. All rights reserved.</span>
          <span>Prices in INR · Secure payments by Razorpay</span>
        </div>
      </div>
    </footer>
  );
}
