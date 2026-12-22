import React, { useEffect, useState } from "react";
import { MAX_PHOTOS, preparePhoto } from "./photos.js";

export const photoDate = iso => iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "Date not recorded";

// "Take photo" opens the camera on a phone; "Choose photo" opens the gallery
// or files. onAdd receives the prepared photos.
export function PhotoPicker({ count, makeId, onAdd, onBusy = () => {} }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const room = MAX_PHOTOS - count;

  async function pick(event) {
    const files = [...(event.target.files || [])];
    event.target.value = "";
    if (!files.length) return;
    setBusy(true); onBusy(true);
    setError(files.length > room ? "Only " + room + " more photo" + (room === 1 ? "" : "s") + " can be added, so the rest were left out." : "");
    try {
      const ready = [];
      for (const file of files.slice(0, room)) ready.push(await preparePhoto(file, makeId()));
      await onAdd(ready);
    } catch (e) { setError(e.message || "The photo could not be added."); }
    finally { setBusy(false); onBusy(false); }
  }

  return <div className="photo-picker">
    {room > 0 ? <div className="photo-buttons">
      <label className={"secondary file-button" + (busy ? " is-busy" : "")}>{busy ? "Preparing photo…" : "Take photo"}<input type="file" accept="image/*" capture="environment" disabled={busy} onChange={pick} /></label>
      <label className={"secondary file-button" + (busy ? " is-busy" : "")}>Choose photo<input type="file" accept="image/*" multiple disabled={busy} onChange={pick} /></label>
    </div> : <small>This item has the maximum of {MAX_PHOTOS} photos.</small>}
    {error && <small className="negative" role="alert">{error}</small>}
  </div>;
}

export function PhotoStrip({ photos, label, onOpen, onRemove }) {
  if (!photos.length) return null;
  return <div className="photo-strip">{photos.map((p, i) => <div className="photo-tile" key={p.id}>
    {onOpen ? <button type="button" onClick={() => onOpen(p.id)} aria-label={"Open photo " + (i + 1) + " of " + label}><img src={p.thumb} alt="" /></button> : <img src={p.thumb} alt={"Photo " + (i + 1) + " of " + label} />}
    {onRemove && <button type="button" className="photo-remove" onClick={() => onRemove(p)} aria-label={"Remove photo " + (i + 1)}>×</button>}
  </div>)}</div>;
}

export function PhotoViewer({ photo, title, load, onClose, onRemove }) {
  const [full, setFull] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setFull(""); setError("");
    load(photo.id).then(p => { if (live) setFull(p.data); }, e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [photo.id]);
  useEffect(() => {
    const onKey = e => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return <div className="photo-viewer" role="dialog" aria-modal="true" aria-label={"Photo of " + title} onClick={onClose}>
    <div className="photo-viewer-bar" onClick={e => e.stopPropagation()}>
      <div><b>{title}</b><small>Added {photoDate(photo.addedAt)}</small></div>
      {onRemove && <button type="button" className="secondary" onClick={onRemove}>Delete photo</button>}
      <button type="button" className="secondary" onClick={onClose}>Close</button>
    </div>
    <img className={full ? "" : "loading"} src={full || photo.thumb} alt={"Photo of " + title} onClick={e => e.stopPropagation()} />
    {!full && <p role="status">{error || "Loading full photo…"}</p>}
  </div>;
}
