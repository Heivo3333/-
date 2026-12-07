export const EXPENSE_CATEGORIES = [
  'مواد',
  'مصروفات عامة',
  'مسحوبات شخصية',
  'صيانة',
];

export const getMonthKey = (dateStr) => {
  if (!dateStr) return '';
  return String(dateStr).slice(0, 7); // مثال: "2026-12"
};

export const formatMoney = (val) => {
  const num = Number(val || 0);
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
};

export const calculateDoctorSummary = ({
  doctor,
  revenues = [],
  closure = null,
}) => {
  const docRevs = revenues.filter(
    (r) => r.doctor_id === doctor.id || r.doctor_name === doctor.name
  );

  const totalCash = docRevs.reduce((s, r) => s + Number(r.cash_amount || 0), 0);
  const totalCard = docRevs.reduce((s, r) => s + Number(r.card_amount || 0), 0);
  const totalUnits = docRevs.reduce((s, r) => s + Number(r.unit_amount || 0), 0);
  const totalWithdrawals = docRevs.reduce(
    (s, r) => s + Number(r.withdrawal_amount || 0),
    0
  );

  const grossRevenue = totalCash + totalCard;
  const rate = Number(doctor.commission_rate ?? 0.4);
  const commission = grossRevenue * rate;

  const labCash = Number(closure?.lab_cash || 0);
  const labCard = Number(closure?.lab_card || 0);
  const totalLab = labCash + labCard;

  // صافي مستحق الطبيب بعد خصم المعمل والمسحوبات
  const netDue = commission - totalLab - totalWithdrawals;

  return {
    totalCash,
    totalCard,
    totalUnits,
    totalWithdrawals,
    grossRevenue,
    commission,
    labCash,
    labCard,
    totalLab,
    netDue,
  };
};

export const calculateClinicMonthlySummary = ({
  monthKey,
  doctors = [],
  revenues = [],
  expenses = [],
  nurseWithdrawals = [],
  closures = [],
  settings = null,
}) => {
  const mRevenues = revenues.filter((r) => getMonthKey(r.accounting_date) === monthKey);
  const mExpenses = expenses.filter((e) => getMonthKey(e.accounting_date) === monthKey);
  const mNurseWithdrawals = nurseWithdrawals.filter(
    (w) => getMonthKey(w.accounting_date) === monthKey
  );

  const totalCash = mRevenues.reduce((s, r) => s + Number(r.cash_amount || 0), 0);
  const totalCard = mRevenues.reduce((s, r) => s + Number(r.card_amount || 0), 0);
  const totalRevenues = totalCash + totalCard;

  const doctorSummaries = doctors.map((doc) => {
    const closure = closures.find(
      (c) => c.month_key === monthKey && c.doctor_id === doc.id
    );
    return {
      doctor: doc,
      ...calculateDoctorSummary({
        doctor: doc,
        revenues: mRevenues,
        closure,
      }),
    };
  });

  const totalDoctorCommissions = doctorSummaries.reduce(
    (s, item) => s + item.commission,
    0
  );
  const totalDoctorLabs = doctorSummaries.reduce((s, item) => s + item.totalLab, 0);

  const expensesByCategory = EXPENSE_CATEGORIES.reduce((acc, cat) => {
    acc[cat] = mExpenses
      .filter((e) => e.category === cat)
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    return acc;
  }, {});

  const totalExpenses = mExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const totalNurseWithdrawals = mNurseWithdrawals.reduce(
    (s, w) => s + Number(w.amount || 0),
    0
  );

  const rentAmount = Number(settings?.rent_amount ?? 7000);
  const zindahLab = Number(settings?.zindah_lab ?? 0);

  // صافي ربح العيادة التقديري
  const netClinicProfit =
    totalRevenues -
    totalDoctorCommissions -
    totalExpenses -
    totalNurseWithdrawals -
    rentAmount -
    zindahLab;

  return {
    monthKey,
    totalCash,
    totalCard,
    totalRevenues,
    doctorSummaries,
    totalDoctorCommissions,
    totalDoctorLabs,
    expensesByCategory,
    totalExpenses,
    totalNurseWithdrawals,
    rentAmount,
    zindahLab,
    netClinicProfit,
  };
};