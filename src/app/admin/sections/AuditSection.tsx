"use client";

import { useEffect, useState } from "react";
import { formatDate } from "@/lib/format";
import { SectionHeading, useAdmin } from "./shared";

type Log = { id: number; actor_id: string | null; action: string; entity_type: string; entity_id: string | null; details: Record<string, unknown>; created_at: string };

export function AuditSection() {
  const { supabase } = useAdmin();
  const [logs, setLogs] = useState<Log[] | null>(null);
  const [admins, setAdmins] = useState<Record<string, string>>({});
  useEffect(() => {
    void Promise.all([
      supabase.from("admin_audit_logs").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.auth.getUser(),
    ]).then(([{ data }, { data: auth }]) => {
      setLogs((data ?? []) as Log[]);
      if (auth.user) setAdmins({ [auth.user.id]: auth.user.email ?? "You" });
    });
  }, [supabase]);

  return (
    <>
      <SectionHeading eyebrow="SECURITY" title="Activity log" description="Every change made by an admin — products, content, settings, orders and refunds — is recorded here and cannot be edited." />
      <div className="admin-panel admin-table-wrap">
        {logs === null ? <p className="admin-help">Loading…</p> : logs.length === 0 ? <p className="admin-help">No admin activity yet.</p> : (
          <table className="admin-table">
            <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Item</th></tr></thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td>{formatDate(log.created_at, true)}</td>
                  <td>{log.actor_id ? admins[log.actor_id] ?? `${log.actor_id.slice(0, 8)}…` : "System"}</td>
                  <td>{log.action.replace(/_/g, " ")}</td>
                  <td>{log.entity_type}{log.entity_id ? ` · ${log.entity_id.slice(0, 12)}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
