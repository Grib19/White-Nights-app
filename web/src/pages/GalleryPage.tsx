import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { User, loadGalleryPhoto, request, uploadGalleryPhoto } from "../api";
import { askAlert, askText, askConfirm } from "../PromptDialog";
import { button, card, colors, input, tabButton } from "../styles";

type Scope = "managers" | "all";
type Storage = "yandex" | "kv";

interface Album {
  id: number;
  title: string;
  description: string;
  cover_photo_id: number | null;
  upload_scope: Scope;
  created_by: number;
  created_by_name: string;
  created_at: string;
  photos_count: number;
  can_manage: boolean;
  can_upload: boolean;
}

interface Photo {
  id: number;
  caption: string;
  mime: string;
  name: string;
  added_by: number;
  added_by_name: string;
  created_at: string;
  can_delete: boolean;
}

// Галерея: альбомы отряда. Создаёт комсостав и пресрук, фото — по настройке альбома.
export function GalleryPage({ viewer }: { viewer: User }) {
  const [albums, setAlbums] = useState<Album[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [storage, setStorage] = useState<Storage>("kv");
  const [openId, setOpenId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [creating, setCreating] = useState(false);
  const [yearFilter, setYearFilter] = useState("all");

  async function loadAlbums() {
    try {
      const { status, data } = await request("/api/gallery/albums");
      if (status === 200) {
        setAlbums(data.albums ?? []);
        setCanManage(!!data.can_manage);
        setStorage(data.storage === "yandex" ? "yandex" : "kv");
        setMessage("");
      } else setMessage(data.error ?? "Не удалось загрузить альбомы");
    } catch {
      setMessage("Нет связи с сервером");
    }
  }

  useEffect(() => {
    loadAlbums();
  }, []);

  if (openId !== null) {
    return (
      <AlbumView
        albumId={openId}
        viewer={viewer}
        storage={storage}
        canManage={canManage}
        onBack={() => {
          setOpenId(null);
          loadAlbums();
        }}
      />
    );
  }

  return (
    <section>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>Галерея</h2>
        {canManage && (
          <button type="button" style={{ ...button, width: "auto", padding: "8px 14px" }} onClick={() => setCreating((v) => !v)}>
            {creating ? "Отмена" : "+ Альбом"}
          </button>
        )}
      </div>

      {message && <p style={{ color: colors.yellow }}>{message}</p>}

      {storage === "yandex" ? (
        <p style={{ color: colors.gray, fontSize: 14, marginTop: 0 }}>Фотографии сохраняются на Яндекс Диск.</p>
      ) : (
        canManage && (
          <div style={{ ...card, marginBottom: 12 }}>
            <b>Фотографии пока хранятся в приложении (до 1 ГБ).</b>
            <p style={{ color: colors.gray, fontSize: 14, margin: "6px 0 0" }}>
              Чтобы сохранять их на Яндекс Диске, задайте на сервере токен приложения: <code>YANDEX_TOKEN</code>. После этого новые фото пойдут на Диск,
              а уже загруженные останутся доступны.
            </p>
          </div>
        )
      )}

      {creating && canManage && (
        <CreateAlbum
          onCreated={() => {
            setCreating(false);
            loadAlbums();
          }}
        />
      )}

      {albums.length === 0 && <p style={{ color: "#8aa0b4" }}>Альбомов пока нет.</p>}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <button type="button" style={tabButton(yearFilter === "all")} onClick={() => setYearFilter("all")}>Все</button>
        {[...new Set(albums.map((a) => new Date(a.created_at).getFullYear()))].sort((a, b) => b - a).map((y) => (
          <button key={y} type="button" style={tabButton(yearFilter === String(y))} onClick={() => setYearFilter(String(y))}>{y}</button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(270px, 1fr))", gap: 14 }}>
        {albums.filter((a) => yearFilter === "all" || new Date(a.created_at).getFullYear() === Number(yearFilter)).map((a) => (
          <div
            key={a.id}
            onClick={() => setOpenId(a.id)}
            style={{ ...card, marginBottom: 0, padding: 12, cursor: "pointer" }}
          >
            <Cover id={a.cover_photo_id} />
            <div style={{ fontWeight: 700, fontSize: 15, marginTop: 8, overflowWrap: "anywhere" }}>{a.title}</div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#8aa0b4", marginTop: 4 }}>
              <span>{a.photos_count} фото</span>
              <span>{new Date(a.created_at).getFullYear()}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, fontSize: 11, color: "#8aa0b4" }}>
              <span style={{ width: 18, height: 18, borderRadius: "50%", background: "#ffe9a8", color: "#022342", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 700 }}>{a.created_by_name.trim().charAt(0)}</span>
              {a.created_by_name}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Cover({ id }: { id: number | null }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (id === null) return setSrc(null);
    let alive = true;
    loadGalleryPhoto(id).then((url) => {
      if (alive) setSrc(url);
    });
    return () => {
      alive = false;
    };
  }, [id]);
  return (
    <div style={{ aspectRatio: "16 / 10", background: "#0b1420", borderRadius: 10, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
      {src ? (
        <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        <span style={{ fontSize: 28, color: colors.gray }}>▦</span>
      )}
    </div>
  );
}

function CreateAlbum({ onCreated }: { onCreated: () => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [scope, setScope] = useState<Scope>("managers");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return setErr("Укажите название альбома");
    setBusy(true);
    setErr("");
    const { status, data } = await request("/api/gallery/albums", "POST", { title: t, description, upload_scope: scope });
    setBusy(false);
    if (status === 201) onCreated();
    else setErr(data.error ?? "Не удалось создать альбом");
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12, alignItems: "start" }}>
    <form onSubmit={submit} style={{ ...card, marginBottom: 12 }}>
      <h3 style={{ marginTop: 0, marginBottom: 2 }}>Создание альбома</h3>
      <div style={{ fontSize: 12, color: "#8aa0b4", marginBottom: 10 }}>Название, обложка и доступ</div>
      <label>
        Название
        <input style={input} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
      </label>
      <label>
        Описание
        <textarea
          style={{ ...input, minHeight: 70, resize: "vertical", fontFamily: "inherit" }}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={1000}
        />
      </label>
      <label>
        Кто добавляет фото
        <select style={input} value={scope} onChange={(e) => setScope(e.target.value as Scope)}>
          <option value="managers">Только комсостав и пресрук</option>
          <option value="all">Все участники</option>
        </select>
      </label>
      {err && <p style={{ color: "#ff8a8a", margin: 0 }}>{err}</p>}
      <button style={button} type="submit" disabled={busy}>
        {busy ? "Создаю…" : "Создать альбом"}
      </button>
    </form>
      <div style={{ ...card, marginBottom: 12 }}>
        <b style={{ fontSize: 15 }}>Предпросмотр</b>
        <div style={{ marginTop: 10, aspectRatio: "16 / 10", borderRadius: 10, background: "#0f2236", display: "flex", alignItems: "center", justifyContent: "center", color: "#8aa0b4", fontSize: 12 }}>Обложка</div>
        <div style={{ fontWeight: 700, marginTop: 10 }}>{title || "Название альбома"}</div>
        <div style={{ fontSize: 12, color: "#8aa0b4", marginTop: 4 }}>0 фото · {scope === "all" ? "общий доступ" : "комсостав и прессрук"}</div>
      </div>
    </div>
  );
}

function AlbumView({
  albumId,
  viewer,
  storage,
  canManage,
  onBack,
}: {
  albumId: number;
  viewer: User;
  storage: Storage;
  canManage: boolean;
  onBack: () => void;
}) {
  const [album, setAlbum] = useState<Album | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [canUpload, setCanUpload] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [scope, setScope] = useState<Scope>("managers");
  const [opened, setOpened] = useState<Photo | null>(null);

  async function load() {
    try {
      const { status, data } = await request(`/api/gallery/albums/${albumId}`);
      if (status === 200) {
        setAlbum(data.album);
        setPhotos(data.photos ?? []);
        setCanUpload(!!data.can_upload);
        setTitle(data.album.title);
        setDescription(data.album.description);
        setScope(data.album.upload_scope);
        setMessage("");
      } else setMessage(data.error ?? "Не удалось открыть альбом");
    } catch {
      setMessage("Нет связи с сервером");
    }
  }

  useEffect(() => {
    load();
  }, [albumId]);

  async function onFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    setBusy(true);
    setMessage("");
    let failed = 0;
    for (let i = 0; i < files.length; i++) {
      setProgress(`Загружаю ${i + 1} из ${files.length}…`);
      const up = await uploadGalleryPhoto(albumId, files[i], "");
      if (!up.ok) {
        failed++;
        setMessage(up.error ?? "Не удалось загрузить фото");
      }
    }
    setBusy(false);
    setProgress("");
    await load();
    if (failed === 0) setMessage(`Загружено фото: ${files.length}.`);
  }

  async function saveAlbum() {
    const { status, data } = await request(`/api/gallery/albums/${albumId}`, "PUT", { title, description, upload_scope: scope });
    if (status === 200) {
      setShowSettings(false);
      await load();
    } else setMessage(data.error ?? "Не удалось сохранить альбом");
  }

  async function removeAlbum() {
    if (!await askConfirm("Удалить альбом вместе со всеми фотографиями?")) return;
    const { status, data } = await request(`/api/gallery/albums/${albumId}`, "DELETE");
    if (status === 200) onBack();
    else setMessage(data.error ?? "Не удалось удалить альбом");
  }

  async function removePhoto(p: Photo) {
    if (!await askConfirm("Удалить это фото?")) return;
    const { status, data } = await request(`/api/gallery/photos/${p.id}`, "DELETE");
    if (status === 200) {
      setOpened(null);
      await load();
    } else setMessage(data.error ?? "Не удалось удалить фото");
  }

  async function editCaption(p: Photo) {
    const value = window.prompt("Подпись к фото", p.caption);
    if (value === null) return;
    const { status, data } = await request(`/api/gallery/photos/${p.id}`, "PUT", { caption: value.trim() });
    if (status === 200) {
      setOpened(null);
      await load();
    } else setMessage(data.error ?? "Не удалось сохранить подпись");
  }

  if (!album) {
    return (
      <div>
        <button type="button" style={tabButton(false)} onClick={onBack}>
          ← Все альбомы
        </button>
        {message && <p style={{ color: "#ff8a8a" }}>{message}</p>}
      </div>
    );
  }

  const canManageAlbum = album.can_manage;
  return (
    <section>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
        <button type="button" style={tabButton(false)} onClick={onBack}>
          ← Все альбомы
        </button>
        <b style={{ fontSize: 18, overflowWrap: "anywhere" }}>{album.title}</b>
        {canManageAlbum && (
          <>
            <button type="button" style={tabButton(false)} onClick={() => setShowSettings((v) => !v)}>
              Настройки
            </button>
            <button type="button" style={{ ...tabButton(false), color: "#ff8a8a" }} onClick={() => void removeAlbum()}>
              Удалить альбом
            </button>
          </>
        )}
      </div>
      {album.description && <p style={{ color: colors.gray, marginTop: 0 }}>{album.description}</p>}
      <div style={{ fontSize: 13, color: "#8aa0b4", marginBottom: 12 }}>
        {album.upload_scope === "all" ? "Фото добавляют все участники" : "Фото добавляет комсостав и пресрук"} · фото: {photos.length}
      </div>

      {message && <p style={{ color: colors.yellow }}>{message}</p>}

      {showSettings && canManageAlbum && (
        <div style={{ ...card, marginBottom: 12 }}>
          <label>
            Название
            <input style={input} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
          </label>
          <label>
            Описание
            <textarea
              style={{ ...input, minHeight: 70, resize: "vertical", fontFamily: "inherit" }}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={1000}
            />
          </label>
          <label>
            Кто добавляет фото
            <select style={input} value={scope} onChange={(e) => setScope(e.target.value as Scope)}>
              <option value="managers">Только комсостав и пресрук</option>
              <option value="all">Все участники</option>
            </select>
          </label>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button type="button" style={{ ...button, width: "auto", padding: "8px 14px" }} onClick={() => void saveAlbum()}>
              Сохранить
            </button>
            <button type="button" style={tabButton(false)} onClick={() => setShowSettings(false)}>
              Отмена
            </button>
          </div>
        </div>
      )}

      {storage === "kv" && (
        <p style={{ color: colors.gray }}>Яндекс Диск не настроен: фотографии сохраняются в приложении (до 1 ГБ).</p>
      )}

      {canUpload ? (
        <label style={{ ...button, display: "inline-block", width: "auto", padding: "8px 14px", marginBottom: 12, cursor: busy ? "default" : "pointer", boxSizing: "border-box" }}>
          {busy ? progress || "Загружаю…" : "Добавить фото"}
          <input type="file" accept="image/*" multiple hidden disabled={busy} onChange={(e) => void onFiles(e)} />
        </label>
      ) : (
        <p style={{ color: colors.gray }}>Фото в этот альбом добавляет комсостав и пресрук.</p>
      )}

      {photos.length === 0 && <p style={{ color: colors.gray }}>В этом альбоме пока нет фото.</p>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 10 }}>
        {photos.map((p) => (
          <PhotoCard
            key={p.id}
            photo={p}
            canManage={canManage || p.added_by === viewer.id}
            onOpen={() => setOpened(p)}
            onDelete={() => void removePhoto(p)}
          />
        ))}
      </div>

      {opened && (
        <div
          onClick={() => setOpened(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 60 }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ maxWidth: "min(1000px, 100%)", maxHeight: "90vh", display: "flex", flexDirection: "column", gap: 10 }}>
            <BigPhoto id={opened.id} />
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", color: "#f5f5f5" }}>
              <span style={{ fontSize: 14 }}>{opened.caption || "Без подписи"} · {opened.added_by_name}</span>
              <span style={{ flex: 1 }} />
              {opened.can_delete && (
                <>
                  <button type="button" style={tabButton(false)} onClick={() => void editCaption(opened)}>
                    Изменить подпись
                  </button>
                  <button type="button" style={{ ...tabButton(false), color: "#ff8a8a" }} onClick={() => void removePhoto(opened)}>
                    Удалить
                  </button>
                </>
              )}
              <button type="button" style={tabButton(false)} onClick={() => setOpened(null)}>
                Закрыть
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function BigPhoto({ id }: { id: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    loadGalleryPhoto(id).then((url) => {
      if (alive) setSrc(url);
    });
    return () => {
      alive = false;
    };
  }, [id]);
  return src ? (
    <img src={src} alt="" style={{ maxWidth: "100%", maxHeight: "75vh", objectFit: "contain", borderRadius: 8 }} />
  ) : (
    <div style={{ width: 300, height: 200, background: "#0b1420", borderRadius: 8 }} />
  );
}

function PhotoCard({
  photo,
  canManage,
  onOpen,
  onDelete,
}: {
  photo: Photo;
  canManage: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    loadGalleryPhoto(photo.id).then((url) => {
      if (alive) setSrc(url);
    });
    return () => {
      alive = false;
    };
  }, [photo.id]);
  return (
    <div style={{ ...card, marginBottom: 0, padding: 8 }}>
      <div onClick={onOpen} style={{ cursor: "pointer", aspectRatio: "1 / 1", background: "#0b1420", borderRadius: 8, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
        {src ? <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
      </div>
      <div style={{ fontSize: 13, marginTop: 6, overflowWrap: "anywhere" }}>{photo.caption || "Без подписи"}</div>
      <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
        {canManage && (
          <button type="button" onClick={onDelete} style={{ background: "none", border: "none", color: "#ff8a8a", cursor: "pointer", fontSize: 13 }}>
            Удалить
          </button>
        )}
        <button
          type="button"
          onClick={async () => {
            const reason = await askText("Почему жалуетесь на фото?", "Что не так?");
            if (reason === null) return;
            const { status, data } = await request("/api/reports", "POST", { target_type: "photo", target_id: photo.id, reason });
            void askAlert(status === 200 ? "Жалоба отправлена комсоставу" : data.error ?? "Не удалось отправить");
          }}
          style={{ background: "none", border: "none", color: colors.gray, cursor: "pointer", fontSize: 13 }}
        >
          Пожаловаться
        </button>
      </div>
    </div>
  );
}
