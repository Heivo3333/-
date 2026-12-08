import React, { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseAnonKey);

const PINS = {
  ADMIN: "1234",
  NURSE: "0000",
};

const TABLES = {
  REVENUES: "revenues",
  EXPENSES: "expenses",
  NURSE_WITHDRAWALS: "nurse_withdrawals",
  DOCTORS: "doctors",
};

const DEFAULT_DOCTORS = [{ id: null, name: "طاهر بن عياد" }];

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

export default function App() {
  const [role, setRole] = useState(() => localStorage.getItem("clinic_role") || "");
  const [staffName, setStaffName] = useState(
    () => localStorage.getItem("clinic_staff") || "أمل"
  );
  const [pinInput, setPinInput] = useState("");
  const [loginError, setLoginError] = useState("");

  const [accountingDate, setAccountingDate] = useState(() =>
    getClinicAccountingDate()
  );
  const currentMonthPrefix = accountingDate.slice(0, 7);

  const [doctors, setDoctors] = useState(DEFAULT_DOCTORS);
  const [revenues, setRevenues] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [nurseWithdrawals, setNurseWithdrawals] = useState([]);
  const [loading, setLoading] = useState(false);

  const [editingRevenueId, setEditingRevenueId] = useState(null);
  const [revForm, setRevForm] = useState({
    doctor_name: DEFAULT_DOCTORS[0].name,
    cash_amount: "",
    card_amount: "",
    unit_amount: "",
    withdrawal_amount: "",
    withdrawal_type: "cash",
    notes: "",
  });

  const [nurseWithdrawalForm, setNurseWithdrawalForm] = useState({
    nurse_name: "أمل",
    amount: "",
    notes: "",
  });

  const [expenseForm, setExpenseForm] = useState({
    category: "",
    amount: "",
    notes: "",
  });

  const isNurse = role === "nurse";
  const isAdmin = role === "admin";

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
  }, [role, currentMonthPrefix]);

  async function fetchAllData() {
    setLoading(true);
    try {
      const { data: docData, error: docErr } = await supabase
        .from(TABLES.DOCTORS)
        .select("*");
      if (!docErr && docData && docData.length > 0) {
        const mappedDoctors = docData.map((d) => ({
          id: d.id || null,
          name: d.name || d.doctor_name || "طبيب",
        }));
        setDoctors(mappedDoctors);
        setRevForm((prev) => ({
          ...prev,
          doctor_name: prev.doctor_name || mappedDoctors[0].name,
        }));
      }

      const { data: revData, error: revErr } = await supabase
        .from(TABLES.REVENUES)
        .select("*")
        .gte("accounting_date", `${currentMonthPrefix}-01`)
        .lte("accounting_date", `${currentMonthPrefix}-31`)
        .order("accounting_date", { ascending: false })
        .order("actual_timestamp", { ascending: false });

      if (revErr) {
        console.error("Error loading revenues:", revErr);
      } else if (revData) {
        setRevenues(revData);
      }

      if (isAdmin) {
        const { data: expData, error: expErr } = await supabase
          .from(TABLES.EXPENSES)
          .select("*")
          .gte("accounting_date", `${currentMonthPrefix}-01`)
          .lte("accounting_date", `${currentMonthPrefix}-31`);
        if (!expErr && expData) setExpenses(expData);

        const { data: nwData, error: nwErr } = await supabase
          .from(TABLES.NURSE_WITHDRAWALS)
          .select("*")
          .gte("accounting_date", `${currentMonthPrefix}-01`)
          .lte("accounting_date", `${currentMonthPrefix}-31`);
        if (!nwErr && nwData) setNurseWithdrawals(nwData);
      }
    } catch (err) {
      console.error("Error loading clinic data:", err);
    } finally {
      setLoading(false);
    }
  }

  function handleLogin(e) {
    e.preventDefault();
    if (pinInput === PINS.ADMIN) {
      setRole("admin");
      localStorage.setItem("clinic_role", "admin");
      localStorage.setItem("clinic_staff", staffName || "الإدارة");
      setLoginError("");
    } else if (pinInput === PINS.NURSE) {
      setRole("nurse");
      localStorage.setItem("clinic_role", "nurse");
      localStorage.setItem("clinic_staff", staffName || "أمل");
      setLoginError("");
    } else {
      setLoginError("رمز الدخول غير صحيح");
    }
  }

  function handleLogout() {
    setRole("");
    setPinInput("");
    localStorage.removeItem("clinic_role");
  }

  async function handleSaveRevenue(e) {
    e.preventDefault();
    const effectiveDate = isNurse ? getClinicAccountingDate() : accountingDate;
    const matchedDoctor = doctors.find((d) => d.name === revForm.doctor_name);
    const cashVal = Number(revForm.cash_amount) || 0;
    const cardVal = Number(revForm.card_amount) || 0;

    const payload = {
      accounting_date: effectiveDate,
      actual_timestamp: new Date().toISOString(),
      doctor_id: matchedDoctor?.id || null,
      doctor_name: revForm.doctor_name,
      cash_amount: cashVal,
      card_amount: cardVal,
      unit_amount: Number(revForm.unit_amount) || 0,
      withdrawal_amount: Number(revForm.withdrawal_amount) || 0,
      withdrawal_type:
        revForm.withdrawal_type || (cashVal > 0 ? "cash" : "card"),
      notes: revForm.notes.trim() || null,
      entered_by_name: staffName || "أمل",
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
      doctor_name: doctors[0]?.name || DEFAULT_DOCTORS[0].name,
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
    setEditingRevenueId(row.id);
    setRevForm({
      doctor_name: row.doctor_name || doctors[0]?.name || DEFAULT_DOCTORS[0].name,
      cash_amount: row.cash_amount ?? "",
      card_amount: row.card_amount ?? "",
      unit_amount: row.unit_amount ?? "",
      withdrawal_amount: row.withdrawal_amount ?? "",
      withdrawal_type: row.withdrawal_type || "cash",
      notes: row.notes || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEditRevenue() {
    setEditingRevenueId(null);
    setRevForm({
      doctor_name: doctors[0]?.name || DEFAULT_DOCTORS[0].name,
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

    const effectiveDate = isNurse ? getClinicAccountingDate() : accountingDate;
    const { error } = await supabase.from(TABLES.NURSE_WITHDRAWALS).insert([
      {
        accounting_date: effectiveDate,
        actual_timestamp: new Date().toISOString(),
        nurse_name: (nurseWithdrawalForm.nurse_name || staffName || "أمل").trim(),
        amount,
        notes: nurseWithdrawalForm.notes.trim() || null,
        entered_by_name: staffName || "أمل",
      },
    ]);

    if (error) {
      alert("خطأ في تسجيل سحب التمريض: " + error.message);
      return;
    }

    setNurseWithdrawalForm({
      nurse_name: staffName || "أمل",
      amount: "",
      notes: "",
    });
    alert("تم تسجيل سحب التمريض بنجاح");
    if (isAdmin) fetchAllData();
  }

  async function handleSaveExpense(e) {
    e.preventDefault();
    const amount = Number(expenseForm.amount);
    if (!expenseForm.category.trim() || !amount || amount <= 0) return;

    const effectiveDate = isNurse ? getClinicAccountingDate() : accountingDate;
    const { error } = await supabase.from(TABLES.EXPENSES).insert([
      {
        accounting_date: effectiveDate,
        actual_timestamp: new Date().toISOString(),
        category: expenseForm.category.trim(),
        amount,
        notes: expenseForm.notes.trim() || null,
        entered_by_name: staffName || "أمل",
      },
    ]);

    if (error) {
      alert("خطأ في تسجيل المصروف: " + error.message);
      return;
    }

    setExpenseForm({ category: "", amount: "", notes: "" });
    alert("تم تسجيل المصروف بنجاح");
    if (isAdmin) fetchAllData();
  }

  const totalCash = revenues.reduce(
    (acc, r) => acc + (Number(r.cash_amount) || 0),
    0
  );
  const totalCard = revenues.reduce(
    (acc, r) => acc + (Number(r.card_amount) || 0),
    0
  );
  const totalMonthRevenue = totalCash + totalCard;
  const doctorsShare = totalMonthRevenue * 0.4;
  const totalExpenses = expenses.reduce(
    (acc, x) => acc + (Number(x.amount) || 0),
    0
  );
  const totalNurseWithdrawals = nurseWithdrawals.reduce(
    (acc, w) => acc + (Number(w.amount) || 0),
    0
  );
  const netClinicProfit =
    totalMonthRevenue - doctorsShare - totalExpenses - totalNurseWithdrawals;

  if (!role) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-slate-100 flex items-center justify-center p-4"
      >
        <form
          onSubmit={handleLogin}
          className="bg-white rounded-2xl shadow-lg p-6 w-full max-w-sm space-y-4 border border-slate-200"
        >
          <div className="flex flex-col items-center text-center space-y-2">
            <img
              src="/logo.png"
              alt="شعار العيادة"
              className="h-20 w-20 object-contain rounded-xl"
            />
            <h1 className="text-xl font-bold text-slate-800">
              نظام إدارة عيادة الأسنان
            </h1>
            <p className="text-xs text-slate-500">
              اليوم المحاسبي الحالي: {getClinicAccountingDate()}
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              اسم المدخل
            </label>
            <input
              type="text"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="مثال: أمل"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              رمز الدخول (PIN)
            </label>
            <input
              type="password"
              inputMode="numeric"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-center tracking-widest text-lg"
              placeholder="••••"
              required
            />
          </div>

          {loginError && (
            <p className="text-xs text-red-600 text-center">{loginError}</p>
          )}

          <button
            type="submit"
            className="w-full bg-teal-700 hover:bg-teal-800 text-white font-semibold py-2.5 rounded-lg transition"
          >
            دخول
          </button>
        </form>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-slate-100 text-slate-800 pb-12">
      <header className="bg-white border-b border-slate-200 px-4 py-3 sticky top-0 z-10 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="شعار العيادة"
              className="h-11 w-11 object-contain rounded-lg border border-slate-100"
            />
            <div>
              <h1 className="text-base md:text-lg font-bold text-slate-900">
                نظام إدارة عيادة الأسنان
              </h1>
              <p className="text-xs text-slate-500">
                {staffName} ({isNurse ? "صلاحية التمريض" : "صلاحية الإدارة"}) •
                التاريخ المحاسبي: <strong>{accountingDate}</strong>
              </p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="text-xs bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 px-3 py-1.5 rounded-lg font-medium"
          >
            تسجيل خروج
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 pt-6 space-y-6">
        {isAdmin && (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs text-slate-500">إجمالي إيرادات الشهر</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {totalMonthRevenue.toLocaleString()}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                نقدي: {totalCash} | بطاقة: {totalCard}
              </p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs text-slate-500">نسب الأطباء (40%)</p>
              <p className="text-2xl font-bold text-sky-700 mt-1">
                {doctorsShare.toLocaleString()}
              </p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs text-slate-500">
                المصروفات + سحوبات التمريض
              </p>
              <p className="text-2xl font-bold text-amber-700 mt-1">
                {(totalExpenses + totalNurseWithdrawals).toLocaleString()}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                مصروفات: {totalExpenses} | تمريض: {totalNurseWithdrawals}
              </p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs text-slate-500">صافي ربح العيادة التقديري</p>
              <p
                className={`text-2xl font-bold mt-1 ${
                  netClinicProfit >= 0 ? "text-emerald-700" : "text-rose-600"
                }`}
              >
                {netClinicProfit.toLocaleString()}
              </p>
            </div>
          </section>
        )}

        <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-800">
                {editingRevenueId
                  ? "تعديل سجل إيراد الطبيب"
                  : "تسجيل إيراد يومي للطبيب"}
              </h2>
              <span className="text-xs bg-teal-50 text-teal-800 px-2.5 py-1 rounded-md border border-teal-200">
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
                  disabled={isNurse}
                  onChange={(e) => {
                    if (!isNurse) setAccountingDate(e.target.value);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-slate-100 text-slate-700 disabled:cursor-not-allowed"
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  الوحدات (Units)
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  مسحوبات الطبيب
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2 flex gap-2">
                <button
                  type="submit"
                  className="flex-1 bg-teal-700 hover:bg-teal-800 text-white font-semibold py-2.5 rounded-lg text-sm transition"
                >
                  {editingRevenueId ? "حفظ التعديل" : "حفظ الإيراد"}
                </button>
                {editingRevenueId && (
                  <button
                    type="button"
                    onClick={cancelEditRevenue}
                    className="px-4 bg-slate-200 hover:bg-slate-300 text-slate-800 font-medium py-2.5 rounded-lg text-sm"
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
              className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3"
            >
              <h3 className="text-sm font-bold text-slate-800">
                تسجيل سحب الممرضة
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={nurseWithdrawalForm.nurse_name}
                  onChange={(e) =>
                    setNurseWithdrawalForm({
                      ...nurseWithdrawalForm,
                      nurse_name: e.target.value,
                    })
                  }
                  placeholder="اسم الممرضة"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  required
                />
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
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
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
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full bg-amber-600 hover:bg-amber-700 text-white font-semibold py-2 rounded-lg text-xs transition"
              >
                حفظ سحب الممرضة
              </button>
            </form>

            <form
              onSubmit={handleSaveExpense}
              className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3"
            >
              <h3 className="text-sm font-bold text-slate-800">
                تسجيل مصروف للعيادة
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={expenseForm.category}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, category: e.target.value })
                  }
                  placeholder="بيان / فئة المصروف"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  required
                />
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={expenseForm.amount}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, amount: e.target.value })
                  }
                  placeholder="المبلغ"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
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
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full bg-slate-800 hover:bg-slate-900 text-white font-semibold py-2 rounded-lg text-xs transition"
              >
                حفظ المصروف
              </button>
            </form>
          </div>
        </section>

        <section className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-800">
              سجل الإيرادات ({currentMonthPrefix})
            </h2>
            {loading && (
              <span className="text-xs text-slate-400">جاري التحديث...</span>
            )}
          </div>

          <table className="w-full text-right text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 text-xs">
                <th className="py-2.5 px-3">التاريخ</th>
                <th className="py-2.5 px-3">الطبيب</th>
                <th className="py-2.5 px-3">نقدي</th>
                <th className="py-2.5 px-3">بطاقة</th>
                <th className="py-2.5 px-3">الوحدات</th>
                <th className="py-2.5 px-3">مسحوبات الطبيب</th>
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
                    className="border-b border-slate-100 hover:bg-slate-50"
                  >
                    <td className="py-2.5 px-3">{row.accounting_date}</td>
                    <td className="py-2.5 px-3 font-medium">
                      {row.doctor_name}
                    </td>
                    <td className="py-2.5 px-3">{row.cash_amount || 0}</td>
                    <td className="py-2.5 px-3">{row.card_amount || 0}</td>
                    <td className="py-2.5 px-3">{row.unit_amount || 0}</td>
                    <td className="py-2.5 px-3">
                      {row.withdrawal_amount || 0}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">
                      {row.entered_by_name || "-"}
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => startEditRevenue(row)}
                        className="text-xs bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200 px-2.5 py-1 rounded-md font-medium"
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
      </main>
    </div>
  );
}
