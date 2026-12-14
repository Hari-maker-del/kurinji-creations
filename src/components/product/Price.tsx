import { discountPercent, formatINR } from "@/lib/format";

export function Price({ pricePaise, compareAtPaise, large }: { pricePaise: number; compareAtPaise?: number | null; large?: boolean }) {
  const off = compareAtPaise ? discountPercent(pricePaise, compareAtPaise) : 0;
  return (
    <p className={"ui-price" + (large ? " ui-price--lg" : "")} style={{ margin: 0 }}>
      <span>{formatINR(pricePaise)}</span>
      {off > 0 && compareAtPaise && (
        <>
          <del aria-label={`Was ${formatINR(compareAtPaise)}`}>{formatINR(compareAtPaise)}</del>
          <span className="ui-price__off">{off}% off</span>
        </>
      )}
    </p>
  );
}
