"use client";
import { useEffect } from "react";
/** Drops the "just placed" marker so a refresh or a shared link shows the plain order page. */
export function ClearPlaced() { useEffect(() => { const u = new URL(location.href); u.searchParams.delete("placed"); history.replaceState(null, "", u); }, []); return null; }
