import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Columns2, Download, ImagePlus, Images, Trash2, X } from "lucide-react";
import { useApp } from "../state/AppContext";
import { fmtDate } from "../lib/dates";
import type { Photo } from "../lib/types";
import { Confirm, Empty } from "./ui";

export function Photos({ projectId }: { projectId: string }) {
  const app = useApp();
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [uploading, setUploading] = useState(0);
  const [over, setOver] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [compare, setCompare] = useState(false);
  const [deleting, setDeleting] = useState<Photo | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setPhotos(await app.store!.listPhotos(projectId));
    } catch (e) {
      app.toast(e instanceof Error ? e.message : "Couldn't load photos", "error");
      setPhotos([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, app.store]);
  useEffect(() => {
    void load();
  }, [load]);

  async function upload(files: FileList | File[]) {
    const list = [...files].filter((f) => f.type.startsWith("image/"));
    if (!list.length) return app.toast("Choose image files (JPG, PNG or WebP).", "error");
    const tooBig = list.find((f) => f.size > 25 * 1024 * 1024);
    if (tooBig) return app.toast(`${tooBig.name} is larger than 25 MB.`, "error");
    setUploading(list.length);
    for (const f of list) {
      try {
        const caption = f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").slice(0, 200);
        const ph = await app.store!.uploadPhoto(projectId, f, caption);
        setPhotos((p) => [...(p ?? []), ph]);
      } catch (e) {
        app.toast(e instanceof Error ? e.message : "Upload failed", "error");
      }
      setUploading((n) => n - 1);
    }
    app.toast(list.length === 1 ? "Photo added" : `${list.length} photos added`);
  }

  if (photos === null) return <div className="spinner" style={{ margin: 30 }} />;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <label
        className={`dropzone ${over ? "over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void upload(e.dataTransfer.files);
        }}
      >
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files && upload(e.target.files).then(() => (e.target.value = ""))} />
        <ImagePlus size={26} style={{ color: "var(--accent)" }} />
        <div style={{ fontWeight: 600, marginTop: 6, color: "var(--text)" }}>
          {uploading ? `Uploading ${uploading} photo${uploading === 1 ? "" : "s"}…` : "Drop site photos here or click to choose"}
        </div>
        <div className="tiny faint">JPG, PNG or WebP. Large photos are resized automatically.</div>
      </label>

      {photos.length >= 2 && (
        <div className="row">
          <button className={`btn sm ${compare ? "primary" : ""}`} onClick={() => setCompare((c) => !c)}>
            <Columns2 size={15} /> {compare ? "Back to gallery" : "Before / after"}
          </button>
          <span className="tiny faint">Compare the first and latest photo with a slider.</span>
        </div>
      )}

      {compare && photos.length >= 2 ? (
        <CompareView photos={photos} />
      ) : photos.length === 0 ? (
        <Empty icon={<Images size={36} />} title="No photos yet">
          <p className="small">Upload site photos to keep a visual record of progress.</p>
        </Empty>
      ) : (
        <div className="photo-grid">
          {photos.map((ph, i) => (
            <button key={ph.id} className="photo" onClick={() => setOpen(i)} aria-label={`Open photo ${ph.caption || i + 1}`}>
              <img src={ph.url} alt={ph.caption} loading="lazy" />
              <span className="cap">{ph.caption || fmtDate(ph.created_at)}</span>
            </button>
          ))}
        </div>
      )}

      {open !== null && photos[open] && (
        <Lightbox photos={photos} index={open} onIndex={setOpen} onClose={() => setOpen(null)} onDelete={(p) => setDeleting(p)} />
      )}
      {deleting && (
        <Confirm
          title="Delete photo?"
          body="This photo will be removed permanently."
          confirmText="Delete"
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            try {
              await app.store!.deletePhoto(deleting);
              setPhotos((p) => (p ?? []).filter((x) => x.id !== deleting.id));
              setOpen(null);
              app.toast("Photo deleted");
            } catch (e) {
              app.toast(e instanceof Error ? e.message : "Delete failed", "error");
            }
          }}
        />
      )}
    </div>
  );
}

function Lightbox(props: { photos: Photo[]; index: number; onIndex(i: number): void; onClose(): void; onDelete(p: Photo): void }) {
  const { photos, index, onIndex, onClose } = props;
  const ph = photos[index];
  const touchX = useRef<number | null>(null);
  const go = useCallback((d: number) => onIndex((index + d + photos.length) % photos.length), [index, photos.length, onIndex]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [go, onClose]);

  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="Photo viewer">
      <div className="lightbox-top">
        <div className="grow">
          <div style={{ fontWeight: 600 }}>{ph.caption || "Photo"}</div>
          <div className="tiny" style={{ opacity: 0.7 }}>{index + 1} of {photos.length} · added {fmtDate(ph.created_at)}</div>
        </div>
        <a className="icon-btn" href={ph.url} download={`${ph.caption || "photo"}.jpg`} aria-label="Download photo"><Download size={18} /></a>
        <button className="icon-btn" onClick={() => props.onDelete(ph)} aria-label="Delete photo"><Trash2 size={18} /></button>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
      </div>
      <div
        className="lightbox-stage"
        onClick={(e) => e.target === e.currentTarget && onClose()}
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
          touchX.current = null;
        }}
      >
        {photos.length > 1 && <button className="lb-nav prev" onClick={() => go(-1)} aria-label="Previous photo"><ChevronLeft /></button>}
        <img src={ph.url} alt={ph.caption} />
        {photos.length > 1 && <button className="lb-nav next" onClick={() => go(1)} aria-label="Next photo"><ChevronRight /></button>}
      </div>
      {photos.length > 1 && (
        <div className="lightbox-strip">
          {photos.map((p, i) => (
            <button key={p.id} className={i === index ? "on" : ""} onClick={() => onIndex(i)} aria-label={`Photo ${i + 1}`}>
              <img src={p.url} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CompareView({ photos }: { photos: Photo[] }) {
  const [a, setA] = useState(0);
  const [b, setB] = useState(photos.length - 1);
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const move = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    setPos(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  };

  return (
    <div className="stack">
      <div className="row wrap">
        <label className="field grow">
          <span>Before</span>
          <select className="select" value={a} onChange={(e) => setA(Number(e.target.value))}>
            {photos.map((p, i) => <option key={p.id} value={i}>{p.caption || `Photo ${i + 1}`} · {fmtDate(p.created_at)}</option>)}
          </select>
        </label>
        <label className="field grow">
          <span>After</span>
          <select className="select" value={b} onChange={(e) => setB(Number(e.target.value))}>
            {photos.map((p, i) => <option key={p.id} value={i}>{p.caption || `Photo ${i + 1}`} · {fmtDate(p.created_at)}</option>)}
          </select>
        </label>
      </div>
      <div
        ref={box}
        className="compare"
        style={{ ["--pos" as string]: `${pos}%` }}
        onPointerDown={(e) => {
          dragging.current = true;
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          move(e.clientX);
        }}
        onPointerMove={(e) => dragging.current && move(e.clientX)}
        onPointerUp={() => (dragging.current = false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") setPos((p) => Math.max(0, p - 5));
          if (e.key === "ArrowRight") setPos((p) => Math.min(100, p + 5));
        }}
        tabIndex={0}
        role="slider"
        aria-label="Before and after comparison"
        aria-valuenow={Math.round(pos)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <img src={photos[a].url} alt="Before" />
        <img src={photos[b].url} alt="After" className="after" />
        <div className="handle" />
        <span className="tag" style={{ left: 12 }}>Before</span>
        <span className="tag" style={{ right: 12 }}>After</span>
      </div>
      <p className="tiny faint">Drag the handle, or focus it and use the arrow keys.</p>
    </div>
  );
}
