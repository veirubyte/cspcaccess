import React, { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import Topbar from './Topbar.jsx';
import CheckinModal from '../Modals/CheckinModal.jsx';
import ReportIncidentModal from '../Modals/ReportIncidentModal.jsx';
import StationDetailModal from '../Modals/StationDetailModal.jsx';
import IncidentDetailModal from '../Modals/IncidentDetailModal.jsx';
import ScheduleFormModal from '../Modals/ScheduleFormModal.jsx';
import { IconAlert, IconClose } from '../../lib/icons.jsx';

export default function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const [deniedBanner, setDeniedBanner] = useState(null);

  useEffect(() => {
    if (location.state?.accessDeniedMessage) {
      setDeniedBanner(location.state.accessDeniedMessage);
      // Clean state so refresh does not re-trigger indefinitely
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location, navigate]);

  return (
    <div className="app">
      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="main">
        <Topbar onOpenMobile={() => setMobileOpen(true)} />

        <main className="content">
          {deniedBanner ? (
            <div className="conflict-alert mb-4" role="alert">
              <IconAlert />
              <div className="flex-1">
                <strong>Access Denied:</strong> {deniedBanner}
              </div>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 24, height: 24 }}
                onClick={() => setDeniedBanner(null)}
                aria-label="Dismiss alert"
              >
                <IconClose />
              </button>
            </div>
          ) : null}

          <Outlet />
        </main>

        <footer className="app-footer">
          <span className="app-footer-brand">&copy; 2026 CSPC A.C.C.E.S.S.</span>
          <span>CCS Computer Laboratory Hub • Camarines Sur Polytechnic Colleges</span>
        </footer>
      </div>

      {/* Shared Modals */}
      <CheckinModal />
      <ReportIncidentModal />
      <StationDetailModal />
      <IncidentDetailModal />
      <ScheduleFormModal />
    </div>
  );
}
