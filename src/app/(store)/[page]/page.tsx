import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RichText } from "@/components/content/RichText";
import { CONTENT_PAGES, getContentPage, getPublicSettings } from "@/lib/site";
import { formatDate } from "@/lib/format";
import { whatsappLink } from "@/lib/env";

type Props = { params: Promise<{ page: string }> };

export const dynamicParams = false;
export const revalidate = 300;

export function generateStaticParams() {
  return CONTENT_PAGES.map((page) => ({ page: page.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { page } = await params;
  const meta = CONTENT_PAGES.find((p) => p.slug === page);
  if (!meta) return {};
  const content = await getContentPage(page);
  const published = Boolean(content?.isPublished && content.body.trim());
  return {
    title: content?.title || meta.title,
    alternates: { canonical: `/${page}` },
    // Unpublished placeholders must not be indexed.
    robots: published ? undefined : { index: false, follow: true },
  };
}

export default async function ContentPage({ params }: Props) {
  const { page } = await params;
  const meta = CONTENT_PAGES.find((p) => p.slug === page);
  if (!meta) notFound();
  const [content, settings] = await Promise.all([getContentPage(page), getPublicSettings()]);
  const published = Boolean(content?.isPublished && content.body.trim());
  const store = settings.store;

  return (
    <div className="ui-container" style={{ maxWidth: 820, padding: "40px 0 96px", display: "grid", gap: 22 }}>
      <ol className="ui-crumbs">
        <li><Link href="/">Home</Link></li>
        <li aria-current="page">{content?.title || meta.title}</li>
      </ol>
      <h1 className="ui-display ui-h2">{content?.title || meta.title}</h1>
      {published ? (
        <>
          <RichText text={content!.body} />
          <p className="ui-small">Last updated {formatDate(content!.updatedAt)}</p>
        </>
      ) : (
        <p className="ui-alert">
          This page is being finalised. For any questions in the meantime, please{" "}
          <a href={whatsappLink(`Hello Kurinji Creations! I have a question about your ${meta.title.toLowerCase()}.`, store.whatsapp_number)} target="_blank" rel="noopener noreferrer">
            message us on WhatsApp
          </a>
          .
        </p>
      )}
      {page === "contact" && (
        <dl className="ui-specs">
          <div><dt>WhatsApp</dt><dd><a href={whatsappLink("Hello Kurinji Creations!", store.whatsapp_number)} target="_blank" rel="noopener noreferrer">+{store.whatsapp_number}</a></dd></div>
          {store.support_email && <div><dt>Email</dt><dd><a href={`mailto:${store.support_email}`}>{store.support_email}</a></dd></div>}
          {store.support_phone && <div><dt>Phone</dt><dd><a href={`tel:${store.support_phone}`}>{store.support_phone}</a></dd></div>}
          {store.address && <div><dt>Address</dt><dd style={{ whiteSpace: "pre-line" }}>{store.address}</dd></div>}
          {settings.social.instagram_url && <div><dt>Instagram</dt><dd><a href={settings.social.instagram_url} target="_blank" rel="noopener noreferrer">@{settings.social.instagram_handle || "kurinji_creations_"}</a></dd></div>}
        </dl>
      )}
    </div>
  );
}
