import { useEffect, useState } from "react";
import { User, downloadFile, request, roleLabel } from "../api";
import { askText, askConfirm } from "../PromptDialog";
import { button, card, colors, input, tabButton } from "../styles";
import { UsersPanel } from "./UsersPanel";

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

type AdminTab = "users" | "matrix" | "stats" | "settings" | "log" | "logins" | "errors" | "content" | "tools" | "testing";

interface DayPoint {
  date: string;
  n: number;
}

interface ActivityRangeData {
  users: number;
  seconds: number;
  byUser: { name: string; n: number }[];
  devices: { name: string; n: number }[];
}

interface ActivityData {
  today: ActivityRangeData;
  week: ActivityRangeData;
  month: ActivityRangeData;
  daily: { date: string; users: number; seconds: number }[];
}

interface StatsPayload {
  prev: Record<string, number>;
  summary: Record<string, number>;
  series: Record<string, DayPoint[]>;
  top: Record<string, { name: string; n: number }[]>;
  activity: ActivityData;
}

interface AdminSettingsData {
  server: { api: string; admin_user_id: string; storage: string; push: boolean; ably: boolean; ai: boolean; turn: boolean };
  counts: {
    users: number;
    kvPhotos: number;
    drivePhotos: number;
    subscriptions: number;
    subscribedUsers: number;
    log: number;
    kvFiles: number;
    kvBytes: number;
    aiToday: number;
  };
  d1: { size: number; reads: number; writes: number } | null;
  d1Measure: { size: number; at: string } | null;
  byRole: Record<string, { approved: number; pending: number; rejected: number }>;
  yandex: { connected: boolean; used?: number; total?: number; error?: string };
  last: { user: string | null; post: string | null; message: string | null };
  app: { registration_open: boolean };
}

interface StatCard {
  key: string;
  title: string;
  value: number;
  text: string;
  series?: string;
  rows?: string;
  rowsTitle?: string;
  format?: "time";
  kind?: "visits" | "device" | "timeDay" | "timeWeek" | "timeMonth";
}

// Панель администратора: доступна только аккаунту из ADMIN_USER_ID
export function AdminPage({ viewer }: { viewer: User }) {
  const [data, setData] = useState<Panel | null>(null);
  const [tab, setTab] = useState<AdminTab>("users");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [statsData, setStatsData] = useState<StatsPayload | null>(null);
  const [settingsData, setSettingsData] = useState<AdminSettingsData | null>(null);
  const [detail, setDetail] = useState<StatCard | null>(null);
  const [checkNote, setCheckNote] = useState("");
  const [logins, setLogins] = useState<{ id: number; created_at: string; device: string; name: string; role: string }[]>([]);
  const [errorRows, setErrorRows] = useState<{ id: number; message: string; stack: string | null; url: string | null; created_at: string; name: string | null }[]>([]);
  const [postsList, setPostsList] = useState<{ id: number; body: string; section: string; hidden: number; created_at: string; author_name: string }[]>([]);
  const [songsList, setSongsList] = useState<{ id: string; title: string; author: string }[]>([]);
  const [albumsList, setAlbumsList] = useState<{ id: number; title: string }[]>([]);
  const [infoDocs, setInfoDocs] = useState<{ slug: string; title: string; body: string }[]>([]);
  const [infoSlug, setInfoSlug] = useState("");
  const [infoBody, setInfoBody] = useState("");
  const [presets, setPresets] = useState<{ id: number; name: string }[]>([]);
  const [contentNote, setContentNote] = useState("");
  const [flags, setFlags] = useState<{ id: string; title: string; state: string; created_at: string }[]>([]);
  const [currentVer, setCurrentVer] = useState("0.7");
  const [flagTesters, setFlagTesters] = useState<{ flag_id: string; user_id: number }[]>([]);
  const [flagUsers, setFlagUsers] = useState<{ id: number; full_name: string; role: string }[]>([]);
  const [releases, setReleases] = useState<{ id: number; version: string; title: string; notes: string; flags: string; created_at: string }[]>([]);
  const [releaseDetail, setReleaseDetail] = useState<{ id: number; version: string; title: string; notes: string; flags: string; created_at: string } | null>(null);
  const publishedFlags = flags.filter((f) => f.state === "published");
  const [newFlagId, setNewFlagId] = useState("");
  const [newFlagTitle, setNewFlagTitle] = useState("");
  const [publishTitle, setPublishTitle] = useState("");
  const [publishVersion, setPublishVersion] = useState("");
  const [publishFlags, setPublishFlags] = useState<string[]>([]);
  const [publishNotes, setPublishNotes] = useState<{ text: string; audience: string }[]>([{ text: "", audience: "all" }]);
  const [publishNote, setPublishNote] = useState("");
  const [testUsers, setTestUsers] = useState<{ id: number; full_name: string; email: string; role: string }[]>([]);
  const [permUserId, setPermUserId] = useState("");
  const [permData, setPermData] = useState<{ features: { id: string; title: string }[]; overrides: Record<string, number> } | null>(null);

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

  async function loadStats() {
    try {
      const { status, data: d } = await request("/api/admin/stats");
      if (status === 200) setStatsData(d);
    } catch {
      // статистика не критична для остальной панели
    }
  }

  async function loadSettings() {
    try {
      const { status, data: d } = await request("/api/admin/settings");
      if (status === 200) setSettingsData(d);
      else setErr(d.error ?? "Не удалось загрузить настройки");
    } catch {
      setErr("Нет связи с сервером");
    }
  }

  async function toggleRegistration(on: boolean) {
    const { status, data: d } = await request("/api/admin/settings", "PUT", { registration_open: on });
    if (status === 200) {
      setNote(`Регистрация ${on ? "открыта" : "закрыта"}`);
      setErr("");
      await loadSettings();
    } else setErr(d.error ?? "Не получилось сохранить");
  }

  async function checkYandex() {
    setCheckNote("Проверяю Яндекс Диск…");
    try {
      const { status, data: d } = await request("/api/admin/settings/check-yandex", "POST");
      if (status === 200) setCheckNote(`Яндекс Диск отвечает. Занято ${formatBytes(d.used)} из ${formatBytes(d.total)}.`);
      else setCheckNote(d.error ?? "Диск не ответил");
    } catch {
      setCheckNote("Не удалось связаться с сервером");
    }
  }

  async function recalcStorage() {
    setCheckNote("Пересчитываю хранилище…");
    try {
      const { status, data: d } = await request("/api/admin/settings/recalc-storage", "POST");
      if (status === 200) {
        setCheckNote(`Пересчитано: файлов ${d.files}, занято ${formatBytes(d.bytes)}.`);
        await loadSettings();
      } else setCheckNote(d.error ?? "Не получилось пересчитать");
    } catch {
      setCheckNote("Не удалось связаться с сервером");
    }
  }

  async function checkDb() {
    setCheckNote("Проверяю базу…");
    try {
      const { status, data: d } = await request("/api/admin/settings/check-db", "POST");
      if (status === 200) setCheckNote(`База отвечает за ${d.ms} мс, пользователей: ${d.users}.`);
      else setCheckNote(d.error ?? "База не ответила");
    } catch {
      setCheckNote("Не удалось связаться с сервером");
    }
  }

  useEffect(() => {
    load();
    void loadStats();
  }, []);

  async function loadContent() {
    const [p, s, a, i] = await Promise.all([
      request("/api/admin/posts"),
      request("/api/songs"),
      request("/api/gallery/albums"),
      request("/api/info"),
    ]);
    if (p.status === 200) setPostsList(p.data.posts ?? []);
    if (s.status === 200) setSongsList(s.data.songs ?? []);
    if (a.status === 200) setAlbumsList(a.data.albums ?? []);
    if (i.status === 200) {
      const docs = i.data.docs ?? [];
      setInfoDocs(docs);
      if (docs.length && !infoSlug) {
        setInfoSlug(docs[0].slug);
        const full = await request(`/api/info/${docs[0].slug}`);
        setInfoBody(full.status === 200 ? full.data.doc?.body ?? "" : "");
      }
    }
  }

  async function loadPresets() {
    const { status, data: d } = await request("/api/admin/presets");
    if (status === 200) setPresets(d.presets ?? []);
  }

  async function loadTesting() {
    const [f, r, u] = await Promise.all([
      request("/api/admin/flags"),
      request("/api/admin/releases"),
      request("/api/committee/users"),
    ]);
    if (f.status === 200) {
      setFlags(f.data.flags ?? []);
      setFlagTesters(f.data.testers ?? []);
      setCurrentVer(f.data.version ?? "0.7");
    }
    if (r.status === 200) setReleases(r.data.releases ?? []);
    if (u.status === 200) setFlagUsers(u.data.users ?? []);
  }

  useEffect(() => {
    if (tab === "matrix") {
      request("/api/admin/test-users").then(({ status, data: d }) => {
        if (status === 200) setTestUsers(d.users ?? []);
      });
    }
    if (tab === "testing") void loadTesting();
    if (tab === "content") void loadContent();
    if (tab === "matrix") void loadPresets();
    if (tab === "settings") void loadSettings();
    if (tab === "logins") {
      request("/api/admin/logins").then(({ status, data: d }) => {
        if (status === 200) setLogins(d.logins ?? []);
      });
    }
    if (tab === "errors") {
      request("/api/admin/errors").then(({ status, data: d }) => {
        if (status === 200) setErrorRows(d.errors ?? []);
      });
    }
  }, [tab]);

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

  const s = statsData?.summary ?? {};
  const a = statsData?.activity;
  const cards: StatCard[] = [
    { key: "visits", title: "Заходы сегодня", value: a?.today?.users ?? 0, text: "Уникальных участников за сегодня", kind: "visits" },
    { key: "devices", title: "Устройства", value: a?.month?.devices.length ?? 0, text: "Типов устройств за месяц", kind: "device" },
    { key: "timeDay", title: "Время за день", value: a?.today?.seconds ?? 0, text: "Суммарное время на сайте сегодня", format: "time", kind: "timeDay" },
    { key: "timeWeek", title: "Время за неделю", value: a?.week?.seconds ?? 0, text: "С понедельника", format: "time", kind: "timeWeek" },
    { key: "timeMonth", title: "Время за месяц", value: a?.month?.seconds ?? 0, text: "С 1-го числа", format: "time", kind: "timeMonth" },
    { key: "users", title: "Пользователи", value: s.users ?? 0, text: "Всего аккаунтов в приложении", series: "users" },
    { key: "approved", title: "Подтверждены", value: s.approved ?? 0, text: "Участники с доступом" },
    { key: "pending", title: "Ждут подтверждения", value: s.pending ?? 0, text: "Новые заявки" },
    { key: "rejected", title: "Заблокированы", value: s.rejected ?? 0, text: "Отклонённые и заблокированные" },
    { key: "posts", title: "Посты", value: s.posts ?? 0, text: "Публикации в ленте", series: "posts", rows: "posts" },
    { key: "comments", title: "Комментарии", value: s.comments ?? 0, text: "Комментарии к постам" },
    { key: "messages", title: "Сообщения", value: s.messages ?? 0, text: "Сообщения в чатах", series: "messages", rows: "messages" },
    { key: "chats", title: "Чаты", value: s.chats ?? 0, text: "Личные, группы и общие" },
    { key: "tasks", title: "Задачи", value: s.tasks ?? 0, text: "Всего задач", series: "tasks" },
    { key: "tasksOpen", title: "Задачи в работе", value: s.tasksOpen ?? 0, text: "Ещё не выполнены" },
    { key: "tasksWaiting", title: "Ждут подтверждения", value: s.tasksWaiting ?? 0, text: "Выполнены, но не подтверждены" },
    { key: "tasksDone", title: "Выполнено задач", value: s.tasksDone ?? 0, text: "Подтверждённые задачи", rows: "tasksDone" },
    { key: "albums", title: "Альбомы", value: s.albums ?? 0, text: "Альбомы галереи" },
    { key: "photos", title: "Фото", value: s.photos ?? 0, text: "Фотографии в галерее", series: "photos" },
    { key: "songs", title: "Песни", value: s.songs ?? 0, text: "Аудио в разделе «Музыка»" },
    { key: "reactions", title: "Реакции", value: s.reactions ?? 0, text: "Эмодзи на постах и сообщениях", rows: "reactions", rowsTitle: "Популярность реакций" },
    { key: "votes", title: "Голоса в опросах", value: s.votes ?? 0, text: "Всего голосов" },
    { key: "subtasks", title: "Подпункты задач", value: s.subtasks ?? 0, text: "Пункты внутри задач" },
    { key: "taskComments", title: "Комментарии к задачам", value: s.taskComments ?? 0, text: "Обсуждения задач" },
    { key: "log", title: "Записи журнала", value: s.log ?? 0, text: "Действия в админ-панели" },
  ];

  return (
    <section style={{ maxWidth: 1280 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>Панель администратора</h2>
        <span style={{ color: colors.gray, fontSize: 13 }}>{viewer.full_name}</span>
      </div>
      <div style={{ fontSize: 13, color: "#8aa0b4", margin: "4px 0 14px" }}>Пользователи и управление</div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        {(
          [
            ["users", "Пользователи"],
            ["matrix", "Права 0/1"],
            ["stats", "Статистика"],
            ["settings", "Настройки"],
            ["log", "Журнал"],
            ["logins", "Входы"],
            ["errors", "Ошибки"],
            ["content", "Контент"],
            ["tools", "Инструменты"],
            ["testing", "Тестирование"],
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
          <button
            type="button"
            style={{ ...button, width: "auto", padding: "8px 14px", marginBottom: 10 }}
            onClick={() => {
              downloadFile("/api/admin/export/users.csv", "users.csv").catch(() => setErr("Не удалось скачать CSV"));
            }}
          >
            Скачать пользователей (CSV)
          </button>
          <UsersPanel viewer={viewer} allowImpersonate />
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

          <div style={{ marginTop: 14, borderTop: `1px solid ${colors.field}`, paddingTop: 10 }}>
            <b>Личные права участника</b>
            <div style={{ color: colors.gray, fontSize: 13, marginTop: 2 }}>
              Индивидуальные права для тестового аккаунта: «как у роли», «1» или «0».
            </div>
            <select
              style={{ ...input, marginTop: 6, width: 320 }}
              value={permUserId}
              onChange={(e) => {
                const id = e.target.value;
                setPermUserId(id);
                setPermData(null);
                if (id) {
                  request(`/api/admin/user-permissions/${id}`).then(({ status, data: d }) => {
                    if (status === 200) setPermData(d);
                  });
                }
              }}
            >
              <option value="">Выберите участника</option>
              {testUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name} ({u.email})
                </option>
              ))}
            </select>
            {permData && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 6, marginTop: 8 }}>
                {permData.features.map((f) => {
                  const value = permData.overrides[f.id] === undefined ? "role" : permData.overrides[f.id] ? "1" : "0";
                  return (
                    <label key={f.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", fontSize: 13 }}>
                      {f.title}
                      <select
                        style={{ ...input, width: 120, marginBottom: 0 }}
                        value={value}
                        onChange={(e) => {
                          const v = e.target.value;
                          request(`/api/admin/user-permissions/${permUserId}`, "PUT", {
                            feature: f.id,
                            allowed: v === "role" ? null : v === "1",
                          }).then(({ status }) => {
                            if (status === 200) {
                              request(`/api/admin/user-permissions/${permUserId}`).then(({ data: d }) => setPermData(d));
                            }
                          });
                        }}
                      >
                        <option value="role">Как у роли</option>
                        <option value="1">1</option>
                        <option value="0">0</option>
                      </select>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div style={{ marginTop: 14, borderTop: `1px solid ${colors.field}`, paddingTop: 10 }}>
            <b>Шаблоны прав</b>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "8px 0" }}>
              <button
                type="button"
                style={{ ...tabButton(false), padding: "6px 10px" }}
                onClick={async () => {
                  const name = await askText("Название шаблона", "Например: Боец по умолчанию", "Мой набор");
                  if (!name) return;
                  request("/api/admin/presets", "POST", { name }).then(({ status }) => {
                    if (status === 200) void loadPresets();
                  });
                }}
              >
                Сохранить текущие как шаблон
              </button>
            </div>
            {presets.map((p) => (
              <div key={p.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 0" }}>
                <span>{p.name}</span>
                <span style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    style={{ ...tabButton(false), padding: "4px 10px" }}
                    onClick={async () => {
                      if (await askConfirm(`Применить шаблон «${p.name}»?`))
                        request(`/api/admin/presets/${p.id}/apply`, "POST").then(({ status }) => {
                          if (status === 200) {
                            void load();
                            void loadPresets();
                          }
                        });
                    }}
                  >
                    Применить
                  </button>
                  <button
                    type="button"
                    style={{ ...tabButton(false), padding: "4px 10px", color: "#ff8a8a" }}
                    onClick={() => request(`/api/admin/presets/${p.id}`, "DELETE").then(() => void loadPresets())}
                  >
                    Удалить
                  </button>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "stats" && (
        <>
          {!statsData && <p style={{ color: colors.gray }}>Загружаю статистику…</p>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 10 }}>
            {cards.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setDetail(c)}
                style={{ ...card, marginBottom: 0, padding: 14, textAlign: "left", cursor: "pointer", border: `1px solid ${colors.field}` }}
              >
                <div style={{ color: colors.gray, fontSize: 13 }}>{c.title}</div>
                <div style={{ fontSize: 26, fontWeight: 700 }}>{c.format === "time" ? formatMinutes(c.value) : c.value}</div>
                <div style={{ color: colors.blue, fontSize: 12 }}>подробнее →</div>
              </button>
            ))}
          </div>
        </>
      )}

      {detail && (
        <div
          onClick={() => setDetail(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 60 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ ...card, marginBottom: 0, width: "min(720px, 100%)", maxHeight: "85vh", overflowY: "auto" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <b style={{ fontSize: 18 }}>{detail.title}</b>
              <button type="button" style={{ ...tabButton(false), padding: "4px 10px" }} onClick={() => setDetail(null)}>
                Закрыть
              </button>
            </div>
            <div style={{ fontSize: 40, fontWeight: 700, marginTop: 6 }}>
              {detail.format === "time" ? formatMinutes(detail.value) : detail.value}
            </div>
            <p style={{ color: colors.gray, marginTop: 0 }}>{detail.text}</p>
            {detail.series && statsData?.series[detail.series] && (
              <>
                <div style={{ color: colors.gray, fontSize: 13, marginBottom: 4 }}>За последние 14 дней</div>
                <BarChart series={statsData.series[detail.series]} />
                {statsData.prev?.[detail.series] !== undefined && (
                  <div style={{ color: colors.gray, fontSize: 13, marginTop: 6 }}>
                    Предыдущие 14 дней: <b style={{ color: colors.white }}>{statsData.prev[detail.series]}</b>
                    {statsData.prev[detail.series] > 0 && (
                      <>
                        {" · "}
                        <b style={{ color: changePct(statsData.series[detail.series].reduce((s, p) => s + p.n, 0), statsData.prev[detail.series]) >= 0 ? "#34d399" : "#ef4444" }}>
                          {changePct(statsData.series[detail.series].reduce((s, p) => s + p.n, 0), statsData.prev[detail.series]) > 0 ? "+" : ""}
                          {changePct(statsData.series[detail.series].reduce((s, p) => s + p.n, 0), statsData.prev[detail.series])}%
                        </b>
                      </>
                    )}
                  </div>
                )}
              </>
            )}
            {detail.rows && statsData && statsData.top[detail.rows] && (
              <TopRows
                title={detail.rowsTitle ?? "Топ участников"}
                rows={statsData.top[detail.rows]}
                total={detail.value}
                percent={detail.rows === "reactions"}
              />
            )}

            {detail.kind === "visits" && statsData?.activity && (
              <>
                <div style={{ display: "flex", gap: 16, flexWrap: "wrap", color: colors.gray, fontSize: 14, margin: "10px 0 6px" }}>
                  <span>
                    Сегодня: <b style={{ color: colors.white }}>{statsData.activity.today.users}</b>
                  </span>
                  <span>
                    На этой неделе: <b style={{ color: colors.white }}>{statsData.activity.week.users}</b>
                  </span>
                  <span>
                    В этом месяце: <b style={{ color: colors.white }}>{statsData.activity.month.users}</b>
                  </span>
                </div>
                <div style={{ color: colors.gray, fontSize: 13, marginBottom: 4 }}>Уникальные участники по дням</div>
                <BarChart series={statsData.activity.daily.map((d) => ({ date: d.date, n: d.users }))} />
              </>
            )}

            {detail.kind === "device" && statsData?.activity && (
              <TopRows
                title="Устройства за месяц (по числу участников)"
                rows={statsData.activity.month.devices}
                total={statsData.activity.month.users}
                percent
              />
            )}

            {detail.kind === "timeDay" && statsData?.activity && (
              <TopRows
                title="Время по участникам за сегодня"
                rows={statsData.activity.today.byUser}
                total={statsData.activity.today.seconds}
                percent
                format="time"
              />
            )}

            {detail.kind === "timeWeek" && statsData?.activity && (
              <>
                <div style={{ color: colors.gray, fontSize: 13, margin: "10px 0 4px" }}>Минуты по дням (14 дней)</div>
                <BarChart
                  series={statsData.activity.daily.map((d) => ({ date: d.date, n: Math.round(d.seconds / 60) }))}
                  unit=" мин"
                />
                <TopRows
                  title="Время по участникам за неделю"
                  rows={statsData.activity.week.byUser}
                  total={statsData.activity.week.seconds}
                  percent
                  format="time"
                />
              </>
            )}

            {detail.kind === "timeMonth" && statsData?.activity && (
              <>
                <div style={{ color: colors.gray, fontSize: 13, margin: "10px 0 4px" }}>Минуты по дням (14 дней)</div>
                <BarChart
                  series={statsData.activity.daily.map((d) => ({ date: d.date, n: Math.round(d.seconds / 60) }))}
                  unit=" мин"
                />
                <TopRows
                  title="Время по участникам за месяц"
                  rows={statsData.activity.month.byUser}
                  total={statsData.activity.month.seconds}
                  percent
                  format="time"
                />
              </>
            )}
          </div>
        </div>
      )}

      {tab === "settings" && (
        <div style={{ display: "grid", gap: 12 }}>
          {!settingsData && <p style={{ color: colors.gray }}>Загружаю настройки…</p>}

          {settingsData && (
            <>
              <div style={{ ...card }}>
                <b>Сервер и сервисы</b>
                <Row label="API" value={`${settingsData.server.api} (Cloudflare Workers)`} />
                <Row label="Аккаунт администратора" value={settingsData.server.admin_user_id} />
                <Row label="Хранилище фото" value={settingsData.server.storage === "yandex" ? "Яндекс Диск" : "Встроенное (KV)"} />
                <Row label="Push-уведомления" value={settingsData.server.push ? "ключи заданы" : "ключей нет"} />
                <Row label="Чаты (Ably)" value={settingsData.server.ably ? "подключено" : "ключ не задан"} />
                <Row label="Звонки (TURN)" value={settingsData.server.turn ? "настроены" : "не настроены"} />
                <Row label="Расшифровка (Workers AI)" value={settingsData.server.ai ? "доступна" : "нет привязки"} />
              </div>

              <div style={{ ...card }}>
                <b>Пользователи по ролям</b>
                <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 8 }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: "left", padding: 6, color: colors.gray, fontSize: 13 }}>Роль</th>
                      <th style={{ padding: 6, color: colors.gray, fontSize: 13 }}>Подтверждены</th>
                      <th style={{ padding: 6, color: colors.gray, fontSize: 13 }}>Ждут</th>
                      <th style={{ padding: 6, color: colors.gray, fontSize: 13 }}>Заблокированы</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(settingsData.byRole).map(([role, c]) => (
                      <tr key={role} style={{ borderTop: `1px solid ${colors.field}` }}>
                        <td style={{ padding: 6 }}>{roleLabel(role)}</td>
                        <td style={{ padding: 6, textAlign: "center" }}>{c.approved}</td>
                        <td style={{ padding: 6, textAlign: "center" }}>{c.pending}</td>
                        <td style={{ padding: 6, textAlign: "center" }}>{c.rejected}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ ...card }}>
                <b>Хранилище и объём</b>
                {settingsData.yandex.connected && !settingsData.yandex.error && (
                  <LimitBar
                    label="Яндекс Диск"
                    used={settingsData.yandex.used ?? 0}
                    total={settingsData.yandex.total ?? 0}
                  />
                )}
                <Row
                  label="Яндекс Диск"
                  value={
                    settingsData.yandex.connected
                      ? settingsData.yandex.error
                        ? settingsData.yandex.error
                        : `${formatBytes(settingsData.yandex.used ?? 0)} из ${formatBytes(settingsData.yandex.total ?? 0)}`
                      : "токен не задан, фото хранятся в приложении"
                  }
                />
                <Row label="Фото в приложении (KV)" value={String(settingsData.counts.kvPhotos)} />
                <Row label="Фото на Яндекс Диске" value={String(settingsData.counts.drivePhotos)} />
                <Row label="Всего пользователей" value={String(settingsData.counts.users)} />
                <Row label="Записей в журнале" value={String(settingsData.counts.log)} />
              </div>

              <div style={{ ...card }}>
                <b>Лимиты и остаток</b>

                {settingsData.yandex.connected && !settingsData.yandex.error ? (
                  <LimitBar label="Яндекс Диск (бесплатный тариф)" used={settingsData.yandex.used ?? 0} total={settingsData.yandex.total ?? 0} />
                ) : (
                  <Row label="Яндекс Диск" value="не подключён" />
                )}

                <LimitBar
                  label="Встроенное хранилище (KV)"
                  used={settingsData.counts.kvBytes}
                  total={1024 * 1024 * 1024}
                />
                <Row label="Файлов в KV" value={String(settingsData.counts.kvFiles)} />

                {settingsData.d1 ? (
                  <>
                    <LimitBar label="База данных (D1)" used={settingsData.d1.size} total={5 * 1024 * 1024 * 1024} />
                    <Row label="Запросы к базе за 24 часа" value={`чтение ${settingsData.d1.reads} · запись ${settingsData.d1.writes}`} />
                  </>
                ) : settingsData.d1Measure ? (
                  <>
                    <LimitBar label="База данных (D1)" used={settingsData.d1Measure.size} total={5 * 1024 * 1024 * 1024} />
                    <Row label="Последний замер" value={whenText(settingsData.d1Measure.at)} />
                    <Row label="Как обновить" value="пересчёт снимается скриптом tools/measure-d1.ps1" />
                  </>
                ) : (
                  <>
                    <Row label="База данных (D1)" value="лимит 5 ГБ · размер ещё не замерен" />
                    <Row label="Как включить" value="запустите tools/measure-d1.ps1 или задайте CF_API_TOKEN" />
                  </>
                )}

                <Row label="Workers AI (расшифровка)" value={`лимит 10 000 нейронов в день · расшифровок сегодня: ${settingsData.counts.aiToday}`} />
                <Row label="Запросы к API" value="лимит 100 000 в день · точный расход — в панели Cloudflare" />


              </div>

              <div style={{ ...card }}>
                <b>Push-уведомления</b>
                <Row label="Подписок в браузерах" value={String(settingsData.counts.subscriptions)} />
                <Row label="Участников с подпиской" value={String(settingsData.counts.subscribedUsers)} />
                <button
                  type="button"
                  style={{ ...button, width: "auto", padding: "8px 14px", marginTop: 8 }}
                  onClick={() => {
                    request("/api/push/test", "POST").then(({ status, data: d }) => {
                      if (status === 200) setNote(`Тестовое уведомление отправлено (подписок: ${d.subscriptions ?? 1})`);
                      else setNote(d.error ?? "Не удалось отправить");
                    });
                  }}
                >
                  Проверить push
                </button>
              </div>

              <div style={{ ...card }}>
                <b>Последняя активность</b>
                <Row label="Регистрация" value={whenText(settingsData.last.user)} />
                <Row label="Пост" value={whenText(settingsData.last.post)} />
                <Row label="Сообщение" value={whenText(settingsData.last.message)} />
              </div>

              <div style={{ ...card }}>
                <b>Приложение</b>
                <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 0" }}>
                  <span>
                    Регистрация открыта
                    <div style={{ color: colors.gray, fontSize: 13 }}>Если выключить, новые заявки не принимаются.</div>
                  </span>
                  <input
                    type="checkbox"
                    checked={settingsData.app.registration_open}
                    onChange={(e) => void toggleRegistration(e.target.checked)}
                  />
                </label>
              </div>

              <div style={{ ...card }}>
                <b>Проверки</b>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                  <button type="button" style={{ ...button, width: "auto", padding: "8px 14px" }} onClick={() => void checkYandex()}>
                    Проверить Яндекс Диск
                  </button>
                  <button type="button" style={{ ...button, width: "auto", padding: "8px 14px" }} onClick={() => void checkDb()}>
                    Проверить базу
                  </button>
                  <button type="button" style={{ ...button, width: "auto", padding: "8px 14px" }} onClick={() => void recalcStorage()}>
                    Пересчитать хранилище
                  </button>
                </div>
                {checkNote && <p style={{ color: colors.yellow, marginBottom: 0 }}>{checkNote}</p>}
              </div>
            </>
          )}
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
      {tab === "logins" && (
        <div>
          {logins.length === 0 && <p style={{ color: colors.gray }}>Пока нет записей.</p>}
          {logins.map((l) => (
            <div key={l.id} style={{ ...card, marginBottom: 6, padding: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 }}>
                <b>{l.name}</b>
                <span style={{ color: colors.gray }}>{whenText(l.created_at)}</span>
              </div>
              <div style={{ fontSize: 13, color: colors.gray }}>{l.device}</div>
            </div>
          ))}
        </div>
      )}

      {tab === "errors" && (
        <div>
          <button
            type="button"
            style={{ ...button, width: "auto", padding: "8px 14px", marginBottom: 10 }}
            onClick={() => {
              request("/api/admin/errors", "DELETE").then(({ status }) => {
                if (status === 200) setErrorRows([]);
              });
            }}
          >
            Очистить список
          </button>
          {errorRows.length === 0 && <p style={{ color: colors.gray }}>Ошибок нет.</p>}
          {errorRows.map((e) => (
            <div key={e.id} style={{ ...card, marginBottom: 6, padding: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 }}>
                <b>{e.name ?? "Гость"}</b>
                <span style={{ color: colors.gray }}>{whenText(e.created_at)}</span>
              </div>
              <div style={{ fontSize: 14 }}>{e.message}</div>
              {e.url && <div style={{ fontSize: 12, color: colors.gray }}>{e.url}</div>}
              {e.stack && <pre style={{ fontSize: 11, color: colors.gray, whiteSpace: "pre-wrap", margin: "4px 0 0" }}>{e.stack.slice(0, 600)}</pre>}
            </div>
          ))}
        </div>
      )}

      {tab === "content" && (
        <div style={{ display: "grid", gap: 12 }}>
          <div style={{ ...card }}>
            <b>Посты</b>
            {postsList.length === 0 && <p style={{ color: colors.gray }}>Постов нет.</p>}
            {postsList.map((p) => (
              <div key={p.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 0", borderBottom: `1px solid ${colors.field}` }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, color: colors.gray }}>
                    {p.author_name} · {whenText(p.created_at)} {p.section === "important" ? "· Важное" : ""}
                  </div>
                  <div style={{ fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 520 }}>
                    {p.body || "(без текста)"}
                  </div>
                </div>
                <button
                  type="button"
                  style={{ ...tabButton(false), padding: "4px 10px", flexShrink: 0 }}
                  onClick={() =>
                    request(`/api/admin/posts/${p.id}/hide`, "POST", { hidden: p.hidden !== 1 }).then(({ status }) => {
                      if (status === 200) void loadContent();
                    })
                  }
                >
                  {p.hidden === 1 ? "Показать" : "Скрыть"}
                </button>
              </div>
            ))}
          </div>

          <div style={{ ...card }}>
            <b>Музыка</b>
            {songsList.length === 0 && <p style={{ color: colors.gray }}>Песен нет.</p>}
            {songsList.map((s) => (
              <div key={s.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "6px 0", borderBottom: `1px solid ${colors.field}` }}>
                <span>
                  {s.title} <span style={{ color: colors.gray }}>{s.author}</span>
                </span>
                <span style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    style={{ ...tabButton(false), padding: "4px 10px" }}
                    onClick={async () => {
                      const title = await askText("Новое название", "", s.title);
                      if (title === null) return;
                      const author = (await askText("Автор", "", s.author)) ?? s.author;
                      request(`/api/songs/${s.id}`, "PATCH", { title, author }).then(({ status }) => {
                        if (status === 200) void loadContent();
                      });
                    }}
                  >
                    Изменить
                  </button>
                  <button
                    type="button"
                    style={{ ...tabButton(false), padding: "4px 10px", color: "#ff8a8a" }}
                    onClick={async () => {
                      if (await askConfirm(`Удалить «${s.title}»?`))
                        request(`/api/songs/${s.id}`, "DELETE").then(({ status }) => {
                          if (status === 200) void loadContent();
                        });
                    }}
                  >
                    Удалить
                  </button>
                </span>
              </div>
            ))}
          </div>

          <div style={{ ...card }}>
            <b>Галерея</b>
            {albumsList.length === 0 && <p style={{ color: colors.gray }}>Альбомов нет.</p>}
            {albumsList.map((a) => (
              <div key={a.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "6px 0", borderBottom: `1px solid ${colors.field}` }}>
                <span>{a.title}</span>
                <button
                  type="button"
                  style={{ ...tabButton(false), padding: "4px 10px", color: "#ff8a8a" }}
                  onClick={async () => {
                    if (await askConfirm(`Удалить альбом «${a.title}» со всеми фото?`))
                      request(`/api/gallery/albums/${a.id}`, "DELETE").then(({ status }) => {
                        if (status === 200) void loadContent();
                      });
                  }}
                >
                  Удалить
                </button>
              </div>
            ))}
          </div>

          <div style={{ ...card }}>
            <b>Информация</b>
            <select
              style={{ ...input, marginTop: 6 }}
              value={infoSlug}
              onChange={(e) => {
                const slug = e.target.value;
                setInfoSlug(slug);
                setInfoBody("");
                request(`/api/info/${slug}`).then(({ status, data: d }) => {
                  if (status === 200) setInfoBody(d.doc?.body ?? "");
                });
              }}
            >
              {infoDocs.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.title}
                </option>
              ))}
            </select>
            <textarea
              style={{ ...input, minHeight: 160, fontFamily: "inherit" }}
              value={infoBody}
              onChange={(e) => setInfoBody(e.target.value)}
            />
            <button
              type="button"
              style={{ ...button, width: "auto", padding: "8px 14px" }}
              onClick={() =>
                request(`/api/info/${infoSlug}`, "PUT", { body: infoBody }).then(({ status, data: d }) => {
                  setContentNote(status === 200 ? "Сохранено" : d.error ?? "Не удалось сохранить");
                })
              }
            >
              Сохранить раздел
            </button>
            {contentNote && <p style={{ color: colors.yellow }}>{contentNote}</p>}
          </div>
        </div>
      )}

      {releaseDetail && (
        <div
          onClick={() => setReleaseDetail(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 70 }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ ...card, marginBottom: 0, width: "min(640px, 100%)", maxHeight: "85vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
              <b style={{ fontSize: 18 }}>Версия {releaseDetail.version}</b>
              <button type="button" style={{ ...tabButton(false), padding: "4px 10px" }} onClick={() => setReleaseDetail(null)}>
                Закрыть
              </button>
            </div>
            <div style={{ fontSize: 14, marginTop: 2 }}>{releaseDetail.title}</div>
            <div style={{ color: colors.gray, fontSize: 13 }}>{whenText(releaseDetail.created_at)}</div>

            <div style={{ marginTop: 10, fontWeight: 700 }}>Что добавлено</div>
            <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
              {(JSON.parse(releaseDetail.notes || "[]") as { text: string; audience: string }[]).map((n, i) => (
                <li key={i} style={{ fontSize: 14, marginBottom: 4 }}>
                  {n.text} {n.audience && n.audience !== "all" ? <span style={{ color: colors.gray }}>({n.audience})</span> : null}
                </li>
              ))}
            </ul>

            <div style={{ marginTop: 10, fontWeight: 700 }}>Функции версии</div>
            {(() => {
              const ids = JSON.parse(releaseDetail.flags || "[]") as string[];
              if (ids.length === 0) return <div style={{ color: colors.gray, fontSize: 14 }}>Флаги не отмечены.</div>;
              return (
                <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                  {ids.map((id) => (
                    <li key={id} style={{ fontSize: 14 }}>
                      {flags.find((f) => f.id === id)?.title ?? id} <span style={{ color: colors.gray }}>({id})</span>
                    </li>
                  ))}
                </ul>
              );
            })()}
          </div>
        </div>
      )}

      {tab === "tools" && (
        <div style={{ ...card }}>
          <b>Резервная копия</b>
          <p style={{ color: colors.gray, fontSize: 14 }}>
            Скачивается JSON с пользователями, постами, комментариями, задачами, альбомами, песнями, текстами, правами и настройками.
            Восстановление применяет настройки, права и тексты «Информации».
          </p>
          <button
            type="button"
            style={{ ...button, width: "auto", padding: "8px 14px", marginBottom: 10 }}
            onClick={() => void downloadFile("/api/admin/backup", "backup.json").catch(() => setContentNote("Не удалось скачать"))}
          >
            Скачать резервную копию
          </button>
          <div style={{ fontSize: 14, marginBottom: 6 }}>Восстановить из файла</div>
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              file.text().then(async (text) => {
                try {
                  const data = JSON.parse(text);
                  const res = await request("/api/admin/restore", "POST", data);
                  setContentNote(res.status === 200 ? `Восстановлено записей: ${res.data.restored}` : res.data.error ?? "Ошибка");
                } catch {
                  setContentNote("Файл не похож на резервную копию");
                }
              });
            }}
          />
          {contentNote && <p style={{ color: colors.yellow }}>{contentNote}</p>}
        </div>
      )}

      {tab === "testing" && (
        <div style={{ display: "grid", gap: 12 }}>
          <div style={{ ...card }}>
            <b>Текущая версия сайта: {currentVer}</b>
            <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              <input style={{ ...input, marginBottom: 0, width: 120 }} value={currentVer} onChange={(e) => setCurrentVer(e.target.value)} />
              <button
                type="button"
                style={{ ...button, width: "auto", padding: "8px 14px" }}
                onClick={() =>
                  request("/api/admin/settings", "PUT", { app_version: currentVer }).then(({ status }) => {
                    if (status === 200) setPublishNote(`Текущая версия: ${currentVer}`);
                  })
                }
              >
                Сохранить версию
              </button>
            </div>
            <div style={{ color: colors.gray, fontSize: 13, marginTop: 4 }}>
              Следующая версия при публикации: {(() => {
                const m = currentVer.match(/^(\d+)\.(\d+)/);
                if (!m) return "—";
                let major = Number(m[1]);
                let minor = Number(m[2]) + 1;
                if (minor >= 10) {
                  major += 1;
                  minor = 0;
                }
                return `${major}.${minor}`;
              })()}
            </div>
          </div>

          <div style={{ ...card }}>
            <b>Новый флаг функции</b>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
              <input style={{ ...input, marginBottom: 0, width: 190 }} placeholder="код, например tasks_v2" value={newFlagId} onChange={(e) => setNewFlagId(e.target.value)} />
              <input style={{ ...input, marginBottom: 0, width: 260 }} placeholder="Название" value={newFlagTitle} onChange={(e) => setNewFlagTitle(e.target.value)} />
              <button
                type="button"
                style={{ ...button, width: "auto", padding: "8px 14px" }}
                onClick={() =>
                  request("/api/admin/flags", "POST", { id: newFlagId, title: newFlagTitle }).then(({ status, data: d }) => {
                    if (status === 200) {
                      setNewFlagId("");
                      setNewFlagTitle("");
                      void loadTesting();
                    } else setPublishNote(d.error ?? "Не получилось");
                  })
                }
              >
                Создать
              </button>
            </div>
          </div>

          <div style={{ ...card }}>
            <b>Флаги функций</b>
            <p style={{ color: colors.gray, fontSize: 13, marginTop: 4 }}>
              «Выключено» — не видит никто; «Тестирование» — только ты и отмеченные тестировщики; «Опубликовано» — все.
            </p>
            {flags.filter((f) => f.state !== "published").map((f) => (
              <div key={f.id} style={{ borderTop: `1px solid ${colors.field}`, padding: "8px 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <div>
                    <b>{f.title}</b> <span style={{ color: colors.gray, fontSize: 12 }}>{f.id}</span>
                  </div>
                  <select
                    style={{ ...input, width: 170, marginBottom: 0 }}
                    value={f.state}
                    onChange={(e) =>
                      request(`/api/admin/flags/${f.id}`, "PUT", { state: e.target.value }).then(({ status }) => {
                        if (status === 200) void loadTesting();
                      })
                    }
                  >
                    <option value="off">Выключено</option>
                    <option value="testing">Тестирование</option>
                    <option value="published">Опубликовано</option>
                  </select>
                </div>
                {f.state !== "published" && (
                  <div style={{ marginTop: 6 }}>
                    <div style={{ color: colors.gray, fontSize: 13 }}>Тестировщики:</div>
                    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 4 }}>
                      {flagUsers.map((u) => {
                        const on = flagTesters.some((t) => t.flag_id === f.id && t.user_id === u.id);
                        return (
                          <label key={u.id} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13 }}>
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={(e) =>
                                request(`/api/admin/flags/${f.id}/testers`, "POST", { user_id: u.id, enabled: e.target.checked }).then(({ status }) => {
                                  if (status === 200) void loadTesting();
                                })
                              }
                            />
                            {u.full_name}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {publishedFlags.length > 0 && (
            <div style={{ ...card }}>
              <b>Опубликованные</b>
              <p style={{ color: colors.gray, fontSize: 13, marginTop: 2 }}>
                Эти функции уже на сайте, поэтому в тестировании их нет.
              </p>
              {publishedFlags.map((f) => (
                <div key={f.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 0", fontSize: 13 }}>
                  <span>
                    {f.title} <span style={{ color: colors.gray }}>({f.id})</span>
                  </span>
                  <button
                    type="button"
                    style={{ ...tabButton(false), padding: "4px 10px" }}
                    onClick={() =>
                      request(`/api/admin/flags/${f.id}`, "PUT", { state: "testing" }).then(({ status }) => {
                        if (status === 200) void loadTesting();
                      })
                    }
                  >
                    Вернуть в тестирование
                  </button>
                </div>
              ))}
            </div>
          )}

          <div style={{ ...card }}>
            <b>Опубликовать новую версию</b>
            <div style={{ color: colors.gray, fontSize: 13, marginTop: 4 }}>
              Номер версии: оставь пустым — будет 1.N по порядку публикаций, или впиши свой.
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
              <input style={{ ...input, marginBottom: 0, width: 120 }} placeholder="версия (пусто — авто)" value={publishVersion} onChange={(e) => setPublishVersion(e.target.value)} />
              <input style={{ ...input, marginBottom: 0, width: 320 }} placeholder="Заголовок, например «Обновление 1.4»" value={publishTitle} onChange={(e) => setPublishTitle(e.target.value)} />
            </div>

            <div style={{ marginTop: 10, color: colors.gray, fontSize: 13 }}>Функции в этой версии:</div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 4 }}>
              {flags.filter((f) => f.state !== "published").map((f) => (
                <label key={f.id} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={publishFlags.includes(f.id)}
                    onChange={(e) =>
                      setPublishFlags((cur) => (e.target.checked ? [...cur, f.id] : cur.filter((x) => x !== f.id)))
                    }
                  />
                  {f.title}
                </label>
              ))}
            </div>

            <div style={{ marginTop: 10, color: colors.gray, fontSize: 13 }}>Что нового:</div>
            {publishNotes.map((n, i) => (
              <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
                <input
                  style={{ ...input, marginBottom: 0, flex: 1, minWidth: 220 }}
                  placeholder="Пункт описания"
                  value={n.text}
                  onChange={(e) => setPublishNotes((cur) => cur.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                />
                <select
                  style={{ ...input, width: 170, marginBottom: 0 }}
                  value={n.audience}
                  onChange={(e) => setPublishNotes((cur) => cur.map((x, j) => (j === i ? { ...x, audience: e.target.value } : x)))}
                >
                  <option value="all">Всем</option>
                  <option value="committee">Комсоставу</option>
                  <option value="master">Мастерам</option>
                  <option value="commissar">Комиссарам</option>
                  <option value="commander">Командирам</option>
                  <option value="fighter">Бойцам</option>
                  <option value="candidate">Кандидатам</option>
                  <option value="press">Пресруку</option>
                </select>
                <button type="button" style={{ ...tabButton(false), padding: "4px 10px" }} onClick={() => setPublishNotes((cur) => cur.filter((_, j) => j !== i))}>
                  Убрать
                </button>
              </div>
            ))}
            <button type="button" style={{ ...tabButton(false), padding: "6px 10px" }} onClick={() => setPublishNotes((cur) => [...cur, { text: "", audience: "all" }])}>
              Добавить пункт
            </button>

            <div style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}>
              <button
                type="button"
                style={{ ...button, width: "auto", padding: "8px 16px" }}
                onClick={() =>
                  request("/api/admin/releases", "POST", {
                    version: publishVersion.trim(),
                    title: publishTitle.trim(),
                    flag_ids: publishFlags,
                    notes: publishNotes.filter((n) => n.text.trim()),
                  }).then(({ status, data: d }) => {
                    if (status === 200) {
                      setPublishNote(`Версия ${d.version} опубликована`);
                      setPublishTitle("");
                      setPublishVersion("");
                      setPublishFlags([]);
                      setPublishNotes([{ text: "", audience: "all" }]);
                      void loadTesting();
                    } else setPublishNote(d.error ?? "Не получилось");
                  })
                }
              >
                Опубликовать версию
              </button>
              {publishNote && <span style={{ color: colors.yellow, fontSize: 14 }}>{publishNote}</span>}
            </div>
          </div>

          <div style={{ ...card }}>
            <b>История версий</b>
            {releases.length === 0 && <p style={{ color: colors.gray }}>Публикаций ещё нет.</p>}
            {releases.map((r) => {
              let notes: { text: string; audience: string }[] = [];
              try {
                notes = JSON.parse(r.notes);
              } catch {
                notes = [];
              }
              return (
                <div
                  key={r.id}
                  onClick={() => setReleaseDetail(r)}
                  style={{ borderTop: `1px solid ${colors.field}`, padding: "6px 0", cursor: "pointer" }}
                >
                  <b>версия {r.version}</b> · {r.title} <span style={{ color: colors.gray, fontSize: 12 }}>{whenText(r.created_at)}</span>
                  <div style={{ color: colors.blue, fontSize: 12 }}>подробнее →</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

    </section>
  );
}

// Столбчатый график за 14 дней: подписи значений, сетка, итоги
function BarChart({ series, unit = "" }: { series: { date: string; n: number }[]; unit?: string }) {
  const total = series.reduce((sum, p) => sum + p.n, 0);
  const max = Math.max(0, ...series.map((p) => p.n));
  const peak = series.find((p) => p.n === max);

  if (total === 0) {
    return (
      <div style={{ ...card, color: colors.gray, padding: 18, textAlign: "center" }}>
        За последние 14 дней данных нет.
      </div>
    );
  }

  // Красивый верх шкалы: 1, 2, 5, 10, 20, 50...
  const niceMax = (v: number): number => {
    if (v <= 1) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const f = v / p;
    const m = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
    return m * p;
  };
  const top = niceMax(max);
  const w = 680;
  const h = 230;
  const padL = 42;
  const padR = 8;
  const padT = 18;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const gap = 5;
  const bw = (plotW - gap * (series.length - 1)) / series.length;
  const yOf = (v: number) => padT + plotH - (v / top) * plotH;
  const gridValues = [0, top / 4, top / 2, (top * 3) / 4, top];

  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "auto", display: "block" }}>
        {gridValues.map((v) => (
          <g key={v}>
            <line x1={padL} x2={w - padR} y1={yOf(v)} y2={yOf(v)} stroke="#1e3a5f" strokeWidth="1" strokeDasharray="3 4" />
            <text x={padL - 6} y={yOf(v) + 4} fontSize="10" fill="#94a3b8" textAnchor="end">
              {Math.round(v)}
            </text>
          </g>
        ))}

        {series.map((p, idx) => {
          const x = padL + idx * (bw + gap);
          const barH = (p.n / top) * plotH;
          const isToday = idx === series.length - 1;
          return (
            <g key={p.date}>
              <rect
                x={x}
                y={padT + plotH - barH}
                width={bw}
                height={barH}
                rx={3}
                fill={isToday ? "#facc15" : "#34d399"}
                opacity={p.n === 0 ? 0.18 : 0.9}
              >
                <title>{`${p.date}: ${p.n}`}</title>
              </rect>
              {p.n > 0 && (
                <text x={x + bw / 2} y={padT + plotH - barH - 4} fontSize="10" fill="#e2e8f0" textAnchor="middle">
                  {p.n}
                </text>
              )}
              <text x={x + bw / 2} y={h - 14} fontSize="9" fill="#94a3b8" textAnchor="middle">
                {`${p.date.slice(8, 10)}.${p.date.slice(5, 7)}`}
              </text>
            </g>
          );
        })}

        <line x1={padL} x2={w - padR} y1={padT + plotH} y2={padT + plotH} stroke="#94a3b8" strokeWidth="1" />
      </svg>

      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", color: colors.gray, fontSize: 13, marginTop: 4 }}>
        <span>
          Всего за 14 дней: <b style={{ color: colors.white }}>{total}{unit}</b>
        </span>
        <span>
          В среднем за день: <b style={{ color: colors.white }}>{(total / series.length).toFixed(1)}</b>
        </span>
        <span>
          Максимум за день: <b style={{ color: colors.white }}>{max}</b>
          {peak && ` (${peak.date.slice(8, 10)}.${peak.date.slice(5, 7)})`}
        </span>
        <span style={{ color: "#facc15" }}>жёлтый столбик — сегодня</span>
      </div>
    </div>
  );
}

// Список с полосками: топ участников или популярность реакций
function TopRows({
  title,
  rows,
  total,
  percent,
  format,
}: {
  title: string;
  rows: { name: string; n: number }[];
  total: number;
  percent?: boolean;
  format?: "time";
}) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <>
      <div style={{ color: colors.gray, fontSize: 13, margin: "10px 0 4px" }}>{title}</div>
      {rows.length === 0 && <div style={{ color: colors.gray }}>Пока нет данных.</div>}
      {rows.map((r, i) => {
        const pct = total > 0 ? Math.round((r.n / total) * 100) : 0;
        return (
          <div key={r.name} style={{ padding: "5px 0", borderBottom: `1px solid ${colors.field}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14 }}>
              <span>
                {i + 1}. {r.name}
              </span>
              <b>
                {format === "time" ? formatMinutes(r.n) : r.n}
                {percent && total > 0 ? ` · ${pct}%` : ""}
              </b>
            </div>
            <div style={{ height: 6, background: colors.field, borderRadius: 3, marginTop: 3 }}>
              <div style={{ width: `${(r.n / max) * 100}%`, height: "100%", background: "#34d399", borderRadius: 3 }} />
            </div>
          </div>
        );
      })}
    </>
  );
}

function formatMinutes(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} ч ${rest} мин` : `${hours} ч`;
}

function formatBytes(n: number): string {
  if (!n) return "0 Б";
  const units = ["Б", "КБ", "МБ", "ГБ", "ТБ"];
  let value = n;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toFixed(value >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

function whenText(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

// Строка настроек: подпись слева, значение справа
function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: `1px solid ${colors.field}` }}>
      <span style={{ color: colors.gray }}>{label}</span>
      <b style={{ textAlign: "right", overflowWrap: "anywhere" }}>{value}</b>
    </div>
  );
}

// Полоска лимита: показывает, сколько занято и сколько осталось в процентах
function LimitBar({ label, used, total }: { label: string; used: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
  const free = 100 - pct;
  const color = free <= 10 ? "#ef4444" : free <= 30 ? "#f59e0b" : "#34d399";
  return (
    <div style={{ margin: "10px 0" }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, marginBottom: 4 }}>
        <span>{label}</span>
        <span>
          свободно <b style={{ color }}>{free}%</b>
        </span>
      </div>
      <div style={{ height: 10, background: colors.field, borderRadius: 5, overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: color, opacity: 0.85 }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", color: colors.gray, fontSize: 12, marginTop: 3 }}>
        <span>
          занято {formatBytes(used)} ({pct}%)
        </span>
        <span>всего {formatBytes(total)}</span>
      </div>
    </div>
  );
}

function changePct(current: number, previous: number): number {
  if (previous <= 0) return 0;
  return Math.round(((current - previous) / previous) * 100);
}
