import React, { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  fetchBudgets,
  updateBudget,
  resendBudgetToClient,
  sendBudgetToSignNow,
  exportBudgetsToExcel,
  toggleBudgetFollowUp, // Para el sistema de seguimiento
  // uploadInvoice, // Ya no se usa aquí si se eliminó handleUploadPayment
} from "../../Redux/Actions/budgetActions";
import {
  DocumentArrowDownIcon,
  EyeIcon,
  PencilIcon,
  CheckIcon,
  XMarkIcon,
  ExclamationTriangleIcon,
  PaperClipIcon,
  UserIcon,
  DocumentCheckIcon,
  ArrowDownTrayIcon,
  BellIcon, // 🆕 Icono para follow-up
} from "@heroicons/react/24/outline"; // Icono para descarga
//import BudgetPDF from "./BudgetPDF";
import { parseISO, format } from "date-fns";
import api from "../../utils/axios";
import EditClientDataModal from './EditClientDataModal';
import BudgetNotesModal from './BudgetNotesModal';
import NotesAlertBadge from '../Common/NotesAlertBadge';
import { Worker, Viewer } from '@react-pdf-viewer/core';
import '@react-pdf-viewer/core/lib/styles/index.css';

const PDF_WORKER_URL = 'https://unpkg.com/pdfjs-dist@3.4.120/build/pdf.worker.min.js';

const PdfModal = ({ isOpen, onClose, pdfUrl, title, fileType = 'pdf', downloadName, downloadUrl }) => {
  if (!isOpen || !pdfUrl) {
    return null;
  }

  // kept for html/stripe-receipt iframes only
  const getPdfPreviewSrc = () => pdfUrl;

  // Detect device type with better breakpoints
  const screenWidth = window.innerWidth;
  const screenHeight = window.innerHeight;
  const isMobile = screenWidth < 768;
  const isTablet = screenWidth >= 768 && screenWidth < 1024;
  const isLarge = screenWidth >= 1024;
  
  // Específico para iPad Pro detection
  const isIPadPro = (screenWidth === 1024 && screenHeight === 1366) || 
                    (screenWidth === 1366 && screenHeight === 1024) ||
                    navigator.userAgent.includes('iPad');
  
  // 🆕 Detección específica para iPhone/iPod (iOS pequeño)
  const isIPhone = /iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  const isSmallIOS = isIPhone || (isMobile && /iPad|iPhone|iPod/.test(navigator.userAgent));

  return (
    <div 
      className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-[9999] modal-overlay"
      style={{ 
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isSmallIOS ? '4px' : (isIPadPro ? '20px' : (isMobile ? '8px' : '16px')),
        overflow: 'hidden', // 🆕 Prevenir scroll del fondo
        WebkitOverflowScrolling: 'touch' // 🆕 Smooth scroll en iOS
      }}
    >
      <div 
        className="bg-white rounded-lg shadow-2xl flex flex-col overflow-hidden"
        style={{
          width: isSmallIOS ? '98vw' : (isIPadPro ? '90vw' : (isLarge ? '90vw' : isTablet ? '85vw' : '95vw')),
          height: isSmallIOS ? '98vh' : (isIPadPro ? '85vh' : (isLarge ? '90vh' : isTablet ? '88vh' : '96vh')),
          maxWidth: isLarge ? '1400px' : 'none', // 🆕 Límite máximo en pantallas muy grandes
          maxHeight: 'none',
          margin: 'auto',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {/* Header con mejor responsive */}
        <div className="flex justify-between items-center p-3 sm:p-4 md:p-5 lg:p-6 border-b border-gray-200 bg-gray-50 flex-shrink-0">
          <h3 className="text-sm sm:text-base md:text-lg lg:text-xl font-semibold text-gray-800 truncate pr-2 max-w-[70%]">
            {title || "Vista Previa del PDF"}
          </h3>
          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
            <a
              href={downloadUrl || pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={downloadName || undefined}
              className="text-green-600 hover:text-green-800 text-xs sm:text-sm md:text-base underline whitespace-nowrap font-medium"
              title="Descargar archivo"
            >
              Descargar
            </a>
            {(isMobile || isTablet || isSmallIOS) && (
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:text-blue-800 text-xs sm:text-sm md:text-base underline whitespace-nowrap font-medium"
                title="Abrir en nueva pestaña"
              >
                Nueva pestaña
              </a>
            )}
            <button
              onClick={onClose}
              className="text-gray-500 hover:text-gray-700 hover:bg-gray-200 p-1.5 sm:p-2 rounded-full transition-colors"
              title="Cerrar"
            >
              <XMarkIcon className="h-5 w-5 sm:h-6 sm:w-6 md:h-7 md:w-7" />
            </button>
          </div>
        </div>
        
        {/* PDF Content area con mejor altura */}
        <div 
          className="flex-grow overflow-hidden relative"
          style={{
            position: 'relative',
            flex: '1 1 auto',
            overflow: 'hidden'
          }}
        >
          {fileType === 'image' ? (
            <div className="absolute top-0 left-0 w-full h-full overflow-auto bg-gray-100 flex items-center justify-center p-4">
              <img
                src={pdfUrl}
                alt={title || 'Comprobante de pago'}
                className="max-w-full max-h-full object-contain rounded shadow"
              />
            </div>
          ) : fileType === 'html' ? (
            <iframe
              src={pdfUrl}
              title={title || 'Vista de comprobante'}
              className="absolute top-0 left-0 w-full h-full border-none"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                border: 'none',
                WebkitOverflowScrolling: 'touch',
                scrollbarWidth: 'thin',
                backgroundColor: 'white'
              }}
            />
          ) : fileType === 'pdf' ? (
            <div className="absolute top-0 left-0 w-full h-full bg-white overflow-hidden">
              <Worker workerUrl={PDF_WORKER_URL}>
                <Viewer
                  fileUrl={pdfUrl}
                  renderError={() => (
                    <div className="h-full flex items-center justify-center p-6 text-center">
                      <div>
                        <p className="text-gray-700 font-medium mb-3">No se pudo mostrar el PDF en el modal.</p>
                        <a
                          href={pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded"
                        >
                          Abrir en nueva pestaña
                        </a>
                      </div>
                    </div>
                  )}
                />
              </Worker>
            </div>
          ) : (
            <iframe
              src={pdfUrl}
              title={title || "PDF Viewer"}
              className="absolute top-0 left-0 w-full h-full border-none"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                border: 'none',
                WebkitOverflowScrolling: "touch",
                scrollbarWidth: "thin",
                backgroundColor: 'white'
              }}
            />
          )}
        </div>
        
        {/* Footer para dispositivos móviles/tablet/iPad/iPhone */}
        {(isMobile || isTablet || isIPadPro || isSmallIOS) && (
          <div className="p-3 sm:p-4 bg-gray-50 border-t border-gray-200 text-xs sm:text-sm text-gray-600 text-center flex-shrink-0">
            <p className="leading-relaxed">
              Para mejor navegación,{" "}
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 underline font-medium hover:text-blue-800"
              >
                abrir en nueva pestaña
              </a>
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

const BudgetList = () => {
  const dispatch = useDispatch();
  const { 
    budgets, 
    loading, 
    error, 
    total: totalRecords,      // ✅ Renombrado para evitar conflictos
    pageSize: currentPageSize  // ✅ Del Redux
  } = useSelector((state) => state.budget);
  
  // ✅ Obtener el rol del usuario autenticado
  const { user, currentStaff } = useSelector((state) => state.auth);
  const staff = currentStaff || user; // Intentar ambos
  const userRole = staff?.role || '';
  
  // ✅ Solo owner y admin pueden editar, el resto solo ve
  const canEdit = userRole === 'owner' || userRole === 'admin';
  const isReadOnly = !canEdit;
  // recept: puede dejar notas, reenviar presupuestos/PPI y copiar links (no edita, rechaza ni aprueba)
  const canCommunicate = canEdit || userRole === 'recept';
  // Igual que en Gestión de Budgets: editar el budget completo (owner/admin, salvo aprobados o firmados)
  const navigate = useNavigate();
  const canOpenEdit = (budget) => canEdit && !['approved', 'signed'].includes(budget.status);
  const handleEditBudget = (budget) => navigate(`/budgets/edit/${budget.idBudget}`);
  
  // ✅ Permisos para exportar Excel (owner, admin, finance)
  const canExportExcel = ['owner', 'admin', 'finance'].includes(userRole);

  
  // ✅ Estados para paginación local
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  
  const [searchParams, setSearchParams] = useSearchParams();
  // ✅ Estados para filtros y búsqueda
  const [searchTerm, setSearchTermState] = useState(searchParams.get('q') || '');
  const setSearchTerm = (v) => { setSearchTermState(v); setSearchParams(p => { if (v) p.set('q', v); else p.delete('q'); return p; }, { replace: true }); };
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState(searchTerm);
  const statusFilter = searchParams.get('status') || 'all';
  const setStatusFilter = (v) => setSearchParams(p => { if (v === 'all') p.delete('status'); else p.set('status', v); return p; });
  const [monthFilter, setMonthFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');

  const [editingBudgetId, setEditingBudgetId] = useState(null); // ID del budget en edición

  // 📝 Notas de seguimiento (las mismas de Gestión de Budgets) en un modal
  const [budgetForNotes, setBudgetForNotes] = useState(null);
  const [budgetAlerts, setBudgetAlerts] = useState({});
  const reloadBudgetAlerts = async () => {
    try {
      const response = await api.get(`/budget-notes/alerts/budgets?_t=${Date.now()}`);
      setBudgetAlerts(response.data?.budgetsWithAlerts || {});
    } catch (error) {
      console.error("Error al cargar alertas de notas:", error);
    }
  };
  useEffect(() => { reloadBudgetAlerts(); }, []);
  const handleCloseNotesModal = async () => {
    setBudgetForNotes(null);
    await reloadBudgetAlerts();
  };
  const [currentNote, setCurrentNote] = useState(""); // Valor actual de la nota en el editor
  const [isSavingNote, setIsSavingNote] = useState(false); // Para feedback visual al guardar
  // --- FIN NUEVO ESTADO ---

  const [downloadingPdfId, setDownloadingPdfId] = useState(null); // Estado para indicar descarga
  const [viewingPdfId, setViewingPdfId] = useState(null);
  const [viewingStripeReceiptId, setViewingStripeReceiptId] = useState(null);

  // --- NUEVOS ESTADOS PARA EL MODAL DE PDF ---
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pdfUrlForModal, setPdfUrlForModal] = useState("");
  const [pdfTitleForModal, setPdfTitleForModal] = useState("");
  const [modalFileType, setModalFileType] = useState('pdf');
  const [modalDownloadName, setModalDownloadName] = useState('');
  const [modalDownloadUrl, setModalDownloadUrl] = useState('');
  const [isLoadingPdfInModal, setIsLoadingPdfInModal] = useState(null);

  // --- ESTADOS PARA EDITAR DATOS DE CLIENTE ---
  const [showClientDataModal, setShowClientDataModal] = useState(false);
  const [selectedBudgetIdForClient, setSelectedBudgetIdForClient] = useState(null);

  // 🆕 ESTADOS PARA PPI
  const [checkingPPISignature, setCheckingPPISignature] = useState(null); // ID del permit verificando firma
  const [viewingPPISigned, setViewingPPISigned] = useState(null); // ID del permit viendo PPI firmado

  // 🆕 ESTADO PARA MENÚ DESPLEGABLE DE OPCIONES DE FIRMA
  const [signatureMenuOpen, setSignatureMenuOpen] = useState(null); // ID del budget con menú abierto
  const [signatureMenuDropUp, setSignatureMenuDropUp] = useState(false);

  const toggleSignatureMenu = (event, budgetId) => {
    if (signatureMenuOpen === budgetId) {
      setSignatureMenuOpen(null);
      setSignatureMenuDropUp(false);
      return;
    }

    const button = event.currentTarget;
    const rect = button.getBoundingClientRect();
    const estimatedMenuHeight = window.innerWidth < 768 ? 230 : 190;

    // ✅ No alcanza con mirar el espacio libre de la ventana: la tabla de desktop
    // tiene "overflow-hidden" (para los bordes redondeados), así que si el botón
    // está en la última fila visible (típico cuando hay un filtro aplicado y
    // quedan pocos resultados), el menú se corta aunque la ventana tenga lugar
    // debajo. Buscamos el límite real recorriendo los ancestros con overflow
    // recortado (hidden/auto/scroll) o la propia tabla.
    let lowerBoundary = window.innerHeight;
    let upperBoundary = 0;
    let ancestor = button.parentElement;
    while (ancestor) {
      const style = window.getComputedStyle(ancestor);
      const clipsOverflow =
        ['hidden', 'auto', 'scroll'].includes(style.overflowY) ||
        ancestor.tagName === 'TABLE';
      if (clipsOverflow) {
        const ancestorRect = ancestor.getBoundingClientRect();
        lowerBoundary = Math.min(lowerBoundary, ancestorRect.bottom);
        upperBoundary = Math.max(upperBoundary, ancestorRect.top);
      }
      ancestor = ancestor.parentElement;
    }

    const spaceBelow = lowerBoundary - rect.bottom;
    const spaceAbove = rect.top - upperBoundary;

    // Abrir hacia arriba solo si abajo no alcanza Y arriba hay realmente más lugar
    setSignatureMenuDropUp(spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow);
    setSignatureMenuOpen(budgetId);
  };

  const getSignatureMenuPanelClass = (isMobile = false) => (
    `absolute right-0 ${isMobile ? 'min-w-[220px]' : 'min-w-[180px]'} ` +
    `${signatureMenuDropUp ? 'bottom-full mb-1' : 'top-full mt-1'} ` +
    `bg-white border border-gray-200 rounded shadow-lg z-50 overflow-hidden`
  );

  const getPermitIdForBudget = (budget) => (
    budget?.idPermit || budget?.Permit?.idPermit || budget?.PermitIdPermit || null
  );

  // ✅ useEffect para debounce del searchTerm (esperar 800ms después de que el usuario deje de escribir)
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
      setPage(1); // Resetear a primera página al buscar
    }, 800);

    return () => {
      clearTimeout(handler);
    };
  }, [searchTerm]);

  // ✅ useEffect para resetear a página 1 cuando cambien los filtros
  useEffect(() => {
    setPage(1);
  }, [statusFilter, monthFilter, yearFilter]);

  // ✅ useEffect para cargar budgets con paginación y filtros
  useEffect(() => {
    dispatch(fetchBudgets({
      page,
      pageSize,
      search: debouncedSearchTerm,
      status: statusFilter,
      month: monthFilter,
      year: yearFilter
    }));
  }, [dispatch, page, pageSize, debouncedSearchTerm, statusFilter, monthFilter, yearFilter]);

  // ✅ useEffect para cerrar menú de firma al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (signatureMenuOpen && !event.target.closest('.signature-menu-wrapper')) {
        setSignatureMenuOpen(null);
        setSignatureMenuDropUp(false);
      }
    };

    if (signatureMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [signatureMenuOpen]);

  // ✅ Calcular total de páginas
  const totalPages = totalRecords ? Math.ceil(totalRecords / pageSize) : 1;

  // ✅ Función para cambiar de página
  const handlePageChange = (newPage) => {
    setPage(newPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ✅ Función para cambiar tamaño de página
  const handlePageSizeChange = (e) => {
    setPageSize(Number(e.target.value));
    setPage(1);
  };

  // ✅ Función helper para refrescar con parámetros actuales
  const refreshBudgets = () => {
    dispatch(fetchBudgets({
      page,
      pageSize,
      search: debouncedSearchTerm,
      status: statusFilter,
      month: monthFilter,
      year: yearFilter
    }));
  };

  // Función para manejar la descarga del PDF
  const handleDownloadPdf = async (budgetId, filename) => {
    setDownloadingPdfId(budgetId); // Marcar como descargando
    try {
      // Usa tu instancia de Axios que ya incluye el token
      const response = await api.get(`/budget/${budgetId}/pdf`, {
        responseType: "blob", // Importante: obtener la respuesta como Blob
      });

      // Crear un enlace temporal para iniciar la descarga
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", filename || `budget_${budgetId}.pdf`); // Usar nombre sugerido o default
      document.body.appendChild(link);
      link.click();

      // Limpiar el enlace temporal
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Error al descargar el PDF:", error);
      // Mostrar un mensaje de error al usuario
      alert(
        `Error al descargar el PDF: ${
          error.response?.data?.message || error.message
        }`
      );
    } finally {
      setDownloadingPdfId(null); // Terminar estado de descarga
    }
  };

  // *** FUNCIÓN para manejar la vista previa del PDF en modal ***
  const handleViewPdf = async (budgetId) => {
    setViewingPdfId(budgetId); // Indicar que se está cargando la vista previa

    // Limpiar modal anterior si existe
    if (pdfUrlForModal) {
      console.log("Revocando URL de modal anterior:", pdfUrlForModal);
      URL.revokeObjectURL(pdfUrlForModal);
      setPdfUrlForModal("");
    }

    try {
      // 🔍 Buscar el budget para verificar el método de firma
      const budget = budgets.find(b => b.idBudget === budgetId);
      
      // �📄 CASO 1: Firma Manual - Usar proxy del backend
      if (budget && budget.signatureMethod === 'manual' && budget.manualSignedPdfPath) {
        console.log(`📄 Budget ${budgetId} tiene firma manual, cargando desde backend...`);
        
        // Usar el endpoint del backend que hace de proxy y establece headers inline
        const response = await api.get(`/budget/${budgetId}/view-manual-signed`, {
          responseType: "blob",
          withCredentials: true
        });
        
        // Crear una URL temporal para el Blob
        const objectUrl = window.URL.createObjectURL(response.data);
        
        setPdfUrlForModal(objectUrl);
        setPdfTitleForModal(`📄 Presupuesto Firmado Manual - ${budgetId}`);
        setIsModalOpen(true);
        return; // ✅ El finally limpiará viewingPdfId
      }
      
      // ✍️ CASO 2: Firma SignNow/DocuSign - Usar endpoint de visualización (no descarga)
      const hasExternalSignatureDoc =
        budget?.signNowDocumentId || budget?.docusignEnvelopeId || budget?.signatureDocumentId;
      if (budget && (budget.signatureMethod === 'signnow' || budget.signatureMethod === 'docusign') && hasExternalSignatureDoc) {
        
        try {
          // Usar el endpoint de visualización que envía inline (no attachment)
          const response = await api.get(`/budget/${budgetId}/view-signed`, {
            responseType: "blob",
            withCredentials: true
          });
          
          // Crear una URL temporal para el Blob
          const objectUrl = window.URL.createObjectURL(response.data);
          
          setPdfUrlForModal(objectUrl);
          setPdfTitleForModal(`✍️ Presupuesto Firmado ${budget.signatureMethod === 'docusign' ? 'DocuSign' : 'SignNow'} - ${budgetId}`);
          setIsModalOpen(true);
          return; // ✅ El finally limpiará viewingPdfId
        } catch (signatureError) {
          // Si falla (ej: documento aún no firmado), regenerar PDF sin firma
          console.warn(`⚠️ PDF firmado no disponible para budget ${budgetId}, regenerando...`, signatureError.response?.data);
          // Continuar al CASO 3 para regenerar
        }
      }
      
      // 🔄 CASO 3: Sin firma o legacy - Regenerar PDF desde backend
      const response = await api.get(`/budget/${budgetId}/preview`, {
        responseType: "blob", // Obtener como Blob
      });

      // Crear una URL temporal para el Blob
      const objectUrl = window.URL.createObjectURL(
        new Blob([response.data], { type: "application/pdf" })
      );
     

      // Configurar el modal
      setPdfUrlForModal(objectUrl);
      setPdfTitleForModal(`Presupuesto - ${budgetId}`);
      setIsModalOpen(true);
    } catch (error) {
      console.error("Error fetching PDF for viewing:", error);
      const errorMsg = error.response?.data?.message || "Error al obtener el PDF para visualizar. Verifique que exista y tenga permisos.";
      alert(errorMsg);
    } finally {
      setViewingPdfId(null); // Dejar de indicar carga
    }
  };

  const handleViewPaymentReceipt = async (budget) => {
    setViewingStripeReceiptId(budget.idBudget);
    try {
      // Si hay comprobante manual cargado, mostrarlo directamente
      if (budget.paymentInvoice) {
        const inferredType = budget.paymentProofType || (/\.(png|jpe?g|gif|webp|bmp|svg)(\?|$)/i.test(budget.paymentInvoice) ? 'image' : 'pdf');
        const backendBaseUrl = (api.defaults.baseURL || '').replace(/\/$/, '');
        setPdfUrlForModal(budget.paymentInvoice);
        setPdfTitleForModal('Comprobante de Pago');
        setModalFileType(inferredType);
        setModalDownloadUrl(`${backendBaseUrl}/budgets/${budget.idBudget}/payment-receipt/download`);
        setModalDownloadName(`payment_receipt_${budget.idBudget}`);
        setIsModalOpen(true);
        return;
      }

      // Si no, intentar obtener el recibo de Stripe
      const response = await api.get(`/budget/${budget.idBudget}/stripe-receipt`);
      const receiptUrl = response?.data?.receiptUrl;

      if (!receiptUrl) {
        alert('No hay comprobante de pago disponible para este presupuesto.');
        return;
      }

      const backendBaseUrl = (api.defaults.baseURL || '').replace(/\/$/, '');
      setPdfUrlForModal(`${backendBaseUrl}/budgets/${budget.idBudget}/stripe-receipt/view`);
      setPdfTitleForModal('Recibo Stripe');
      setModalFileType('html');
      setModalDownloadUrl(`${backendBaseUrl}/budgets/${budget.idBudget}/payment-receipt/download`);
      setModalDownloadName(`stripe_receipt_${budget.idBudget}`);
      setIsModalOpen(true);
    } catch (error) {
      const message = error?.response?.data?.message || 'No hay comprobante de pago disponible para este presupuesto.';
      alert(message);
    } finally {
      setViewingStripeReceiptId(null);
    }
  };

  // *** FUNCIÓN para manejar la vista del PDF LEGACY ***
  const handleViewLegacyBudgetPdf = async (budgetId) => {
    setViewingPdfId(budgetId); // Indicar que se está cargando la vista previa

    // Limpiar modal anterior si existe
    if (pdfUrlForModal) {
      console.log("Revocando URL de modal anterior:", pdfUrlForModal);
      URL.revokeObjectURL(pdfUrlForModal);
      setPdfUrlForModal("");
    }

    try {
      // Usar siempre endpoint del backend para evitar errores por URLs externas
      console.log(`🔄 Using backend endpoint for budget ${budgetId}`);
      const response = await api.get(`/budget/${budgetId}/legacy-budget-pdf`, {
        responseType: "blob", // Obtener como Blob
      });

      // Crear una URL temporal para el Blob
      const objectUrl = window.URL.createObjectURL(
        new Blob([response.data], { type: "application/pdf" })
      );

      // Configurar el modal
      setPdfUrlForModal(objectUrl);
      setPdfTitleForModal(`🏷️ Presupuesto Legacy - ${budgetId}`);
      setIsModalOpen(true);
    } catch (error) {
      console.error("Error fetching Legacy PDF for viewing:", error);
      alert(
        "Error al obtener el PDF legacy para visualizar. Verifique que exista y tenga permisos."
      );
    } finally {
      setViewingPdfId(null); // Dejar de indicar carga
    }
  };

  // --- NUEVAS FUNCIONES PARA MANEJAR LA EDICIÓN DE NOTAS ---

  const handleEditNoteClick = (budget) => {
    setEditingBudgetId(budget.idBudget);
    setCurrentNote(budget.generalNotes || ""); // Cargar nota actual o string vacío
  };

  const handleNoteChange = (event) => {
    setCurrentNote(event.target.value);
  };

  const handleCancelEditNote = () => {
    setEditingBudgetId(null);
    setCurrentNote("");
    setIsSavingNote(false);
  };

  const handleSaveNote = async () => {
    if (editingBudgetId === null) return;
    setIsSavingNote(true); // Indicar que se está guardando

    try {
      // Despachar la acción para actualizar solo las notas
      const result = await dispatch(
        updateBudget(editingBudgetId, { generalNotes: currentNote })
      );
      
      if (result.type === 'UPDATE_BUDGET_SUCCESS') {
        console.log('✅ Nota guardada exitosamente:', currentNote);
        
        // 🆕 Refrescar la lista para asegurar que se muestren los datos actualizados
        refreshBudgets();
        
        handleCancelEditNote(); // Salir del modo edición
      }
    } catch (error) {
      console.error("Error al guardar las notas:", error);
      alert(
        "Error al guardar las notas: " + (error.message || "Error desconocido")
      );
      // Mantener en modo edición para que el usuario pueda reintentar o cancelar
    } finally {
      setIsSavingNote(false); // Terminar indicación de guardado
    }
  };

  // --- FIN NUEVAS FUNCIONES ---

  // 🆕 === FUNCIONES PARA PPI ===
  
  // Verificar firma del PPI manualmente
  const handleCheckPPISignature = async (permitId) => {
    setCheckingPPISignature(permitId);
    try {
      const response = await api.post(`/permit/${permitId}/ppi/check-signature`);
      
      if (response.data.success) {
        if (response.data.data.signatureStatus === 'completed') {
          alert('✅ PPI firmado exitosamente. El documento firmado se ha descargado y guardado.');
          // Refrescar la lista para mostrar el nuevo estado
          refreshBudgets();
        } else {
          alert(`⏳ PPI aún no está firmado. Estado actual: ${response.data.data.signatureStatus}`);
        }
      }
    } catch (error) {
      console.error("Error checking PPI signature:", error);
      alert(`Error al verificar la firma del PPI: ${error.response?.data?.error || error.message}`);
    } finally {
      setCheckingPPISignature(null);
    }
  };

  // Ver PPI firmado en modal
  const handleViewPPISigned = async (permitId) => {
    setViewingPPISigned(permitId);
    
    if (pdfUrlForModal) {
      window.URL.revokeObjectURL(pdfUrlForModal);
    }

    try {
      const response = await api.get(`/permit/${permitId}/ppi/signed/view`, {
        responseType: "blob",
      });

      const objectUrl = window.URL.createObjectURL(
        new Blob([response.data], { type: "application/pdf" })
      );

      setPdfUrlForModal(objectUrl);
      setPdfTitleForModal(`📋 PPI Firmado - Permit ${permitId}`);
      setIsModalOpen(true);
    } catch (error) {
      console.error("Error viewing signed PPI:", error);
      alert(`Error al visualizar el PPI firmado: ${error.response?.data?.error || error.message}`);
    } finally {
      setViewingPPISigned(null);
    }
  };

  // Descargar PPI firmado
  const handleDownloadPPISigned = async (permitId) => {
    try {
      const response = await api.get(`/permit/${permitId}/ppi/signed/download`, {
        responseType: "blob",
      });

      // Extraer nombre del archivo desde el header Content-Disposition
      const contentDisposition = response.headers['content-disposition'];
      console.log('Content-Disposition header:', contentDisposition);
      let fileName = `PPI_Signed_Permit_${permitId}.pdf`; // Fallback
      
      if (contentDisposition) {
        const fileNameMatch = contentDisposition.match(/filename="(.+)"/i);
        if (fileNameMatch && fileNameMatch[1]) {
          fileName = fileNameMatch[1];
          console.log('Extracted filename:', fileName);
        }
      } else {
        console.warn('Content-Disposition header not found, using fallback name');
      }

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", fileName);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Error downloading signed PPI:", error);
      alert(`Error al descargar el PPI firmado: ${error.response?.data?.error || error.message}`);
    }
  };

  // Ver PPI original (no firmado) en modal
  const handleViewPPIOriginal = async (permitId) => {
    setViewingPdfId(permitId);
    
    if (pdfUrlForModal) {
      window.URL.revokeObjectURL(pdfUrlForModal);
    }

    try {
      const response = await api.get(`/permit/${permitId}/ppi/view`, {
        responseType: "blob",
      });

      const objectUrl = window.URL.createObjectURL(
        new Blob([response.data], { type: "application/pdf" })
      );

      setPdfUrlForModal(objectUrl);
      setPdfTitleForModal(`📄 PPI Original - Permit ${permitId}`);
      setIsModalOpen(true);
    } catch (error) {
      console.error("Error viewing original PPI:", error);
      alert(`Error al visualizar el PPI original: ${error.response?.data?.error || error.message}`);
    } finally {
      setViewingPdfId(null);
    }
  };

  // 🆕 === FIN FUNCIONES PARA PPI ===

  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    
    // dateString viene como "YYYY-MM-DD" del backend
    const [year, month, day] = dateString.split('-');
    
    if (!year || !month || !day) {
      console.error("Invalid date format:", dateString);
      return "Invalid Date";
    }
    
    // Retornar en formato MM-DD-YYYY
    return `${month}-${day}-${year}`;
  };

  const handleUpdateStatus = (idBudget, newStatus, budget) => {
    const validTransitions = {
      created: ["send"],
      pending: ["send"],
      pending_review: [], // No se puede cambiar manualmente, solo el cliente
      client_approved: [], // No se cambia con handleUpdateStatus, usa handleSendToSignNow
      send: ["rejected", "notResponded"], // Puede ser rechazado o sin respuesta
      sent_for_signature: ["rejected", "signed"], // Desde SignNow puede ser rechazado o firmado
      approved: [], // No se puede cambiar desde aquí
      signed: [], // No se puede cambiar desde aquí
      rejected: [], // Final
      notResponded: ["rejected"], // Sin respuesta puede ser rechazado
    };

    if (!validTransitions[budget.status]?.includes(newStatus)) {
      alert(
        `No se puede cambiar de "${budget.status}" a "${newStatus}" desde esta vista.`
      );
      return;
    }

    const payload = { status: newStatus };

    dispatch(updateBudget(idBudget, payload))
      .then(() => {
        refreshBudgets(); // ✅ Refrescar con parámetros actuales
      })
      .catch((error) => {
        console.error("Error al actualizar el estado:", error);
        alert(
          "Error al actualizar el estado: " + (error.message || "Unknown error")
        );
      });
  };
  
  // 🆕 FUNCIÓN: Reenviar presupuesto editado al cliente
  const handleResendBudget = async (budget) => {
    const applicantEmail = budget.Permit?.applicantEmail || budget.applicantEmail;
    
    if (!applicantEmail) {
      alert('❌ No hay email de cliente configurado para este presupuesto');
      return;
    }

    if (!window.confirm(
      `¿Reenviar presupuesto editado #${budget.idBudget} al cliente?\n\n` +
      `📧 Destinatario: ${applicantEmail}\n` +
      `📋 Se enviará el presupuesto actualizado para revisión preliminar (SIN firma digital).\n\n` +
      `El cliente recibirá:\n` +
      `- PDF del presupuesto actualizado\n` +
      `- Botones para aprobar o rechazar\n` +
      `- Link para ver el presupuesto en línea`
    )) {
      return;
    }

    try {
      console.log(`📤 Reenviando presupuesto ${budget.idBudget} a ${applicantEmail}...`);
      
      const result = await dispatch(resendBudgetToClient(budget.idBudget));
      
      if (result.type === 'RESEND_BUDGET_SUCCESS') {
        alert(
          `✅ Presupuesto reenviado exitosamente\n\n` +
          `📧 Email enviado a: ${applicantEmail}\n` +
          `📋 Estado: ${result.payload.budget?.status || 'pending_review'}\n\n` +
          `El cliente puede revisar y aprobar/rechazar el presupuesto.`
        );
        refreshBudgets();
      }
    } catch (error) {
      console.error('❌ Error al reenviar presupuesto:', error);
      alert(
        `❌ Error al reenviar el presupuesto\n\n` +
        `${error.message || 'Error desconocido'}\n\n` +
        `Por favor, verifica:\n` +
        `- El presupuesto tiene PDF generado\n` +
        `- El email del cliente es válido\n` +
        `- La conexión con el servidor`
      );
    }
  };
  
  // 🆕 FUNCIÓN: Enviar presupuesto para revisión del cliente (primera vez)
  const handleSendForReview = async (budget) => {
    const applicantEmail = budget.Permit?.applicantEmail || budget.applicantEmail;
    
    if (!applicantEmail) {
      alert('❌ No hay email de cliente configurado');
      return;
    }

    if (!window.confirm(
      `¿Enviar presupuesto #${budget.idBudget} para revisión del cliente?\n\n` +
      `📧 Destinatario: ${applicantEmail}\n` +
      `Se enviará para revisión preliminar (SIN firma digital).`
    )) {
      return;
    }

    try {
      const result = await dispatch(resendBudgetToClient(budget.idBudget));
      
      if (result.type === 'RESEND_BUDGET_SUCCESS') {
        alert(`✅ Presupuesto enviado para revisión a ${applicantEmail}`);
        refreshBudgets();
      }
    } catch (error) {
      console.error('Error al enviar presupuesto:', error);
      alert(`❌ Error: ${error.message}`);
    }
  };
  
  // 🆕 FUNCIÓN: Enviar presupuesto aprobado a SignNow
  const handleSendToSignNow = async (budget) => {
    if (!window.confirm(
      `¿Enviar presupuesto #${budget.idBudget} a SignNow?\n\n` +
      `El cliente ya aprobó este presupuesto.\n` +
      `Se enviará para firma digital y pago.`
    )) {
      return;
    }

    try {
      const result = await dispatch(sendBudgetToSignNow(budget.idBudget));
      
      if (result.type === 'SEND_TO_SIGNNOW_SUCCESS') {
        alert(
          `✅ Presupuesto enviado a SignNow\n\n` +
          `El cliente recibirá un email para firmar digitalmente.`
        );
        refreshBudgets();
      }
    } catch (error) {
      console.error('Error al enviar a SignNow:', error);
      alert(`❌ Error al enviar a SignNow: ${error.message}`);
    }
  };

  // 🆕 FUNCIÓN: Reenviar PPI a DocuSign
  const handleResendPPI = async (budget) => {
    const permitId = getPermitIdForBudget(budget);

    if (!permitId) {
      alert('❌ Este presupuesto no tiene un permiso asociado');
      return;
    }

    const statusText = budget.Permit?.ppiSignatureStatus 
      ? `\nEstado actual: ${budget.Permit.ppiSignatureStatus}`
      : '';
    
    const envelopeText = budget.Permit?.ppiDocusignEnvelopeId
      ? `\nEnvelope ID: ${budget.Permit.ppiDocusignEnvelopeId}`
      : '';

    // Política actual: permitir reenvío siempre (aunque no haya cambios del PPI).
    const allowResendWithoutEdit = true;

    if (!window.confirm(
      `¿Reenviar PPI a DocuSign para presupuesto #${budget.idBudget}?${statusText}${envelopeText}\n\n` +
      `Se enviará el PPI (Pre-Permit Inspection) al cliente para firma digital.`
    )) {
      return;
    }

    try {
      const response = await api.post(`/permit/${permitId}/ppi/send-for-signature`, {
        allowResendWithoutEdit
      });
      
      if (response.data.success) {
        alert(
          `✅ PPI enviado a DocuSign exitosamente\n\n` +
          `Envelope ID: ${response.data.envelopeId}\n` +
          `El cliente recibirá un email para firmar el PPI.`
        );
        refreshBudgets();
      }
    } catch (error) {
      console.error('Error al reenviar PPI:', error);
      const errorMsg = error.response?.data?.message || error.message;
      alert(`❌ Error al reenviar PPI: ${errorMsg}`);
    }
  };

  const handleCopyPPISignLink = async (budget) => {
    const permitId = getPermitIdForBudget(budget);

    if (!permitId) {
      alert('❌ Este presupuesto no tiene un permiso asociado');
      return;
    }

    try {
      const baseUrl = (api?.defaults?.baseURL || '').replace(/\/$/, '');

      if (!baseUrl) {
        throw new Error('No API base URL configured');
      }

      const signUrl = `${baseUrl}/permit/${permitId}/ppi/sign`;
      await navigator.clipboard.writeText(signUrl);

      alert(
        `✅ Link de firma PPI copiado\n\n` +
        `Permit ID: ${permitId}\n` +
        `🔗 ${signUrl}\n\n` +
        `Puedes enviarlo por WhatsApp, SMS o email.`
      );
    } catch (error) {
      console.error('Error al copiar link PPI:', error);
      alert(`❌ Error al copiar link PPI: ${error.message}`);
    }
  };
  
  // 🆕 FUNCIÓN: Aprobación manual del presupuesto (Owner bypass client wait)
  const handleManualApprove = async (budget) => {
    if (!window.confirm(
      `¿Aprobar manualmente presupuesto #${budget.idBudget}?\n\n` +
      `Cliente: ${budget.applicantName}\n` +
      `Total: $${budget.totalPrice}\n\n` +
      `Esto aprobará el presupuesto sin esperar respuesta del cliente.`
    )) {
      return;
    }

    try {
      const response = await api.post(`/budget/${budget.idBudget}/manual-approve`, {
        convertToInvoice: true // Convertir a invoice automáticamente
      });
      
      if (response.data.success) {
        alert(
          `✅ Presupuesto aprobado manualmente\n\n` +
          `Invoice #${response.data.budget.invoiceNumber || budget.idBudget}\n` +
          `Aprobado por: ${response.data.budget.manuallyApprovedBy}\n\n` +
          `Ahora puedes enviarlo para firma.`
        );
        refreshBudgets();
      }
    } catch (error) {
      console.error('Error al aprobar manualmente:', error);
      const errorMsg = error.response?.data?.error || error.message;
      alert(`❌ Error al aprobar: ${errorMsg}`);
    }
  };

  // 🆕 FUNCIÓN: Crear obra sin pago inicial (pago diferido)
  const handleApproveNoPayment = async (budget) => {
    const pct = parseFloat(budget.initialPaymentPercentage);
    const amt = parseFloat(budget.initialPayment);
    const paymentLine = (pct > 0 && !isNaN(amt))
      ? `Pago inicial pendiente: ${pct}% = $${amt.toFixed(2)} (el cliente abonará después)\n`
      : `Sin pago inicial requerido\n`;
    if (!window.confirm(
      `¿Crear obra para presupuesto #${budget.invoiceNumber || budget.idBudget}?\n\n` +
      `Cliente: ${budget.applicantName}\n` +
      `Total: $${parseFloat(budget.totalPrice).toFixed(2)}\n` +
      paymentLine +
      `\nLa obra quedará activa. Podrás cargar el comprobante cuando el cliente abone.`
    )) return;

    try {
      const response = await api.post(`/budget/${budget.idBudget}/approve-no-payment`);
      if (response.data.success) {
        alert(`✅ Obra creada exitosamente\n\nDirección: ${response.data.work.propertyAddress}\nInvoice #${response.data.budget.invoiceNumber}\n\nRecordá cargar el comprobante cuando el cliente pague.`);
        refreshBudgets();
      }
    } catch (error) {
      console.error('Error al crear obra sin pago:', error);
      alert(`❌ Error: ${error.response?.data?.error || error.message}`);
    }
  };

  // 🆕 FUNCIÓN: Copiar enlace de firma de DocuSign
  const handleCopySignatureLink = async (budget) => {
    try {
      // Verificar que el presupuesto tenga DocuSign configurado
      if (!budget.signatureMethod || budget.signatureMethod === 'signnow') {
        const migrate = window.confirm(
          `⚠️ Este presupuesto usa ${budget.signatureMethod || 'sistema antiguo'}\n\n` +
          `Para copiar enlaces de firma, necesitas migrar a DocuSign.\n\n` +
          `¿Deseas reenviar con sistema DocuSign nuevo?`
        );
        
        if (migrate) {
          handleResendWithNewSystem(budget);
        }
        return;
      }

      if (!budget.docusignEnvelopeId && !budget.signatureDocumentId) {
        alert(
          `⚠️ No hay envelope ID de DocuSign\n\n` +
          `Este presupuesto no tiene un documento enviado a DocuSign.\n\n` +
          `Por favor, usa "Resend with New System" para enviarlo.`
        );
        return;
      }
      
      // Mostrar indicador de carga
      console.log('⏳ Generando enlace de firma...');
      
      const response = await api.get(`/budget/${budget.idBudget}/signature-link`);
      
      if (response.data.success && response.data.signingUrl) {
        // Copiar al portapapeles
        await navigator.clipboard.writeText(response.data.signingUrl);
        
        alert(
          `✅ Enlace de firma copiado al portapapeles\n\n` +
          `Cliente: ${response.data.clientName}\n` +
          `Email: ${response.data.clientEmail}\n\n` +
          `♾️ Enlace estable: no expira en minutos. Se regenera solo\n` +
          `cada vez que el cliente lo abre, mientras el documento\n` +
          `siga pendiente de firma.\n\n` +
          `Envíalo al cliente por WhatsApp, SMS u otro medio.`
        );
      }
    } catch (error) {
      console.error('Error al copiar enlace de firma:', error);
      const errorMsg = error.response?.data?.error || error.message;
      const suggestion = error.response?.data?.suggestion || '';
      
      alert(
        `❌ Error al generar enlace de firma\n\n` +
        `${errorMsg}\n\n` +
        `${suggestion ? `💡 ${suggestion}` : ''}`
      );
    }
  };

  // 🆕 FUNCIÓN: Regenerar enlace de firma (cuando expira)
  const handleRegenerateSignatureLink = async (budget) => {
    // Verificar que sea DocuSign
    if (!budget.signatureMethod || budget.signatureMethod !== 'docusign') {
      const migrate = window.confirm(
        `⚠️ Este presupuesto NO usa DocuSign\n\n` +
        `Método actual: ${budget.signatureMethod || 'No definido'}\n\n` +
        `La regeneración de enlaces solo funciona con DocuSign.\n\n` +
        `¿Deseas reenviar con sistema DocuSign nuevo?`
      );
      
      if (migrate) {
        handleResendWithNewSystem(budget);
      }
      return;
    }

    if (!window.confirm(
      `¿Generar enlace de firma?\n\n` +
      `Cliente: ${budget.Permit?.applicantName || budget.applicantName}\n` +
      `Email: ${budget.Permit?.applicantEmail || budget.applicantEmail}\n\n` +
      `Se generará un enlace estable que no expira en minutos.`
    )) {
      return;
    }

    try {
      console.log('🔄 Regenerando enlace para budget:', budget.idBudget);
      
      const response = await api.post(`/budget/${budget.idBudget}/resend-signature-link`);
      
      if (response.data.error === false) {
        // Copiar al portapapeles
        await navigator.clipboard.writeText(response.data.data.signingUrl);
        
        alert(
          `✅ Enlace generado y copiado al portapapeles\n\n` +
          `Cliente: ${response.data.data.signerName}\n` +
          `Email: ${response.data.data.signerEmail}\n\n` +
          `♾️ Enlace estable: no expira en minutos.\n\n` +
          `Envíalo al cliente por WhatsApp, SMS u otro medio.`
        );
      }
    } catch (error) {
      console.error('Error al regenerar enlace:', error);
      
      // Manejar documento antiguo sin clientUserId
      if (error.response?.data?.code === 'TRADITIONAL_EMAIL_ENVELOPE') {
        const useNewSystem = window.confirm(
          `⚠️ Documento Antiguo Detectado\n\n` +
          `${error.response.data.message}\n\n` +
          `OPCIONES:\n\n` +
          `1️⃣ El cliente debe buscar el email original de DocuSign\n` +
          `   (El enlace NO EXPIRA)\n\n` +
          `2️⃣ Reenviar con sistema nuevo que permite regeneración\n\n` +
          `¿Deseas REENVIAR con el sistema nuevo? (Recomendado)\n` +
          `El cliente recibirá un nuevo email.`
        );
        
        if (useNewSystem) {
          handleResendWithNewSystem(budget);
        } else {
          alert(
            `📧 Instrucciones para el Cliente:\n\n` +
            `Por favor, busque en su bandeja de entrada (o spam) ` +
            `el email de DocuSign. El enlace en ese email es ` +
            `permanente y NO EXPIRA.\n\n` +
            `Si no lo encuentra, puede solicitar que se reenvíe ` +
            `con el sistema nuevo.`
          );
        }
      } else {
        alert(
          `❌ Error al regenerar enlace\n\n` +
          `${error.response?.data?.message || error.message}\n\n` +
          `${error.response?.data?.details || ''}`
        );
      }
    }
  };

  // 🆕 FUNCIÓN: Reenviar con sistema nuevo (para documentos antiguos)
  const handleResendWithNewSystem = async (budget) => {
    if (!window.confirm(
      `🔄 Reenviar Documento con Sistema Nuevo\n\n` +
      `Cliente: ${budget.Permit?.applicantName}\n` +
      `Email: ${budget.Permit?.applicantEmail}\n\n` +
      `Esto creará un NUEVO envelope en DocuSign con el sistema ` +
      `de firma embebida que soporta regeneración de enlaces.\n\n` +
      `El cliente recibirá un nuevo correo con el enlace.\n\n` +
      `¿Continuar?`
    )) {
      return;
    }

    try {
      console.log('📤 Reenviando con sistema nuevo para budget:', budget.idBudget);
      
      const response = await api.post(`/budget/${budget.idBudget}/resend-with-embedded-signing`);
      
      if (response.data.error === false) {
        alert(
          `✅ Documento Reenviado Exitosamente\n\n` +
          `Cliente: ${response.data.data.signerName}\n` +
          `Email: ${response.data.data.signerEmail}\n\n` +
          `📧 El cliente recibirá un correo con el enlace de firma.\n\n` +
          `🔄 Ahora el enlace se puede regenerar cuantas veces sea necesario.\n\n` +
          `Nuevo Envelope ID: ${response.data.data.envelopeId}`
        );
        
        // Refrescar la lista de budgets
        refreshBudgets();
      }
    } catch (error) {
      console.error('Error al reenviar con sistema nuevo:', error);
      alert(
        `❌ Error al reenviar documento\n\n` +
        `${error.response?.data?.message || error.message}\n\n` +
        `${error.response?.data?.details || ''}`
      );
    }
  };

  // 🆕 FUNCIÓN: Verificar soporte del envelope (debugging/info)
  const handleCheckEnvelopeSupport = async (budget) => {
    try {
      // Si no es DocuSign, mostrar info básica
      if (!budget.signatureMethod || budget.signatureMethod !== 'docusign') {
        alert(
          `📊 Información del Presupuesto\n\n` +
          `Budget ID: ${budget.idBudget}\n` +
          `Estado: ${budget.status}\n` +
          `Método de Firma: ${budget.signatureMethod || 'No definido'}\n\n` +
          `Cliente: ${budget.Permit?.applicantName || budget.applicantName}\n` +
          `Email: ${budget.Permit?.applicantEmail || budget.applicantEmail}\n\n` +
          `⚠️ Este presupuesto NO usa DocuSign.\n\n` +
          `Opciones disponibles:\n` +
          `• Si usa SignNow: El enlace del email original no expira\n` +
          `• Si no tiene método: Usa "Resend with New System" para enviar con DocuSign\n\n` +
          `💡 Recomendación: Migrar a DocuSign para mejor control`
        );
        return;
      }

      console.log('🔍 Verificando soporte para budget:', budget.idBudget);
      
      const response = await api.get(`/budget/${budget.idBudget}/check-envelope-support`);
      
      if (response.data.error === false) {
        const data = response.data.data;
        
        alert(
          `📊 Información del Envelope\n\n` +
          `Budget ID: ${data.budgetId}\n` +
          `Envelope ID: ${data.envelopeId}\n` +
          `Estado: ${data.status}\n\n` +
          `Firmante: ${data.signerName}\n` +
          `Email: ${data.signerEmail}\n` +
          `Estado Firma: ${data.signerStatus}\n\n` +
          `✅ Soporta Regeneración: ${data.supportsRegeneration ? 'SÍ' : 'NO'}\n` +
          `🔑 Tiene clientUserId: ${data.hasClientUserId ? 'SÍ' : 'NO'}\n\n` +
          `📅 Enviado: ${data.sentAt ? new Date(data.sentAt).toLocaleString() : 'N/A'}\n\n` +
          `${data.message}`
        );
      }
    } catch (error) {
      console.error('Error al verificar soporte:', error);
      alert(
        `❌ Error al verificar envelope\n\n` +
        `${error.response?.data?.message || error.message}`
      );
    }
  };

  const renderSignatureOptionsButton = (budget, isMobile = false) => {
    const hasSignatureDocument = Boolean(
      budget?.docusignEnvelopeId ||
      budget?.signatureDocumentId ||
      budget?.signNowDocumentId ||
      budget?.signatureMethod === 'docusign'
    );

    if (!hasSignatureDocument) return null;

    return (
      <div className="relative w-full signature-menu-wrapper">
        <button
          onClick={(event) => toggleSignatureMenu(event, budget.idBudget)}
          className={`inline-flex items-center justify-center rounded font-medium w-full shadow-sm bg-blue-500 text-white hover:bg-blue-600 ${
            isMobile ? 'px-3 py-2 text-sm gap-1' : 'px-2 py-1 text-[10px]'
          }`}
          title="Opciones de Firma Budget"
        >
          {isMobile ? (
            <>
              <span>📋</span>
              <span>Firma Budget</span>
              <span>▾</span>
            </>
          ) : (
            '📋 Firma Budget ▾'
          )}
        </button>

        {signatureMenuOpen === budget.idBudget && (
          <div className={getSignatureMenuPanelClass(isMobile)}>
            <button
              onClick={() => {
                handleCopySignatureLink(budget);
                setSignatureMenuOpen(null);
              }}
              className={`w-full text-left hover:bg-blue-50 flex items-center gap-1 ${
                isMobile ? 'px-4 py-2.5 text-sm' : 'px-3 py-2 text-[10px]'
              }`}
            >
              <span>📋</span>
              <span>Copy Link</span>
            </button>

            <button
              onClick={() => {
                handleRegenerateSignatureLink(budget);
                setSignatureMenuOpen(null);
              }}
              className={`w-full text-left hover:bg-green-50 flex items-center gap-1 border-t ${
                isMobile ? 'px-4 py-2.5 text-sm' : 'px-3 py-2 text-[10px]'
              }`}
            >
              <span>🔄</span>
              <span>Regenerate Link</span>
            </button>

            <button
              onClick={() => {
                handleResendWithNewSystem(budget);
                setSignatureMenuOpen(null);
              }}
              className={`w-full text-left hover:bg-purple-50 flex items-center gap-1 border-t ${
                isMobile ? 'px-4 py-2.5 text-sm' : 'px-3 py-2 text-[10px]'
              }`}
            >
              <span>📤</span>
              <span>Resend (New System)</span>
            </button>

            <button
              onClick={() => {
                handleCheckEnvelopeSupport(budget);
                setSignatureMenuOpen(null);
              }}
              className={`w-full text-left hover:bg-gray-50 flex items-center gap-1 border-t ${
                isMobile ? 'px-4 py-2.5 text-sm' : 'px-3 py-2 text-[10px]'
              }`}
            >
              <span>ℹ️</span>
              <span>Check Info</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderPPISignatureOptionsButton = (budget, isMobile = false) => {
    const permitId = getPermitIdForBudget(budget);
    const hasPPI = Boolean(budget?.Permit?.ppiGeneratedPath || budget?.Permit?.ppiCloudinaryUrl);
    const ppiStatus = budget?.Permit?.ppiSignatureStatus;
    const ppiMenuKey = `ppi-${budget.idBudget}`;

    if (!permitId || !hasPPI) return null;

    const isSigned = ppiStatus === 'signed' || ppiStatus === 'completed';
    const isSent = ppiStatus === 'sent';

    const buttonColorClass = !canCommunicate
      ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
      : isSigned
      ? 'bg-green-500 text-white hover:bg-green-600'
      : isSent
      ? 'bg-yellow-500 text-white hover:bg-yellow-600'
      : 'bg-blue-500 text-white hover:bg-blue-600';

    return (
      <div className="relative w-full signature-menu-wrapper">
        <button
          onClick={(event) => toggleSignatureMenu(event, ppiMenuKey)}
          disabled={!canCommunicate}
          className={`inline-flex items-center justify-center rounded font-medium w-full shadow-sm ${buttonColorClass} ${
            isMobile ? 'px-3 py-2 text-sm gap-1' : 'px-2 py-1 text-[10px]'
          }`}
          title={!canCommunicate ? 'View only - No edit permissions' : 'Opciones de Firma PPI'}
        >
          {isMobile ? (
            <>
              <span>{isSigned ? '✅' : isSent ? '⏳' : '📄'}</span>
              <span>Firma PPI</span>
              <span>▾</span>
            </>
          ) : (
            `${isSigned ? '✅' : isSent ? '⏳' : '📄'} Firma PPI ▾`
          )}
        </button>

        {signatureMenuOpen === ppiMenuKey && (
          <div className={getSignatureMenuPanelClass(isMobile)}>
            <button
              onClick={() => {
                handleResendPPI(budget);
                setSignatureMenuOpen(null);
              }}
              className={`w-full text-left hover:bg-blue-50 flex items-center gap-1 ${
                isMobile ? 'px-4 py-2.5 text-sm' : 'px-3 py-2 text-[10px]'
              }`}
            >
              <span>{isSigned || isSent ? '📤' : '📩'}</span>
              <span>{isSigned || isSent ? 'Resend PPI' : 'Send PPI'}</span>
            </button>

            <button
              onClick={() => {
                handleCopyPPISignLink(budget);
                setSignatureMenuOpen(null);
              }}
              className={`w-full text-left hover:bg-blue-50 flex items-center gap-1 border-t ${
                isMobile ? 'px-4 py-2.5 text-sm' : 'px-3 py-2 text-[10px]'
              }`}
            >
              <span>📋</span>
              <span>Copy Sign Link</span>
            </button>

            <button
              onClick={() => {
                handleViewPPIOriginal(permitId);
                setSignatureMenuOpen(null);
              }}
              className={`w-full text-left hover:bg-orange-50 flex items-center gap-1 border-t ${
                isMobile ? 'px-4 py-2.5 text-sm' : 'px-3 py-2 text-[10px]'
              }`}
            >
              <span>📄</span>
              <span>View PPI Original</span>
            </button>

            {(isSigned && budget?.Permit?.ppiSignedPdfUrl) && (
              <button
                onClick={() => {
                  handleViewPPISigned(permitId);
                  setSignatureMenuOpen(null);
                }}
                className={`w-full text-left hover:bg-green-50 flex items-center gap-1 border-t ${
                  isMobile ? 'px-4 py-2.5 text-sm' : 'px-3 py-2 text-[10px]'
                }`}
              >
                <span>✅</span>
                <span>View Signed PPI</span>
              </button>
            )}

            {(isSigned && budget?.Permit?.ppiSignedPdfUrl) && (
              <button
                onClick={() => {
                  handleDownloadPPISigned(permitId);
                  setSignatureMenuOpen(null);
                }}
                className={`w-full text-left hover:bg-emerald-50 flex items-center gap-1 border-t ${
                  isMobile ? 'px-4 py-2.5 text-sm' : 'px-3 py-2 text-[10px]'
                }`}
              >
                <span>⬇️</span>
                <span>Download Signed PPI</span>
              </button>
            )}

            {budget?.Permit?.ppiDocusignEnvelopeId && !isSigned && (
              <button
                onClick={() => {
                  handleCheckPPISignature(permitId);
                  setSignatureMenuOpen(null);
                }}
                className={`w-full text-left hover:bg-yellow-50 flex items-center gap-1 border-t ${
                  isMobile ? 'px-4 py-2.5 text-sm' : 'px-3 py-2 text-[10px]'
                }`}
              >
                <span>🔍</span>
                <span>Check Signature</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };
  
  // 🆕 FUNCIÓN: Convertir Draft a Invoice
  // --- FUNCIÓN PARA MOSTRAR PDF DE PERMISO/OPCIONAL EN MODAL ---
  const handleShowPermitPdfInModal = async (budget, pdfType) => {
    console.log('🔍 Opening PDF Modal:', { budgetId: budget.idBudget, pdfType });
    
    const loadingKey = `${budget.idBudget}-${pdfType}`;
    setIsLoadingPdfInModal(loadingKey);

    if (pdfUrlForModal) {
      console.log("Revocando URL de modal anterior:", pdfUrlForModal);
      URL.revokeObjectURL(pdfUrlForModal);
      setPdfUrlForModal("");
    }

    let endpoint = "";
    let title = "";

    if (pdfType === "pdfData") {
      endpoint = `/budget/${budget.idBudget}/permit-pdf`;
      title = `Permiso Principal - Presupuesto ${budget.idBudget}`;
    } else if (pdfType === "optionalDocs") {
      endpoint = `/budget/${budget.idBudget}/optional-docs`;
      title = `Documentos Opcionales - Presupuesto ${budget.idBudget}`;
    } else {
      alert("Tipo de PDF no soportado");
      setIsLoadingPdfInModal(null);
      return;
    }

    console.log('📡 Making API call to:', endpoint);

    try {
      const response = await api.get(endpoint, { responseType: "blob" });
      const objectUrl = URL.createObjectURL(
        new Blob([response.data], { type: "application/pdf" })
      );
      
      console.log('✅ PDF loaded successfully, setting modal state:', {
        objectUrl,
        title,
        modalWillOpen: true
      });
      
      setPdfUrlForModal(objectUrl);
      setPdfTitleForModal(title);
      setIsModalOpen(true);
      
      console.log('🎯 Modal state updated. Current states:', {
        isModalOpen: true,
        pdfUrlForModal: objectUrl,
        pdfTitleForModal: title
      });
     
    } catch (e) {
      console.error("Error obteniendo el PDF desde el backend:", e);
      
      // Mensaje específico para 404
      if (e.response && e.response.status === 404) {
        alert("Este presupuesto no tiene el archivo solicitado.");
      } else {
        alert("No se pudo cargar el archivo PDF.");
      }
      
      setPdfUrlForModal("");
    }
    setIsLoadingPdfInModal(null);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    if (pdfUrlForModal) {
      URL.revokeObjectURL(pdfUrlForModal);
    }
    setPdfUrlForModal("");
    setPdfTitleForModal("");
    setModalFileType('pdf');
    setModalDownloadName('');
    setModalDownloadUrl('');
  };

  // --- HANDLERS PARA EDITAR DATOS DE CLIENTE ---
  const handleEditClientData = (budgetId) => {
    setSelectedBudgetIdForClient(budgetId);
    setShowClientDataModal(true);
  };

  const handleClientDataUpdated = (updatedData) => {
    // Recargar la lista de presupuestos para mostrar los datos actualizados
    refreshBudgets(); // ✅ Refrescar con parámetros actuales
  };

  // 🔔 HANDLER PARA TOGGLE FOLLOW-UP
  const handleToggleFollowUp = async (budgetId, currentValue) => {
    try {
      const newValue = !currentValue;
      await dispatch(toggleBudgetFollowUp(budgetId, newValue));
      console.log(`✅ Follow-up ${newValue ? 'activado' : 'desactivado'} para presupuesto ${budgetId}`);
      // Refrescar la lista para mostrar el estado actualizado
      refreshBudgets();
    } catch (error) {
      console.error('❌ Error al actualizar follow-up:', error);
      alert('Error al actualizar el estado de seguimiento');
    }
  };

  // 🆕 HANDLER PARA EXPORTAR A EXCEL
  const handleExportToExcel = async () => {
    try {
      await dispatch(exportBudgetsToExcel({
        search: debouncedSearchTerm,
        status: statusFilter,
        month: monthFilter,
        year: yearFilter
      }));
      // El archivo se descarga automáticamente
    } catch (error) {
      console.error('Error al exportar a Excel:', error);
      alert('Error al exportar los budgets a Excel');
    }
  };

  useEffect(() => {
    return () => {
      if (pdfUrlForModal) {
        URL.revokeObjectURL(pdfUrlForModal);
      }
    };
  }, [pdfUrlForModal]);

  const getStatusColor = (budget) => {
    // ✅ Verificar si tiene firma manual completa (debe tratarse como "signed")
    const isManuallySigned = budget.signatureMethod === 'manual' && budget.manualSignedPdfPath;
    
    if (isManuallySigned || budget.status === "signed") {
      return "bg-green-200"; // Verde más intenso para firmado
    }
    
    switch (budget.status) {
      case "draft":
        return "bg-gray-100"; // 🆕 Gris claro para borrador
      case "created":
      case "pending":
        return "bg-white"; // Blanco para creado/pendiente
      case "pending_review":
        return "bg-blue-50"; // 🆕 Azul muy claro para en revisión
      case "client_approved":
        return "bg-green-50"; // 🆕 Verde muy claro para aprobado por cliente
      case "send":
        return "bg-blue-200"; // Amarillo claro para enviado
      case "sent_for_signature":
        return "bg-yellow-100"; // Azul claro para enviado a SignNow
      case "approved":
        return "bg-green-100"; // Verde claro para aprobado
      case "notResponded":
        return "bg-orange-100"; // Naranja para sin respuesta
      case "rejected":
        return "bg-red-100"; // Rojo claro para rechazado
      default:
        return "bg-gray-50"; // Gris muy claro por defecto
    }
  };

  return (
    <div className="w-full min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-2 sm:p-3 md:p-4 overflow-x-hidden">
      <div className="max-w-full mx-auto px-2 sm:px-3 md:px-4">
        <h1 className="text-xl md:text-2xl font-bold mb-4 md:mb-6 text-blue-900 flex items-center gap-2">
          <span className="inline-block bg-blue-100 text-blue-700 rounded-full px-2.5 py-0.5 text-base md:text-lg font-semibold">
            Monthly Budgets
          </span>
          <span className="text-sm md:text-base font-normal text-gray-400">
            Overview & Management
          </span>
        </h1>

        {/* Filter Section */}
        <div className="bg-white rounded-xl shadow-lg p-3 md:p-4 mb-4 md:mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
            {/* Search Input */}
            <div className="sm:col-span-2 lg:col-span-1">
              <label htmlFor="search" className="block text-xs md:text-sm font-medium text-gray-700 mb-1.5">
                Search
              </label>
              <div className="relative">
                <input
                  id="search"
                  type="text"
                  placeholder="Search by name, address, email, or contact/company..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full px-3 py-1.5 md:py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
                {/* Indicador de búsqueda activa */}
                {searchTerm && searchTerm !== debouncedSearchTerm && (
                  <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-blue-500 border-t-transparent"></div>
                  </div>
                )}
              </div>
            </div>

            {/* Status Filter */}
            <div>
              <label htmlFor="status" className="block text-xs md:text-sm font-medium text-gray-700 mb-1.5">
                Status
              </label>
              <select
                id="status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-1.5 md:py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="all">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="pending_review">Pending Review</option>
                <option value="client_approved">Client Approved</option>
                <option value="created">Created</option>
                <option value="send">Send</option>
                <option value="sent_for_signature">Sent for Signature</option>
                <option value="signed">Signed</option>
                <option value="approved">Approved</option>
                <option value="notResponded">Not Responded</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            {/* Month Filter */}
            <div>
              <label htmlFor="month" className="block text-xs md:text-sm font-medium text-gray-700 mb-1.5">
                Month
              </label>
              <select
                id="month"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="w-full px-3 py-1.5 md:py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="all">All Months</option>
                <option value="0">January</option>
                <option value="1">February</option>
                <option value="2">March</option>
                <option value="3">April</option>
                <option value="4">May</option>
                <option value="5">June</option>
                <option value="6">July</option>
                <option value="7">August</option>
                <option value="8">September</option>
                <option value="9">October</option>
                <option value="10">November</option>
                <option value="11">December</option>
              </select>
            </div>

            {/* Year Filter */}
            <div>
              <label htmlFor="year" className="block text-xs md:text-sm font-medium text-gray-700 mb-1.5">
                Year
              </label>
              <select
                id="year"
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="w-full px-3 py-1.5 md:py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="all">All Years</option>
                <option value="2024">2024</option>
                <option value="2025">2025</option>
                <option value="2026">2026</option>
              </select>
            </div>
          </div>

          {/* 🆕 BOTÓN EXPORTAR A EXCEL */}
          {canExportExcel && (
            <div className="mt-3 md:mt-4 flex justify-end">
              <button
                onClick={handleExportToExcel}
                title="Exporta los budgets según los filtros aplicados"
                className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-all duration-200 shadow-md hover:shadow-lg font-medium text-sm"
              >
                <ArrowDownTrayIcon className="h-4 w-4" />
                <span className="hidden sm:inline">Export to Excel</span>
                <span className="sm:hidden">Export</span>
              </button>
            </div>
          )}
        </div>

        {loading && <p className="text-blue-500">Loading Budgets...</p>}
        {error && <p className="text-red-500">Error: {error}</p>}
        {!loading && !error && (
          <>
            {/* Tabla optimizada para tablets/desktop */}
            <div className="hidden md:block overflow-x-auto shadow-2xl rounded-2xl mb-8">
              <table className="w-full table-auto border-collapse bg-white rounded-2xl overflow-hidden text-xs">
                <thead>
                  <tr className="bg-blue-50 text-[10px] text-blue-800 uppercase tracking-tight">
                    <th className="border border-gray-200 px-2 py-2 text-left whitespace-nowrap">
                      Applicant
                    </th>
                    <th className="border border-gray-200 px-2 py-2 text-left whitespace-nowrap">
                      Email
                    </th>
                    <th className="border border-gray-200 px-2 py-2 text-left whitespace-nowrap">
                      Contact
                    </th>
                    <th className="border border-gray-200 px-1.5 py-2 text-left whitespace-nowrap">
                      Date
                    </th>
                    <th className="border border-gray-200 px-1.5 py-2 text-left whitespace-nowrap">
                      End Date
                    </th>
                    <th className="border border-gray-200 px-2 py-2 text-right whitespace-nowrap">
                      Total Price
                    </th>
                    <th className="border border-gray-200 px-2 py-2 text-right whitespace-nowrap">
                      Pay
                    </th>
                    <th className="border border-gray-200 px-2 py-2 text-center whitespace-nowrap">
                      Status
                    </th>
                    <th className="border border-gray-200 px-2 py-2 text-left whitespace-nowrap">
                      Address
                    </th>
                    <th className="border border-gray-200 px-2 py-2 text-left whitespace-nowrap">
                      Notes
                    </th>
                    <th className="border border-gray-200 px-2 py-2 text-center whitespace-nowrap">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {budgets &&
                    budgets.map((budget) => {
                      const permitId = budget.Permit?.idPermit;
                      // ✅ Verificar URL de Cloudinary primero, luego flag legacy
                      const hasPermitPdfData = !!(
                        budget.Permit && 
                        (budget.Permit.permitPdfUrl || budget.Permit.hasPermitPdfData)
                      );
                      const hasPermitOptionalDocs = !!(
                        budget.Permit && 
                        (budget.Permit.optionalDocsUrl || budget.Permit.hasOptionalDocs)
                      );
                      const hasBudgetPdfItself = !!budget.pdfPath;
                      
                      // Variables for legacy budget detection
                      const isLegacyBudget = budget.isLegacy === true;
                      const hasLegacyBudgetPdf = isLegacyBudget && !!budget.hasLegacySignedPdf;

                      let permitExpirationAlertIcon = null;
                      const permitExpStatus =
                        budget.Permit?.expirationStatus ||
                        budget.permitExpirationStatus;
                      const permitExpMessage =
                        budget.Permit?.expirationMessage ||
                        budget.permitExpirationMessage;

                      if (
                        permitExpStatus === "expired" ||
                        permitExpStatus === "soon_to_expire"
                      ) {
                        const isError = permitExpStatus === "expired";
                        const alertColorClass = isError
                          ? "text-red-500"
                          : "text-yellow-500";
                        const pingColorClass = isError
                          ? "bg-red-400"
                          : "bg-yellow-400";
                        const alertMessage =
                          permitExpMessage ||
                          (isError
                            ? "Permiso Vencido"
                            : "Permiso Próximo a Vencer");

                        permitExpirationAlertIcon = (
                          <span
                            title={alertMessage}
                            className="relative ml-2 cursor-help inline-flex items-center justify-center h-5 w-5" // Explicit size for table icon container
                          >
                            <span
                              className={`absolute inline-flex h-full w-full rounded-full ${pingColorClass} opacity-75 animate-ping`}
                            ></span>
                            <ExclamationTriangleIcon
                              className={`relative z-10 inline-flex h-5 w-5 ${alertColorClass}`}
                            />{" "}
                            {/* z-10 and explicit size */}
                          </span>
                        );
                      }

                      // 🆕 Determinar si es Draft o Invoice
                      const isDraft = !budget.invoiceNumber;
                      const displayNumber = isDraft 
                        ? `BUDGET #${budget.idBudget}`
                        : `INVOICE #${budget.invoiceNumber}`;

                      return (
                        <tr
                          key={budget.idBudget}
                          className={`hover:bg-gray-100 transition-colors ${getStatusColor(
                            budget
                          )}`}
                        >
                          <td className="border border-gray-300 px-2 py-1.5 text-[11px]">
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-1">
                                <span className="font-medium truncate max-w-[120px]">{budget.applicantName}</span>
                                {permitExpirationAlertIcon}
                              </div>
                              <div className="flex items-center gap-1">
                                {/* Badge: Draft o Invoice */}
                                {isDraft ? (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-gray-200 text-gray-700">
                                    <DocumentCheckIcon className="h-2.5 w-2.5" />
                                    {displayNumber}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-green-200 text-green-800">
                                    <DocumentCheckIcon className="h-2.5 w-2.5" />
                                    {displayNumber}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="border border-gray-300 px-2 py-1.5 text-[11px]">
                            <span className="truncate block max-w-[150px]" title={budget.Permit?.applicantEmail || budget.applicantEmail || "N/A"}>
                              {budget.Permit?.applicantEmail || budget.applicantEmail || "N/A"}
                            </span>
                          </td>
                          <td className="border border-gray-300 px-2 py-1.5 text-[11px]">
                            <span className="truncate block max-w-[120px]" title={budget.contactCompany || "N/A"}>
                              {budget.contactCompany || "N/A"}
                            </span>
                          </td>
                          <td className="border border-gray-300 px-1.5 py-1.5 text-[11px] whitespace-nowrap">
                            {formatDate(budget.date)}
                          </td>
                          <td className="border border-gray-300 px-1.5 py-1.5 text-[11px] whitespace-nowrap">
                            {budget.expirationDate
                              ? formatDate(budget.expirationDate)
                              : "N/A"}
                          </td>
                          <td className="border border-gray-300 px-2 py-1.5 text-[11px] text-right whitespace-nowrap">
                            ${budget.totalPrice}
                          </td>
                          <td className="border border-gray-300 px-2 py-1.5 text-[11px] text-right whitespace-nowrap">
                            ${budget.initialPayment}
                          </td>
                          <td className="border border-gray-300 px-1.5 py-1.5 text-[10px] text-center">
                            <span className="px-1 py-0.5 rounded-full bg-opacity-20 whitespace-nowrap text-[9px]">
                              {budget.status}
                            </span>
                          </td>
                          <td className="border border-gray-300 px-2 py-1.5 text-[11px] max-w-[150px]">
                            <span 
                              className="truncate block" 
                              title={budget.propertyAddress || "N/A"}
                            >
                              {budget.propertyAddress || "N/A"}
                            </span>
                          </td>
                          <td className="border border-gray-300 px-2 py-1.5 text-[11px] align-top max-w-[120px]">
                            {editingBudgetId === budget.idBudget ? (
                              <div className="flex flex-col">
                                <textarea
                                  value={currentNote}
                                  onChange={handleNoteChange}
                                  className="w-full p-1 border rounded text-[10px] resize-y min-h-[40px]"
                                  rows={2}
                                  disabled={isSavingNote}
                                />
                                <div className="flex justify-end space-x-1 mt-0.5">
                                  <button
                                    onClick={handleSaveNote}
                                    disabled={isSavingNote}
                                    className="p-0.5 bg-green-500 text-white rounded hover:bg-green-600 disabled:opacity-50"
                                    title="Save Notes"
                                  >
                                    {isSavingNote ? (
                                      <svg className="animate-spin h-3 w-3 text-white"></svg>
                                    ) : (
                                      <CheckIcon className="h-3 w-3" />
                                    )}
                                  </button>
                                  <button
                                    onClick={handleCancelEditNote}
                                    disabled={isSavingNote}
                                    className="p-0.5 bg-red-500 text-white rounded hover:bg-red-600 disabled:opacity-50"
                                    title="Cancel Edit"
                                  >
                                    <XMarkIcon className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex justify-between items-start gap-1">
                                <div className="relative group flex-1">
                                  <span className="text-[10px] break-words line-clamp-2 cursor-help">
                                    {budget.generalNotes || (
                                      <span className="text-gray-400 italic">
                                        No notes
                                      </span>
                                    )}
                                  </span>
                                  {/* Tooltip bonito con el texto completo */}
                                  {budget.generalNotes && (
                                    <div className="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute z-50 bottom-full left-0 mb-2 w-64 max-w-sm">
                                      <div className="bg-gray-900 text-white text-xs rounded-lg py-2 px-3 shadow-xl">
                                        <div className="whitespace-pre-wrap break-words max-h-64 overflow-y-auto">
                                          {budget.generalNotes}
                                        </div>
                                        {/* Flecha del tooltip */}
                                        <div className="absolute top-full left-4 -mt-1">
                                          <div className="border-4 border-transparent border-t-gray-900"></div>
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                                <button
                                  onClick={() => setBudgetForNotes(budget)}
                                  className="p-0.5 flex-shrink-0 text-purple-600 hover:text-purple-800"
                                  title="Notas de seguimiento: ver la última y dejar una nueva"
                                >
                                  <NotesAlertBadge budgetId={budget.idBudget} alertData={budgetAlerts[budget.idBudget]} className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleEditNoteClick(budget)}
                                  disabled={!canCommunicate}
                                  className={`p-0.5 flex-shrink-0 ${
                                    !canCommunicate 
                                      ? 'text-gray-400 cursor-not-allowed' 
                                      : 'text-blue-600 hover:text-blue-800'
                                  }`}
                                  title={!canCommunicate ? "View only - No edit permissions" : "Edit Notes"}
                                >
                                  <PencilIcon className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </td>
                          {/* --- FIN CELDA DE NOTAS --- */}
                          <td className="border border-gray-300 px-1.5 py-1.5">
                            <div className="flex flex-row items-center justify-center gap-1">
                              {canOpenEdit(budget) && (
                                <button
                                  onClick={() => handleEditBudget(budget)}
                                  className="p-1 rounded text-blue-600 hover:text-blue-900 hover:bg-blue-50"
                                  title="Editar budget"
                                >
                                  <PencilIcon className="h-4 w-4" />
                                </button>
                              )}
                              {/* ESTADO: DRAFT - Solo enviar para revisión del cliente */}
                              {budget.status === "draft" && (
                                <div className="flex flex-col gap-0.5 w-full">
                                  <button
                                    onClick={() => handleSendForReview(budget)}
                                    disabled={isReadOnly}
                                    className={`inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm ${
                                      isReadOnly 
                                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                        : 'bg-blue-500 text-white hover:bg-blue-600'
                                    }`}
                                    title={isReadOnly ? "View only - No edit permissions" : "Send for Client Review"}
                                  >
                                    📧 Send
                                  </button>
                                </div>
                              )}
                              
                              {/* ESTADO: CREATED (Invoice convertido después de aprobación) */}
                              {((budget.status === "created" || budget.status === "client_approved") && !isDraft) && (
                                <div className="flex flex-col gap-0.5 w-full">
                                  <p className="text-green-700 text-[10px] font-semibold bg-green-100 px-1.5 py-0.5 rounded text-center">
                                    ✅ Ready
                                  </p>
                                  
                                  {/* 🆕 BOTÓN: Copiar enlace de firma de DocuSign si existe y no está firmado */}
                                  {budget.docusignEnvelopeId && !['signed', 'approved'].includes(budget.status) && (
                                    <button
                                      onClick={() => handleCopySignatureLink(budget)}
                                      className="inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm bg-blue-500 text-white hover:bg-blue-600"
                                      title="Copy DocuSign signature link to send via WhatsApp/SMS"
                                    >
                                      📋 Copy Link
                                    </button>
                                  )}
                                  
                                  <button
                                    onClick={() => handleSendToSignNow(budget)}
                                    disabled={isReadOnly}
                                    className={`inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm ${
                                      isReadOnly
                                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                        : 'bg-purple-500 text-white hover:bg-purple-600'
                                    }`}
                                    title={isReadOnly ? "View only - No edit permissions" : "Send to SignNow for Signature & Payment"}
                                  >
                                    📝 Sign
                                  </button>

                                  {(userRole === 'owner' || userRole === 'admin') && !budget.paymentInvoice && (budget.deferredPayment || parseFloat(budget.initialPaymentPercentage) === 0) && (
                                    <button
                                      onClick={() => handleApproveNoPayment(budget)}
                                      className="inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm bg-teal-600 text-white hover:bg-teal-700 mt-0.5"
                                      title="Crear obra — el comprobante se carga después si hay pago diferido"
                                    >
                                      {budget.deferredPayment && parseFloat(budget.initialPaymentPercentage) > 0
                                        ? `🏗️ Crear Obra (${parseFloat(budget.initialPaymentPercentage)}% diferido)`
                                        : '🏗️ Crear Obra'}
                                    </button>
                                  )}

                                  {renderPPISignatureOptionsButton(budget)}
                                </div>
                              )}

                              {/* 🆕 ESTADO: PENDING_REVIEW - Esperando aprobación del cliente */}
                              {budget.status === "pending_review" && (
                                <div className="flex flex-col gap-0.5 w-full">
                                  <p className="text-blue-700 text-[10px] font-semibold bg-blue-100 px-1.5 py-0.5 rounded text-center">
                                    📧 Review
                                  </p>
                                  <button
                                    onClick={() => handleResendBudget(budget)}
                                    disabled={!canCommunicate}
                                    className={`inline-flex items-center justify-center px-2 py-1 rounded text-[10px] ${
                                      !canCommunicate 
                                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                        : 'bg-orange-500 text-white hover:bg-orange-600'
                                    }`}
                                    title={!canCommunicate ? "View only - No edit permissions" : "Resend updated budget to client"}
                                  >
                                    🔄 Resend
                                  </button>
                                  
                                  {/* 🆕 BOTÓN: Aprobación Manual (Owner Bypass) */}
                                  {(userRole === 'owner' || userRole === 'admin') && (
                                    <button
                                      onClick={() => handleManualApprove(budget)}
                                      className="inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm bg-green-500 text-white hover:bg-green-600"
                                      title="Approve manually without waiting for client response"
                                    >
                                      ✅ Approve
                                    </button>
                                  )}
                                </div>
                              )}
                              
                              {/* 🆕 ESTADO: CLIENT_APPROVED - Cliente aprobó, ya convertido a Invoice automáticamente */}
                              {budget.status === "client_approved" && (
                                <div className="flex flex-col gap-0.5 w-full">
                                  <p className="text-green-700 text-[10px] font-semibold bg-green-100 px-1.5 py-0.5 rounded text-center">
                                    ✅ OK
                                  </p>

                                  <button
                                    onClick={() => handleSendToSignNow(budget)}
                                    disabled={isReadOnly}
                                    className={`inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm ${
                                      isReadOnly
                                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                        : 'bg-purple-500 text-white hover:bg-purple-600'
                                    }`}
                                    title={isReadOnly ? "View only - No edit permissions" : "Send to SignNow for Signature & Payment"}
                                  >
                                    📝 Sign
                                  </button>

                                  {(userRole === 'owner' || userRole === 'admin') && !budget.paymentInvoice && (budget.deferredPayment || parseFloat(budget.initialPaymentPercentage) === 0) && (
                                    <button
                                      onClick={() => handleApproveNoPayment(budget)}
                                      className="inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm bg-teal-600 text-white hover:bg-teal-700"
                                      title="Crear obra — el comprobante se carga después si hay pago diferido"
                                    >
                                      {budget.deferredPayment && parseFloat(budget.initialPaymentPercentage) > 0
                                        ? `🏗️ Crear Obra (${parseFloat(budget.initialPaymentPercentage)}% diferido)`
                                        : '🏗️ Crear Obra'}
                                    </button>
                                  )}
                                </div>
                              )}
                              
                              {/* ESTADO: SEND - Estado + botón reject + resend */}
                              {budget.status === "send" && (
                                <div className="flex flex-col gap-0.5 w-full">
                                  <p className="text-yellow-700 text-[10px] font-semibold bg-yellow-100 px-1.5 py-0.5 rounded text-center">
                                    📤 Sent
                                  </p>
                                  
                                  {/* 🆕 BOTÓN: Aprobación Manual (Owner Bypass) también para "send" */}
                                  {(userRole === 'owner' || userRole === 'admin') && (
                                    <button
                                      onClick={() => handleManualApprove(budget)}
                                      className="inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm bg-green-500 text-white hover:bg-green-600 mb-0.5"
                                      title="Approve manually without waiting for client response"
                                    >
                                      ✅ Approve
                                    </button>
                                  )}
                                  
                                  {/* 🆕 OPCIONES DE FIRMA - Menú desplegable (SIEMPRE en estado send) */}
                                  {!['signed', 'approved'].includes(budget.status) && (
                                    <div className="relative w-full signature-menu-wrapper mb-0.5">
                                      <button
                                        onClick={(event) => toggleSignatureMenu(event, budget.idBudget)}
                                        className="inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm bg-blue-500 text-white hover:bg-blue-600"
                                        title="Opciones de Firma Budget"
                                      >
                                        📋 Firma Budget ▾
                                      </button>
                                      
                                      {/* Menú desplegable */}
                                      {signatureMenuOpen === budget.idBudget && (
                                        <div className={getSignatureMenuPanelClass(false)}>
                                          <button
                                            onClick={() => {
                                              handleCopySignatureLink(budget);
                                              setSignatureMenuOpen(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-[10px] hover:bg-blue-50 flex items-center gap-1"
                                          >
                                            <span>📋</span>
                                            <span>Copy Link</span>
                                          </button>
                                          
                                          <button
                                            onClick={() => {
                                              handleRegenerateSignatureLink(budget);
                                              setSignatureMenuOpen(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-[10px] hover:bg-green-50 flex items-center gap-1 border-t"
                                          >
                                            <span>🔄</span>
                                            <span>Regenerate Link</span>
                                          </button>
                                          
                                          <button
                                            onClick={() => {
                                              handleResendWithNewSystem(budget);
                                              setSignatureMenuOpen(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-[10px] hover:bg-purple-50 flex items-center gap-1 border-t"
                                          >
                                            <span>📤</span>
                                            <span>Resend (New System)</span>
                                          </button>
                                          
                                          <button
                                            onClick={() => {
                                              handleCheckEnvelopeSupport(budget);
                                              setSignatureMenuOpen(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-[10px] hover:bg-gray-50 flex items-center gap-1 border-t"
                                          >
                                            <span>ℹ️</span>
                                            <span>Check Info</span>
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                  
                                  <div className="flex gap-0.5">
                                    <button
                                      onClick={() => handleResendBudget(budget)}
                                      disabled={!canCommunicate}
                                      className={`inline-flex items-center justify-center px-1.5 py-1 rounded text-[9px] font-medium flex-1 shadow-sm ${
                                        !canCommunicate 
                                          ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                          : 'bg-orange-500 text-white hover:bg-orange-600'
                                      }`}
                                      title={!canCommunicate ? "View only - No edit permissions" : "Resend updated budget"}
                                    >
                                      🔄
                                    </button>
                                    <button
                                      onClick={() =>
                                        handleUpdateStatus(
                                          budget.idBudget,
                                          "rejected",
                                          budget
                                        )
                                      }
                                      disabled={isReadOnly}
                                      className={`inline-flex items-center justify-center px-1.5 py-1 rounded text-[9px] font-medium flex-1 shadow-sm ${
                                        isReadOnly 
                                          ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                          : 'bg-red-500 text-white hover:bg-red-600'
                                      }`}
                                      title={isReadOnly ? "View only - No edit permissions" : "Reject Budget"}
                                    >
                                      ✗
                                    </button>
                                  </div>
                                </div>
                              )}
                              {/* ESTADO: SENT_FOR_SIGNATURE - Estado + botón reject horizontalmente */}
                              {budget.status === "sent_for_signature" && (
                                <div className="flex flex-col gap-0.5 w-full">
                                  <p className="text-blue-700 text-[10px] font-semibold bg-blue-100 px-1.5 py-0.5 rounded text-center">
                                    ✍️ Signing
                                  </p>

                                  {renderPPISignatureOptionsButton(budget)}
                                  
                                  {/* 🆕 OPCIONES DE FIRMA - Menú desplegable (SIEMPRE en sent_for_signature) */}
                                  {!['signed', 'approved'].includes(budget.status) && (
                                    <div className="relative w-full signature-menu-wrapper">
                                      <button
                                        onClick={(event) => toggleSignatureMenu(event, budget.idBudget)}
                                        className="inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm bg-blue-500 text-white hover:bg-blue-600"
                                        title="Opciones de Firma Budget"
                                      >
                                        📋 Firma Budget ▾
                                      </button>
                                      
                                      {/* Menú desplegable */}
                                      {signatureMenuOpen === budget.idBudget && (
                                        <div className={getSignatureMenuPanelClass(false)}>
                                          <button
                                            onClick={() => {
                                              handleCopySignatureLink(budget);
                                              setSignatureMenuOpen(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-[10px] hover:bg-blue-50 flex items-center gap-1"
                                          >
                                            <span>📋</span>
                                            <span>Copy Link</span>
                                          </button>
                                          
                                          <button
                                            onClick={() => {
                                              handleRegenerateSignatureLink(budget);
                                              setSignatureMenuOpen(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-[10px] hover:bg-green-50 flex items-center gap-1 border-t"
                                          >
                                            <span>🔄</span>
                                            <span>Regenerate Link</span>
                                          </button>
                                          
                                          <button
                                            onClick={() => {
                                              handleResendWithNewSystem(budget);
                                              setSignatureMenuOpen(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-[10px] hover:bg-purple-50 flex items-center gap-1 border-t"
                                          >
                                            <span>📤</span>
                                            <span>Resend (New System)</span>
                                          </button>
                                          
                                          <button
                                            onClick={() => {
                                              handleCheckEnvelopeSupport(budget);
                                              setSignatureMenuOpen(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-[10px] hover:bg-gray-50 flex items-center gap-1 border-t"
                                          >
                                            <span>ℹ️</span>
                                            <span>Check Info</span>
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                  
                                  <button
                                    onClick={() =>
                                      handleUpdateStatus(
                                        budget.idBudget,
                                        "rejected",
                                        budget
                                      )
                                    }
                                    disabled={isReadOnly}
                                    className={`inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm ${
                                      isReadOnly 
                                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                        : 'bg-red-500 text-white hover:bg-red-600'
                                    }`}
                                    title={isReadOnly ? "View only - No edit permissions" : "Reject Budget"}
                                  >
                                    ✗ Reject
                                  </button>
                                  {(userRole === 'owner' || userRole === 'admin') && !budget.paymentInvoice && (budget.deferredPayment || parseFloat(budget.initialPaymentPercentage) === 0) && (
                                    <button
                                      onClick={() => handleApproveNoPayment(budget)}
                                      className="inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm bg-teal-600 text-white hover:bg-teal-700 mt-0.5"
                                      title="Crear obra — el comprobante se carga después si hay pago diferido"
                                    >
                                      {budget.deferredPayment && parseFloat(budget.initialPaymentPercentage) > 0
                                        ? `🏗️ Crear Obra (${parseFloat(budget.initialPaymentPercentage)}% diferido)`
                                        : '🏗️ Crear Obra'}
                                    </button>
                                  )}
                                </div>
                              )}
                              {/* ESTADO: APPROVED */}
                              {budget.status === "approved" && (
                                <div className="flex flex-col gap-0.5 w-full">
                                  <p className="text-green-700 text-[10px] font-semibold bg-green-100 px-1.5 py-1 rounded text-center whitespace-nowrap">
                                    ✓ Approved
                                  </p>

                                  {!budget.paymentInvoice && budget.deferredPayment && parseFloat(budget.initialPaymentPercentage) > 0 && (
                                    <p className="text-[10px] font-bold bg-amber-100 text-amber-700 px-1.5 py-1 rounded text-center whitespace-nowrap">
                                      {`⏳ Cobro diferido ${parseFloat(budget.initialPaymentPercentage)}%`}
                                    </p>
                                  )}

                                  {(userRole === 'owner' || userRole === 'admin') && !budget.paymentInvoice && (budget.deferredPayment || parseFloat(budget.initialPaymentPercentage) === 0) && (
                                    <button
                                      onClick={() => handleApproveNoPayment(budget)}
                                      className="inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm bg-teal-600 text-white hover:bg-teal-700 mt-0.5"
                                      title="Crear obra — el comprobante se carga después si hay pago diferido"
                                    >
                                      {budget.deferredPayment && parseFloat(budget.initialPaymentPercentage) > 0
                                        ? `🏗️ Crear Obra (${parseFloat(budget.initialPaymentPercentage)}% diferido)`
                                        : '🏗️ Crear Obra'}
                                    </button>
                                  )}

                                  {/* 🆕 Opciones de firma visibles también en approved */}
                                  {(budget.docusignEnvelopeId || budget.signatureDocumentId || budget.signNowDocumentId) && (
                                    renderSignatureOptionsButton(budget)
                                  )}

                                  {renderPPISignatureOptionsButton(budget)}
                                </div>
                              )}
                              {/* ESTADO: SIGNED (incluye firma manual) */}
                              {(budget.status === "signed" || (budget.signatureMethod === 'manual' && budget.manualSignedPdfPath)) && budget.status !== 'approved' && (
                                <div className="flex flex-col gap-0.5 w-full">
                                  <p className="text-green-800 text-[10px] font-semibold bg-green-200 px-1.5 py-1 rounded text-center whitespace-nowrap">
                                    ✓ Signed
                                  </p>
                                  {renderPPISignatureOptionsButton(budget)}
                                  {(userRole === 'owner' || userRole === 'admin') && !budget.paymentInvoice && (budget.deferredPayment || parseFloat(budget.initialPaymentPercentage) === 0) && (
                                    <button
                                      onClick={() => handleApproveNoPayment(budget)}
                                      className="inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm bg-teal-600 text-white hover:bg-teal-700 mt-0.5"
                                      title="Crear obra — el comprobante se carga después si hay pago diferido"
                                    >
                                      {budget.deferredPayment && parseFloat(budget.initialPaymentPercentage) > 0
                                        ? `🏗️ Crear Obra (${parseFloat(budget.initialPaymentPercentage)}% diferido)`
                                        : '🏗️ Crear Obra'}
                                    </button>
                                  )}
                                  {(userRole === 'owner' || userRole === 'admin') && !isReadOnly && (
                                    <button
                                      onClick={() => handleResendBudget(budget)}
                                      className="inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm bg-blue-500 text-white hover:bg-blue-600 mt-0.5"
                                      title="Reenviar presupuesto actualizado al cliente"
                                    >
                                      🔄 Re-send
                                    </button>
                                  )}
                                </div>
                              )}
                              {/* ESTADO: REJECTED - Puede reenviarse para revisión */}
                              {budget.status === "rejected" && (
                                <div className="flex flex-col gap-0.5 w-full">
                                  <p className="text-red-700 text-[10px] font-semibold bg-red-100 px-1.5 py-0.5 rounded text-center">
                                    ✗ Rejected
                                  </p>
                                  <button
                                    onClick={() => handleResendBudget(budget)}
                                    disabled={!canCommunicate}
                                    className={`inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm ${
                                      !canCommunicate 
                                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                        : 'bg-blue-500 text-white hover:bg-blue-600'
                                    }`}
                                    title={!canCommunicate ? "View only - No edit permissions" : "Resend updated budget for client review"}
                                  >
                                    🔄 Resend
                                  </button>
                                </div>
                              )}
                              {/* ESTADO: NOT RESPONDED - Estado + botón reject horizontalmente */}
                              {budget.status === "notResponded" && (
                                <div className="flex flex-col gap-0.5 w-full">
                                  <p className="text-orange-700 text-[10px] font-semibold bg-orange-100 px-1.5 py-0.5 rounded text-center">
                                    ⏳ Waiting
                                  </p>
                                  
                                  {/* 🆕 BOTÓN: Aprobación Manual (Owner Bypass) también para "notResponded" */}
                                  {(userRole === 'owner' || userRole === 'admin') && (
                                    <button
                                      onClick={() => handleManualApprove(budget)}
                                      className="inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm bg-green-500 text-white hover:bg-green-600 mb-0.5"
                                      title="Approve manually without waiting for client response"
                                    >
                                      ✅ Approve
                                    </button>
                                  )}
                                  
                                  {/* 🆕 BOTÓN: Copiar enlace de firma de DocuSign si existe y no está firmado */}
                                  {budget.docusignEnvelopeId && !['signed', 'approved'].includes(budget.status) && (
                                    renderSignatureOptionsButton(budget)
                                  )}
                                  
                                  <button
                                    onClick={() =>
                                      handleUpdateStatus(
                                        budget.idBudget,
                                        "rejected",
                                        budget
                                      )
                                    }
                                    disabled={isReadOnly}
                                    className={`inline-flex items-center justify-center px-2 py-1 rounded text-[10px] font-medium w-full shadow-sm ${
                                      isReadOnly 
                                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                        : 'bg-red-500 text-white hover:bg-red-600'
                                    }`}
                                    title={isReadOnly ? "View only - No edit permissions" : "Reject Budget"}
                                  >
                                    ✗ Reject
                                  </button>
                                </div>
                              )}
                              {/* Separador visual si hay PDFs */}
                              {hasBudgetPdfItself && (
                                <div className="border-l border-gray-300 h-6 mx-0.5"></div>
                              )}
                              {/* Botones PDF horizontalmente */}
                              {hasBudgetPdfItself && (
                                <>
                                  <button
                                    onClick={() =>
                                      handleViewPdf(budget.idBudget)
                                    }
                                    disabled={viewingPdfId === budget.idBudget}
                                    className="inline-flex items-center justify-center bg-teal-600 text-white p-1 rounded hover:bg-teal-700 disabled:opacity-50 shadow-sm"
                                    title="View Budget PDF"
                                  >
                                    {viewingPdfId === budget.idBudget ? (
                                      <svg
                                        className="animate-spin h-3 w-3"
                                        viewBox="0 0 24 24"
                                      >
                                        <circle
                                          className="opacity-25"
                                          cx="12"
                                          cy="12"
                                          r="10"
                                          stroke="currentColor"
                                          strokeWidth="4"
                                        ></circle>
                                        <path
                                          className="opacity-75"
                                          fill="currentColor"
                                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                        ></path>
                                      </svg>
                                    ) : (
                                      <EyeIcon className="h-3 w-3" />
                                    )}
                                  </button>

                                  <button
                                    onClick={() =>
                                      handleDownloadPdf(
                                        budget.idBudget,
                                        `budget_${budget.idBudget}.pdf`
                                      )
                                    }
                                    disabled={
                                      downloadingPdfId === budget.idBudget
                                    }
                                    className="inline-flex items-center justify-center bg-blue-600 text-white p-1 rounded hover:bg-blue-700 disabled:opacity-50 shadow-sm"
                                    title="Download Budget PDF"
                                  >
                                    {downloadingPdfId === budget.idBudget ? (
                                      <svg
                                        className="animate-spin h-3 w-3"
                                        viewBox="0 0 24 24"
                                      >
                                        <circle
                                          className="opacity-25"
                                          cx="12"
                                          cy="12"
                                          r="10"
                                          stroke="currentColor"
                                          strokeWidth="4"
                                        ></circle>
                                        <path
                                          className="opacity-75"
                                          fill="currentColor"
                                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                        ></path>
                                      </svg>
                                    ) : (
                                      <DocumentArrowDownIcon className="h-3 w-3" />
                                    )}
                                  </button>

                                  {['client_approved', 'sent_for_signature', 'signed', 'approved'].includes(budget.status) && (budget.paymentInvoice || true) && (
                                  <button
                                    onClick={() => handleViewPaymentReceipt(budget)}
                                    disabled={viewingStripeReceiptId === budget.idBudget}
                                    className="inline-flex items-center justify-center bg-cyan-600 text-white p-1 rounded hover:bg-cyan-700 disabled:opacity-50 shadow-sm"
                                    title={budget.paymentInvoice ? 'Ver comprobante de pago' : 'Ver recibo de pago Stripe'}
                                  >
                                    {viewingStripeReceiptId === budget.idBudget ? (
                                      <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                      </svg>
                                    ) : (
                                      <span className="text-[10px]">💳</span>
                                    )}
                                  </button>
                                  )}
                                </>
                              )}
                              {/* Botones de PDF de permisos horizontalmente */}
                              {permitId && hasPermitPdfData && (
                                <button
                                  onClick={() =>
                                    handleShowPermitPdfInModal(
                                      budget,
                                      "pdfData"
                                    )
                                  }
                                  disabled={
                                    isLoadingPdfInModal ===
                                    `${budget.idBudget}-pdfData`
                                  }
                                  className="inline-flex items-center justify-center bg-indigo-600 text-white p-1 rounded hover:bg-indigo-700 disabled:opacity-50 shadow-sm"
                                  title="View Permit PDF"
                                >
                                  {isLoadingPdfInModal ===
                                  `${budget.idBudget}-pdfData` ? (
                                    <svg
                                      className="animate-spin h-3 w-3"
                                      viewBox="0 0 24 24"
                                    >
                                      <circle
                                        className="opacity-25"
                                        cx="12"
                                        cy="12"
                                        r="10"
                                        stroke="currentColor"
                                        strokeWidth="4"
                                      ></circle>
                                      <path
                                        className="opacity-75"
                                        fill="currentColor"
                                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                      ></path>
                                    </svg>
                                  ) : (
                                    <PaperClipIcon className="h-3 w-3" />
                                  )}
                                </button>
                              )}
                              {permitId && hasPermitOptionalDocs && (
                                <button
                                  onClick={() =>
                                    handleShowPermitPdfInModal(
                                      budget,
                                      "optionalDocs"
                                    )
                                  }
                                  disabled={
                                    isLoadingPdfInModal ===
                                    `${budget.idBudget}-optionalDocs`
                                  }
                                  className="inline-flex items-center justify-center bg-purple-600 text-white p-1 rounded hover:bg-purple-700 disabled:opacity-50 shadow-sm"
                                  title="View Optional Docs"
                                >
                                  {isLoadingPdfInModal ===
                                  `${budget.idBudget}-optionalDocs` ? (
                                    <svg
                                      className="animate-spin h-3 w-3"
                                      viewBox="0 0 24 24"
                                    >
                                      <circle
                                        className="opacity-25"
                                        cx="12"
                                        cy="12"
                                        r="10"
                                        stroke="currentColor"
                                        strokeWidth="4"
                                      ></circle>
                                      <path
                                        className="opacity-75"
                                        fill="currentColor"
                                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                      ></path>
                                    </svg>
                                  ) : (
                                    <PaperClipIcon className="h-4 w-4" />
                                  )}
                                </button>
                              )}
                              
                              {/* Botón para ver PDF Legacy */}
                              {hasLegacyBudgetPdf && (
                                <button
                                  onClick={() =>
                                    handleViewLegacyBudgetPdf(budget.idBudget, budget.legacySignedPdfUrl)
                                  }
                                  disabled={viewingPdfId === budget.idBudget}
                                  className="inline-flex items-center justify-center bg-amber-600 text-white p-1 rounded hover:bg-amber-700 disabled:opacity-50 shadow-sm"
                                  title="Ver PDF Legacy"
                                >
                                  {viewingPdfId === budget.idBudget ? (
                                    <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24">
                                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                  ) : (
                                    <DocumentArrowDownIcon className="h-3 w-3" />
                                  )}
                                </button>
                              )}

                              {/* 🆕 BOTONES PARA PPI */}
                              {permitId && budget.Permit?.ppiCloudinaryUrl && (
                                <>
                                  {/* Separador visual */}
                                  <div className="border-l border-orange-300 h-6 mx-0.5"></div>
                                  
                                  {/* Botón Ver PPI Original */}
                                  <button
                                    onClick={() => handleViewPPIOriginal(permitId)}
                                    disabled={viewingPdfId === permitId}
                                    className="inline-flex items-center justify-center bg-orange-600 text-white p-1 rounded hover:bg-orange-700 disabled:opacity-50 shadow-sm"
                                    title="Ver PPI Original"
                                  >
                                    {viewingPdfId === permitId ? (
                                      <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                      </svg>
                                    ) : (
                                      <span className="text-[10px] font-bold">📋</span>
                                    )}
                                  </button>

                                  {/* Botón Ver PPI Firmado (solo si está firmado) */}
                                  {budget.Permit?.ppiSignatureStatus === 'completed' && budget.Permit?.ppiSignedPdfUrl && (
                                    <button
                                      onClick={() => handleViewPPISigned(permitId)}
                                      disabled={viewingPPISigned === permitId}
                                      className="inline-flex items-center justify-center bg-green-600 text-white p-1 rounded hover:bg-green-700 disabled:opacity-50 shadow-sm"
                                      title="Ver PPI Firmado"
                                    >
                                      {viewingPPISigned === permitId ? (
                                        <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24">
                                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                        </svg>
                                      ) : (
                                        <DocumentCheckIcon className="h-3 w-3" />
                                      )}
                                    </button>
                                  )}

                                  {/* Botón Verificar Firma (solo si está enviado pero no completado) */}
                                  {budget.Permit?.ppiDocusignEnvelopeId && 
                                   budget.Permit?.ppiSignatureStatus !== 'completed' && (
                                    <button
                                      onClick={() => handleCheckPPISignature(permitId)}
                                      disabled={checkingPPISignature === permitId || isReadOnly}
                                      className={`inline-flex items-center justify-center p-1 rounded shadow-sm ${
                                        isReadOnly 
                                          ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                          : checkingPPISignature === permitId
                                          ? 'bg-yellow-400 text-white'
                                          : 'bg-yellow-600 text-white hover:bg-yellow-700'
                                      }`}
                                      title={isReadOnly ? "View only - No edit permissions" : "Verificar Firma PPI"}
                                    >
                                      {checkingPPISignature === permitId ? (
                                        <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24">
                                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                        </svg>
                                      ) : (
                                        <CheckIcon className="h-3 w-3" />
                                      )}
                                    </button>
                                  )}
                                </>
                              )}

                              {/* Botón para editar datos de cliente */}
                              <button
                                onClick={() => handleEditClientData(budget.idBudget)}
                                disabled={isReadOnly}
                                className={`inline-flex items-center justify-center p-1 rounded shadow-sm ${
                                  isReadOnly 
                                    ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                    : 'bg-indigo-600 text-white hover:bg-indigo-700'
                                }`}
                                title={isReadOnly ? "View only - No edit permissions" : "Edit Client Data"}
                              >
                                <UserIcon className="h-3 w-3" />
                              </button>

                              {/* 🔔 Botón para marcar/desmarcar seguimiento (follow-up) */}
                              <button
                                onClick={() => handleToggleFollowUp(budget.idBudget, budget.requiresFollowUp)}
                                disabled={isReadOnly}
                                className={`inline-flex items-center justify-center p-1 rounded shadow-sm ${
                                  isReadOnly 
                                    ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                    : budget.requiresFollowUp
                                    ? 'bg-yellow-500 text-white hover:bg-yellow-600'
                                    : 'bg-gray-400 text-white hover:bg-gray-500'
                                }`}
                                title={
                                  isReadOnly 
                                    ? "View only - No edit permissions" 
                                    : budget.requiresFollowUp 
                                    ? "Requiere Seguimiento - Click para desmarcar" 
                                    : "Marcar para Seguimiento"
                                }
                              >
                                <BellIcon className="h-3 w-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>

            {/* Vista de cards optimizada para tablet/móvil */}
            <div className="block md:hidden space-y-4 sm:space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                {budgets &&
                  budgets.map((budget) => {
                    let paymentLabel = `Pay ${
                      budget.initialPaymentPercentage || 60
                    }%`;
                    if (
                      budget.initialPaymentPercentage === 100 ||
                      String(budget.initialPaymentPercentage).toLowerCase() ===
                        "total"
                    ) {
                      paymentLabel = `Pay 100%`;
                    }

                    let permitExpirationAlertIconCard = null;
                    const permitExpStatus =
                      budget.Permit?.expirationStatus ||
                      budget.permitExpirationStatus;
                    const permitExpMessage =
                      budget.Permit?.expirationMessage ||
                      budget.permitExpirationMessage;

                    if (
                      permitExpStatus === "expired" ||
                      permitExpStatus === "soon_to_expire"
                    ) {
                      const isError = permitExpStatus === "expired";
                      const alertColorClass = isError
                        ? "text-red-500"
                        : "text-yellow-500";
                      const pingColorClass = isError
                        ? "bg-red-400"
                        : "bg-yellow-400";
                      const alertMessage =
                        permitExpMessage ||
                        (isError
                          ? "Permiso Vencido"
                          : "Permiso Próximo a Vencer");

                      permitExpirationAlertIconCard = (
                        <span
                          title={alertMessage}
                          className="relative ml-2 cursor-help inline-flex items-center justify-center h-6 w-6" // Explicit size for card icon container
                        >
                          <span
                            className={`absolute inline-flex h-full w-full rounded-full ${pingColorClass} opacity-75 animate-ping`}
                          ></span>
                          <ExclamationTriangleIcon
                            className={`relative z-10 inline-flex h-6 w-6 ${alertColorClass}`}
                          />{" "}
                          {/* z-10 and explicit size */}
                        </span>
                      );
                    }
                    // Variables para la lógica de los botones PDF (igual que en la tabla)
                    const permitId = budget.Permit?.idPermit;
                    // ✅ Verificar URL de Cloudinary primero, luego flag legacy
                    const hasPermitPdfData = !!(
                      budget.Permit && 
                      (budget.Permit.permitPdfUrl || budget.Permit.hasPermitPdfData)
                    );
                    const hasPermitOptionalDocs = !!(
                      budget.Permit && 
                      (budget.Permit.optionalDocsUrl || budget.Permit.hasOptionalDocs)
                    );
                    const hasBudgetPdfItself = !!budget.pdfPath;
                    const isLegacyBudget = !!budget.isLegacy;
                    const hasLegacyBudgetPdf = isLegacyBudget && !!budget.hasLegacySignedPdf;

                    return (
                      <div
                        key={budget.idBudget}
                        className={`border border-gray-300 rounded-xl p-4 md:p-6 shadow-lg hover:shadow-xl transition-all duration-200 ${getStatusColor(
                          budget
                        )}`}
                      >
                        <div className="flex justify-between items-start mb-3">
                          <p className="text-sm md:text-base font-semibold text-gray-700 flex items-center">
                            {budget.applicantName}
                            {permitExpirationAlertIconCard}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2 md:gap-3 text-xs md:text-sm text-gray-600 mb-4">
                          <p>Date: {formatDate(budget.date)}</p>
                          <p>
                            End:{" "}
                            {budget.expirationDate
                              ? formatDate(budget.expirationDate)
                              : "N/A"}
                          </p>
                          <p>
                            Price:{" "}
                            <span className="font-semibold">
                              ${budget.totalPrice}
                            </span>
                          </p>
                          <p>
                            {paymentLabel}:{" "}
                            <span className="font-semibold">
                              ${budget.initialPayment}
                            </span>
                          </p>
                          <p className="col-span-2">
                            Status:{" "}
                            <span className="font-medium capitalize">
                              {budget.status}
                            </span>
                          </p>
                          <p className="col-span-2 truncate">
                            Address: {budget.propertyAddress || "N/A"}
                          </p>
                          <p className="col-span-2">
                            System:{" "}
                            {budget.Permit?.systemType ||
                              budget.systemType ||
                              "N/A"}
                          </p>
                          
                          {/* Etiqueta Legacy */}
                          {isLegacyBudget && (
                            <div className="col-span-2">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 border-2 border-amber-300">
                                <svg className="w-3 h-3 mr-1" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
                                </svg>
                                🏷️ TRABAJO LEGACY IMPORTADO
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Notes section */}
                        <div className="mb-4 pt-3 border-t border-gray-200">
                          <p className="text-xs md:text-sm font-semibold text-gray-700 mb-2">
                            Notes:
                          </p>
                          {editingBudgetId === budget.idBudget ? (
                            <div className="space-y-2">
                              <textarea
                                value={currentNote}
                                onChange={handleNoteChange}
                                className="w-full p-2 border border-gray-300 rounded-md text-sm resize-y min-h-[60px] focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                rows={3}
                                disabled={isSavingNote}
                                placeholder="Add notes..."
                              />
                              <div className="flex justify-end space-x-2">
                                <button
                                  onClick={handleSaveNote}
                                  disabled={isSavingNote}
                                  className="px-3 py-1.5 bg-green-500 text-white rounded-md hover:bg-green-600 disabled:opacity-50 text-sm font-medium transition-colors"
                                >
                                  {isSavingNote ? "Saving..." : "Save"}
                                </button>
                                <button
                                  onClick={handleCancelEditNote}
                                  disabled={isSavingNote}
                                  className="px-3 py-1.5 bg-red-500 text-white rounded-md hover:bg-red-600 disabled:opacity-50 text-sm font-medium transition-colors"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex justify-between items-start">
                              <div className="relative group flex-1 mr-2">
                                <span className="text-xs md:text-sm text-gray-600 break-words cursor-help">
                                  {budget.generalNotes || (
                                    <span className="text-gray-400 italic">
                                      No notes
                                    </span>
                                  )}
                                </span>
                                {/* Tooltip bonito con el texto completo */}
                                {budget.generalNotes && (
                                  <div className="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute z-50 bottom-full left-0 mb-2 w-72 max-w-sm">
                                    <div className="bg-gray-900 text-white text-sm rounded-lg py-3 px-4 shadow-xl">
                                      <div className="whitespace-pre-wrap break-words max-h-64 overflow-y-auto">
                                        {budget.generalNotes}
                                      </div>
                                      {/* Flecha del tooltip */}
                                      <div className="absolute top-full left-4 -mt-1">
                                        <div className="border-4 border-transparent border-t-gray-900"></div>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                              <button
                                onClick={() => setBudgetForNotes(budget)}
                                className="p-1.5 rounded-md transition-colors text-purple-600 hover:text-purple-800 hover:bg-purple-50 mr-1"
                                title="Notas de seguimiento: ver la última y dejar una nueva"
                              >
                                <NotesAlertBadge budgetId={budget.idBudget} alertData={budgetAlerts[budget.idBudget]} className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => handleEditNoteClick(budget)}
                                disabled={!canCommunicate}
                                className={`p-1.5 rounded-md transition-colors ${
                                  !canCommunicate 
                                    ? 'text-gray-400 cursor-not-allowed' 
                                    : 'text-blue-600 hover:text-blue-800 hover:bg-blue-50'
                                }`}
                                title={!canCommunicate ? "View only - No edit permissions" : "Edit Notes"}
                              >
                                <PencilIcon className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Actions section optimized for touch */}
                        <div className="border-t border-gray-200 pt-4">
                          <p className="text-sm font-semibold mb-3 text-gray-700">
                            Actions:
                          </p>
                          <div className="space-y-3">
                            {canOpenEdit(budget) && (
                              <button
                                onClick={() => handleEditBudget(budget)}
                                className="w-full flex items-center justify-center gap-2 bg-white border border-blue-300 text-blue-700 hover:bg-blue-50 px-4 py-2.5 rounded-lg text-sm font-medium"
                              >
                                <PencilIcon className="h-4 w-4" /> Editar budget
                              </button>
                            )}
                            {/* Status action buttons */}
                            {/* 🆕 ESTADO: DRAFT - Solo enviar para revisión del cliente */}
                            {budget.status === "draft" && (
                              <div className="w-full">
                                <button
                                  onClick={() => handleSendForReview(budget)}
                                  disabled={isReadOnly}
                                  className={`w-full px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                                    isReadOnly 
                                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                      : 'bg-blue-500 text-white hover:bg-blue-600'
                                  }`}
                                  title={isReadOnly ? "View only - No edit permissions" : "Send for Client Review"}
                                >
                                  📧 Send for Review
                                </button>
                              </div>
                            )}
                            
                            {budget.status === "created" && (
                              <div className="w-full space-y-2">
                                {/* 🆕 Botón: Enviar para Revisión */}
                                <button
                                  onClick={() => handleSendForReview(budget)}
                                  disabled={isReadOnly}
                                  className={`w-full px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                                    isReadOnly 
                                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                      : 'bg-blue-500 text-white hover:bg-blue-600'
                                  }`}
                                  title={isReadOnly ? "View only - No edit permissions" : "Send budget for client review"}
                                >
                                  📧 Send for Review
                                </button>
                                
                                {/* Botón Original: Send */}
                                <button
                                  onClick={() =>
                                    handleUpdateStatus(
                                      budget.idBudget,
                                      "send",
                                      budget
                                    )
                                  }
                                  disabled={isReadOnly}
                                  className={`w-full px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                                    isReadOnly
                                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                      : 'bg-yellow-500 text-white hover:bg-yellow-600'
                                  }`}
                                  title={isReadOnly ? "View only - No edit permissions" : "Send budget to client"}
                                >
                                  Send Budget
                                </button>
                                {(userRole === 'owner' || userRole === 'admin') && !budget.paymentInvoice && (budget.deferredPayment || parseFloat(budget.initialPaymentPercentage) === 0) && (
                                  <button
                                    onClick={() => handleApproveNoPayment(budget)}
                                    className="w-full px-3 py-2 rounded-lg text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700 transition-colors"
                                    title="Crear obra — el comprobante se carga después si hay pago diferido"
                                  >
                                    {budget.deferredPayment && parseFloat(budget.initialPaymentPercentage) > 0
                                      ? `🏗️ Crear Obra (${parseFloat(budget.initialPaymentPercentage)}% diferido)`
                                      : '🏗️ Crear Obra sin cobro inicial'}
                                  </button>
                                )}
                              </div>
                            )}

                            {/* 🆕 ESTADO: PENDING_REVIEW */}
                            {budget.status === "pending_review" && (
                              <div className="w-full space-y-2">
                                <div className="text-center p-3 border rounded-lg bg-blue-50">
                                  <p className="text-sm font-semibold text-blue-700">
                                    📧 In Review
                                  </p>
                                  <p className="text-xs text-gray-600 mt-1">
                                    Awaiting client approval
                                  </p>
                                </div>
                                {/* 🆕 Botón: Reenviar presupuesto editado */}
                                <button
                                  onClick={() => handleResendBudget(budget)}
                                  disabled={!canCommunicate}
                                  className={`w-full py-2 rounded-lg text-sm font-semibold ${
                                    !canCommunicate 
                                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                      : 'bg-orange-500 text-white hover:bg-orange-600'
                                  }`}
                                  title={!canCommunicate ? "View only - No edit permissions" : "Resend updated budget"}
                                >
                                  🔄 Resend Updated Budget
                                </button>
                              </div>
                            )}
                            
                            {/* 🆕 ESTADO: CLIENT_APPROVED */}
                            {budget.status === "client_approved" && (
                              <div className="w-full space-y-2">
                                <div className="text-center p-3 border rounded-lg bg-green-50">
                                  <p className="text-sm font-semibold text-green-700">
                                    ✅ Approved by Client
                                  </p>
                                  <p className="text-xs text-gray-600 mt-1">
                                    Ready to send for signature
                                  </p>
                                </div>
                                {/* Botón: Send to SignNow */}
                                <button
                                  onClick={() => handleSendToSignNow(budget)}
                                  disabled={isReadOnly}
                                  className={`w-full py-2 rounded-lg text-sm font-semibold ${
                                    isReadOnly 
                                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                      : 'bg-purple-500 text-white hover:bg-purple-600'
                                  }`}
                                  title={isReadOnly ? "View only - No edit permissions" : "Send to SignNow for signature"}
                                >
                                  📝 Send to SignNow
                                </button>
                                {renderPPISignatureOptionsButton(budget, true)}
                              </div>
                            )}

                            {/* ESTADO: SEND - Estado + botones resend y reject */}
                            {budget.status === "send" && (
                              <div className="w-full space-y-2">
                                <div className="text-center p-2 border rounded bg-yellow-50">
                                  <p className="text-xs font-semibold text-yellow-700">
                                    Sent
                                  </p>
                                  {budget.paymentInvoice ? (
                                    <p className="text-green-600 text-[10px] font-semibold">
                                      ✓ Invoice OK
                                    </p>
                                  ) : (
                                    <p className="text-orange-600 text-[10px] font-semibold">
                                      ⚠ Need Invoice
                                    </p>
                                  )}
                                </div>
                                
                                {/* 🆕 OPCIONES DE FIRMA - Menú desplegable (SIEMPRE en sent_for_signature) */}
                                {!['signed', 'approved'].includes(budget.status) && (
                                  <div className="relative w-full signature-menu-wrapper">
                                    <button
                                      onClick={(event) => toggleSignatureMenu(event, budget.idBudget)}
                                      className="w-full px-3 py-2 rounded-lg text-sm font-medium bg-blue-500 text-white hover:bg-blue-600 flex items-center justify-center gap-1"
                                      title="Opciones de Firma Budget"
                                    >
                                      <span>📋</span>
                                      <span>Firma Budget</span>
                                      <span>▾</span>
                                    </button>
                                    
                                    {/* Menú desplegable */}
                                    {signatureMenuOpen === budget.idBudget && (
                                      <div className={getSignatureMenuPanelClass(true)}>
                                        <button
                                          onClick={() => {
                                            handleCopySignatureLink(budget);
                                            setSignatureMenuOpen(null);
                                          }}
                                          className="w-full text-left px-4 py-2.5 text-sm hover:bg-blue-50 flex items-center gap-2"
                                        >
                                          <span>📋</span>
                                          <span>Copy Link</span>
                                        </button>
                                        
                                        <button
                                          onClick={() => {
                                            handleRegenerateSignatureLink(budget);
                                            setSignatureMenuOpen(null);
                                          }}
                                          className="w-full text-left px-4 py-2.5 text-sm hover:bg-green-50 flex items-center gap-2 border-t"
                                        >
                                          <span>🔄</span>
                                          <span>Regenerate Link</span>
                                        </button>
                                        
                                        <button
                                          onClick={() => {
                                            handleResendWithNewSystem(budget);
                                            setSignatureMenuOpen(null);
                                          }}
                                          className="w-full text-left px-4 py-2.5 text-sm hover:bg-purple-50 flex items-center gap-2 border-t"
                                        >
                                          <span>📤</span>
                                          <span>Resend (New System)</span>
                                        </button>
                                        
                                        <button
                                          onClick={() => {
                                            handleCheckEnvelopeSupport(budget);
                                            setSignatureMenuOpen(null);
                                          }}
                                          className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 flex items-center gap-2 border-t"
                                        >
                                          <span>ℹ️</span>
                                          <span>Check Info</span>
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}
                                
                                {/* 🆕 Botón: Reenviar */}
                                <button
                                  onClick={() => handleResendBudget(budget)}
                                  disabled={!canCommunicate}
                                  className={`w-full px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                                    !canCommunicate 
                                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                      : 'bg-orange-500 text-white hover:bg-orange-600'
                                  }`}
                                  title={!canCommunicate ? "View only - No edit permissions" : "Resend updated budget"}
                                >
                                  🔄 Resend Updated Budget
                                </button>
                                <button
                                  onClick={() =>
                                    handleUpdateStatus(
                                      budget.idBudget,
                                      "rejected",
                                      budget
                                    )
                                  }
                                  disabled={isReadOnly}
                                  className={`w-full px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                                    isReadOnly 
                                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                      : 'bg-red-500 text-white hover:bg-red-600'
                                  }`}
                                  title={isReadOnly ? "View only - No edit permissions" : "Reject budget"}
                                >
                                  Reject
                                </button>
                              </div>
                            )}

                            {/* ESTADO: SENT_FOR_SIGNATURE - Estado + botón reject horizontalmente */}
                            {budget.status === "sent_for_signature" && (
                              <div className="w-full space-y-2">
                                <div className="text-center p-2 border rounded bg-blue-50">
                                  <p className="text-xs font-semibold text-blue-700">
                                    Sent to Sign
                                  </p>
                                </div>
                                
                                {/* 🆕 OPCIONES DE FIRMA - Menú desplegable */}
                                {budget.signatureMethod === 'docusign' && (budget.docusignEnvelopeId || budget.signatureDocumentId) && !['signed', 'approved'].includes(budget.status) && (
                                  <div className="relative w-full signature-menu-wrapper">
                                    <button
                                      onClick={(event) => toggleSignatureMenu(event, budget.idBudget)}
                                      className="w-full px-3 py-2 rounded-lg text-sm font-medium bg-blue-500 text-white hover:bg-blue-600 flex items-center justify-center gap-1"
                                      title="Opciones de Firma Budget"
                                    >
                                      <span>📋</span>
                                      <span>Firma Budget</span>
                                      <span>▾</span>
                                    </button>
                                    
                                    {/* Menú desplegable */}
                                    {signatureMenuOpen === budget.idBudget && (
                                      <div className={getSignatureMenuPanelClass(true)}>
                                        <button
                                          onClick={() => {
                                            handleCopySignatureLink(budget);
                                            setSignatureMenuOpen(null);
                                          }}
                                          className="w-full text-left px-4 py-2.5 text-sm hover:bg-blue-50 flex items-center gap-2"
                                        >
                                          <span>📋</span>
                                          <span>Copy Link</span>
                                        </button>
                                        
                                        <button
                                          onClick={() => {
                                            handleRegenerateSignatureLink(budget);
                                            setSignatureMenuOpen(null);
                                          }}
                                          className="w-full text-left px-4 py-2.5 text-sm hover:bg-green-50 flex items-center gap-2 border-t"
                                        >
                                          <span>🔄</span>
                                          <span>Regenerate Link</span>
                                        </button>
                                        
                                        <button
                                          onClick={() => {
                                            handleResendWithNewSystem(budget);
                                            setSignatureMenuOpen(null);
                                          }}
                                          className="w-full text-left px-4 py-2.5 text-sm hover:bg-purple-50 flex items-center gap-2 border-t"
                                        >
                                          <span>📤</span>
                                          <span>Resend (New System)</span>
                                        </button>
                                        
                                        <button
                                          onClick={() => {
                                            handleCheckEnvelopeSupport(budget);
                                            setSignatureMenuOpen(null);
                                          }}
                                          className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 flex items-center gap-2 border-t"
                                        >
                                          <span>ℹ️</span>
                                          <span>Check Info</span>
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {renderPPISignatureOptionsButton(budget, true)}
                                
                                <button
                                  onClick={() =>
                                    handleUpdateStatus(
                                      budget.idBudget,
                                      "rejected",
                                      budget
                                    )
                                  }
                                  disabled={isReadOnly}
                                  className={`w-full px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                                    isReadOnly 
                                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                      : 'bg-red-500 text-white hover:bg-red-600'
                                  }`}
                                  title={isReadOnly ? "View only - No edit permissions" : "Reject budget"}
                                >
                                  Reject
                                </button>
                                {(userRole === 'owner' || userRole === 'admin') && !budget.paymentInvoice && (budget.deferredPayment || parseFloat(budget.initialPaymentPercentage) === 0) && (
                                  <button
                                    onClick={() => handleApproveNoPayment(budget)}
                                    className="w-full px-3 py-2 rounded-lg text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700 transition-colors"
                                    title="Crear obra — el comprobante se carga después si hay pago diferido"
                                  >
                                    {budget.deferredPayment && parseFloat(budget.initialPaymentPercentage) > 0
                                      ? `🏗️ Crear Obra (${parseFloat(budget.initialPaymentPercentage)}% diferido)`
                                      : '🏗️ Crear Obra sin cobro inicial'}
                                  </button>
                                )}
                              </div>
                            )}

                            {budget.status === "approved" && (
                              <div className="w-full space-y-2">
                                <div className="w-full text-center text-green-700 text-xs font-semibold p-2 border rounded bg-green-50">
                                  Approved
                                </div>
                                {!budget.paymentInvoice && budget.deferredPayment && parseFloat(budget.initialPaymentPercentage) > 0 && (
                                  <div className="w-full text-center text-amber-700 text-xs font-bold p-2 border border-amber-300 rounded bg-amber-50">
                                    {`⏳ Cobro diferido — ${parseFloat(budget.initialPaymentPercentage)}% pendiente`}
                                  </div>
                                )}
                                {(userRole === 'owner' || userRole === 'admin') && !budget.paymentInvoice && (budget.deferredPayment || parseFloat(budget.initialPaymentPercentage) === 0) && (
                                  <button
                                    onClick={() => handleApproveNoPayment(budget)}
                                    className="w-full px-3 py-2 rounded-lg text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700 transition-colors"
                                    title="Crear obra — el comprobante se carga después si hay pago diferido"
                                  >
                                    {budget.deferredPayment && parseFloat(budget.initialPaymentPercentage) > 0
                                      ? `🏗️ Crear Obra (${parseFloat(budget.initialPaymentPercentage)}% diferido)`
                                      : '🏗️ Crear Obra sin cobro inicial'}
                                  </button>
                                )}
                                {renderSignatureOptionsButton(budget, true)}
                                {renderPPISignatureOptionsButton(budget, true)}
                              </div>
                            )}

                            {(budget.status === "signed" || (budget.signatureMethod === 'manual' && budget.manualSignedPdfPath)) && (
                              <div className="w-full space-y-2">
                                <div className="w-full text-center text-green-800 text-xs font-semibold p-2 border rounded bg-green-100">
                                  Signed
                                </div>
                                {(userRole === 'owner' || userRole === 'admin') && !budget.paymentInvoice && (budget.deferredPayment || parseFloat(budget.initialPaymentPercentage) === 0) && (
                                  <button
                                    onClick={() => handleApproveNoPayment(budget)}
                                    className="w-full px-3 py-2 rounded-lg text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700 transition-colors"
                                    title="Crear obra — el comprobante se carga después si hay pago diferido"
                                  >
                                    {budget.deferredPayment && parseFloat(budget.initialPaymentPercentage) > 0
                                      ? `🏗️ Crear Obra (${parseFloat(budget.initialPaymentPercentage)}% diferido)`
                                      : '🏗️ Crear Obra sin cobro inicial'}
                                  </button>
                                )}
                                {(userRole === 'owner' || userRole === 'admin') && !isReadOnly && (
                                  <button
                                    onClick={() => handleResendBudget(budget)}
                                    className="w-full px-3 py-2 rounded-lg text-sm font-semibold bg-blue-500 text-white hover:bg-blue-600 transition-colors"
                                    title="Reenviar presupuesto actualizado al cliente"
                                  >
                                    🔄 Re-send to Client
                                  </button>
                                )}
                              </div>
                            )}

                            {budget.status === "rejected" && (
                              <div className="w-full space-y-2">
                                <div className="text-center p-2 border rounded bg-red-50">
                                  <p className="text-xs font-semibold text-red-700">
                                    ❌ Rejected
                                  </p>
                                </div>
                                {/* Botón: Reenviar para Revisión */}
                                <button
                                  onClick={() => handleResendBudget(budget)}
                                  disabled={!canCommunicate}
                                  className={`w-full inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-medium transition-colors shadow-md ${
                                    !canCommunicate 
                                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                      : 'bg-blue-600 text-white hover:bg-blue-700'
                                  }`}
                                  title={!canCommunicate ? "View only - No edit permissions" : "Resend updated budget for client review"}
                                >
                                  🔄 Resend for Review
                                </button>
                              </div>
                            )}

                            {budget.status === "notResponded" && (
                              <div className="w-full space-y-2">
                                <div className="text-center p-2 border rounded bg-orange-50">
                                  <p className="text-xs font-semibold text-orange-700">
                                    No Response
                                  </p>
                                </div>
                                <button
                                  onClick={() =>
                                    handleUpdateStatus(
                                      budget.idBudget,
                                      "rejected",
                                      budget
                                    )
                                  }
                                  disabled={isReadOnly}
                                  className={`w-full px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                                    isReadOnly 
                                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                      : 'bg-red-500 text-white hover:bg-red-600'
                                  }`}
                                  title={isReadOnly ? "View only - No edit permissions" : "Reject budget"}
                                >
                                  Reject
                                </button>
                              </div>
                            )}

                           
                            {(hasBudgetPdfItself ||
                              hasLegacyBudgetPdf ||
                              (permitId &&
                                (hasPermitPdfData ||
                                  hasPermitOptionalDocs))) && (
                              <div className="grid grid-cols-2 gap-2 pt-2">
                                {/* Botón para presupuesto normal */}
                                {hasBudgetPdfItself && !isLegacyBudget && (
                                  <>
                                    <button
                                      onClick={() =>
                                        handleViewPdf(budget.idBudget)
                                      }
                                      disabled={
                                        viewingPdfId === budget.idBudget
                                      }
                                      className="flex items-center justify-center bg-teal-600 text-white px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-teal-700 disabled:opacity-50 transition-colors"
                                    >
                                      {viewingPdfId === budget.idBudget ? (
                                        <svg
                                          className="animate-spin h-4 w-4 mr-1"
                                          viewBox="0 0 24 24"
                                        >
                                          <circle
                                            className="opacity-25"
                                            cx="12"
                                            cy="12"
                                            r="10"
                                            stroke="currentColor"
                                            strokeWidth="4"
                                          ></circle>
                                          <path
                                            className="opacity-75"
                                            fill="currentColor"
                                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                          ></path>
                                        </svg>
                                      ) : (
                                        <EyeIcon className="h-4 w-4 mr-1" />
                                      )}
                                      View
                                    </button>
                                    <button
                                      onClick={() =>
                                        handleDownloadPdf(
                                          budget.idBudget,
                                          `budget_${budget.idBudget}.pdf`
                                        )
                                      }
                                      disabled={
                                        downloadingPdfId === budget.idBudget
                                      }
                                      className="flex items-center justify-center bg-blue-600 text-white px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
                                    >
                                      {downloadingPdfId === budget.idBudget ? (
                                        <svg
                                          className="animate-spin h-4 w-4 mr-1"
                                          viewBox="0 0 24 24"
                                        >
                                          <circle
                                            className="opacity-25"
                                            cx="12"
                                            cy="12"
                                            r="10"
                                            stroke="currentColor"
                                            strokeWidth="4"
                                          ></circle>
                                          <path
                                            className="opacity-75"
                                            fill="currentColor"
                                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                          ></path>
                                        </svg>
                                      ) : (
                                        <DocumentArrowDownIcon className="h-4 w-4 mr-1" />
                                      )}
                                      Download
                                    </button>

                                    {['client_approved', 'sent_for_signature', 'signed', 'approved'].includes(budget.status) && (
                                    <button
                                      onClick={() => handleViewPaymentReceipt(budget)}
                                      disabled={viewingStripeReceiptId === budget.idBudget}
                                      className="col-span-2 flex items-center justify-center bg-cyan-600 text-white px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-cyan-700 disabled:opacity-50 transition-colors"
                                      title={budget.paymentInvoice ? 'Ver comprobante de pago' : 'Ver recibo Stripe'}
                                    >
                                      {viewingStripeReceiptId === budget.idBudget ? (
                                        <svg className="animate-spin h-4 w-4 mr-1" viewBox="0 0 24 24">
                                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                        </svg>
                                      ) : (
                                        <span className="mr-1">💳</span>
                                      )}
                                      {budget.paymentInvoice ? 'Ver Comprobante' : 'Stripe Receipt'}
                                    </button>
                                    )}
                                  </>
                                )}
                                
                                {/* Botón para presupuesto LEGACY */}
                                {hasLegacyBudgetPdf && (
                                  <button
                                    onClick={() =>
                                      handleViewLegacyBudgetPdf(budget.idBudget, budget.legacySignedPdfUrl)
                                    }
                                    disabled={
                                      viewingPdfId === budget.idBudget
                                    }
                                    className="flex items-center justify-center bg-amber-600 text-white px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-amber-700 disabled:opacity-50 transition-colors"
                                  >
                                    {viewingPdfId === budget.idBudget ? (
                                      <svg
                                        className="animate-spin h-4 w-4 mr-1"
                                        viewBox="0 0 24 24"
                                      >
                                        <circle
                                          className="opacity-25"
                                          cx="12"
                                          cy="12"
                                          r="10"
                                          stroke="currentColor"
                                          strokeWidth="4"
                                        ></circle>
                                        <path
                                          className="opacity-75"
                                          fill="currentColor"
                                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                        ></path>
                                      </svg>
                                    ) : (
                                      <svg className="h-4 w-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                                        <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd" />
                                      </svg>
                                    )}
                                    Legacy PDF
                                  </button>
                                )}
                                
                                {permitId && hasPermitPdfData && (
                                  <button
                                    onClick={() => {
                                      handleShowPermitPdfInModal(
                                        budget,
                                        "pdfData"
                                      );
                                    }}
                                    disabled={
                                      isLoadingPdfInModal ===
                                      `${budget.idBudget}-pdfData`
                                    }
                                    className="inline-flex items-center justify-center bg-indigo-600 text-white px-2 py-1.5 rounded text-xs hover:bg-indigo-700 disabled:opacity-50"
                                  >
                                    {isLoadingPdfInModal ===
                                    `${budget.idBudget}-pdfData` ? (
                                      <svg
                                        className="animate-spin h-3 w-3 mr-1"
                                        viewBox="0 0 24 24"
                                      >
                                        <circle
                                          className="opacity-25"
                                          cx="12"
                                          cy="12"
                                          r="10"
                                          stroke="currentColor"
                                          strokeWidth="4"
                                        ></circle>
                                        <path
                                          className="opacity-75"
                                          fill="currentColor"
                                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                        ></path>
                                      </svg>
                                    ) : (
                                      <PaperClipIcon className="h-3 w-3 mr-1" />
                                    )}{" "}
                                    Permit
                                  </button>
                                )}
                                {permitId && hasPermitOptionalDocs && (
                                  <button
                                    onClick={() =>
                                      handleShowPermitPdfInModal(
                                        budget,
                                        "optionalDocs"
                                      )
                                    }
                                    disabled={
                                      isLoadingPdfInModal ===
                                      `${budget.idBudget}-optionalDocs`
                                    }
                                    className="inline-flex items-center justify-center bg-purple-600 text-white px-2 py-1.5 rounded text-xs hover:bg-purple-700 disabled:opacity-50"
                                  >
                                    {isLoadingPdfInModal ===
                                    `${budget.idBudget}-optionalDocs` ? (
                                      <svg
                                        className="animate-spin h-3 w-3 mr-1"
                                        viewBox="0 0 24 24"
                                      >
                                        <circle
                                          className="opacity-25"
                                          cx="12"
                                          cy="12"
                                          r="10"
                                          stroke="currentColor"
                                          strokeWidth="4"
                                        ></circle>
                                        <path
                                          className="opacity-75"
                                          fill="currentColor"
                                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                        ></path>
                                      </svg>
                                    ) : (
                                      <PaperClipIcon className="h-3 w-3 mr-1" />
                                    )}{" "}
                                    Optional
                                  </button>
                                )}
                              </div>
                            )}

                            {/* Botón para ver PDF Legacy */}
                            {hasLegacyBudgetPdf && (
                              <button
                                onClick={() =>
                                  handleViewLegacyBudgetPdf(budget.idBudget, budget.legacySignedPdfUrl)
                                }
                                disabled={viewingPdfId === budget.idBudget}
                                className="w-full flex items-center justify-center bg-amber-600 text-white px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-amber-700 disabled:opacity-50 transition-colors"
                              >
                                {viewingPdfId === budget.idBudget ? (
                                  <svg className="animate-spin h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                  </svg>
                                ) : (
                                  <DocumentArrowDownIcon className="h-4 w-4 mr-2" />
                                )}
                                🏷️ Ver PDF Legacy
                              </button>
                            )}

                            {/* 🆕 BOTONES PPI - Vista Móvil */}
                            {permitId && budget.Permit?.ppiCloudinaryUrl && (
                              <>
                                {/* Botón Ver PPI Original */}
                                <button
                                  onClick={() => handleViewPPIOriginal(permitId)}
                                  disabled={viewingPdfId === permitId}
                                  className="w-full flex items-center justify-center bg-orange-600 text-white px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-orange-700 disabled:opacity-50 transition-colors"
                                >
                                  {viewingPdfId === permitId ? (
                                    <svg className="animate-spin h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24">
                                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                  ) : (
                                    <span className="text-lg mr-2">📋</span>
                                  )}
                                  Ver PPI Original
                                </button>

                                {/* Botón Ver PPI Firmado (solo si está firmado) */}
                                {budget.Permit?.ppiSignatureStatus === 'completed' && budget.Permit?.ppiSignedPdfUrl && (
                                  <button
                                    onClick={() => handleViewPPISigned(permitId)}
                                    disabled={viewingPPISigned === permitId}
                                    className="w-full flex items-center justify-center bg-green-600 text-white px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50 transition-colors"
                                  >
                                    {viewingPPISigned === permitId ? (
                                      <svg className="animate-spin h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                      </svg>
                                    ) : (
                                      <DocumentCheckIcon className="h-4 w-4 mr-2" />
                                    )}
                                    ✅ Ver PPI Firmado
                                  </button>
                                )}

                                {/* Botón Verificar Firma (solo si está enviado pero no completado) */}
                                {budget.Permit?.ppiDocusignEnvelopeId && 
                                 budget.Permit?.ppiSignatureStatus !== 'completed' && (
                                  <button
                                    onClick={() => handleCheckPPISignature(permitId)}
                                    disabled={checkingPPISignature === permitId || isReadOnly}
                                    className={`w-full flex items-center justify-center px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                                      isReadOnly 
                                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                        : checkingPPISignature === permitId
                                        ? 'bg-yellow-400 text-white'
                                        : 'bg-yellow-600 text-white hover:bg-yellow-700'
                                    }`}
                                  >
                                    {checkingPPISignature === permitId ? (
                                      <svg className="animate-spin h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                      </svg>
                                    ) : (
                                      <CheckIcon className="h-4 w-4 mr-2" />
                                    )}
                                    🔍 Verificar Firma PPI
                                  </button>
                                )}
                              </>
                            )}

                            {/* Botón para editar datos de cliente */}
                            <button
                              onClick={() => handleEditClientData(budget.idBudget)}
                              disabled={isReadOnly}
                              className={`w-full flex items-center justify-center px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                                isReadOnly 
                                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                  : 'bg-indigo-600 text-white hover:bg-indigo-700'
                              }`}
                            >
                              <UserIcon className="h-4 w-4 mr-2" />
                              Edit Client Data
                            </button>

                            {/* 🔔 Botón para marcar/desmarcar seguimiento (follow-up) */}
                            <button
                              onClick={() => handleToggleFollowUp(budget.idBudget, budget.requiresFollowUp)}
                              disabled={isReadOnly}
                              className={`w-full flex items-center justify-center px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                                isReadOnly 
                                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                                  : budget.requiresFollowUp
                                  ? 'bg-yellow-500 text-white hover:bg-yellow-600'
                                  : 'bg-gray-400 text-white hover:bg-gray-500'
                              }`}
                            >
                              <BellIcon className="h-4 w-4 mr-2" />
                              {budget.requiresFollowUp ? '🔔 Requiere Seguimiento' : 'Marcar para Seguimiento'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Paginación - Mobile */}
            <div className="md:hidden mt-4 pb-4">
              <div className="flex items-center justify-between px-2">
                <button
                  onClick={() => handlePageChange(page - 1)}
                  disabled={page === 1}
                  className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg disabled:bg-gray-300 disabled:cursor-not-allowed hover:bg-blue-700 transition-colors"
                >
                  Previous
                </button>
                <span className="text-xs text-gray-700">
                  Page {page} of {totalPages}
                </span>
                <button
                  onClick={() => handlePageChange(page + 1)}
                  disabled={page === totalPages}
                  className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg disabled:bg-gray-300 disabled:cursor-not-allowed hover:bg-blue-700 transition-colors"
                >
                  Next
                </button>
              </div>
            </div>

            {/* Paginación - Desktop */}
            <div className="hidden md:flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 pb-4 px-2">
              {/* Info de resultados */}
              <div className="text-xs md:text-sm text-gray-700">
                Showing{" "}
                <span className="font-medium">
                  {totalRecords === 0 ? 0 : (page - 1) * pageSize + 1}
                </span>{" "}
                to{" "}
                <span className="font-medium">
                  {Math.min(page * pageSize, totalRecords || 0)}
                </span>{" "}
                of <span className="font-medium">{totalRecords || 0}</span> results
              </div>

              {/* Controles de paginación */}
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handlePageChange(page - 1)}
                  disabled={page === 1}
                  className="px-2.5 py-1 text-sm bg-white border border-gray-300 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 transition-colors"
                >
                  Previous
                </button>

                {/* Números de página con lógica de ellipsis */}
                {(() => {
                  const pageNumbers = [];
                  const maxButtons = 7;
                  
                  if (totalPages <= maxButtons) {
                    // Mostrar todos los números si son pocos
                    for (let i = 1; i <= totalPages; i++) {
                      pageNumbers.push(i);
                    }
                  } else {
                    // Lógica de ellipsis para muchas páginas
                    if (page <= 4) {
                      // Cerca del inicio
                      for (let i = 1; i <= 5; i++) pageNumbers.push(i);
                      pageNumbers.push('...');
                      pageNumbers.push(totalPages);
                    } else if (page >= totalPages - 3) {
                      // Cerca del final
                      pageNumbers.push(1);
                      pageNumbers.push('...');
                      for (let i = totalPages - 4; i <= totalPages; i++) pageNumbers.push(i);
                    } else {
                      // En el medio
                      pageNumbers.push(1);
                      pageNumbers.push('...');
                      for (let i = page - 1; i <= page + 1; i++) pageNumbers.push(i);
                      pageNumbers.push('...');
                      pageNumbers.push(totalPages);
                    }
                  }

                  return pageNumbers.map((num, idx) => {
                    if (num === '...') {
                      return (
                        <span key={`ellipsis-${idx}`} className="px-2 text-gray-500">
                          ...
                        </span>
                      );
                    }
                    return (
                      <button
                        key={`page-${num}`}
                        onClick={() => handlePageChange(num)}
                        className={`px-2.5 py-1 text-sm rounded-lg transition-colors ${
                          page === num
                            ? 'bg-blue-600 text-white'
                            : 'bg-white border border-gray-300 hover:bg-gray-50'
                        }`}
                      >
                        {num}
                      </button>
                    );
                  });
                })()}

                <button
                  onClick={() => handlePageChange(page + 1)}
                  disabled={page === totalPages}
                  className="px-2.5 py-1 text-sm bg-white border border-gray-300 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 transition-colors"
                >
                  Next
                </button>
              </div>

              {/* Selector de tamaño de página */}
              <div className="flex items-center gap-2">
                <label htmlFor="pageSize" className="text-xs md:text-sm text-gray-700">
                  Show:
                </label>
                <select
                  id="pageSize"
                  value={pageSize}
                  onChange={handlePageSizeChange}
                  className="px-2.5 py-1 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            {/* Modal PDF */}
            <PdfModal
              isOpen={isModalOpen}
              onClose={closeModal}
              pdfUrl={pdfUrlForModal}
              title={pdfTitleForModal}
              fileType={modalFileType}
              downloadName={modalDownloadName}
              downloadUrl={modalDownloadUrl}
            />

            {/* Modal para editar datos de cliente */}
            {showClientDataModal && (
              <EditClientDataModal
                isOpen={showClientDataModal}
                onClose={() => setShowClientDataModal(false)}
                budgetId={selectedBudgetIdForClient}
                onDataUpdated={handleClientDataUpdated}
              />
            )}

            {/* 📝 Notas de seguimiento (mismas que en Gestión de Budgets) */}
            {budgetForNotes && (
              <BudgetNotesModal
                budget={budgetForNotes}
                onClose={handleCloseNotesModal}
                onAlertsChange={reloadBudgetAlerts}
                startWithForm={canCommunicate}
              />
            )}
          </>
        )}
      </div>
      
      {/* CSS adicional para mejorar responsividad en tablets - SIN jsx */}
      <style>{`
        @media (min-width: 768px) and (max-width: 1023px) {
          .tablet-scroll {
            -webkit-overflow-scrolling: touch;
            scrollbar-width: thin;
          }
        }
        
        @media (min-width: 1024px) and (max-width: 1366px) {
          .modal-content {
            max-width: 85vw !important;
            max-height: 90vh !important;
          }
        }
        
        .modal-overlay {
          z-index: 9999 !important;
        }
        
        /* Específico para iPad Pro Portrait */
        @media screen and (width: 1024px) and (height: 1366px) {
          .modal-overlay {
            padding: 20px !important;
          }
          .modal-overlay > div {
            width: 90vw !important;
            height: 85vh !important;
            max-width: none !important;
            max-height: none !important;
          }
          .modal-overlay iframe {
            width: 100% !important;
            height: 100% !important;
            border: none !important;
            background-color: white !important;
          }
        }
        
        /* Específico para iPad Pro Landscape */
        @media screen and (width: 1366px) and (height: 1024px) {
          .modal-overlay {
            padding: 15px !important;
          }
          .modal-overlay > div {
            width: 92vw !important;
            height: 88vh !important;
            max-width: none !important;
            max-height: none !important;
          }
          .modal-overlay iframe {
            width: 100% !important;
            height: 100% !important;
            border: none !important;
            background-color: white !important;
          }
        }
        
        /* Fallback para cualquier iPad */
        @media screen and (-webkit-min-device-pixel-ratio: 1) and (orientation: portrait) {
          .modal-overlay iframe {
            -webkit-transform: translateZ(0) !important;
            transform: translateZ(0) !important;
          }
        }
        
        /* Asegurar que el modal overlay esté visible */
        .modal-overlay {
          position: fixed !important;
          top: 0 !important;
          left: 0 !important;
          right: 0 !important;
          bottom: 0 !important;
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
        }
      `}</style>
    </div>
  );
};

export default BudgetList;


