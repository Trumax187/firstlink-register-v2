// Pure helpers that map the in-memory register to Firestore documents.
// No Firebase imports here so the logic can be unit-tested with node --test.
//
// Layout: registers/{uid}/{collection}/{recordId}  (one document per record)
//         registers/{uid}/meta/settings           (lending policy)
// Each record document stores the record's own fields plus `_seq`, a number
// used only to keep the original list order when the register is rebuilt.

export const COLLECTIONS = ["customers", "collateral", "loans", "events"];
export const SEQ_FIELD = "_seq";

const isObject = value => value !== null && typeof value === "object";

export function stableStringify(value) {
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  if (isObject(value)) {
    return "{" + Object.keys(value).filter(k => value[k] !== undefined).sort()
      .map(k => JSON.stringify(k) + ":" + stableStringify(value[k])).join(",") + "}";
  }
  return JSON.stringify(value ?? null);
}

const sameRecord = (a, b) => a === b || stableStringify(a) === stableStringify(b);

// Compare two registers and return the document writes needed to turn
// `prev` into `next`. `seqOf(collection, id)` returns the stored order number
// of an existing document (or undefined); `now` seeds order numbers for new ones.
export function diffRegister(prev, next, { seqOf = () => undefined, now = Date.now() } = {}) {
  const upserts = [];
  const deletes = [];
  for (const collection of COLLECTIONS) {
    const before = new Map((prev?.[collection] || []).map(item => [item.id, item]));
    const after = next?.[collection] || [];
    const seen = new Set();
    after.forEach((item, index) => {
      if (!item?.id) throw new Error("Every " + collection + " record needs an ID before it can sync.");
      if (seen.has(item.id)) throw new Error("Duplicate " + collection + " ID " + item.id + " cannot sync.");
      seen.add(item.id);
      const old = before.get(item.id);
      if (old && sameRecord(old, item)) return;
      const seq = seqOf(collection, item.id) ?? now * 1000 + index;
      upserts.push({ collection, id: item.id, data: { ...item, [SEQ_FIELD]: seq } });
    });
    for (const id of before.keys()) if (!seen.has(id)) deletes.push({ collection, id });
  }
  const settingsChanged = !sameRecord(prev?.settings ?? null, next?.settings ?? null);
  return { upserts, deletes, settings: settingsChanged ? (next?.settings ?? null) : undefined };
}

// Rebuild the register from per-collection document lists ({id, data}).
export function assembleRegister(docsByCollection, settings, defaultSettings) {
  const db = {};
  for (const collection of COLLECTIONS) {
    db[collection] = (docsByCollection[collection] || [])
      .slice()
      .sort((a, b) => (Number(a.data?.[SEQ_FIELD]) || 0) - (Number(b.data?.[SEQ_FIELD]) || 0) || String(a.id).localeCompare(String(b.id)))
      .map(({ id, data }) => {
        const { [SEQ_FIELD]: _ignored, ...record } = data || {};
        return { ...record, id: record.id ?? id };
      });
  }
  db.settings = settings ?? defaultSettings;
  return db;
}

export function isRegisterEmpty(db) {
  return COLLECTIONS.every(collection => !(db?.[collection]?.length));
}

export function countRecords(db) {
  return Object.fromEntries(COLLECTIONS.map(collection => [collection, db?.[collection]?.length || 0]));
}

// Firestore batches allow up to 500 operations; stay well under.
export function chunk(list, size = 400) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
