import type { CatalogProduct } from "@/lib/catalog";
import { ProductCard } from "./ProductCard";

export function ProductGrid({ products, rail = false, priorityCount = 0 }: { products: CatalogProduct[]; rail?: boolean; priorityCount?: number }) {
  return (
    <div className={rail ? "ui-rail" : "ui-grid ui-grid--4"}>
      {products.map((product, index) => (
        <ProductCard key={product.id} product={product} priority={index < priorityCount} />
      ))}
    </div>
  );
}
