import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LockKeyhole, MessageCircle, PackageSearch, Star } from "lucide-react";
import { BuyBox } from "@/components/product/BuyBox";
import { ProductEnquiry } from "@/components/product/ProductEnquiry";
import { ProductGallery } from "@/components/product/ProductGallery";
import { ProductGrid } from "@/components/product/ProductGrid";
import { RecentlyViewed } from "@/components/product/RecentlyViewed";
import { ReviewForm } from "@/components/product/ReviewForm";
import { getProductBySlug, getProductReviews, getRelatedProducts } from "@/lib/catalog";
import { getPublicSettings } from "@/lib/site";
import { formatDate } from "@/lib/format";
import { BRAND, SITE_URL } from "@/lib/env";

type Props = { params: Promise<{ slug: string }> };

export const revalidate = 60;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { data: product, error } = await getProductBySlug(slug);
  if (error) return { title: "Jewellery" };
  if (!product) return { title: "Piece not found", robots: { index: false } };
  const description = product.seoDescription || product.shortDescription || product.description?.slice(0, 160) || `${product.name} by ${BRAND.name}.`;
  const image = product.images[0];
  return {
    title: product.seoTitle || product.name,
    description,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: {
      type: "website",
      title: product.name,
      description,
      url: `/products/${product.slug}`,
      images: image ? [{ url: image.url, alt: image.alt || product.name }] : undefined,
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const { data: product, error } = await getProductBySlug(slug);
  if (error) {
    return (
      <div className="ui-container" style={{ padding: "64px 0" }}>
        <p className="ui-alert ui-alert--error" role="alert">{error}</p>
      </div>
    );
  }
  if (!product) notFound();

  const [related, reviews, settings] = await Promise.all([getRelatedProducts(product, 4), getProductReviews(product.id), getPublicSettings()]);
  const averageRating = reviews.length ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;
  const url = `${SITE_URL}/products/${product.slug}`;
  const inStock = product.stock > 0;

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.shortDescription || product.description || undefined,
    sku: product.sku || undefined,
    image: product.images.map((image) => image.url),
    brand: { "@type": "Brand", name: BRAND.name },
    material: product.material || undefined,
    color: product.colour || undefined,
    category: product.category?.name,
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: "INR",
      price: (product.pricePaise / 100).toFixed(2),
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
    ...(reviews.length
      ? { aggregateRating: { "@type": "AggregateRating", ratingValue: averageRating.toFixed(1), reviewCount: reviews.length } }
      : {}),
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Shop", item: `${SITE_URL}/shop` },
      ...(product.category ? [{ "@type": "ListItem", position: 3, name: product.category.name, item: `${SITE_URL}/category/${product.category.slug}` }] : []),
      { "@type": "ListItem", position: product.category ? 4 : 3, name: product.name, item: url },
    ],
  };

  const specs: [string, string | null][] = [
    ["SKU", product.sku],
    ["Material", product.material],
    ["Colour", product.colour],
    ["Dimensions", product.dimensions],
    ["Weight", product.weightGrams ? `${product.weightGrams} g` : null],
    ["Occasion", product.occasion.length ? product.occasion.join(", ") : null],
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([productJsonLd, breadcrumbJsonLd]).replace(/</g, "\\u003c") }} />
      <div className="ui-container">
        <ol className="ui-crumbs" style={{ paddingTop: 20 }}>
          <li><Link href="/">Home</Link></li>
          <li><Link href="/shop">Shop</Link></li>
          {product.category && <li><Link href={`/category/${product.category.slug}`}>{product.category.name}</Link></li>}
          <li aria-current="page">{product.name}</li>
        </ol>
        <div className="ui-pdp">
          <ProductGallery images={product.images} name={product.name} />
          <div className="ui-pdp__info">
            {product.category && <span className="ui-eyebrow">{product.category.name}</span>}
            <h1 className="ui-display ui-pdp__title">{product.name}</h1>
            <div className="ui-pdp__meta">
              {product.sku && <span>SKU {product.sku}</span>}
              {reviews.length > 0 && (
                <a href="#reviews" style={{ color: "inherit" }}>
                  <Star size={12} fill="currentColor" style={{ verticalAlign: -1 }} /> {averageRating.toFixed(1)} · {reviews.length} review{reviews.length === 1 ? "" : "s"}
                </a>
              )}
            </div>
            {product.shortDescription && <p className="ui-lede" style={{ margin: 0 }}>{product.shortDescription}</p>}
            <BuyBox product={product} />
            <div className="ui-assurances">
              <div><LockKeyhole size={18} strokeWidth={1.5} />Secure Razorpay checkout</div>
              <div><PackageSearch size={18} strokeWidth={1.5} />Track your order online</div>
              <div><MessageCircle size={18} strokeWidth={1.5} />Help on WhatsApp</div>
            </div>
            <div>
              {product.description && (
                <details className="ui-accordion" open>
                  <summary>Description</summary>
                  <div>{product.description}</div>
                </details>
              )}
              <details className="ui-accordion" open={!product.description}>
                <summary>Details</summary>
                <div style={{ whiteSpace: "normal" }}>
                  <dl className="ui-specs" style={{ margin: 0 }}>
                    {specs.filter(([, value]) => value).map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </details>
              <details className="ui-accordion">
                <summary>Care</summary>
                <div>
                  {product.care || "Store in a dry pouch, away from perfume, water and moisture."}{" "}
                  <Link href="/jewellery-care">Read our jewellery care guide</Link>.
                </div>
              </details>
              <details className="ui-accordion">
                <summary>Delivery &amp; returns</summary>
                <div>
                  {settings.shipping.estimate_text || "Delivery charges and timelines for your PIN code are shown at checkout."}{" "}
                  See our <Link href="/shipping-policy">shipping policy</Link> and <Link href="/return-refund-policy">return &amp; refund policy</Link>.
                </div>
              </details>
              <ProductEnquiry
                productId={product.id}
                productName={product.name}
                allowsCustomization={product.allowsCustomization}
                customizationNotes={product.customizationNotes}
                whatsappNumber={settings.store.whatsapp_number}
              />
            </div>
          </div>
        </div>
      </div>

      <section className="ui-section ui-section--tint" id="reviews" aria-labelledby="reviews-heading">
        <div className="ui-container" style={{ display: "grid", gap: 20 }}>
          <div className="ui-section__head" style={{ marginBottom: 0 }}>
            <div>
              <span className="ui-eyebrow">Reviews</span>
              <h2 id="reviews-heading" className="ui-display ui-h2">
                {reviews.length ? `${averageRating.toFixed(1)} out of 5` : "No reviews yet"}
              </h2>
            </div>
          </div>
          {reviews.length > 0 && (
            <div>
              {reviews.map((review) => (
                <article key={review.id} className="ui-review">
                  <span className="ui-stars" aria-label={`${review.rating} out of 5 stars`}>
                    {Array.from({ length: 5 }, (_, i) => <Star key={i} size={14} fill={i < review.rating ? "currentColor" : "none"} />)}
                  </span>
                  {review.title && <strong>{review.title}</strong>}
                  <p>{review.body}</p>
                  <span className="ui-small">{review.authorName} · Verified purchase · {formatDate(review.createdAt)}</span>
                </article>
              ))}
            </div>
          )}
          <ReviewForm productId={product.id} />
        </div>
      </section>

      {related.length > 0 && (
        <section className="ui-section" aria-labelledby="related-heading">
          <div className="ui-container">
            <div className="ui-section__head">
              <div>
                <span className="ui-eyebrow">You may also like</span>
                <h2 id="related-heading" className="ui-display ui-h2">Related pieces</h2>
              </div>
            </div>
            <ProductGrid products={related} rail />
          </div>
        </section>
      )}
      <RecentlyViewed currentId={product.id} />
    </>
  );
}
