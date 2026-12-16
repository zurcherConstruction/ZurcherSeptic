import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { formatCurrency } from '../utils/formatters';
import api from '../utils/apiClient';
import * as XLSX from 'xlsx';

const MonthlyExpensesView = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const now = new Date();
  const selectedYear  = parseInt(searchParams.get('year')  || now.getFullYear());
  const selectedMonth = parseInt(searchParams.get('month') || (now.getMonth() + 1));
  const [refreshing, setRefreshing] = useState(false);
  
  // Estados para controlar qué secciones están expandidas
  const [expandedSections, setExpandedSections] = useState({});

  // Estado para visor de comprobantes
  const [receiptViewer, setReceiptViewer] = useState(null);

  // Estado para modal de exportación
  const [exportModal, setExportModal] = useState(false);
  const [exportOptions, setExportOptions] = useState({
    generales: true,
    publicidad: true,
    abogados: true,
    flota: true,
    fijos: true,
    otros: true,
    resumen: true,
  });

  const months = [
    { value: 1, label: 'Enero' },
    { value: 2, label: 'Febrero' },
    { value: 3, label: 'Marzo' },
    { value: 4, label: 'Abril' },
    { value: 5, label: 'Mayo' },
    { value: 6, label: 'Junio' },
    { value: 7, label: 'Julio' },
    { value: 8, label: 'Agosto' },
    { value: 9, label: 'Septiembre' },
    { value: 10, label: 'Octubre' },
    { value: 11, label: 'Noviembre' },
    { value: 12, label: 'Diciembre' }
  ];

  const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

  // 🆕 Función para formatear fecha a MM-DD-YYYY
  const formatDateMDY = (dateString) => {
    if (!dateString) return '';
    const [year, month, day] = dateString.split('-');
    return `${month}-${day}-${year}`;
  };

  const getCompanyLabel = (fleetAssetInfo) => {
    if (!fleetAssetInfo) return 'Sin empresa';
    if (fleetAssetInfo.companyType === 'other') {
      return fleetAssetInfo.companyOtherName || 'OTRA';
    }
    return String(fleetAssetInfo.companyType || '').toUpperCase();
  };

  // Toggle sección expandida/colapsada
  const toggleSection = (sectionId) => {
    setExpandedSections(prev => ({
      ...prev,
      [sectionId]: !prev[sectionId]
    }));
  };

  // Cargar datos
  const fetchData = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const params = new URLSearchParams();
      params.append('year', selectedYear);
      if (selectedMonth) {
        params.append('month', selectedMonth);
      }

      const response = await api.get(`/monthly-expenses?${params.toString()}`);
      setData(response.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Error al cargar datos');
      console.error('Error fetching monthly expenses:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // 🆕 Función para refrescar datos manualmente
  const handleManualRefresh = async () => {
    setRefreshing(true);
    await fetchData();
  };

  // 🆕 Función para agrupar gastos fijos por empleado (salarios) y luego por categoría
  const groupFixedExpensesByCategory = (fixedExpenses) => {
    const grouped = {
      payroll: {}, // { "Gaby": [{payroll}, {bono}], "Oscar": [...] }
      other: {}    // { "Renta": [...], "Seguros": [...] }
    };

    fixedExpenses.forEach(expense => {
      // Detectar si es salario (payroll + bonos)
      if (expense.category === 'Salarios') {
        // Extraer nombre del staff del nombre del gasto
        let staffName = expense.name;
        
        // Patrones comunes: "PAYROLL NOMBRE", "Bono NOMBRE", "Payroll NOMBRE"
        const payrollMatch = expense.name.match(/PAYROLL\s+([A-ZÑ]+)/i) || 
                             expense.name.match(/Payroll\s+([A-ZÑ]+)/i);
        const bonoMatch = expense.name.match(/Bono\s+([A-ZÑ]+)/i);
        
        if (payrollMatch) {
          staffName = payrollMatch[1].toUpperCase();
        } else if (bonoMatch) {
          staffName = bonoMatch[1].toUpperCase();
        }

        // Agrupar por nombre del staff (normalizado a mayúsculas)
        if (!grouped.payroll[staffName]) {
          grouped.payroll[staffName] = [];
        }
        grouped.payroll[staffName].push(expense);
      } else {
        // Agrupar otras categorías por categoría
        if (!grouped.other[expense.category]) {
          grouped.other[expense.category] = [];
        }
        grouped.other[expense.category].push(expense);
      }
    });

    return grouped;
  };

  // Cargar datos cuando cambian los filtros (año/mes)
  useEffect(() => {
    fetchData();
  }, [selectedYear, selectedMonth]);

  // Función para obtener el color del estado de pago
  const getPaymentStatusBadge = (status) => {
    switch (status) {
      case 'paid':
      case 'paid_via_invoice':
        return 'bg-green-100 text-green-800';
      case 'partial':
        return 'bg-yellow-100 text-yellow-800';
      case 'unpaid':
      default:
        return 'bg-red-100 text-red-800';
    }
  };

  // Función para obtener la etiqueta del estado
  const getPaymentStatusLabel = (status) => {
    switch (status) {
      case 'paid':
        return 'Pagado';
      case 'paid_via_invoice':
        return 'Pagado vía Invoice';
      case 'partial':
        return 'Parcial';
      case 'unpaid':
      default:
        return 'No Pagado';
    }
  };

  const exportToExcel = (opts = exportOptions) => {
    if (!data) return;

    const monthData = data.monthlyData.find(m => m.monthNumber === parseInt(selectedMonth));
    if (!monthData) return;

    const monthName = months.find(m => m.value === parseInt(selectedMonth))?.label || selectedMonth;
    const fileName = `Gastos_${monthName}_${selectedYear}.xlsx`;
    const wb = XLSX.utils.book_new();
    let hasSheets = false;

    // ── Hoja 1: Gastos Generales ─────────────────────────────────
    if (opts.generales && monthData.generalExpenses.items.length > 0) {
      const rows = monthData.generalExpenses.items.map(item => ({
        'Fecha':          item.date,
        'Proveedor':      item.vendor || '',
        'Notas':          item.notes || '',
        'Método de pago': item.paymentMethod || '',
        'Monto ($)':      parseFloat(item.amount),
        'Estado':         item.status === 'paid' ? 'Pagado' : item.status === 'pending' ? 'Pendiente' : (item.status || ''),
        'Cargado por':    item.createdByName || '',
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [{ wch: 12 }, { wch: 25 }, { wch: 35 }, { wch: 20 }, { wch: 12 }, { wch: 18 }, { wch: 20 }];
      XLSX.utils.book_append_sheet(wb, ws, 'Gastos Generales');
      hasSheets = true;
    }

    // ── Hoja 2: Publicidad ───────────────────────────────────────
    if (opts.publicidad && monthData.advertisingExpenses?.items?.length > 0) {
      const rows = monthData.advertisingExpenses.items.map(item => ({
        'Fecha':          item.date,
        'Proveedor':      item.vendor || '',
        'Notas':          item.notes || '',
        'Método de pago': item.paymentMethod || '',
        'Monto ($)':      parseFloat(item.amount),
        'Estado':         item.status === 'paid' ? 'Pagado' : item.status === 'pending' ? 'Pendiente' : (item.status || ''),
        'Cargado por':    item.createdByName || '',
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [{ wch: 12 }, { wch: 25 }, { wch: 35 }, { wch: 20 }, { wch: 12 }, { wch: 18 }, { wch: 20 }];
      XLSX.utils.book_append_sheet(wb, ws, 'Publicidad');
      hasSheets = true;
    }

    // ── Hoja: Abogados ───────────────────────────────────────
    if (opts.abogados && monthData.legalExpenses?.items?.length > 0) {
      const rows = monthData.legalExpenses.items.map(item => ({
        'Fecha':          item.date,
        'Proveedor':      item.vendor || '',
        'Notas':          item.notes || '',
        'Método de pago': item.paymentMethod || '',
        'Monto ($)':      parseFloat(item.amount),
        'Estado':         item.status === 'paid' ? 'Pagado' : item.status === 'pending' ? 'Pendiente' : (item.status || ''),
        'Cargado por':    item.createdByName || '',
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [{ wch: 12 }, { wch: 25 }, { wch: 35 }, { wch: 20 }, { wch: 12 }, { wch: 18 }, { wch: 20 }];
      XLSX.utils.book_append_sheet(wb, ws, 'Abogados');
      hasSheets = true;
    }

    // ── Hoja 3: Gasto Flota ──────────────────────────────────────
    if (opts.flota && monthData.fleetExpenses.items.length > 0) {
      const rows = monthData.fleetExpenses.items.map(item => ({
        'Fecha':          item.date,
        'Vehículo':       item.fleetAssetInfo?.name || '',
        'Empresa':        item.fleetAssetInfo?.companyLabel || '',
        'Notas':          item.notes || '',
        'Método de pago': item.paymentMethod || '',
        'Monto ($)':      parseFloat(item.amount),
        'Cargado por':    item.createdByName || '',
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [{ wch: 12 }, { wch: 22 }, { wch: 18 }, { wch: 30 }, { wch: 20 }, { wch: 12 }, { wch: 20 }];
      XLSX.utils.book_append_sheet(wb, ws, 'Gasto Flota');
      hasSheets = true;
    }

    // ── Hoja 3: Gastos Fijos ─────────────────────────────────────
    if (opts.fijos && monthData.fixedExpenses.items.length > 0) {
      const rows = monthData.fixedExpenses.items.map(item => ({
        'Nombre':                item.name,
        'Categoría':             item.category || '',
        'Frecuencia':            item.frequency || '',
        'Monto configurado ($)': parseFloat(item.configuredAmount || item.amount),
        'Monto pagado ($)':      parseFloat(item.paidAmount || 0),
        'Estado':                item.isPaid ? 'Pagado' : 'Pendiente',
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [{ wch: 28 }, { wch: 18 }, { wch: 14 }, { wch: 22 }, { wch: 18 }, { wch: 12 }];
      XLSX.utils.book_append_sheet(wb, ws, 'Gastos Fijos');
      hasSheets = true;
    }

    // ── Hoja 4: Otros ────────────────────────────────────────────
    if (opts.otros && monthData.otherExpenses?.items?.length > 0) {
      const rows = monthData.otherExpenses.items.map(item => ({
        'Fecha':           item.date,
        'Proveedor':       item.vendor || '',
        'Notas':           item.notes || '',
        'Tipo':            item.typeExpense || '',
        'Método de pago':  item.paymentMethod || '',
        'Monto ($)':       parseFloat(item.amount),
        'Cargado por':     item.createdByName || '',
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [{ wch: 12 }, { wch: 22 }, { wch: 30 }, { wch: 14 }, { wch: 18 }, { wch: 12 }, { wch: 20 }];
      XLSX.utils.book_append_sheet(wb, ws, 'Otros Gastos');
      hasSheets = true;
    }

    // ── Hoja 5: Resumen ──────────────────────────────────────────
    if (opts.resumen) {
      const resumenRows = [];
      if (opts.generales)   resumenRows.push({ 'Categoría': 'Gastos Generales', 'Total ($)': monthData.generalExpenses.total });
      if (opts.publicidad)  resumenRows.push({ 'Categoría': 'Publicidad',       'Total ($)': monthData.advertisingExpenses?.total || 0 });
      if (opts.abogados)    resumenRows.push({ 'Categoría': 'Abogados',         'Total ($)': monthData.legalExpenses?.total || 0 });
      if (opts.flota)       resumenRows.push({ 'Categoría': 'Gasto Flota',      'Total ($)': monthData.fleetExpenses.total });
      if (opts.fijos)       resumenRows.push({ 'Categoría': 'Gastos Fijos',     'Total ($)': monthData.fixedExpenses.total });
      if (opts.otros)       resumenRows.push({ 'Categoría': 'Otros Gastos',     'Total ($)': monthData.otherExpenses?.total || 0 });
      const totalSelected =
        (opts.generales  ? monthData.generalExpenses.total             : 0) +
        (opts.publicidad ? (monthData.advertisingExpenses?.total || 0) : 0) +
        (opts.abogados   ? (monthData.legalExpenses?.total     || 0) : 0) +
        (opts.flota      ? monthData.fleetExpenses.total               : 0) +
        (opts.fijos      ? monthData.fixedExpenses.total               : 0) +
        (opts.otros      ? (monthData.otherExpenses?.total       || 0) : 0);
      resumenRows.push({ 'Categoría': 'TOTAL', 'Total ($)': totalSelected });
      const ws = XLSX.utils.json_to_sheet(resumenRows);
      ws['!cols'] = [{ wch: 22 }, { wch: 14 }];
      XLSX.utils.book_append_sheet(wb, ws, 'Resumen');
      hasSheets = true;
    }

    if (!hasSheets) return;
    XLSX.writeFile(wb, fileName);
    setExportModal(false);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-4xl font-bold text-gray-900 mb-2">
              📊 Gastos Devengados Mensuales
            </h1>
            <p className="text-lg text-gray-600">
              Análisis de gastos generados independientemente del estado de pago
            </p>
          </div>
          {data && (
            <button
              onClick={() => setExportModal(true)}
              className="flex-shrink-0 flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2.5 rounded-lg font-medium text-sm shadow-sm transition-colors"
              title="Exportar a Excel"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Exportar Excel
            </button>
          )}
        </div>

        {/* Filtros */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-end">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Año
              </label>
              <select
                value={selectedYear}
                onChange={(e) => setSearchParams(prev => { prev.set('year', e.target.value); return prev; })}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white text-gray-900"
              >
                {years.map(year => (
                  <option key={year} value={year}>{year}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Mes
              </label>
              <select
                value={selectedMonth}
                onChange={(e) => setSearchParams(prev => { prev.set('month', e.target.value); return prev; })}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white text-gray-900"
              >
                {months.map(month => (
                  <option key={month.value} value={month.value}>{month.label}</option>
                ))}
              </select>
            </div>
            <div className="text-sm text-gray-500 bg-gray-50 rounded-lg p-3">
              {data?.summary && (
                <div className="space-y-1">
                  <p className="font-medium">📈 {data.summary.generalExpensesFound} gastos generales</p>
                  <p className="font-medium">🚚 {data.summary.fleetExpensesFound || 0} gastos flota</p>
                  <p className="font-medium">🔨 {data.summary.contractorExpensesFound || 0} gastos subcontratista</p>
                  <p className="font-medium">🔄 {data.summary.fixedExpensesActive} gastos fijos activos</p>
                </div>
              )}
            </div>
            <button
              onClick={handleManualRefresh}
              disabled={refreshing || loading}
              className={`h-12 px-6 rounded-lg font-medium flex items-center justify-center gap-2 transition-all ${
                refreshing || loading
                  ? 'bg-gray-300 text-gray-600 cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-700 active:scale-95'
              }`}
            >
              <svg
                className={`w-4 h-4 ${(refreshing || loading) ? 'animate-spin' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              {refreshing || loading ? 'Actualizando...' : 'Actualizar'}
            </button>
          </div>
        </div>

        {loading && (
          <div className="flex justify-center items-center min-h-96">
            <div className="flex flex-col items-center space-y-4">
              <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600"></div>
              <p className="text-gray-600 font-medium">Cargando datos...</p>
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-6 mb-6">
            <div className="flex items-start">
              <div className="flex-shrink-0">
                <svg className="h-6 w-6 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                </svg>
              </div>
              <div className="ml-3 flex-1">
                <h3 className="text-sm font-medium text-red-800 mb-2">Error al cargar datos</h3>
                <p className="text-sm text-red-700">{error}</p>
                <button 
                  onClick={fetchData} 
                  className="mt-3 bg-red-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-red-700 transition-colors"
                >
                  Reintentar
                </button>
              </div>
            </div>
          </div>
        )}

        {!loading && !error && data && (
          <div className="space-y-8">
            {/* Mostrar resumen de actualización */}
            {refreshing === false && data && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-700">
                ✅ Datos actualizados. Se encontraron {data.summary?.generalExpensesFound || 0} gastos generales, {data.summary?.fleetExpensesFound || 0} gastos de flota, {data.summary?.contractorExpensesFound || 0} de subcontratistas y {data.summary?.fixedExpensesActive || 0} gastos fijos activos.
              </div>
            )}

            {/* Datos mensuales */}
            <div className="space-y-6">
              {data.monthlyData.filter(month => month.monthNumber === parseInt(selectedMonth)).map((month) => (
                <div key={month.month} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                  {/* Header del mes */}
                  <div className="bg-gray-50 px-8 py-6 border-b border-gray-200">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h3 className="text-2xl font-bold text-gray-900 mb-1">
                          📅 {month.monthName} {data.year || selectedYear}
                        </h3>
                        <p className="text-sm text-gray-600">
                          {month.generalExpenses.count + month.fleetExpenses.count + (month.contractorExpenses?.count || 0) + (month.advertisingExpenses?.count || 0) + (month.legalExpenses?.count || 0) + (month.otherExpenses?.count || 0) + month.fixedExpenses.count} gastos registrados
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="text-3xl font-bold text-gray-900 mb-1">
                          {formatCurrency(month.totalMonth)}
                        </div>
                        <p className="text-sm text-gray-500">Total del mes</p>
                      </div>
                    </div>
                  </div>

                  <div className="p-8 space-y-6">
                    {/* Gastos Generales - Sección desplegable */}
                    {month.generalExpenses.count > 0 && (
                      <div className="border border-gray-200 rounded-lg overflow-hidden">
                        <button
                          onClick={() => toggleSection(`general-${month.month}`)}
                          className="w-full bg-blue-50 hover:bg-blue-100 px-6 py-4 flex items-center justify-between transition-colors"
                        >
                          <div className="flex items-center space-x-3">
                            <div className="bg-blue-500 text-white rounded-lg p-2">
                              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M4 4a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2H4zm2 6a2 2 0 11-4 0 2 2 0 014 0zm2-2a2 2 0 100 4h8a2 2 0 100-4H8z" clipRule="evenodd" />
                              </svg>
                            </div>
                            <div className="text-left">
                              <h4 className="text-lg font-semibold text-gray-900">
                                Gastos Generales ({month.generalExpenses.count})
                              </h4>
                              <p className="text-sm text-gray-600">
                                Pagados: {formatCurrency(month.generalExpenses.paid)} • 
                                Parciales: {formatCurrency(month.generalExpenses.partial)} • 
                                Pendientes: {formatCurrency(month.generalExpenses.unpaid)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center space-x-4">
                            <div className="text-right">
                              <div className="text-xl font-bold text-blue-600">
                                {formatCurrency(month.generalExpenses.total)}
                              </div>
                            </div>
                            <div className={`transform transition-transform ${expandedSections[`general-${month.month}`] ? 'rotate-180' : ''}`}>
                              <svg className="w-5 h-5 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                              </svg>
                            </div>
                          </div>
                        </button>
                        
                        {expandedSections[`general-${month.month}`] && (
                          <div className="border-t border-gray-200 bg-white">
                            <div className="p-6 space-y-3">
                              {month.generalExpenses.items.map((item, index) => (
                                <div key={index} className="flex items-start justify-between p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border border-blue-100">
                                  <div className="flex-1">
                                    {/* Fila 1: Monto y Fecha */}
                                    <div className="flex items-center gap-4 mb-3">
                                      <span className="text-xl font-bold text-gray-900 min-w-max">
                                        {formatCurrency(item.amount)}
                                      </span>
                                      <span className="text-xs text-gray-500 px-2 py-1 bg-white rounded">
                                        📅 {formatDateMDY(item.date)}
                                      </span>
                                    </div>

                                    {/* Fila 2: Quién lo generó */}
                                    {item.createdByName && (
                                      <div className="text-sm text-gray-700 mb-2 flex items-center gap-2">
                                        <span className="font-medium">👤 Cargado por:</span>
                                        <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded text-xs font-semibold">
                                          {item.createdByName}
                                        </span>
                                      </div>
                                    )}

                                    {/* Fila 3: Proveedor y Notas */}
                                    <div className="text-sm text-gray-700 space-y-1">
                                      {item.vendor && (
                                        <p className="flex items-center gap-2">
                                          <span>🏢</span>
                                          <span className="font-medium">Proveedor:</span>
                                          <span>{item.vendor}</span>
                                        </p>
                                      )}
                                      {item.notes && (
                                        <p className="flex items-start gap-2">
                                          <span className="mt-0.5">📝</span>
                                          <span className="font-medium">Nota:</span>
                                          <span className="text-gray-600">{item.notes}</span>
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                  {/* Botón comprobante */}
                                  {item.receipts && item.receipts.length > 0 && (
                                    <button
                                      onClick={() => setReceiptViewer(item.receipts[0])}
                                      className="ml-3 flex-shrink-0 bg-blue-500 hover:bg-blue-600 text-white px-3 py-1.5 rounded text-xs font-medium flex items-center gap-1"
                                      title="Ver comprobante"
                                    >
                                      <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                      </svg>
                                      Ver
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Publicidad - Sección desplegable */}
                    {month.advertisingExpenses?.count > 0 && (
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <button
                          onClick={() => toggleSection(`publicidad-${month.month}`)}
                          className="w-full bg-slate-200 hover:bg-slate-100 px-6 py-4 flex items-center justify-between transition-colors"
                        >
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 bg-slate-500 rounded-lg flex items-center justify-center flex-shrink-0">
                              <svg className="h-5 w-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
                              </svg>
                            </div>
                            <div className="text-left">
                              <h4 className="text-lg font-semibold text-gray-900">
                                Publicidad ({month.advertisingExpenses.count})
                              </h4>
                              <p className="text-sm text-gray-600">
                                Pagados: {formatCurrency(month.advertisingExpenses.paid || 0)} •
                                Pendientes: {formatCurrency(month.advertisingExpenses.unpaid || 0)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <div className="text-xl font-bold text-purple-600">
                              {formatCurrency(month.advertisingExpenses.total)}
                            </div>
                            <svg className={`h-5 w-5 text-gray-400 transition-transform ${expandedSections[`publicidad-${month.month}`] ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                          </div>
                        </button>
                        {expandedSections[`publicidad-${month.month}`] && (
                          <div className="border-t border-purple-200 bg-white">
                            <div className="p-6 space-y-3">
                              {month.advertisingExpenses.items.map((item, index) => (
                                <div key={index} className="bg-gradient-to-r from-purple-50 to-fuchsia-50 border border-purple-100 rounded-lg p-4">
                                  <div className="flex items-start justify-between">
                                    <div className="flex-1">
                                      <div className="flex items-center gap-3 mb-1">
                                        <span className="text-lg font-bold text-purple-700">{formatCurrency(item.amount)}</span>
                                        <span className="text-sm text-gray-500">{formatDateMDY ? formatDateMDY(item.date) : item.date}</span>
                                      </div>
                                      {item.vendor && <p className="text-sm font-medium text-gray-700">{item.vendor}</p>}
                                      {item.notes && <p className="text-sm text-gray-600 mt-1">{item.notes}</p>}
                                      <p className="text-xs text-gray-400 mt-1">Cargado por: {item.createdByName}</p>
                                    </div>
                                    {item.receipts && item.receipts.length > 0 && (
                                      <button onClick={() => setReceiptViewer(item.receipts[0])} className="flex items-center gap-1 text-xs text-purple-600 hover:text-purple-800 bg-purple-100 hover:bg-purple-200 px-2 py-1 rounded transition-colors ml-3">
                                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                        </svg>
                                        Ver
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Abogados - Sección desplegable */}
                    {month.legalExpenses?.count > 0 && (
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <button
                          onClick={() => toggleSection(`abogados-${month.month}`)}
                          className="w-full bg-slate-200 hover:bg-slate-100 px-6 py-4 flex items-center justify-between transition-colors"
                        >
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 bg-amber-600 rounded-lg flex items-center justify-center flex-shrink-0">
                              <svg className="h-5 w-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" />
                              </svg>
                            </div>
                            <div className="text-left">
                              <h4 className="text-lg font-semibold text-gray-900">
                                Abogados ({month.legalExpenses.count})
                              </h4>
                              <p className="text-sm text-gray-600">
                                Pagados: {formatCurrency(month.legalExpenses.paid || 0)} •
                                Pendientes: {formatCurrency(month.legalExpenses.unpaid || 0)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <div className="text-xl font-bold text-amber-600">
                              {formatCurrency(month.legalExpenses.total)}
                            </div>
                            <svg className={`h-5 w-5 text-gray-400 transition-transform ${expandedSections[`abogados-${month.month}`] ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                          </div>
                        </button>
                        {expandedSections[`abogados-${month.month}`] && (
                          <div className="border-t border-amber-200 bg-white">
                            <div className="p-6 space-y-3">
                              {month.legalExpenses.items.map((item, index) => (
                                <div key={index} className="bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-100 rounded-lg p-4">
                                  <div className="flex items-start justify-between">
                                    <div className="flex-1">
                                      <div className="flex items-center gap-3 mb-1">
                                        <span className="text-lg font-bold text-amber-700">{formatCurrency(item.amount)}</span>
                                        <span className="text-sm text-gray-500">{formatDateMDY ? formatDateMDY(item.date) : item.date}</span>
                                      </div>
                                      {item.vendor && <p className="text-sm font-medium text-gray-700">{item.vendor}</p>}
                                      {item.notes && <p className="text-sm text-gray-600 mt-1">{item.notes}</p>}
                                      <p className="text-xs text-gray-400 mt-1">Cargado por: {item.createdByName}</p>
                                    </div>
                                    {item.receipts && item.receipts.length > 0 && (
                                      <button onClick={() => setReceiptViewer(item.receipts[0])} className="flex items-center gap-1 text-xs text-amber-600 hover:text-amber-800 bg-amber-100 hover:bg-amber-200 px-2 py-1 rounded transition-colors ml-3">
                                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                        </svg>
                                        Ver
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Otros Gastos - Sección desplegable */}
                    {month.otherExpenses?.count > 0 && (
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <button
                          onClick={() => toggleSection(`otros-${month.month}`)}
                          className="w-full bg-slate-100 hover:bg-slate-200 px-6 py-4 flex items-center justify-between transition-colors"
                        >
                          <div className="flex items-center gap-4">
                            <div className="bg-slate-500 text-white rounded-lg p-2">
                              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd" />
                              </svg>
                            </div>
                            <div className="text-left">
                              <h4 className="text-lg font-semibold text-gray-900">
                                Otros Gastos ({month.otherExpenses.count})
                              </h4>
                              <p className="text-sm text-gray-600">
                                Pagados: {formatCurrency(month.otherExpenses.paid || 0)} •
                                Pendientes: {formatCurrency(month.otherExpenses.unpaid || 0)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <div className="text-xl font-bold text-slate-600">
                              {formatCurrency(month.otherExpenses.total)}
                            </div>
                            <svg className={`h-5 w-5 text-gray-400 transition-transform ${expandedSections[`otros-${month.month}`] ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                          </div>
                        </button>
                        {expandedSections[`otros-${month.month}`] && (
                          <div className="border-t border-slate-200 bg-white">
                            <div className="p-6 space-y-3">
                              {month.otherExpenses.items.map((item, index) => (
                                <div key={index} className="bg-slate-50 border border-slate-100 rounded-lg p-4">
                                  <div className="flex items-start justify-between">
                                    <div className="flex-1">
                                      <div className="flex items-center gap-3 mb-1">
                                        <span className="text-lg font-bold text-slate-700">{formatCurrency(item.amount)}</span>
                                        <span className="text-sm text-gray-500">{formatDateMDY ? formatDateMDY(item.date) : item.date}</span>
                                        {item.typeExpense && (
                                          <span className="text-xs px-2 py-0.5 bg-slate-200 text-slate-700 rounded">{item.typeExpense}</span>
                                        )}
                                      </div>
                                      {item.vendor && <p className="text-sm font-medium text-gray-700">{item.vendor}</p>}
                                      {item.notes && <p className="text-sm text-gray-600 mt-1">{item.notes}</p>}
                                      {(item.workId || item.simpleWorkId) && (
                                        <p className="text-xs text-slate-500 mt-1">
                                          Vinculado a: {item.workId ? `Work #${item.workId}` : `SimpleWork #${item.simpleWorkId}`}
                                        </p>
                                      )}
                                      <p className="text-xs text-gray-400 mt-1">Cargado por: {item.createdByName}</p>
                                    </div>
                                    {item.receipts && item.receipts.length > 0 && (
                                      <button onClick={() => setReceiptViewer(item.receipts[0])} className="flex items-center gap-1 text-xs text-slate-600 hover:text-slate-800 bg-slate-200 hover:bg-slate-300 px-2 py-1 rounded transition-colors ml-3">
                                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                        </svg>
                                        Ver
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Gastos Flota - Sección desplegable */}
                    {month.fleetExpenses.count > 0 && (
                      <div className="border border-gray-200 rounded-lg overflow-hidden">
                        <button
                          onClick={() => toggleSection(`fleet-${month.month}`)}
                          className="w-full bg-amber-50 hover:bg-amber-100 px-6 py-4 flex items-center justify-between transition-colors"
                        >
                          <div className="flex items-center space-x-3">
                            <div className="bg-amber-500 text-white rounded-lg p-2">
                              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M4 4a2 2 0 00-2 2v6a2 2 0 002 2h1a3 3 0 106 0h2a3 3 0 106 0h1a2 2 0 002-2V8a2 2 0 00-2-2h-2l-2-2H4zm3 10a1 1 0 100-2 1 1 0 000 2zm9 0a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
                              </svg>
                            </div>
                            <div className="text-left">
                              <h4 className="text-lg font-semibold text-gray-900">
                                Gasto Vehículos/Máquinas ({month.fleetExpenses.count})
                              </h4>
                              <p className="text-sm text-gray-600">
                                Monto total de flota del mes
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center space-x-4">
                            <div className="text-right">
                              <div className="text-xl font-bold text-amber-600">
                                {formatCurrency(month.fleetExpenses.total)}
                              </div>
                            </div>
                            <div className={`transform transition-transform ${expandedSections[`fleet-${month.month}`] ? 'rotate-180' : ''}`}>
                              <svg className="w-5 h-5 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                              </svg>
                            </div>
                          </div>
                        </button>

                        {expandedSections[`fleet-${month.month}`] && (
                          <div className="border-t border-gray-200 bg-white">
                            <div className="p-6 space-y-3">
                              {month.fleetExpenses.items.map((item, index) => (
                                <div key={index} className="flex items-start justify-between p-4 bg-gradient-to-r from-amber-50 to-orange-50 rounded-lg border border-amber-100">
                                  <div className="flex-1">
                                    <div className="flex items-center gap-4 mb-3">
                                      <span className="text-xl font-bold text-gray-900 min-w-max">
                                        {formatCurrency(item.amount)}
                                      </span>
                                      <span className="text-xs text-gray-500 px-2 py-1 bg-white rounded">
                                        📅 {formatDateMDY(item.date)}
                                      </span>
                                      {item.fleetAssetInfo?.companyLabel && (
                                        <span className="text-xs px-2 py-1 bg-amber-100 text-amber-800 rounded font-semibold">
                                          {item.fleetAssetInfo.companyLabel}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-sm text-gray-700 space-y-1">
                                      <p className="flex items-center gap-2">
                                        <span>🚛</span>
                                        <span className="font-medium">Activo:</span>
                                        <span>{item.fleetAssetInfo?.name || 'Sin activo'}</span>
                                      </p>
                                      {item.fleetAssetInfo?.licensePlate && (
                                        <p className="flex items-center gap-2">
                                          <span>🔖</span>
                                          <span className="font-medium">Placa:</span>
                                          <span>{item.fleetAssetInfo.licensePlate}</span>
                                        </p>
                                      )}
                                      {item.fleetAssetInfo?.serialNumber && (
                                        <p className="flex items-center gap-2">
                                          <span>🔢</span>
                                          <span className="font-medium">Serie:</span>
                                          <span>{item.fleetAssetInfo.serialNumber}</span>
                                        </p>
                                      )}
                                      <p className="flex items-center gap-2">
                                        <span>🏢</span>
                                        <span className="font-medium">Empresa:</span>
                                        <span>{getCompanyLabel(item.fleetAssetInfo)}</span>
                                      </p>
                                      {item.notes && (
                                        <p className="flex items-start gap-2">
                                          <span className="mt-0.5">📝</span>
                                          <span className="font-medium">Nota:</span>
                                          <span className="text-gray-600">{item.notes}</span>
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Subcontratistas - Sección desplegable */}
                    {month.contractorExpenses?.count > 0 && (
                      <div className="border border-gray-200 rounded-lg overflow-hidden">
                        <button
                          onClick={() => toggleSection(`contractor-${month.month}`)}
                          className="w-full bg-orange-50 hover:bg-orange-100 px-6 py-4 flex items-center justify-between transition-colors"
                        >
                          <div className="flex items-center space-x-3">
                            <div className="bg-orange-500 text-white rounded-lg p-2">
                              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                              </svg>
                            </div>
                            <div className="text-left">
                              <h4 className="text-lg font-semibold text-gray-900">
                                Subcontratistas ({month.contractorExpenses.count})
                              </h4>
                              <p className="text-sm text-gray-600">
                                Pagados: {formatCurrency(month.contractorExpenses.paid)} •
                                Parciales: {formatCurrency(month.contractorExpenses.partial)} •
                                Pendientes: {formatCurrency(month.contractorExpenses.unpaid)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center space-x-4">
                            <div className="text-right">
                              <div className="text-xl font-bold text-orange-600">
                                {formatCurrency(month.contractorExpenses.total)}
                              </div>
                            </div>
                            <div className={`transform transition-transform ${expandedSections[`contractor-${month.month}`] ? 'rotate-180' : ''}`}>
                              <svg className="w-5 h-5 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                              </svg>
                            </div>
                          </div>
                        </button>

                        {expandedSections[`contractor-${month.month}`] && (
                          <div className="border-t border-gray-200 bg-white">
                            <div className="p-6 space-y-3">
                              {month.contractorExpenses.items.map((item, index) => (
                                <div key={index} className="flex items-start justify-between p-4 bg-gradient-to-r from-orange-50 to-amber-50 rounded-lg border border-orange-100">
                                  <div className="flex-1">
                                    <div className="flex items-center gap-4 mb-3">
                                      <span className="text-xl font-bold text-gray-900 min-w-max">
                                        {formatCurrency(item.amount)}
                                      </span>
                                      <span className="text-xs text-gray-500 px-2 py-1 bg-white rounded">
                                        📅 {formatDateMDY(item.date)}
                                      </span>
                                    </div>
                                    {item.createdByName && (
                                      <div className="text-sm text-gray-700 mb-2 flex items-center gap-2">
                                        <span className="font-medium">👤 Cargado por:</span>
                                        <span className="px-2 py-0.5 bg-orange-100 text-orange-800 rounded text-xs font-semibold">
                                          {item.createdByName}
                                        </span>
                                      </div>
                                    )}
                                    <div className="text-sm text-gray-700 space-y-1">
                                      {item.vendor && (
                                        <p className="flex items-center gap-2">
                                          <span>🔨</span>
                                          <span className="font-medium">Subcontratista:</span>
                                          <span>{item.vendor}</span>
                                        </p>
                                      )}
                                      {item.notes && (
                                        <p className="flex items-start gap-2">
                                          <span className="mt-0.5">📝</span>
                                          <span className="font-medium">Nota:</span>
                                          <span className="text-gray-600">{item.notes}</span>
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Gastos Fijos - Sección desplegable REORGANIZADA */}
                    {month.fixedExpenses.count > 0 && (() => {
                      const groupedExpenses = groupFixedExpensesByCategory(month.fixedExpenses.items);
                      const payrollStaff = Object.keys(groupedExpenses.payroll).sort();
                      const otherCategories = Object.keys(groupedExpenses.other).sort();
                      
                      return (
                        <div className="border border-gray-200 rounded-lg overflow-hidden">
                          <button
                            onClick={() => toggleSection(`fixed-${month.month}`)}
                            className="w-full bg-purple-50 hover:bg-purple-100 px-6 py-4 flex items-center justify-between transition-colors"
                          >
                            <div className="flex items-center space-x-3">
                              <div className="bg-purple-500 text-white rounded-lg p-2">
                                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" />
                                </svg>
                              </div>
                              <div className="text-left">
                                <h4 className="text-lg font-semibold text-gray-900">
                                  Gastos Fijos ({month.fixedExpenses.count})
                                </h4>
                                <p className="text-sm text-gray-600">
                                  {payrollStaff.length > 0 && `${payrollStaff.length} empleado(s)`}
                                  {payrollStaff.length > 0 && otherCategories.length > 0 && ' • '}
                                  {otherCategories.length > 0 && `${otherCategories.length} categoría(s) adicional(es)`}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center space-x-4">
                              <div className="text-right">
                                <div className="text-xl font-bold text-purple-600">
                                  {formatCurrency(month.fixedExpenses.total)}
                                </div>
                              </div>
                              <div className={`transform transition-transform ${expandedSections[`fixed-${month.month}`] ? 'rotate-180' : ''}`}>
                                <svg className="w-5 h-5 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                                </svg>
                              </div>
                            </div>
                          </button>
                          
                          {expandedSections[`fixed-${month.month}`] && (
                            <div className="border-t border-gray-200 bg-white">
                              <div className="p-6 space-y-6">
                                {/* SECCIÓN 1: SALARIOS POR EMPLEADO */}
                                {payrollStaff.length > 0 && (
                                  <div className="space-y-4">
                                    <h5 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                      <span>👥 Salarios</span>
                                      <span className="text-sm font-normal text-gray-500">({payrollStaff.length} empleados)</span>
                                    </h5>
                                    <div className="space-y-4">
                                      {payrollStaff.map(staffName => {
                                        const staffExpenses = groupedExpenses.payroll[staffName];
                                        const staffTotal = staffExpenses.reduce((sum, e) => sum + parseFloat(e.amount), 0);
                                        return (
                                          <div key={staffName} className="border border-blue-100 rounded-lg p-4 bg-blue-50">
                                            <div className="flex items-center justify-between mb-3">
                                              <h6 className="text-base font-semibold text-gray-900">{staffName}</h6>
                                              <span className="text-lg font-bold text-blue-600">{formatCurrency(staffTotal)}</span>
                                            </div>
                                            <div className="space-y-2">
                                              {staffExpenses.map((item, idx) => (
                                                <div key={idx} className={`flex items-center justify-between p-2 bg-white rounded border ${item.isPaid === false ? 'border-yellow-300 bg-yellow-50' : 'border-blue-100'}`}>
                                                  <div className="flex-1">
                                                    <p className="text-sm font-medium text-gray-800">{item.name}</p>
                                                    {item.description && (
                                                      <p className="text-xs text-gray-500">{item.description}</p>
                                                    )}
                                                  </div>
                                                  <div className="text-right ml-4">
                                                    <p className={`text-sm font-semibold ${item.isPaid === false ? 'text-yellow-700' : 'text-gray-900'}`}>
                                                      {formatCurrency(item.amount)}
                                                    </p>
                                                    <p className="text-xs text-gray-500">
                                                      {item.isPaid === false ? '⏳ Pendiente' : '✓ Pagado'} · {item.frequency}
                                                    </p>
                                                  </div>
                                                </div>
                                              ))}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}

                                {/* SEPARADOR */}
                                {payrollStaff.length > 0 && otherCategories.length > 0 && (
                                  <div className="border-t border-gray-300"></div>
                                )}

                                {/* SECCIÓN 2: OTRAS CATEGORÍAS */}
                                {otherCategories.length > 0 && (
                                  <div className="space-y-4">
                                    <h5 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                      <span>📦 Otras Categorías</span>
                                      <span className="text-sm font-normal text-gray-500">({otherCategories.length})</span>
                                    </h5>
                                    <div className="space-y-4">
                                      {otherCategories.map(category => {
                                        const categoryExpenses = groupedExpenses.other[category];
                                        const categoryTotal = categoryExpenses.reduce((sum, e) => sum + parseFloat(e.amount), 0);
                                        return (
                                          <div key={category} className="border border-orange-100 rounded-lg p-4 bg-orange-50">
                                            <div className="flex items-center justify-between mb-3">
                                              <h6 className="text-base font-semibold text-gray-900">{category}</h6>
                                              <span className="text-lg font-bold text-orange-600">{formatCurrency(categoryTotal)}</span>
                                            </div>
                                            <div className="space-y-2">
                                              {categoryExpenses.map((item, idx) => (
                                                <div key={idx} className={`flex items-center justify-between p-2 rounded border ${item.isPaid === false ? 'border-yellow-300 bg-yellow-50' : 'bg-white border-orange-100'}`}>
                                                  <div className="flex-1">
                                                    <p className="text-sm font-medium text-gray-800">{item.name}</p>
                                                    {item.description && (
                                                      <p className="text-xs text-gray-500">{item.description}</p>
                                                    )}
                                                  </div>
                                                  <div className="text-right ml-4">
                                                    <p className={`text-sm font-semibold ${item.isPaid === false ? 'text-yellow-700' : 'text-gray-900'}`}>
                                                      {formatCurrency(item.amount)}
                                                    </p>
                                                    <p className="text-xs text-gray-500">
                                                      {item.isPaid === false ? '⏳ Pendiente' : '✓ Pagado'} · {item.frequency}
                                                    </p>
                                                  </div>
                                                </div>
                                              ))}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {!loading && !error && (!data || data.monthlyData.filter(m => m.monthNumber === parseInt(selectedMonth)).length === 0) && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-8 text-center">
            <div className="mb-4">
              <svg className="mx-auto h-16 w-16 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-blue-900 mb-2">No hay gastos registrados</h3>
            <p className="text-blue-700">No se encontraron gastos para el mes seleccionado.</p>
          </div>
        )}
      </div>

      {/* Modal selección de exportación Excel */}
      {exportModal && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Exportar a Excel</h3>
              <button
                onClick={() => setExportModal(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="px-6 py-5 space-y-3">
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">Seleccioná qué secciones incluir:</p>
              {[
                { key: 'generales',  label: 'Gastos Generales' },
                { key: 'publicidad', label: 'Publicidad' },
                { key: 'abogados',   label: 'Abogados' },
                { key: 'flota',      label: 'Gasto Flota' },
                { key: 'fijos',      label: 'Gastos Fijos' },
                { key: 'otros',      label: 'Otros Gastos' },
                { key: 'resumen',    label: 'Hoja Resumen' },
              ].map(({ key, label }) => (
                <label key={key} className="flex items-center gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={exportOptions[key]}
                    onChange={e => setExportOptions(prev => ({ ...prev, [key]: e.target.checked }))}
                    className="w-4 h-4 rounded border-gray-300 text-green-600 focus:ring-green-500"
                  />
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{label}</span>
                </label>
              ))}
            </div>
            <div className="px-6 pb-5 flex gap-3">
              <button
                onClick={() => setExportModal(false)}
                className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={() => exportToExcel(exportOptions)}
                disabled={!Object.values(exportOptions).some(Boolean)}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-green-600 hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Descargar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal visor de comprobantes */}
      {receiptViewer && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <span className="font-semibold text-gray-800 text-sm truncate">
                {receiptViewer.originalName || 'Comprobante'}
              </span>
              <button
                onClick={() => setReceiptViewer(null)}
                className="text-gray-500 hover:text-gray-800 ml-4 flex-shrink-0"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-auto p-2">
              {receiptViewer.mimeType?.startsWith('image/') ? (
                <img
                  src={receiptViewer.fileUrl}
                  alt={receiptViewer.originalName || 'Comprobante'}
                  className="max-w-full h-auto mx-auto rounded"
                />
              ) : receiptViewer.mimeType === 'application/pdf' ? (
                <iframe
                  key={receiptViewer.fileUrl}
                  src={`https://docs.google.com/gview?url=${encodeURIComponent(receiptViewer.fileUrl)}&embedded=true`}
                  title={receiptViewer.originalName || 'Comprobante PDF'}
                  width="100%"
                  height="600px"
                  className="rounded border"
                />
              ) : (
                <div className="text-center py-12">
                  <p className="text-gray-600 mb-4">Vista previa no disponible</p>
                  <a
                    href={receiptViewer.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600"
                  >
                    Abrir archivo
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MonthlyExpensesView;