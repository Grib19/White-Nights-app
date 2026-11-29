import { useEffect, useState } from "react";
import { User, request, roleLabel } from "../api";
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

const MONTHS = ["РЇРЅРІР°СЂСЊ", "Р¤РµРІСЂР°Р»СЊ", "РњР°СЂС‚", "РђРїСЂРµР»СЊ", "РњР°Р№", "РСЋРЅСЊ", "РСЋР»СЊ", "РђРІРіСѓСЃС‚", "РЎРµРЅС‚СЏР±СЂСЊ", "РћРєС‚СЏР±СЂСЊ", "РќРѕСЏР±СЂСЊ", "Р”РµРєР°Р±СЂСЊ"];
const QUARTERS = ["РЇРЅРІР°СЂСЊвЂ“РђРїСЂРµР»СЊ", "РњР°Р№вЂ“РђРІРіСѓСЃС‚", "РЎРµРЅС‚СЏР±СЂСЊвЂ“Р”РµРєР°Р±СЂСЊ"];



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

  const committee = viewer.is_admin || ["master", "commissar", "commander"].includes(viewer.role);
  const [personId, setPersonId] = useState<number | null>(null);
  const [person, setPerson] = useState<PersonData | null>(null);
  const [personErr, setPersonErr] = useState("");

  async function load() {
    const params = new URLSearchParams({ mode, year: String(year), month: String(month), quarter: String(quarter) });
    const { status, data: d } = await request(`/api/rating?${params.toString()}`);
    if (status === 200) {
      setData(d);
      setErr("");
    } else setErr(d.error ?? "РќРµ СѓРґР°Р»РѕСЃСЊ Р·Р°РіСЂСѓР·РёС‚СЊ СЃС‚Р°С‚РёСЃС‚РёРєСѓ");
  }

  async function loadCommittee() {
    if (!committee) return;
    const [u, e] = await Promise.all([request("/api/committee/users"), request("/api/rating/events")]);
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
      } else setPersonErr(d.error ?? "РќРµ СѓРґР°Р»РѕСЃСЊ Р·Р°РіСЂСѓР·РёС‚СЊ");
    });
  }, [personId, mode, year, month, quarter]);

  function rowOf(id: number) {
    return rows[id] ?? { attendance: "present", activity: "0", help: "0", rules: "0", communication: "0" };
  }

  function setRow(id: number, patch: Partial<ReturnType<typeof rowOf>>) {
    setRows((cur) => ({ ...cur, [id]: { ...rowOf(id), ...patch } }));
  }

  async function saveEvent() {
    const entries = users
      .map((u) => ({ user_id: u.id, ...rowOf(u.id) }))
      .filter((e) => rows[e.user_id]);
    const { status, data: d } = await request("/api/rating/events", "POST", {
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
      setNote("РЎРѕР±С‹С‚РёРµ СЃРѕС…СЂР°РЅРµРЅРѕ");
      setEventTitle("");
      setRows({});
      setShowForm(false);
      await Promise.all([load(), loadCommittee()]);
    } else setNote(d.error ?? "РќРµ РїРѕР»СѓС‡РёР»РѕСЃСЊ СЃРѕС…СЂР°РЅРёС‚СЊ");
  }

  const maxMonthly = Math.max(1, ...(data?.monthly ?? [1]));

  return (
    <section>
      <h2 style={{ marginTop: 0 }}>РЎС‚Р°С‚РёСЃС‚РёРєР°</h2>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        {(
          [
            ["month", "РњРµСЃСЏС†"],
            ["quarter", "РљРІР°СЂС‚Р°Р»"],
            ["year", "Р“РѕРґ"],
          ] as [typeof mode, string][]
        ).map(([key, label]) => (
          <button key={key} type="button" style={tabButton(mode === key)} onClick={() => setMode(key)}>
            {label}
          </button>
        ))}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        <select style={{ ...input, width: "auto", marginBottom: 0 }} value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {[0, 1, 2, 3].map((d) => {
            const y = now.getFullYear() - d;
            return (
              <option key={y} value={y}>
                {y}
              </option>
            );
          })}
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
            <Card title="Р‘Р°Р»Р»С‹ Р·Р° РїРµСЂРёРѕРґ" value={String(data.total)} />
            <Card title="РЎРѕР±С‹С‚РёР№" value={String(data.events)} />
            <Card title="РџРѕСЃРµС‰Р°РµРјРѕСЃС‚СЊ" value={`${data.attendance_pct}%`} />
            <Card
              title="Р›СѓС‡С€РёР№"
              value={data.best[0] ? data.best[0].name : "вЂ”"}
              hint={data.best[0] ? `${data.best[0].points} Р±Р°Р»Р»РѕРІ` : ""}
            />
          </div>

          <div style={{ ...card }}>
            <b>Р‘Р°Р»Р»С‹ РїРѕ РјРµСЃСЏС†Р°Рј Р·Р° {data.year}</b>
            <BarChart monthly={data.monthly} max={maxMonthly} />
          </div>

          <div style={{ ...card, overflowX: "auto" }}>
            <b>Р РµР№С‚РёРЅРі Р·Р° РїРµСЂРёРѕРґ</b>
            {data.rating.length === 0 && <p style={{ color: colors.gray }}>РџРѕРєР° РЅРµС‚ СЃРѕР±С‹С‚РёР№ Р·Р° СЌС‚РѕС‚ РїРµСЂРёРѕРґ.</p>}
            {data.rating.length > 0 && (
              <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 8 }}>
                <thead>
                  <tr style={{ color: colors.gray, fontSize: 13 }}>
                    <th style={{ textAlign: "left", padding: 6 }}>#</th>
                    <th style={{ textAlign: "left", padding: 6 }}>РЈС‡Р°СЃС‚РЅРёРє</th>
                    <th style={{ padding: 6 }}>Р‘Р°Р»Р»С‹</th>
                    <th style={{ padding: 6 }}>РЎРѕР±С‹С‚РёР№</th>
                    <th style={{ padding: 6 }}>Р‘С‹Р»</th>
                    <th style={{ padding: 6 }}>РћРїРѕР·РґР°Р»</th>
                    <th style={{ padding: 6 }}>РЈРІР°Р¶.</th>
                    <th style={{ padding: 6 }}>РќРµ Р±С‹Р»</th>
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

          {committee && (
            <div style={{ ...card }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <b>РЎРѕР±С‹С‚РёСЏ</b>
                <button type="button" style={{ ...button, width: "auto", padding: "8px 14px" }} onClick={() => setShowForm((v) => !v)}>
                  {showForm ? "РЎРєСЂС‹С‚СЊ С„РѕСЂРјСѓ" : "Р”РѕР±Р°РІРёС‚СЊ СЃРѕР±С‹С‚РёРµ"}
                </button>
              </div>

              {showForm && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <input style={{ ...input, width: 170, marginBottom: 0 }} type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
                    <input style={{ ...input, flex: 1, minWidth: 220, marginBottom: 0 }} placeholder="РќР°Р·РІР°РЅРёРµ СЃРѕР±С‹С‚РёСЏ" value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} />
                  </div>
                  <div style={{ marginTop: 8, color: colors.gray, fontSize: 13 }}>
                    РћС‚РјРµС‚СЊС‚Рµ СѓС‡Р°СЃС‚РЅРёРєРѕРІ Рё РїРѕСЃС‚Р°РІСЊС‚Рµ РѕС†РµРЅРєРё (0вЂ“5). РљС‚Рѕ РЅРµ РѕС‚РјРµС‡РµРЅ вЂ” РІ СЃРѕР±С‹С‚РёРµ РЅРµ РїРѕРїР°РґР°РµС‚.
                  </div>
                  <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 6, color: colors.gray, fontSize: 12 }}>
                    <span style={{ minWidth: 220, flex: 1 }}>РЈС‡Р°СЃС‚РЅРёРє</span>
                    <span style={{ width: 150 }}>РџРѕСЃРµС‰РµРЅРёРµ</span>
                    <span style={{ width: 64, textAlign: "center" }} title="РђРєС‚РёРІРЅРѕСЃС‚СЊ РІ С€С‚Р°Р±Рµ">
                      РђРєС‚РёРІ.
                    </span>
                    <span style={{ width: 64, textAlign: "center" }} title="РџРѕРјРѕС‰СЊ РєРѕРјСЃРѕСЃС‚Р°РІСѓ">
                      РџРѕРјРѕС‰СЊ
                    </span>
                    <span style={{ width: 64, textAlign: "center" }} title="РЎРѕР±Р»СЋРґРµРЅРёРµ РїСЂР°РІРёР»">
                      РџСЂР°РІРёР»Р°
                    </span>
                    <span style={{ width: 64, textAlign: "center" }} title="РљРѕРјРјСѓРЅРёРєР°С†РёСЏ СЃ РѕС‚СЂСЏРґР°РјРё">
                      РљРѕРјРјСѓРЅ.
                    </span>
                  </div>
                  {users.map((u) => {
                    const r = rowOf(u.id);
                    const on = rows[u.id] !== undefined;
                    return (
                      <div key={u.id} style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", padding: "4px 0", borderBottom: `1px solid ${colors.field}` }}>
                        <label style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 220, flex: 1 }}>
                          <input type="checkbox" checked={on} onChange={(e) => setRows((cur) => {
                            const next = { ...cur };
                            if (e.target.checked) next[u.id] = { attendance: "present", activity: "0", help: "0", rules: "0", communication: "0" };
                            else delete next[u.id];
                            return next;
                          })} />
                          {u.full_name}
                        </label>
                        <select style={{ ...input, width: 150, marginBottom: 0 }} value={r.attendance} disabled={!on} onChange={(e) => setRow(u.id, { attendance: e.target.value })}>
                          <option value="present">Р‘С‹Р»</option>
                          <option value="late">РћРїРѕР·РґР°Р»</option>
                          <option value="excused">РџРѕ СѓРІР°Р¶. РїСЂРёС‡РёРЅРµ</option>
                          <option value="absent">РќРµ Р±С‹Р»</option>
                        </select>
                        {(["activity", "help", "rules", "communication"] as const).map((key) => (
                          <input
                            key={key}
                            title={
                              key === "activity"
                                ? "РђРєС‚РёРІРЅРѕСЃС‚СЊ РІ С€С‚Р°Р±Рµ"
                                : key === "help"
                                  ? "РџРѕРјРѕС‰СЊ РєРѕРјСЃРѕСЃС‚Р°РІСѓ"
                                  : key === "rules"
                                    ? "РЎРѕР±Р»СЋРґРµРЅРёРµ РїСЂР°РІРёР»"
                                    : "РљРѕРјРјСѓРЅРёРєР°С†РёСЏ СЃ РѕС‚СЂСЏРґР°РјРё"
                            }
                            style={{ ...input, width: 64, marginBottom: 0 }}
                            type="number"
                            min={0}
                            max={5}
                            value={r[key]}
                            disabled={!on}
                            onChange={(e) => setRow(u.id, { [key]: e.target.value })}
                          />
                        ))}
                      </div>
                    );
                  })}
                  <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                    <button type="button" style={{ ...button, width: "auto", padding: "8px 16px" }} onClick={() => void saveEvent()}>
                      РЎРѕС…СЂР°РЅРёС‚СЊ СЃРѕР±С‹С‚РёРµ
                    </button>
                  </div>
                  <div style={{ color: colors.gray, fontSize: 12, marginTop: 4 }}>
                    РџРѕР»СЏ РїРѕСЃР»Рµ В«Р‘С‹Р»В»: Р°РєС‚РёРІРЅРѕСЃС‚СЊ РІ С€С‚Р°Р±Рµ, РїРѕРјРѕС‰СЊ РєРѕРјСЃРѕСЃС‚Р°РІСѓ, СЃРѕР±Р»СЋРґРµРЅРёРµ РїСЂР°РІРёР», РєРѕРјРјСѓРЅРёРєР°С†РёСЏ СЃ РѕС‚СЂСЏРґР°РјРё.
                  </div>
                </div>
              )}

              <div style={{ marginTop: 10 }}>
                {events.length === 0 && <p style={{ color: colors.gray }}>РЎРѕР±С‹С‚РёР№ РµС‰С‘ РЅРµС‚.</p>}
                {events.map((e) => (
                  <div key={e.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 0", borderTop: `1px solid ${colors.field}`, fontSize: 14 }}>
                    <span>
                      {e.date} В· {e.title} <span style={{ color: colors.gray }}>({e.entries})</span>
                    </span>
                    <button
                      type="button"
                      style={{ ...tabButton(false), padding: "4px 10px", color: "#ff8a8a" }}
                      onClick={() => {
                        if (window.confirm(`РЈРґР°Р»РёС‚СЊ СЃРѕР±С‹С‚РёРµ В«${e.title}В»?`))
                          request(`/api/rating/events/${e.id}`, "DELETE").then(({ status }) => {
                            if (status === 200) void Promise.all([load(), loadCommittee()]);
                          });
                      }}
                    >
                      РЈРґР°Р»РёС‚СЊ
                    </button>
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
              <b style={{ fontSize: 18 }}>РЎС‚Р°С‚РёСЃС‚РёРєР° СѓС‡Р°СЃС‚РЅРёРєР°</b>
              <button type="button" style={{ ...tabButton(false), padding: "4px 10px" }} onClick={() => setPersonId(null)}>
                Р—Р°РєСЂС‹С‚СЊ
              </button>
            </div>
            {personErr && <p style={{ color: "#ff8a8a" }}>{personErr}</p>}
            {!person && !personErr && <p style={{ color: colors.gray }}>Р—Р°РіСЂСѓР¶Р°СЋвЂ¦</p>}
            {person && (
              <>
                <div style={{ fontSize: 17, marginTop: 4 }}>
                  {person.user.name} <span style={{ color: colors.gray, fontSize: 13 }}>{roleLabel(person.user.role)}</span>
                </div>
                <div style={{ color: colors.gray, fontSize: 13 }}>
                  {person.from} вЂ” {person.to}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8, marginTop: 10 }}>
                  <Card title="Р‘Р°Р»Р»С‹" value={String(person.total)} />
                  <Card title="РњРµСЃС‚Рѕ" value={`${person.rank} РёР· ${person.participants}`} />
                  <Card title="РЎРѕР±С‹С‚РёР№" value={String(person.events)} />
                  <Card title="РџРѕСЃРµС‰Р°РµРјРѕСЃС‚СЊ" value={`${person.attendance_pct}%`} />
                </div>

                <div style={{ marginTop: 10 }}>
                  <b>Р‘Р°Р»Р»С‹ РїРѕ РјРµСЃСЏС†Р°Рј</b>
                  <BarChart monthly={person.monthly} max={Math.max(1, ...person.monthly)} />
                </div>

                <div style={{ marginTop: 8 }}>
                  <b>РџРѕСЃРµС‰РµРЅРёРµ</b>: Р±С‹Р» {person.counts.present} В· РѕРїРѕР·РґР°Р» {person.counts.late} В· СѓРІР°Р¶. {person.counts.excused} В· РЅРµ Р±С‹Р» {person.counts.absent}
                </div>

                <div style={{ marginTop: 8 }}>
                  <b>РЎСѓРјРјС‹ РїРѕ РєСЂРёС‚РµСЂРёСЏРј</b>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 6, marginTop: 4 }}>
                    {[
                      ["РђРєС‚РёРІРЅРѕСЃС‚СЊ РІ С€С‚Р°Р±Рµ", person.sums.activity],
                      ["РџРѕРјРѕС‰СЊ РєРѕРјСЃРѕСЃС‚Р°РІСѓ", person.sums.help],
                      ["РЎРѕР±Р»СЋРґРµРЅРёРµ РїСЂР°РІРёР»", person.sums.rules],
                      ["РљРѕРјРјСѓРЅРёРєР°С†РёСЏ СЃ РѕС‚СЂСЏРґР°РјРё", person.sums.communication],
                    ].map(([label, sum]) => (
                      <div key={String(label)} style={{ fontSize: 13 }}>
                        {label}: <b>{String(sum)}</b>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ marginTop: 10, overflowX: "auto" }}>
                  <b>РЎРѕР±С‹С‚РёСЏ</b>
                  {person.list.length === 0 && <p style={{ color: colors.gray }}>Р—Р° СЌС‚РѕС‚ РїРµСЂРёРѕРґ СЃРѕР±С‹С‚РёР№ РЅРµС‚.</p>}
                  {person.list.length > 0 && (
                    <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 6 }}>
                      <thead>
                        <tr style={{ color: colors.gray, fontSize: 12 }}>
                          <th style={{ textAlign: "left", padding: 4 }}>Р”Р°С‚Р°</th>
                          <th style={{ textAlign: "left", padding: 4 }}>РЎРѕР±С‹С‚РёРµ</th>
                          <th style={{ padding: 4 }}>РџРѕСЃРµС‰РµРЅРёРµ</th>
                          <th style={{ padding: 4 }}>РђРєС‚.</th>
                          <th style={{ padding: 4 }}>РџРѕРј.</th>
                          <th style={{ padding: 4 }}>РџСЂ.</th>
                          <th style={{ padding: 4 }}>РљРѕРј.</th>
                          <th style={{ padding: 4 }}>Р‘Р°Р»Р»С‹</th>
                        </tr>
                      </thead>
                      <tbody>
                        {person.list.map((e, i) => (
                          <tr key={i} style={{ borderTop: `1px solid ${colors.field}`, fontSize: 13 }}>
                            <td style={{ padding: 4 }}>{e.date}</td>
                            <td style={{ padding: 4 }}>{e.title}</td>
                            <td style={{ padding: 4, textAlign: "center" }}>
                              {e.attendance === "present" ? "Р±С‹Р»" : e.attendance === "late" ? "РѕРїРѕР·РґР°Р»" : e.attendance === "excused" ? "СѓРІР°Р¶." : "РЅРµ Р±С‹Р»"}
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
