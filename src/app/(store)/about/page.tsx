import type { Metadata } from "next";
import Link from "next/link";
import { SmartImage } from "@/components/product/SmartImage";
import { FALLBACK_IMAGERY } from "@/lib/images";
import { getPublicSettings } from "@/lib/site";
import { whatsappLink } from "@/lib/env";

export const metadata: Metadata = {
  title: "Our story",
  description: "Kurinji Creations is built around a simple feeling: the things we wear can hold meaning, express personality and make ordinary moments feel special.",
  alternates: { canonical: "/about" },
};

export default async function AboutPage() {
  const settings = await getPublicSettings();
  return (
    <>
      <section className="ui-section">
        <div className="ui-container ui-split">
          <div className="ui-split__copy">
            <span className="ui-eyebrow">Our story</span>
            <h1 className="ui-display ui-h1">
              A little more than <em>just jewellery.</em>
            </h1>
            <p className="ui-lede">
              Kurinji Creations is built around a simple feeling: the things we wear can hold meaning, express personality and make ordinary moments feel special.
            </p>
          </div>
          <div className="ui-split__media">
            <SmartImage src={FALLBACK_IMAGERY.hero} alt="Jewellery details from the Kurinji Creations collection" fill priority sizes="(min-width: 900px) 50vw, 100vw" />
          </div>
        </div>
      </section>
      <section className="ui-section ui-section--tint">
        <div className="ui-container" style={{ maxWidth: 820, display: "grid", gap: 18 }}>
          <span className="ui-eyebrow">The heart of Kurinji</span>
          <h2 className="ui-display ui-h2">
            Celebrating the beauty of <em>individuality.</em>
          </h2>
          <p className="ui-prose">
            We believe personal style does not need to be loud. Sometimes it is a delicate detail, a favourite colour, or a piece chosen for a reason only you know. That is the
            feeling we want Kurinji Creations to stand for.
          </p>
          <p className="ui-prose">
            Our aim is to make discovering jewellery feel warm and simple, while leaving room for your own ideas. If you have a colour preference or a design in mind, you can
            share a customisation request on any eligible piece.
          </p>
        </div>
      </section>
      <section className="ui-section">
        <div className="ui-container ui-values">
          <div><strong>Thoughtful details</strong><p>Pieces selected with an appreciation for the small things that make a difference.</p></div>
          <div><strong>Your individuality</strong><p>A welcoming space for personal preferences and customisation ideas.</p></div>
          <div><strong>A warm experience</strong><p>A simple journey from discovering a piece to making it part of your story.</p></div>
        </div>
      </section>
      <section className="ui-section ui-section--tint" id="contact">
        <div className="ui-container ui-newsletter">
          <span className="ui-eyebrow">Come say hello</span>
          <h2 className="ui-display ui-h2">We would love to hear <em>from you.</em></h2>
          <p className="ui-lede">Have a question about an order or an idea for a personalised piece? We&apos;re a message away.</p>
          <div className="ui-hero__actions" style={{ justifyContent: "center" }}>
            <a href={whatsappLink("Hello Kurinji Creations! I have a question.", settings.store.whatsapp_number)} target="_blank" rel="noopener noreferrer" className="ui-btn">
              Chat on WhatsApp
            </a>
            <Link href="/shop" className="ui-link">Visit the store</Link>
          </div>
        </div>
      </section>
    </>
  );
}
