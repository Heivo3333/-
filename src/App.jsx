import React, { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

// تهيئة عميل Supabase من متغيرات البيئة في Vercel
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseAnonKey);

// ==========================================
// إعدادات الجداول ورموز الدخول (عدّلها إذا اختلفت في قاعدتك)
// ==========================================
const PINS = {
  ADMIN: "1234", // رمز المدير / الطبيب (يرى كل الأرباح والنسب)
  NURSE: "0000", // رمز الممرضة (تضيف وتعدل الإيرادات فقط بدون رؤية الأرباح)
};

const TABLES = {
  REVENUES: "revenues", // جدول الإيرادات اليومية
  EXPENSES: "expenses", // جدول المصروفات
  NURSE_WITHDRAWALS: "nurse_withdrawals", // جدول سحوبات التمريض
  DOCTORS: "doctors", // جدول الأطباء (اختياري)
};

const DEFAULT_DOCTORS = ["طاهر بن عياد"];

// ==========================================
// دالة حساب التاريخ المحاسبي (اليوم يبدأ 9:00 صباحاً)
// ==========================================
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
  // حالة تسجيل الدخول والدور
  const [role, setRole] = useState(() => localStorage.getItem("clinic_role") || "");
  const [staffName, setStaffName] = useState(
    () => localStorage.getItem("clinic_staff") || "أمل"
  );
  const [pinInput, setPinInput] = useState("");
  const [loginError, setLoginError] = useState("");

  // التاريخ المحاسبي والشهر الحالي
  const [accountingDate, setAccountingDate] = useState(() =>
    getClinicAccountingDate()
  );
  const currentMonthPrefix = accountingDate.slice(0, 7); // YYYY-MM

  // البيانات المسترجعة من Supabase
  const [doctors, setDoctors] = useState(DEFAULT_DOCTORS);
  const [revenues, setRevenues] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [nurseWithdrawals, setNurseWithdrawals] = useState([]);
  const [loading, setLoading] = useState(false);

  // حالة نموذج الإيراد (يدعم الإضافة والتعديل)
  const [editingRevenueId, setEditingRevenueId] = useState(null);
  const [revForm, setRevForm] = useState({
    doctor_name: DEFAULT_DOCTORS[0],
    cash: "",
    card: "",
    units: "",
    doctor_withdrawal: "",
    notes: "",
  });

  // حالة نموذج سحب الممرضة (ضمن نفس الواجهة)
  const [nurseWithdrawalForm, setNurseWithdrawalForm] = useState({
    nurse_name: "أمل",
    amount: "",
    notes: "",
  });

  // حالة نموذج المصروفات (ضمن نفس الواجهة)
  const [expenseForm, setExpenseForm] = useState({
    title: "",
    amount: "",
    notes: "",
  });

  const isNurse = role === "nurse";
  const isAdmin = role === "admin";

  // تحديث التاريخ تلقائياً كل دقيقة لضمان الانتقال الدقيق عند الساعة 9:00 صباحاً
  useEffect(() => {
    const timer = setInterval(() => {
      const latestDate = getClinicAccountingDate();
      setAccountingDate((prev) => (prev !== latestDate ? latestDate : prev));
    }, 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  // جلب البيانات عند تسجيل الدخول أو تغير الشهر
  useEffect(() => {
    if (!role) return;
    fetchAllData();
  }, [role, currentMonthPrefix]);

  async function fetchAllData() {
    setLoading(true);
    try {
      // جلب الأطباء إن وجد الجدول
      const { data: docData } = await supabase
        .from(TABLES.DOCTORS)
        .select("name");
      if (docData && docData.length > 0) {
        const names = docData.map((d) => d.name);
        setDoctors(names);
        setRevForm((prev) => ({
          ...prev,
          doctor_name: prev.doctor_name || names[0],
        }));
      }

      // جلب إيرادات الشهر
      const { data: revData, error: revErr } = await supabase
        .from(TABLES.REVENUES)
        .select("*")
        .gte("date", `${currentMonthPrefix}-01`)
        .lte("date", `${currentMonthPrefix}-31`)
        .order("date", { ascending: false })
        .order("id", { ascending: false });

      if (!revErr && revData) setRevenues(revData);

      // جلب المصروفات والسحوبات للمدير فقط
      if (isAdmin) {
        const { data: expData } = await supabase
          .from(TABLES.EXPENSES)
          .select("*")
          .gte("date", `${currentMonthPrefix}-01`)
          .lte("date", `${currentMonthPrefix}-31`);
        if (expData) setExpenses(expData);

        const { data: nwData } = await supabase
          .from(TABLES.NURSE_WITHDRAWALS)
          .select("*")
          .gte("date", `${currentMonthPrefix}-01`)
          .lte("date", `${currentMonthPrefix}-31`);
        if (nwData) setNurseWithdrawals(nwData);
      }
    } catch (err) {
      console.error("Error loading clinic data:", err);
    } finally {
      setLoading(false);
    }
  }

  // تسجيل الدخول برمز PIN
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

  // حفظ أو تعديل إيراد الطبيب
  async function handleSaveRevenue(e
