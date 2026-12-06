import React, { useState, useEffect, useCallback } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FaTruck, FaChevronLeft, FaChevronRight, FaFileInvoiceDollar, FaDumpster, FaUniversity, FaMoneyBillWave,
  FaHandHoldingUsd, FaExchangeAlt, FaFilePdf, FaCalendarAlt, FaTable, FaExpandAlt, FaCompressAlt, FaExclamationTriangle,
} from 'react-icons/fa';
import api from '../utils/axios';
import { PageHeader, HeaderStat, BoardColumn, Card, Label, EmptyNote, useCollapsed } from './Clients/clientUi';

/**
 * 🚽 Desagotadora
 * La empresa gana una comisión fija por desagote (default $40); el resto es del empleado.
 * Saldo con el empleado: positivo = el empleado le debe a la empresa · negativo = la empresa le debe al empleado.
 * Los movimientos se cargan donde siempre (Upload Vouchers / Supplier Invoices) marcando "Desagotadora".
 * Cada mes se puede subir la liquidación (PDF de ZurcherAI) con su saldo final, que pasa a ser el saldo oficial.
 * Vista por mes (?month=YYYY-MM, tablero plegable) o vista anual (?view=year).
 */

const MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MONTH_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const money = (n) =>
  (Number(n) || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });
const moneyShort = (n) =>
  (Number(n) || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

const monthLabel = (key) => {
  const [y, m] = key.split('-');
  return `${MONTH_NAMES[Number(m) - 1]} ${y}`;
};

const shiftMonth = (key, delta) => {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const fmtDate = (d) => {
  if (!d) return '';
  const [y, m, day] = String(d).slice(0, 10).split('-');
  return `${m}/${day}/${y}`;
};

const isZero = (v) => Math.abs(Number(v) || 0) < 0.005;
const sumOf = (rows) => rows.reduce((a, r) => a + (Number(r.amount) || 0), 0);

const now = new Date();
const CURRENT_MONTH = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
const CURRENT_YEAR = now.getFullYear();
const FIRST_YEAR = CURRENT_YEAR - 3;

// Positivo = el empleado debe
const BalanceText = ({ value, className = '' }) => {
  if (isZero(value)) return <span className={`text-slate-500 ${className}`}>Al día</span>;
  return value > 0
    ? <span className={`text-emerald-700 ${className}`}>Te debe {money(value)}</span>
    : <span className={`text-red-600 ${className}`}>Le debés {money(-value)}</span>;
};

const balanceSub = (b) => (b > 0.005 ? 'El empleado le debe a la empresa' : b < -0.005 ? 'La empresa le debe al empleado' : 'No hay deuda pendiente');

// Tarjeta blanca de resumen del mes
const MonthStat = ({ label, value, sub, accent = 'border-slate-300', valueClass = 'text-slate-800' }) => (
  <div className={`bg-white rounded-xl border border-slate-200 border-l-4 ${accent} shadow-sm px-4 py-3 min-w-0`}>
    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</div>
    <div className={`text-xl font-bold mt-0.5 truncate ${valueClass}`}>{value}</div>
    {sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}
  </div>
);

// Tarjeta de un movimiento (monto a la derecha)
const MoveCard = ({ strip, title, sub, date, amount, amountClass = 'text-slate-800', children, onClick }) => (
  <Card strip={strip} onClick={onClick}>
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-slate-800 leading-snug break-words">{title}</div>
        {sub && <div className="text-xs text-slate-500 mt-0.5 break-words">{sub}</div>}
      </div>
      <div className={`text-sm font-bold whitespace-nowrap ${amountClass}`}>{money(amount)}</div>
    </div>
    {(date || children) && (
      <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[11px] text-slate-500">
        {date && <span className="inline-flex items-center gap-1"><FaCalendarAlt className="text-[10px]" /> {fmtDate(date)}</span>}
        {children}
      </div>
    )}
  </Card>
);

const ColumnTotal = ({ value, className = '' }) => (
  <div className={`flex justify-between text-xs font-semibold text-slate-600 border-t border-slate-200 pt-2 ${className}`}>
    <span>Total</span><span>{money(value)}</span>
  </div>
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
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-4">
      <div className={`h-1 ${report ? (hasBalance ? 'bg-emerald-500' : 'bg-indigo-500') : 'bg-amber-400'}`} />
      <div className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 shrink-0 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 text-white flex items-center justify-center shadow-sm">
            <FaFilePdf />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-slate-800">Liquidación de {monthLabel(month)}</h3>
              {report
                ? <Label color={hasBalance ? 'green' : 'indigo'}>{hasBalance ? 'Saldo cargado' : 'Solo PDF'}</Label>
                : <Label color="yellow">Pendiente</Label>}
            </div>
            {report ? (
              <div className="text-sm text-slate-600 mt-1 space-y-0.5">
                {report.fileUrl && (
                  <a href={report.fileUrl} target="_blank" rel="noopener noreferrer" className="text-blue-700 font-medium hover:underline break-all">
                    Ver PDF{report.originalName ? ` · ${report.originalName}` : ''}
                  </a>
                )}
                <div>
                  Saldo final según la liquidación:{' '}
                  {hasBalance ? <BalanceText value={report.closingBalance} className="font-semibold" /> : <span className="text-slate-400">no cargado</span>}
                </div>
                {hasBalance && !isZero(diff) && (
                  <div className="text-xs text-amber-700">
                    El sistema calculaba <BalanceText value={calculatedBalance} /> (diferencia {money(Math.abs(diff))}). Manda el saldo de la liquidación.
                  </div>
                )}
                {report.notes && <div className="text-xs text-slate-500">{report.notes}</div>}
              </div>
            ) : (
              <p className="text-sm text-slate-500 mt-1">Todavía no se subió la liquidación de este mes. El sistema calcula <BalanceText value={calculatedBalance} className="font-semibold" />.</p>
            )}
          </div>
        </div>
        {canEdit && !editing && (
          <div className="flex gap-2 shrink-0">
            <button type="button" onClick={() => setEditing(true)} className="rounded-lg bg-[#445868] px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 shadow-sm">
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
        <form onSubmit={save} className="border-t border-slate-100 bg-slate-50 p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm lg:col-span-2">
            <span className="block text-slate-600 mb-1">PDF de la liquidación {report ? '(opcional, para reemplazar)' : ''}</span>
            <input
              type="file"
              accept="application/pdf,image/*"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:text-blue-700 file:shadow-sm"
            />
          </label>
          <label className="text-sm">
            <span className="block text-slate-600 mb-1">Saldo final</span>
            <select value={owner} onChange={(e) => setOwner(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
              <option value="employee">El empleado le debe a la empresa</option>
              <option value="company">La empresa le debe al empleado</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="block text-slate-600 mb-1">Monto del saldo</span>
            <input
              type="text" inputMode="decimal" placeholder="Ej: 1376"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="text-sm sm:col-span-2 lg:col-span-3">
            <span className="block text-slate-600 mb-1">Nota (opcional)</span>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <div className="flex items-end gap-2">
            <button type="submit" disabled={saving} className="flex-1 rounded-lg bg-[#445868] px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50">
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
            <button type="button" onClick={() => setEditing(false)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              Cancelar
            </button>
          </div>
          <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-4">
            El saldo final de la liquidación pasa a ser el saldo oficial al cierre del mes y los meses siguientes se calculan desde ahí.
            Si lo dejás vacío, solo se guarda el PDF.
          </p>
        </form>
      )}
    </div>
  );
};

// 🗓️ Tablero de un mes
const MonthBoard = ({ month, row, detail, detailLoading, canEdit, onSaved }) => {
  const navigate = useNavigate();
  const ui = useCollapsed('pumpOut:board');
  const col = (key, def = false) => ({ collapsed: ui.isCollapsed(key, def), onToggle: () => ui.toggle(key, def) });
  const columnKeys = ['col:jobs', 'col:disposal', 'col:income', 'col:cash', 'col:employeePay', 'col:credits'];

  if (detailLoading && !detail) return <div className="py-16 text-center text-slate-500">Cargando {monthLabel(month)}…</div>;
  if (!detail) return <div className="py-16 text-center text-slate-500">No se pudo cargar el detalle del mes.</div>;

  const incomesFromClients = detail.incomes.filter((r) => !r.fromEmployee);
  const incomesFromEmployee = detail.incomes.filter((r) => r.fromEmployee);
  const disposals = detail.expenses.filter((r) => r.kind === 'disposal');
  const toEmployee = detail.expenses.filter((r) => r.kind === 'credit' || r.kind === 'charge');
  const unpaid = detail.invoices.filter((r) => r.status !== 'paid');

  return (
    <div className={detailLoading ? 'opacity-60 transition-opacity' : ''}>
      {/* Resumen del mes */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
        <MonthStat
          label="Desagotes"
          value={row?.paidJobs ?? 0}
          sub={unpaid.length ? `${unpaid.length} sin cobrar` : 'Todos cobrados'}
          accent="border-blue-500"
        />
        <MonthStat label="Cobrado" value={money(row?.collected)} sub={`Efectivo empleado ${moneyShort(row?.cashCollected)}`} accent="border-slate-400" />
        <MonthStat label="Ganancia empresa" value={money(row?.companyProfit)} sub={`${row?.paidJobs ?? 0} × ${money(detail.companyFee)}`} accent="border-emerald-500" valueClass="text-emerald-700" />
        <MonthStat label="Vaciados" value={money(row?.disposal)} sub="A cargo del empleado" accent="border-amber-400" />
        <MonthStat
          label="Saldo al cierre"
          value={isZero(row?.balance) ? 'Al día' : money(Math.abs(row?.balance || 0))}
          sub={balanceSub(row?.balance || 0)}
          accent={(row?.balance || 0) > 0.005 ? 'border-emerald-500' : (row?.balance || 0) < -0.005 ? 'border-red-400' : 'border-slate-300'}
          valueClass={(row?.balance || 0) > 0.005 ? 'text-emerald-700' : (row?.balance || 0) < -0.005 ? 'text-red-600' : 'text-slate-600'}
        />
      </div>

      <MonthlyReportCard
        month={month}
        report={detail.report}
        calculatedBalance={row?.calculatedBalance ?? 0}
        canEdit={canEdit}
        onSaved={onSaved}
      />

      <div className="flex flex-wrap items-center justify-end gap-2 mb-3">
        <button onClick={() => ui.setAll(columnKeys, false)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-white border border-slate-300 hover:bg-slate-50 shadow-sm"><FaExpandAlt /> Desplegar todo</button>
        <button onClick={() => ui.setAll(columnKeys.filter((k) => k !== 'col:jobs'), true)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-white border border-slate-300 hover:bg-slate-50 shadow-sm"><FaCompressAlt /> Plegar columnas</button>
      </div>

      <div className="flex flex-col md:flex-row gap-3 md:overflow-x-auto pb-4 md:items-start">
        <BoardColumn
          title="Desagotes" icon={FaFileInvoiceDollar} accent="blue" count={detail.invoices.length} {...col('col:jobs')}
          footer={detail.invoices.length > 0 && <ColumnTotal value={sumOf(detail.invoices)} />}
        >
          {detail.invoices.length === 0 ? <EmptyNote>Sin desagotes este mes</EmptyNote> : detail.invoices.map((r) => (
            <MoveCard
              key={r.id}
              strip={r.status === 'paid' ? 'green' : 'yellow'}
              title={`${r.invoiceNumber} · ${r.clientName || 'Sin nombre'}`}
              sub={[r.clientAddress, r.tankGallons ? `${r.tankGallons} gal` : null].filter(Boolean).join(' · ')}
              date={r.date}
              amount={r.amount}
              onClick={() => navigate(`/custom-invoices/${r.id}`)}
            >
              <Label color={r.status === 'paid' ? 'green' : 'yellow'}>{r.status === 'paid' ? 'Cobrado' : 'Sin cobrar'}</Label>
              {r.paymentMethod && <Label color="gray">{r.paymentMethod}</Label>}
            </MoveCard>
          ))}
        </BoardColumn>

        <BoardColumn
          title="Vaciados" icon={FaDumpster} accent="yellow" count={disposals.length} {...col('col:disposal')}
          footer={disposals.length > 0 && <ColumnTotal value={sumOf(disposals)} />}
        >
          {disposals.length === 0 ? <EmptyNote>Sin vaciados este mes</EmptyNote> : disposals.map((r) => (
            <MoveCard key={r.id} strip="yellow" title={r.vendor || r.typeExpense} sub={r.notes} date={r.date} amount={r.amount}>
              {r.paymentMethod && <Label color="gray">{r.paymentMethod}</Label>}
            </MoveCard>
          ))}
          <p className="text-[11px] text-slate-400 px-1">Supplier Invoices marcados como Desagotadora</p>
        </BoardColumn>

        <BoardColumn
          title="Entró a la empresa" icon={FaUniversity} accent="teal" count={incomesFromClients.length} {...col('col:income')}
          footer={incomesFromClients.length > 0 && <ColumnTotal value={sumOf(incomesFromClients)} />}
        >
          {incomesFromClients.length === 0 ? <EmptyNote>Sin cobros depositados este mes</EmptyNote> : incomesFromClients.map((r) => (
            <MoveCard key={r.id} strip="teal" title={r.notes || 'Cobro de cliente'} date={r.date} amount={r.amount} amountClass="text-teal-700">
              {r.paymentMethod && <Label color="teal">{r.paymentMethod}</Label>}
            </MoveCard>
          ))}
        </BoardColumn>

        <BoardColumn
          title="Efectivo del empleado" icon={FaMoneyBillWave} accent="green" count={detail.cash.length} {...col('col:cash')}
          footer={detail.cash.length > 0 && <ColumnTotal value={sumOf(detail.cash)} />}
        >
          {detail.cash.length === 0 ? <EmptyNote>Sin cobros en efectivo este mes</EmptyNote> : detail.cash.map((r) => (
            <MoveCard
              key={r.id}
              strip="green"
              title={`${r.invoiceNumber} · ${r.clientName || 'Sin nombre'}`}
              sub={r.clientAddress}
              date={r.date}
              amount={r.amount}
              onClick={() => navigate(`/custom-invoices/${r.id}`)}
            />
          ))}
          <p className="text-[11px] text-slate-400 px-1">Lo cobró y se lo quedó el empleado</p>
        </BoardColumn>

        <BoardColumn
          title="Pagos del empleado" icon={FaHandHoldingUsd} accent="green" count={incomesFromEmployee.length} {...col('col:employeePay')}
          footer={incomesFromEmployee.length > 0 && <ColumnTotal value={sumOf(incomesFromEmployee)} />}
        >
          {incomesFromEmployee.length === 0 ? <EmptyNote>Sin pagos del empleado este mes</EmptyNote> : incomesFromEmployee.map((r) => (
            <MoveCard key={r.id} strip="green" title={r.notes || 'Pago del empleado'} date={r.date} amount={r.amount} amountClass="text-emerald-700">
              {r.paymentMethod && <Label color="green">{r.paymentMethod}</Label>}
            </MoveCard>
          ))}
          <p className="text-[11px] text-slate-400 px-1">Ingresos de Upload Vouchers marcados como Desagotadora</p>
        </BoardColumn>

        <BoardColumn
          title="Comisiones y pagos al empleado" icon={FaExchangeAlt} accent="purple" count={toEmployee.length} {...col('col:credits')}
          footer={toEmployee.length > 0 && <ColumnTotal value={sumOf(toEmployee)} />}
        >
          {toEmployee.length === 0 ? <EmptyNote>Sin comisiones ni pagos este mes</EmptyNote> : toEmployee.map((r) => (
            <MoveCard
              key={r.id}
              strip={r.kind === 'credit' ? 'purple' : 'red'}
              title={r.kind === 'credit' ? 'Comisión a favor del empleado' : r.vendor || r.typeExpense}
              sub={r.notes}
              date={r.date}
              amount={r.amount}
            >
              <Label color={r.kind === 'credit' ? 'purple' : 'red'}>{r.kind === 'credit' ? 'Comisión' : r.typeExpense}</Label>
              {r.paymentMethod && <Label color="gray">{r.paymentMethod}</Label>}
            </MoveCard>
          ))}
          <p className="text-[11px] text-slate-400 px-1">Gastos de Upload Vouchers marcados como Desagotadora</p>
        </BoardColumn>
      </div>
    </div>
  );
};

// 📊 Vista anual (tabla)
const YearTable = ({ report, year, onOpenMonth }) => {
  const t = report.totals;
  const balance = report.closingBalance ?? 0;
  const th = 'px-3 py-3 text-right font-semibold whitespace-nowrap';
  return (
    <>
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-100 text-slate-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="px-3 py-3 text-left font-semibold">Mes</th>
              <th className={th}>Desagotes</th>
              <th className={th}>Cobrado</th>
              <th className={th}>Ganancia empresa</th>
              <th className={th}>Vaciados</th>
              <th className={th}>Comisiones</th>
              <th className={th}>Entró a la empresa</th>
              <th className={th}>Pagos</th>
              <th className={th}>Saldo al cierre</th>
              <th className="px-3 py-3 text-center font-semibold">Liquidación</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {!isZero(report.openingBalance) && (
              <tr className="bg-slate-50 text-slate-500">
                <td className="px-3 py-2 italic" colSpan={8}>Saldo que viene de {year - 1}</td>
                <td className="px-3 py-2 text-right"><BalanceText value={report.openingBalance} /></td>
                <td />
              </tr>
            )}
            {report.months.map((m) => {
              const empty = !m.jobs && !m.collected && !m.disposal && !m.otherCharges && !m.credits && !m.employeePayments && !m.customerIncome && !m.report;
              return (
                <tr
                  key={m.month}
                  onClick={() => onOpenMonth(m.month)}
                  title="Ver el tablero del mes"
                  className={`cursor-pointer hover:bg-blue-50/60 ${empty ? 'text-slate-400' : 'text-slate-800'}`}
                >
                  <td className="px-3 py-2.5 font-semibold whitespace-nowrap">{monthLabel(m.month)}</td>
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
                        className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800"
                      >
                        <FaFilePdf />{m.report.closingBalance !== null ? ' ✓' : ''}
                      </a>
                    ) : <span className="text-slate-300">—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-slate-100 font-semibold text-slate-900">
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
      <p className="mt-2 text-xs text-slate-500">
        Saldo = {money(report.companyFee)} por desagote + vaciados + pagos al empleado − comisiones a su favor − lo que entró a la empresa
        (clientes y pagos del empleado). Entre paréntesis, desagotes del mes todavía sin cobrar. ✓ = liquidación con saldo cargado.
        Hacé clic en un mes para ver su tablero.
      </p>
    </>
  );
};

const PumpOutProfit = () => {
  const staff = useSelector((state) => state.auth?.currentStaff);
  const canEdit = ['owner', 'admin', 'finance'].includes(staff?.role);

  const [params, setParams] = useSearchParams();
  const rawMonth = params.get('month');
  const month = /^\d{4}-\d{2}$/.test(rawMonth || '') && rawMonth <= CURRENT_MONTH && Number(rawMonth.slice(0, 4)) >= FIRST_YEAR
    ? rawMonth : CURRENT_MONTH;
  const view = params.get('view') === 'year' ? 'year' : 'month';
  const year = Number(month.slice(0, 4));

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(true);

  const go = (nextMonth, nextView = view) => {
    const p = {};
    if (nextMonth !== CURRENT_MONTH) p.month = nextMonth;
    if (nextView === 'year') p.view = 'year';
    setParams(p);
  };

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

  const loadDetail = useCallback(async () => {
    setDetailLoading(true);
    try {
      const { data } = await api.get('/pump-out/report/month', { params: { month } });
      setDetail(data);
    } catch {
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, [month]);

  useEffect(() => { setLoading(true); loadReport(); }, [loadReport]);
  useEffect(() => { if (view === 'month') loadDetail(); }, [view, loadDetail]);

  const t = report?.totals;
  const fee = report?.companyFee ?? 40;
  const balance = report?.closingBalance ?? 0;
  const years = Array.from({ length: CURRENT_YEAR - FIRST_YEAR + 1 }, (_, i) => CURRENT_YEAR - i);
  const rowOf = (key) => report?.months.find((m) => m.month === key);
  const selectedRow = rowOf(month);
  const canPrev = shiftMonth(month, -1) >= `${FIRST_YEAR}-01`;
  const canNext = shiftMonth(month, 1) <= CURRENT_MONTH;
  const pickYear = (y) => go(y === CURRENT_YEAR ? CURRENT_MONTH : `${y}-12`);

  return (
    <div className="min-h-screen bg-slate-50">
      <PageHeader>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 shrink-0 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shadow-lg">
              <FaTruck className="text-xl" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl md:text-3xl font-bold">Desagotadora</h1>
              <p className="text-sm text-blue-100">
                La empresa gana {money(fee)} por desagote cobrado. El resto es del empleado; los vaciados se descuentan de su parte.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg overflow-hidden border border-white/20">
              <button
                onClick={() => go(month, 'month')}
                className={`flex items-center gap-1.5 px-3 py-2 text-sm ${view === 'month' ? 'bg-white text-slate-800 font-semibold' : 'bg-white/10 hover:bg-white/20'}`}
              >
                <FaCalendarAlt className="text-xs" /> Por mes
              </button>
              <button
                onClick={() => go(month, 'year')}
                className={`flex items-center gap-1.5 px-3 py-2 text-sm border-l border-white/20 ${view === 'year' ? 'bg-white text-slate-800 font-semibold' : 'bg-white/10 hover:bg-white/20'}`}
              >
                <FaTable className="text-xs" /> Año completo
              </button>
            </div>
            <select
              value={year}
              onChange={(e) => pickYear(Number(e.target.value))}
              className="rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-sm text-white [&>option]:text-slate-800"
            >
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        </div>

        {t && (
          <div className="flex gap-2 overflow-x-auto mt-4 pb-1">
            <HeaderStat label={`Ganancia empresa ${year}`} value={money(t.companyProfit)} sub={`${t.paidJobs} desagote(s) × ${money(fee)}`} />
            <HeaderStat label="Cobrado a clientes" value={money(t.collected)} sub={`Empresa ${moneyShort(t.customerIncome)} · Efectivo ${moneyShort(t.cashCollected)}`} />
            <HeaderStat label="Vaciados" value={money(t.disposal)} sub="A cargo del empleado" />
            <HeaderStat
              label="Saldo con el empleado"
              value={isZero(balance) ? 'Al día' : money(Math.abs(balance))}
              sub={`${balanceSub(balance)}${year !== CURRENT_YEAR ? ' (cierre del año)' : ''}`}
            />
          </div>
        )}
      </PageHeader>

      {/* Barra de meses */}
      {view === 'month' && (
        <div className="bg-white border-b border-slate-200 shadow-sm sticky top-0 z-10">
          <div className="px-4 md:px-6 py-2 max-w-[1800px] mx-auto flex items-center gap-2">
            <button
              onClick={() => canPrev && go(shiftMonth(month, -1))}
              disabled={!canPrev}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
              title="Mes anterior"
            >
              <FaChevronLeft />
            </button>
            <div className="flex-1 flex gap-1.5 overflow-x-auto py-1">
              {MONTH_SHORT.map((name, i) => {
                const key = `${year}-${String(i + 1).padStart(2, '0')}`;
                const row = rowOf(key);
                const future = key > CURRENT_MONTH;
                const active = key === month;
                const pendingReport = row && !row.report && key < CURRENT_MONTH && (row.jobs || row.disposal);
                return (
                  <button
                    key={key}
                    disabled={future}
                    onClick={() => go(key)}
                    className={`relative shrink-0 min-w-[76px] rounded-lg px-2.5 py-1.5 text-center transition-colors ${
                      active
                        ? 'bg-gradient-to-br from-slate-800 to-blue-700 text-white shadow'
                        : future ? 'text-slate-300 cursor-not-allowed' : 'hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <div className="text-xs font-bold">{name}</div>
                    <div className={`text-[11px] ${active ? 'text-blue-100' : row?.companyProfit ? 'text-emerald-700 font-semibold' : 'text-slate-400'}`}>
                      {future ? '—' : row ? moneyShort(row.companyProfit) : '…'}
                    </div>
                    {row?.report && <span className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${active ? 'bg-emerald-300' : 'bg-emerald-500'}`} title="Liquidación subida" />}
                    {pendingReport && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-400" title="Falta subir la liquidación" />}
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => canNext && go(shiftMonth(month, 1))}
              disabled={!canNext}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
              title="Mes siguiente"
            >
              <FaChevronRight />
            </button>
          </div>
        </div>
      )}

      <div className="px-4 md:px-6 py-4 max-w-[1800px] mx-auto">
        {error && <div className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{error}</div>}

        {report?.pending.count > 0 && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <FaExclamationTriangle className="mt-0.5 shrink-0" />
            <span>
              Hay <strong>{report.pending.count}</strong> desagote(s) sin cobro confirmado por <strong>{money(report.pending.total)}</strong>.
              No cuentan hasta que se marquen como pagados en Custom Invoices.
            </span>
          </div>
        )}

        {loading && !report && <div className="py-16 text-center text-slate-500">Cargando…</div>}

        {report && view === 'month' && (
          <>
            <div className="flex items-center gap-2 mb-3">
              <h2 className="text-xl font-bold text-slate-800">{monthLabel(month)}</h2>
              {month === CURRENT_MONTH && <Label color="blue">Mes en curso</Label>}
            </div>
            <MonthBoard
              month={month}
              row={selectedRow}
              detail={detail?.month === month ? detail : null}
              detailLoading={detailLoading}
              canEdit={canEdit}
              onSaved={() => { loadReport(); loadDetail(); }}
            />
          </>
        )}

        {report && view === 'year' && (
          <YearTable report={report} year={year} onOpenMonth={(m) => go(m, 'month')} />
        )}
      </div>
    </div>
  );
};

export default PumpOutProfit;
