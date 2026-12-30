import Link from "next/link";
import { notFound } from "next/navigation";
import { Head } from "@/components/work/ui";
import { getSettings } from "@/lib/catalog";
import { amounts, builtIn, type SitePage } from "@/lib/pages";
import { requirePermission } from "@/lib/viewer";
import { PageEditor } from "./editor";
export const metadata = { title: "Edit page" };
export default async function Edit({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const { db } = await requirePermission("marketing"); const fresh = slug === "new";
  const { data } = fresh ? { data: null } : await db.from("site_pages").select("slug,title,summary,body,is_published").eq("slug", slug).maybeSingle();
  const page = (data as SitePage | null) ?? (slug in builtIn ? { slug, ...builtIn[slug], is_published: true } : fresh ? { slug: "", title: "", summary: "", body: "", is_published: true } : null); if (!page) notFound();
  return <><Link className="tap link" href="/admin/pages">Pages and text</Link><Head title={fresh ? "Add a page" : slug === "about" ? "Our story" : page.title}>{!fresh && page.is_published && <Link className="btn btn-line" href={slug === "about" ? "/about" : `/help/${slug}`}>See it in the store</Link>}</Head><PageEditor page={page} fresh={fresh} builtIn={slug in builtIn} saved={Boolean(data)} values={amounts(await getSettings())} /></>;
}
