import { statusLabel, statusTone } from "@/lib/format";
export const Status = ({ value }: { value: string }) => <span className={`tag tag-${statusTone(value)}`}>{statusLabel(value)}</span>;
