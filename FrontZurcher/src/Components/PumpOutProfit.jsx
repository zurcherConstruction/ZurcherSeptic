import React, { useState, useEffect, useCallback } from 'react';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import api from '../utils/axios';

/**
 * 🚽 Desagotadora
 * La empresa gana una comisión fija por desagote (default $40); el resto es del empleado.
 * Saldo con el empleado: positivo = el empleado le debe a la empresa · negativo = la empresa le debe al empleado.
 * Los movimientos se cargan donde siempre (Upload Vouchers / Supplier Invoices) marcando "Desagotadora".
 * Cada mes se puede subir la liquidación (PDF de ZurcherAI) con su saldo final, que pasa a ser el saldo oficial.
 */

const MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const money = (n) =>
  (Number(n) || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });

const monthLabel = (key) => {
  const [y, m] = key.split('-');
  return `${MONTH_NAMES[Number(m) - 1]} ${y}`;
};

const fmtDate = (d) => {
  if (!d) return '';
  const [y, m, day] = String(d).slice(0, 10).split('-');
  return `${m}/${day}/${y}`;
};

const isZero = (v) => Math.abs(Number(v) || 0) < 0.005;

// Positivo = el empleado debe
const BalanceText = ({ value, className = '' }) => {
  if (isZero(value)) return <span className={`text-gray-500 ${className}`}>Al día</span>;
  return value > 0
    ? <span className={`text-emerald-700 ${className}`}>Te debe {money(value)}</span>
    : <span className={`text-red-600 ${className}`}>Le debés {money(-value)}</span>;
};

const Stat = ({ label, value, sub, tone }) => (
  <div className={`rounded-xl p-4 ${tone}`}>
    <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{label}</p>
    <p className="text-2xl font-bold mt-1">{value}</p>
    {sub && <p className="text-xs mt-1 opacity-80">{sub}</p>}
  </div>
);

const Section = ({ title, total, children, empty, hint }) => (
  <div className="rounded-xl border border-gray-200 bg-white">
    <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-4 py-3">
      <div>
        <h4 className="font-semibold text-gray-800">{title}</h4>
        {hint && <p className="text-xs text-gray-500">{hint}</p>}
      </div>
      {total !== undefined && <span className="font-semibold text-gray-700">{money(total)}</span>}
    </div>
    <div className="overflow-x-auto">
      {empty ? <p className="px-4 py-3 text-sm text-gray-500">{empty}</p> : children}
    </div>
  </div>
);

const MovementTable = ({ rows, renderMain, amountClass = '' }) => (
  <table className="min-w-full text-sm">
    <tbody className="divide-y divide-gray-100">
      {rows.map((r) => (
        <tr key={r.id}>
          <td className="px-4 py-2 whitespace-nowrap text-gray-500">{fmtDate(r.date)}</td>
          <td className="px-4 py-2">{renderMain(r)}</td>
          <td className={`px-4 py-2 text-right font-medium whitespace-nowrap ${amountClass}`}>{money(r.amount)}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

// 📄 Liquidación del mes: ver / subir / reemplazar PDF y saldo final
const MonthlyReportCard = ({ month, report, calculatedBalance, canEdit, onSaved }) => {
  const [editing, setEditing] = useState(false);
  const [file, setFile] = useState(null);
  const [owner, setOwner] = useState('employee'); // employee = el empleado debe · company = la empresa debe
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEditing(false);
    setFile(null);
    const bal = report?.closingBalance;
    setOwner(bal !== null && bal !== undefined && bal < 0 ? 'company' : 'employee');
    setAmount(bal !== null && bal !== undefined ? String(Math.abs(bal)) : '');
    setNotes(report?.notes || '');
  }, [month, report]);

  const save = async (e) => {
    e.preventDefault();
    if (!report && !file) { toast.error('Adjuntá el PDF de la liquidación'); return; }
    const fd = new FormData();
    fd.append('month', month);
    if (file) fd.append('file', file);
    const value = String(amount).replace(/[$,\s]/g, '');
    fd.append('closingBalance', value === '' ? '' : String(owner === 'company' ? -Math.abs(Number(value)) : Math.abs(Number(value))));
    fd.append('notes', notes);
    setSaving(true);
    try {
      await api.post('/pump-out/monthly-reports', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success('Liquidación guardada');
      setEditing(false);
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar la liquidación');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`¿Borrar la liquidación de ${monthLabel(month)}?`)) return;
    try {
      await api.delete(`/pump-out/monthly-reports/${month}`);
      toast.success('Liquidación borrada');
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo borrar');
    }
  };

  const hasBalance = report && report.closingBalance !== null;
  const diff = hasBalance ? report.closingBalance - calculatedBalance : 0;

  return (
    <div className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="font-semibold text-gray-900">📄 Liquidación de {monthLabel(month)}</h3>
          {report ? (
            <div className="text-sm text-gray-700 mt-1 space-y-0.5">
              {report.fileUrl && (
                <a href={report.fileUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-700 font-medium hover:underline">
                  Ver PDF{report.originalName ? ` · ${report.originalName}` : ''}
                </a>
              )}
              <div>
                Saldo final según la liquidación:{' '}
                {hasBalance ? <BalanceText value={report.closingBalance} className="font-semibold" /> : <span className="text-gray-500">no cargado</span>}
              </div>
              {hasBalance && !isZero(diff) && (
                <div className="text-xs text-amber-700">
                  El sistema calculaba <BalanceText value={calculatedBalance} /> (diferencia {money(Math.abs(diff))}). Manda el saldo de la liquidación.
                </div>
              )}
              {report.notes && <div className="text-xs text-gray-600">{report.notes}</div>}
            </div>
          ) : (
            <p className="text-sm text-gray-600 mt-1">Todavía no se subió la liquidación de este mes.</p>
          )}
        </div>
        {canEdit && !editing && (
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(true)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
              {report ? 'Editar / reemplazar' : 'Subir liquidación'}
            </button>
            {report && (
              <button type="button" onClick={remove} className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm text-red-600 hover:bg-red-50">
                Borrar
              </button>
            )}
          </div>
        )}
      </div>

      {editing && (
        <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm lg:col-span-2">
            <span className="block text-gray-600 mb-1">PDF de la liquidación {report ? '(opcional, para reemplazar)' : ''}</span>
            <input
              type="file"
              accept="application/pdf,image/*"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:text-indigo-700"
            />
          </label>
          <label className="text-sm">
            <span className="block text-gray-600 mb-1">Saldo final</span>
            <select value={owner} onChange={(e) => setOwner(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2">
              <option value="employee">El empleado le debe a la empresa</option>
              <option value="company">La empresa le debe al empleado</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="block text-gray-600 mb-1">Monto del saldo</span>
            <input
              type="text" inputMode="decimal" placeholder="Ej: 1376"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2"
            />
          </label>
          <label className="text-sm sm:col-span-2 lg:col-span-3">
            <span className="block text-gray-600 mb-1">Nota (opcional)</span>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2" />
          </label>
          <div className="flex items-end gap-2">
            <button type="submit" disabled={saving} className="flex-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
            <button type="button" onClick={() => setEditing(false)} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
              Cancelar
            </button>
          </div>
          <p className="text-xs text-gray-500 sm:col-span-2 lg:col-span-4">
            El saldo final de la liquidación pasa a ser el saldo oficial al cierre del mes y los meses siguientes se calculan desde ahí.
            Si lo dejás vacío, solo se guarda el PDF.
          </p>
        </form>
      )}
    </div>
  );
};

const PumpOutProfit = () => {
  const staff = useSelector((state) => state.auth?.currentStaff);
  const canEdit = ['owner', 'admin', 'finance'].includes(staff?.role);

  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadReport = useCallback(async () => {
    setError('');
    try {
      const { data } = await api.get('/pump-out/report', { params: { year } });
      setReport(data);
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo cargar el reporte');
    } finally {
      setLoading(false);
    }
  }, [year]);

  const loadDetail = useCallback(async (month) => {
    if (!month) { setDetail(null); return; }
    setDetailLoading(true);
    try {
      const { data } = await api.get('/pump-out/report/month', { params: { month } });
      setDetail(data);
    } catch {
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => { setLoading(true); loadReport(); }, [loadReport]);

  // Al cambiar de año: abrir el mes actual (si es este año) o cerrar el detalle
  useEffect(() => {
    const now = new Date();
    setSelectedMonth(year === now.getFullYear() ? `${year}-${String(now.getMonth() + 1).padStart(2, '0')}` : null);
  }, [year]);

  useEffect(() => { loadDetail(selectedMonth); }, [selectedMonth, loadDetail]);

  const t = report?.totals;
  const fee = report?.companyFee ?? 40;
  const years = Array.from({ length: 4 }, (_, i) => currentYear - i);
  const balance = report?.closingBalance ?? 0;
  const selectedRow = report?.months.find((m) => m.month === selectedMonth);

  const incomesFromClients = detail?.incomes.filter((r) => !r.fromEmployee) || [];
  const incomesFromEmployee = detail?.incomes.filter((r) => r.fromEmployee) || [];
  const disposals = detail?.expenses.filter((r) => r.kind === 'disposal') || [];
  const charges = detail?.expenses.filter((r) => r.kind === 'charge') || [];
  const credits = detail?.expenses.filter((r) => r.kind === 'credit') || [];
  const sumOf = (rows) => rows.reduce((a, r) => a + r.amount, 0);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">🚽 Desagotadora</h1>
          <p className="text-sm text-gray-500 mt-1">
            La empresa gana {money(fee)} por desagote cobrado. El resto es del empleado; los vaciados se descuentan de su parte.
          </p>
        </div>
        <select
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm self-start sm:self-auto"
        >
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>

      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {loading && <p className="text-gray-500">Cargando…</p>}

      {!loading && report && (
        <>
          {/* Resumen */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            <Stat
              label={`Ganancia empresa ${year}`}
              value={money(t.companyProfit)}
              sub={`${t.paidJobs} desagote(s) cobrado(s) × ${money(fee)}`}
              tone="bg-emerald-600 text-white"
            />
            <Stat
              label="Cobrado a clientes"
              value={money(t.collected)}
              sub={`Entró a la empresa ${money(t.customerIncome)} · Efectivo empleado ${money(t.cashCollected)}`}
              tone="bg-slate-100 text-slate-800"
            />
            <Stat label="Vaciados" value={money(t.disposal)} sub="Pagados por la empresa, a cargo del empleado" tone="bg-amber-50 text-amber-800" />
            <div className={`rounded-xl p-4 ${balance > 0.005 ? 'bg-emerald-50 text-emerald-800' : balance < -0.005 ? 'bg-red-50 text-red-800' : 'bg-gray-100 text-gray-700'}`}>
              <p className="text-xs font-semibold uppercase tracking-wide opacity-80">Saldo con el empleado</p>
              <p className="text-2xl font-bold mt-1">{isZero(balance) ? 'Al día' : money(Math.abs(balance))}</p>
              <p className="text-xs mt-1 opacity-80">
                {balance > 0.005 ? 'El empleado le debe a la empresa' : balance < -0.005 ? 'La empresa le debe al empleado' : 'No hay deuda pendiente'}
                {year !== currentYear && ' (al cierre del año)'}
              </p>
            </div>
          </div>

          {report.pending.count > 0 && (
            <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              ⏳ Hay <strong>{report.pending.count}</strong> desagote(s) sin cobro confirmado por{' '}
              <strong>{money(report.pending.total)}</strong>. No cuentan hasta que se marquen como pagados en Custom Invoices.
            </div>
          )}

          {/* Tabla por mes */}
          <div className="rounded-xl border border-gray-200 bg-white overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-3 py-3 text-left font-semibold">Mes</th>
                  <th className="px-3 py-3 text-right font-semibold">Desagotes</th>
                  <th className="px-3 py-3 text-right font-semibold">Cobrado</th>
                  <th className="px-3 py-3 text-right font-semibold">Ganancia empresa</th>
                  <th className="px-3 py-3 text-right font-semibold">Vaciados</th>
                  <th className="px-3 py-3 text-right font-semibold">Comisiones empleado</th>
                  <th className="px-3 py-3 text-right font-semibold">Entró a la empresa</th>
                  <th className="px-3 py-3 text-right font-semibold">Pagos</th>
                  <th className="px-3 py-3 text-right font-semibold">Saldo al cierre</th>
                  <th className="px-3 py-3 text-center font-semibold">Liquidación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {!isZero(report.openingBalance) && (
                  <tr className="bg-gray-50/60 text-gray-600">
                    <td className="px-3 py-2 italic" colSpan={8}>Saldo que viene de {year - 1}</td>
                    <td className="px-3 py-2 text-right"><BalanceText value={report.openingBalance} /></td>
                    <td />
                  </tr>
                )}
                {report.months.map((m) => {
                  const empty = !m.jobs && !m.collected && !m.disposal && !m.otherCharges && !m.credits && !m.employeePayments && !m.customerIncome && !m.report;
                  const active = selectedMonth === m.month;
                  return (
                    <tr
                      key={m.month}
                      onClick={() => setSelectedMonth(active ? null : m.month)}
                      className={`cursor-pointer ${active ? 'bg-cyan-50' : 'hover:bg-gray-50'} ${empty ? 'text-gray-400' : 'text-gray-800'}`}
                    >
                      <td className="px-3 py-2.5 font-medium whitespace-nowrap">{monthLabel(m.month)}</td>
                      <td className="px-3 py-2.5 text-right">{m.paidJobs}{m.jobs > m.paidJobs ? <span className="text-amber-600"> (+{m.jobs - m.paidJobs})</span> : ''}</td>
                      <td className="px-3 py-2.5 text-right">{money(m.collected)}</td>
                      <td className={`px-3 py-2.5 text-right font-semibold ${empty ? '' : 'text-emerald-700'}`}>{money(m.companyProfit)}</td>
                      <td className="px-3 py-2.5 text-right">{money(m.disposal)}</td>
                      <td className="px-3 py-2.5 text-right">{money(m.credits)}</td>
                      <td className="px-3 py-2.5 text-right">{money(m.customerIncome)}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {m.employeePayments ? <div className="text-emerald-700" title="El empleado pagó a la empresa">+{money(m.employeePayments)}</div> : null}
                        {m.otherCharges ? <div className="text-red-600" title="Pagos al empleado / otros cargos">−{money(m.otherCharges)}</div> : null}
                        {!m.employeePayments && !m.otherCharges ? '—' : null}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                        {empty && isZero(m.balance) ? '—' : <BalanceText value={m.balance} />}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {m.report?.fileUrl ? (
                          <a
                            href={m.report.fileUrl} target="_blank" rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title="Ver liquidación"
                            className="text-indigo-600 hover:text-indigo-800"
                          >
                            📄{m.report.closingBalance !== null ? ' ✓' : ''}
                          </a>
                        ) : <span className="text-gray-300">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-gray-50 font-semibold text-gray-900">
                <tr>
                  <td className="px-3 py-3">Total {year}</td>
                  <td className="px-3 py-3 text-right">{t.paidJobs}</td>
                  <td className="px-3 py-3 text-right">{money(t.collected)}</td>
                  <td className="px-3 py-3 text-right text-emerald-700">{money(t.companyProfit)}</td>
                  <td className="px-3 py-3 text-right">{money(t.disposal)}</td>
                  <td className="px-3 py-3 text-right">{money(t.credits)}</td>
                  <td className="px-3 py-3 text-right">{money(t.customerIncome)}</td>
                  <td className="px-3 py-3 text-right">{money(t.employeePayments - t.otherCharges)}</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap"><BalanceText value={balance} /></td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          <p className="mt-2 mb-6 text-xs text-gray-500">
            Saldo = {money(fee)} por desagote + vaciados + pagos al empleado − comisiones a su favor − lo que entró a la empresa
            (clientes y pagos del empleado). Entre paréntesis, desagotes del mes todavía sin cobrar. 📄 ✓ = liquidación con saldo cargado.
          </p>

          {/* Detalle del mes */}
          {selectedMonth && (
            <div>
              <h2 className="text-lg font-bold text-gray-900 mb-3">Detalle de {monthLabel(selectedMonth)}</h2>
              {detailLoading && <p className="text-gray-500">Cargando detalle…</p>}
              {!detailLoading && detail && (
                <>
                  <MonthlyReportCard
                    month={selectedMonth}
                    report={detail.report}
                    calculatedBalance={selectedRow?.calculatedBalance ?? 0}
                    canEdit={canEdit}
                    onSaved={() => { loadReport(); loadDetail(selectedMonth); }}
                  />

                  <div className="grid gap-4 lg:grid-cols-2">
                    <Section title="Desagotes" total={sumOf(detail.invoices)} empty={!detail.invoices.length && 'Sin desagotes este mes.'}>
                      <table className="min-w-full text-sm">
                        <tbody className="divide-y divide-gray-100">
                          {detail.invoices.map((r) => (
                            <tr key={r.id}>
                              <td className="px-4 py-2 whitespace-nowrap text-gray-500">{fmtDate(r.date)}</td>
                              <td className="px-4 py-2">
                                <div className="font-medium text-gray-800">{r.invoiceNumber} · {r.clientName}</div>
                                <div className="text-xs text-gray-500">{r.clientAddress}{r.tankGallons ? ` · ${r.tankGallons} gal` : ''}</div>
                              </td>
                              <td className="px-4 py-2 text-xs">
                                <span className={`rounded-full px-2 py-0.5 ${r.status === 'paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                  {r.status === 'paid' ? 'Cobrado' : 'Sin cobrar'}
                                </span>
                                <div className="text-gray-500 mt-0.5">{r.paymentMethod}</div>
                              </td>
                              <td className="px-4 py-2 text-right font-medium">{money(r.amount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </Section>

                    <Section
                      title="Vaciados"
                      hint="Supplier Invoices marcados como Desagotadora"
                      total={sumOf(disposals)}
                      empty={!disposals.length && 'Sin vaciados este mes.'}
                    >
                      <MovementTable
                        rows={disposals}
                        renderMain={(r) => (<><div className="font-medium text-gray-800">{r.vendor || r.typeExpense}</div><div className="text-xs text-gray-500">{r.notes}</div></>)}
                      />
                    </Section>

                    <Section
                      title="Entró a la cuenta de la empresa (clientes)"
                      total={sumOf(incomesFromClients)}
                      empty={!incomesFromClients.length && 'Sin cobros depositados en la cuenta de la empresa este mes.'}
                    >
                      <MovementTable
                        rows={incomesFromClients}
                        renderMain={(r) => (<><div className="text-gray-800">{r.notes}</div><div className="text-xs text-gray-500">{r.paymentMethod}</div></>)}
                      />
                    </Section>

                    <Section
                      title="Efectivo cobrado por el empleado"
                      total={sumOf(detail.cash)}
                      empty={!detail.cash.length && 'Sin cobros en efectivo este mes.'}
                    >
                      <MovementTable
                        rows={detail.cash}
                        renderMain={(r) => (<><div className="font-medium text-gray-800">{r.invoiceNumber} · {r.clientName}</div><div className="text-xs text-gray-500">{r.clientAddress}</div></>)}
                      />
                    </Section>

                    <Section
                      title="Pagos del empleado a la empresa"
                      hint="Ingresos de Upload Vouchers marcados como Desagotadora"
                      total={sumOf(incomesFromEmployee)}
                      empty={!incomesFromEmployee.length && 'Sin pagos del empleado este mes.'}
                    >
                      <MovementTable
                        rows={incomesFromEmployee}
                        amountClass="text-emerald-700"
                        renderMain={(r) => (<><div className="text-gray-800">{r.notes || 'Pago del empleado'}</div><div className="text-xs text-gray-500">{r.paymentMethod}</div></>)}
                      />
                    </Section>

                    <Section
                      title="Comisiones y pagos al empleado"
                      hint="Gastos de Upload Vouchers marcados como Desagotadora"
                      total={sumOf(credits) + sumOf(charges)}
                      empty={!credits.length && !charges.length && 'Sin comisiones ni pagos al empleado este mes.'}
                    >
                      <MovementTable
                        rows={[...credits, ...charges]}
                        renderMain={(r) => (
                          <>
                            <div className="font-medium text-gray-800">
                              {r.kind === 'credit' ? '➕ Comisión a favor del empleado' : r.vendor || r.typeExpense}
                            </div>
                            <div className="text-xs text-gray-500">{[r.typeExpense, r.paymentMethod, r.notes].filter(Boolean).join(' · ')}</div>
                          </>
                        )}
                      />
                    </Section>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default PumpOutProfit;
