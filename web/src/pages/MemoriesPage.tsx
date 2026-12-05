import { useCallback, useEffect, useRef, useState } from "react";
import { User, apiUrl, getToken, request } from "../api";
import { askText } from "../PromptDialog";
import { button, card, colors, input, tabButton } from "../styles";

interface El {
  type: "image" | "text" | "stroke";
  ref?: string;
  text?: string;
  x: number;
  y: number;
  w?: number;
  size?: number;
  color?: string;
  font?: string;
  points?: [number, number][];
  width?: number;
}

interface PageData {
  bg?: string;
  els: El[];
}

interface SpreadInfo {
  id: number;
  event_id: number;
  date: string;
  title: string;
  page: number;
  avg: number | null;
  top_emoji: string | null;
  votes: number;
}

const EMOJIS = ["😍", "🔥", "🎉", "😊", "👍", "❤️", "🤩", "😐"];
const PAGE = 760;

const emptyPage = (): PageData => ({ bg: "#f6f1e7", els: [] });

export function MemoriesPage({ viewer, onClose }: { viewer: User; onClose: () => void }) {
  const [loading, setLoading] = useState(true);
  const [spreads, setSpreads] = useState<SpreadInfo[]>([]);
  const [style, setStyle] = useState<Record<string, unknown>>({});
  const [fonts, setFonts] = useState<{ name: string; ref: string; mime: string }[]>([]);
  const [canEdit, setCanEdit] = useState(false);
  const [page, setPage] = useState(0);
  const [cover, setCover] = useState<PageData>(emptyPage());
  const [spreadData, setSpreadData] = useState<Record<number, PageData>>({});
  const [editing, setEditing] = useState(false);
  const [drawMode, setDrawMode] = useState(false);
  const [color, setColor] = useState("#2b2b2b");
  const [brush, setBrush] = useState(4);
  const [selected, setSelected] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<{ id: number; date: string; title: string }[]>([]);
  const [rating, setRating] = useState<{ event: { id: number; title: string }; score: number; emoji: string } | null>(null);
  const [fontNames, setFontNames] = useState<string[]>([]);
  const [events, setEvents] = useState<{ id: number; date: string; title: string; spread: number }[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [createNote, setCreateNote] = useState("");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCache = useRef<Map<string, HTMLImageElement>>(new Map());
  const drag = useRef<{ index: number; dx: number; dy: number } | null>(null);
  const drawing = useRef<{ index: number } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const fontRef = useRef<HTMLInputElement | null>(null);
  const saveTimer = useRef<number | null>(null);

  const spreadIndex = page - 1;
  const current = spreadIndex >= 0 && spreadIndex < spreads.length ? spreads[spreadIndex] : null;
  const pageData: PageData = current ? spreadData[current.id] ?? emptyPage() : cover;

  async function load() {
    const { status, data } = await request("/api/memories");
    if (status === 200) {
      setSpreads(data.spreads ?? []);
      setStyle(data.style ?? {});
      setFonts(data.fonts ?? []);
      setCanEdit(Boolean(data.can_edit));
      setCover((data.cover as PageData) ?? emptyPage());
      const names = (data.fonts ?? []).map((f: { name: string }) => f.name);
      setFontNames(names);
      if (data.can_edit) {
        const ev = await request("/api/memories/events");
        if (ev.status === 200) setEvents(ev.data.events ?? []);
      }
    }
    const p = await request("/api/memories/pending");
    if (p.status === 200) setPending(p.data.events ?? []);
    setLoading(false);
  }

  async function loadSpread(id: number) {
    const { status, data } = await request(`/api/memories/spreads/${id}`);
    if (status === 200) {
      let parsed: PageData = emptyPage();
      try {
        parsed = JSON.parse(data.spread.data || "{}") as PageData;
      } catch {
        parsed = emptyPage();
      }
      if (!Array.isArray(parsed.els)) parsed.els = [];
      setSpreadData((cur) => ({ ...cur, [id]: parsed }));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (current && !spreadData[current.id]) void loadSpread(current.id);
  }, [current?.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (editing) setEditing(false);
        else onClose();
      }
      if (e.key === "ArrowRight") setPage((p) => Math.min(spreads.length, p + 1));
      if (e.key === "ArrowLeft") setPage((p) => Math.max(0, p - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing, spreads.length]);

  // подгрузка загруженных шрифтов
  useEffect(() => {
    for (const f of fonts) {
      const family = "mem_" + f.name.replace(/[^\w]/g, "_");
      if ([...document.fonts].some((x) => x.family === family)) continue;
      const face = new FontFace(family, `url(${apiUrl(`/api/memories/file?path=${encodeURIComponent(f.ref)}&token=${encodeURIComponent(getToken() ?? "")}`)})`);
      face.load().then((loaded) => document.fonts.add(loaded)).catch(() => undefined);
    }
  }, [fonts]);

  const imageFor = useCallback((ref: string): HTMLImageElement | null => {
    const cached = imageCache.current.get(ref);
    if (cached) return cached.complete ? cached : null;
    const img = new Image();
    img.src = apiUrl(`/api/memories/file?path=${encodeURIComponent(ref)}&token=${encodeURIComponent(getToken() ?? "")}`);
    imageCache.current.set(ref, img);
    return img.complete ? img : null;
  }, []);

  const renderPage = useCallback(
    (ctx: CanvasRenderingContext2D, data: PageData, width: number, height: number) => {
      ctx.clearRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = data.bg || "#f6f1e7";
      ctx.fillRect(0, 0, width, height);
      for (const el of data.els) {
        if (el.type === "image" && el.ref) {
          const img = imageFor(el.ref);
          if (img) ctx.drawImage(img, el.x, el.y, el.w ?? 300, ((img.height || 300) / (img.width || 300)) * (el.w ?? 300));
          else {
            ctx.fillStyle = "#ddd";
            ctx.fillRect(el.x, el.y, el.w ?? 300, 200);
          }
        } else if (el.type === "text") {
          ctx.fillStyle = el.color || "#2b2b2b";
          ctx.font = `${el.size ?? 28}px ${el.font || "Georgia"}`;
          const lines = String(el.text ?? "").split("\n");
          lines.forEach((line, i) => ctx.fillText(line, el.x, el.y + i * (el.size ?? 28) * 1.25));
        } else if (el.type === "stroke" && el.points?.length) {
          ctx.strokeStyle = el.color || "#2b2b2b";
          ctx.lineWidth = el.width ?? 4;
          ctx.lineCap = "round";
          ctx.beginPath();
          el.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.stroke();
        }
      }
    },
    [imageFor],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const cw = current ? PAGE * 2 : PAGE;
    renderPage(ctx, pageData, cw, PAGE);
    if (current) {
      // линия сгиба между двумя страницами
      ctx.strokeStyle = "rgba(0,0,0,0.15)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(PAGE, 0);
      ctx.lineTo(PAGE, PAGE);
      ctx.stroke();
    }
    // перерисовываем после загрузки картинок
    const imgs = pageData.els.filter((e) => e.type === "image" && e.ref).map((e) => imageFor(e.ref!)).filter(Boolean) as HTMLImageElement[];
    imgs.forEach((img) => {
      if (!img.complete) img.onload = () => renderPage(ctx, pageData, cw, PAGE);
    });
  }, [pageData, renderPage, page]);

  useEffect(() => {
    if (!editing) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      saveCurrent();
    }, 700);
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, [pageData, editing]);

  function saveCurrent() {
    setNote("");
    const payload = current ? pageData : cover;
    if (current) {
      request(`/api/memories/spreads/${current.id}`, "PUT", payload).then(({ status }) => setNote(status === 200 ? "Сохранено" : "Не удалось сохранить"));
    } else {
      request("/api/memories/style", "PUT", { cover: payload }).then(({ status }) => setNote(status === 200 ? "Обложка сохранена" : "Не удалось"));
    }
  }

  function updatePage(updater: (data: PageData) => PageData) {
    if (current) {
      setSpreadData((cur) => ({ ...cur, [current.id]: updater(cur[current.id] ?? emptyPage()) }));
    } else {
      setCover((cur) => updater(cur));
    }
  }

  function pointerPos(e: React.PointerEvent<HTMLCanvasElement>): [number, number] {
    const rect = e.currentTarget.getBoundingClientRect();
    const w = current ? PAGE * 2 : PAGE;
    return [((e.clientX - rect.left) / rect.width) * w, ((e.clientY - rect.top) / rect.height) * PAGE];
  }

  function onDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!editing) return;
    const [x, y] = pointerPos(e);
    if (drawMode) {
      updatePage((data) => ({ ...data, els: [...data.els, { type: "stroke", x, y, points: [[x, y]], color, width: brush }] }));
      drawing.current = { index: pageData.els.length };
      return;
    }
    // выбрать верхний элемент под курсором
    for (let i = pageData.els.length - 1; i >= 0; i--) {
      const el = pageData.els[i];
      const w = el.type === "text" ? Math.max(60, (el.text ?? "").length * (el.size ?? 28) * 0.55) : (el.w ?? 300);
      const h = el.type === "text" ? (el.size ?? 28) * 1.3 : el.type === "image" ? (el.w ?? 300) * 0.75 : 0;
      if (x >= el.x && x <= el.x + w && y >= el.y - (el.type === "text" ? (el.size ?? 28) : 0) && y <= el.y + h) {
        setSelected(i);
        drag.current = { index: i, dx: x - el.x, dy: y - el.y };
        return;
      }
    }
    setSelected(null);
  }

  function onMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!editing) return;
    const [x, y] = pointerPos(e);
    if (drawing.current) {
      const idx = drawing.current.index;
      updatePage((data) => ({
        ...data,
        els: data.els.map((el, i) => (i === idx && el.type === "stroke" ? { ...el, points: [...(el.points ?? []), [x, y]] } : el)),
      }));
    } else if (drag.current) {
      const { index, dx, dy } = drag.current;
      updatePage((data) => ({ ...data, els: data.els.map((el, i) => (i === index ? { ...el, x: x - dx, y: y - dy } : el)) }));
    }
  }

  function onUp() {
    drawing.current = null;
    drag.current = null;
  }

  async function addPhoto(file: File) {
    if (!current) {
      setNote("Фото можно добавлять на разворот мероприятия");
      return;
    }
    const res = await fetch(apiUrl(`/api/memories/upload?kind=image&spread_id=${current.id}&name=${encodeURIComponent(file.name)}`), {
      method: "POST",
      headers: { authorization: `Bearer ${getToken() ?? ""}`, "content-type": file.type || "image/png" },
      body: file,
    });
    const data = await res.json().catch(() => ({}));
    if (data.ref) {
      updatePage((d) => ({ ...d, els: [...d.els, { type: "image", ref: data.ref, x: 60, y: 110, w: 620 }] }));
      setNote("Фото добавлено");
    } else setNote(data.error ?? "Не удалось загрузить фото");
  }

  async function addFont(file: File) {
    const res = await fetch(apiUrl(`/api/memories/upload?kind=font&name=${encodeURIComponent(file.name)}`), {
      method: "POST",
      headers: { authorization: `Bearer ${getToken() ?? ""}`, "content-type": file.type || "font/ttf" },
      body: file,
    });
    const data = await res.json().catch(() => ({}));
    setNote(data.ok ? "Шрифт загружен" : data.error ?? "Не удалось");
    if (data.ok) void load();
  }

  async function addText() {
    const text = await askText("Текст на странице", "Введите текст");
    if (!text) return;
    updatePage((d) => ({ ...d, els: [...d.els, { type: "text", text, x: 100, y: 160, size: 32, color, font: "Georgia" }] }));
  }

  function downloadPage(index: number) {
    const canvas = document.createElement("canvas");
    const wide = index > 1;
    canvas.width = wide ? PAGE * 2 : PAGE;
    canvas.height = PAGE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let data: PageData;
    let caption: string;
    if (index === 0) {
      data = cover;
      caption = "Обложка";
    } else if (index === 1) {
      ctx.fillStyle = "#f6f1e7";
      ctx.fillRect(0, 0, PAGE, PAGE);
      ctx.fillStyle = "#2b2b2b";
      ctx.font = "34px Georgia";
      ctx.fillText("Содержание", 40, 70);
      ctx.font = "20px Georgia";
      spreads.forEach((sp, i) => {
        ctx.fillText(`${sp.title} · ${sp.date}`, 40, 130 + i * 34);
        ctx.fillText(`стр. ${sp.page}`, PAGE - 120, 130 + i * 34);
      });
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = "memory-2.png";
      a.click();
      return;
    } else {
      const s = spreads[index - 2];
      data = spreadData[s.id] ?? emptyPage();
      caption = `${s.title} · ${s.date}`;
    }
    const cw = wide ? PAGE * 2 : PAGE;
    renderPage(ctx, data, cw, PAGE);
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.font = "16px Georgia";
    const text = caption;
    ctx.fillText(text, cw - ctx.measureText(text).width - 14, PAGE - 14);
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `memory-${index + 1}.png`;
    a.click();
  }

  function downloadAll() {
    for (let i = 0; i < spreads.length + 2; i++) {
      setTimeout(() => downloadPage(i), i * 350);
    }
  }

  async function sendRating() {
    if (!rating) return;
    await request(`/api/memories/ratings/${rating.event.id}`, "POST", { score: rating.score, emoji: rating.emoji });
    const rest = pending.filter((e) => e.id !== rating.event.id);
    setPending(rest);
    setRating(rest.length ? { event: rest[0], score: 8, emoji: EMOJIS[0] } : null);
  }

  useEffect(() => {
    if (!rating && pending.length) setRating({ event: pending[0], score: 8, emoji: EMOJIS[0] });
  }, [pending, rating]);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0b1420", zIndex: 90, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", background: "#16283a", borderBottom: "1px solid #22364a", color: "#f5e9d0" }}>
        <div><b style={{ fontSize: 16 }}>Воспоминания</b><div style={{ fontSize: 11, color: "#c9b99a" }}>История отряда по годам</div></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {canEdit && (
            <>
              <button type="button" style={{ ...tabButton(false), padding: "6px 10px" }} onClick={() => { setCreateNote(""); setShowCreate(true); }}>
                Создать разворот
              </button>
              <button type="button" style={{ ...tabButton(false), padding: "6px 10px" }} onClick={() => setEditing((v) => !v)}>
                {editing ? "Смотреть" : "Редактор"}
              </button>
              {editing && (
                <>
                  <button type="button" style={{ ...tabButton(false), padding: "6px 10px" }} onClick={() => setDrawMode((v) => !v)}>
                    {drawMode ? "Курсор" : "Рисовать"}
                  </button>
                  <button type="button" style={{ ...tabButton(false), padding: "6px 10px" }} onClick={() => fileRef.current?.click()}>
                    Фото
                  </button>
                  <button type="button" style={{ ...tabButton(false), padding: "6px 10px" }} onClick={() => void addText()}>
                    Текст
                  </button>
                  {selected !== null && pageData.els[selected]?.type === "image" && (
                    <>
                      <button
                        type="button"
                        style={{ ...tabButton(false), padding: "6px 10px" }}
                        onClick={() => updatePage((d) => ({ ...d, els: d.els.map((el, i) => (i === selected ? { ...el, w: Math.min(1400, (el.w ?? 400) + 80) } : el)) }))}
                      >
                        Крупнее
                      </button>
                      <button
                        type="button"
                        style={{ ...tabButton(false), padding: "6px 10px" }}
                        onClick={() => updatePage((d) => ({ ...d, els: d.els.map((el, i) => (i === selected ? { ...el, w: Math.max(100, (el.w ?? 400) - 80) } : el)) }))}
                      >
                        Мельче
                      </button>
                    </>
                  )}
                  <button type="button" style={{ ...tabButton(false), padding: "6px 10px" }} onClick={() => fontRef.current?.click()}>
                    Шрифт
                  </button>
                  <button type="button" style={{ ...tabButton(false), padding: "6px 10px" }} onClick={saveCurrent}>
                    Сохранить
                  </button>
                </>
              )}
              <button type="button" style={{ ...tabButton(false), padding: "6px 10px" }} onClick={downloadAll}>
                Скачать PNG
              </button>
            </>
          )}
          <button type="button" style={{ ...tabButton(false), padding: "6px 10px" }} onClick={onClose}>
            Закрыть
          </button>
        </div>
      </div>

      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 12, padding: 12, minHeight: 0 }}>
        <button type="button" onClick={() => { if (editing) saveCurrent(); setPage((p) => Math.max(0, p - 1)); }} style={{ background: "none", border: "none", color: "#f5e9d0", fontSize: 34, cursor: "pointer" }}>
          ‹
        </button>

        <div style={{ background: "#f6f1e7", borderRadius: 8, padding: 10, boxShadow: "0 12px 40px rgba(0,0,0,0.5)", transition: "transform 0.25s", transform: editing ? "scale(0.98)" : "scale(1)" }}>
          {loading ? (
            <div style={{ width: 480, height: 480, display: "flex", alignItems: "center", justifyContent: "center", color: "#666" }}>Загружаю книгу…</div>
          ) : (
            <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              <div>
                <canvas
                  ref={canvasRef}
                  width={page === 0 ? PAGE : PAGE * 2}
                  height={PAGE}
                  onPointerDown={onDown}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerLeave={onUp}
                  style={{ width: page === 0 ? 480 : 900, height: page === 0 ? 480 : 450, display: "block", cursor: editing ? (drawMode ? "crosshair" : "move") : "default", touchAction: "none" }}
                />
                {current && current.avg !== null && (
                  <div style={{ marginTop: 6, fontSize: 15, color: "#2b2b2b" }}>
                    {current.top_emoji} {current.avg} из 10 <span style={{ color: "#7a6a54" }}>({current.votes})</span>
                  </div>
                )}
              </div>

              {page === 0 && (
                <div style={{ width: 300, minHeight: page === 0 ? 420 : 480, padding: 14, color: "#2b2b2b", fontFamily: "Georgia", background: "#fbf7ee", borderRadius: 6 }}>
                  <b style={{ fontSize: 22 }}>Содержание</b>
                  <div style={{ marginTop: 10 }}>
                    {spreads.length === 0 && <div style={{ fontSize: 14 }}>Разворотов пока нет. Комсостав создаёт их в «Комсостав» → «Воспоминания».</div>}
                    {spreads.map((s, i) => (
                      <div
                        key={s.id}
                        style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "5px 0", borderBottom: "1px solid #d9cfbc", cursor: "pointer", fontSize: 13 }}
                        onClick={() => setPage(1 + i)}
                      >
                        <span>
                          <b>{s.title}</b>
                          <div style={{ color: "#7a6a54", fontSize: 12 }}>{s.date}</div>
                        </span>
                        <span>стр. {s.page}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <button type="button" onClick={() => { if (editing) saveCurrent(); setPage((p) => Math.min(spreads.length, p + 1)); }} style={{ background: "none", border: "none", color: "#f5e9d0", fontSize: 34, cursor: "pointer" }}>
          ›
        </button>
      </div>

      <div style={{ textAlign: "center", color: "#c9b895", paddingBottom: 10, fontSize: 13 }}>
        {page === 0 ? "Обложка и содержание" : `Разворот ${page} из ${spreads.length}`}
        {note && <span style={{ marginLeft: 12, color: "#f0c96a" }}>{note}</span>}
      </div>

      <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => e.target.files?.[0] && void addPhoto(e.target.files[0])} />
      <input ref={fontRef} type="file" accept=".ttf,.otf,.woff,.woff2" style={{ display: "none" }} onChange={(e) => e.target.files?.[0] && void addFont(e.target.files[0])} />

      {showCreate && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.72)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 100 }}>
          <div style={{ ...card, marginBottom: 0, width: "min(560px, 100%)", maxHeight: "80vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
              <b style={{ fontSize: 17 }}>Новый разворот</b>
              <button type="button" style={{ ...tabButton(false), padding: "4px 10px" }} onClick={() => setShowCreate(false)}>
                Закрыть
              </button>
            </div>
            <div style={{ color: colors.gray, fontSize: 13, marginTop: 4 }}>Выберите мероприятие из статистики.</div>
            {createNote && <p style={{ color: colors.yellow }}>{createNote}</p>}
            {events.filter((e) => !e.spread).length === 0 && (
              <p style={{ color: colors.gray }}>
                Нет мероприятий без разворота. Добавьте событие в разделе «Статистика».
              </p>
            )}
            {events.filter((e) => !e.spread).map((e) => (
              <div key={e.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "6px 0", borderTop: `1px solid ${colors.field}`, fontSize: 14 }}>
                <span>
                  {e.date} · {e.title}
                </span>
                <button
                  type="button"
                  style={{ ...tabButton(false), padding: "4px 10px" }}
                  onClick={() =>
                    request("/api/memories/spreads", "POST", { event_id: e.id }).then(({ status, data }) => {
                      if (status === 200) {
                        setCreateNote("Разворот создан");
                        setShowCreate(false);
                        void load();
                      } else setCreateNote(data.error ?? "Не получилось");
                    })
                  }
                >
                  Создать
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {rating && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 20 }}>
          <div style={{ ...card, marginBottom: 0, width: "min(460px, 100%)" }}>
            <b style={{ fontSize: 17 }}>{rating.event.title}</b>
            <div style={{ color: colors.gray, marginTop: 4 }}>Насколько понравилось мероприятие?</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating({ ...rating, score: n })}
                  style={{ ...tabButton(rating.score === n), width: 38, padding: "6px 0" }}
                >
                  {n}
                </button>
              ))}
            </div>
            <div style={{ color: colors.gray, marginTop: 10 }}>Каким смайликом опишешь?</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
              {EMOJIS.map((e) => (
                <button key={e} type="button" onClick={() => setRating({ ...rating, emoji: e })} style={{ ...tabButton(rating.emoji === e), fontSize: 20, padding: "4px 8px" }}>
                  {e}
                </button>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 12, justifyContent: "flex-end" }}>
              <button type="button" style={{ ...tabButton(false), padding: "8px 14px" }} onClick={() => setRating(null)}>
                Позже
              </button>
              <button type="button" style={{ ...button, width: "auto", padding: "8px 16px" }} onClick={() => void sendRating()}>
                Отправить
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
