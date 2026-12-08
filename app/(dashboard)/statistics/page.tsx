"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Download } from "lucide-react";
import { authorizedFetch } from "../../../lib/authFetch";
import {
  getCurrentBusinessPeriod,
  getStatisticsPeriod,
  shiftBusinessPeriod,
} from "../../../lib/businessDateRange";
import { loadClientBusinessUser, type ClientBusinessUser } from "../../../lib/clientBusinessUser";
import DynamicFieldStatisticsSection from "./DynamicFieldStatisticsSection";

const COLORS = ["#2563EB", "#7C3AED", "#DB2777", "#F59E0B"];

interface ScoreUserStat {
  targetUserId: number;
  targetUserName: string;
  targetUserEmail: string | null;
  departmentName: string | null;
  avgScore: number;
  recordsCount: number;
}

interface ScoreDetailItem {
  id: number;
  taskId: number;
  scorerId: number | null;
  scorerName: string;
  scorerEmail: string | null;
  departmentName: string | null;
  period: string;
  scores: Record<string, number>;
  avgScore: number;
  comment: string;
  createdAt: string | null;
}

interface OverviewMetrics {
  demandsCreated: number;
  demandsCompleted: number;
  demandsInProgress: number;
  demandsDelayed: number;
  avgCycleDays: number;
  avgAssignHours: number;
  avgResponseHours: number;
  avgProcessingHours: number;
  completionRate: number;
  delayRate: number;
  scoreAvg: number;
  scoreCoverageRate: number;
}

interface DepartmentShareItem {
  departmentId: number;
  departmentName: string;
  value: number;
}

interface TrendPoint {
  name: string;
  demands: number;
  completed: number;
}

interface BreakdownItem {
  id: string;
  name: string;
  value: number;
}

interface DepartmentMemberStat {
  userId: number;
  userName: string;
  userEmail: string | null;
  role: string | null;
  demandsAssignee: number;
  demandsCompleted: number;
  materialCount: number;
  completedMaterialCount?: number;
  imageMaterialCount?: number;
  completedImageDemandCount?: number;
  completedImageMaterialCount?: number;
  videoMaterialCount?: number;
  completedVideoDemandCount?: number;
  completedVideoMaterialCount?: number;
  pageCount?: number;
  avgCycleDays: number;
  scoreAvg: number;
  scoreCount: number;
}

interface DepartmentMemberStatsMeta {
  scoringEnabled: boolean;
  monthBasis: "created" | "scheduled" | "finished";
  monthBasisLabel: string;
  scheduledDateFieldKey: string | null;
  scheduledEnabled: boolean;
  creativeUnifiedDelivery: boolean;
  monthSourceCounts: {
    created: number;
    scheduled: number;
    finished: number;
    created_fallback: number;
  };
  deliveryColumns: {
    materialCount: boolean;
    completedMaterialCount: boolean;
    imageMaterialCount: boolean;
    completedImageDemandCount: boolean;
    completedImageMaterialCount: boolean;
    videoMaterialCount: boolean;
    completedVideoDemandCount: boolean;
    completedVideoMaterialCount: boolean;
    pageCount: boolean;
  };
}

interface DepartmentOption {
  id: number;
  name: string;
}

const EMPTY_MEMBER_STATS_META: DepartmentMemberStatsMeta = {
  scoringEnabled: false,
  monthBasis: "created",
  monthBasisLabel: "提交月份",
  scheduledDateFieldKey: null,
  scheduledEnabled: false,
  creativeUnifiedDelivery: false,
  monthSourceCounts: {
    created: 0,
    scheduled: 0,
    finished: 0,
    created_fallback: 0,
  },
  deliveryColumns: {
    materialCount: false,
    completedMaterialCount: false,
    imageMaterialCount: false,
    completedImageDemandCount: false,
    completedImageMaterialCount: false,
    videoMaterialCount: false,
    completedVideoDemandCount: false,
    completedVideoMaterialCount: false,
    pageCount: false,
  },
};

const PERIOD_OPTIONS = [
  { mode: "previous", label: "上个月" },
  { mode: "current", label: "本月" },
  { mode: "month", label: "自定义月份" },
  { mode: "range", label: "自定义日期范围" },
] as const;

type PeriodMode = (typeof PERIOD_OPTIONS)[number]["mode"];
const DATE_INPUT_CLASS = "px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500";

function formatMonth(period: string): string {
  const [year, month] = period.split("-");
  return `${year}年${Number(month)}月`;
}

export default function StatsPage() {
  const [currentUser, setCurrentUser] = useState<ClientBusinessUser | null>(null);
  const [currentUserLoaded, setCurrentUserLoaded] = useState(false);
  const [scoreStats, setScoreStats] = useState<ScoreUserStat[]>([]);
  const [loadingScores, setLoadingScores] = useState(false);
  const [errorScores, setErrorScores] = useState<string | null>(null);

  const currentPeriod = getCurrentBusinessPeriod();
  const previousPeriod = shiftBusinessPeriod(currentPeriod, -1);
  const [selection, setSelection] = useState<{ mode: PeriodMode; query: string }>(() => ({
    mode: "previous",
    query: new URLSearchParams({ period: previousPeriod }).toString(),
  }));
  const [editMode, setEditMode] = useState<"month" | "range" | null>(null);
  const [customMonth, setCustomMonth] = useState(previousPeriod);
  const [dateFrom, setDateFrom] = useState(`${previousPeriod}-01`);
  const [dateTo, setDateTo] = useState(() => getStatisticsPeriod(new URLSearchParams(selection.query))!.dateTo);
  const [periodError, setPeriodError] = useState("");
  const periodQuery = selection.query;
  const timeFilter = getStatisticsPeriod(new URLSearchParams(periodQuery))!;
  const { firstPeriod, lastPeriod, isDateRange } = timeFilter;
  const titleText = isDateRange
    ? `${timeFilter.dateFrom} 至 ${timeFilter.dateTo}（北京时间）`
    : formatMonth(lastPeriod);
  const scorePeriodLabel = firstPeriod === lastPeriod
    ? formatMonth(firstPeriod)
    : `${formatMonth(firstPeriod)}至${formatMonth(lastPeriod)}`;

  function choosePeriod(mode: PeriodMode) {
    setPeriodError("");
    if (mode === "current" || mode === "previous") {
      const period = mode === "current" ? currentPeriod : previousPeriod;
      setSelection({ mode, query: new URLSearchParams({ period }).toString() });
      setEditMode(null);
    } else {
      setEditMode((openMode) => openMode === mode ? null : mode);
    }
  }

  function applyCustomPeriod(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editMode) {
      return;
    }
    const params = editMode === "month"
      ? new URLSearchParams({ period: customMonth })
      : new URLSearchParams({ dateFrom, dateTo });
    if ((editMode === "month" && !customMonth) || !getStatisticsPeriod(params)) {
      setPeriodError(editMode === "month"
        ? "请选择有效月份。"
        : "请选择有效的起止日期，结束日期须等于或晚于开始日期。");
      return;
    }
    setPeriodError("");
    setSelection({ mode: editMode, query: params.toString() });
    setEditMode(null);
  }

  const [overviewMetrics, setOverviewMetrics] = useState<OverviewMetrics | null>(null);
  const [departmentShare, setDepartmentShare] = useState<DepartmentShareItem[]>([]);
  const [trendData, setTrendData] = useState<TrendPoint[]>([]);
  const [customerRanking, setCustomerRanking] = useState<BreakdownItem[]>([]);
  const [departmentRanking, setDepartmentRanking] = useState<BreakdownItem[]>([]);
  const [creatorRanking, setCreatorRanking] = useState<BreakdownItem[]>([]);
  const [projectRanking, setProjectRanking] = useState<BreakdownItem[]>([]);
  const [demandTypeDistribution, setDemandTypeDistribution] = useState<BreakdownItem[]>([]);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [errorOverview, setErrorOverview] = useState<string | null>(null);

  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState<string>("all");


  const [memberStats, setMemberStats] = useState<DepartmentMemberStat[]>([]);
  const [memberStatsMeta, setMemberStatsMeta] = useState<DepartmentMemberStatsMeta | null>(null);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [errorMembers, setErrorMembers] = useState<string | null>(null);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailRecords, setDetailRecords] = useState<ScoreDetailItem[]>([]);
  const [detailUser, setDetailUser] = useState<{
    name: string;
    email: string | null;
    departmentName: string | null;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadCurrentUser = async () => {
      const user = await loadClientBusinessUser();
      if (!cancelled) {
        setCurrentUser(user);
        setCurrentUserLoaded(true);
      }
    };

    loadCurrentUser();

    return () => {
      cancelled = true;
    };
  }, []);

  const canViewCompanyStats = currentUser?.role === "admin";
  const ownDepartmentId = currentUser?.departmentId ? String(currentUser.departmentId) : "";
  const availableDepartments = canViewCompanyStats
    ? departments
    : departments.filter((dept) => String(dept.id) === ownDepartmentId);
  const memberDeliveryColumns =
    memberStatsMeta?.deliveryColumns ?? EMPTY_MEMBER_STATS_META.deliveryColumns;
  const scoreFeatureEnabled = selectedDeptId === "all" || Boolean(memberStatsMeta?.scoringEnabled);
  const showMemberScoreColumns =
    scoreFeatureEnabled && !Boolean(memberStatsMeta?.creativeUnifiedDelivery);
  const scoreFeatureReady = selectedDeptId === "all" || memberStatsMeta !== null;

  useEffect(() => {
    if (!currentUserLoaded || canViewCompanyStats || !ownDepartmentId) {
      return;
    }
    if (selectedDeptId !== ownDepartmentId) {
      setSelectedDeptId(ownDepartmentId);
    }
  }, [canViewCompanyStats, currentUserLoaded, ownDepartmentId, selectedDeptId]);

  useEffect(() => {
    if (!currentUserLoaded) {
      return;
    }

    let cancelled = false;

    const loadDepartments = async () => {
      try {
        const res = await authorizedFetch("/api/departments");
        if (!res.ok) {
          const text = await res.text();
          console.error("load statistics departments error", text);
          return;
        }
        const json = await res.json();
        const items = (json.items || []) as { id: number; name: string }[];
        const mapped: DepartmentOption[] = items.map((item) => ({ id: item.id, name: item.name }));
        if (!cancelled) {
          setDepartments(mapped);
        }
      } catch (e) {
        console.error("load statistics departments error", e);
      }
    };

    loadDepartments();

    return () => {
      cancelled = true;
    };
  }, [currentUserLoaded]);

  useEffect(() => {
    if (!currentUserLoaded || !scoreFeatureReady) {
      return;
    }
    if (!scoreFeatureEnabled) {
      setScoreStats([]);
      setErrorScores(null);
      setLoadingScores(false);
      return;
    }

    let cancelled = false;

    const loadScoreStats = async () => {
      try {
        setLoadingScores(true);
        setErrorScores(null);
        const params = new URLSearchParams(periodQuery);
        if (selectedDeptId && selectedDeptId !== "all") {
          params.set("departmentId", selectedDeptId);
        }
        const qs = params.toString();
        const res = await authorizedFetch(`/api/scores/statistics${qs ? `?${qs}` : ""}`);
        if (!res.ok) {
          const text = await res.text();
          console.error("load score statistics error", text);
          if (!cancelled) {
            setErrorScores("加载评分统计失败，请稍后重试");
            setScoreStats([]);
          }
          return;
        }
        const json = (await res.json()) as { items?: ScoreUserStat[] };
        if (!cancelled) {
          setScoreStats(Array.isArray(json.items) ? json.items : []);
        }
      } catch (e) {
        console.error("load score statistics error", e);
        if (!cancelled) {
          setErrorScores("加载评分统计失败，请检查网络后重试");
          setScoreStats([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingScores(false);
        }
      }
    };

    loadScoreStats();

    return () => {
      cancelled = true;
    };
  }, [currentUserLoaded, scoreFeatureEnabled, scoreFeatureReady, selectedDeptId, periodQuery]);

  useEffect(() => {
    let cancelled = false;

    const loadOverview = async () => {
      if (!currentUserLoaded) {
        return;
      }

      try {
        setLoadingOverview(true);
        setErrorOverview(null);
        setOverviewMetrics(null);

        const params = new URLSearchParams(periodQuery);
        if (selectedDeptId && selectedDeptId !== "all") {
          params.set("departmentId", selectedDeptId);
        }
        const qs = params.toString();
        const url = `/api/demands/stats/overview${qs ? `?${qs}` : ""}`;

        const res = await authorizedFetch(url);
        if (!res.ok) {
          const text = await res.text();
          console.error("load overview statistics error", text);
          if (!cancelled) {
            setErrorOverview("加载需求总览统计失败，请稍后重试");
            setOverviewMetrics(null);
            setDepartmentShare([]);
            setTrendData([]);
            setCustomerRanking([]);
            setDepartmentRanking([]);
            setCreatorRanking([]);
            setProjectRanking([]);
            setDemandTypeDistribution([]);
          }
          return;
        }
        const json = (await res.json()) as {
          metrics: OverviewMetrics;
          departmentShare: DepartmentShareItem[];
          trend: TrendPoint[];
          customerRanking?: BreakdownItem[];
          departmentRanking?: BreakdownItem[];
          creatorRanking?: BreakdownItem[];
          projectRanking?: BreakdownItem[];
          demandTypeDistribution?: BreakdownItem[];
        };
        if (!cancelled) {
          setOverviewMetrics(json.metrics || null);
          setDepartmentShare(Array.isArray(json.departmentShare) ? json.departmentShare : []);
          setTrendData(Array.isArray(json.trend) ? json.trend : []);
          setCustomerRanking(Array.isArray(json.customerRanking) ? json.customerRanking : []);
          setDepartmentRanking(Array.isArray(json.departmentRanking) ? json.departmentRanking : []);
          setCreatorRanking(Array.isArray(json.creatorRanking) ? json.creatorRanking : []);
          setProjectRanking(Array.isArray(json.projectRanking) ? json.projectRanking : []);
          setDemandTypeDistribution(Array.isArray(json.demandTypeDistribution) ? json.demandTypeDistribution : []);
        }
      } catch (e) {
        console.error("load overview statistics error", e);
        if (!cancelled) {
          setErrorOverview("加载需求总览统计失败，请检查网络后重试");
          setOverviewMetrics(null);
          setDepartmentShare([]);
          setTrendData([]);
          setCustomerRanking([]);
          setDepartmentRanking([]);
          setCreatorRanking([]);
          setProjectRanking([]);
          setDemandTypeDistribution([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingOverview(false);
        }
      }
    };

    loadOverview();

    return () => {
      cancelled = true;
    };
  }, [currentUserLoaded, selectedDeptId, periodQuery]);


  useEffect(() => {
    let cancelled = false;

    const loadMemberStats = async () => {
      if (!currentUserLoaded) {
        return;
      }
      if (selectedDeptId === "all") {
        setMemberStats([]);
        setMemberStatsMeta(null);
        return;
      }
      try {
        setLoadingMembers(true);
        setErrorMembers(null);
        setMemberStatsMeta(null);
        const params = new URLSearchParams(periodQuery);
        params.set("departmentId", selectedDeptId);
        const qs = params.toString();
        const url = `/api/demands/stats/members?${qs}`;
        const res = await authorizedFetch(url);
        if (!res.ok) {
          const text = await res.text();
          console.error("load member statistics error", text);
          if (!cancelled) {
            setErrorMembers("加载部门成员统计失败，请稍后重试");
            setMemberStats([]);
            setMemberStatsMeta(EMPTY_MEMBER_STATS_META);
          }
          return;
        }
        const json = (await res.json()) as {
          items?: DepartmentMemberStat[];
          meta?: DepartmentMemberStatsMeta;
        };
        if (!cancelled) {
          setMemberStats(Array.isArray(json.items) ? json.items : []);
          setMemberStatsMeta(json.meta || EMPTY_MEMBER_STATS_META);
        }
      } catch (e) {
        console.error("load member statistics error", e);
        if (!cancelled) {
          setErrorMembers("加载部门成员统计失败，请检查网络后重试");
          setMemberStats([]);
          setMemberStatsMeta(EMPTY_MEMBER_STATS_META);
        }
      } finally {
        if (!cancelled) {
          setLoadingMembers(false);
        }
      }
    };

    loadMemberStats();

    return () => {
      cancelled = true;
    };
  }, [currentUserLoaded, selectedDeptId, periodQuery]);

  const handleOpenUserDetail = async (item: ScoreUserStat) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setDetailRecords([]);
    setDetailUser({
      name: item.targetUserName,
      email: item.targetUserEmail,
      departmentName: item.departmentName,
    });

    try {
      const params = new URLSearchParams(periodQuery);
      params.set("targetUserId", String(item.targetUserId));
      if (selectedDeptId && selectedDeptId !== "all") {
        params.set("departmentId", selectedDeptId);
      }
      const res = await authorizedFetch(`/api/scores/user-detail?${params.toString()}`);
      if (!res.ok) {
        const text = await res.text();
        console.error("load score user-detail error", text);
        setDetailError("加载该同事的评分明细失败，请稍后重试");
        setDetailRecords([]);
        return;
      }
      const json = (await res.json()) as { items?: ScoreDetailItem[] };
      setDetailRecords(Array.isArray(json.items) ? json.items : []);
    } catch (e) {
      console.error("load score user-detail error", e);
      setDetailError("加载该同事的评分明细失败，请检查网络后重试");
      setDetailRecords([]);
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">

        <div>
          <h1 className="text-3xl font-bold text-slate-900">数据统计</h1>
          <p className="mt-1 text-sm text-slate-500" aria-live="polite">{titleText}</p>
        </div>
        <button className="w-full sm:w-auto flex items-center justify-center gap-2 bg-white border border-slate-300 text-slate-700 px-5 py-2.5 rounded-xl text-sm font-bold hover:bg-slate-50 transition-colors shadow-sm">
          <Download className="w-4 h-4" />
          导出报表
        </button>
      </div>

      <div className="bg-white p-6 md:p-8 rounded-2xl border border-slate-200 shadow-sm mb-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="text-slate-500">统计周期：</span>
            <div className="flex flex-wrap items-center gap-2">
              {PERIOD_OPTIONS.map(({ mode, label }) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={selection.mode === mode}
                  aria-expanded={mode === "month" || mode === "range" ? editMode === mode : undefined}
                  onClick={() => choosePeriod(mode)}
                  className={`px-3 py-1.5 rounded-full border transition-colors ${
                    selection.mode === mode
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">统计范围：</span>
            <select
              value={selectedDeptId}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedDeptId(next);
              }}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-full bg-white text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >

              {canViewCompanyStats && <option value="all">全公司</option>}
              {availableDepartments.map((dept) => (
                <option key={dept.id} value={String(dept.id)}>
                  {dept.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {editMode && (
          <form
            onSubmit={applyCustomPeriod}
            noValidate
            className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
              {editMode === "month" ? (
                <label className="flex flex-col gap-1 text-xs text-slate-600">
                  统计月份
                  <input
                    type="month"
                    value={customMonth}
                    onChange={(event) => setCustomMonth(event.target.value)}
                    className={DATE_INPUT_CLASS}
                  />
                </label>
              ) : (
                <>
                  <label className="flex flex-col gap-1 text-xs text-slate-600">
                    开始日期
                    <input
                      type="date"
                      value={dateFrom}
                      onChange={(event) => setDateFrom(event.target.value)}
                      className={DATE_INPUT_CLASS}
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-slate-600">
                    结束日期
                    <input
                      type="date"
                      value={dateTo}
                      min={dateFrom || undefined}
                      onChange={(event) => setDateTo(event.target.value)}
                      className={DATE_INPUT_CLASS}
                    />
                  </label>
                </>
              )}
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
                应用
              </button>
            </div>
            {periodError && <p role="alert" className="mt-2 text-xs text-rose-600">{periodError}</p>}
          </form>
        )}

        {errorOverview && (
          <div className="mb-3 text-xs text-rose-600 bg-rose-50 border border-rose-100 px-3 py-2 rounded-lg">
            {errorOverview}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-busy={loadingOverview}>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-xs text-slate-500 mb-1">新增需求数（按提交日期）</div>
            <div className="text-2xl font-bold text-slate-900">
              {overviewMetrics ? overviewMetrics.demandsCreated : "--"}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-xs text-slate-500 mb-1">已完成需求数（按完成日期）</div>
            <div className="text-2xl font-bold text-emerald-600">
              {overviewMetrics ? overviewMetrics.demandsCompleted : "--"}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-xs text-slate-500 mb-1">平均处理周期（天）</div>
            <div className="text-2xl font-bold text-indigo-600">
              {overviewMetrics ? overviewMetrics.avgCycleDays.toFixed(1) : "--"}
            </div>
          </div>
          {scoreFeatureEnabled && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
              <div className="text-xs text-slate-500 mb-1">平均评分 / 覆盖率</div>
              <div className="text-sm font-semibold text-slate-900">
                {overviewMetrics
                  ? `${overviewMetrics.scoreAvg.toFixed(2)} 分 · ${(overviewMetrics.scoreCoverageRate * 100).toFixed(0)}%`
                  : "--"}
              </div>
            </div>
          )}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-xs text-slate-500 mb-1">响应时长（小时）</div>
            <div className="text-2xl font-bold text-blue-600">
              {overviewMetrics ? overviewMetrics.avgResponseHours.toFixed(1) : "--"}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-xs text-slate-500 mb-1">处理时长（小时）</div>
            <div className="text-2xl font-bold text-cyan-700">
              {overviewMetrics ? overviewMetrics.avgProcessingHours.toFixed(1) : "--"}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-xs text-slate-500 mb-1">完成率</div>
            <div className="text-2xl font-bold text-emerald-600">
              {overviewMetrics ? `${(overviewMetrics.completionRate * 100).toFixed(0)}%` : "--"}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-xs text-slate-500 mb-1">延期率</div>
            <div className="text-2xl font-bold text-amber-600">
              {overviewMetrics ? `${(overviewMetrics.delayRate * 100).toFixed(0)}%` : "--"}
            </div>
          </div>
        </div>
      </div>

      <DynamicFieldStatisticsSection
        key={periodQuery}
        selectedDeptId={selectedDeptId}
        initialDateFrom={timeFilter.dateFrom}
        initialDateTo={timeFilter.dateTo}
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {[
          { title: "客户需求排行", items: customerRanking },
          { title: "部门需求排行", items: departmentRanking },
          { title: "提交人需求排行", items: creatorRanking },
          { title: "需求类型分布", items: demandTypeDistribution },
        ].map((section) => (
          <div key={section.title} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h3 className="text-lg font-bold text-slate-900 mb-4">{section.title}</h3>
            {section.items.length === 0 ? (
              <div className="text-xs text-slate-400">当前周期暂无可统计数据。</div>
            ) : (
              <div className="space-y-3">
                {section.items.map((item, index) => (
                  <div key={item.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="text-xs text-slate-400 w-5">{index + 1}</span>
                      <span className="text-sm font-medium text-slate-700 truncate">{item.name}</span>
                    </div>
                    <span className="text-sm font-bold text-slate-900">{item.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">



        <div className="bg-white p-6 md:p-8 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-xl font-bold text-slate-900 mb-2">部门需求占比</h3>
          <p className="text-xs text-slate-500 mb-4">
            按部门维度统计在当前周期内创建的需求数量，用于快速判断各团队的需求承载量是否均衡。
          </p>
          <div className="h-80 flex items-center justify-center">
            {departmentShare.length === 0 ? (
              <div className="text-xs text-slate-400">当前筛选条件下暂无需求数据。</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={departmentShare}
                    cx="50%"
                    cy="50%"
                    innerRadius={80}
                    outerRadius={110}
                    paddingAngle={5}
                    dataKey="value"
                    nameKey="departmentName"
                  >
                    {departmentShare.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: "12px",
                      border: "none",
                      boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
                      padding: "12px",
                    }}
                    itemStyle={{ fontSize: "14px", fontWeight: 500 }}
                    formatter={(value: number, _name: string, item: any) => {
                      const total = departmentShare.reduce((sum, d) => sum + d.value, 0) || 1;
                      const percent = ((value / total) * 100).toFixed(1);
                      return [`${value} 条 (${percent}%)`, item.payload.departmentName as string];
                    }}
                  />
                  <Legend verticalAlign="bottom" height={36} iconType="circle" />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>




        <div className="bg-white p-6 md:p-8 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-xl font-bold text-slate-900 mb-2">{isDateRange ? "所选日期范围内的需求趋势" : "半年需求趋势"}</h3>
          <p className="text-xs text-slate-500 mb-4">
            {isDateRange ? "按月展示所选日期内新增和完成的需求数。" : "截至所选月份的近六个月新增和完成需求数。"}
          </p>
          <div className="h-80 flex items-center justify-center">
            {trendData.length === 0 ? (
              <div className="text-xs text-slate-400">暂无趋势数据，请稍后再试或调整筛选条件。</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#64748B", fontSize: 12 }}
                    dy={10}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#64748B", fontSize: 12 }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "12px",
                      border: "none",
                      boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
                      padding: "12px",
                    }}
                    itemStyle={{ fontSize: "13px", fontWeight: 500 }}
                  />
                  <Legend wrapperStyle={{ paddingTop: "20px" }} />
                  <Line
                    type="monotone"
                    dataKey="demands"
                    name="新增需求"
                    stroke="#2563EB"
                    strokeWidth={3}
                    dot={{ r: 3, fill: "#2563EB", strokeWidth: 2, stroke: "#fff" }}
                    activeDot={{ r: 6 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="completed"
                    name="已完成"
                    stroke="#10B981"
                    strokeWidth={3}
                    dot={{ r: 3, fill: "#10B981", strokeWidth: 2, stroke: "#fff" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white p-6 md:p-8 rounded-2xl border border-slate-200 shadow-sm lg:col-span-2">
          <h3 className="text-xl font-bold text-slate-900 mb-2">月度交付产能分析</h3>
          <p className="text-xs text-slate-500 mb-4">
            以每月完成的需求数量作为交付产能的近似指标，帮助识别高峰期与淡季。
          </p>
          <div className="h-80 flex items-center justify-center">
            {trendData.length === 0 ? (
              <div className="text-xs text-slate-400">暂无产能分析数据，请稍后再试或调整筛选条件。</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData} barGap={8}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#64748B", fontSize: 12 }}
                    dy={10}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#64748B", fontSize: 12 }}
                  />
                  <Tooltip
                    cursor={{ fill: "#F8FAFC" }}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "none",
                      boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
                      padding: "12px",
                    }}
                  />
                  <Bar
                    dataKey="completed"
                    name="交付数量"
                    fill="#3B82F6"
                    radius={[6, 6, 0, 0]}
                    barSize={40}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {selectedDeptId !== "all" && (
        <div className="bg-white p-6 md:p-8 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-4 gap-3">
            <div>
              <h3 className="text-xl font-bold text-slate-900">部门成员统计</h3>
              {memberStatsMeta && (
                <div className="mt-1 space-y-1 text-xs text-slate-500">
                  <p>
                    工作量归属：{isDateRange
                      ? memberStatsMeta.monthBasisLabel.replace("月份", "日期")
                      : memberStatsMeta.monthBasisLabel}
                  </p>
                  {memberStatsMeta.monthBasis === "scheduled" &&
                    (memberStatsMeta.monthSourceCounts?.created_fallback ?? 0) > 0 && (
                      <p className="text-amber-700">
                        {(memberStatsMeta.monthSourceCounts?.created_fallback ?? 0)} 条需求缺少有效排期，
                        已按提交日期统计，其余 {(memberStatsMeta.monthSourceCounts?.scheduled ?? 0)} 条按排期日期统计。
                      </p>
                    )}
                </div>
              )}
            </div>
          </div>
          {errorMembers && (
            <div className="mb-3 text-xs text-rose-600 bg-rose-50 border border-rose-100 px-3 py-2 rounded-lg">
              {errorMembers}
            </div>
          )}
          {loadingMembers ? (
            <div className="p-4 text-sm text-slate-400">正在加载部门成员统计...</div>
          ) : memberStats.length === 0 ? (
            <div className="p-4 text-sm text-slate-400">当前部门在所选周期内暂无成员统计数据。</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs sm:text-sm">
                <thead>
                  <tr className="text-left text-slate-500 border-b border-slate-100">
                    <th className="py-2 pr-4 font-medium whitespace-nowrap">成员</th>
                    {/* 当前版本不展示成员角色列 */}
                    {/* <th className="py-2 px-4 font-medium whitespace-nowrap">角色</th> */}
                    {!memberStatsMeta?.creativeUnifiedDelivery && (
                      <th className="py-2 px-4 font-medium whitespace-nowrap">负责需求数</th>
                    )}
                    {!memberStatsMeta?.creativeUnifiedDelivery && (
                      <th className="py-2 px-4 font-medium whitespace-nowrap">已完成需求数</th>
                    )}
                    {memberDeliveryColumns.materialCount && (
                      <th className="py-2 px-4 font-medium whitespace-nowrap">素材合计</th>
                    )}
                    {memberDeliveryColumns.completedMaterialCount && (
                      <th className="py-2 px-4 font-medium whitespace-nowrap">已完成素材</th>
                    )}
                    {memberDeliveryColumns.imageMaterialCount && (
                      <th className="py-2 px-4 font-medium whitespace-nowrap">
                        {memberStatsMeta?.creativeUnifiedDelivery ? "素材需求数量" : "平面素材"}
                      </th>
                    )}
                    {memberDeliveryColumns.completedImageDemandCount && (
                      <th className="py-2 px-4 font-medium whitespace-nowrap">已完成素材需求数</th>
                    )}
                    {memberDeliveryColumns.completedImageMaterialCount && (
                      <th className="py-2 px-4 font-medium whitespace-nowrap">已完成素材数量</th>
                    )}
                    {memberDeliveryColumns.videoMaterialCount && (
                      <th className="py-2 px-4 font-medium whitespace-nowrap">
                        {memberStatsMeta?.creativeUnifiedDelivery ? "视频需求数量" : "视频数量"}
                      </th>
                    )}
                    {memberDeliveryColumns.completedVideoDemandCount && (
                      <th className="py-2 px-4 font-medium whitespace-nowrap">已完成视频需求数</th>
                    )}
                    {memberDeliveryColumns.completedVideoMaterialCount && (
                      <th className="py-2 px-4 font-medium whitespace-nowrap">已完成视频数量</th>
                    )}
                    {memberDeliveryColumns.pageCount && (
                      <th className="py-2 px-4 font-medium whitespace-nowrap">页面数量</th>
                    )}
                    {showMemberScoreColumns && (
                      <th className="py-2 px-4 font-medium whitespace-nowrap">平均评分</th>
                    )}
                    {showMemberScoreColumns && (
                      <th className="py-2 px-4 font-medium whitespace-nowrap">评分次数</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {memberStats.map((m) => (
                    <tr key={m.userId} className="border-b border-slate-50 last:border-0">
                      <td className="py-2 pr-4">
                        <div className="font-semibold text-slate-900">{m.userName}</div>
                        {m.userEmail && (
                          <div className="text-[11px] text-slate-400">{m.userEmail}</div>
                        )}
                      </td>
                      {/* 当前版本不展示成员角色列 */}
                      {/*
                      <td className="py-2 px-4 text-slate-700">
                        {m.role || <span className="text-slate-400">未设置角色</span>}
                      </td>
                      */}
                      {!memberStatsMeta?.creativeUnifiedDelivery && (
                        <td className="py-2 px-4 text-slate-700">{m.demandsAssignee}</td>
                      )}
                      {!memberStatsMeta?.creativeUnifiedDelivery && (
                        <td className="py-2 px-4 text-slate-700">{m.demandsCompleted}</td>
                      )}
                      {memberDeliveryColumns.materialCount && (
                        <td className="py-2 px-4 text-slate-700">{m.materialCount ?? 0}</td>
                      )}
                      {memberDeliveryColumns.completedMaterialCount && (
                        <td className="py-2 px-4 text-slate-700">{m.completedMaterialCount ?? 0}</td>
                      )}
                      {memberDeliveryColumns.imageMaterialCount && (
                        <td className="py-2 px-4 text-slate-700">{m.imageMaterialCount ?? 0}</td>
                      )}
                      {memberDeliveryColumns.completedImageDemandCount && (
                        <td className="py-2 px-4 text-slate-700">{m.completedImageDemandCount ?? 0}</td>
                      )}
                      {memberDeliveryColumns.completedImageMaterialCount && (
                        <td className="py-2 px-4 text-slate-700">{m.completedImageMaterialCount ?? 0}</td>
                      )}
                      {memberDeliveryColumns.videoMaterialCount && (
                        <td className="py-2 px-4 text-slate-700">{m.videoMaterialCount ?? 0}</td>
                      )}
                      {memberDeliveryColumns.completedVideoDemandCount && (
                        <td className="py-2 px-4 text-slate-700">{m.completedVideoDemandCount ?? 0}</td>
                      )}
                      {memberDeliveryColumns.completedVideoMaterialCount && (
                        <td className="py-2 px-4 text-slate-700">{m.completedVideoMaterialCount ?? 0}</td>
                      )}
                      {memberDeliveryColumns.pageCount && (
                        <td className="py-2 px-4 text-slate-700">{m.pageCount ?? 0}</td>
                      )}
                      {showMemberScoreColumns && (
                        <td className="py-2 px-4 text-slate-700">
                          {m.scoreCount > 0 ? m.scoreAvg.toFixed(2) : "-"}
                        </td>
                      )}
                      {showMemberScoreColumns && (
                        <td className="py-2 px-4 text-slate-700">{m.scoreCount}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {scoreFeatureEnabled && (
        <div className="bg-white p-6 md:p-8 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-3">
          <h3 className="text-xl font-bold text-slate-900">评分统计（按被评分人平均分）</h3>
          <p className="text-xs text-slate-500">
            服务月份 {scorePeriodLabel}{isDateRange && "（包含所选日期涉及的整月评分）"}
          </p>
        </div>


        {errorScores && (
          <div className="mb-3 text-xs text-rose-600 bg-rose-50 border border-rose-100 px-3 py-2 rounded-lg">
            {errorScores}
          </div>
        )}

        {loadingScores ? (
          <div className="p-4 text-sm text-slate-400">正在加载评分统计...</div>
        ) : scoreStats.length === 0 ? (
          <div className="p-4 text-sm text-slate-400">暂时没有符合当前筛选条件的评分数据</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm sm:text-sm text-xs" style={{ writingMode: 'horizontal-tb' }}>
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-100">
                  <th className="py-2 pr-4 font-medium whitespace-nowrap min-w-[120px]">被评分人</th>
                  <th className="py-2 px-4 font-medium whitespace-nowrap min-w-[100px]">所属部门</th>
                  <th className="py-2 px-4 font-medium whitespace-nowrap min-w-[80px]">平均分</th>
                  <th className="py-2 px-4 font-medium whitespace-nowrap min-w-[80px]">评分次数</th>
                </tr>
              </thead>
              <tbody>
                {scoreStats.map((item) => (
                  <tr
                    key={item.targetUserId}
                    className="border-b border-slate-50 last:border-0 hover:bg-slate-50 cursor-pointer"
                    onClick={() => handleOpenUserDetail(item)}
                  >
                    <td className="py-2 pr-4">
                      <div className="font-semibold text-slate-900">{item.targetUserName}</div>
                      {item.targetUserEmail && (
                        <div className="text-xs text-slate-400">{item.targetUserEmail}</div>
                      )}
                    </td>
                    <td className="py-2 px-4 text-slate-700">
                      {item.departmentName || <span className="text-slate-400">未分配部门</span>}
                    </td>
                    <td className="py-2 px-4 font-semibold text-indigo-600">
                      {item.avgScore.toFixed(2)}
                    </td>
                    <td className="py-2 px-4 text-slate-700">{item.recordsCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        </div>
      )}

      {detailOpen && (
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/40">
          <button
            type="button"
            className="absolute inset-0 cursor-pointer"
            onClick={() => {
              setDetailOpen(false);
              setDetailError(null);
              setDetailRecords([]);
            }}
          />
          <div className="relative z-50 w-full sm:max-w-3xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-6 sm:p-8 max-h-[80vh] overflow-y-auto">
            <div className="flex justify-between items-start gap-4 mb-4">
              <div>
                <h4 className="text-lg font-bold text-slate-900">
                  {detailUser?.name || "评分明细"}
                </h4>
                <p className="mt-1 text-xs text-slate-500 flex flex-wrap gap-2">
                  {detailUser?.departmentName && <span>{detailUser.departmentName}</span>}
                  {detailUser?.email && <span className="text-slate-400">· {detailUser.email}</span>}
                  <span className="text-slate-400">· {scorePeriodLabel} 评分周期</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDetailOpen(false);
                  setDetailError(null);
                  setDetailRecords([]);
                }}
                className="text-xs text-slate-400 hover:text-slate-600"
              >
                关闭
              </button>
            </div>

            {detailError && (
              <div className="mb-3 text-xs text-rose-600 bg-rose-50 border border-rose-100 px-3 py-2 rounded-lg">
                {detailError}
              </div>
            )}

            {detailLoading ? (
              <div className="py-6 text-sm text-slate-400">正在加载评分明细...</div>
            ) : detailRecords.length === 0 ? (
              <div className="py-6 text-sm text-slate-400">该同事在当前筛选条件下暂无评分记录。</div>
            ) : (
              <div className="space-y-4">
                {detailRecords.map((record) => (
                  <div
                    key={record.id}
                    className="border border-slate-100 rounded-2xl p-4 bg-slate-50/40"
                  >
                    <div className="flex justify-between items-center mb-2">
                      <div>
                        <div className="text-xs font-semibold text-slate-700">
                          {record.scorerEmail ? `来自：${record.scorerName}` : record.scorerName || "匿名评分"}
                        </div>
                        {record.scorerEmail && (
                          <div className="text-[11px] text-slate-400">{record.scorerEmail}</div>
                        )}
                      </div>
                      <div className="text-sm font-bold text-indigo-600">
                        平均 {record.avgScore.toFixed(2)} 分
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {Object.entries(record.scores).map(([label, value]) => (
                        <span
                          key={label}
                          className="inline-flex items-center px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] text-slate-700"
                        >
                          <span className="mr-1 text-slate-500">{label}：</span>
                          <span className="font-semibold text-slate-900">{value}</span>
                        </span>
                      ))}
                    </div>
                    {record.comment && (
                      <p className="mt-3 text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                        {record.comment}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2 text-[10px] text-slate-500">
                      <span>服务月份 {formatMonth(record.period)}</span>
                      {record.createdAt && <span>提交时间 {record.createdAt}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
