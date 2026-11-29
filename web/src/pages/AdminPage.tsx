import { useEffect, useState } from "react";
import { User, request, roleLabel } from "../api";
import { button, card, colors, input, tabButton } from "../styles";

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

interface Panel {
  users: PanelUser[];
  roles: string[];
  features: { id: string; title: string }[];
  matrix: Record<string, Record<string, number>>;
  stats: Record<string, number>;
  log: { id: number; action: string; details: string; created_at: string; user_name: string }[];
  settings: { admin_user_id: string; storage: string; push: boolean; api: string };
}

type AdminTab = "users" | "matrix" | "stats" | "settings" | "log";

// Панель администратора: доступна только аккаунту из ADMIN_USER_ID
export function AdminPage({ viewer }: { viewer: User }) {
  const [data, setData] = useState<Panel | null>(null);
  const [tab, setTab] = useState<AdminTab>("users");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    try {
      const { status, data: d } = await request("/api/admin/panel");
      if (status === 200) {
        setData(d);
        setErr("");
      } else setErr(d.error ?? "Не удалось загрузить панель");
    } catch {
      setErr("Нет связи с сервером");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function act(path: string, method: string, body: unknown, done: string) {
    const { status, data: d } = await request(path, method, body);
    if (status === 200) {
      setNote(done);
      await load();
    } else {
      setNote("");
      setErr(d.error ?? "Не получилось");
    }
  }

  if (!data) {
    return (
      <section>
        <h2 style={{ marginTop: 0 }}>Панель администратора</h2>
        {err && <p style={{ color: "#ff8a8a" }}>{err}</p>}
      </section>
    );
  }

  const stats: [string, string][] = [
    ["Пользователи", String(data.stats.users)],
    ["Подтверждены", String(data.stats.approved)],
    ["Ждут подтверждения", String(data.stats.pending)],
    ["Посты", String(data.stats.posts)],
    ["Комментарии", String(data.stats.comments)],
    ["Сообщения", String(data.stats.messages)],
    ["Задачи", String(data.stats.tasks)],
    ["Альбомы", String(data.stats.albums)],
    ["Фото", String(data.stats.photos)],
    ["Песни", String(data.stats.songs)],
  ];

  return (
    <section>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>Панель администратора</h2>
        <span style={{ color: colors.gray, fontSize: 13 }}>{viewer.full_name}</span>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        {(
          [
            ["users", "Пользователи"],
            ["matrix", "Права 0/1"],
            ["stats", "Статистика"],
            ["settings", "Настройки"],
            ["log", "Журнал"],
          ] as [AdminTab, string][]
        ).map(([key, title]) => (
          <button key={key} type="button" style={tabButton(tab === key)} onClick={() => setTab(key)}>
            {title}
          </button>
        ))}
      </div>

      {note && <p style={{ color: colors.yellow }}>{note}</p>}
      {err && <p style={{ color: "#ff8a8a" }}>{err}</p>}

      {tab === "users" && (
        <div>
          {data.users.map((u) => (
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
                    onChange={(e) => void act(`/api/admin/users/${u.id}/role`, "POST", { role: e.target.value }, `Роль ${u.full_name} изменена`)}
                  >
                    {data.roles.map((r) => (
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
                      onClick={() => void act(`/api/admin/users/${u.id}/status`, "POST", { status: "approved" }, `${u.full_name}: доступ открыт`)}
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
                          void act(`/api/admin/users/${u.id}/status`, "POST", { status: "rejected" }, `${u.full_name}: доступ закрыт`);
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
                        request(`/api/admin/users/${u.id}/password`, "POST").then(({ status, data: d }) => {
                          if (status === 200) setNote(`Новый пароль для ${u.full_name}: ${d.password}`);
                          else setErr(d.error ?? "Не получилось");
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
      )}

      {tab === "matrix" && (
        <div style={{ ...card, overflowX: "auto" }}>
          <p style={{ color: colors.gray, marginTop: 0, fontSize: 14 }}>
            «1» — роль может пользоваться функцией, «0» — не может. Нажмите на клетку, чтобы переключить.
          </p>
          <table style={{ borderCollapse: "collapse", minWidth: 640 }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", padding: 8, color: colors.gray, fontSize: 13 }}>Функция</th>
                {data.roles.map((r) => (
                  <th key={r} style={{ padding: 8, color: colors.gray, fontSize: 13 }}>
                    {roleLabel(r)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.features.map((f) => (
                <tr key={f.id}>
                  <td style={{ padding: 8, fontSize: 14 }}>{f.title}</td>
                  {data.roles.map((r) => {
                    const on = data.matrix[r]?.[f.id] === 1;
                    return (
                      <td key={r} style={{ padding: 4, textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() =>
                            void act(
                              "/api/admin/permissions",
                              "PUT",
                              { role: r, feature: f.id, allowed: !on },
                              `${roleLabel(r)} / ${f.title}: ${on ? "0" : "1"}`,
                            )
                          }
                          style={{
                            width: 36,
                            height: 30,
                            borderRadius: 8,
                            cursor: "pointer",
                            border: "2px solid #34d399",
                            background: on ? "rgba(52,211,153,0.18)" : "transparent",
                            color: on ? "#34d399" : colors.gray,
                            fontWeight: 700,
                            fontSize: 15,
                          }}
                        >
                          {on ? "1" : "0"}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "stats" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
          {stats.map(([title, value]) => (
            <div key={title} style={{ ...card, marginBottom: 0, padding: 14 }}>
              <div style={{ color: colors.gray, fontSize: 13 }}>{title}</div>
              <div style={{ fontSize: 26, fontWeight: 700 }}>{value}</div>
            </div>
          ))}
        </div>
      )}

      {tab === "settings" && (
        <div style={{ ...card }}>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: `1px solid ${colors.field}` }}>
            <span>Аккаунт администратора</span>
            <b>{data.settings.admin_user_id}</b>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: `1px solid ${colors.field}` }}>
            <span>Хранилище фото</span>
            <b>{data.settings.storage === "yandex" ? "Яндекс Диск" : "Встроенное (KV)"}</b>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: `1px solid ${colors.field}` }}>
            <span>Push-уведомления</span>
            <b>{data.settings.push ? "настроены" : "нет ключей"}</b>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
            <span>API</span>
            <b>{data.settings.api}</b>
          </div>
          <button
            type="button"
            style={{ ...button, width: "auto", padding: "8px 14px", marginTop: 10 }}
            onClick={() => {
              request("/api/push/test", "POST").then(({ status, data: d }) => {
                if (status === 200) setNote(`Тестовое уведомление отправлено (подписок: ${d.subscriptions ?? 1})`);
                else setErr(d.error ?? "Не удалось отправить");
              });
            }}
          >
            Проверить push
          </button>
        </div>
      )}

      {tab === "log" && (
        <div>
          {data.log.length === 0 && <p style={{ color: colors.gray }}>Пока пусто.</p>}
          {data.log.map((l) => (
            <div key={l.id} style={{ ...card, marginBottom: 6, padding: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 }}>
                <b>{l.user_name}</b>
                <span style={{ color: colors.gray }}>{l.created_at.replace("T", " ").slice(0, 16)}</span>
              </div>
              <div style={{ fontSize: 14 }}>
                {l.action}: {l.details}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
