import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calculator,
  Calendar,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  LogOut,
  PlusCircle,
  Printer,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { supabase } from './supabaseClient';
import {
  EXPENSE_CATEGORIES,
  calculateClinicMonthlySummary,
  formatMoney,
  getMonthKey,
} from './utils/accounting';

const todayStr = () => new Date().toISOString().slice(0, 10);

export default function App() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // بيانات قاعدة البيانات
  const [staff, setStaff] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [revenues, setRevenues] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [nurseWithdrawals, setNurseWithdrawals] = useState([]);
  const [closures, setClosures] = useState([]);
  const [settingsList, setSettingsList] = useState([]);

  // الجلسة والتنقل
  const [currentUser, setCurrentUser] = useState(null);
  const [pinInput, setPinInput] = useState('');
  const [activeTab, setActiveTab] = useState('revenues');
  const [selectedMonth, setSelectedMonth] = useState(getMonthKey(todayStr()));

  // نماذج الإدخال
  const [revForm, setRevForm] = useState({
    accounting_date: todayStr(),
    doctor_id: '',
    cash_amount: '',
    card_amount: '',
    unit_amount: '',
    withdrawal_amount: '',
    withdrawal_type: 'cash',
    notes: '',
  });

  const [expForm, setExpForm] = useState({
    accounting_date: todayStr(),
    category: EXPENSE_CATEGORIES[0],
    amount: '',
    notes: '',
  });

  const [nurseForm, setNurseForm] = useState({
    accounting_date: todayStr(),
    nurse_id: '',
    amount: '',
    notes: '',
  });

  // إعدادات الشهر وإغلاق معامل الأطباء
  const [rentInput, setRentInput] = useState('7000');
  const [zindahInput, setZindahInput] = useState('0');
  const [labEdits, setLabEdits] = useState({});

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const fetchAllData = async (isBackground = false) => {
    if (isBackground) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');

    try {
      const [
        staffRes,
        doctorsRes,
        revenuesRes,
        expensesRes,
        nurseRes,
        closuresRes,
        settingsRes,
      ] = await Promise.all([
        supabase.from('staff').select('*').order('created_at', { ascending: true }),
        supabase.from('doctors').select('*').order('created_at', { ascending: true }),
        supabase
          .from('revenues')
          .select('*')
          .order('accounting_date', { ascending: false })
          .order('actual_timestamp', { ascending: false }),
        supabase
          .from('expenses')
          .select('*')
          .order('accounting_date', { ascending: false })
          .order('actual_timestamp', { ascending: false }),
        supabase
          .from('nurse_withdrawals')
          .select('*')
          .order('accounting_date', { ascending: false })
          .order('actual_timestamp', { ascending: false }),
        supabase.from('monthly_closures').select('*'),
        supabase.from('monthly_settings').select('*'),
      ]);

      const firstErr =
        staffRes.error ||
        doctorsRes.error ||
        revenuesRes.error ||
        expensesRes.error ||
        nurseRes.error ||
        closuresRes.error ||
        settingsRes.error;

      if (firstErr) throw firstErr;

      const loadedStaff = staffRes.data || [];
      const loadedDoctors = doctorsRes.data || [];

      setStaff(loadedStaff);
      setDoctors(loadedDoctors);
      setRevenues(revenuesRes.data || []);
      setExpenses(expensesRes.data || []);
      setNurseWithdrawals(nurseRes.data || []);
      setClosures(closuresRes.data || []);
      setSettingsList(settingsRes.data || []);

      if (loadedDoctors.length > 0) {
        setRevForm((prev) => ({
          ...prev,
          doctor_id: prev.doctor_id || loadedDoctors[0].id,
        }));
      }

      const nurses = loadedStaff.filter((s) => s.role === 'nurse');
      if (nurses.length > 0) {
        setNurseForm((prev) => ({
          ...prev,
          nurse_id: prev.nurse_id || nurses[0].id,
        }));
      }
    } catch (err) {
      setErrorMsg(err.message || 'تعذر تحميل البيانات من Supabase');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAllData(false);
  }, []);

  const currentMonthSettings = useMemo(
    () => settingsList.find((s) => s.month_key === selectedMonth) || null,
    [settingsList, selectedMonth]
  );

  useEffect(() => {
    setRentInput(String(currentMonthSettings?.rent_amount ?? 7000));
    setZindahInput(String(currentMonthSettings?.zindah_lab ?? 0));

    const nextEdits = {};
    doctors.forEach((doc) => {
      const existing = closures.find(
        (c) => c.month_key === selectedMonth && c.doctor_id === doc.id
      );
      nextEdits[doc.id] = {
        lab_cash: String(existing?.lab_cash ?? 0),
        lab_card: String(existing?.lab_card ?? 0),
      };
    });
    setLabEdits(nextEdits);
  }, [currentMonthSettings, closures, doctors, selectedMonth]);

  const monthlySummary = useMemo(
    () =>
      calculateClinicMonthlySummary({
        monthKey: selectedMonth,
        doctors,
        revenues,
        expenses,
        nurseWithdrawals,
        closures,
        settings: currentMonthSettings,
      }),
    [
      selectedMonth,
      doctors,
      revenues,
      expenses,
      nurseWithdrawals,
      closures,
      currentMonthSettings,
    ]
  );

  const handleLogin = (e) => {
    e.preventDefault();
    const cleanPin = pinInput.trim();
    const matched = staff.find(
      (member) => String(member.pin).trim() === cleanPin && member.is_active !== false
    );

    if (!matched) {
      setErrorMsg('رمز PIN غير صحيح. تأكد من الرمز وحاول مرة أخرى.');
      return;
    }

    setErrorMsg('');
    setCurrentUser(matched);
    setPinInput('');
    setActiveTab(matched.role === 'admin' ? 'admin' : 'revenues');
  };

  const handleAddRevenue = async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    const doc = doctors.find((d) => d.id === revForm.doctor_id);
    if (!doc) return;

    const payload = {
      accounting_date: revForm.accounting_date || todayStr(),
      actual_timestamp: new Date().toISOString(),
      doctor_id: doc.id,
      doctor_name: doc.name,
      cash_amount: Number(revForm.cash_amount || 0),
      card_amount: Number(revForm.card_amount || 0),
      unit_amount: Number(revForm.unit_amount || 0),
      withdrawal_amount: Number(revForm.withdrawal_amount || 0),
      withdrawal_type: revForm.withdrawal_type,
      notes: revForm.notes.trim() || null,
      entered_by_id: currentUser.id,
      entered_by_name: currentUser.name,
    };

    const { error } = await supabase.from('revenues').insert(payload);
    if (error) {
      setErrorMsg('خطأ أثناء حفظ الإيراد: ' + error.message);
      return;
    }

    setRevForm((prev) => ({
      ...prev,
      cash_amount: '',
      card_amount: '',
      unit_amount: '',
      withdrawal_amount: '',
      notes: '',
    }));
    showToast('تم تسجيل الإيراد بنجاح');
    fetchAllData(true);
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!currentUser || !expForm.amount) return;

    const payload = {
      accounting_date: expForm.accounting_date || todayStr(),
      actual_timestamp: new Date().toISOString(),
      category: expForm.category,
      amount: Number(expForm.amount || 0),
      notes: expForm.notes.trim() || null,
      entered_by_id: currentUser.id,
      entered_by_name: currentUser.name,
    };

    const { error } = await supabase.from('expenses').insert(payload);
    if (error) {
      setErrorMsg('خطأ أثناء حفظ المصروف: ' + error.message);
      return;
    }

    setExpForm((prev) => ({ ...prev, amount: '', notes: '' }));
    showToast('تم تسجيل المصروف بنجاح');
    fetchAllData(true);
  };

  const handleAddNurseWithdrawal = async (e) => {
    e.preventDefault();
    if (!currentUser || !nurseForm.amount) return;
    const nurse = staff.find((s) => s.id === nurseForm.nurse_id);
    if (!nurse) return;

    const payload = {
      accounting_date: nurseForm.accounting_date || todayStr(),
      actual_timestamp: new Date().toISOString(),
      nurse_id: nurse.id,
      nurse_name: nurse.name,
      amount: Number(nurseForm.amount || 0),
      notes: nurseForm.notes.trim() || null,
      entered_by_name: currentUser.name,
    };

    const { error } = await supabase.from('nurse_withdrawals').insert(payload);
    if (error) {
      setErrorMsg('خطأ أثناء تسجيل سحب الممرضة: ' + error.message);
      return;
    }

    setNurseForm((prev) => ({ ...prev, amount: '', notes: '' }));
    showToast('تم تسجيل السحب بنجاح');
    fetchAllData(true);
  };

  const handleDeleteRow = async (table, id) => {
    if (currentUser?.role !== 'admin') return;
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) {
      setErrorMsg('تعذر حذف السجل: ' + error.message);
      return;
    }
    showToast('تم حذف السجل');
    fetchAllData(true);
  };

  const handleSaveMonthSettings = async (e) => {
    e.preventDefault();
    if (currentUser?.role !== 'admin') return;

    const { error } = await supabase.from('monthly_settings').upsert(
      {
        month_key: selectedMonth,
        rent_amount: Number(rentInput || 0),
        zindah_lab: Number(zindahInput || 0),
      },
      { onConflict: 'month_key' }
    );

    if (error) {
      setErrorMsg('خطأ أثناء حفظ إعدادات الشهر: ' + error.message);
      return;
    }

    showToast('تم حفظ إعدادات الشهر');
    fetchAllData(true);
  };

  const handleSaveDoctorClosure = async (doctorId) => {
    if (currentUser?.role !== 'admin') return;
    const edit = labEdits[doctorId] || { lab_cash: '0', lab_card: '0' };

    const { error } = await supabase.from('monthly_closures').upsert(
      {
        month_key: selectedMonth,
        doctor_id: doctorId,
        lab_cash: Number(edit.lab_cash || 0),
        lab_card: Number(edit.lab_card || 0),
      },
      { onConflict: 'month_key,doctor_id' }
    );

    if (error) {
      setErrorMsg('خطأ أثناء حفظ بيانات المعمل: ' + error.message);
      return;
    }

    showToast('تم حفظ بيانات معمل الطبيب');
    fetchAllData(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-700">
        <div className="flex items-center gap-3 text-lg font-medium">
          <RefreshCw className="w-6 h-6 animate-spin text-teal-600" />
          <span>جاري الاتصال بقاعدة بيانات العيادة...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-lg border border-slate-200 p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-xl bg-teal-600 text-white flex items-center justify-center">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">نظام إدارة عيادة الأسنان</h1>
              <p className="text-sm text-slate-500">تسجيل الدخول برمز PIN الخاص بالطاقم</p>
            </div>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                رمز PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="أدخل رمز الدخول..."
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-center text-lg tracking-widest"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold transition"
            >
              دخول إلى النظام
            </button>
          </form>
        </div>
      </div>
    );
  }

  const isAdmin = currentUser.role === 'admin';
  const nurses = staff.filter((s) => s.role === 'nurse');
  const monthRevenues = revenues.filter(
    (r) => getMonthKey(r.accounting_date) === selectedMonth
  );
  const monthExpenses = expenses.filter(
    (e) => getMonthKey(e.accounting_date) === selectedMonth
  );
  const monthNurseWithdrawals = nurseWithdrawals.filter(
    (w) => getMonthKey(w.accounting_date) === selectedMonth
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* الشريط العلوي */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 no-print">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-slate-900">نظام إدارة عيادة الأسنان</div>
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
                <span>{currentUser.name}</span>
                <span>({isAdmin ? 'إدارة' : 'تمريض'})</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
              <Calendar className="w-4 h-4 text-slate-600" />
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-transparent text-sm font-medium focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => fetchAllData(true)}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700"
              title="تحديث البيانات"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700"
              title="طباعة"
            >
              <Printer className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setCurrentUser(null)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 text-sm font-medium"
            >
              <LogOut className="w-4 h-4" />
              <span>خروج</span>
            </button>
          </div>
        </div>

        {/* تبويبات التنقل */}
        <div className="max-w-7xl mx-auto px-4 pb-3 flex gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('revenues')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap ${
              activeTab === 'revenues'
                ? 'bg-teal-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <DollarSign className="w-4 h-4" />
            <span>الإيرادات اليومية</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('expenses')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap ${
              activeTab === 'expenses'
                ? 'bg-teal-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Wallet className="w-4 h-4" />
            <span>المصروفات</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('nurses')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap ${
              activeTab === 'nurses'
                ? 'bg-teal-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>سحوبات التمريض</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap ${
                activeTab === 'admin'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Calculator className="w-4 h-4" />
              <span>لوحة الإدارة والقفلة الشهرية</span>
            </button>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {toastMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 text-sm font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{toastMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {errorMsg}
          </div>
        )}

        {/* بطاقات ملخص الشهر */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500 mb-1">إجمالي إيرادات الشهر</div>
            <div className="text-2xl font-bold text-slate-900">
              {formatMoney(monthlySummary.totalRevenues)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              نقدي: {formatMoney(monthlySummary.totalCash)} | بطاقة:{' '}
              {formatMoney(monthlySummary.totalCard)}
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500 mb-1">نسب الأطباء (40%)</div>
            <div className="text-2xl font-bold text-indigo-700">
              {formatMoney(monthlySummary.totalDoctorCommissions)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              معامل الأطباء: {formatMoney(monthlySummary.totalDoctorLabs)}
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500 mb-1">المصروفات + سحوبات التمريض</div>
            <div className="text-2xl font-bold text-rose-700">
              {formatMoney(
                monthlySummary.totalExpenses + monthlySummary.totalNurseWithdrawals
              )}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              مصروفات: {formatMoney(monthlySummary.totalExpenses)} | تمريض:{' '}
              {formatMoney(monthlySummary.totalNurseWithdrawals)}
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500 mb-1">صافي ربح العيادة التقديري</div>
            <div
              className={`text-2xl font-bold ${
                monthlySummary.netClinicProfit >= 0
                  ? 'text-emerald-700'
                  : 'text-rose-700'
              }`}
            >
              {formatMoney(monthlySummary.netClinicProfit)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              إيجار: {formatMoney(monthlySummary.rentAmount)} | زندة:{' '}
              {formatMoney(monthlySummary.zindahLab)}
            </div>
          </div>
        </section>

        {/* تبويب الإيرادات */}
        {activeTab === 'revenues' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleAddRevenue}
              className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4 no-print"
            >
              <h2 className="font-bold text-lg flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-teal-600" />
                <span>تسجيل إيراد يومي</span>
              </h2>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  التاريخ المحاسبي
                </label>
                <input
                  type="date"
                  value={revForm.accounting_date}
                  onChange={(e) =>
                    setRevForm({ ...revForm, accounting_date: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  الطبيب
                </label>
                <select
                  value={revForm.doctor_id}
                  onChange={(e) =>
                    setRevForm({ ...revForm, doctor_id: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {doctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    نقدي (Cash)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={revForm.cash_amount}
                    onChange={(e) =>
                      setRevForm({ ...revForm, cash_amount: e.target.value })
                    }
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    بطاقة (Card)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={revForm.card_amount}
                    onChange={(e) =>
                      setRevForm({ ...revForm, card_amount: e.target.value })
                    }
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    الوحدات (Units)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={revForm.unit_amount}
                    onChange={(e) =>
                      setRevForm({ ...revForm, unit_amount: e.target.value })
                    }
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    مسحوبات الطبيب
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={revForm.withdrawal_amount}
                    onChange={(e) =>
                      setRevForm({ ...revForm, withdrawal_amount: e.target.value })
                    }
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ملاحظات
                </label>
                <input
                  type="text"
                  value={revForm.notes}
                  onChange={(e) => setRevForm({ ...revForm, notes: e.target.value })}
                  placeholder="اختياري..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm"
              >
                حفظ الإيراد
              </button>
            </form>

            <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
              <h2 className="font-bold text-lg mb-4 flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-slate-700" />
                <span>سجل إيرادات الشهر ({selectedMonth})</span>
              </h2>
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-2">التاريخ</th>
                    <th className="py-2 px-2">الطبيب</th>
                    <th className="py-2 px-2">نقدي</th>
                    <th className="py-2 px-2">بطاقة</th>
                    <th className="py-2 px-2">مسحوبات</th>
                    <th className="py-2 px-2">المدخل</th>
                    {isAdmin && <th className="py-2 px-2">حذف</th>}
                  </tr>
                </thead>
                <tbody>
                  {monthRevenues.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100">
                      <td className="py-2 px-2 whitespace-nowrap">{r.accounting_date}</td>
                      <td className="py-2 px-2 font-medium">{r.doctor_name}</td>
                      <td className="py-2 px-2">{formatMoney(r.cash_amount)}</td>
                      <td className="py-2 px-2">{formatMoney(r.card_amount)}</td>
                      <td className="py-2 px-2">{formatMoney(r.withdrawal_amount)}</td>
                      <td className="py-2 px-2 text-slate-500">{r.entered_by_name}</td>
                      {isAdmin && (
                        <td className="py-2 px-2">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow('revenues', r.id)}
                            className="text-rose-600 hover:text-rose-800 p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {monthRevenues.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-400">
                        لا توجد إيرادات مسجلة لهذا الشهر بعد.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* تبويب المصروفات */}
        {activeTab === 'expenses' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleAddExpense}
              className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4 no-print"
            >
              <h2 className="font-bold text-lg">تسجيل مصروف</h2>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  التاريخ
                </label>
                <input
                  type="date"
                  value={expForm.accounting_date}
                  onChange={(e) =>
                    setExpForm({ ...expForm, accounting_date: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  الفئة
                </label>
                <select
                  value={expForm.category}
                  onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  المبلغ
                </label>
                <input
                  type="number"
                  step="any"
                  value={expForm.amount}
                  onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ملاحظات
                </label>
                <input
                  type="text"
                  value={expForm.notes}
                  onChange={(e) => setExpForm({ ...expForm, notes: e.target.value })}
                  placeholder="تفاصيل المصروف..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm"
              >
                حفظ المصروف
              </button>
            </form>

            <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
              <h2 className="font-bold text-lg mb-4">مصروفات الشهر ({selectedMonth})</h2>
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-2">التاريخ</th>
                    <th className="py-2 px-2">الفئة</th>
                    <th className="py-2 px-2">المبلغ</th>
                    <th className="py-2 px-2">ملاحظات</th>
                    <th className="py-2 px-2">المدخل</th>
                    {isAdmin && <th className="py-2 px-2">حذف</th>}
                  </tr>
                </thead>
                <tbody>
                  {monthExpenses.map((exp) => (
                    <tr key={exp.id} className="border-b border-slate-100">
                      <td className="py-2 px-2 whitespace-nowrap">{exp.accounting_date}</td>
                      <td className="py-2 px-2 font-medium">{exp.category}</td>
                      <td className="py-2 px-2">{formatMoney(exp.amount)}</td>
                      <td className="py-2 px-2 text-slate-600">{exp.notes || '-'}</td>
                      <td className="py-2 px-2 text-slate-500">{exp.entered_by_name}</td>
                      {isAdmin && (
                        <td className="py-2 px-2">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow('expenses', exp.id)}
                            className="text-rose-600 hover:text-rose-800 p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {monthExpenses.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        لا توجد مصروفات مسجلة لهذا الشهر.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* تبويب سحوبات التمريض */}
        {activeTab === 'nurses' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleAddNurseWithdrawal}
              className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4 no-print"
            >
              <h2 className="font-bold text-lg">تسجيل سحب للممرضة</h2>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  التاريخ
                </label>
                <input
                  type="date"
                  value={nurseForm.accounting_date}
                  onChange={(e) =>
                    setNurseForm({ ...nurseForm, accounting_date: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  الممرضة
                </label>
                <select
                  value={nurseForm.nurse_id}
                  onChange={(e) =>
                    setNurseForm({ ...nurseForm, nurse_id: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {nurses.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  المبلغ المسحوب
                </label>
                <input
                  type="number"
                  step="any"
                  value={nurseForm.amount}
                  onChange={(e) => setNurseForm({ ...nurseForm, amount: e.target.value })}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ملاحظات
                </label>
                <input
                  type="text"
                  value={nurseForm.notes}
                  onChange={(e) => setNurseForm({ ...nurseForm, notes: e.target.value })}
                  placeholder="اختياري..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm"
              >
                حفظ السحب
              </button>
            </form>

            <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
              <h2 className="font-bold text-lg mb-4">سحوبات التمريض ({selectedMonth})</h2>
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-2">التاريخ</th>
                    <th className="py-2 px-2">الممرضة</th>
                    <th className="py-2 px-2">المبلغ</th>
                    <th className="py-2 px-2">ملاحظات</th>
                    {isAdmin && <th className="py-2 px-2">حذف</th>}
                  </tr>
                </thead>
                <tbody>
                  {monthNurseWithdrawals.map((w) => (
                    <tr key={w.id} className="border-b border-slate-100">
                      <td className="py-2 px-2 whitespace-nowrap">{w.accounting_date}</td>
                      <td className="py-2 px-2 font-medium">{w.nurse_name}</td>
                      <td className="py-2 px-2">{formatMoney(w.amount)}</td>
                      <td className="py-2 px-2 text-slate-600">{w.notes || '-'}</td>
                      {isAdmin && (
                        <td className="py-2 px-2">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow('nurse_withdrawals', w.id)}
                            className="text-rose-600 hover:text-rose-800 p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {monthNurseWithdrawals.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        لا توجد سحوبات تمريض مسجلة لهذا الشهر.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* لوحة الإدارة والقفلة الشهرية */}
        {activeTab === 'admin' && isAdmin && (
          <div className="space-y-6">
            <form
              onSubmit={handleSaveMonthSettings}
              className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-4 items-end no-print"
            >
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  إيجار العيادة الشهري
                </label>
                <input
                  type="number"
                  step="any"
                  value={rentInput}
                  onChange={(e) => setRentInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  معمل الزندة للشهر
                </label>
                <input
                  type="number"
                  step="any"
                  value={zindahInput}
                  onChange={(e) => setZindahInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                className="py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm"
              >
                حفظ إعدادات الشهر ({selectedMonth})
              </button>
            </form>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
              <h2 className="font-bold text-lg mb-4">
                كشف حساب الأطباء ومعامل الشهر ({selectedMonth})
              </h2>
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-2">الطبيب</th>
                    <th className="py-2 px-2">إجمالي الإيراد</th>
                    <th className="py-2 px-2">النسبة (40%)</th>
                    <th className="py-2 px-2">معمل نقدي</th>
                    <th className="py-2 px-2">معمل بطاقة</th>
                    <th className="py-2 px-2">مسحوبات</th>
                    <th className="py-2 px-2">صافي المستحق</th>
                    <th className="py-2 px-2 no-print">حفظ المعمل</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlySummary.doctorSummaries.map((item) => {
                    const docId = item.doctor.id;
                    const edit = labEdits[docId] || { lab_cash: '0', lab_card: '0' };
                    return (
                      <tr key={docId} className="border-b border-slate-100">
                        <td className="py-2 px-2 font-medium whitespace-nowrap">
                          {item.doctor.name}
                        </td>
                        <td className="py-2 px-2">{formatMoney(item.grossRevenue)}</td>
                        <td className="py-2 px-2 text-indigo-700 font-medium">
                          {formatMoney(item.commission)}
                        </td>
                        <td className="py-2 px-2 no-print">
                          <input
                            type="number"
                            step="any"
                            value={edit.lab_cash}
                            onChange={(e) =>
                              setLabEdits({
                                ...labEdits,
                                [docId]: { ...edit, lab_cash: e.target.value },
                              })
                            }
                            className="w-24 px-2 py-1 rounded border border-slate-300 text-xs"
                          />
                        </td>
                        <td className="py-2 px-2 no-print">
                          <input
                            type="number"
                            step="any"
                            value={edit.lab_card}
                            onChange={(e) =>
                              setLabEdits({
                                ...labEdits,
                                [docId]: { ...edit, lab_card: e.target.value },
                              })
                            }
                            className="w-24 px-2 py-1 rounded border border-slate-300 text-xs"
                          />
                        </td>
                        <td className="py-2 px-2">{formatMoney(item.totalWithdrawals)}</td>
                        <td className="py-2 px-2 font-bold text-emerald-700">
                          {formatMoney(item.netDue)}
                        </td>
                        <td className="py-2 px-2 no-print">
                          <button
                            type="button"
                            onClick={() => handleSaveDoctorClosure(docId)}
                            className="px-3 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
                          >
                            حفظ
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}