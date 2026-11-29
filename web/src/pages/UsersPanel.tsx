import { useEffect, useState } from "react";
import { request, roleLabel } from "../api";
import { card, colors, input, tabButton } from "../styles";

interface PanelUser {
  id: number;
  email: string;
  phone: string;
  full_name: string;
  role: string;
  status: string;
  created_at: string;
  is_admin: boolean;
}

// Участники и роли: один и тот же блок в «Комсоставе» и в админ-панели
export function UsersPanel() {
  const [users, setUsers] = useState<PanelUser[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    try {
      const { status, data } = await request("/api/committee/users");
      if (status === 200) {
        setUsers(data.users ?? []);
        setRoles(data.roles ?? []);
        setErr("");
      } else setErr(data.error ?? "Не удалось загрузить участников");
    } catch {
      setErr("Нет связи с сервером");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function act(path: string, body: unknown, done: string) {
    const { status, data } = await request(path, "POST", body);
    if (status === 200) {
      setNote(done);
      setErr("");
      await load();
    } else {
      setNote("");
      setErr(data.error ?? "Не получилось");
    }
  }

  if (err && users.length === 0) return <p style={{ color: "#ff8a8a" }}>{err}</p>;

  return (
    <div>
      {note && <p style={{ color: colors.yellow }}>{note}</p>}
      {err && <p style={{ color: "#ff8a8a" }}>{err}</p>}
      {users.map((u) => (
        <div key={u.id} style={{ ...card, marginBottom: 8, padding: 12 }}>
          <div style={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <b>{u.full_name}</b>
              {u.is_admin && <span style={{ color: "#34d399", fontSize: 12 }}> · админ</span>}
              <div style={{ color: colors.gray, fontSize: 13 }}>{u.email}</div>
              <div style={{ color: colors.gray, fontSize: 13 }}>{u.status}</div>
            </div>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13 }}>
              Роль
              <select
                style={{ ...input, marginBottom: 0, width: 170 }}
                value={u.role}
                onChange={(e) => void act(`/api/committee/users/${u.id}/role`, { role: e.target.value }, `Роль ${u.full_name} изменена`)}
              >
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {roleLabel(r)}
                  </option>
                ))}
              </select>
            </label>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "flex-end" }}>
              {u.status !== "approved" && (
                <button
                  type="button"
                  style={{ ...tabButton(false), padding: "6px 10px" }}
                  onClick={() => void act(`/api/committee/users/${u.id}/status`, { status: "approved" }, `${u.full_name}: доступ открыт`)}
                >
                  Подтвердить
                </button>
              )}
              {u.status === "approved" && !u.is_admin && (
                <button
                  type="button"
                  style={{ ...tabButton(false), padding: "6px 10px", color: "#ff8a8a" }}
                  onClick={() => {
                    if (window.confirm(`Заблокировать ${u.full_name}?`)) {
                      void act(`/api/committee/users/${u.id}/status`, { status: "rejected" }, `${u.full_name}: доступ закрыт`);
                    }
                  }}
                >
                  Заблокировать
                </button>
              )}
              <button
                type="button"
                style={{ ...tabButton(false), padding: "6px 10px" }}
                onClick={() => {
                  if (window.confirm(`Сбросить пароль ${u.full_name}? Все его сеансы завершатся.`)) {
                    request(`/api/committee/users/${u.id}/password`, "POST").then(({ status, data }) => {
                      if (status === 200) {
                        setNote(`Новый пароль для ${u.full_name}: ${data.password}`);
                        setErr("");
                      } else setErr(data.error ?? "Не получилось");
                    });
                  }
                }}
              >
                Сбросить пароль
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
