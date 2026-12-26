import type { Metadata } from "next";
import { CartView } from "./view";
export const metadata: Metadata = { title: "Your bag", robots: { index: false } };
export default function Cart() { return <CartView />; }
