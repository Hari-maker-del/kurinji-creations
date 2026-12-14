"use client";

import { useCallback, useEffect, useState } from "react";
import { formatDate } from "@/lib/format";
import { SectionHeading, revalidateStorefront, useAdmin } from "./shared";

type Review = { id: string; author_name: string; rating: number; title: string | null; body: string; status: "pending" | "approved" | "rejected"; is_featured: boolean; created_at: string; products: { name: string } | { name: string }[] | null };

export function ReviewsSection() {
  const { supabase, notify } = useAdmin();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [filter, setFilter] = useState<"pending" | "approved" | "rejected">("pending");

  const load = useCallback(async () => {
    const { data } = await supabase.from("reviews").select("id,author_name,rating,title,body,status,is_featured,created_at,products(name)").eq("status", filter).order("created_at", { ascending: false }).limit(200);
    setReviews((data ?? []) as Review[]);
  }, [supabase, filter]);
  useEffect(() => {
    void load();
  }, [load]);

  async function update(review: Review, change: Partial<Pick<Review, "status" | "is_featured">>) {
    const { error } = await supabase.from("reviews").update(change).eq("id", review.id);
    notify(error ? error.message : "Review updated.");
    await revalidateStorefront();
    void load();
  }

  return (
    <>
      <SectionHeading
        eyebrow="CUSTOMER VOICE"
        title="Reviews"
        description="Only verified purchasers can review. Approved reviews appear on product pages; featured ones appear on the homepage."
        action={<select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Review status"><option value="pending">Awaiting approval</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>}
      />
      <div className="admin-panel">
        {reviews.length === 0 ? <p className="admin-help">No {filter} reviews.</p> : (
          <div className="admin-list">
            {reviews.map((review) => {
              const product = Array.isArray(review.products) ? review.products[0] : review.products;
              return (
                <div key={review.id} className="admin-list-row">
                  <div>
                    <strong>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)} {review.title}</strong>
                    <p className="admin-order-detail">{review.body}</p>
                    <small>{review.author_name} · {product?.name ?? "Product"} · {formatDate(review.created_at)}{review.is_featured ? " · featured" : ""}</small>
                  </div>
                  <div className="admin-row-actions" style={{ flexDirection: "column", alignItems: "flex-end" }}>
                    {review.status !== "approved" && <button type="button" className="admin-text-button" onClick={() => void update(review, { status: "approved" })}>Approve</button>}
                    {review.status !== "rejected" && <button type="button" className="admin-text-button" onClick={() => void update(review, { status: "rejected", is_featured: false })}>Reject</button>}
                    {review.status === "approved" && <button type="button" className="admin-text-button" onClick={() => void update(review, { is_featured: !review.is_featured })}>{review.is_featured ? "Unfeature" : "Feature on homepage"}</button>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
