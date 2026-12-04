import React, { createContext, useCallback, useContext, useState } from 'react';
import { IconAlert, IconCheck, IconClose, IconInfo, IconWrench } from '../lib/icons.jsx';

const ToastContext = createContext({
  toast: () => {},
});

let nextToastId = 1;

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);

  const dismiss = useCallback((id) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (type, title, message) => {
      const id = nextToastId++;
      setItems((prev) => [...prev.slice(-4), { id, type, title, message }]);
      setTimeout(() => {
        dismiss(id);
      }, 5200);
    },
    [dismiss]
  );

  const renderIcon = (type) => {
    if (type === 'success') return <IconCheck />;
    if (type === 'danger') return <IconAlert />;
    if (type === 'warning') return <IconWrench />;
    return <IconInfo />;
  };

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {items.map((item) => (
          <div key={item.id} className={`toast ${item.type || 'info'}`}>
            <div className="toast-icon">{renderIcon(item.type)}</div>
            <div className="toast-text">
              <strong>{item.title}</strong>
              {item.message ? <p>{item.message}</p> : null}
            </div>
            <button
              type="button"
              className="toast-dismiss"
              aria-label="Dismiss notification"
              onClick={() => dismiss(item.id)}
            >
              <IconClose />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
