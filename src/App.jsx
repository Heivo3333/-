import React, { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseAnonKey);

const ADMIN_NAME = "طاهر بن عياد";
const DEFAULT_ADMIN_PIN = "7686";
const DEFAULT_NURSE_PIN = "0000";
const DEFAULT_CLINIC_RENT = 7000;
const DEFAULT_NURSE_SALARY = 0;

const DOCTOR_WITHDRAWAL_OPTIONS = [
  { value: "cash", label: "سحب كاش" },
  { value: "card", label: "سحب بطاقة" },
  { value: "public", label: "سحب جهات عامة" },
];

const EXPENSE_CATEGORY_OPTIONS = [
  "المواد",
  "الصيانة",
  "مصروفات",
  "مصاريف عامة للعيادة",
];

const INITIAL_NURSES = [
  { name: "أمل", pin: DEFAULT_NURSE_PIN, salary: DEFAULT_NURSE_SALARY, active: true },
  { name: "سارة", pin: DEFAULT_NURSE_PIN, salary: DEFAULT_NURSE_SALARY, active: true },
  { name: "مريم", pin: DEFAULT_NURSE_PIN, salary: DEFAULT_NURSE_SALARY, active: true },
  { name: "نور", pin: DEFAULT_NURSE_PIN, salary: DEFAULT_NURSE_SALARY, active: true },
];

const REMOVED_DEFAULT_DOCTORS = [
  "الحسين برنوس",
  "إبتهال الجنايري",
  "ابتسام الجنايري",
];

const INITIAL_DOCTORS = [
  { id: null, name: "طاهر بن عياد", sharePercent: 40 },
  { id: null, name: "أحمد الساعدي", sharePercent: 40 },
  { id: null, name: "عمر بن حاتم", sharePercent: 40 },
  { id: null, name: "أحمد الزيات", sharePercent: 40 },
  { id: null, name: "تسنيم", sharePercent: 40 },
];

const DOCTOR_PALETTE = [
  "#991b1b",
  "#be123c",
  "#0f766e",
  "#b45309",
  "#1d4ed8",
  "#7f1d1d",
  "#0d9488",
  "#9f1239",
];

const ADMIN_PIN_STORAGE_KEY = "clinic_admin_pin_v1";
const RENT_STORAGE_KEY = "clinic_monthly_rent_v1";
const LAB_FEES_STORAGE_KEY = "clinic_doctor_lab_fees_v2";
const NURSES_STORAGE_KEY = "clinic_nurses_v3";
const DELETED_NURSES_STORAGE_KEY = "clinic_deleted_nurses_v3";
const DOCTORS_STORAGE_KEY = "clinic_doctors_v3";
const DELETED_DOCTORS_STORAGE_KEY = "clinic_deleted_doctors_v3";

const TABLES = {
  REVENUES: "revenues",
  EXPENSES: "expenses",
  NURSE_WITHDRAWALS: "nurse_withdrawals",
  DOCTORS: "doctors",
  MONTHLY_SETTINGS: "clinic_monthly_settings",
};

function cleanDoctorTitle(name = "") {
  return name
    .replace(/^(د\.?\s*|دكتور\s*|الدكتور\s*)/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeArabicName(name = "") {
  return cleanDoctorTitle(name)
    .replace(/[إأآا]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

function isAdminUser(name = "") {
  return normalizeArabicName(name) === normalizeArabicName(ADMIN_NAME);
}

function isRemovedDefaultDoctor(name = "") {
  const norm = normalizeArabicName(name);
  return REMOVED_DEFAULT_DOCTORS.some((x) => normalizeArabicName(x) === norm);
}

function getWithdrawalTypeLabel(type = "cash") {
  if (type === "card") return "بطاقة";
  if (type === "public") return "جهات عامة";
  return "كاش";
}

function loadAdminPin() {
  try {
    const saved = localStorage.getItem(ADMIN_PIN_STORAGE_KEY);
    return saved && saved.trim().length >= 4 ? saved.trim() : DEFAULT_ADMIN_PIN;
  } catch {
    return DEFAULT_ADMIN_PIN;
  }
}

function loadClinicRent() {
  try {
    const saved = localStorage.getItem(RENT_STORAGE_KEY);
    if (saved === null) return DEFAULT_CLINIC_RENT;
    const num = Number(saved);
    return Number.isNaN(num) || num < 0 ? DEFAULT_CLINIC_RENT : num;
  } catch {
    return DEFAULT_CLINIC_RENT;
  }
}

function normalizeLabEntry(entry) {
  if (entry && typeof entry === "object") {
    const cash = Number(entry.cash) || 0;
    const card = Number(entry.card) || 0;
    const publicLab = Number(entry.publicLab ?? entry.public) || 0;
    return { cash, card, publicLab, total: cash + card + publicLab };
  }
  const single = Number(entry) || 0;
  return { cash: single, card: 0, publicLab: 0, total: single };
}

function loadLabFees() {
  try {
    const raw = localStorage.getItem(LAB_FEES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const normalized = {};
    for (const [k, v] of Object.entries(parsed)) {
      const e = normalizeLabEntry(v);
      normalized[k] = { cash: e.cash, card: e.card, publicLab: e.publicLab };
    }
    return normalized;
  } catch {
    return {};
  }
}

function loadNurses() {
  try {
    const raw = localStorage.getItem(NURSES_STORAGE_KEY);
    if (!raw) return INITIAL_NURSES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return INITIAL_NURSES;
    return parsed.map((n) => ({
      name: n.name,
      pin: n.pin || DEFAULT_NURSE_PIN,
      salary: Number(n.salary) || 0,
      active: n.active !== false,
    }));
  } catch {
    return INITIAL_NURSES;
  }
}

function loadDeletedNurses() {
  try {
    const raw = localStorage.getItem(DELETED_NURSES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadDeletedDoctors() {
  try {
    const raw = localStorage.getItem(DELETED_DOCTORS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const base = Array.isArray(parsed) ? parsed : [];
    const merged = [...base];
    for (const rem of REMOVED_DEFAULT_DOCTORS) {
      if (
        !merged.some((m) => normalizeArabicName(m) === normalizeArabicName(rem))
      ) {
        merged.push(rem);
      }
    }
    return merged;
  } catch {
    return [...REMOVED_DEFAULT_DOCTORS];
  }
}

function loadDoctors() {
  const deletedList = loadDeletedDoctors();
  try {
    const raw = localStorage.getItem(DOCTORS_STORAGE_KEY);
    if (!raw) return INITIAL_DOCTORS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_DOCTORS;
    const cleaned = parsed
      .map((d) => ({
        id: d.id || null,
        name: cleanDoctorTitle(d.name || d.doctor_name || "طبيب"),
        sharePercent: Number(d.sharePercent ?? d.share_percent ?? 40) || 40,
      }))
      .filter(
        (d) =>
          d.name &&
          !isRemovedDefaultDoctor(d.name) &&
          !deletedList.some(
            (del) => normalizeArabicName(del) === normalizeArabicName(d.name)
          )
      );
    return cleaned.length > 0 ? cleaned : INITIAL_DOCTORS;
  } catch {
    return INITIAL_DOCTORS;
  }
}

function getClinicAccountingDate(now = new Date()) {
  const adjusted = new Date(now);
  if (adjusted.getHours() < 9) {
    adjusted.setDate(adjusted.getDate() - 1);
  }
  const year = adjusted.getFullYear();
  const month = String(adjusted.getMonth() + 1).padStart(2, "0");
  const day = String(adjusted.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatMonthOnly(monthPrefix = "") {
  const parts = String(monthPrefix).split("-");
  const rawMonth = parts.length === 2 ? parts[1] : parts[0];
  const num = Number(rawMonth);
  if (!num || num < 1 || num > 12) return rawMonth || "";
  return String(num);
}

function getMonthDateRange(monthPrefix) {
  const [yearStr, monthStr] = monthPrefix.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const lastDay = new Date(year, month, 0).getDate();
  return {
    start: `${monthPrefix}-01`,
    end: `${monthPrefix}-${String(lastDay).padStart(2, "0")}`,
    lastDay,
  };
}

function isLastThreeDaysOfMonth(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return d >= lastDay - 2;
}

function formatNumber(val) {
  const num = Number(val) || 0;
  return Number.isInteger(num)
    ? num.toLocaleString("en-US")
    : num.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function computeDoctorCalculation({
  cash,
  regularCard,
  publicEntities,
  labCash = 0,
  labCard = 0,
  labPublic = 0,
  withdrawCash = 0,
  withdrawCard = 0,
  withdrawPublic = 0,
  shareRate,
}) {
  const netCashAfterLab = Math.max(0, (Number(cash) || 0) - (Number(labCash) || 0));
  const netCardAfterLab = Math.max(
    0,
    (Number(regularCard) || 0) - (Number(labCard) || 0)
  );
  const publicNetAfterClinicCut = (Number(publicEntities) || 0) * 0.95;
  const netPublicAfterLab = Math.max(
    0,
    publicNetAfterClinicCut - (Number(labPublic) || 0)
  );

  const shareCash = netCashAfterLab * shareRate;
  const shareCard = netCardAfterLab * shareRate;
  const sharePublic = netPublicAfterLab * shareRate;
  const totalShare = shareCash + shareCard + sharePublic;

  const salaryCash = shareCash - (Number(withdrawCash) || 0);
  const salaryCard = shareCard - (Number(withdrawCard) || 0);
  const salaryPublic = sharePublic - (Number(withdrawPublic) || 0);
  const salary = salaryCash + salaryCard + salaryPublic;

  return {
    netCashAfterLab,
    netCardAfterLab,
    netPublicAfterLab,
    netRevenueAfterLab: netCashAfterLab + netCardAfterLab + netPublicAfterLab,
    shareCash,
    shareCard,
    sharePublic,
    totalShare,
    salaryCash,
    salaryCard,
    salaryPublic,
    salary,
  };
}

function computeRowTotalRevenue(row) {
  return (
    (Number(row.cash_amount) || 0) +
    (Number(row.card_amount) || 0) +
    (Number(row.unit_amount) || 0)
  );
}

function ClinicLogo({ sizeClass = "h-16 w-16", roundedClass = "rounded-xl" }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <div
        className={`${sizeClass} ${roundedClass} aspect-square bg-red-50 border border-red-200 flex flex-col items-center justify-center text-red-900 shrink-0 select-none`}
        aria-label="شعار العيادة"
      >
        <span className="text-sm font-extrabold leading-none">الهلال</span>
        <span className="text-[10px] font-bold text-red-700 mt-0.5">
          الأسنان
        </span>
      </div>
    );
  }

  return (
    <img
      src="/logo.png?v=3"
      alt="شعار العيادة"
      onError={() => setImgFailed(true)}
      className={`${sizeClass} ${roundedClass} aspect-square object-contain border border-red-200 bg-white p-0.5 shrink-0`}
    />
  );
}

function HamburgerIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="18" x2="21" y2="18" />
    </svg>
  );
}

function AnnualChartView({
  year,
  doctorsComparison,
  monthlySeries,
  selectedDoctorKey,
  onSelectDoctorKey,
  allDoctorsKey,
}) {
  const maxDoctorVal = Math.max(
    1,
    ...doctorsComparison.map((d) => Number(d.total) || 0)
  );
  const maxMonthVal = Math.max(
    1,
    ...monthlySeries.map((m) => Number(m.value) || 0)
  );

  const totalYearRevenues = doctorsComparison.reduce(
    (sum, d) => sum + (Number(d.total) || 0),
    0
  );

  const svgWidth = 720;
  const svgHeight = 250;
  const padLeft = 56;
  const padRight = 20;
  const padTop = 24;
  const padBottom = 38;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const points = monthlySeries.map((item, idx) => {
    const x =
      monthlySeries.length > 1
        ? padLeft + (idx / (monthlySeries.length - 1)) * plotW
        : padLeft + plotW / 2;
    const ratio = (Number(item.value) || 0) / maxMonthVal;
    const y = padTop + plotH - ratio * plotH;
    return { ...item, x, y };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(
          padTop + plotH
        ).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : "";

  const activeLabel =
    selectedDoctorKey === allDoctorsKey
      ? "جميع الأطباء"
      : doctorsComparison.find((d) => d.key === selectedDoctorKey)?.name ||
        "طبيب";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white p-5 rounded-xl border border-red-100 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-red-950">
                مقارنة إيرادات الأطباء (سنة {year})
              </h3>
              <p className="text-xs text-slate-500">
                مقارنة إجمالي إيراد كل طبيب خلال السنة ونسبة مساهمته
              </p>
            </div>
            <span className="text-xs font-bold bg-red-50 text-red-800 border border-red-200 px-2.5 py-1 rounded-lg">
              الإجمالي: {formatNumber(totalYearRevenues)}
            </span>
          </div>

          <div className="space-y-3">
            {doctorsComparison.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">
                لا توجد إيرادات مسجلة في هذه السنة بعد.
              </p>
            ) : (
              doctorsComparison.map((doc, idx) => {
                const pct = Math.round(
                  ((Number(doc.total) || 0) / maxDoctorVal) * 100
                );
                const shareOfAll =
                  totalYearRevenues > 0
                    ? (
                        ((Number(doc.total) || 0) / totalYearRevenues) *
                        100
                      ).toFixed(1)
                    : "0.0";
                const color = DOCTOR_PALETTE[idx % DOCTOR_PALETTE.length];

                return (
                  <div key={doc.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800">
                        {doc.name}
                      </span>
                      <span className="text-slate-600 font-semibold">
                        {formatNumber(doc.total)}{" "}
                        <span className="text-[11px] text-slate-400">
                          ({shareOfAll}%)
                        </span>
                      </span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-red-50 overflow-hidden border border-red-100">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.max(pct, doc.total > 0 ? 3 : 0)}%`,
                          backgroundColor: color,
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-red-100 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-red-950">
                الرسم البياني على مدار السنة ({year})
              </h3>
              <p className="text-xs text-slate-500">
                تطور الإيرادات من الشهر 1 إلى الشهر 12 — {activeLabel}
              </p>
            </div>

            <select
              value={selectedDoctorKey}
              onChange={(e) => onSelectDoctorKey(e.target.value)}
              className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold bg-white text-red-950 focus:outline-none focus:border-red-600"
            >
              <option value={allDoctorsKey}>جميع الأطباء</option>
              {doctorsComparison.map((doc) => (
                <option key={doc.key} value={doc.key}>
                  {doc.name}
                </option>
              ))}
            </select>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full min-w-[460px] h-60 select-none"
              role="img"
              aria-label="رسم بياني سنوي للإيرادات"
            >
              <defs>
                <linearGradient id="annualAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#b91c1c" stopOpacity="0.26" />
                  <stop offset="100%" stopColor="#b91c1c" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
                const y = padTop + plotH - tick * plotH;
                const val = Math.round(maxMonthVal * tick);
                return (
                  <g key={tick}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={svgWidth - padRight}
                      y2={y}
                      stroke="#fee2e2"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px]"
                    >
                      {formatNumber(val)}
                    </text>
                  </g>
                );
              })}

              {areaPath && <path d={areaPath} fill="url(#annualAreaGrad)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#b91c1c"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {points.map((pt) => (
                <g key={pt.monthNum}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="4.2"
                    fill="#ffffff"
                    stroke="#b91c1c"
                    strokeWidth="2.4"
                  />
                  {pt.value > 0 && (
                    <text
                      x={pt.x}
                      y={Math.max(14, pt.y - 8)}
                      textAnchor="middle"
                      className="fill-red-950 text-[9px] font-bold"
                    >
                      {formatNumber(pt.value)}
                    </text>
                  )}
                  <text
                    x={pt.x}
                    y={svgHeight - 12}
                    textAnchor="middle"
                    className="fill-slate-600 text-[11px] font-semibold"
                  >
                    {pt.monthNum}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>
      </div>

      <div className="bg-white p-5 rounded-xl border border-red-100 shadow-sm overflow-x-auto">
        <div className="mb-4">
          <h3 className="text-base font-bold text-red-950">
            إيراد كل طبيب على مدار السنة ({year}) — الأشهر 1 إلى 12
          </h3>
          <p className="text-xs text-slate-500">
            تفصيل إيرادات كل طبيب في كل شهر مع الإجمالي السنوي لكل طبيب
          </p>
        </div>

        <table className="w-full text-right text-xs border-collapse min-w-[820px]">
          <thead>
            <tr className="border-b border-red-100 bg-red-50/60 text-red-950">
              <th className="py-2.5 px-3 font-bold">الطبيب</th>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                <th key={m} className="py-2.5 px-2 text-center font-bold">
                  {m}
                </th>
              ))}
              <th className="py-2.5 px-3 text-center font-bold text-red-800">
                إجمالي السنة
              </th>
            </tr>
          </thead>
          <tbody>
            {doctorsComparison.length === 0 ? (
              <tr>
                <td colSpan={14} className="text-center py-6 text-slate-400">
                  لا توجد بيانات سنوية متاحة حالياً.
                </td>
              </tr>
            ) : (
              doctorsComparison.map((doc) => (
                <tr
                  key={doc.key}
                  className="border-b border-red-50 hover:bg-red-50/30"
                >
                  <td className="py-2.5 px-3 font-bold text-slate-800 whitespace-nowrap">
                    {doc.name}
                  </td>
                  {doc.months.map((val, i) => (
                    <td
                      key={i}
                      className="py-2.5 px-2 text-center text-slate-700"
                    >
                      {formatNumber(val)}
                    </td>
                  ))}
                  <td className="py-2.5 px-3 text-center font-bold text-red-800 bg-red-50/60">
                    {formatNumber(doc.total)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {doctorsComparison.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-red-200 bg-red-50/60 font-bold text-red-950">
                <td className="py-2.5 px-3">إجمالي كل شهر</td>
                {monthlySeries.map((m) => (
                  <td key={m.monthNum} className="py-2.5 px-2 text-center">
                    {formatNumber(m.allDoctorsValue)}
                  </td>
                ))}
                <td className="py-2.5 px-3 text-center text-red-800">
                  {formatNumber(totalYearRevenues)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

export default function App() {
  const [adminPin, setAdminPin] = useState(() => loadAdminPin());
  const [clinicRent, setClinicRent] = useState(() => loadClinicRent());
  const [rentInput, setRentInput] = useState(() => String(loadClinicRent()));
  const [rentMessage, setRentMessage] = useState("");

  const [labFeesByMonthDoctor, setLabFeesByMonthDoctor] = useState(() =>
    loadLabFees()
  );
  const [labCashInput, setLabCashInput] = useState("");
  const [labCardInput, setLabCardInput] = useState("");
  const [labPublicInput, setLabPublicInput] = useState("");
  const [labSavedMessage, setLabSavedMessage] = useState("");
  const [copyMessage, setCopyMessage] = useState("");

  const [nurses, setNurses] = useState(() => loadNurses());
  const [salaryEdits, setSalaryEdits] = useState(() => {
    const map = {};
    for (const n of loadNurses()) {
      map[n.name] = String(n.salary ?? 0);
    }
    return map;
  });

  const [deletedNurses, setDeletedNurses] = useState(() => loadDeletedNurses());
  const [deletedDoctors, setDeletedDoctors] = useState(() => loadDeletedDoctors());
  const [doctors, setDoctors] = useState(() => loadDoctors());

  const [adminTab, setAdminTab] = useState("overview");
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [isRentModalOpen, setIsRentModalOpen] = useState(false);

  const menuRef = useRef(null);

  const [role, setRole] = useState(() => {
    const savedRole = localStorage.getItem("clinic_role") || "";
    const savedStaff = localStorage.getItem("clinic_staff") || "";
    if (savedRole === "admin" && !isAdminUser(savedStaff)) return "";
    if (savedRole === "nurse") {
      const currentDeleted = loadDeletedNurses();
      const currentList = loadNurses();
      const isDeleted = currentDeleted.some(
        (dn) => normalizeArabicName(dn) === normalizeArabicName(savedStaff)
      );
      const found = currentList.find(
        (n) => normalizeArabicName(n.name) === normalizeArabicName(savedStaff)
      );
      if (isDeleted || !found || found.active === false) return "";
    }
    return savedRole;
  });

  const [staffName, setStaffName] = useState(
    () => localStorage.getItem("clinic_staff") || "أمل"
  );
  const [pinInput, setPinInput] = useState("");
  const [loginError, setLoginError] = useState("");

  const [accountingDate, setAccountingDate] = useState(() =>
    getClinicAccountingDate()
  );
  const [selectedAdminMonth, setSelectedAdminMonth] = useState(() =>
    getClinicAccountingDate().slice(0, 7)
  );

  const isNurse = role === "nurse";
  const isAdmin = role === "admin" && isAdminUser(staffName);
  const activeMonthPrefix = isAdmin
    ? selectedAdminMonth
    : accountingDate.slice(0, 7);
  const displayMonthOnly = formatMonthOnly(activeMonthPrefix);
  const activeYear = String(activeMonthPrefix || "").split("-")[0] || "2026";

  const showLastThreeDaysLabReminder =
    isAdmin && isLastThreeDaysOfMonth(getClinicAccountingDate());

  const [revenues, setRevenues] = useState([]);
  const [yearRevenues, setYearRevenues] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [nurseWithdrawals, setNurseWithdrawals] = useState([]);
  const [loading, setLoading] = useState(false);

  const [selectedDoctorReport, setSelectedDoctorReport] = useState("");
  const [chartDoctorFilter, setChartDoctorFilter] = useState("__ALL__");

  const [editingRevenueId, setEditingRevenueId] = useState(null);
  const [revForm, setRevForm] = useState(() => ({
    doctor_name: loadDoctors()[0]?.name || "طاهر بن عياد",
    cash_amount: "",
    card_amount: "",
    unit_amount: "",
    withdrawal_amount: "",
    withdrawal_type: "cash",
    notes: "",
  }));

  const [nurseWithdrawalForm, setNurseWithdrawalForm] = useState(() => ({
    nurse_name: localStorage.getItem("clinic_staff") || "أمل",
    amount: "",
    notes: "",
  }));

  const [expenseForm, setExpenseForm] = useState(() => ({
    category: EXPENSE_CATEGORY_OPTIONS[0],
    amount: "",
    notes: "",
  }));

  const [passwordForm, setPasswordForm] = useState({
    currentPin: "",
    newPin: "",
    confirmPin: "",
  });
  const [passwordMessage, setPasswordMessage] = useState({ type: "", text: "" });

  const [newNurseForm, setNewNurseForm] = useState({
    name: "",
    salary: "",
  });
  const [nurseAdminMessage, setNurseAdminMessage] = useState({
    type: "",
    text: "",
  });

  const [newDoctorForm, setNewDoctorForm] = useState({
    name: "",
    sharePercent: "40",
  });
  const [doctorAdminMessage, setDoctorAdminMessage] = useState({
    type: "",
    text: "",
  });

  const activeNursesWithSalary = useMemo(
    () =>
      nurses.filter(
        (n) =>
          n.active !== false &&
          !deletedNurses.some(
            (dn) => normalizeArabicName(dn) === normalizeArabicName(n.name)
          )
      ),
    [nurses, deletedNurses]
  );

  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    setSalaryEdits((prev) => {
      const next = { ...prev };
      for (const n of nurses) {
        if (next[n.name] === undefined) {
          next[n.name] = String(n.salary ?? 0);
        }
      }
      return next;
    });
  }, [nurses]);

  useEffect(() => {
    if (!selectedDoctorReport && doctors.length > 0) {
      setSelectedDoctorReport(doctors[0].name);
    } else if (
      selectedDoctorReport &&
      !doctors.some(
        (d) =>
          normalizeArabicName(d.name) === normalizeArabicName(selectedDoctorReport)
      )
    ) {
      setSelectedDoctorReport(doctors[0]?.name || "");
    }
  }, [doctors, selectedDoctorReport]);

  useEffect(() => {
    setExpenseForm((prev) => {
      if (EXPENSE_CATEGORY_OPTIONS.includes(prev.category)) {
        return prev;
      }
      return { ...prev, category: EXPENSE_CATEGORY_OPTIONS[0] };
    });
  }, []);

  useEffect(() => {
    if (activeNursesWithSalary.length === 0) return;
    setNurseWithdrawalForm((prev) => {
      const exists = activeNursesWithSalary.some(
        (n) => normalizeArabicName(n.name) === normalizeArabicName(prev.nurse_name)
      );
      if (exists) return prev;
      const currentStaffMatch = activeNursesWithSalary.find(
        (n) => normalizeArabicName(n.name) === normalizeArabicName(staffName)
      );
      return {
        ...prev,
        nurse_name: currentStaffMatch?.name || activeNursesWithSalary[0].name,
      };
    });
  }, [activeNursesWithSalary, staffName]);

  useEffect(() => {
    const key = `${activeMonthPrefix}__${normalizeArabicName(selectedDoctorReport)}`;
    const entry = normalizeLabEntry(labFeesByMonthDoctor[key]);
    setLabCashInput(entry.cash > 0 ? String(entry.cash) : "");
    setLabCardInput(entry.card > 0 ? String(entry.card) : "");
    setLabPublicInput(entry.publicLab > 0 ? String(entry.publicLab) : "");
    setLabSavedMessage("");
    setCopyMessage("");
  }, [activeMonthPrefix, selectedDoctorReport, labFeesByMonthDoctor]);

  useEffect(() => {
    localStorage.setItem(ADMIN_PIN_STORAGE_KEY, adminPin);
  }, [adminPin]);

  useEffect(() => {
    localStorage.setItem(RENT_STORAGE_KEY, String(clinicRent));
  }, [clinicRent]);

  useEffect(() => {
    localStorage.setItem(
      LAB_FEES_STORAGE_KEY,
      JSON.stringify(labFeesByMonthDoctor)
    );
  }, [labFeesByMonthDoctor]);

  useEffect(() => {
    localStorage.setItem(NURSES_STORAGE_KEY, JSON.stringify(nurses));
  }, [nurses]);

  useEffect(() => {
    localStorage.setItem(
      DELETED_NURSES_STORAGE_KEY,
      JSON.stringify(deletedNurses)
    );
  }, [deletedNurses]);

  useEffect(() => {
    localStorage.setItem(
      DELETED_DOCTORS_STORAGE_KEY,
      JSON.stringify(deletedDoctors)
    );
  }, [deletedDoctors]);

  useEffect(() => {
    localStorage.setItem(DOCTORS_STORAGE_KEY, JSON.stringify(doctors));
  }, [doctors]);

  useEffect(() => {
    const timer = setInterval(() => {
      const latestDate = getClinicAccountingDate();
      setAccountingDate((prev) => (prev !== latestDate ? latestDate : prev));
    }, 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!role) return;
    fetchAllData();
  }, [role, isAdmin, staffName, activeMonthPrefix]);

  async function syncMonthlySettingsToSupabase(
    monthKey,
    nextRent,
    nextAllLabFees
  ) {
    try {
      const monthLabMap = {};
      for (const [compoundKey, val] of Object.entries(nextAllLabFees)) {
        const [mPrefix, docKey] = compoundKey.split("__");
        if (mPrefix === monthKey && docKey) {
          const entry = normalizeLabEntry(val);
          monthLabMap[docKey] = {
            cash: entry.cash,
            card: entry.card,
            publicLab: entry.publicLab,
          };
        }
      }

      await supabase.from(TABLES.MONTHLY_SETTINGS).upsert(
        [
          {
            month_key: monthKey,
            clinic_rent: Number(nextRent) || 0,
            doctor_lab_fees: monthLabMap,
            updated_at: new Date().toISOString(),
          },
        ],
        { onConflict: "month_key" }
      );
    } catch (err) {
      console.error("Error syncing monthly settings:", err);
    }
  }

  async function fetchAllData() {
    setLoading(true);
    try {
      const { data: docData, error: docErr } = await supabase
        .from(TABLES.DOCTORS)
        .select("*");

      if (!docErr && docData && docData.length > 0) {
        const dbMapped = docData
          .map((d) => ({
            id: d.id || null,
            name: cleanDoctorTitle(d.name || d.doctor_name || "طبيب"),
            sharePercent: Number(d.share_percent ?? d.sharePercent ?? 40) || 40,
          }))
          .filter(
            (d) =>
              d.name &&
              !isRemovedDefaultDoctor(d.name) &&
              !deletedDoctors.some(
                (del) => normalizeArabicName(del) === normalizeArabicName(d.name)
              )
          );

        setDoctors((prev) => {
          const merged = [...dbMapped];
          for (const localDoc of prev) {
            const isDel =
              isRemovedDefaultDoctor(localDoc.name) ||
              deletedDoctors.some(
                (del) =>
                  normalizeArabicName(del) === normalizeArabicName(localDoc.name)
              );
            const exists = merged.some(
              (m) =>
                normalizeArabicName(m.name) === normalizeArabicName(localDoc.name)
            );
            if (!isDel && !exists) {
              merged.push(localDoc);
            }
          }
          if (merged.length > 0) {
            setRevForm((rf) => ({
              ...rf,
              doctor_name: merged.some((x) => x.name === rf.doctor_name)
                ? rf.doctor_name
                : merged[0].name,
            }));
            return merged;
          }
          return prev;
        });
      }

      if (isAdmin) {
        const { data: settingsRow, error: settingsErr } = await supabase
          .from(TABLES.MONTHLY_SETTINGS)
          .select("*")
          .eq("month_key", activeMonthPrefix)
          .maybeSingle();

        if (!settingsErr && settingsRow) {
          if (
            settingsRow.clinic_rent !== undefined &&
            settingsRow.clinic_rent !== null
          ) {
            const dbRent = Number(settingsRow.clinic_rent) || 0;
            setClinicRent(dbRent);
            setRentInput(String(dbRent));
          }
          if (
            settingsRow.doctor_lab_fees &&
            typeof settingsRow.doctor_lab_fees === "object"
          ) {
            setLabFeesByMonthDoctor((prev) => {
              const updated = { ...prev };
              for (const [docKey, feeVal] of Object.entries(
                settingsRow.doctor_lab_fees
              )) {
                const entry = normalizeLabEntry(feeVal);
                updated[`${activeMonthPrefix}__${docKey}`] = {
                  cash: entry.cash,
                  card: entry.card,
                  publicLab: entry.publicLab,
                };
              }
              return updated;
            });
          }
        }
      }

      const { start, end } = getMonthDateRange(activeMonthPrefix);

      let revQuery = supabase
        .from(TABLES.REVENUES)
        .select("*")
        .gte("accounting_date", start)
        .lte("accounting_date", end)
        .order("accounting_date", { ascending: false })
        .order("actual_timestamp", { ascending: false });

      if (!isAdmin) {
        revQuery = revQuery.eq("entered_by_name", staffName.trim());
      }

      const { data: revData, error: revErr } = await revQuery;
      if (revErr) {
        console.error("Error loading revenues:", revErr);
      } else if (revData) {
        const monthOnly = revData.filter((row) =>
          String(row.accounting_date || "").startsWith(activeMonthPrefix)
        );
        const filtered = isAdmin
          ? monthOnly
          : monthOnly.filter(
              (row) =>
                normalizeArabicName(row.entered_by_name || "") ===
                normalizeArabicName(staffName)
            );
        setRevenues(filtered);
      }

      if (isAdmin) {
        const yearStart = `${activeYear}-01-01`;
        const yearEnd = `${activeYear}-12-31`;
        const { data: yearRevData, error: yearRevErr } = await supabase
          .from(TABLES.REVENUES)
          .select("*")
          .gte("accounting_date", yearStart)
          .lte("accounting_date", yearEnd);

        if (!yearRevErr && yearRevData) {
          setYearRevenues(
            yearRevData.filter((row) =>
              String(row.accounting_date || "").startsWith(`${activeYear}-`)
            )
          );
        }

        const { data: expData, error: expErr } = await supabase
          .from(TABLES.EXPENSES)
          .select("*")
          .gte("accounting_date", start)
          .lte("accounting_date", end)
          .order("accounting_date", { ascending: false })
          .order("actual_timestamp", { ascending: false });
        if (!expErr && expData) {
          setExpenses(
            expData.filter((row) =>
              String(row.accounting_date || "").startsWith(activeMonthPrefix)
            )
          );
        }

        const { data: nwData, error: nwErr } = await supabase
          .from(TABLES.NURSE_WITHDRAWALS)
          .select("*")
          .gte("accounting_date", start)
          .lte("accounting_date", end);
        if (!nwErr && nwData) {
          setNurseWithdrawals(
            nwData.filter((row) =>
              String(row.accounting_date || "").startsWith(activeMonthPrefix)
            )
          );
        }
      }
    } catch (err) {
      console.error("Error loading clinic data:", err);
    } finally {
      setLoading(false);
    }
  }

  function handleLogin(e) {
    e.preventDefault();
    const cleanName = staffName.trim();
    const cleanPin = pinInput.trim();

    if (!cleanName) {
      setLoginError("يرجى إدخال الاسم");
      return;
    }

    if (cleanPin === adminPin) {
      if (!isAdminUser(cleanName)) {
        setLoginError(`صلاحية المدير مخصصة لـ ${ADMIN_NAME} فقط`);
        return;
      }
      setRole("admin");
      setStaffName(ADMIN_NAME);
      localStorage.setItem("clinic_role", "admin");
      localStorage.setItem("clinic_staff", ADMIN_NAME);
      setPinInput("");
      setLoginError("");
      return;
    }

    const isDeleted = deletedNurses.some(
      (dn) => normalizeArabicName(dn) === normalizeArabicName(cleanName)
    );
    if (isDeleted) {
      setLoginError("تم مسح هذا الحساب ولا يمكنه تسجيل الدخول مرة أخرى");
      return;
    }

    const matchedNurse = nurses.find(
      (n) => normalizeArabicName(n.name) === normalizeArabicName(cleanName)
    );

    if (!matchedNurse) {
      setLoginError("الاسم أو كلمة السر غير صحيحة");
      return;
    }

    if (matchedNurse.active === false) {
      setLoginError("هذا الحساب موقوف حالياً ولا يمكنه تسجيل الدخول");
      return;
    }

    if (matchedNurse.pin === cleanPin) {
      setRole("nurse");
      setStaffName(matchedNurse.name);
      setNurseWithdrawalForm((prev) => ({
        ...prev,
        nurse_name: matchedNurse.name,
      }));
      localStorage.setItem("clinic_role", "nurse");
      localStorage.setItem("clinic_staff", matchedNurse.name);
      setPinInput("");
      setLoginError("");
      return;
    }

    setLoginError("الاسم أو كلمة السر غير صحيحة");
  }

  function handleLogout() {
    setRole("");
    setPinInput("");
    setEditingRevenueId(null);
    setIsMenuOpen(false);
    setIsPasswordModalOpen(false);
    setIsStaffModalOpen(false);
    setIsRentModalOpen(false);
    setPasswordMessage({ type: "", text: "" });
    localStorage.removeItem("clinic_role");
  }

  function handleChangePassword(e) {
    e.preventDefault();
    setPasswordMessage({ type: "", text: "" });

    const currentPin = passwordForm.currentPin.trim();
    const newPin = passwordForm.newPin.trim();
    const confirmPin = passwordForm.confirmPin.trim();

    if (newPin.length < 4) {
      setPasswordMessage({
        type: "error",
        text: "يجب أن تتكون كلمة السر الجديدة من 4 أرقام أو رموز على الأقل",
      });
      return;
    }

    if (newPin !== confirmPin) {
      setPasswordMessage({
        type: "error",
        text: "تأكيد كلمة السر الجديدة غير متطابق",
      });
      return;
    }

    if (isAdmin) {
      if (currentPin !== adminPin) {
        setPasswordMessage({
          type: "error",
          text: "كلمة السر الحالية للمدير غير صحيحة",
        });
        return;
      }

      setAdminPin(newPin);
      setPasswordForm({ currentPin: "", newPin: "", confirmPin: "" });
      setPasswordMessage({
        type: "success",
        text: "تم تحديث كلمة سر المدير بنجاح",
      });
      return;
    }

    const targetNurse = nurses.find(
      (n) => normalizeArabicName(n.name) === normalizeArabicName(staffName)
    );

    if (!targetNurse || targetNurse.active === false) {
      setPasswordMessage({
        type: "error",
        text: "تعذر تحديث كلمة السر لهذا الحساب",
      });
      return;
    }

    if (targetNurse.pin !== currentPin) {
      setPasswordMessage({
        type: "error",
        text: "كلمة السر الحالية غير صحيحة",
      });
      return;
    }

    if (newPin === adminPin) {
      setPasswordMessage({
        type: "error",
        text: "لا يمكن استخدام رمز المدير ككلمة سر للممرضة",
      });
      return;
    }

    setNurses((prev) =>
      prev.map((n) =>
        normalizeArabicName(n.name) === normalizeArabicName(staffName)
          ? { ...n, pin: newPin }
          : n
      )
    );

    setPasswordForm({ currentPin: "", newPin: "", confirmPin: "" });
    setPasswordMessage({
      type: "success",
      text: "تم تحديث كلمة السر الخاصة بك بنجاح",
    });
  }

  async function handleSaveClinicRent(e) {
    e.preventDefault();
    const val = Number(rentInput);
    if (Number.isNaN(val) || val < 0) {
      setRentMessage("يرجى إدخال قيمة صحيحة للإيجار");
      return;
    }
    setClinicRent(val);
    setRentMessage("تم تحديث إيجار العيادة وحساب الأرباح بنجاح");
    await syncMonthlySettingsToSupabase(
      activeMonthPrefix,
      val,
      labFeesByMonthDoctor
    );
  }

  async function handleSaveDoctorLab(e) {
    e.preventDefault();
    const cashVal = Math.max(0, Number(labCashInput) || 0);
    const cardVal = Math.max(0, Number(labCardInput) || 0);
    const publicVal = Math.max(0, Number(labPublicInput) || 0);
    const key = `${activeMonthPrefix}__${normalizeArabicName(selectedDoctorReport)}`;
    const nextLabMap = {
      ...labFeesByMonthDoctor,
      [key]: { cash: cashVal, card: cardVal, publicLab: publicVal },
    };
    setLabFeesByMonthDoctor(nextLabMap);
    setLabSavedMessage(
      "تم خصم المعمل من إيراد الطبيب وحساب المرتب بنجاح"
    );
    await syncMonthlySettingsToSupabase(activeMonthPrefix, clinicRent, nextLabMap);
  }

  function handleAddNurse(e) {
    e.preventDefault();
    setNurseAdminMessage({ type: "", text: "" });

    const cleanName = newNurseForm.name.trim();
    const salaryVal = Number(newNurseForm.salary) || 0;

    if (!cleanName) return;

    if (salaryVal < 0) {
      setNurseAdminMessage({
        type: "error",
        text: "يرجى إدخال مرتب صحيح (0 أو أكبر)",
      });
      return;
    }

    if (isAdminUser(cleanName)) {
      setNurseAdminMessage({
        type: "error",
        text: "لا يمكن إضافة حساب بصلاحية الإدارة ضمن الممرضات",
      });
      return;
    }

    const existsInActive = nurses.some(
      (n) => normalizeArabicName(n.name) === normalizeArabicName(cleanName)
    );
    if (existsInActive) {
      setNurseAdminMessage({
        type: "error",
        text: "هذه الممرضة مسجلة بالفعل في المنظومة",
      });
      return;
    }

    setDeletedNurses((prev) =>
      prev.filter(
        (dn) => normalizeArabicName(dn) !== normalizeArabicName(cleanName)
      )
    );

    setNurses((prev) => [
      ...prev,
      { name: cleanName, pin: DEFAULT_NURSE_PIN, salary: salaryVal, active: true },
    ]);
    setSalaryEdits((prev) => ({
      ...prev,
      [cleanName]: String(salaryVal),
    }));
    setNewNurseForm({ name: "", salary: "" });
    setNurseAdminMessage({
      type: "success",
      text: `تمت إضافة "${cleanName}" بمرتب ${formatNumber(
        salaryVal
      )} وكلمة سر افتراضية (${DEFAULT_NURSE_PIN})`,
    });
  }

  function handleUpdateNurseSalary(nurseName) {
    setNurseAdminMessage({ type: "", text: "" });
    const rawVal = salaryEdits[nurseName];
    const numVal = Number(rawVal);
    if (rawVal === undefined || Number.isNaN(numVal) || numVal < 0) {
      setNurseAdminMessage({
        type: "error",
        text: `يرجى إدخال مرتب صحيح للممرضة "${nurseName}"`,
      });
      return;
    }

    setNurses((prev) =>
      prev.map((n) =>
        normalizeArabicName(n.name) === normalizeArabicName(nurseName)
          ? { ...n, salary: numVal }
          : n
      )
    );
    setSalaryEdits((prev) => ({
      ...prev,
      [nurseName]: String(numVal),
    }));
    setNurseAdminMessage({
      type: "success",
      text: `تم تحديث مرتب "${nurseName}" إلى ${formatNumber(numVal)}`,
    });
  }

  function handleToggleNurseActive(nurseName) {
    setNurseAdminMessage({ type: "", text: "" });
    setNurses((prev) =>
      prev.map((n) =>
        normalizeArabicName(n.name) === normalizeArabicName(nurseName)
          ? { ...n, active: !n.active }
          : n
      )
    );
    setNurseAdminMessage({
      type: "success",
      text: `تم تحديث حالة حساب "${nurseName}"`,
    });
  }

  function handleDeleteNurse(nurseName) {
    setNurseAdminMessage({ type: "", text: "" });
    setNurses((prev) =>
      prev.filter(
        (n) => normalizeArabicName(n.name) !== normalizeArabicName(nurseName)
      )
    );
    setDeletedNurses((prev) => {
      const already = prev.some(
        (dn) => normalizeArabicName(dn) === normalizeArabicName(nurseName)
      );
      return already ? prev : [...prev, nurseName];
    });
    setNurseAdminMessage({
      type: "success",
      text: `تم مسح "${nurseName}" نهائياً ومنع دخولها واستبعاد راتبها من المصروفات`,
    });
  }

  async function handleAddDoctor(e) {
    e.preventDefault();
    setDoctorAdminMessage({ type: "", text: "" });

    const cleanName = cleanDoctorTitle(newDoctorForm.name);
    const shareVal = Number(newDoctorForm.sharePercent);

    if (!cleanName) return;
    if (Number.isNaN(shareVal) || shareVal < 0 || shareVal > 100) {
      setDoctorAdminMessage({
        type: "error",
        text: "أدخل نسبة صحيحة للطبيب بين 0 و 100",
      });
      return;
    }

    const exists = doctors.some(
      (d) => normalizeArabicName(d.name) === normalizeArabicName(cleanName)
    );
    if (exists) {
      setDoctorAdminMessage({
        type: "error",
        text: "هذا الطبيب موجود بالفعل في القائمة",
      });
      return;
    }

    setDeletedDoctors((prev) =>
      prev.filter(
        (dd) => normalizeArabicName(dd) !== normalizeArabicName(cleanName)
      )
    );

    const newDoc = { id: null, name: cleanName, sharePercent: shareVal };
    setDoctors((prev) => [...prev, newDoc]);
    setNewDoctorForm({ name: "", sharePercent: "40" });

    const { error } = await supabase.from(TABLES.DOCTORS).insert([
      {
        name: cleanName,
        share_percent: shareVal,
      },
    ]);

    if (error) {
      setDoctorAdminMessage({
        type: "success",
        text: `تمت إضافة الطبيب "${cleanName}" (${shareVal}%) محلياً`,
      });
    } else {
      setDoctorAdminMessage({
        type: "success",
        text: `تمت إضافة الطبيب "${cleanName}" بنسبة ${shareVal}% بنجاح`,
      });
    }
  }

  async function handleRemoveDoctor(doctorName) {
    setDoctorAdminMessage({ type: "", text: "" });
    const updated = doctors.filter(
      (d) => normalizeArabicName(d.name) !== normalizeArabicName(doctorName)
    );
    setDoctors(updated);
    setDeletedDoctors((prev) => {
      const exists = prev.some(
        (dd) => normalizeArabicName(dd) === normalizeArabicName(doctorName)
      );
      return exists ? prev : [...prev, doctorName];
    });

    if (revForm.doctor_name === doctorName) {
      setRevForm((prev) => ({
        ...prev,
        doctor_name: updated[0]?.name || "",
      }));
    }

    await supabase.from(TABLES.DOCTORS).delete().eq("name", doctorName);

    setDoctorAdminMessage({
      type: "success",
      text: `تم حذف الطبيب "${doctorName}" من المنظومة`,
    });
  }

  async function handleSaveRevenue(e) {
    e.preventDefault();
    const effectiveDate = !isAdmin ? getClinicAccountingDate() : accountingDate;
    const matchedDoctor = doctors.find((d) => d.name === revForm.doctor_name);
    const cashVal = Math.max(0, Number(revForm.cash_amount) || 0);
    const cardVal = Math.max(0, Number(revForm.card_amount) || 0);
    const publicVal = Math.max(0, Number(revForm.unit_amount) || 0);
    const withdrawalVal = Math.max(0, Number(revForm.withdrawal_amount) || 0);
    const withdrawalType = DOCTOR_WITHDRAWAL_OPTIONS.some(
      (opt) => opt.value === revForm.withdrawal_type
    )
      ? revForm.withdrawal_type
      : "cash";

    const payload = {
      accounting_date: effectiveDate,
      actual_timestamp: new Date().toISOString(),
      doctor_id: matchedDoctor?.id || null,
      doctor_name: revForm.doctor_name,
      cash_amount: cashVal,
      card_amount: cardVal,
      unit_amount: publicVal,
      withdrawal_amount: withdrawalVal,
      withdrawal_type: withdrawalType,
      notes: revForm.notes.trim() || null,
      entered_by_name: staffName.trim(),
    };

    if (editingRevenueId) {
      const { error } = await supabase
        .from(TABLES.REVENUES)
        .update({
          doctor_id: payload.doctor_id,
          doctor_name: payload.doctor_name,
          cash_amount: payload.cash_amount,
          card_amount: payload.card_amount,
          unit_amount: payload.unit_amount,
          withdrawal_amount: payload.withdrawal_amount,
          withdrawal_type: payload.withdrawal_type,
          notes: payload.notes,
        })
        .eq("id", editingRevenueId);

      if (error) {
        alert("حدث خطأ أثناء تعديل الإيراد: " + error.message);
        return;
      }
      setEditingRevenueId(null);
    } else {
      const { error } = await supabase.from(TABLES.REVENUES).insert([payload]);
      if (error) {
        alert("حدث خطأ أثناء حفظ الإيراد: " + error.message);
        return;
      }
    }

    setRevForm({
      doctor_name: doctors[0]?.name || "",
      cash_amount: "",
      card_amount: "",
      unit_amount: "",
      withdrawal_amount: "",
      withdrawal_type: "cash",
      notes: "",
    });
    fetchAllData();
  }

  function startEditRevenue(row) {
    if (isAdmin) setAdminTab("operations");
    setEditingRevenueId(row.id);
    const cleanDoc = cleanDoctorTitle(row.doctor_name || "");
    const validType = DOCTOR_WITHDRAWAL_OPTIONS.some(
      (opt) => opt.value === row.withdrawal_type
    )
      ? row.withdrawal_type
      : "cash";
    setRevForm({
      doctor_name: cleanDoc || doctors[0]?.name || "",
      cash_amount: row.cash_amount ?? "",
      card_amount: row.card_amount ?? "",
      unit_amount: row.unit_amount ?? "",
      withdrawal_amount: row.withdrawal_amount ?? "",
      withdrawal_type: validType,
      notes: row.notes || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEditRevenue() {
    setEditingRevenueId(null);
    setRevForm({
      doctor_name: doctors[0]?.name || "",
      cash_amount: "",
      card_amount: "",
      unit_amount: "",
      withdrawal_amount: "",
      withdrawal_type: "cash",
      notes: "",
    });
  }

  async function handleSaveNurseWithdrawal(e) {
    e.preventDefault();
    const amount = Number(nurseWithdrawalForm.amount);
    if (!amount || amount <= 0) return;

    const selectedNurse =
      nurseWithdrawalForm.nurse_name || activeNursesWithSalary[0]?.name || staffName;
    const effectiveDate = !isAdmin ? getClinicAccountingDate() : accountingDate;
    const { error } = await supabase.from(TABLES.NURSE_WITHDRAWALS).insert([
      {
        accounting_date: effectiveDate,
        actual_timestamp: new Date().toISOString(),
        nurse_name: selectedNurse.trim(),
        amount,
        notes: nurseWithdrawalForm.notes.trim() || null,
        entered_by_name: staffName.trim(),
      },
    ]);

    if (error) {
      alert("خطأ في تسجيل سحب التمريض: " + error.message);
      return;
    }

    setNurseWithdrawalForm({
      nurse_name: selectedNurse,
      amount: "",
      notes: "",
    });
    alert("تم تسجيل سحب التمريض بنجاح");
    if (isAdmin) fetchAllData();
  }

  async function handleSaveExpense(e) {
    e.preventDefault();
    const amount = Number(expenseForm.amount);
    const selectedCategory = EXPENSE_CATEGORY_OPTIONS.includes(expenseForm.category)
      ? expenseForm.category
      : EXPENSE_CATEGORY_OPTIONS[0];
    if (!selectedCategory || !amount || amount <= 0) return;

    const effectiveDate = !isAdmin ? getClinicAccountingDate() : accountingDate;
    const { error } = await supabase.from(TABLES.EXPENSES).insert([
      {
        accounting_date: effectiveDate,
        actual_timestamp: new Date().toISOString(),
        category: selectedCategory,
        amount,
        notes: expenseForm.notes.trim() || null,
        entered_by_name: staffName.trim(),
      },
    ]);

    if (error) {
      alert("خطأ في تسجيل المصروف: " + error.message);
      return;
    }

    setExpenseForm({
      category: EXPENSE_CATEGORY_OPTIONS[0],
      amount: "",
      notes: "",
    });
    alert("تم تسجيل المصروف بنجاح");
    if (isAdmin) fetchAllData();
  }

  const totalCash = useMemo(
    () => revenues.reduce((acc, r) => acc + (Number(r.cash_amount) || 0), 0),
    [revenues]
  );
  const totalCard = useMemo(
    () => revenues.reduce((acc, r) => acc + (Number(r.card_amount) || 0), 0),
    [revenues]
  );
  const totalPublicEntities = useMemo(
    () => revenues.reduce((acc, r) => acc + (Number(r.unit_amount) || 0), 0),
    [revenues]
  );
  const totalMonthRevenue = totalCash + totalCard + totalPublicEntities;

  const labTotalsForMonth = useMemo(() => {
    let cashSum = 0;
    let cardSum = 0;
    let publicSum = 0;
    for (const [compoundKey, val] of Object.entries(labFeesByMonthDoctor)) {
      const [mPrefix] = compoundKey.split("__");
      if (mPrefix === activeMonthPrefix) {
        const e = normalizeLabEntry(val);
        cashSum += e.cash;
        cardSum += e.card;
        publicSum += e.publicLab;
      }
    }
    return {
      cash: cashSum,
      card: cardSum,
      publicLab: publicSum,
      total: cashSum + cardSum + publicSum,
    };
  }, [labFeesByMonthDoctor, activeMonthPrefix]);

  const totalDoctorsSalaries = useMemo(() => {
    const shareMap = new Map();
    const breakdownByDoctor = new Map();

    for (const d of doctors) {
      shareMap.set(
        normalizeArabicName(d.name),
        Number(d.sharePercent ?? 40) / 100
      );
    }

    for (const r of revenues) {
      const docKey = normalizeArabicName(r.doctor_name || "");
      const current = breakdownByDoctor.get(docKey) || {
        cash: 0,
        regularCard: 0,
        publicEntities: 0,
        withdrawCash: 0,
        withdrawCard: 0,
        withdrawPublic: 0,
      };
      const wAmt = Number(r.withdrawal_amount) || 0;
      const wType = r.withdrawal_type || "cash";

      current.cash += Number(r.cash_amount) || 0;
      current.regularCard += Number(r.card_amount) || 0;
      current.publicEntities += Number(r.unit_amount) || 0;

      if (wType === "card") {
        current.withdrawCard += wAmt;
      } else if (wType === "public") {
        current.withdrawPublic += wAmt;
      } else {
        current.withdrawCash += wAmt;
      }

      breakdownByDoctor.set(docKey, current);
    }

    const allDoctorKeys = new Set([
      ...doctors.map((d) => normalizeArabicName(d.name)),
      ...breakdownByDoctor.keys(),
    ]);

    let sumSalaries = 0;
    for (const docKey of allDoctorKeys) {
      if (!docKey) continue;
      const docStats = breakdownByDoctor.get(docKey) || {
        cash: 0,
        regularCard: 0,
        publicEntities: 0,
        withdrawCash: 0,
        withdrawCard: 0,
        withdrawPublic: 0,
      };
      const rate = shareMap.has(docKey) ? shareMap.get(docKey) : 0.4;
      const labKey = `${activeMonthPrefix}__${docKey}`;
      const labEntry = normalizeLabEntry(labFeesByMonthDoctor[labKey]);

      const calc = computeDoctorCalculation({
        cash: docStats.cash,
        regularCard: docStats.regularCard,
        publicEntities: docStats.publicEntities,
        labCash: labEntry.cash,
        labCard: labEntry.card,
        labPublic: labEntry.publicLab,
        withdrawCash: docStats.withdrawCash,
        withdrawCard: docStats.withdrawCard,
        withdrawPublic: docStats.withdrawPublic,
        shareRate: rate,
      });

      sumSalaries += calc.salary;
    }

    return sumSalaries;
  }, [revenues, doctors, activeMonthPrefix, labFeesByMonthDoctor]);

  const totalExpenses = useMemo(
    () => expenses.reduce((acc, x) => acc + (Number(x.amount) || 0), 0),
    [expenses]
  );

  const totalNurseWithdrawals = useMemo(
    () =>
      nurseWithdrawals.reduce((acc, w) => acc + (Number(w.amount) || 0), 0),
    [nurseWithdrawals]
  );

  const totalNursesSalaries = useMemo(
    () =>
      activeNursesWithSalary.reduce(
        (acc, n) => acc + (Number(n.salary) || 0),
        0
      ),
    [activeNursesWithSalary]
  );

  const combinedClinicExpenses =
    totalDoctorsSalaries + totalExpenses + totalNursesSalaries;

  const netClinicProfit =
    totalMonthRevenue - combinedClinicExpenses - (Number(clinicRent) || 0);

  const annualAnalytics = useMemo(() => {
    const sourceRows = yearRevenues.length > 0 ? yearRevenues : revenues;
    const doctorMap = new Map();

    for (const d of doctors) {
      const key = normalizeArabicName(d.name);
      if (!key) continue;
      doctorMap.set(key, {
        key,
        name: cleanDoctorTitle(d.name),
        months: Array(12).fill(0),
        total: 0,
      });
    }

    for (const row of sourceRows) {
      const dateStr = String(row.accounting_date || "");
      if (!dateStr.startsWith(`${activeYear}-`)) continue;
      const monthIdx = Number(dateStr.split("-")[1]) - 1;
      if (monthIdx < 0 || monthIdx > 11) continue;

      const key = normalizeArabicName(row.doctor_name || "طبيب");
      if (!key) continue;

      if (!doctorMap.has(key)) {
        doctorMap.set(key, {
          key,
          name: cleanDoctorTitle(row.doctor_name || "طبيب"),
          months: Array(12).fill(0),
          total: 0,
        });
      }

      const amount = computeRowTotalRevenue(row);
      const entry = doctorMap.get(key);
      entry.months[monthIdx] += amount;
      entry.total += amount;
    }

    const doctorsComparison = Array.from(doctorMap.values()).sort(
      (a, b) => b.total - a.total
    );

    const activeSingleDoctor =
      chartDoctorFilter !== "__ALL__"
        ? doctorsComparison.find((d) => d.key === chartDoctorFilter)
        : null;

    const monthlySeries = Array.from({ length: 12 }, (_, idx) => {
      const monthNum = idx + 1;
      const allDoctorsValue = doctorsComparison.reduce(
        (sum, d) => sum + (Number(d.months[idx]) || 0),
        0
      );
      const value = activeSingleDoctor
        ? Number(activeSingleDoctor.months[idx]) || 0
        : allDoctorsValue;
      return {
        monthNum,
        value,
        allDoctorsValue,
      };
    });

    return {
      doctorsComparison,
      monthlySeries,
    };
  }, [yearRevenues, revenues, doctors, activeYear, chartDoctorFilter]);

  const selectedDoctorDetails = useMemo(() => {
    const cleanDocName = cleanDoctorTitle(selectedDoctorReport || "");
    const docObj = doctors.find(
      (d) =>
        normalizeArabicName(d.name) === normalizeArabicName(selectedDoctorReport)
    );
    const shareRate = (Number(docObj?.sharePercent ?? 40) || 40) / 100;

    const rows = revenues.filter(
      (r) =>
        normalizeArabicName(r.doctor_name || "") ===
        normalizeArabicName(selectedDoctorReport)
    );

    const cash = rows.reduce((sum, r) => sum + (Number(r.cash_amount) || 0), 0);
    const card = rows.reduce((sum, r) => sum + (Number(r.card_amount) || 0), 0);
    const publicEntities = rows.reduce(
      (sum, r) => sum + (Number(r.unit_amount) || 0),
      0
    );

    let withdrawCash = 0;
    let withdrawCard = 0;
    let withdrawPublic = 0;

    for (const r of rows) {
      const wAmt = Number(r.withdrawal_amount) || 0;
      const wType = r.withdrawal_type || "cash";
      if (wType === "card") {
        withdrawCard += wAmt;
      } else if (wType === "public") {
        withdrawPublic += wAmt;
      } else {
        withdrawCash += wAmt;
      }
    }

    const doctorWithdrawals = withdrawCash + withdrawCard + withdrawPublic;
    const totalRev = cash + card + publicEntities;

    const labKey = `${activeMonthPrefix}__${normalizeArabicName(selectedDoctorReport)}`;
    const labEntry = normalizeLabEntry(labFeesByMonthDoctor[labKey]);
    const labCash = labEntry.cash;
    const labCard = labEntry.card;
    const labPublic = labEntry.publicLab;

    const calc = computeDoctorCalculation({
      cash,
      regularCard: card,
      publicEntities,
      labCash,
      labCard,
      labPublic,
      withdrawCash,
      withdrawCard,
      withdrawPublic,
      shareRate,
    });

    const messageLines = [
      `الطبيب: ${cleanDocName || "-"}`,
      `إجمالي الإيراد: ${formatNumber(totalRev)}`,
      `إجمالي الكاش: ${formatNumber(cash)}`,
      `إجمالي البطاقة: ${formatNumber(card)}`,
      `الجهات العامة: ${formatNumber(publicEntities)}`,
      `المعمل بالكاش: ${formatNumber(labCash)}`,
      `المعمل بالبطاقة: ${formatNumber(labCard)}`,
      `المعمل للجهات العامة: ${formatNumber(labPublic)}`,
      `إيراد الطبيب بعد المعمل: ${formatNumber(calc.netRevenueAfterLab)}`,
      `سحب الدكتور: ${formatNumber(doctorWithdrawals)}`,
      `إجمالي المرتب: ${formatNumber(calc.salary)}`,
      `المرتب بالكاش: ${formatNumber(calc.salaryCash)}`,
      `المرتب بالبطاقة: ${formatNumber(calc.salaryCard)}`,
      `المرتب للجهات العامة: ${formatNumber(calc.salaryPublic)}`,
    ].join("\n");

    return {
      cleanDocName,
      rows,
      cash,
      card,
      publicEntities,
      doctorWithdrawals,
      totalRev,
      netRevenueAfterLab: calc.netRevenueAfterLab,
      shareRate: shareRate * 100,
      shareValue: calc.totalShare,
      sharePublic: calc.sharePublic,
      labCash,
      labCard,
      labPublic,
      salary: calc.salary,
      salaryCash: calc.salaryCash,
      salaryCard: calc.salaryCard,
      salaryPublic: calc.salaryPublic,
      messageLines,
    };
  }, [revenues, doctors, selectedDoctorReport, activeMonthPrefix, labFeesByMonthDoctor]);

  async function handleCopyDoctorMessage() {
    try {
      await navigator.clipboard.writeText(selectedDoctorDetails.messageLines);
      setCopyMessage("تم نسخ الرسالة بنجاح");
    } catch {
      setCopyMessage("يمكنك تحديد النص من المربع ونسخه مباشرة");
    }
  }

  if (!role) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-[#fdf8f8] flex items-center justify-center p-4"
      >
        <form
          onSubmit={handleLogin}
          className="bg-white rounded-2xl shadow-lg p-6 w-full max-w-sm space-y-4 border border-red-100"
        >
          <div className="flex flex-col items-center text-center space-y-2">
            <ClinicLogo sizeClass="h-20 w-20" roundedClass="rounded-2xl" />
            <h1 className="text-xl font-bold text-red-950">
              نظام إدارة عيادة الأسنان
            </h1>
            <p className="text-xs text-slate-500 whitespace-nowrap">
              التاريخ المحاسبي: {getClinicAccountingDate()}
            </p>
            <p className="text-xs text-slate-500">
              الشهر: {formatMonthOnly(getClinicAccountingDate().slice(0, 7))}
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-red-950 mb-1">
              اسم المستخدم
            </label>
            <input
              type="text"
              list="clinic-users-list"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
              placeholder="أدخل الاسم"
              required
            />
            <datalist id="clinic-users-list">
              <option value={ADMIN_NAME} />
              {nurses
                .filter((n) => n.active !== false)
                .map((n) => (
                  <option key={n.name} value={n.name} />
                ))}
            </datalist>
          </div>

          <div>
            <label className="block text-sm font-medium text-red-950 mb-1">
              كلمة السر
            </label>
            <input
              type="password"
              inputMode="numeric"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              className="w-full rounded-lg border border-red-200 px-3 py-2 text-center tracking-widest text-lg focus:outline-none focus:border-red-700"
              placeholder="••••"
              required
            />
          </div>

          {loginError && (
            <p className="text-xs text-red-700 text-center font-medium">
              {loginError}
            </p>
          )}

          <button
            type="submit"
            className="w-full bg-red-800 hover:bg-red-900 text-white font-semibold py-2.5 rounded-lg transition shadow-sm"
          >
            دخول
          </button>
        </form>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-[#fdf8f8] text-slate-800 pb-12">
      <header className="bg-white border-b-2 border-red-800/15 sticky top-0 z-20 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-3 space-y-2.5">
          <div className="flex items-center gap-3">
            <ClinicLogo sizeClass="h-16 w-16" roundedClass="rounded-xl" />
            <div className="min-w-0 flex-1 space-y-0.5 text-xs leading-snug">
              <h1 className="text-sm md:text-base font-bold text-red-950">
                نظام إدارة عيادة الأسنان
              </h1>
              <p className="text-red-900 font-semibold">
                {staffName} ({isAdmin ? "صلاحية الإدارة" : "صلاحية التمريض"})
              </p>
              <p className="text-slate-600 whitespace-nowrap">
                التاريخ المحاسبي: <strong>{accountingDate}</strong>
              </p>
              <p className="text-slate-600">
                الشهر: <strong>{displayMonthOnly}</strong>
              </p>
            </div>
          </div>

          {isAdmin ? (
            <div className="pt-2 border-t border-red-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 bg-red-50/70 border border-red-200 rounded-lg px-2.5 py-1.5 shrink-0">
                <label className="text-xs font-semibold text-red-900">
                  الشهر:
                </label>
                <input
                  type="month"
                  value={selectedAdminMonth}
                  onChange={(e) => setSelectedAdminMonth(e.target.value)}
                  className="bg-transparent text-xs font-bold text-red-950 focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5 w-36 shrink-0" ref={menuRef}>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsMenuOpen((prev) => !prev)}
                    aria-label="القائمة"
                    aria-expanded={isMenuOpen}
                    className="w-full flex items-center justify-center gap-1.5 text-xs bg-red-800 hover:bg-red-900 text-white px-3 py-1.5 rounded-lg font-semibold transition"
                  >
                    <HamburgerIcon />
                    <span>القائمة</span>
                  </button>

                  {isMenuOpen && (
                    <div
                      dir="rtl"
                      className="absolute left-0 mt-1.5 w-56 bg-white rounded-xl shadow-xl border border-red-100 py-1.5 z-30 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          setAdminTab("expenses");
                        }}
                        className="w-full text-right px-4 py-2.5 hover:bg-red-50 text-red-900 font-semibold"
                      >
                        مصاريف الشهر
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          setNurseAdminMessage({ type: "", text: "" });
                          setDoctorAdminMessage({ type: "", text: "" });
                          setIsStaffModalOpen(true);
                        }}
                        className="w-full text-right px-4 py-2.5 hover:bg-red-50 text-slate-800 font-medium"
                      >
                        الممرضات والأطباء
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          setRentMessage("");
                          setRentInput(String(clinicRent));
                          setIsRentModalOpen(true);
                        }}
                        className="w-full text-right px-4 py-2.5 hover:bg-red-50 text-slate-800 font-medium"
                      >
                        تعديل إيجار العيادة
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          setPasswordMessage({ type: "", text: "" });
                          setIsPasswordModalOpen(true);
                        }}
                        className="w-full text-right px-4 py-2.5 hover:bg-red-50 text-red-800 font-semibold"
                      >
                        تغيير كلمة السر
                      </button>

                      <div className="my-1 border-t border-red-100" />

                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          setAdminTab("overview");
                        }}
                        className="w-full text-right px-4 py-2 hover:bg-red-50 text-slate-700"
                      >
                        الملخص والتقارير والسجلات
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          setAdminTab("operations");
                        }}
                        className="w-full text-right px-4 py-2 hover:bg-red-50 text-slate-700"
                      >
                        إضافة إيراد / مصروف / سحب
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          setAdminTab("analytics");
                        }}
                        className="w-full text-right px-4 py-2 hover:bg-red-50 text-slate-700"
                      >
                        إحصائيات الأطباء والسنوية
                      </button>
                    </div>
                  )}
                </div>

                <button
                  onClick={handleLogout}
                  className="w-full text-xs bg-red-50 hover:bg-red-100 text-red-800 border border-red-200 px-3 py-1.5 rounded-lg font-semibold transition"
                >
                  تسجيل خروج
                </button>
              </div>
            </div>
          ) : (
            <div className="pt-2 border-t border-red-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setPasswordMessage({ type: "", text: "" });
                  setIsPasswordModalOpen(true);
                }}
                className="text-xs bg-red-800 text-white hover:bg-red-900 px-3 py-1.5 rounded-lg font-medium"
              >
                تغيير كلمة السر
              </button>

              <button
                onClick={handleLogout}
                className="text-xs bg-red-50 text-red-800 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-lg font-medium"
              >
                تسجيل خروج
              </button>
            </div>
          )}
        </div>
      </header>

      {isPasswordModalOpen && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-red-950/40 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl shadow-xl border border-red-100 w-full max-w-sm p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-red-100 pb-3">
              <h3 className="text-sm font-bold text-red-950">
                تغيير كلمة السر ({staffName})
              </h3>
              <button
                type="button"
                onClick={() => setIsPasswordModalOpen(false)}
                className="text-xs text-slate-500 hover:text-red-800 px-2 py-1 rounded"
              >
                إغلاق
              </button>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  كلمة السر الحالية
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={passwordForm.currentPin}
                  onChange={(e) =>
                    setPasswordForm({
                      ...passwordForm,
                      currentPin: e.target.value,
                    })
                  }
                  placeholder="كلمة السر الحالية"
                  className="w-full rounded-lg border border-red-200 px-3 py-2 text-xs focus:outline-none focus:border-red-700"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-slate-600 mb-1">
                    كلمة السر الجديدة
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    value={passwordForm.newPin}
                    onChange={(e) =>
                      setPasswordForm({
                        ...passwordForm,
                        newPin: e.target.value,
                      })
                    }
                    placeholder="الجديدة"
                    className="w-full rounded-lg border border-red-200 px-3 py-2 text-xs focus:outline-none focus:border-red-700"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">
                    تأكيد الجديدة
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    value={passwordForm.confirmPin}
                    onChange={(e) =>
                      setPasswordForm({
                        ...passwordForm,
                        confirmPin: e.target.value,
                      })
                    }
                    placeholder="تأكيد الجديدة"
                    className="w-full rounded-lg border border-red-200 px-3 py-2 text-xs focus:outline-none focus:border-red-700"
                    required
                  />
                </div>
              </div>

              {passwordMessage.text && (
                <p
                  className={`text-xs ${
                    passwordMessage.type === "success"
                      ? "text-emerald-700"
                      : "text-red-700"
                  }`}
                >
                  {passwordMessage.text}
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 bg-red-800 hover:bg-red-900 text-white font-semibold py-2 rounded-lg text-xs transition"
                >
                  حفظ كلمة السر الجديدة
                </button>
                <button
                  type="button"
                  onClick={() => setIsPasswordModalOpen(false)}
                  className="px-3 bg-red-50 hover:bg-red-100 text-red-900 rounded-lg text-xs"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isAdmin && isRentModalOpen && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-red-950/40 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl shadow-xl border border-red-100 w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-red-100 pb-3">
              <h3 className="text-sm font-bold text-red-950">
                تعديل إيجار العيادة (الشهر {displayMonthOnly})
              </h3>
              <button
                type="button"
                onClick={() => setIsRentModalOpen(false)}
                className="text-xs text-slate-500 hover:text-red-800 px-2 py-1 rounded"
              >
                إغلاق
              </button>
            </div>

            <form onSubmit={handleSaveClinicRent} className="space-y-3">
              <p className="text-xs text-slate-500">
                الإيجار الحالي: <strong>{formatNumber(clinicRent)}</strong>{" "}
                دينار — يُخصم عند احتساب صافي ربح العيادة.
              </p>
              <input
                type="number"
                min="0"
                step="any"
                value={rentInput}
                onChange={(e) => setRentInput(e.target.value)}
                className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                placeholder="7000"
                required
              />
              {rentMessage && (
                <p className="text-xs text-emerald-700">{rentMessage}</p>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 bg-red-800 hover:bg-red-900 text-white font-semibold py-2 rounded-lg text-xs transition"
                >
                  حفظ الإيجار
                </button>
                <button
                  type="button"
                  onClick={() => setIsRentModalOpen(false)}
                  className="px-3 bg-red-50 hover:bg-red-100 text-red-900 rounded-lg text-xs"
                >
                  إغلاق
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isAdmin && isStaffModalOpen && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-red-950/40 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl shadow-xl border border-red-100 w-full max-w-4xl max-h-[88vh] overflow-y-auto p-5 space-y-6">
            <div className="flex items-center justify-between border-b border-red-100 pb-3 sticky top-0 bg-white z-10">
              <h3 className="text-base font-bold text-red-950">
                إدارة الممرضات والأطباء والتعديل عليها
              </h3>
              <button
                type="button"
                onClick={() => setIsStaffModalOpen(false)}
                className="text-xs bg-red-50 hover:bg-red-100 text-red-900 px-3 py-1.5 rounded-lg font-medium"
              >
                إغلاق
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-red-950">
                  الممرضات (إضافة بمرتب / تعديل / إيقاف / مسح)
                </h4>
                <form onSubmit={handleAddNurse} className="flex gap-2">
                  <input
                    type="text"
                    value={newNurseForm.name}
                    onChange={(e) =>
                      setNewNurseForm({ ...newNurseForm, name: e.target.value })
                    }
                    placeholder="اسم الممرضة الجديدة (الرمز: 0000)"
                    className="flex-1 rounded-lg border border-red-200 px-3 py-2 text-xs"
                    required
                  />
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={newNurseForm.salary}
                    onChange={(e) =>
                      setNewNurseForm({
                        ...newNurseForm,
                        salary: e.target.value,
                      })
                    }
                    placeholder="المرتب"
                    className="w-24 rounded-lg border border-red-200 px-2 py-2 text-xs"
                    required
                  />
                  <button
                    type="submit"
                    className="bg-red-800 hover:bg-red-900 text-white font-semibold px-3 py-2 rounded-lg text-xs"
                  >
                    إضافة
                  </button>
                </form>

                {nurseAdminMessage.text && (
                  <p
                    className={`text-xs ${
                      nurseAdminMessage.type === "success"
                        ? "text-emerald-700"
                        : "text-red-700"
                    }`}
                  >
                    {nurseAdminMessage.text}
                  </p>
                )}

                <div className="space-y-1.5 max-h-72 overflow-y-auto">
                  {nurses.map((n) => (
                    <div
                      key={n.name}
                      className="flex flex-wrap items-center justify-between gap-2 bg-[#fdf8f8] border border-red-100 rounded-lg px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold">{n.name}</span>
                        <span className="text-[11px] text-red-800 font-medium">
                          ({formatNumber(n.salary ?? 0)})
                        </span>
                        <span
                          className={`text-[11px] px-1.5 py-0.5 rounded ${
                            n.active !== false
                              ? "bg-teal-50 text-teal-800 border border-teal-200"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {n.active !== false ? "نشط" : "موقوف"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={
                            salaryEdits[n.name] !== undefined
                              ? salaryEdits[n.name]
                              : String(n.salary ?? 0)
                          }
                          onChange={(e) =>
                            setSalaryEdits((prev) => ({
                              ...prev,
                              [n.name]: e.target.value,
                            }))
                          }
                          className="w-20 rounded border border-red-200 px-1.5 py-0.5 text-[11px] bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateNurseSalary(n.name)}
                          className="text-red-800 hover:underline text-[11px] font-medium"
                        >
                          حفظ
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleNurseActive(n.name)}
                          className="text-amber-700 hover:underline text-[11px]"
                        >
                          {n.active !== false ? "إيقاف" : "تفعيل"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteNurse(n.name)}
                          className="text-red-600 hover:underline text-[11px]"
                        >
                          مسح
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-sm font-bold text-red-950">
                  الأطباء (إضافة / حذف)
                </h4>
                <form onSubmit={handleAddDoctor} className="flex gap-2">
                  <input
                    type="text"
                    value={newDoctorForm.name}
                    onChange={(e) =>
                      setNewDoctorForm({
                        ...newDoctorForm,
                        name: e.target.value,
                      })
                    }
                    placeholder="اسم الطبيب الجديد"
                    className="flex-1 rounded-lg border border-red-200 px-3 py-2 text-xs"
                    required
                  />
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={newDoctorForm.sharePercent}
                    onChange={(e) =>
                      setNewDoctorForm({
                        ...newDoctorForm,
                        sharePercent: e.target.value,
                      })
                    }
                    className="w-20 rounded-lg border border-red-200 px-2 py-2 text-xs text-center"
                    title="نسبة الطبيب (%)"
                    required
                  />
                  <button
                    type="submit"
                    className="bg-red-800 hover:bg-red-900 text-white font-semibold px-3 py-2 rounded-lg text-xs"
                  >
                    إضافة
                  </button>
                </form>

                {doctorAdminMessage.text && (
                  <p
                    className={`text-xs ${
                      doctorAdminMessage.type === "success"
                        ? "text-emerald-700"
                        : "text-red-700"
                    }`}
                  >
                    {doctorAdminMessage.text}
                  </p>
                )}

                <div className="space-y-1.5 max-h-72 overflow-y-auto">
                  {doctors.map((d) => (
                    <div
                      key={d.name}
                      className="flex items-center justify-between bg-[#fdf8f8] border border-red-100 rounded-lg px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold">{d.name}</span>{" "}
                        <span className="text-[11px] text-red-800">
                          ({d.sharePercent ?? 40}%)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveDoctor(d.name)}
                        className="text-red-600 hover:underline text-[11px]"
                      >
                        حذف
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 pt-6 space-y-6">
        {showLastThreeDaysLabReminder && (
          <div className="bg-red-50 border border-red-200 text-red-950 rounded-xl px-4 py-3 text-xs font-semibold flex items-center justify-between">
            <span>
              تنبيه نهاية الشهر: نحن في الثلاثة أيام الأخيرة من الشهر، يرجى
              إدخال قيمة المعمل لكل طبيب وحساب المرتب.
            </span>
          </div>
        )}

        {isAdmin && (
          <div className="flex flex-nowrap items-center gap-2 bg-white p-1.5 rounded-xl border border-red-100 w-full sm:w-fit overflow-x-auto shadow-sm">
            <button
              type="button"
              onClick={() => setAdminTab("overview")}
              className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${
                adminTab === "overview"
                  ? "bg-red-800 text-white"
                  : "text-slate-700 hover:bg-red-50"
              }`}
            >
              الملخص والتقارير والسجلات
            </button>
            <button
              type="button"
              onClick={() => setAdminTab("operations")}
              className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${
                adminTab === "operations"
                  ? "bg-red-800 text-white"
                  : "text-slate-700 hover:bg-red-50"
              }`}
            >
              إضافة إيراد / مصروف / سحب ممرضة
            </button>
            <button
              type="button"
              onClick={() => setAdminTab("analytics")}
              className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${
                adminTab === "analytics"
                  ? "bg-red-800 text-white"
                  : "text-slate-700 hover:bg-red-50"
              }`}
            >
              إحصائيات الأطباء والسنوية
            </button>
            <button
              type="button"
              onClick={() => setAdminTab("expenses")}
              className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${
                adminTab === "expenses"
                  ? "bg-red-800 text-white"
                  : "text-slate-700 hover:bg-red-50"
              }`}
            >
              مصاريف الشهر
            </button>
          </div>
        )}

        {isAdmin && adminTab === "expenses" && (
          <section className="bg-white p-5 rounded-xl border border-red-100 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-red-950">
                  مصاريف الشهر ({displayMonthOnly})
                </h2>
                <p className="text-xs text-slate-500">
                  عرض تفاصيل المصروفات المسجلة خلال الشهر ومن قام بإدخالها
                </p>
              </div>
              <div className="bg-red-50 border border-red-200 text-red-950 px-3 py-1.5 rounded-lg text-xs font-bold">
                إجمالي المصاريف: {formatNumber(totalExpenses)}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm border-collapse">
                <thead>
                  <tr className="border-b border-red-100 text-slate-600 text-xs bg-red-50/40">
                    <th className="py-2.5 px-3">التاريخ</th>
                    <th className="py-2.5 px-3">فئة المصروف</th>
                    <th className="py-2.5 px-3">المبلغ</th>
                    <th className="py-2.5 px-3">ملاحظات</th>
                    <th className="py-2.5 px-3">المدخل</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="text-center py-6 text-slate-400 text-xs"
                      >
                        لا توجد مصاريف مسجلة لهذا الشهر بعد.
                      </td>
                    </tr>
                  ) : (
                    expenses.map((exp) => (
                      <tr
                        key={exp.id}
                        className="border-b border-red-50 hover:bg-red-50/30"
                      >
                        <td className="py-2.5 px-3">{exp.accounting_date}</td>
                        <td className="py-2.5 px-3 font-medium">
                          {exp.category || "-"}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-red-800">
                          {formatNumber(exp.amount || 0)}
                        </td>
                        <td className="py-2.5 px-3">{exp.notes || "-"}</td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {exp.entered_by_name || "-"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {isAdmin && adminTab === "analytics" && (
          <AnnualChartView
            year={activeYear}
            doctorsComparison={annualAnalytics.doctorsComparison}
            monthlySeries={annualAnalytics.monthlySeries}
            selectedDoctorKey={chartDoctorFilter}
            onSelectDoctorKey={setChartDoctorFilter}
            allDoctorsKey="__ALL__"
          />
        )}

        {isAdmin && adminTab === "overview" && (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white p-4 rounded-xl border border-red-100 shadow-sm">
                <p className="text-xs text-slate-500">
                  إجمالي إيرادات الشهر ({displayMonthOnly})
                </p>
                <p className="text-2xl font-bold text-red-950 mt-1">
                  {formatNumber(totalMonthRevenue)}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  نقدي: {formatNumber(totalCash)} | بطاقة:{" "}
                  {formatNumber(totalCard)} | جهات عامة:{" "}
                  {formatNumber(totalPublicEntities)}
                </p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-red-100 shadow-sm">
                <p className="text-xs text-slate-500">مرتبات الأطباء</p>
                <p className="text-2xl font-bold text-red-800 mt-1">
                  {formatNumber(totalDoctorsSalaries)}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  يُخصم المعمل من إيراد الطبيب ثم تُحسب النسبة والجهات العامة بشكل مستقل
                </p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-red-100 shadow-sm">
                <p className="text-xs text-slate-500">إجمالي المعمل للشهر</p>
                <p className="text-2xl font-bold text-teal-800 mt-1">
                  {formatNumber(labTotalsForMonth.total)}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  كاش: {formatNumber(labTotalsForMonth.cash)} | بطاقة:{" "}
                  {formatNumber(labTotalsForMonth.card)} | جهات عامة:{" "}
                  {formatNumber(labTotalsForMonth.publicLab)}
                </p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-red-100 shadow-sm">
                <p className="text-xs text-slate-500">
                  الإيجار + المصروفات (شاملة رواتب الأطباء والتمريض)
                </p>
                <p className="text-2xl font-bold text-amber-800 mt-1">
                  {formatNumber(
                    (Number(clinicRent) || 0) + combinedClinicExpenses
                  )}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  إيجار: {formatNumber(clinicRent)} | مصروفات:{" "}
                  {formatNumber(totalExpenses)} | أطباء:{" "}
                  {formatNumber(totalDoctorsSalaries)} | تمريض:{" "}
                  {formatNumber(totalNursesSalaries)} | سحب تمريض:{" "}
                  {formatNumber(totalNurseWithdrawals)}
                </p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-red-100 shadow-sm">
                <p className="text-xs text-slate-500">صافي ربح العيادة التقديري</p>
                <p
                  className={`text-2xl font-bold mt-1 ${
                    netClinicProfit >= 0 ? "text-teal-800" : "text-red-700"
                  }`}
                >
                  {formatNumber(netClinicProfit)}
                </p>
              </div>
            </section>

            <section className="bg-white p-5 rounded-xl border border-red-100 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-red-950">
                    ملخص وتفاصيل الطبيب لشهر ({displayMonthOnly})
                  </h2>
                  <p className="text-xs text-slate-500">
                    اختر الشهر من الأعلى ثم اختر الطبيب لإدخال المعمل (يُخصم من
                    إجمالي إيراد الطبيب) وحساب المرتب ونسخ الرسالة
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-xs font-medium text-slate-600">
                    الطبيب:
                  </label>
                  <select
                    value={selectedDoctorReport}
                    onChange={(e) => setSelectedDoctorReport(e.target.value)}
                    className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold bg-white text-red-950 focus:outline-none focus:border-red-700"
                  >
                    {doctors.map((d) => (
                      <option key={d.name} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-10 gap-3">
                <div className="bg-[#fdf8f8] border border-red-100 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">إجمالي الإيراد</p>
                  <p className="text-base font-bold text-red-950 mt-0.5">
                    {formatNumber(selectedDoctorDetails.totalRev)}
                  </p>
                </div>
                <div className="bg-[#fdf8f8] border border-red-100 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">إيراد بعد المعمل</p>
                  <p className="text-base font-bold text-red-900 mt-0.5">
                    {formatNumber(selectedDoctorDetails.netRevenueAfterLab)}
                  </p>
                </div>
                <div className="bg-[#fdf8f8] border border-red-100 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">كاش / بطاقة</p>
                  <p className="text-xs font-bold text-slate-800 mt-1">
                    {formatNumber(selectedDoctorDetails.cash)} /{" "}
                    {formatNumber(selectedDoctorDetails.card)}
                  </p>
                </div>
                <div className="bg-[#fdf8f8] border border-red-100 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">جهات عامة</p>
                  <p className="text-base font-bold text-red-800 mt-0.5">
                    {formatNumber(selectedDoctorDetails.publicEntities)}
                  </p>
                </div>
                <div className="bg-[#fdf8f8] border border-red-100 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">
                    نسبة الطبيب ({selectedDoctorDetails.shareRate}%)
                  </p>
                  <p className="text-base font-bold text-red-700 mt-0.5">
                    {formatNumber(selectedDoctorDetails.shareValue)}
                  </p>
                </div>
                <div className="bg-[#fdf8f8] border border-red-100 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">معمل كاش / بطاقة</p>
                  <p className="text-xs font-bold text-amber-800 mt-1">
                    {formatNumber(selectedDoctorDetails.labCash)} /{" "}
                    {formatNumber(selectedDoctorDetails.labCard)}
                  </p>
                </div>
                <div className="bg-[#fdf8f8] border border-red-100 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">سحب الدكتور</p>
                  <p className="text-base font-bold text-red-800 mt-0.5">
                    {formatNumber(selectedDoctorDetails.doctorWithdrawals)}
                  </p>
                </div>
                <div className="bg-[#fdf8f8] border border-red-100 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">المرتب</p>
                  <p className="text-base font-bold text-teal-800 mt-0.5">
                    {formatNumber(selectedDoctorDetails.salary)}
                  </p>
                </div>
                <div className="bg-[#fdf8f8] border border-red-100 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">المرتب بالكاش</p>
                  <p className="text-xs font-bold text-slate-800 mt-1">
                    {formatNumber(selectedDoctorDetails.salaryCash)}
                  </p>
                </div>
                <div className="bg-[#fdf8f8] border border-red-100 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">
                    المرتب بالبطاقة / جهات عامة
                  </p>
                  <p className="text-xs font-bold text-slate-800 mt-1">
                    {formatNumber(selectedDoctorDetails.salaryCard)} /{" "}
                    {formatNumber(selectedDoctorDetails.salaryPublic)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
                <form
                  onSubmit={handleSaveDoctorLab}
                  className="bg-[#fdf8f8] border border-red-100 rounded-xl p-4 space-y-3"
                >
                  <h3 className="text-xs font-bold text-red-950">
                    خصم المعمل من إيراد الطبيب (
                    {selectedDoctorDetails.cleanDocName}) — الشهر{" "}
                    {displayMonthOnly}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        المعمل بالكاش
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={labCashInput}
                        onChange={(e) => setLabCashInput(e.target.value)}
                        placeholder="0"
                        className="w-full rounded-lg border border-red-200 px-3 py-2 text-xs bg-white focus:outline-none focus:border-red-700"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        المعمل بالبطاقة
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={labCardInput}
                        onChange={(e) => setLabCardInput(e.target.value)}
                        placeholder="0"
                        className="w-full rounded-lg border border-red-200 px-3 py-2 text-xs bg-white focus:outline-none focus:border-red-700"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        المعمل للجهات العامة
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={labPublicInput}
                        onChange={(e) => setLabPublicInput(e.target.value)}
                        placeholder="0"
                        className="w-full rounded-lg border border-red-200 px-3 py-2 text-xs bg-white focus:outline-none focus:border-red-700"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="bg-red-800 hover:bg-red-900 text-white font-semibold px-4 py-2 rounded-lg text-xs"
                  >
                    حفظ المعمل وحساب المرتب
                  </button>
                  {labSavedMessage && (
                    <p className="text-xs text-teal-800">{labSavedMessage}</p>
                  )}
                </form>

                <div className="bg-[#fdf8f8] border border-red-100 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-red-950">
                      رسالة الطبيب للنسخ
                    </h3>
                    <button
                      type="button"
                      onClick={handleCopyDoctorMessage}
                      className="text-xs bg-red-800 hover:bg-red-900 text-white px-3 py-1 rounded-lg font-medium"
                    >
                      نسخ الرسالة
                    </button>
                  </div>
                  <textarea
                    readOnly
                    rows={14}
                    value={selectedDoctorDetails.messageLines}
                    className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-800"
                  />
                  {copyMessage && (
                    <p className="text-xs text-teal-800">{copyMessage}</p>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-red-100 text-slate-600 bg-red-50/40">
                      <th className="py-2 px-3">التاريخ</th>
                      <th className="py-2 px-3">نقدي</th>
                      <th className="py-2 px-3">بطاقة</th>
                      <th className="py-2 px-3">جهات عامة</th>
                      <th className="py-2 px-3">تفاصيل السحب</th>
                      <th className="py-2 px-3">ملاحظات</th>
                      <th className="py-2 px-3">المدخل</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedDoctorDetails.rows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="text-center py-4 text-slate-400"
                        >
                          لا توجد سجلات لهذا الطبيب في الشهر {displayMonthOnly}.
                        </td>
                      </tr>
                    ) : (
                      selectedDoctorDetails.rows.map((r) => (
                        <tr
                          key={r.id}
                          className="border-b border-red-50 hover:bg-red-50/30"
                        >
                          <td className="py-2 px-3">{r.accounting_date}</td>
                          <td className="py-2 px-3">{r.cash_amount || 0}</td>
                          <td className="py-2 px-3">{r.card_amount || 0}</td>
                          <td className="py-2 px-3">{r.unit_amount || 0}</td>
                          <td className="py-2 px-3">
                            {(Number(r.withdrawal_amount) || 0) > 0
                              ? `${formatNumber(r.withdrawal_amount)} (${getWithdrawalTypeLabel(r.withdrawal_type)})`
                              : "0"}
                          </td>
                          <td className="py-2 px-3">{r.notes || "-"}</td>
                          <td className="py-2 px-3 text-slate-500">
                            {r.entered_by_name || "-"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-white p-5 rounded-xl border border-red-100 shadow-sm overflow-x-auto">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-red-950">
                  سجل الإيرادات الكامل (الشهر {displayMonthOnly})
                </h2>
                {loading && (
                  <span className="text-xs text-slate-400">
                    جاري التحديث...
                  </span>
                )}
              </div>

              <table className="w-full text-right text-sm border-collapse">
                <thead>
                  <tr className="border-b border-red-100 text-slate-600 text-xs bg-red-50/40">
                    <th className="py-2.5 px-3">التاريخ</th>
                    <th className="py-2.5 px-3">الطبيب</th>
                    <th className="py-2.5 px-3">نقدي</th>
                    <th className="py-2.5 px-3">بطاقة</th>
                    <th className="py-2.5 px-3">جهات عامة</th>
                    <th className="py-2.5 px-3">تفاصيل السحب</th>
                    <th className="py-2.5 px-3">المدخل</th>
                    <th className="py-2.5 px-3">إجراء</th>
                  </tr>
                </thead>
                <tbody>
                  {revenues.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="text-center py-6 text-slate-400 text-xs"
                      >
                        لا توجد إيرادات مسجلة لهذا الشهر بعد.
                      </td>
                    </tr>
                  ) : (
                    revenues.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-red-50 hover:bg-red-50/30"
                      >
                        <td className="py-2.5 px-3">{row.accounting_date}</td>
                        <td className="py-2.5 px-3 font-medium">
                          {cleanDoctorTitle(row.doctor_name)}
                        </td>
                        <td className="py-2.5 px-3">{row.cash_amount || 0}</td>
                        <td className="py-2.5 px-3">{row.card_amount || 0}</td>
                        <td className="py-2.5 px-3">{row.unit_amount || 0}</td>
                        <td className="py-2.5 px-3">
                          {(Number(row.withdrawal_amount) || 0) > 0
                            ? `${formatNumber(row.withdrawal_amount)} (${getWithdrawalTypeLabel(row.withdrawal_type)})`
                            : "0"}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">
                          {row.entered_by_name || "-"}
                        </td>
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => startEditRevenue(row)}
                            className="text-xs bg-red-50 text-red-800 hover:bg-red-100 border border-red-200 px-2.5 py-1 rounded-md font-medium"
                          >
                            تعديل
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </section>
          </>
        )}

        {isAdmin && adminTab === "operations" && (
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-red-100 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-red-950">
                  {editingRevenueId
                    ? "تعديل سجل إيراد الطبيب"
                    : "إضافة إيراد يومي للطبيب"}
                </h2>
                <span className="text-xs bg-red-50 text-red-800 px-2.5 py-1 rounded-md border border-red-200">
                  يبدأ اليوم الساعة 9:00 صباحاً
                </span>
              </div>

              <form
                onSubmit={handleSaveRevenue}
                className="grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    التاريخ المحاسبي
                  </label>
                  <input
                    type="date"
                    value={accountingDate}
                    onChange={(e) => setAccountingDate(e.target.value)}
                    className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm bg-white focus:outline-none focus:border-red-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    الطبيب
                  </label>
                  <select
                    value={revForm.doctor_name}
                    onChange={(e) =>
                      setRevForm({ ...revForm, doctor_name: e.target.value })
                    }
                    className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm bg-white focus:outline-none focus:border-red-700"
                  >
                    {doctors.map((doc) => (
                      <option key={doc.name} value={doc.name}>
                        {doc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    نقدي (Cash)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={revForm.cash_amount}
                    onChange={(e) =>
                      setRevForm({ ...revForm, cash_amount: e.target.value })
                    }
                    placeholder="0"
                    className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    بطاقة (Card)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={revForm.card_amount}
                    onChange={(e) =>
                      setRevForm({ ...revForm, card_amount: e.target.value })
                    }
                    placeholder="0"
                    className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    جهات عامة
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={revForm.unit_amount}
                    onChange={(e) =>
                      setRevForm({ ...revForm, unit_amount: e.target.value })
                    }
                    placeholder="0"
                    className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    مبلغ سحب الطبيب
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={revForm.withdrawal_amount}
                    onChange={(e) =>
                      setRevForm({
                        ...revForm,
                        withdrawal_amount: e.target.value,
                      })
                    }
                    placeholder="0"
                    className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    تفاصيل السحب (نوع السحب)
                  </label>
                  <select
                    value={revForm.withdrawal_type}
                    onChange={(e) =>
                      setRevForm({
                        ...revForm,
                        withdrawal_type: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm bg-white focus:outline-none focus:border-red-700"
                  >
                    {DOCTOR_WITHDRAWAL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    ملاحظات
                  </label>
                  <input
                    type="text"
                    value={revForm.notes}
                    onChange={(e) =>
                      setRevForm({ ...revForm, notes: e.target.value })
                    }
                    placeholder="اختياري..."
                    className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                  />
                </div>

                <div className="sm:col-span-2 flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 bg-red-800 hover:bg-red-900 text-white font-semibold py-2.5 rounded-lg text-sm transition"
                  >
                    {editingRevenueId ? "حفظ التعديل" : "حفظ الإيراد"}
                  </button>
                  {editingRevenueId && (
                    <button
                      type="button"
                      onClick={cancelEditRevenue}
                      className="px-4 bg-red-50 hover:bg-red-100 text-red-900 font-medium py-2.5 rounded-lg text-sm"
                    >
                      إلغاء
                    </button>
                  )}
                </div>
              </form>
            </div>

            <div className="space-y-5">
              <form
                onSubmit={handleSaveNurseWithdrawal}
                className="bg-white p-4 rounded-xl border border-red-100 shadow-sm space-y-3"
              >
                <h3 className="text-sm font-bold text-red-950">
                  إضافة سحب للممرضة
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={nurseWithdrawalForm.nurse_name}
                    onChange={(e) =>
                      setNurseWithdrawalForm({
                        ...nurseWithdrawalForm,
                        nurse_name: e.target.value,
                      })
                    }
                    className="rounded-lg border border-red-200 px-3 py-2 text-xs bg-white focus:outline-none focus:border-red-700"
                    required
                  >
                    {activeNursesWithSalary.map((n) => (
                      <option key={n.name} value={n.name}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={nurseWithdrawalForm.amount}
                    onChange={(e) =>
                      setNurseWithdrawalForm({
                        ...nurseWithdrawalForm,
                        amount: e.target.value,
                      })
                    }
                    placeholder="المبلغ"
                    className="rounded-lg border border-red-200 px-3 py-2 text-xs"
                    required
                  />
                </div>
                <input
                  type="text"
                  value={nurseWithdrawalForm.notes}
                  onChange={(e) =>
                    setNurseWithdrawalForm({
                      ...nurseWithdrawalForm,
                      notes: e.target.value,
                    })
                  }
                  placeholder="ملاحظة (اختياري)"
                  className="w-full rounded-lg border border-red-200 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-full bg-red-800 hover:bg-red-900 text-white font-semibold py-2 rounded-lg text-xs transition"
                >
                  حفظ سحب الممرضة
                </button>
              </form>

              <form
                onSubmit={handleSaveExpense}
                className="bg-white p-4 rounded-xl border border-red-100 shadow-sm space-y-3"
              >
                <h3 className="text-sm font-bold text-red-950">
                  إضافة مصروف للعيادة
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={expenseForm.category}
                    onChange={(e) =>
                      setExpenseForm({
                        ...expenseForm,
                        category: e.target.value,
                      })
                    }
                    className="rounded-lg border border-red-200 px-3 py-2 text-xs bg-white focus:outline-none focus:border-red-700"
                    required
                  >
                    {EXPENSE_CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={expenseForm.amount}
                    onChange={(e) =>
                      setExpenseForm({ ...expenseForm, amount: e.target.value })
                    }
                    placeholder="المبلغ"
                    className="rounded-lg border border-red-200 px-3 py-2 text-xs"
                    required
                  />
                </div>
                <input
                  type="text"
                  value={expenseForm.notes}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, notes: e.target.value })
                  }
                  placeholder="تفاصيل إضافية (اختياري)"
                  className="w-full rounded-lg border border-red-200 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-full bg-red-950 hover:bg-black text-white font-semibold py-2 rounded-lg text-xs transition"
                >
                  حفظ المصروف
                </button>
              </form>
            </div>
          </section>
        )}

        {isNurse && (
          <>
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-red-100 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-bold text-red-950">
                    {editingRevenueId
                      ? "تعديل سجل إيراد الطبيب"
                      : "تسجيل إيراد يومي للطبيب"}
                  </h2>
                  <span className="text-xs bg-red-50 text-red-800 px-2.5 py-1 rounded-md border border-red-200">
                    يبدأ اليوم الساعة 9:00 صباحاً
                  </span>
                </div>

                <form
                  onSubmit={handleSaveRevenue}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                >
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      التاريخ المحاسبي (تلقائي)
                    </label>
                    <input
                      type="date"
                      value={accountingDate}
                      disabled
                      className="w-full rounded-lg border border-red-100 px-3 py-2 text-sm bg-red-50/40 text-slate-700 cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      الطبيب
                    </label>
                    <select
                      value={revForm.doctor_name}
                      onChange={(e) =>
                        setRevForm({ ...revForm, doctor_name: e.target.value })
                      }
                      className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm bg-white"
                    >
                      {doctors.map((doc) => (
                        <option key={doc.name} value={doc.name}>
                          {doc.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      نقدي (Cash)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={revForm.cash_amount}
                      onChange={(e) =>
                        setRevForm({ ...revForm, cash_amount: e.target.value })
                      }
                      placeholder="0"
                      className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      بطاقة (Card)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={revForm.card_amount}
                      onChange={(e) =>
                        setRevForm({ ...revForm, card_amount: e.target.value })
                      }
                      placeholder="0"
                      className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      جهات عامة
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={revForm.unit_amount}
                      onChange={(e) =>
                        setRevForm({ ...revForm, unit_amount: e.target.value })
                      }
                      placeholder="0"
                      className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      مبلغ سحب الطبيب
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={revForm.withdrawal_amount}
                      onChange={(e) =>
                        setRevForm({
                          ...revForm,
                          withdrawal_amount: e.target.value,
                        })
                      }
                      placeholder="0"
                      className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      تفاصيل السحب (نوع السحب)
                    </label>
                    <select
                      value={revForm.withdrawal_type}
                      onChange={(e) =>
                        setRevForm({
                          ...revForm,
                          withdrawal_type: e.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm bg-white focus:outline-none focus:border-red-700"
                    >
                      {DOCTOR_WITHDRAWAL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      ملاحظات
                    </label>
                    <input
                      type="text"
                      value={revForm.notes}
                      onChange={(e) =>
                        setRevForm({ ...revForm, notes: e.target.value })
                      }
                      placeholder="اختياري..."
                      className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2 flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 bg-red-800 hover:bg-red-900 text-white font-semibold py-2.5 rounded-lg text-sm transition"
                    >
                      {editingRevenueId ? "حفظ التعديل" : "حفظ الإيراد"}
                    </button>
                    {editingRevenueId && (
                      <button
                        type="button"
                        onClick={cancelEditRevenue}
                        className="px-4 bg-red-50 hover:bg-red-100 text-red-900 font-medium py-2.5 rounded-lg text-sm"
                      >
                        إلغاء
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <div className="space-y-5">
                <form
                  onSubmit={handleSaveNurseWithdrawal}
                  className="bg-white p-4 rounded-xl border border-red-100 shadow-sm space-y-3"
                >
                  <h3 className="text-sm font-bold text-red-950">
                    تسجيل سحب الممرضة
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={nurseWithdrawalForm.nurse_name}
                      onChange={(e) =>
                        setNurseWithdrawalForm({
                          ...nurseWithdrawalForm,
                          nurse_name: e.target.value,
                        })
                      }
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs bg-white focus:outline-none focus:border-red-700"
                      required
                    >
                      {activeNursesWithSalary.map((n) => (
                        <option key={n.name} value={n.name}>
                          {n.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={nurseWithdrawalForm.amount}
                      onChange={(e) =>
                        setNurseWithdrawalForm({
                          ...nurseWithdrawalForm,
                          amount: e.target.value,
                        })
                      }
                      placeholder="المبلغ"
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs"
                      required
                    />
                  </div>
                  <input
                    type="text"
                    value={nurseWithdrawalForm.notes}
                    onChange={(e) =>
                      setNurseWithdrawalForm({
                        ...nurseWithdrawalForm,
                        notes: e.target.value,
                      })
                    }
                    placeholder="ملاحظة (اختياري)"
                    className="w-full rounded-lg border border-red-200 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="w-full bg-red-800 hover:bg-red-900 text-white font-semibold py-2 rounded-lg text-xs transition"
                  >
                    حفظ سحب الممرضة
                  </button>
                </form>

                <form
                  onSubmit={handleSaveExpense}
                  className="bg-white p-4 rounded-xl border border-red-100 shadow-sm space-y-3"
                >
                  <h3 className="text-sm font-bold text-red-950">
                    تسجيل مصروف للعيادة
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={expenseForm.category}
                      onChange={(e) =>
                        setExpenseForm({
                          ...expenseForm,
                          category: e.target.value,
                        })
                      }
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs bg-white focus:outline-none focus:border-red-700"
                      required
                    >
                      {EXPENSE_CATEGORY_OPTIONS.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={expenseForm.amount}
                      onChange={(e) =>
                        setExpenseForm({
                          ...expenseForm,
                          amount: e.target.value,
                        })
                      }
                      placeholder="المبلغ"
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs"
                      required
                    />
                  </div>
                  <input
                    type="text"
                    value={expenseForm.notes}
                    onChange={(e) =>
                      setExpenseForm({ ...expenseForm, notes: e.target.value })
                    }
                    placeholder="تفاصيل إضافية (اختياري)"
                    className="w-full rounded-lg border border-red-200 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="w-full bg-red-950 hover:bg-black text-white font-semibold py-2 rounded-lg text-xs transition"
                  >
                    حفظ المصروف
                  </button>
                </form>
              </div>
            </section>

            <section className="bg-white p-5 rounded-xl border border-red-100 shadow-sm overflow-x-auto">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-red-950">
                  سجل إيراداتي ({staffName}) — الشهر {displayMonthOnly}
                </h2>
                {loading && (
                  <span className="text-xs text-slate-400">
                    جاري التحديث...
                  </span>
                )}
              </div>

              <table className="w-full text-right text-sm border-collapse">
                <thead>
                  <tr className="border-b border-red-100 text-slate-600 text-xs bg-red-50/40">
                    <th className="py-2.5 px-3">التاريخ</th>
                    <th className="py-2.5 px-3">الطبيب</th>
                    <th className="py-2.5 px-3">نقدي</th>
                    <th className="py-2.5 px-3">بطاقة</th>
                    <th className="py-2.5 px-3">جهات عامة</th>
                    <th className="py-2.5 px-3">تفاصيل السحب</th>
                    <th className="py-2.5 px-3">المدخل</th>
                    <th className="py-2.5 px-3">إجراء</th>
                  </tr>
                </thead>
                <tbody>
                  {revenues.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="text-center py-6 text-slate-400 text-xs"
                      >
                        لا توجد إيرادات مسجلة باسمك لهذا الشهر بعد.
                      </td>
                    </tr>
                  ) : (
                    revenues.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-red-50 hover:bg-red-50/30"
                      >
                        <td className="py-2.5 px-3">{row.accounting_date}</td>
                        <td className="py-2.5 px-3 font-medium">
                          {cleanDoctorTitle(row.doctor_name)}
                        </td>
                        <td className="py-2.5 px-3">{row.cash_amount || 0}</td>
                        <td className="py-2.5 px-3">{row.card_amount || 0}</td>
                        <td className="py-2.5 px-3">{row.unit_amount || 0}</td>
                        <td className="py-2.5 px-3">
                          {(Number(row.withdrawal_amount) || 0) > 0
                            ? `${formatNumber(row.withdrawal_amount)} (${getWithdrawalTypeLabel(row.withdrawal_type)})`
                            : "0"}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">
                          {row.entered_by_name || "-"}
                        </td>
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => startEditRevenue(row)}
                            className="text-xs bg-red-50 text-red-800 hover:bg-red-100 border border-red-200 px-2.5 py-1 rounded-md font-medium"
                          >
                            تعديل
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
