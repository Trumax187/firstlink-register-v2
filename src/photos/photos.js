// Collateral photos.
//
// Each photo is stored in two places:
//  - on the collateral record: { id, addedAt, thumb } where thumb is a tiny
//    preview, so lists and details are quick and work offline;
//  - in its own document (registers/{uid}/photos/{id}): the full picture,
//    downloaded only when it is opened, printed or backed up.
// Pictures are shrunk on the device before saving. Re-drawing the picture
// also drops hidden camera data such as the GPS location.

export const MAX_PHOTOS = 4;             // per collateral item
export const MAX_DATA_LENGTH = 400_000;  // characters; Firestore allows 1 MiB per document
const FULL_SIDE = 1280;
const THUMB_SIDE = 120;
const JPEG = "data:image/jpeg;base64,";

export function fitWithin(width, height, side) {
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export const photosOf = asset => Array.isArray(asset?.photos) ? asset.photos : [];
export const photoIds = db => (db?.collateral || []).flatMap(asset => photosOf(asset).map(p => p.id));
export const photoRef = ({ id, addedAt, thumb }) => ({ id, addedAt, thumb });

// Photos are evidence once an item has secured a loan, so from then on they
// can be added but not removed.
export const canRemovePhotos = (asset, loans) => !(loans || []).some(loan => loan.collateralId === asset?.id);

export function addPhotoRefs(asset, photos) {
  const next = [...photosOf(asset), ...photos.map(photoRef)];
  if (next.length > MAX_PHOTOS) throw new Error("Each item can have up to " + MAX_PHOTOS + " photos.");
  return { ...asset, photos: next };
}

export const isPhotoRecord = p => Boolean(p && typeof p.id === "string" && p.id && !p.id.includes("/") &&
  typeof p.data === "string" && p.data.startsWith(JPEG) && p.data.length <= MAX_DATA_LENGTH);

// Photos inside a backup file that belong to an item in that same backup.
export function photosInBackup(backup) {
  const wanted = new Set(photoIds(backup?.data));
  return (Array.isArray(backup?.photos) ? backup.photos : []).filter(p => isPhotoRecord(p) && wanted.has(p.id));
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file could not be opened as a picture. Try taking the photo again.")); };
    image.src = url;
  });
}

function draw(image, side, quality) {
  const { width, height } = fitWithin(image.naturalWidth, image.naturalHeight, side);
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", quality);
}

// Turn a camera or gallery file into { id, addedAt, thumb, data }.
export async function preparePhoto(file, id) {
  const image = await loadImage(file);
  let data = "";
  for (const [side, quality] of [[FULL_SIDE, 0.72], [FULL_SIDE, 0.55], [960, 0.55], [720, 0.5]]) {
    data = draw(image, side, quality);
    if (data.length <= MAX_DATA_LENGTH) break;
  }
  if (!data.startsWith(JPEG) || data.length > MAX_DATA_LENGTH) throw new Error("That picture could not be prepared. Try taking the photo again.");
  return { id, addedAt: new Date().toISOString(), thumb: draw(image, THUMB_SIDE, 0.6), data };
}
