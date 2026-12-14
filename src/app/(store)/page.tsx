import Link from "next/link";
import { Instagram, LockKeyhole, MessageCircle, Sparkles, Star } from "lucide-react";
import { ProductGrid } from "@/components/product/ProductGrid";
import { SmartImage } from "@/components/product/SmartImage";
import { HeroCarousel, type HeroSlide } from "@/components/home/HeroCarousel";
import { NewsletterForm } from "@/components/home/NewsletterForm";
import { getCategories, getFeaturedTestimonials, listProducts, NEW_ARRIVALS_SLUG, type CatalogCategory, type CatalogProduct } from "@/lib/catalog";
import { getBanners, getPublicSettings } from "@/lib/site";
import { FALLBACK_IMAGERY } from "@/lib/images";
import { BRAND, whatsappLink } from "@/lib/env";

export const revalidate = 120;

const DEFAULT_HERO: HeroSlide = {
  id: "default",
  eyebrow: "Kurinji Creations",
  title: "Little details. Lasting meaning.",
  subtitle:
    "Jewellery is more than an accessory. It is a little expression of who you are, a memory you carry, and a detail that makes a moment yours.",
  imageUrl: FALLBACK_IMAGERY.hero,
  imageAlt: "Delicate gold jewellery arranged on an ivory surface",
  linkUrl: "/shop",
  ctaLabel: "Shop the collection",
};

function SectionHead({ eyebrow, title, href, linkLabel = "View all", center = false }: { eyebrow: string; title: string; href?: string; linkLabel?: string; center?: boolean }) {
  return (
    <div className={"ui-section__head" + (center ? " ui-section__head--center" : "")}>
      <div>
        <span className="ui-eyebrow">{eyebrow}</span>
        <h2 className="ui-display ui-h2">{title}</h2>
      </div>
      {href && <Link href={href} className="ui-link">{linkLabel}</Link>}
    </div>
  );
}

function CategoryTiles({ categories }: { categories: CatalogCategory[] }) {
  return (
    <div className="ui-cat-grid">
      {categories.map((category) =>
        category.imageUrl ? (
          <Link key={category.id} href={`/category/${category.slug}`} className="ui-cat">
            <SmartImage src={category.imageUrl} alt="" fill sizes="(min-width: 768px) 25vw, 50vw" />
            <span className="ui-cat__label">
              <strong>{category.name}</strong>
              <span>Explore</span>
            </span>
          </Link>
        ) : (
          <Link key={category.id} href={`/category/${category.slug}`} className="ui-cat ui-cat--text">
            <span style={{ display: "grid", gap: 8 }}>
              <strong>{category.name}</strong>
              <span className="ui-small" style={{ letterSpacing: "0.14em", textTransform: "uppercase" }}>Explore</span>
            </span>
          </Link>
        ),
      )}
    </div>
  );
}

function ProductSection({ eyebrow, title, href, products, tint }: { eyebrow: string; title: string; href: string; products: CatalogProduct[]; tint?: boolean }) {
  if (products.length === 0) return null;
  return (
    <section className={"ui-section" + (tint ? " ui-section--tint" : "")}>
      <div className="ui-container">
        <SectionHead eyebrow={eyebrow} title={title} href={href} />
        <ProductGrid products={products} rail />
      </div>
    </section>
  );
}

export default async function HomePage() {
  const [categoriesResult, bestSellers, newArrivals, trending, banners, testimonials, settings] = await Promise.all([
    getCategories(),
    listProducts({ sort: "best_selling", pageSize: 8 }),
    listProducts({ category: NEW_ARRIVALS_SLUG, sort: "newest", pageSize: 8 }),
    listProducts({ featuredOnly: true, sort: "featured", pageSize: 8 }),
    getBanners(),
    getFeaturedTestimonials(),
    getPublicSettings(),
  ]);

  const homeCategories = categoriesResult.data.filter((c) => c.kind === "category" && c.showOnHome).slice(0, 8);
  const collections = categoriesResult.data.filter((c) => c.kind === "collection" && c.showOnHome).slice(0, 4);
  const heroSlides = banners.filter((b) => b.placement === "hero");
  const promos = banners.filter((b) => b.placement === "promo").slice(0, 2);
  const loadError = categoriesResult.error || bestSellers.error;
  const hasProducts = bestSellers.data.products.length > 0;
  // Only label pieces as best sellers once there are real sales to rank by.
  const rankedBestSellers = bestSellers.data.products.filter((p) => p.salesCount > 0);
  const gallery = settings.social.gallery.slice(0, 6);

  return (
    <>
      <HeroCarousel slides={heroSlides.length ? heroSlides : [DEFAULT_HERO]} />

      {loadError && (
        <div className="ui-container" style={{ marginTop: 24 }}>
          <p className="ui-alert ui-alert--error" role="alert">{loadError}</p>
        </div>
      )}

      {homeCategories.length > 0 && (
        <section className="ui-section">
          <div className="ui-container">
            <SectionHead eyebrow="Shop by category" title="Find your piece" href="/shop" linkLabel="Shop all" />
            <CategoryTiles categories={homeCategories} />
          </div>
        </section>
      )}

      {collections.length > 0 && (
        <section className="ui-section ui-section--tint">
          <div className="ui-container">
            <SectionHead eyebrow="Featured collections" title="Curated for every moment" />
            <CategoryTiles categories={collections} />
          </div>
        </section>
      )}

      <ProductSection eyebrow="Best sellers" title="Most loved pieces" href="/shop?sort=best_selling" products={rankedBestSellers} />
      <ProductSection eyebrow="Just in" title="New arrivals" href={`/category/${NEW_ARRIVALS_SLUG}`} products={newArrivals.data.products} tint={rankedBestSellers.length > 0} />
      <ProductSection eyebrow="Trending now" title="Our picks of the season" href="/shop" products={trending.data.products} />

      {!loadError && !hasProducts && (
        <section className="ui-section">
          <div className="ui-container">
            <div className="ui-empty">
              <Sparkles size={28} strokeWidth={1.4} />
              <h2>The collection is being prepared</h2>
              <p>New pieces will appear here soon. Follow us on Instagram or message us on WhatsApp to hear about them first.</p>
            </div>
          </div>
        </section>
      )}

      {promos.length > 0 && (
        <section className="ui-section">
          <div className="ui-container ui-promo-grid">
            {promos.map((promo) => (
              <Link key={promo.id} href={promo.linkUrl || "/shop"} className="ui-promo">
                <SmartImage src={promo.imageUrl} alt={promo.imageAlt || ""} fill sizes="(min-width: 768px) 50vw, 100vw" />
                <span className="ui-promo__copy">
                  {promo.eyebrow && <small>{promo.eyebrow}</small>}
                  <span className="ui-display">{promo.title}</span>
                  {promo.subtitle && <span style={{ fontSize: 14, opacity: 0.9 }}>{promo.subtitle}</span>}
                  <span className="ui-link" style={{ color: "#fff" }}>{promo.ctaLabel || "Shop now"}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="ui-section ui-section--tint">
        <div className="ui-container ui-split">
          <div className="ui-split__media">
            <SmartImage src={FALLBACK_IMAGERY.hero} alt="Kurinji Creations jewellery detail" fill sizes="(min-width: 900px) 50vw, 100vw" />
          </div>
          <div className="ui-split__copy">
            <span className="ui-eyebrow">Our story</span>
            <h2 className="ui-display ui-h2">
              Not just jewellery. <em>A little piece of you.</em>
            </h2>
            <p className="ui-lede">
              We believe the most meaningful details are the ones that feel personal. {BRAND.name} celebrates individuality, thoughtful design and
              the joy of finding — or creating — a piece that feels truly yours.
            </p>
            <div className="ui-hero__actions">
              <Link href="/about" className="ui-btn ui-btn--outline">Get to know us</Link>
              <a href={whatsappLink("Hello Kurinji Creations! I'd like to discuss a custom piece.", settings.store.whatsapp_number)} className="ui-link" target="_blank" rel="noopener noreferrer">
                Discuss a custom piece
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="ui-section" aria-label="Why shop with us">
        <div className="ui-container ui-values">
          <div>
            <Sparkles size={22} strokeWidth={1.4} color="var(--c-gold-deep)" />
            <strong>Thoughtfully chosen</strong>
            <p>Every piece is selected for its detail, finish and the way it makes you feel.</p>
          </div>
          <div>
            <LockKeyhole size={22} strokeWidth={1.4} color="var(--c-gold-deep)" />
            <strong>Secure checkout</strong>
            <p>Pay safely with UPI, cards, net banking and wallets through Razorpay.</p>
          </div>
          <div>
            <MessageCircle size={22} strokeWidth={1.4} color="var(--c-gold-deep)" />
            <strong>Personal help</strong>
            <p>Questions about a piece or your order? Message us on WhatsApp.</p>
          </div>
        </div>
      </section>

      {testimonials.length > 0 && (
        <section className="ui-section ui-section--tint">
          <div className="ui-container">
            <SectionHead eyebrow="Kind words" title="Worn, gifted, remembered" center />
            <div className="ui-quotes">
              {testimonials.slice(0, 3).map((review) => (
                <figure key={review.id} className="ui-quote" style={{ margin: 0 }}>
                  <span className="ui-stars" aria-label={`${review.rating} out of 5 stars`}>
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star key={i} size={14} fill={i < review.rating ? "currentColor" : "none"} />
                    ))}
                  </span>
                  <blockquote>{review.body}</blockquote>
                  <figcaption>
                    {review.authorName}
                    {review.productName && review.productSlug && (
                      <>
                        {" · "}
                        <Link href={`/products/${review.productSlug}`}>{review.productName}</Link>
                      </>
                    )}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {settings.social.instagram_url && (
        <section className="ui-section">
          <div className="ui-container">
            <SectionHead
              eyebrow="On Instagram"
              title={settings.social.instagram_handle ? `@${settings.social.instagram_handle}` : "Follow along"}
              href={settings.social.instagram_url}
              linkLabel="Follow us"
            />
            {gallery.length > 0 ? (
              <div className="ui-gallery-grid">
                {gallery.map((item, i) => (
                  <a key={`${item.image_url}-${i}`} href={item.link_url || settings.social.instagram_url!} target="_blank" rel="noopener noreferrer">
                    <SmartImage src={item.image_url} alt={item.alt || "Kurinji Creations on Instagram"} fill sizes="(min-width: 768px) 16vw, 33vw" />
                  </a>
                ))}
              </div>
            ) : (
              <a href={settings.social.instagram_url} target="_blank" rel="noopener noreferrer" className="ui-btn ui-btn--outline">
                <Instagram size={18} strokeWidth={1.6} /> See our latest on Instagram
              </a>
            )}
          </div>
        </section>
      )}

      <section className="ui-section ui-section--dark">
        <div className="ui-container ui-newsletter">
          <span className="ui-eyebrow">The Kurinji letter</span>
          <h2 className="ui-display ui-h2">First to see new pieces</h2>
          <p className="ui-lede">New arrivals, festive edits and occasional offers. No spam — unsubscribe whenever you like.</p>
          <NewsletterForm />
        </div>
      </section>
    </>
  );
}
