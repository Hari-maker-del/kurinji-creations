import type { Metadata } from "next";
import { CompareView } from "./view";
export const metadata: Metadata = { title: "Compare products", robots: { index: false } };
export default function Compare() { return <CompareView />; }
