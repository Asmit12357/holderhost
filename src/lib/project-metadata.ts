import "server-only";
import { db, checked } from "./db";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const project = checked(await db().from("projects").select("name,eligibility_text,is_sample").eq("slug", slug).maybeSingle());
    return project ? { title: project.name, description: project.eligibility_text, ...(project.is_sample ? { robots: { index: false, follow: false } } : {}) } : { title: "Project not found" };
  } catch { return { title: "Holderhost", robots: { index: false, follow: false } }; }
}
