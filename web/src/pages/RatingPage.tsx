import { useEffect, useState } from "react";
import { User, request, roleLabel } from "../api";
import { askConfirm } from "../PromptDialog";
import { button, card, colors, input, tabButton } from "../styles";

interface RatingRow {
  user_id: number;
  name: string;
  role: string;
  points: number;
  events: number;
  present: number;
  late: number;
  excused: number;
  absent: number;
}

interface RatingData {
  mode: string;
  year: number;
  month: number;
  quarter: number;
  from: string;
  to: string;
  total: number;
  events: number;
  attendance_pct: number;
  best: { name: string; points: number }[];
  rating: RatingRow[];
  monthly: number[];
}

interface PersonData {
  user: { id: number; name: string; role: string };
  from: string;
  to: string;
  total: number;
  events: number;
  rank: number;
  participants: number;
  attendance_pct: number;
  counts: { present: number; late: number; excused: number; absent: number };
  sums: { activity: number; help: number; rules: number; communication: number };
  monthly: number[];
  list: { date: string; title: string; attendance: string; activity: number; help: number; rules: number; communication: number; points: number }[];
}

const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const QUARTERS = ["Январь–Апрель", "Май–Август", "Сентябрь–Декабрь"];



export function RatingPage({ viewer }: { viewer: User }) {
  const now = new Date();
  const [mode, setMode] = useState<"month" | "quarter" | "year">("month");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [quarter, setQuarter] = useState(Math.min(3, Math.floor(now.getMonth() / 4) + 1));
  const [data, setData] = useState<RatingData | null>(null);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [users, setUsers] = useState<{ id: number; full_name: string; role: string }[]>([]);
  const [events, setEvents] = useState<{ id: number; date: string; title: string; entries: number }[]>([]);
  const [eventDate, setEventDate] = useState(now.toISOString().slice(0, 10));
  const [eventTitle, setEventTitle] = useState("");
  const [rows, setRows] = useState<Record<number, { attendance: string; activity: string; help: string; rules: string; communication: string }>>({});

  const canEdit = viewer.is_admin || viewer.permissions?.rating_edit === true;
  const [personId, setPersonId] = useState<number | null>(null);
  const [person, setPerson] = useState<PersonData | null>(null);
  const [personErr, setPersonErr] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);

  async function load() {
    const params = new URLSearchParams({ mode, year: String(year), month: String(month), quarter: String(quarter) });
    const { status, data: d } = await request(`/api/rating?${params.toString()}`);
    if (status === 200) {
      setData(d);
      setErr("");
    } else setErr(d.error ?? "Не удалось загрузить статистику");
  }

  async function loadCommittee() {
    if (!canEdit) return;
    const [u, e] = await Promise.all([request("/api/canEdit/users"), request("/api/rating/events")]);
    if (u.status === 200) setUsers(u.data.users ?? []);
    if (e.status === 200) setEvents(e.data.events ?? []);
  }

  useEffect(() => {
    void load();
  }, [mode, year, month, quarter]);

  useEffect(() => {
    void loadCommittee();
  }, []);

  useEffect(() => {
    if (!personId) {
      setPerson(null);
      return;
    }
    const params = new URLSearchParams({ mode, year: String(year), month: String(month), quarter: String(quarter) });
    request(`/api/rating/user/${personId}?${params.toString()}`).then(({ status, data: d }) => {
      if (status === 200) {
        setPerson(d);
        setPersonErr("");
      } else setPersonErr(d.error ?? "Не удалось загрузить");
    });
  }, [personId, mode, year, month, quarter]);

  function rowOf(id: number) {
    return rows[id] ?? { attendance: "present", activity: "0", help: "0", rules: "0", communication: "0" };
  }

  function setRow(id: number, patch: Partial<ReturnType<typeof rowOf>>) {
    setRows((cur) => ({ ...cur, [id]: { ...rowOf(id), ...patch } }));
  }

  async function startEdit(id: number) {
    const { status, data: d } = await request(`/api/rating/events/${id}`);
    if (status !== 200) {
      setNote(d.error ?? "Не удалось открыть событие");
      return;
    }
    const ev = d.event;
    setEditingId(ev.id);
    setEventDate(ev.date);
    setEventTitle(ev.title);
    const next: Record<number, { attendance: string; activity: string; help: string; rules: string; communication: string }> = {};
    for (const e of ev.entries) {
      next[e.user_id] = {
        attendance: e.attendance,
        activity: String(e.activity),
        help: String(e.help),
        rules: String(e.rules),
        communication: String(e.communication),
      };
    }
    setRows(next);
    setShowForm(true);
  }

  async function saveEvent() {
    const entries = users.map((u) => ({ user_id: u.id, ...rowOf(u.id) }));
    const url = editingId ? `/api/rating/events/${editingId}` : "/api/rating/events";
    const method = editingId ? "PUT" : "POST";
    const { status, data: d } = await request(url, method, {
      date: eventDate,
      title: eventTitle,
      entries: entries.map((e) => ({
        user_id: e.user_id,
        attendance: e.attendance,
        activity: Number(e.activity) || 0,
        help: Number(e.help) || 0,
        rules: Number(e.rules) || 0,
        communication: Number(e.communication) || 0,
      })),
    });
    if (status === 200) {
      setNote("Событие сохранено");
      setEventTitle("");
      setRows({});
      setEditingId(null);
      setShowForm(false);
      await Promise.all([load(), loadCommittee()]);
    } else setNote(d.error ?? "Не получилось сохранить");
  }


  return (
    <section>
      <h2 style={{ marginTop: 0 }}>Статистика</h2>
      <div style={{ fontSize: 13, color: "#8aa0b4", margin: "4px 0 14px" }}>Рейтинг и активность отряда</div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        {(
          [
            ["month", "Месяц"],
            ["quarter", "Квартал"],
            ["year", "Год"],
          ] as [typeof mode, string][]
        ).map(([key, label]) => (
          <button key={key} type="button" style={tabButton(mode === key)} onClick={() => setMode(key)}>
            {label}
          </button>
        ))}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        <select style={{ ...input, width: "auto", marginBottom: 0 }} value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {[2026, 2027].map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        {mode === "month" && (
          <select style={{ ...input, width: "auto", marginBottom: 0 }} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
        )}
        {mode === "quarter" && (
          <select style={{ ...input, width: "auto", marginBottom: 0 }} value={quarter} onChange={(e) => setQuarter(Number(e.target.value))}>
            {QUARTERS.map((q, i) => (
              <option key={q} value={i + 1}>
                {q}
              </option>
            ))}
          </select>
        )}
      </div>

      {err && <p style={{ color: "#ff8a8a" }}>{err}</p>}
      {note && <p style={{ color: colors.yellow }}>{note}</p>}

      {data && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, marginBottom: 14 }}>
            <Card title="Событий" value={String(data.events)} />
            <Card title="Посещаемость отряда" value={`${data.attendance_pct}%`} />
            <Card
              title="Лучший"
              value={data.best[0] ? data.best[0].name : "—"}
              hint={data.best[0] ? `${data.best[0].points} баллов` : ""}
            />
          </div>

          <div style={{ ...card }}>
            <b>Баллы по участникам</b>
            <PeopleChart rows={data.rating} onSelect={setPersonId} />
          </div>

          <div style={{ ...card, overflowX: "auto" }}>
            <b>Рейтинг за период</b>
            {data.rating.length === 0 && <p style={{ color: colors.gray }}>Пока нет событий за этот период.</p>}
            {data.rating.length > 0 && (
              <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 8 }}>
                <thead>
                  <tr style={{ color: colors.gray, fontSize: 13 }}>
                    <th style={{ textAlign: "left", padding: 6 }}>#</th>
                    <th style={{ textAlign: "left", padding: 6 }}>Участник</th>
                    <th style={{ padding: 6 }}>Баллы</th>
                    <th style={{ padding: 6 }}>Событий</th>
                    <th style={{ padding: 6 }}>Был</th>
                    <th style={{ padding: 6 }}>Опоздал</th>
                    <th style={{ padding: 6 }}>Уваж.</th>
                    <th style={{ padding: 6 }}>Не был</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rating.map((r, i) => (
                    <tr key={r.user_id} onClick={() => setPersonId(r.user_id)} style={{ borderTop: `1px solid ${colors.field}`, fontSize: 14, cursor: "pointer" }}>
                      <td style={{ padding: 6 }}>{i + 1}</td>
                      <td style={{ padding: 6 }}>
                        {r.name} <span style={{ color: colors.gray, fontSize: 12 }}>{roleLabel(r.role)}</span>
                      </td>
                      <td style={{ padding: 6, textAlign: "center" }}>
                        <b>{r.points}</b>
                      </td>
                      <td style={{ padding: 6, textAlign: "center" }}>{r.events}</td>
                      <td style={{ padding: 6, textAlign: "center" }}>{r.present}</td>
                      <td style={{ padding: 6, textAlign: "center" }}>{r.late}</td>
                      <td style={{ padding: 6, textAlign: "center" }}>{r.excused}</td>
                      <td style={{ padding: 6, textAlign: "center" }}>{r.absent}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {canEdit && (
            <div style={{ ...card }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <b>События</b>
                <button
                  type="button"
                  style={{ ...button, width: "auto", padding: "8px 14px" }}
                  onClick={() => {
                    if (showForm) {
                      setShowForm(false);
                      return;
                    }
                    setEditingId(null);
                    setEventTitle("");
                    setRows({});
                    setEventDate(new Date().toISOString().slice(0, 10));
                    setShowForm(true);
                  }}
                >
                  {showForm ? "Скрыть форму" : "Добавить событие"}
                </button>
              </div>

              {showForm && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontWeight: 700, marginBottom: 6 }}>{editingId ? "Редактировать событие" : "Новое событие"}</div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <input style={{ ...input, width: 170, marginBottom: 0 }} type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
                    <input style={{ ...input, flex: 1, minWidth: 220, marginBottom: 0 }} placeholder="Название события" value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} />
                  </div>
                  <div style={{ marginTop: 8, color: colors.gray, fontSize: 13 }}>
                    Все участники попадают в событие. Оценки могут быть отрицательными, максимум за событие — 10 баллов.
                  </div>
                  <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 6, color: colors.gray, fontSize: 12 }}>
                    <span style={{ minWidth: 220, flex: 1 }}>Участник</span>
                    <span style={{ width: 150 }}>Посещение</span>
                    <span style={{ width: 64, textAlign: "center" }} title="Активность в штабе">
                      Актив.
                    </span>
                    <span style={{ width: 64, textAlign: "center" }} title="Помощь комсоставу">
                      Помощь
                    </span>
                    <span style={{ width: 64, textAlign: "center" }} title="Соблюдение правил">
                      Правила
                    </span>
                    <span style={{ width: 64, textAlign: "center" }} title="Коммуникация с отрядами">
                      Коммун.
                    </span>
                  </div>
                  {users.map((u) => {
                    const r = rowOf(u.id);
                    return (
                      <div key={u.id} style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", padding: "4px 0", borderBottom: `1px solid ${colors.field}` }}>
                        <span style={{ minWidth: 220, flex: 1 }}>{u.full_name}</span>
                        <select style={{ ...input, width: 150, marginBottom: 0 }} value={r.attendance} onChange={(e) => setRow(u.id, { attendance: e.target.value })}>
                          <option value="present">Был</option>
                          <option value="late">Опоздал</option>
                          <option value="excused">По уваж. причине</option>
                          <option value="absent">Не был</option>
                        </select>
                        {(["activity", "help", "rules", "communication"] as const).map((key) => (
                          <input
                            key={key}
                            title={
                              key === "activity"
                                ? "Активность в штабе"
                                : key === "help"
                                  ? "Помощь комсоставу"
                                  : key === "rules"
                                    ? "Соблюдение правил"
                                    : "Коммуникация с отрядами"
                            }
                            style={{ ...input, width: 64, marginBottom: 0 }}
                            type="number"
                            min={-10}
                            max={10}
                            value={r[key]}
                            onChange={(e) => setRow(u.id, { [key]: e.target.value })}
                          />
                        ))}
                      </div>
                    );
                  })}
                  <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                    <button type="button" style={{ ...button, width: "auto", padding: "8px 16px" }} onClick={() => void saveEvent()}>
                      Сохранить событие
                    </button>
                  </div>
                  <div style={{ color: colors.gray, fontSize: 12, marginTop: 4 }}>
                    Поля после «Был»: активность в штабе, помощь комсоставу, соблюдение правил, коммуникация с отрядами.
                  </div>
                </div>
              )}

              <div style={{ marginTop: 10 }}>
                {events.length === 0 && <p style={{ color: colors.gray }}>Событий ещё нет.</p>}
                {events.map((e) => (
                  <div key={e.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 0", borderTop: `1px solid ${colors.field}`, fontSize: 14 }}>
                    <span>
                      {e.date} · {e.title} <span style={{ color: colors.gray }}>({e.entries})</span>
                    </span>
                    <span style={{ display: "flex", gap: 6 }}>
                      <button type="button" style={{ ...tabButton(false), padding: "4px 10px" }} onClick={() => void startEdit(e.id)}>
                        Изменить
                      </button>
                      <button
                        type="button"
                        style={{ ...tabButton(false), padding: "4px 10px", color: "#ff8a8a" }}
                        onClick={async () => {
                          if (await askConfirm(`Удалить событие «${e.title}»?`))
                            request(`/api/rating/events/${e.id}`, "DELETE").then(({ status }) => {
                              if (status === 200) void Promise.all([load(), loadCommittee()]);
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

      {personId && (
        <div
          onClick={() => setPersonId(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 80 }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ ...card, marginBottom: 0, width: "min(860px, 100%)", maxHeight: "88vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
              <b style={{ fontSize: 18 }}>Статистика участника</b>
              <button type="button" style={{ ...tabButton(false), padding: "4px 10px" }} onClick={() => setPersonId(null)}>
                Закрыть
              </button>
            </div>
            {personErr && <p style={{ color: "#ff8a8a" }}>{personErr}</p>}
            {!person && !personErr && <p style={{ color: colors.gray }}>Загружаю…</p>}
            {person && (
              <>
                <div style={{ fontSize: 17, marginTop: 4 }}>
                  {person.user.name} <span style={{ color: colors.gray, fontSize: 13 }}>{roleLabel(person.user.role)}</span>
                </div>
                <div style={{ color: colors.gray, fontSize: 13 }}>
                  {person.from} — {person.to}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8, marginTop: 10 }}>
                  <Card title="Баллы" value={String(person.total)} />
                  <Card title="Место" value={`${person.rank} из ${person.participants}`} />
                  <Card title="Событий" value={String(person.events)} />
                  <Card title="Посещаемость" value={`${person.attendance_pct}%`} />
                </div>

                <div style={{ marginTop: 10 }}>
                  <b>Баллы по месяцам</b>
                  <BarChart monthly={person.monthly} max={Math.max(1, ...person.monthly)} />
                </div>

                <div style={{ marginTop: 8 }}>
                  <b>Посещение</b>: был {person.counts.present} · опоздал {person.counts.late} · уваж. {person.counts.excused} · не был {person.counts.absent}
                </div>

                <div style={{ marginTop: 8 }}>
                  <b>Суммы по критериям</b>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 6, marginTop: 4 }}>
                    {[
                      ["Активность в штабе", person.sums.activity],
                      ["Помощь комсоставу", person.sums.help],
                      ["Соблюдение правил", person.sums.rules],
                      ["Коммуникация с отрядами", person.sums.communication],
                    ].map(([label, sum]) => (
                      <div key={String(label)} style={{ fontSize: 13 }}>
                        {label}: <b>{String(sum)}</b>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ marginTop: 10, overflowX: "auto" }}>
                  <b>События</b>
                  {person.list.length === 0 && <p style={{ color: colors.gray }}>За этот период событий нет.</p>}
                  {person.list.length > 0 && (
                    <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 6 }}>
                      <thead>
                        <tr style={{ color: colors.gray, fontSize: 12 }}>
                          <th style={{ textAlign: "left", padding: 4 }}>Дата</th>
                          <th style={{ textAlign: "left", padding: 4 }}>Событие</th>
                          <th style={{ padding: 4 }}>Посещение</th>
                          <th style={{ padding: 4 }}>Акт.</th>
                          <th style={{ padding: 4 }}>Пом.</th>
                          <th style={{ padding: 4 }}>Пр.</th>
                          <th style={{ padding: 4 }}>Ком.</th>
                          <th style={{ padding: 4 }}>Баллы</th>
                        </tr>
                      </thead>
                      <tbody>
                        {person.list.map((e, i) => (
                          <tr key={i} style={{ borderTop: `1px solid ${colors.field}`, fontSize: 13 }}>
                            <td style={{ padding: 4 }}>{e.date}</td>
                            <td style={{ padding: 4 }}>{e.title}</td>
                            <td style={{ padding: 4, textAlign: "center" }}>
                              {e.attendance === "present" ? "был" : e.attendance === "late" ? "опоздал" : e.attendance === "excused" ? "уваж." : "не был"}
                            </td>
                            <td style={{ padding: 4, textAlign: "center" }}>{e.activity}</td>
                            <td style={{ padding: 4, textAlign: "center" }}>{e.help}</td>
                            <td style={{ padding: 4, textAlign: "center" }}>{e.rules}</td>
                            <td style={{ padding: 4, textAlign: "center" }}>{e.communication}</td>
                            <td style={{ padding: 4, textAlign: "center" }}>
                              <b>{e.points}</b>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

        </>
      )}
    </section>
  );
}

function Card({ title, value, hint }: { title: string; value: string; hint?: string }) {
  return (
    <div style={{ ...card, marginBottom: 0 }}>
      <div style={{ color: colors.gray, fontSize: 13 }}>{title}</div>
      <div style={{ fontSize: 24, fontWeight: 700 }}>{value}</div>
      {hint && <div style={{ color: colors.gray, fontSize: 12 }}>{hint}</div>}
    </div>
  );
}

function BarChart({ monthly, max }: { monthly: number[]; max: number }) {
  const w = 680;
  const h = 200;
  const gap = 6;
  const bw = (w - gap * 11) / 12;
  return (
    <svg viewBox={`0 0 ${w} ${h + 24}`} style={{ width: "100%", height: "auto", display: "block" }}>
      {monthly.map((v, i) => {
        const bh = Math.max(0, (v / max) * (h - 20));
        const y = h - bh;
        return (
          <g key={i}>
            <rect x={i * (bw + gap)} y={y} width={bw} height={bh} rx={3} fill={v < 0 ? "#ef4444" : "#34d399"} opacity={v === 0 ? 0.2 : 0.9}>
              <title>{`${MONTHS[i]}: ${v}`}</title>
            </rect>
            {v !== 0 && (
              <text x={i * (bw + gap) + bw / 2} y={y - 4} fontSize="10" fill="#e2e8f0" textAnchor="middle">
                {v}
              </text>
            )}
            <text x={i * (bw + gap) + bw / 2} y={h + 16} fontSize="9" fill="#94a3b8" textAnchor="middle">
              {MONTHS[i].slice(0, 3)}
            </text>
          </g>
        );
      })}
      <line x1={0} x2={w} y1={h} y2={h} stroke="#94a3b8" strokeWidth="1" />
    </svg>
  );
}

// Вертикальный график: столбик на каждого участника, имена под столбиками
function PeopleChart({ rows, onSelect }: { rows: RatingRow[]; onSelect?: (id: number) => void }) {
  if (rows.length === 0) return <p style={{ color: colors.gray }}>Пока нет данных за период.</p>;
  const maxPos = Math.max(0, ...rows.map((r) => r.points));
  const maxNeg = Math.max(0, ...rows.map((r) => -r.points));
  const span = Math.max(1, maxPos + maxNeg);
  const w = 680;
  const h = 280;
  const padL = 12;
  const padR = 12;
  const padT = 20;
  const padB = 84;
  const plotH = h - padT - padB;
  const scale = plotH / span;
  const zeroY = padT + maxPos * scale;
  const step = (w - padL - padR) / rows.length;
  const bw = Math.min(64, step * 0.6);
  const rotate = rows.length > 5;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "auto", display: "block", marginTop: 8 }}>
      {[0, 0.25, 0.5, 0.75, 1].map((f) => {
        const y = padT + plotH * f;
        return <line key={f} x1={padL} x2={w - padR} y1={y} y2={y} stroke="#1e3a5f" strokeDasharray="3 4" strokeWidth="1" />;
      })}

      {rows.map((r, i) => {
        const x = padL + step * i + (step - bw) / 2;
        const positive = r.points >= 0;
        const height = Math.abs(r.points) * scale;
        const y = positive ? zeroY - height : zeroY;
        return (
          <g key={r.user_id}>
            <rect x={x} y={y} width={bw} height={Math.max(1, height)} rx={3} fill="#3b82f6" opacity={r.points === 0 ? 0.25 : 0.9}>
              <title>{`${r.name}: ${r.points}`}</title>
            </rect>
            <text x={x + bw / 2} y={positive ? y - 4 : y + height + 12} fontSize="10" fill="#e2e8f0" textAnchor="middle">
              {r.points}
            </text>
            {rotate ? (
              <text
                x={x + bw / 2}
                y={zeroY + 14}
                fontSize="9"
                fill="#94a3b8"
                textAnchor="end"
                transform={`rotate(-30 ${x + bw / 2} ${zeroY + 14})`}
                style={{ cursor: "pointer" }}
                onClick={() => onSelect?.(r.user_id)}
              >
                {r.name}
              </text>
            ) : (
              <text
                x={x + bw / 2}
                y={zeroY + 14}
                fontSize="9"
                fill="#94a3b8"
                textAnchor="middle"
                style={{ cursor: "pointer" }}
                onClick={() => onSelect?.(r.user_id)}
              >
                {r.name.length > 14 ? r.name.slice(0, 13) + "…" : r.name}
              </text>
            )}
          </g>
        );
      })}

      <line x1={padL} x2={w - padR} y1={zeroY} y2={zeroY} stroke="#94a3b8" strokeWidth="1" />
    </svg>
  );
}
