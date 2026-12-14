"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { formatINR } from "@/lib/format";

type Suggestion = { id: string; slug: string; name: string; pricePaise: number; category: string | null; image: string | null; inStock: boolean };

const POPULAR = ["Earrings", "Necklaces", "Bangles", "Festive", "Daily wear"];

export function SearchOverlay({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Suggestion[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [active, setActive] = useState(-1);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setResults([]);
      setState("idle");
      return;
    }
    setState("loading");
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error();
        setResults(data.results ?? []);
        setActive(-1);
        setState("done");
      } catch (error) {
        if ((error as Error).name !== "AbortError") setState("error");
      }
    }, 220);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  function submit(term = query) {
    const value = term.trim();
    if (!value) return;
    onClose();
    router.push(`/search?q=${encodeURIComponent(value)}`);
  }

  return (
    <>
      <div className="ui-overlay" onClick={onClose} />
      <div className="ui-search" role="dialog" aria-modal="true" aria-label="Search the collection">
        <div className="ui-container">
          <form
            className="ui-search__bar"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              if (active >= 0 && results[active]) {
                onClose();
                router.push(`/products/${results[active].slug}`);
              } else submit();
            }}
          >
            <Search size={22} strokeWidth={1.5} aria-hidden="true" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") { event.preventDefault(); setActive((i) => Math.min(results.length - 1, i + 1)); }
                if (event.key === "ArrowUp") { event.preventDefault(); setActive((i) => Math.max(-1, i - 1)); }
              }}
              placeholder="Search earrings, necklaces, colours…"
              aria-label="Search jewellery"
              role="combobox"
              aria-expanded={results.length > 0}
              aria-controls={listId}
              aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
              autoComplete="off"
              maxLength={80}
            />
            <button type="button" className="ui-icon-btn" aria-label="Close search" onClick={onClose}>
              <X size={20} />
            </button>
          </form>

          {state === "idle" && (
            <div style={{ marginTop: 18 }}>
              <p className="ui-small" style={{ marginBottom: 10 }}>Popular searches</p>
              <div className="ui-chips">
                {POPULAR.map((term) => (
                  <button key={term} type="button" className="ui-chip" onClick={() => submit(term)}>{term}</button>
                ))}
              </div>
            </div>
          )}
          {state === "loading" && (
            <div className="ui-search__results" aria-hidden="true">
              {[0, 1, 2].map((i) => <div key={i} className="ui-skeleton" style={{ height: 72 }} />)}
            </div>
          )}
          {state === "error" && <p className="ui-alert ui-alert--error" style={{ marginTop: 16 }}>Search is unavailable right now. Please try again.</p>}
          {state === "done" && results.length === 0 && (
            <p className="ui-small" style={{ marginTop: 18 }}>
              No pieces match “{query.trim()}”. Try a different word, or <Link href="/shop" onClick={onClose}>browse the full collection</Link>.
            </p>
          )}
          {results.length > 0 && (
            <>
              <div className="ui-search__results" id={listId} role="listbox">
                {results.map((item, index) => (
                  <Link
                    key={item.id}
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={index === active}
                    href={`/products/${item.slug}`}
                    className="ui-search__item"
                    onClick={onClose}
                  >
                    {item.image ? <Image src={item.image} alt="" width={56} height={64} /> : <span className="ui-search__thumb" />}
                    <span>
                      {item.category && <small>{item.category}</small>}
                      {item.name}
                      {!item.inStock && <small style={{ color: "var(--c-danger)", marginTop: 3 }}>Sold out</small>}
                    </span>
                    <strong style={{ fontSize: 13 }}>{formatINR(item.pricePaise)}</strong>
                  </Link>
                ))}
              </div>
              <button type="button" className="ui-link" style={{ marginTop: 18 }} onClick={() => submit()}>
                See all results for “{query.trim()}”
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
}
