import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import {
  MessageSquare,
  CheckCheck,
  Send,
  AlertTriangle,
  Search,
  RefreshCw,
  Eye,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import api from "@/lib/api";

interface SummaryStats {
  total_count: number;
  today_count: number;
  month_count: number;
  sent_count: number;
  delivered_count: number;
  read_count: number;
  failed_count: number;
  pending_count: number;
}

interface TemplateStat {
  template_name: string;
  purpose: string;
  total: number;
  success_count: number;
  delivered_or_read: number;
  failed_count: number;
}

interface WhatsAppLogRow {
  id: string;
  phone: string;
  recipient_name: string;
  template_name: string;
  purpose: string;
  status: "pending" | "sent" | "delivered" | "read" | "failed";
  wamid?: string | null;
  params?: any;
  error_message?: string | null;
  response?: any;
  created_at: string;
}

export default function AdminWhatsAppLogs() {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<SummaryStats | null>(null);
  const [byTemplate, setByTemplate] = useState<TemplateStat[]>([]);
  const [logs, setLogs] = useState<WhatsAppLogRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);

  const [search, setSearch] = useState("");
  const [templateFilter, setTemplateFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [rangeFilter, setRangeFilter] = useState<"today" | "7d" | "30d" | "all">("all");
  const [selectedLog, setSelectedLog] = useState<WhatsAppLogRow | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/whatsapp/logs", {
        params: {
          search: search.trim(),
          template_name: templateFilter,
          status: statusFilter,
          range: rangeFilter,
          page,
          limit: 20,
        },
      });
      setSummary(res.data?.summary || null);
      setByTemplate(Array.isArray(res.data?.by_template) ? res.data.by_template : []);
      setLogs(Array.isArray(res.data?.logs) ? res.data.logs : []);
      setTotalPages(res.data?.pagination?.totalPages || 1);
      setTotalFiltered(res.data?.pagination?.total || 0);
    } catch (err) {
      console.error("Failed to fetch WhatsApp logs:", err);
    } finally {
      setLoading(false);
    }
  }, [search, templateFilter, statusFilter, rangeFilter, page]);

  useEffect(() => {
    const t = setTimeout(fetchLogs, 200);
    return () => clearTimeout(t);
  }, [fetchLogs]);

  const totalCount = summary?.total_count || 0;
  const deliveredReadTotal = (summary?.delivered_count || 0) + (summary?.read_count || 0);
  const successTotal = deliveredReadTotal + (summary?.sent_count || 0);
  const deliveryRate = totalCount > 0 ? Math.round((successTotal / totalCount) * 100) : 0;

  const renderStatusBadge = (status: WhatsAppLogRow["status"]) => {
    switch (status) {
      case "read":
        return (
          <Badge className="bg-sky-500/15 text-sky-400 border border-sky-500/30 font-semibold text-[11px] gap-1">
            <CheckCheck className="w-3 h-3" /> Read
          </Badge>
        );
      case "delivered":
        return (
          <Badge className="bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold text-[11px] gap-1">
            <CheckCheck className="w-3 h-3" /> Delivered
          </Badge>
        );
      case "sent":
        return (
          <Badge className="bg-primary/15 text-primary border border-primary/30 font-semibold text-[11px] gap-1">
            <Send className="w-3 h-3" /> Sent
          </Badge>
        );
      case "failed":
        return (
          <Badge className="bg-destructive/15 text-destructive border border-destructive/30 font-semibold text-[11px] gap-1">
            <AlertTriangle className="w-3 h-3" /> Failed
          </Badge>
        );
      default:
        return (
          <Badge variant="secondary" className="text-[11px] capitalize">
            {status}
          </Badge>
        );
    }
  };

  const formatIstTimestamp = (ts: string) => {
    try {
      const date = new Date(ts);
      return format(date, "dd MMM yyyy, hh:mm a");
    } catch {
      return ts;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-foreground flex items-center gap-2.5">
            <MessageSquare className="w-7 h-7 text-primary" />
            WhatsApp Template Analytics &amp; Logs
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Track every outbound WhatsApp template, recipient, purpose, and real-time Meta delivery status.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={fetchLogs}
          disabled={loading}
          className="self-start sm:self-auto gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-border bg-card">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold uppercase tracking-wider">
              <span>Total Templates Sent</span>
              <MessageSquare className="w-4 h-4 text-primary" />
            </div>
            <p className="text-2xl sm:text-3xl font-black text-foreground mt-2">{totalCount}</p>
            <p className="text-[11px] text-muted-foreground mt-1">
              This month: <span className="text-foreground font-semibold">{summary?.month_count || 0}</span>
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold uppercase tracking-wider">
              <span>Sent Today (IST)</span>
              <Calendar className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-2xl sm:text-3xl font-black text-emerald-400 mt-2">{summary?.today_count || 0}</p>
            <p className="text-[11px] text-muted-foreground mt-1">All automated &amp; triggered alerts</p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold uppercase tracking-wider">
              <span>Delivery Success</span>
              <CheckCircle2 className="w-4 h-4 text-sky-400" />
            </div>
            <p className="text-2xl sm:text-3xl font-black text-sky-400 mt-2">{deliveryRate}%</p>
            <p className="text-[11px] text-muted-foreground mt-1">
              Read: {summary?.read_count || 0} • Delivered: {summary?.delivered_count || 0} • Sent: {summary?.sent_count || 0}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold uppercase tracking-wider">
              <span>Failed Sends</span>
              <AlertTriangle className="w-4 h-4 text-destructive" />
            </div>
            <p className="text-2xl sm:text-3xl font-black text-destructive mt-2">{summary?.failed_count || 0}</p>
            <p className="text-[11px] text-muted-foreground mt-1">Click Details on failed rows for error info</p>
          </CardContent>
        </Card>
      </div>

      {/* Per-Template Purpose Breakdown */}
      {byTemplate.length > 0 && (
        <Card className="border-border bg-card">
          <CardContent className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                <Sparkles className="w-4 h-4 text-primary" />
                <span>Breakdown by Template &amp; Purpose (Click to filter)</span>
              </div>
              {templateFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => { setTemplateFilter("all"); setPage(1); }}
                  className="text-xs text-primary hover:underline font-semibold"
                >
                  Clear filter
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {byTemplate.map((tpl) => {
                const active = templateFilter === tpl.template_name;
                return (
                  <button
                    key={tpl.template_name}
                    type="button"
                    onClick={() => {
                      setTemplateFilter(active ? "all" : tpl.template_name);
                      setPage(1);
                    }}
                    className={`text-left p-3 rounded-xl border transition-all ${
                      active
                        ? "border-primary bg-primary/10 shadow-sm"
                        : "border-border bg-background/60 hover:border-primary/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-foreground truncate">{tpl.purpose}</span>
                      <span className="text-sm font-black text-primary shrink-0">{tpl.total}</span>
                    </div>
                    <p className="text-[11px] font-mono text-muted-foreground truncate mt-0.5">{tpl.template_name}</p>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      OK: {tpl.success_count} {tpl.failed_count > 0 ? `• Failed: ${tpl.failed_count}` : ""}
                    </p>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <Card className="border-border bg-card">
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search by customer name, phone, template, or purpose..."
              className="pl-9 bg-background"
            />
          </div>

          <select
            value={templateFilter}
            onChange={(e) => { setTemplateFilter(e.target.value); setPage(1); }}
            className="h-10 rounded-md border border-border bg-background px-3 text-sm"
          >
            <option value="all">All Templates</option>
            {byTemplate.map((t) => (
              <option key={t.template_name} value={t.template_name}>
                {t.purpose} ({t.total})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="h-10 rounded-md border border-border bg-background px-3 text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="read">Read</option>
            <option value="delivered">Delivered</option>
            <option value="sent">Sent</option>
            <option value="failed">Failed</option>
            <option value="pending">Pending</option>
          </select>

          <select
            value={rangeFilter}
            onChange={(e) => { setRangeFilter(e.target.value as any); setPage(1); }}
            className="h-10 rounded-md border border-border bg-background px-3 text-sm"
          >
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>
        </CardContent>
      </Card>

      {/* Logs Table (Desktop) + Cards (Mobile) */}
      <Card className="border-border bg-card overflow-hidden">
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/40 border-b border-border text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Sent At</th>
                <th className="px-4 py-3">Recipient</th>
                <th className="px-4 py-3">Purpose &amp; Template</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {logs.map((row) => (
                <tr key={row.id} className="hover:bg-muted/20 transition-colors">
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                    {formatIstTimestamp(row.created_at)}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-foreground">{row.recipient_name}</p>
                    <p className="text-xs font-mono text-muted-foreground">+{row.phone}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-foreground">{row.purpose}</p>
                    <p className="text-[11px] font-mono text-muted-foreground">{row.template_name}</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="space-y-1">
                      {renderStatusBadge(row.status)}
                      {row.status === "failed" && row.error_message && (
                        <p className="text-[11px] text-destructive max-w-xs truncate" title={row.error_message}>
                          {row.error_message}
                        </p>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedLog(row)}
                      className="h-8 px-2.5 text-xs gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" /> Inspect
                    </Button>
                  </td>
                </tr>
              ))}
              {!loading && logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">
                    No WhatsApp template logs match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-border/60">
          {logs.map((row) => (
            <div key={row.id} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-foreground text-sm">{row.recipient_name}</p>
                  <p className="text-xs font-mono text-muted-foreground">+{row.phone}</p>
                </div>
                {renderStatusBadge(row.status)}
              </div>
              <div>
                <p className="text-xs font-semibold text-primary">{row.purpose}</p>
                <p className="text-[11px] font-mono text-muted-foreground">{row.template_name}</p>
              </div>
              {row.status === "failed" && row.error_message && (
                <p className="text-[11px] text-destructive bg-destructive/10 p-2 rounded-md">
                  {row.error_message}
                </p>
              )}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-muted-foreground">{formatIstTimestamp(row.created_at)}</span>
                <Button variant="outline" size="sm" onClick={() => setSelectedLog(row)} className="h-7 px-2.5 text-xs gap-1">
                  <Eye className="w-3 h-3" /> Details
                </Button>
              </div>
            </div>
          ))}
          {!loading && logs.length === 0 && (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No WhatsApp template logs match your filters.
            </div>
          )}
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/20 text-xs text-muted-foreground">
          <span>
            Showing {logs.length} of {totalFiltered} records (Page {page} of {totalPages})
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-8 px-2.5"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-8 px-2.5"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Log Details Modal */}
      <Dialog open={!!selectedLog} onOpenChange={(open) => { if (!open) setSelectedLog(null); }}>
        <DialogContent className="sm:max-w-[540px] max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-heading">
              <MessageSquare className="w-5 h-5 text-primary" />
              Template Delivery Details
            </DialogTitle>
          </DialogHeader>
          {selectedLog && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-muted/40 border border-border">
                <div>
                  <span className="text-muted-foreground block">Recipient</span>
                  <span className="font-bold text-foreground">{selectedLog.recipient_name}</span>
                  <span className="font-mono text-muted-foreground block">+{selectedLog.phone}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Status</span>
                  <div className="mt-1">{renderStatusBadge(selectedLog.status)}</div>
                </div>
                <div>
                  <span className="text-muted-foreground block">Purpose</span>
                  <span className="font-semibold text-foreground">{selectedLog.purpose}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Template</span>
                  <span className="font-mono text-foreground">{selectedLog.template_name}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-muted-foreground block">Sent At</span>
                  <span className="font-medium text-foreground">{formatIstTimestamp(selectedLog.created_at)}</span>
                </div>
                {selectedLog.wamid && (
                  <div className="col-span-2">
                    <span className="text-muted-foreground block">Meta WAMID</span>
                    <span className="font-mono text-[11px] text-foreground break-all">{selectedLog.wamid}</span>
                  </div>
                )}
              </div>

              {selectedLog.error_message && (
                <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive">
                  <p className="font-bold uppercase tracking-wider text-[10px] mb-1">Failure Reason</p>
                  <p>{selectedLog.error_message}</p>
                </div>
              )}

              {Array.isArray(selectedLog.params) && selectedLog.params.length > 0 && (
                <div>
                  <p className="font-bold uppercase tracking-wider text-[10px] text-muted-foreground mb-1.5">
                    Template Parameters Sent
                  </p>
                  <div className="space-y-1.5 p-3 rounded-xl bg-muted/30 border border-border">
                    {selectedLog.params.map((p: any, idx: number) => (
                      <div key={idx} className="flex gap-2">
                        <span className="font-mono text-primary font-bold shrink-0">{`{{${idx + 1}}}`}</span>
                        <span className="text-foreground break-words">{String(p)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedLog.response && (
                <div>
                  <p className="font-bold uppercase tracking-wider text-[10px] text-muted-foreground mb-1.5">
                    Meta API Response
                  </p>
                  <pre className="p-3 rounded-xl bg-zinc-950 border border-border text-[11px] font-mono text-zinc-300 overflow-x-auto max-h-48">
                    {JSON.stringify(selectedLog.response, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
