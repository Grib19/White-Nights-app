import { useState } from "react";
import { createRoot } from "react-dom/client";
import { button, card, input, tabButton } from "./styles";

// Диалог ввода в стиле сайта вместо системного window.prompt
function Dialog({
  title,
  placeholder,
  defaultValue,
  onCancel,
  onSubmit,
}: {
  title: string;
  placeholder?: string;
  defaultValue?: string;
  onCancel: () => void;
  onSubmit: (value: string) => void;
}) {
  const [value, setValue] = useState(defaultValue ?? "");
  return (
    <div
      onClick={onCancel}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.72)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 100 }}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(value);
        }}
        style={{ ...card, marginBottom: 0, width: "min(440px, 100%)" }}
      >
        <b style={{ fontSize: 17 }}>{title}</b>
        <input
          autoFocus
          style={{ ...input, marginTop: 10, marginBottom: 12 }}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          maxLength={500}
        />
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" style={{ ...tabButton(false), padding: "8px 14px" }} onClick={onCancel}>
            Отмена
          </button>
          <button type="submit" style={{ ...button, width: "auto", padding: "8px 16px" }}>
            Отправить
          </button>
        </div>
      </form>
    </div>
  );
}

export function askText(title: string, placeholder = "", defaultValue = ""): Promise<string | null> {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const close = (value: string | null) => {
      root.unmount();
      host.remove();
      resolve(value);
    };
    root.render(
      <Dialog
        title={title}
        placeholder={placeholder}
        defaultValue={defaultValue}
        onCancel={() => close(null)}
        onSubmit={(value) => close(value)}
      />,
    );
  });
}

export function askAlert(message: string): Promise<void> {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const close = () => {
      root.unmount();
      host.remove();
      resolve();
    };
    root.render(
      <div
        onClick={close}
        style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.72)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 100 }}
      >
        <div onClick={(e) => e.stopPropagation()} style={{ ...card, marginBottom: 0, width: "min(440px, 100%)" }}>
          <div style={{ fontSize: 15 }}>{message}</div>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
            <button type="button" style={{ ...button, width: "auto", padding: "8px 16px" }} onClick={close}>
              ОК
            </button>
          </div>
        </div>
      </div>,
    );
  });
}

export function askConfirm(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const close = (value: boolean) => {
      root.unmount();
      host.remove();
      resolve(value);
    };
    root.render(
      <div
        onClick={() => close(false)}
        style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.72)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 100 }}
      >
        <div onClick={(e) => e.stopPropagation()} style={{ ...card, marginBottom: 0, width: "min(440px, 100%)" }}>
          <div style={{ fontSize: 15 }}>{message}</div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
            <button type="button" style={{ ...tabButton(false), padding: "8px 14px" }} onClick={() => close(false)}>
              Отмена
            </button>
            <button type="button" style={{ ...button, width: "auto", padding: "8px 16px" }} onClick={() => close(true)}>
              Подтвердить
            </button>
          </div>
        </div>
      </div>,
    );
  });
}
