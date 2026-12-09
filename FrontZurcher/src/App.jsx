import { useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  useNavigate,
  useLocation,
} from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { restoreSession } from "./Redux/Actions/authActions";
import socket from "./utils/io";
import PrivateRoute from "./Components/PrivateRoute";
import Header from "./Components/Header";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
// Importa tus componentes
import Login from "./Components/Auth/Login";
import Register from "./Components/Auth/Register";
import Dashboard from "./Components/Dashboard/Dashboard";
import NotFound from "./Components/NotFound";
import Unauthorized from "./Components/Auth/Unauthorized";
//import Landing from "./Components/Landing";
import PdfReceipt from "./Components/PdfReceipt";
import BarraLateral from "./Components/Dashboard/BarraLateral";
import BudgetList from "./Components/Budget/BudgetList";
import Works from "./Components/Works/Work";
import ProgressTracker from "./Components/ProgressTracker";
import MaintenanceTracker from "./Components/MaintenanceTracker";
import WorkZoneMap from "./Components/WorkZoneMap"; //  Mapa de obras por zona
import MonthlyInstallations from "./Components/MonthlyInstallations"; // 🆕 Vista de instalaciones mensuales
import CompletedInstallations from "./Components/CompletedInstallations"; // 🆕 Vista de instalaciones completadas (ok final)
import SalesIndicators from "./Components/SalesIndicators"; // 🆕 Indicadores mensuales de ventas
import PumpOutProfit from "./Components/PumpOutProfit"; // 🚽 Ganancia mensual de la Desagotadora
import ShowcasePage from "./Components/Showcase/ShowcasePage"; // 🎬 Portafolio público para ventas
import ShowcaseAdmin from "./Components/Showcase/ShowcaseAdmin"; // 🎬 Panel del portafolio
import ClientList from "./Components/Clients/ClientList"; // 👥 Clientes
import ClientDetail from "./Components/Clients/ClientDetail"; // 👥 Ficha del cliente
import StaffAttendance from "./Components/StaffAttendance"; // 🆕 Vista de asistencia del personal
import StaffActivityDashboard from "./Components/StaffActivity/StaffActivityDashboard"; // 🆕 Monitor de actividad web
import WorkDetail from "./Components/Works/WorkDetail";
import Materiales from "./Components/Materiales";
import MaterialsCheck from "./Components/Seguimiento/WorkStatusManager";
import Notifications from "./Components/Notifications";
//import InstallationForm from "./Components/Works/InstalationForm";
import CreateBudget from "./Components/Budget/CreateBudget";
import ForgotPassword from "./Components/Auth/ForgotPassword";
import ResetPassword from "./Components/Auth/ResetPassword";
import ArchveBudget from "./Components/Budget/ArchiveBudget";
import FileDetail from "./Components/Budget/FileDetail";
import PendingWorks from "./Components/Works/PendingWorks";
import AttachInvoice from "./Components/Seguimiento/AttachInvoice";
import VerImagenes from "./Components/Works/VerImagenes";
import BalanceStats from "./Components/BalanceStats";
import LoadingSpinner from "./Components/LoadingSpinner";
import UploadInitialPay from "./Components/Budget/UploadInitialPay";
import PriceBudgetManagement from "./Components/Budget/PriceBudgetManagement";
import ItemsBudgets from "./Components/Budget/ItemsBudgets";
import EditBudget from "./Components/Budget/EditBudget";
import Summary from "./Components/Summary";
import AccountsReceivable from "./Components/AccountsReceivable";
import GestionBudgets from "./Components/Budget/GestionBudgets";
import FollowUpBudgets from "./Components/Budget/FollowUpBudgets"; // 🔔 Presupuestos en Seguimiento
import CreateLegacyBudget from "./Components/Budget/CreateLegacyBudget";
import FixedExpensesManager from "./Components/FixedExpenses/FixedExpensesManager"; // 🆕 Gastos Fijos
import MonthlyExpensesView from "./Components/MonthlyExpensesView"; // 🆕 Gastos Devengados Mensuales
// 🆕 Importar página de revisión de presupuesto (pública)
import BudgetReviewPage from "./Components/Budget/BudgetReviewPage";
import MaintenanceContractSignPage from "./Components/Works/MaintenanceContractSignPage";
// Importar componentes de la Landing
import LandingClients from "./Components/Landing/LandingClients";
import AboutPage from "./Components/Landing/AboutPage";
import ServicesPage from "./Components/Landing/ServicesPage";
import ATUInstallationPage from "./Components/Landing/ATUInstallationPage";
import RegularInstallationPage from "./Components/Landing/RegularInstallationPage";import SepticReplacementPage from './Components/Landing/SepticReplacementPage';
import DrainFieldPage from './Components/Landing/DrainFieldPage';import InstallationPage from "./Components/Landing/InstallationPage";
import GalleryPage from "./Components/Landing/GalleryPage";
import MaintenancePage from "./Components/Landing/MaintenancePage";
import RepairsPage from "./Components/Landing/RepairsPage";
import ContactPage from "./Components/Landing/ContactPage";
import ThankYou from "./Components/Landing/ThankYou";
import ChangeOrderResponsePage from "./Components/Landing/ChangeOrderResponsePage";
import SimpleWorkApprovalPage from "./Components/Landing/SimpleWorkApprovalPage";
import PrivacyPolicy from "./Components/PrivacyPolicy";
// Importar componentes de Mantenimiento
import MaintenanceList from "./Components/Maintenance/MaintenanceList";
import MaintenanceWorks from "./Components/Maintenance/MaintenanceWorks"; // 🆕 Visitas por zona
import MaintenanceForm from "./pages/MaintenanceForm";
import OwnerMaintenanceView from "./Components/Maintenance/OwnerMaintenanceView";
import LegacyMaintenanceEditor from "./Components/Maintenance/LegacyMaintenanceEditor"; // 🆕 Editor de trabajos legacy
import MaintenanceCalendar from "./Components/Maintenance/MaintenanceCalendar"; // 🆕 Calendario de mantenimiento
import SupplierInvoiceManager from './Components/SupplierInvoices/SupplierInvoiceManager';
// Importar componentes de Bank Accounts
import BankAccountsDashboard from './Components/BankAccounts/BankAccountsDashboard';
import BankAccountDetail from './Components/BankAccounts/BankAccountDetail';
import BankAccountMonthlyReport from './Components/BankAccounts/BankAccountMonthlyReport';
import NewTransactionModal from './Components/BankAccounts/NewTransactionModal';
// Importar componentes de Workers
import WorkerDashboard from "./Components/Workers/WorkerDashboard";
import WorkerWorkUpload from "./Components/Workers/WorkerWorkUpload";
import WorkerMaintenanceDashboard from "./Components/Workers/WorkerMaintenanceDashboard";
import WorkerMaintenanceDetail from "./Components/Workers/WorkerMaintenanceDetail";
import WorkerGeneralExpense from "./Components/Workers/WorkerGeneralExpense";
import SimpleWorkList from "./Components/SimpleWork/SimpleWorkList";
import SimpleWorkDetail from "./Components/SimpleWork/SimpleWorkDetail";
import SimpleWorkTracker from "./Components/SimpleWork/SimpleWorkTracker";
import ClaimList from "./Components/Claims/ClaimList";
import GalleryManager from "./Components/Admin/GalleryManager";
import ClientPortalDashboard from "./Components/ClientPortal/ClientPortalDashboard";
import ClientPortalAdmin from "./Components/ClientPortal/ClientPortalAdmin";
import SalesDashboard from './Components/Sales/SalesDashboard'; // 🆕 Dashboard de ventas
import MarketingCampaigns from './Components/Sales/MarketingCampaigns'; // 🆕 Email marketing campaigns
import NewsletterDashboard from './Components/Newsletter/NewsletterDashboard'; // 🆕 Newsletter system
import SignatureDocumentsDashboard from './Components/SignatureDocuments/SignatureDocumentsDashboard'; // 🆕 Signature documents system
import ReminderBoard from './Components/Reminders/ReminderBoard'; // 🆕 Tablero de tareas por empleado
import NotificationRoutingSettings from './Components/Settings/NotificationRoutingSettings'; // 🆕 Routing de alertas automáticas
import ReminderPopup from './Components/Reminders/ReminderPopup'; // 🆕 Popup de recordatorios
import FloatingMyOrders from './Components/Reminders/FloatingMyOrders'; // 🆕 Panel flotante de órdenes propias
import SalesLeads from './Components/SalesLeads/SalesLeads'; // 🆕 Sales Leads Management
import NewLeadForm from './Components/SalesLeads/NewLeadForm'; // 🆕 New lead form
import KnowledgeBase from './Components/KnowledgeBase/KnowledgeBase'; // 🆕 Base de Conocimiento
import FleetDashboard from './Components/Fleet/FleetDashboard'; // 🆕 Flota y Maquinaria
import FleetAssetDetail from './Components/Fleet/FleetAssetDetail'; // 🆕 Detalle de activo de flota
import AIAssistant from './Components/AIAssistant'; // 🆕 Asistente de IA
import AIPanel from './Components/AI/AIPanel'; // 🤖 Panel lateral de Zurcher AI (Ctrl+K)
import ZurcherChatWidget from './Components/Landing/ZurcherChatWidget'; // 🌐 Asistente virtual para clientes en la landing

// Páginas de marketing donde se muestra el asistente virtual para clientes
const MARKETING_ROUTES = [
  "/", "/about", "/services", "/services/atu-installation", "/services/regular-installation",
  "/services/septic-replacement", "/services/drainfield", "/installation", "/gallery",
  "/maintenance-services", "/repairs", "/contact",
];
import CustomInvoiceList from './Components/CustomInvoices/CustomInvoiceList'; // 🆕 Custom Invoices
import CustomInvoiceBuilder from './Components/CustomInvoices/CustomInvoiceBuilder'; // 🆕 Custom Invoice Builder
import CustomInvoicePublicView from './Components/CustomInvoices/CustomInvoicePublicView'; // 🆕 Public invoice view
import MaintenanceReschedulePage from './Components/Maintenance/MaintenanceReschedulePage'; // 🆕 Página pública reprogramar mantenimiento
import { MaintenanceConfirmPage, MaintenanceRejectPage } from './Components/Maintenance/MaintenanceResponsePage'; // 🆕 Confirmación/rechazo de visita

function App() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const { isAuthenticated, currentStaff } = useSelector((state) => state.auth);
  const [isSessionRestored, setIsSessionRestored] = useState(false);

  useEffect(() => {
    dispatch(restoreSession()).finally(() => setIsSessionRestored(true));
  }, [dispatch]);

  // 🟢 Presencia en tiempo real: unir el socket apenas hay sesión iniciada,
  // sin depender de que el usuario visite la página de Notificaciones.
  // Así el "conectado ahora" del Monitor de Actividad refleja a todo el equipo.
  useEffect(() => {
    if (!isAuthenticated || !currentStaff?.id) return;
    const staffId = currentStaff.id;

    const joinPresence = () => socket.emit("join", staffId);
    joinPresence(); // por si el socket ya estaba conectado
    socket.on("connect", joinPresence); // por si se reconecta (red inestable, etc.)

    return () => {
      socket.off("connect", joinPresence);
      socket.emit("leave", staffId); // logout sin cerrar la pestaña
    };
  }, [isAuthenticated, currentStaff?.id]);

  useEffect(() => {
    // Lista de rutas públicas que no requieren redirección automática
    const publicRoutes = [
      "/", "/about", "/services", "/services/atu-installation", "/services/regular-installation",
      "/services/septic-replacement", "/services/drainfield",
      "/installation", "/gallery", "/maintenance-services", "/repairs", "/contact",
      "/thank-you", "/change-order-response", "/privacy-policy", "/login", "/forgot-password", "/maintenance-form"
    ];
    const isPublicRoute = publicRoutes.some(route =>
      location.pathname === route || 
      location.pathname.startsWith("/reset-password") ||
      location.pathname.startsWith("/client-portal/") ||
      location.pathname.startsWith("/simple-work-approve/") ||
      location.pathname.startsWith("/maintenance-confirm/") ||
      location.pathname.startsWith("/maintenance-reject/")
    );

    // No redirigir automáticamente desde la landing principal
    // Los usuarios usarán el login modal para acceder al dashboard
  }, [isAuthenticated, location.pathname, navigate]);

  if (!isSessionRestored) {
    return <div className="flex items-center justify-center min-h-screen">
      <div className="text-lg">Cargando...</div>
    </div>;
  }

  // Determinar si estamos en una ruta pública de la landing
  const publicLandingRoutes = [
    "/", "/about", "/services", "/services/atu-installation", "/services/regular-installation",
    "/services/septic-replacement", "/services/drainfield",
    "/installation", "/gallery", "/maintenance-services", "/repairs", "/contact",
    "/thank-you", "/change-order-response", "/privacy-policy", "/maintenance-form"
  ];
  const isSimpleWorkApproveRoute = location.pathname.startsWith("/simple-work-approve/");
  const isBudgetReviewRoute = location.pathname.startsWith("/budget-review/");
  const isClientPortalRoute = location.pathname.startsWith("/client-portal/");
  const isInvoicePublicRoute = location.pathname.startsWith("/invoice/");
  const isMaintenanceResponseRoute = location.pathname.startsWith("/maintenance-confirm/") || location.pathname.startsWith("/maintenance-reject/") || location.pathname.startsWith("/maintenance-reschedule");
  const isMaintenanceContractSignRoute = location.pathname.startsWith("/sign-maintenance/");
  const isShowcaseRoute = location.pathname === "/our-work" || location.pathname.startsWith("/our-work/"); // 🎬 Portafolio para clientes
  const isPublicLandingRoute = publicLandingRoutes.includes(location.pathname) || isBudgetReviewRoute || isClientPortalRoute || isSimpleWorkApproveRoute || isInvoicePublicRoute || isMaintenanceResponseRoute || isMaintenanceContractSignRoute || isShowcaseRoute;

  // Determinar si mostrar header y sidebar
  const shouldShowLayout = isAuthenticated && !isPublicLandingRoute;

  return (
    <>
      {shouldShowLayout && <Header />}
      {shouldShowLayout && <ReminderPopup />}
      {shouldShowLayout && <FloatingMyOrders />}
      {shouldShowLayout && ['owner', 'admin', 'recept'].includes(currentStaff?.role) && location.pathname !== '/ai-assistant' && <AIPanel />}
      {MARKETING_ROUTES.includes(location.pathname) && <ZurcherChatWidget />}
      <LoadingSpinner />
      <div className={`flex ${shouldShowLayout ? "pt-16 md:pt-20" : ""} min-h-screen bg-gray-50`}>
        {shouldShowLayout && <BarraLateral />}
        <div id="app-main" className="flex-1 w-full overflow-x-hidden">
          <div className={`w-full max-w-none ${shouldShowLayout ? "px-2 sm:px-4 md:px-6 lg:px-8 py-4 md:py-6" : ""}`}>
            <Routes>
              {/* Rutas públicas */}
              <Route path="/" element={<LandingClients />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/services" element={<ServicesPage />} />
              <Route path="/services/atu-installation" element={<ATUInstallationPage />} />
              <Route path="/services/regular-installation" element={<RegularInstallationPage />} />
              <Route path="/services/septic-replacement" element={<SepticReplacementPage />} />
              <Route path="/services/drainfield" element={<DrainFieldPage />} />
              <Route path="/installation" element={<InstallationPage />} />
              <Route path="/gallery" element={<GalleryPage />} />
              <Route path="/our-work" element={<ShowcasePage />} />
              <Route path="/our-work/:code" element={<ShowcasePage />} />
              <Route path="/maintenance-services" element={<MaintenancePage />} />
              <Route path="/repairs" element={<RepairsPage />} />
              <Route path="/contact" element={<ContactPage />} />

              <Route path="/thank-you" element={<ThankYou />} />
              <Route path="/change-order-response" element={<ChangeOrderResponsePage />} />
              <Route path="/simple-work-approve/:token" element={<SimpleWorkApprovalPage />} />
              <Route path="/privacy-policy" element={<PrivacyPolicy />} />

              {/* 🆕 Ruta pública para revisión de presupuestos */}
              <Route path="/budget-review/:budgetId/:reviewToken" element={<BudgetReviewPage />} />

              {/* 🆕 Ruta pública para firma de contrato de mantenimiento */}
              <Route path="/sign-maintenance/:idWork" element={<MaintenanceContractSignPage />} />

              {/* 🆕 Ruta pública para formulario de mantenimiento (protegida por token en query params) */}
              <Route path="/maintenance-form" element={<MaintenanceForm />} />
              
              {/* 🆕 Ruta pública para portal de clientes (protegida por token) */}
              <Route path="/client-portal/:token" element={<ClientPortalDashboard />} />

              {/* 🆕 Ruta pública para custom invoices (acceso por token) */}
              <Route path="/invoice/:token" element={<CustomInvoicePublicView />} />

              {/* Rutas públicas de mantenimiento (respuesta cliente por email) */}
              <Route path="/maintenance-reschedule" element={<MaintenanceReschedulePage />} />
              <Route path="/maintenance-confirm/:token" element={<MaintenanceConfirmPage />} />
              <Route path="/maintenance-reject/:token" element={<MaintenanceRejectPage />} />

              {/* Rutas privadas */}
              <Route
                path="/dashboard"
                element={
                  <PrivateRoute allowedRoles={["admin", "recept", "owner", "finance", "finance-viewer"]}>
                    <Dashboard />
                  </PrivateRoute>
                }
              />

              {/* Rutas privadas */}
              <Route
                path="/gestionBudgets"
                element={
                  <PrivateRoute allowedRoles={["admin", "recept", "owner", "follow-up", "finance"]}>
                    <GestionBudgets />
                  </PrivateRoute>
                }
              />

              <Route
                path="/progress-tracker"
                element={
                  <PrivateRoute allowedRoles={["admin", "recept", "owner", "finance", "capataz"]}>
                    <ProgressTracker />
                  </PrivateRoute>
                }
              />

              <Route
                path="/maintenance-tracker"
                element={
                  <PrivateRoute allowedRoles={["admin", "recept", "owner", "finance", "capataz"]}>
                    <MaintenanceTracker />
                  </PrivateRoute>
                }
              />

              <Route
                path="/maintenance/zones"
                element={
                  <PrivateRoute allowedRoles={["admin", "recept", "owner", "finance", "capataz"]}>
                    <MaintenanceWorks />
                  </PrivateRoute>
                }
              />

              <Route
                path="/work-zone-map"
                element={
                  <PrivateRoute allowedRoles={["admin", "recept", "owner", "finance", "worker", "capataz"]}>
                    <WorkZoneMap />
                  </PrivateRoute>
                }
              />

              <Route
                path="/monthly-installations"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner", "finance", "worker", "capataz"]}>
                    <MonthlyInstallations />
                  </PrivateRoute>
                }
              />

              <Route
                path="/completed-installations"
                element={
                  <PrivateRoute allowedRoles={["owner"]}>
                    <CompletedInstallations />
                  </PrivateRoute>
                }
              />

              <Route
                path="/staff-attendance"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner", "finance"]}>
                    <StaffAttendance />
                  </PrivateRoute>
                }
              />

              <Route
                path="/staff-activity"
                element={
                  <PrivateRoute allowedRoles={["owner"]}>
                    <StaffActivityDashboard />
                  </PrivateRoute>
                }
              />

              <Route
                path="/sales-indicators"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner", "finance", "finance-viewer"]}>
                    <SalesIndicators />
                  </PrivateRoute>
                }
              />

              {/* 🆕 Dashboard de ventas para sales_rep */}
              <Route
                path="/sales-dashboard"
                element={
                  <PrivateRoute allowedRoles={["sales_rep", "recept", "admin", "owner"]}>
                    <SalesDashboard />
                  </PrivateRoute>
                }
              />

              {/* 🆕 Sales Leads Management */}
              <Route
                path="/sales-leads"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner", "recept", "sales_rep", "follow-up"]}>
                    <SalesLeads />
                  </PrivateRoute>
                }
              />
              <Route
                path="/sales-leads/new"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner", "recept", "sales_rep", "follow-up"]}>
                    <NewLeadForm />
                  </PrivateRoute>
                }
              />

              {/* 🆕 Marketing Campaigns - Email masivo */}
              <Route
                path="/marketing-campaigns"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner"]}>
                    <MarketingCampaigns />
                  </PrivateRoute>
                }
              />

              {/* 🆕 Newsletter System */}
              <Route
                path="/marketing-campaigns/newsletter"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner"]}>
                    <NewsletterDashboard />
                  </PrivateRoute>
                }
              />

              {/* Base de Conocimiento */}
              <Route
                path="/knowledge-base"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner", "recept"]}>
                    <KnowledgeBase />
                  </PrivateRoute>
                }
              />

              <Route
                path="/works"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "recept", "finance", "capataz"]}>
                    <Works />
                  </PrivateRoute>
                }
              />
              <Route
                path="/simple-works"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "recept"]}>
                    <SimpleWorkList />
                  </PrivateRoute>
                }
              />
              <Route
                path="/simple-works/tracker"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "recept"]}>
                    <SimpleWorkTracker />
                  </PrivateRoute>
                }
              />
              <Route
                path="/simple-works/:id"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "recept"]}>
                    <SimpleWorkDetail />
                  </PrivateRoute>
                }
              />
              <Route
                path="/claims"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "recept", "finance", "capataz"]}>
                    <ClaimList />
                  </PrivateRoute>
                }
              />
              <Route
                path="/work/:idWork"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "finance", "recept", "capataz"]}>
                    <WorkDetail />
                  </PrivateRoute>
                }
              />
              <Route
                path="/workCalendar"
                element={
                  <PrivateRoute allowedRoles={["owner", "recept", "admin", "capataz"]}>
                    <PendingWorks />
                  </PrivateRoute>
                }
              />
              {/* <Route
              path="/installation"
              element={
                <PrivateRoute
                  allowedRoles={["owner", "admin", "user", "worker"]}
                >
                  <InstallationForm />
                </PrivateRoute>
              }
            /> */}
              <Route
                path="/materiales"
                element={
                  <PrivateRoute allowedRoles={["owner", "recept"]}>
                    <Materiales />
                  </PrivateRoute>
                }
              />
              <Route
                path="/itemBudget"
                element={
                  <PrivateRoute allowedRoles={["owner", "recept", "admin"]}>
                    <ItemsBudgets />
                  </PrivateRoute>
                }
              />
              <Route
                path="/check"
                element={
                  <PrivateRoute allowedRoles={["owner"]}>
                    <MaterialsCheck />
                  </PrivateRoute>
                }
              />
              <Route
                path="/budgets"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "finance", "recept"]}>
                    <BudgetList />
                  </PrivateRoute>
                }
              />
              <Route
                path="/follow-up-budgets"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "finance", "follow-up"]}>
                    <FollowUpBudgets />
                  </PrivateRoute>
                }
              />
              <Route
                path="/editBudget"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin"]}>
                    <EditBudget />
                  </PrivateRoute>
                }
              />
              <Route
                path="/budgets/edit/:budgetId"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin"]}>
                    <EditBudget />
                  </PrivateRoute>
                }
              />
              <Route
                path="/pdf"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin"]}>
                    <PdfReceipt />
                  </PrivateRoute>
                }
              />
              <Route
                path="/createBudget"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin"]}>
                    <CreateBudget />
                  </PrivateRoute>
                }
              />
              <Route
                path="/create-legacy-budget"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin"]}>
                    <CreateLegacyBudget />
                  </PrivateRoute>
                }
              />
              <Route
                path="/archive"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin"]}>
                    <ArchveBudget />
                  </PrivateRoute>
                }
              />
              <Route path="/archives/:folder/:file" element={<FileDetail />} />

              <Route
                path="/notifications"
                element={
                  <PrivateRoute
                    allowedRoles={["owner", "recept", "worker", "admin"]}
                  >
                    <Notifications />
                  </PrivateRoute>
                }
              />
              <Route
                path="/attachInvoice"
                element={
                  <PrivateRoute allowedRoles={["owner", "recept", "admin", "finance"]}>
                    <AttachInvoice />
                  </PrivateRoute>
                }
              />
              <Route
                path="/balance"
                element={
                  <PrivateRoute allowedRoles={["owner", "finance"]}>
                    <BalanceStats />
                  </PrivateRoute>
                }
              />
              <Route
                path="/fixed-expenses"
                element={
                  <PrivateRoute allowedRoles={["owner", "finance"]}>
                    <FixedExpensesManager />
                  </PrivateRoute>
                }
              />

              <Route
                path="/monthly-expenses"
                element={
                  <PrivateRoute allowedRoles={["owner", "finance"]}>
                    <MonthlyExpensesView />
                  </PrivateRoute>
                }
              />

              {/* Gallery Manager - Solo Owner */}
              <Route
                path="/gallery-manager"
                element={
                  <PrivateRoute allowedRoles={["owner"]}>
                    <GalleryManager />
                  </PrivateRoute>
                }
              />

              {/* Client Portal Admin - Owner y Admin */}
              <Route
                path="/client-portal-admin"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin"]}>
                    <ClientPortalAdmin />
                  </PrivateRoute>
                }
              />

              <Route
                path="/supplier-invoices"
                element={
                  <PrivateRoute allowedRoles={["owner", "finance"]}>
                    <SupplierInvoiceManager />
                  </PrivateRoute>
                }
              />
              <Route
                path="/register"
                element={
                  <PrivateRoute allowedRoles={["owner"]}>
                    <Register />
                  </PrivateRoute>
                }
              />
              <Route
                path="/ver-imagenes/:idWork"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin"]}>
                    <VerImagenes />
                  </PrivateRoute>
                }
              />

              <Route
                path="/initialPay"
                element={
                  <PrivateRoute allowedRoles={["owner", "finance"]}>
                    <UploadInitialPay />
                  </PrivateRoute>
                }
              />

              <Route
                path="/priceBudget"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin"]}>
                    <PriceBudgetManagement />
                  </PrivateRoute>
                }
              />

              <Route
                path="/summary"
                element={
                  <PrivateRoute allowedRoles={["owner", "finance", "finance-viewer"]}>
                    <Summary />
                  </PrivateRoute>
                }
              />

              <Route
                path="/accounts-receivable"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner", "finance"]}>
                    <AccountsReceivable />
                  </PrivateRoute>
                }
              />

              {/* Rutas de Mantenimiento */}
              <Route
                path="/maintenance"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "capataz"]}>
                    <OwnerMaintenanceView />
                  </PrivateRoute>
                }
              />

              {/* 🏦 Rutas de Bank Accounts */}
              <Route
                path="/bank-accounts"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "finance"]}>
                    <BankAccountsDashboard />
                  </PrivateRoute>
                }
              />
              <Route
                path="/bank-accounts/monthly-report"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "finance"]}>
                    <BankAccountMonthlyReport />
                  </PrivateRoute>
                }
              />
              <Route
                path="/bank-accounts/:id"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "finance"]}>
                    <BankAccountDetail />
                  </PrivateRoute>
                }
              />
              <Route
                path="/bank-accounts/new-transaction"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "finance"]}>
                    <NewTransactionModal />
                  </PrivateRoute>
                }
              />

              <Route
                path="/maintenance/works"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "capataz"]}>
                    <MaintenanceList />
                  </PrivateRoute>
                }
              />
              {/* 🆕 Calendario de visitas de mantenimiento */}
              <Route
                path="/maintenance/calendar"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "maintenance"]}>
                    <MaintenanceCalendar />
                  </PrivateRoute>
                }
              />
              <Route
                path="/maintenance/:visitId"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "worker", "maintenance", "capataz"]}>
                    <WorkerMaintenanceDetail />
                  </PrivateRoute>
                }
              />

              {/* 🆕 Ruta para editar trabajos legacy de mantenimiento */}
              <Route
                path="/legacy-maintenance"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner", "maintenance"]}>
                    <LegacyMaintenanceEditor />
                  </PrivateRoute>
                }
              />

              {/* Rutas de Workers */}
              <Route
                path="/worker"
                element={
                  <PrivateRoute allowedRoles={["worker", "owner", "maintenance", "capataz"]}>
                    <WorkerDashboard />
                  </PrivateRoute>
                }
              />
              <Route
                path="/worker/work/:workId"
                element={
                  <PrivateRoute allowedRoles={["worker", "owner", "capataz"]}>
                    <WorkerWorkUpload />
                  </PrivateRoute>
                }
              />
              <Route
                path="/worker/maintenance"
                element={
                  <PrivateRoute allowedRoles={["worker", "maintenance", "owner", "capataz"]}>
                    <WorkerMaintenanceDashboard />
                  </PrivateRoute>
                }
              />
              <Route
                path="/worker/maintenance/:visitId"
                element={
                  <PrivateRoute allowedRoles={["admin", "worker", "maintenance", "owner", "capataz"]}>
                    <WorkerMaintenanceDetail />
                  </PrivateRoute>
                }
              />
              <Route
                path="/worker/general-expense"
                element={
                  <PrivateRoute allowedRoles={["worker", "owner", "capataz"]}>
                    <WorkerGeneralExpense />
                  </PrivateRoute>
                }
              />

              {/* Rutas de autenticación */}
              <Route path="/login" element={<Login />} />
              <Route path="/unauthorized" element={<Unauthorized />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password/:token" element={<ResetPassword />} />


              {/* 🆕 Signature Documents - Firma Electrónica */}
              <Route
                path="/signature-documents"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner", "recept"]}>
                    <SignatureDocumentsDashboard />
                  </PrivateRoute>
                }
              />

              {/* 🆕 Fleet Management - Flota y Maquinaria */}
              <Route
                path="/fleet"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin"]}>
                    <FleetDashboard />
                  </PrivateRoute>
                }
              />
              <Route
                path="/fleet/:id"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin"]}>
                    <FleetAssetDetail />
                  </PrivateRoute>
                }
              />

              {/* 📋 Tablero de tareas por empleado */}
              <Route
                path="/reminders-board"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner", "recept", "finance", "capataz"]}>
                    <ReminderBoard />
                  </PrivateRoute>
                }
              />

              {/* ⚙️ Routing de alertas automáticas */}
              <Route
                path="/notification-routing"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner"]}>
                    <NotificationRoutingSettings />
                  </PrivateRoute>
                }
              />

              {/* 🤖 ZurcherAI - Asistente de inteligencia artificial */}
              <Route
                path="/ai-assistant"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner", "recept"]}>
                    <AIAssistant />
                  </PrivateRoute>
                }
              />

              {/* 👥 Clientes: lista y ficha */}
              <Route
                path="/clients"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "recept", "finance", "finance-viewer"]}>
                    <ClientList />
                  </PrivateRoute>
                }
              />
              <Route
                path="/clients/:id"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "recept", "finance", "finance-viewer"]}>
                    <ClientDetail />
                  </PrivateRoute>
                }
              />

              {/* 🎬 Portafolio para ventas: enlaces para clientes, proyectos y videos */}
              <Route
                path="/showcase-admin"
                element={
                  <PrivateRoute allowedRoles={["owner", "admin", "recept", "sales_rep"]}>
                    <ShowcaseAdmin />
                  </PrivateRoute>
                }
              />

              {/* 🚽 Desagotadora: ganancia mensual */}
              <Route
                path="/pump-out-profit"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner", "finance", "finance-viewer"]}>
                    <PumpOutProfit />
                  </PrivateRoute>
                }
              />

              {/* 🆕 Custom Invoices */}
              <Route
                path="/custom-invoices"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner", "finance", "finance-viewer"]}>
                    <CustomInvoiceList />
                  </PrivateRoute>
                }
              />
              <Route
                path="/custom-invoices/new"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner", "finance"]}>
                    <CustomInvoiceBuilder />
                  </PrivateRoute>
                }
              />
              <Route
                path="/custom-invoices/:id"
                element={
                  <PrivateRoute allowedRoles={["admin", "owner", "finance", "finance-viewer"]}>
                    <CustomInvoiceBuilder />
                  </PrivateRoute>
                }
              />

              {/* Ruta por defecto para 404 */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </div>
        </div>
      </div>
      <ToastContainer
        position="top-right"
        className="mt-16 md:mt-20"
        toastClassName="text-sm"
      />
    </>
  );
}

export default App;
