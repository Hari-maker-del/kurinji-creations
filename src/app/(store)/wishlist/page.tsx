import type { Metadata } from "next";
import { WishlistView } from "./view";
export const metadata: Metadata = { title: "Wishlist", robots: { index: false } };
export default function Wishlist() { return <WishlistView />; }
