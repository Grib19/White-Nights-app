import { FormEvent, useEffect, useState } from "react";
import { COMMITTEE_ROLES, User, clearImageCache, getToken, request, roleLabel, setToken } from "./api";
import { askConfirm } from "./PromptDialog";
import { button, card, colors, input, page, tabButton, tabs } from "./styles";
import { Logo } from "./Logo";
import { ProfilePage } from "./pages/ProfilePage";
import { MembersPage } from "./pages/MembersPage";
import { InfoPage } from "./pages/InfoPage";
import { MusicPage } from "./pages/MusicPage";
import { FeedPage } from "./pages/FeedPage";
import { ChatsPage } from "./pages/ChatsPage";
import { TasksPage } from "./pages/TasksPage";
import { GalleryPage } from "./pages/GalleryPage";
import { AdminPage } from "./pages/AdminPage";
import { RatingPage } from "./pages/RatingPage";
import { MemoriesPage } from "./pages/MemoriesPage";
import { UsersPanel } from "./pages/UsersPanel";
import { TabIcon } from "./TabIcon";

type Mode = "login" | "register";
type Tab = "profile" | "feed" | "chats" | "tasks" | "members" | "gallery" | "info" | "music" | "committee" | "admin" | "rating" | "memories";

type Pending = User;

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>("feed");
  const [mode, setMode] = useState<Mode>("login");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  // Значок «Задачи» в меню: сколько открытых задач ждут пользователя
  const [taskOpen, setTaskOpen] = useState(0);
  // Чат, который нужно открыть после «Написать сообщение»
  const [openChatId, setOpenChatId] = useState<number | null>(null);
  const [memberFocus, setMemberFocus] = useState<number | null>(null);
  // Версия сайта в правом нижнем углу
  const [version, setVersion] = useState("");
  const [versionRelease, setVersionRelease] = useState<{ version: string; title: string; notes: { text: string }[] } | null>(null);
  const [versionNote, setVersionNote] = useState("");
  // Значок «Комсостав» в меню: сколько заявок ждут подтверждения
  const [pendingCount, setPendingCount] = useState(0);
  // Последняя рассылка комсостава
  const [broadcast, setBroadcast] = useState<{ id: number; title: string; body: string } | null>(null);
  // Плашка «Что нового» после публикации версии
  const [release, setRelease] = useState<{ id: number; version: string; title: string; notes: { text: string }[] } | null>(null);

  // На широком экране меню слева (как во ВКонтакте), на телефоне — полоской сверху
  const [wide, setWide] = useState(() => window.innerWidth >= 1100);
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => {
    const onProfile = (e: Event) => {
      const id = Number((e as CustomEvent).detail);
      if (id) {
        setMemberFocus(id);
        setTab("members");
      }
    };
    const onChat = (e: Event) => {
      const id = Number((e as CustomEvent).detail);
      if (id) {
        setOpenChatId(id);
        setTab("chats");
      }
    };
    window.addEventListener("wn:open-profile", onProfile);
    window.addEventListener("wn:open-chat", onChat);
    return () => {
      window.removeEventListener("wn:open-profile", onProfile);
      window.removeEventListener("wn:open-chat", onChat);
    };
  }, []);

  useEffect(() => {
    const onResize = () => setWide(window.innerWidth >= 1100);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    document.documentElement.style.background = "#0b1420";
    document.body.style.background = "#0b1420";
  }, []);

  useEffect(() => {
    if (!release) return;
    const id = window.setTimeout(() => setRelease(null), 8000);
    return () => window.clearTimeout(id);
  }, [release]);

  const isCommittee = !!user && user.status === "approved" && COMMITTEE_ROLES.includes(user.role);

  async function refreshBadge() {
    try {
      const { status, data } = await request("/api/tasks/badge");
      if (status === 200) setTaskOpen(data.open ?? 0);
    } catch {
      // Нет связи: значок просто не обновится
    }
  }

  async function refreshPending() {
    if (!isCommittee) return;
    try {
      const { status, data } = await request("/api/committee/badge");
      if (status === 200) setPendingCount(data.pending ?? 0);
    } catch {
      // Нет связи: значок просто не обновится
    }
  }

  useEffect(() => {
    if (!user) return;
    refreshBadge();
    refreshPending();
    const id = window.setInterval(() => {
      refreshBadge();
      refreshPending();
    }, 60000);
    return () => window.clearInterval(id);
  }, [user, tab]);

  // Показываем последнюю опубликованную версию, если её ещё не видели
  useEffect(() => {
    if (!user) return;
    request("/api/releases/latest")
      .then(({ status, data }) => {
        if (status === 200 && data.release) setRelease(data.release);
      })
      .catch(() => undefined);
  }, [user]);

  // Показываем последнюю рассылку, если её ещё не закрывали
  useEffect(() => {
    if (!user) return;
    request("/api/broadcast/latest")
      .then(({ status, data }) => {
        if (status !== 200 || !data.broadcast) return;
        const seen = Number(localStorage.getItem("broadcast_seen") ?? 0);
        if (data.broadcast.id > seen) setBroadcast(data.broadcast);
      })
      .catch(() => undefined);
  }, [user]);

  useEffect(() => {
    request("/api/version")
      .then(({ status, data }) => {
        if (status === 200 && data.version) setVersion(data.version);
      })
      .catch(() => undefined);
  }, []);

  // Ошибки браузера отправляем в админ-панель
  useEffect(() => {
    const seen = new Set<string>();
    const send = (message: string, stack?: string) => {
      const key = message.slice(0, 200);
      if (seen.has(key)) return;
      seen.add(key);
      void request("/api/errors", "POST", { message, stack, url: window.location.href }).catch(() => undefined);
    };
    const onError = (e: ErrorEvent) => send(e.message || "Ошибка", (e.error as Error | undefined)?.stack);
    const onReject = (e: PromiseRejectionEvent) =>
      send(String((e.reason as Error | undefined)?.message ?? e.reason ?? "Ошибка"), (e.reason as Error | undefined)?.stack);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onReject);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onReject);
    };
  }, []);

  // Пока вкладка открыта и активна, раз в минуту сообщаем серверу о времени на сайте
  useEffect(() => {
    if (!user) return;
    const ping = () => {
      if (document.visibilityState === "visible") {
        void request("/api/activity/ping", "POST", { seconds: 60 }).catch(() => undefined);
      }
    };
    ping();
    const id = window.setInterval(ping, 60000);
    return () => window.clearInterval(id);
  }, [user]);

  // Если токен сохранён, проверяем, что он ещё действует
  useEffect(() => {
    if (!getToken()) return;
    request("/api/me")
      .then(({ status, data }) => {
        if (status === 200) setUser(data.user);
        else setToken(null);
      })
      .catch(() => setMessage("Не удалось связаться с сервером"));
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const values = Object.fromEntries(form.entries()) as Record<string, string>;
    setBusy(true);
    setMessage("");
    try {
      if (mode === "register") {
        const { status, data } = await request("/api/register", "POST", values);
        if (status === 201) {
          setMessage("Регистрация отправлена. Комсостав подтвердит аккаунт, после этого можно войти.");
          setMode("login");
        } else setMessage(data.error ?? "Ошибка регистрации");
      } else {
        const { status, data } = await request("/api/login", "POST", values);
        if (status === 200) {
          setToken(data.token);
          setUser(data.user);
          setTab("feed");
        } else setMessage(data.error ?? "Ошибка входа");
      }
    } catch {
      setMessage("Не удалось связаться с сервером");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await request("/api/logout", "POST").catch(() => undefined);
    clearImageCache();
    setToken(null);
    setUser(null);
  }

  if (user) {
    const tabList: [Tab, string][] = [
      ["feed", "Лента"],
      ["chats", "Чаты"],
      ["tasks", "Задачи"],
      ["profile", "Профиль"],
      ["music", "Музыка"],
      ["members", "Участники"],
      ["gallery", "Галерея"],
      ["info", "Информация"],
    ];
    if (user.features?.memories) {
      const galleryIndex = tabList.findIndex(([key]) => key === "gallery");
      tabList.splice(galleryIndex + 1, 0, [
        "memories",
        user.features.memories === "testing" ? "Воспоминание · тест" : "Воспоминание",
      ]);
    }
    if (isCommittee) tabList.push(["committee", "Комсостав"]);
    if (user.features?.rating) {
      tabList.push(["rating", user.features.rating === "testing" ? "Статистика · тест" : "Статистика"]);
    }
    if (user.is_admin) tabList.push(["admin", "Админ-панель"]);

    return (
      <main style={{ ...(!wide ? { ...page, paddingBottom: 104 } : page), background: "#0b1420", minHeight: "100vh", color: "#f5f5f5" }}>
      {moreOpen && !wide && (
        <div style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(4,12,20,0.94)", padding: 20, overflowY: "auto" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <b style={{ fontSize: 20 }}>Все разделы</b>
            <button onClick={() => setMoreOpen(false)} style={{ ...tabButton(false), padding: "6px 12px" }}>Закрыть</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
            {tabList.map(([key, label]) => (
              <button
                key={key}
                onClick={() => { setTab(key); setMoreOpen(false); }}
                style={{ ...card, marginBottom: 0, padding: 14, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, cursor: "pointer", color: "#f5f5f5" }}
              >
                <TabIcon name={key} color="#ffe9a8" />
                <span style={{ fontSize: 12, textAlign: "center" }}>{label}</span>
              </button>
            ))}
          </div>
        </div>
      )}


        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Logo height={wide ? 30 : 24} />
            <div>
              <b style={{ fontSize: wide ? 16.5 : 14.5, whiteSpace: "nowrap" }}>СОП "Белые Ночи"</b>
              <div style={{ fontSize: 11, color: "#8aa0b4", whiteSpace: "nowrap" }}>{user.full_name} · {roleLabel(user.role)}</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ display: wide ? "flex" : "none", alignItems: "center", gap: 8, background: "#16283a", border: "1px solid #22364a", borderRadius: 18, padding: "8px 14px", minWidth: 200, color: "#6f879c", fontSize: 13 }}>
              <span>⌕</span> Поиск по отряду
            </div>
            <div style={{ display: wide ? "block" : "none", position: "relative", color: "#8aa0b4", fontSize: 18, lineHeight: 1 }}>
              🔔
              <span style={{ position: "absolute", top: -2, right: -2, width: 8, height: 8, borderRadius: "50%", background: "#ff8a8a" }} />
            </div>
            <div style={{ display: wide ? "flex" : "none", width: 34, height: 34, borderRadius: "50%", background: "#ffe9a8", color: "#022342", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>
              {user.full_name.trim().charAt(0).toUpperCase()}
            </div>
            <button onClick={logout} style={{ ...tabButton(false), cursor: "pointer", padding: wide ? "8px 14px" : "6px 10px", fontSize: wide ? 15 : 13 }}>Выйти</button>
          </div>
        </header>

        <div style={wide ? { display: "flex", gap: 20, alignItems: "flex-start" } : undefined}>
          <nav
            style={
              wide
                ? { width: 248, flexShrink: 0, position: "sticky", top: 16, display: "flex", flexDirection: "column", gap: 4, background: "#16283a", border: "1px solid #22364a", borderRadius: 16, padding: 10 }
                : { position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 50, display: "flex", gap: 6, justifyContent: "space-around", overflowX: "auto", background: "#0b1622", borderTop: "1px solid #22364a", padding: "8px 10px calc(8px + env(safe-area-inset-bottom))" }
            }
          >
            {tabList.filter(([k]) => wide || ["feed", "chats", "tasks", "profile", "committee"].includes(k)).map(([key, label]) => (
              <button
                key={key}
                className="nav-tab"
                onClick={() => setTab(key)}
                disabled={tab === key}
                style={
                  wide
                    ? { ...tabButton(tab === key), width: "100%", textAlign: "left", fontSize: 15.5, padding: "11px 16px", minHeight: 42 }
                    : { ...tabButton(tab === key), flex: "1 1 0", maxWidth: 96, padding: "8px 6px", display: "flex", justifyContent: "center" }
                }
              >
                <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <TabIcon name={key} color={tab === key ? colors.navy : colors.white} />
                  {wide ? label : null}
                  {key === "tasks" && taskOpen > 0 && (
                    <span style={{ background: colors.yellow, color: colors.navy, borderRadius: 999, padding: "0 7px", fontSize: 12, fontWeight: "bold" }}>
                      {taskOpen}
                    </span>
                  )}
                  {key === "committee" && pendingCount > 0 && (
                    <span style={{ background: colors.yellow, color: colors.navy, borderRadius: 999, padding: "0 7px", fontSize: 12, fontWeight: "bold" }}>
                      {pendingCount}
                    </span>
                  )}
                </span>
              </button>
            ))}
            {!wide && (
              <button onClick={() => setMoreOpen(true)} style={{ ...tabButton(false), width: 56, minWidth: 56, padding: "8px 6px", display: "flex", justifyContent: "center" }} aria-label="Все разделы">
                <svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
              </button>
            )}
          </nav>

          <div style={{ flex: 1, minWidth: 0 }}>
            {release && (
              <div style={{ ...card, position: "fixed", right: 12, bottom: wide ? 24 : 84, maxWidth: wide ? 380 : "calc(100% - 24px)", zIndex: 40, border: "1px solid #34d399", boxShadow: "0 12px 30px rgba(0,0,0,0.45)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
                  <div>
                    <b style={{ fontSize: 17 }}>Что нового · версия {release.version}</b>
                    <div style={{ color: colors.gray, fontSize: 13 }}>{release.title}</div>
                  </div>
                  <button
                    type="button"
                    style={{ ...tabButton(false), padding: "4px 10px" }}
                    onClick={() => {
                      const id = release.id;
                      setRelease(null);
                      void request(`/api/releases/${id}/seen`, "POST").catch(() => undefined);
                    }}
                  >
                    Понятно
                  </button>
                </div>
                <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
                  {release.notes.map((n) => (
                    <li key={n.text} style={{ fontSize: 14, marginBottom: 4 }}>
                      {n.text}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {broadcast && (
              <div style={{ ...card, marginBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
                  <b>{broadcast.title}</b>
                  <button
                    type="button"
                    style={{ ...tabButton(false), padding: "4px 10px" }}
                    onClick={() => {
                      localStorage.setItem("broadcast_seen", String(broadcast.id));
                      setBroadcast(null);
                    }}
                  >
                    Скрыть
                  </button>
                </div>
                <div style={{ fontSize: 14, marginTop: 4, whiteSpace: "pre-wrap" }}>{broadcast.body}</div>
              </div>
            )}
            {!user.is_admin && localStorage.getItem("admin_token_backup") && (
              <div style={{ ...card, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 12 }}>
                <span>Вы вошли как {user.full_name}. Это режим просмотра.</span>
                <button
                  type="button"
                  style={{ ...tabButton(false), cursor: "pointer" }}
                  onClick={() => {
                    const t = localStorage.getItem("admin_token_backup");
                    localStorage.removeItem("admin_token_backup");
                    if (t) setToken(t);
                    window.location.reload();
                  }}
                >
                  Вернуться в админку
                </button>
              </div>
            )}
            {tab === "feed" && <FeedPage viewer={user} />}
            {tab === "chats" && <ChatsPage viewer={user} initialChatId={openChatId} />}
            {tab === "tasks" && <TasksPage viewer={user} onChanged={refreshBadge} />}
            {tab === "profile" && <ProfilePage user={user} />}
            {tab === "members" && <MembersPage
              viewer={user}
              onOpenChat={(chatId) => {
                setOpenChatId(chatId);
                setTab("chats");
              }}
            />}
            {tab === "gallery" && <GalleryPage viewer={user} />}
            {tab === "memories" && <MemoriesPage viewer={user} onClose={() => setTab("feed")} />}
            {tab === "info" && <InfoPage viewer={user} />}
            {tab === "music" && <MusicPage viewer={user} />}
            {tab === "committee" && isCommittee && <CommitteePage viewer={user} onChanged={refreshPending} onOpenMemories={() => setTab("memories")} />}
            {tab === "rating" && <RatingPage viewer={user} />}
            {tab === "admin" && user.is_admin && <AdminPage viewer={user} />}
          </div>
        </div>
        {version && (
        <div style={{ position: "fixed", right: 12, bottom: 10, zIndex: 40 }}>
          <button
            type="button"
            title="Что нового в этой версии"
            onClick={() => {
              setVersionNote("");
              request(`/api/releases/version/${encodeURIComponent(version)}`).then(({ status, data }) => {
                if (status === 200 && data.release) setVersionRelease(data.release);
                else setVersionNote("Для этой версии пока нет описания изменений.");
                if (status === 200 && !data.release) setVersionRelease(null);
              });
            }}
            style={{ background: "rgba(15,23,42,0.7)", border: "none", color: "#94a3b8", fontSize: 12, cursor: "pointer", borderRadius: 6, padding: "3px 8px" }}
          >
            v{version}
          </button>
        </div>
      )}

      {(versionRelease || versionNote) && (
        <div
          onClick={() => {
            setVersionRelease(null);
            setVersionNote("");
          }}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.72)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 90 }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ ...card, marginBottom: 0, width: "min(560px, 100%)", maxHeight: "80vh", overflowY: "auto" }}>
            {versionRelease ? (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                  <b style={{ fontSize: 18 }}>Версия {versionRelease.version}</b>
                  <button
                    type="button"
                    style={{ ...tabButton(false), padding: "4px 10px" }}
                    onClick={() => setVersionRelease(null)}
                  >
                    Закрыть
                  </button>
                </div>
                <div style={{ fontSize: 14, marginTop: 2 }}>{versionRelease.title}</div>
                <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
                  {versionRelease.notes.map((n, i) => (
                    <li key={i} style={{ fontSize: 14, marginBottom: 4 }}>
                      {n.text}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <b style={{ fontSize: 17 }}>Версия {version}</b>
                <p style={{ color: colors.gray, marginBottom: 0 }}>{versionNote}</p>
                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
                  <button type="button" style={{ ...tabButton(false), padding: "6px 12px" }} onClick={() => setVersionNote("")}>
                    Закрыть
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </main>
    );
  }

  return (
    <main style={{ ...page, maxWidth: 560, paddingTop: 72 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, margin: "0 0 8px", textAlign: "center" }}>
        <Logo height={56} />
        <div>
          <h1 style={{ margin: 0, fontSize: 34 }}>Белые Ночи</h1>
          <div style={{ color: colors.blue, fontSize: 16 }}>СОП "Белые Ночи" · вход в приложение</div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, margin: "16px 0", justifyContent: "center" }}>
        <button style={tabButton(mode === "login")} onClick={() => setMode("login")} disabled={mode === "login"}>Вход</button>
        <button style={tabButton(mode === "register")} onClick={() => setMode("register")} disabled={mode === "register"}>Регистрация</button>
      </div>
      <div style={card}>

      <form onSubmit={submit}>
        {mode === "register" && (
          <>
            <label>ФИО<input style={input} name="full_name" required /></label>
            <label>Телефон<input style={input} name="phone" type="tel" required /></label>
            <label>Дата рождения<input style={input} name="birth_date" type="date" required /></label>
          </>
        )}
        <label>Почта<input style={input} name="email" type="email" required /></label>
        <label>
          Пароль (не короче 8 символов)
          <input style={input} name="password" type="password" minLength={8} required />
        </label>
        <button style={button} type="submit" disabled={busy}>
          {mode === "login" ? "Войти" : "Зарегистрироваться"}
        </button>
      </form>
      {message && <p>{message}</p>}
      </div>
    </main>
  );
}

// Список заявок на подтверждение (только для комсостава)
function CommitteePage({ viewer, onChanged, onOpenMemories }: { viewer: User; onChanged: () => void; onOpenMemories: () => void }) {
  const [pending, setPending] = useState<Pending[]>([]);
  const [userCount, setUserCount] = useState(0);
  const [topTasks, setTopTasks] = useState<{ id: number; title: string; due_date?: string }[]>([]);
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<"users" | "pending" | "important" | "reports" | "broadcast" | "treasury" | "memories">("users");
  const [reports, setReports] = useState<
    { id: number; target_type: string; target_id: number; reason: string; status: string; created_at: string; reporter: string; preview?: string }[]
  >([]);
  const [bcAudience, setBcAudience] = useState("all");
  const [bcTitle, setBcTitle] = useState("");
  const [bcBody, setBcBody] = useState("");
  const [bcNote, setBcNote] = useState("");
  const [treasury, setTreasury] = useState<{
    ops: { id: number; date: string; type: string; amount: number; title: string; comment: string; author: string }[];
    income: number;
    expense: number;
    balance: number;
    debt: number;
    paid: number;
    owed: number;
  } | null>(null);
  const [trDate, setTrDate] = useState(new Date().toISOString().slice(0, 10));
  const [trType, setTrType] = useState("income");
  const [trAmount, setTrAmount] = useState("");
  const [trTitle, setTrTitle] = useState("");
  const [trComment, setTrComment] = useState("");
  const [trNote, setTrNote] = useState("");
  const [memEvents, setMemEvents] = useState<{ id: number; date: string; title: string; spread: number }[]>([]);
  const [memUsers, setMemUsers] = useState<{ id: number; full_name: string; can_edit_memories: number }[]>([]);
  const [memNote, setMemNote] = useState("");
  const [trMonth, setTrMonth] = useState(new Date().getMonth() + 1);
  const [trYear, setTrYear] = useState(2026);

  useEffect(() => {
    request("/api/committee/users").then(({ status, data }) => {
      if (status === 200) setUserCount((data.users ?? []).length);
    }).catch(() => undefined);
    request("/api/tasks").then(({ status, data }) => {
      if (status === 200) setTopTasks((data.tasks ?? []).slice(0, 3));
    }).catch(() => undefined);
  }, []);

  async function load() {
    const { status, data } = await request("/api/admin/pending");
    if (status === 200) setPending(data.users);
    else setMessage(data.error ?? "Не удалось загрузить список");
  }

  async function loadReports() {
    const { status, data } = await request("/api/committee/reports");
    if (status === 200) setReports(data.reports ?? []);
    else setMessage(data.error ?? "Не удалось загрузить жалобы");
  }

  async function loadTemplate() {
    const { status, data } = await request("/api/committee/templates");
    if (status === 200) {
      setBcTitle(data.template?.title ?? "");
      setBcBody(data.template?.body ?? "");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function loadTreasury() {
    const { status, data } = await request("/api/treasury");
    if (status === 200) setTreasury(data);
    else setTrNote(data.error ?? "Не удалось загрузить казну");
  }

  useEffect(() => {
    if (tab === "reports") void loadReports();
    if (tab === "broadcast") void loadTemplate();
    if (tab === "treasury") void loadTreasury();
    if (tab === "memories") void loadMemoriesAdmin();
  }, [tab]);

  async function decide(id: number, action: "approve" | "reject", role = "candidate") {
    const { status, data } = await request(`/api/admin/users/${id}/${action}`, "POST", { role });
    if (status === 200) {
      await load();
      onChanged();
    } else setMessage(data.error ?? "Не удалось выполнить действие");
  }

  async function resolveReport(id: number, action: "delete" | "dismiss") {
    const { status, data } = await request(`/api/reports/${id}/resolve`, "POST", { action });
    if (status === 200) {
      setMessage(action === "delete" ? "Удалено" : "Жалоба отклонена");
      await loadReports();
    } else setMessage(data.error ?? "Не получилось");
  }

  async function loadMemoriesAdmin() {
    const [e, u] = await Promise.all([request("/api/memories/events"), request("/api/committee/memories-editors")]);
    if (e.status === 200) setMemEvents(e.data.events ?? []);
    if (u.status === 200) setMemUsers(u.data.users ?? []);
  }

  async function sendBroadcast() {
    const { status, data } = await request("/api/committee/broadcast", "POST", {
      audience: bcAudience,
      title: bcTitle,
      body: bcBody,
    });
    setBcNote(status === 200 ? `Отправлено: ${data.sent} участникам` : data.error ?? "Не получилось");
  }

  async function saveTemplate() {
    const { status } = await request("/api/committee/templates", "PUT", { title: bcTitle, body: bcBody });
    setBcNote(status === 200 ? "Шаблон сохранён" : "Не получилось сохранить");
  }

  const monthNames = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
  const monthKey = `${trYear}-${String(trMonth).padStart(2, "0")}`;
  const allOps = treasury?.ops ?? [];
  const monthOps = allOps.filter((o) => o.date.startsWith(monthKey));
  const beforeOps = allOps.filter((o) => o.date.slice(0, 7) < monthKey);
  const sumType = (list: typeof allOps, type: string) =>
    list.filter((o) => o.type === type).reduce((sum, o) => sum + o.amount, 0);

  const mIncome = sumType(monthOps, "income");
  const mExpense = sumType(monthOps, "expense") + sumType(monthOps, "paid");
  const mDebt = sumType(monthOps, "debt");
  const mPaid = sumType(monthOps, "paid");

  // Перенос с прошлых месяцев: остаток и остаток долга
  const carry = sumType(beforeOps, "income") - sumType(beforeOps, "expense") - sumType(beforeOps, "paid");
  const owedCarry = sumType(beforeOps, "debt") - sumType(beforeOps, "paid");

  const mBalance = carry + mIncome - mExpense;
  const mOwed = owedCarry + mDebt - mPaid;

  const flags = viewer.features ?? {};
  const testMark = (id: string) => (flags[id] === "testing" ? " · тест" : "");
  const tabs: [typeof tab, string][] = [
    ["users", "Участники и роли"],
    ["pending", `Новые заявки (${pending.length})`],
    ["important", "Право писать в «Важное»"],
    ...(flags.committee_reports ? ([["reports", `Жалобы${testMark("committee_reports")}`]] as [typeof tab, string][]) : []),
    ...(flags.committee_broadcast ? ([["broadcast", `Рассылка${testMark("committee_broadcast")}`]] as [typeof tab, string][]) : []),
    ...(flags.treasury ? ([["treasury", `Казна${testMark("treasury")}`]] as [typeof tab, string][]) : []),
    ...(flags.memories ? ([["memories", "Воспоминания"]] as [typeof tab, string][]) : []),
  ];

  return (
    <section style={{ maxWidth: 1280 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h2 style={{ marginTop: 0, marginBottom: 0 }}>Комсостав</h2>
          <div style={{ fontSize: 13, color: "#8aa0b4", margin: "4px 0 0" }}>Заявки, отчёты и управление отрядом</div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" style={tabButton(false)} onClick={() => setTab("broadcast")}>Рассылка</button>
          <button type="button" style={tabButton(false)} onClick={() => setTab("treasury")}>Казна</button>
        </div>
      </div>
      <div style={{ height: 14 }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginBottom: 14 }}>
        <div style={{ ...card, marginBottom: 0 }}>
          <div style={{ fontSize: 12, color: "#8aa0b4" }}>Участников</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: "#f2f6fa" }}>{userCount}</div>
          <div style={{ fontSize: 12, color: "#8aa0b4" }}>в отряде</div>
        </div>
        <div style={{ ...card, marginBottom: 0 }}>
          <div style={{ fontSize: 12, color: "#8aa0b4" }}>Новые заявки</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: "#ffe9a8" }}>{pending.length}</div>
          <div style={{ fontSize: 12, color: "#8aa0b4" }}>ждут решения</div>
        </div>
        <div style={{ ...card, marginBottom: 0 }}>
          <div style={{ fontSize: 12, color: "#8aa0b4" }}>Жалобы</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: "#f2f6fa" }}>{reports.length}</div>
          <div style={{ fontSize: 12, color: "#8aa0b4" }}>всего</div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        {tabs.map(([key, label]) => (
          <button key={key} type="button" style={tabButton(tab === key)} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </div>

      {tab === "users" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 12, alignItems: "start" }}>
          <UsersPanel viewer={viewer} />
          <aside style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ ...card, marginBottom: 0 }}>
              <b style={{ fontSize: 15 }}>Ближайшие задачи</b>
              {topTasks.length === 0 && <div style={{ fontSize: 12, color: "#8aa0b4", marginTop: 8 }}>Задач пока нет</div>}
              {topTasks.map((t) => (
                <div key={t.id} style={{ padding: "8px 0", borderBottom: "1px solid #22364a" }}>
                  <div style={{ fontSize: 13 }}>{t.title}</div>
                  {t.due_date && <div style={{ fontSize: 11, color: "#8aa0b4" }}>{t.due_date}</div>}
                </div>
              ))}
            </div>
            <div style={{ ...card, marginBottom: 0 }}>
              <b style={{ fontSize: 15 }}>План-сетка</b>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginTop: 10 }}>
                {(() => {
                  const now = new Date();
                  const total = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
                  const shift = (new Date(now.getFullYear(), now.getMonth(), 1).getDay() + 6) % 7;
                  return Array.from({ length: shift + total }, (_, i) => {
                    const day = i - shift + 1;
                    const today = day === now.getDate();
                    return (
                      <div key={i} style={{ height: 26, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, background: day < 1 ? "transparent" : today ? "#ffe9a8" : "#0f2236", color: today ? "#022342" : "#c9d6e2", fontWeight: today ? 700 : 400 }}>
                        {day > 0 ? day : ""}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          </aside>
        </div>
      )}

      {tab === "pending" && (
        <>
          <h3 style={{ marginTop: 0 }}>Ждут подтверждения ({pending.length})</h3>
          {pending.length === 0 && <p>Новых заявок нет.</p>}
          {pending.map((p) => (
            <PendingCard key={p.id} user={p} onDecide={decide} />
          ))}
          {message && <p>{message}</p>}
        </>
      )}

      {tab === "important" && <ImportantAccess />}

      {tab === "reports" && (
        <>
          {reports.length === 0 && <p>Жалоб нет.</p>}
          {reports.map((r) => (
            <div key={r.id} style={{ ...card, marginBottom: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 }}>
                <b>
                  {r.target_type} #{r.target_id}
                </b>
                <span style={{ color: colors.gray }}>{r.created_at.replace("T", " ").slice(0, 16)}</span>
              </div>
              {r.preview && <div style={{ fontSize: 13, color: colors.gray }}>{r.preview}</div>}
              <div style={{ fontSize: 14, margin: "4px 0" }}>{r.reason || "(без причины)"}</div>
              <div style={{ color: colors.gray, fontSize: 13 }}>Пожаловался: {r.reporter}</div>
              {r.status === "open" ? (
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button type="button" style={{ ...tabButton(false), padding: "6px 10px", color: "#ff8a8a" }} onClick={() => void resolveReport(r.id, "delete")}>
                    Удалить
                  </button>
                  <button type="button" style={{ ...tabButton(false), padding: "6px 10px" }} onClick={() => void resolveReport(r.id, "dismiss")}>
                    Отклонить
                  </button>
                </div>
              ) : (
                <div style={{ color: colors.gray, fontSize: 13 }}>Решено</div>
              )}
            </div>
          ))}
          {message && <p>{message}</p>}
        </>
      )}

      {tab === "treasury" && (
        <div style={{ ...card }}>
          <b>Казна</b>
          {treasury && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8, marginTop: 8 }}>
              <div style={{ fontSize: 14 }}>
                <span style={{ color: colors.gray }}>Доход:</span> <b>{treasury.income}</b>
              </div>
              <div style={{ fontSize: 14 }}>
                <span style={{ color: colors.gray }}>Расход:</span> <b>{treasury.expense}</b>
              </div>
              <div style={{ fontSize: 14 }}>
                <span style={{ color: colors.gray }}>Остаток:</span> <b>{treasury.balance}</b>
              </div>
            </div>
          )}
          {treasury && (
            <div style={{ marginTop: 10 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                <select style={{ ...input, width: 160, marginBottom: 0 }} value={trMonth} onChange={(e) => setTrMonth(Number(e.target.value))}>
                  {monthNames.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
                <select style={{ ...input, width: 100, marginBottom: 0 }} value={trYear} onChange={(e) => setTrYear(Number(e.target.value))}>
                  {[2026, 2027].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
                <div style={{ ...card, marginBottom: 0, minWidth: 230 }}>
                  <b>Бюджет на {monthNames[trMonth - 1]}</b>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "6px 12px", marginTop: 8 }}>
                    <span style={{ background: "rgba(148,163,184,0.18)", padding: "4px 8px", borderRadius: 4 }}>Перенос с прошлого</span>
                    <b style={{ textAlign: "right" }}>{carry}</b>
                    <span style={{ background: "rgba(96,165,250,0.18)", padding: "4px 8px", borderRadius: 4 }}>Доходы</span>
                    <b style={{ textAlign: "right" }}>{mIncome}</b>
                    <span style={{ background: "rgba(255,138,138,0.18)", padding: "4px 8px", borderRadius: 4 }}>Расходы</span>
                    <b style={{ textAlign: "right" }}>{mExpense}</b>
                    <span style={{ background: "rgba(52,211,153,0.18)", padding: "4px 8px", borderRadius: 4 }}>Остаток</span>
                    <b style={{ textAlign: "right" }}>{mBalance}</b>
                    <span style={{ background: "rgba(250,204,21,0.18)", padding: "4px 8px", borderRadius: 4 }}>Должны</span>
                    <b style={{ textAlign: "right" }}>{mOwed}</b>
                    <span style={{ background: "rgba(167,139,250,0.18)", padding: "4px 8px", borderRadius: 4 }}>Отдали</span>
                    <b style={{ textAlign: "right" }}>{mPaid}</b>
                  </div>
                </div>
                <div style={{ ...card, marginBottom: 0, flex: 1, minWidth: 320 }}>
                  <BudgetChart income={mIncome} expense={mExpense} balance={mBalance} debt={mOwed} paid={mPaid} />
                </div>
              </div>
            </div>
          )}

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
            <input style={{ ...input, width: 150, marginBottom: 0 }} type="date" value={trDate} onChange={(e) => setTrDate(e.target.value)} />
            <select style={{ ...input, width: 130, marginBottom: 0 }} value={trType} onChange={(e) => setTrType(e.target.value)}>
              <option value="income">Доход</option>
              <option value="expense">Расход</option>
              <option value="debt">Должны</option>
              <option value="paid">Отдали</option>
            </select>
            <input style={{ ...input, width: 120, marginBottom: 0 }} type="number" placeholder="Сумма" value={trAmount} onChange={(e) => setTrAmount(e.target.value)} />
            <input style={{ ...input, flex: 1, minWidth: 200, marginBottom: 0 }} placeholder="Назначение" value={trTitle} onChange={(e) => setTrTitle(e.target.value)} />
            <input
              style={{ ...input, flex: 1, minWidth: 180, marginBottom: 0 }}
              placeholder={trType === "debt" || trType === "paid" ? "Кому" : "Комментарий"}
              value={trComment}
              onChange={(e) => setTrComment(e.target.value)}
            />
            <button
              type="button"
              style={{ ...button, width: "auto", padding: "8px 14px" }}
              onClick={() => {
                request("/api/treasury", "POST", { date: trDate, type: trType, amount: Number(trAmount), title: trTitle, comment: trComment }).then(({ status, data }) => {
                  if (status === 200) {
                    setTrAmount("");
                    setTrTitle("");
                    setTrComment("");
                    setTrNote("Операция добавлена");
                    void loadTreasury();
                  } else setTrNote(data.error ?? "Не получилось");
                });
              }}
            >
              Добавить
            </button>
          </div>
          {trNote && <p style={{ color: colors.yellow, fontSize: 14 }}>{trNote}</p>}

          <div style={{ marginTop: 10 }}>
            {(!treasury || treasury.ops.length === 0) && <p style={{ color: colors.gray }}>Операций пока нет.</p>}
            {treasury?.ops.map((o) => (
              <div key={o.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "6px 0", borderTop: `1px solid ${colors.field}`, fontSize: 14 }}>
                <span>
                  {o.date} · {o.type === "income" ? "доход" : o.type === "expense" ? "расход" : o.type === "debt" ? "должны" : "отдали"} · {o.title}
                  {o.comment ? <span style={{ color: colors.gray }}> ({o.comment})</span> : null}
                </span>
                <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <b style={{ color: o.type === "income" ? "#34d399" : o.type === "expense" ? "#ff8a8a" : o.type === "debt" ? "#facc15" : "#a78bfa" }}>
                    {o.type === "income" || o.type === "paid" ? "+" : "−"}
                    {o.amount}
                  </b>
                  <button
                    type="button"
                    style={{ ...tabButton(false), padding: "4px 10px", color: "#ff8a8a" }}
                    onClick={async () => {
                      if (await askConfirm("Удалить операцию?"))
                        request(`/api/treasury/${o.id}`, "DELETE").then(({ status }) => {
                          if (status === 200) void loadTreasury();
                        });
                    }}
                  >
                    Удалить
                  </button>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "broadcast" && (
        <div style={{ ...card }}>
          <b>Рассылка</b>
          <label style={{ display: "block", marginTop: 8 }}>
            Кому
            <select style={input} value={bcAudience} onChange={(e) => setBcAudience(e.target.value)}>
              <option value="all">Всем</option>
              <option value="committee">Комсоставу</option>
              <option value="master">Мастерам</option>
              <option value="commissar">Комиссарам</option>
              <option value="commander">Командирам</option>
              <option value="fighter">Бойцам</option>
              <option value="candidate">Кандидатам</option>
              <option value="press">Пресруку</option>
            </select>
          </label>
          <label style={{ display: "block" }}>
            Заголовок
            <input style={input} value={bcTitle} onChange={(e) => setBcTitle(e.target.value)} maxLength={200} />
          </label>
          <label style={{ display: "block" }}>
            Текст
            <textarea style={{ ...input, minHeight: 90, fontFamily: "inherit" }} value={bcBody} onChange={(e) => setBcBody(e.target.value)} maxLength={1000} />
          </label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" style={{ ...button, width: "auto", padding: "8px 14px" }} onClick={() => void sendBroadcast()}>
              Отправить
            </button>
            <button type="button" style={{ ...button, width: "auto", padding: "8px 14px" }} onClick={() => void saveTemplate()}>
              Сохранить как шаблон
            </button>
          </div>
          {bcNote && <p style={{ color: colors.yellow }}>{bcNote}</p>}
        </div>
      )}
      {tab === "memories" && (
        <div style={{ ...card }}>
          <b>Развороты воспоминаний</b>
          <p style={{ color: colors.gray, fontSize: 14 }}>
            Выберите прошедшее мероприятие — для него создастся разворот в книге.
          </p>
          {memNote && <p style={{ color: colors.yellow }}>{memNote}</p>}
          <div style={{ marginBottom: 10 }}>
            {memEvents.length === 0 && <div style={{ color: colors.gray }}>Мероприятий в статистике нет.</div>}
            {memEvents.map((e) => (
              <div key={e.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 0", borderTop: `1px solid ${colors.field}`, fontSize: 14 }}>
                <span>
                  {e.date} · {e.title}
                </span>
                <span style={{ display: "flex", gap: 6 }}>
                  {e.spread ? (
                    <button type="button" style={{ ...tabButton(false), padding: "4px 10px" }} onClick={onOpenMemories}>
                      Открыть книгу
                    </button>
                  ) : (
                    <button
                      type="button"
                      style={{ ...tabButton(false), padding: "4px 10px" }}
                      onClick={() =>
                        request("/api/memories/spreads", "POST", { event_id: e.id }).then(({ status, data }) => {
                          if (status === 200) {
                            setMemNote("Разворот создан");
                            void loadMemoriesAdmin();
                          } else setMemNote(data.error ?? "Не получилось");
                        })
                      }
                    >
                      Создать разворот
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>

          <b>Кто может редактировать</b>
          <div style={{ color: colors.gray, fontSize: 13, marginTop: 2 }}>
            Комсостав может отдельно разрешить участнику создавать и редактировать развороты.
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 6 }}>
            {memUsers.map((u) => (
              <label key={u.id} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={Boolean(u.can_edit_memories)}
                  onChange={(e) =>
                    request(`/api/committee/memories-editors/${u.id}`, "POST", { allow: e.target.checked }).then(({ status }) => {
                      if (status === 200) void loadMemoriesAdmin();
                    })
                  }
                />
                {u.full_name}
              </label>
            ))}
          </div>
        </div>
      )}

    </section>
  );
}

function PendingCard({
  user,
  onDecide,
}: {
  user: User;
  onDecide: (id: number, action: "approve" | "reject", role?: string) => void;
}) {
  const [role, setRole] = useState("candidate");
  return (
    <div style={card}>
      <div><b>{user.full_name}</b></div>
      <div>{user.email}</div>
      <div>{user.phone}</div>
      <label>
        Роль
        <select style={input} value={role} onChange={(e) => setRole(e.target.value)}>
          {["candidate", "fighter", "master", "commissar", "commander", "press", "ex_commander", "ex_commissar", "ex_master"].map((r) => (
            <option key={r} value={r}>{roleLabel(r)}</option>
          ))}
        </select>
      </label>
      <div style={{ display: "flex", gap: 8 }}>
        <button style={button} onClick={() => onDecide(user.id, "approve", role)}>Подтвердить</button>
        <button style={button} onClick={() => onDecide(user.id, "reject")}>Отклонить</button>
      </div>
    </div>
  );
}

// Право писать в «Важное»: выдаёт комсостав. Комсостав пишет туда всегда.
function ImportantAccess() {
  const [members, setMembers] = useState<{ id: number; full_name: string; role: string; can_post_important: number }[]>([]);
  const [message, setMessage] = useState("");

  async function load() {
    const { status, data } = await request("/api/admin/members");
    if (status === 200) setMembers(data.members ?? []);
    else setMessage(data.error ?? "Не удалось загрузить список");
  }

  useEffect(() => {
    load();
  }, []);

  async function toggle(id: number, allow: boolean) {
    const { status, data } = await request(`/api/admin/users/${id}/important`, "POST", { allow });
    if (status === 200) await load();
    else setMessage(data.error ?? "Не удалось сохранить");
  }

  return (
    <div style={card}>
      <h3 style={{ marginTop: 0 }}>Право писать в «Важное»</h3>
      <p style={{ color: colors.gray, fontSize: 14, marginTop: 0 }}>
        Комсостав пишет в «Важное» всегда. Отметьте участников, которым тоже можно писать.
      </p>
      {members.map((m) => (
        <label key={m.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}>
          <input type="checkbox" checked={!!m.can_post_important} onChange={(e) => toggle(m.id, e.target.checked)} />
          <span>{m.full_name}</span>
          <span style={{ color: colors.gray, fontSize: 13 }}>{roleLabel(m.role)}</span>
        </label>
      ))}
      {message && <p>{message}</p>}
    </div>
  );
}

// Бюджет на месяц: три столбика — доходы, расходы, остаток
function BudgetChart({
  income,
  expense,
  balance,
  debt,
  paid,
}: {
  income: number;
  expense: number;
  balance: number;
  debt: number;
  paid: number;
}) {
  const max = Math.max(1, income, expense, Math.abs(balance), debt, paid);
  const w = 620;
  const h = 260;
  const padL = 46;
  const padR = 12;
  const padT = 20;
  const padB = 38;
  const plotH = h - padT - padB;
  const plotW = w - padL - padR;
  const bars = [
    { label: "Доходы", value: income, color: "#9fe3b0" },
    { label: "Расходы", value: expense, color: "#ff8a8a" },
    { label: "Остаток", value: balance, color: "#ffe9a8" },
    { label: "Должны", value: debt, color: "#b9a8e8" },
    { label: "Отдали", value: paid, color: "#8fc7e8" },
  ];
  const bw = Math.min(70, plotW / 6);
  const step = plotW / bars.length;
  const yOf = (v: number) => padT + plotH - (Math.max(0, v) / max) * plotH;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "auto", display: "block" }}>
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f}>
          <line x1={padL} x2={w - padR} y1={padT + plotH * f} y2={padT + plotH * f} stroke="#1e3a5f" strokeDasharray="3 4" />
          <text x={padL - 6} y={padT + plotH * f + 4} fontSize="10" fill="#94a3b8" textAnchor="end">
            {Math.round(max * (1 - f))}
          </text>
        </g>
      ))}
      {bars.map((b, i) => {
        const x = padL + step * i + (step - bw) / 2;
        const y = yOf(b.value);
        return (
          <g key={b.label}>
            <rect x={x} y={y} width={bw} height={Math.max(0, padT + plotH - y)} rx={3} fill={b.color} opacity={b.value === 0 ? 0.25 : 0.85}>
              <title>{`${b.label}: ${b.value}`}</title>
            </rect>
            <text x={x + bw / 2} y={y - 4} fontSize="11" fill="#e2e8f0" textAnchor="middle">
              {b.value}
            </text>
            <text x={x + bw / 2} y={h - 14} fontSize="11" fill="#94a3b8" textAnchor="middle">
              {b.label}
            </text>
          </g>
        );
      })}
      <line x1={padL} x2={w - padR} y1={padT + plotH} y2={padT + plotH} stroke="#94a3b8" />
    </svg>
  );
}
