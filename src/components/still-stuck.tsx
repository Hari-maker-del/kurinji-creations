import Link from "next/link";
import { whatsappLink } from "@/lib/brand";
import { getSettings } from "@/lib/catalog";
export async function StillStuck() {
  const { contact } = await getSettings();
  return <p className="note mt-8">Still stuck? <Link href="/account/support" className="link">Send us a message</Link>{contact.email ? <>, email <a className="link break-all" href={`mailto:${contact.email}`}>{contact.email}</a></> : null} or <a className="link" href={whatsappLink(undefined, contact.whatsapp)} target="_blank" rel="noreferrer">chat on WhatsApp</a>.</p>;
}
