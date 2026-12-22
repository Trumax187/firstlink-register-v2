import test from "node:test";
import assert from "node:assert/strict";
import { fitWithin, addPhotoRefs, canRemovePhotos, photoIds, photosInBackup, isPhotoRecord, MAX_PHOTOS, MAX_DATA_LENGTH } from "./photos.js";
import { diffRegister } from "../cloud/sync.js";
import { historyAction, HOME } from "../navigation.js";

const photo = id => ({ id, addedAt: "2026-12-22T10:00:00.000Z", thumb: "data:image/jpeg;base64,AA", data: "data:image/jpeg;base64,FULL" });

test("pictures shrink to fit without changing shape and are never enlarged", () => {
  assert.deepEqual(fitWithin(4000, 3000, 1280), { width: 1280, height: 960 });
  assert.deepEqual(fitWithin(3000, 4000, 1280), { width: 960, height: 1280 });
  assert.deepEqual(fitWithin(200, 100, 1280), { width: 200, height: 100 });
});

test("the collateral record keeps only the thumbnail, never the full picture", () => {
  const asset = addPhotoRefs({ id: "A1" }, [photo("P1")]);
  assert.equal(asset.photos[0].id, "P1");
  assert.equal("data" in asset.photos[0], false);
});

test("an item cannot exceed the photo limit", () => {
  const full = addPhotoRefs({ id: "A1" }, Array.from({ length: MAX_PHOTOS }, (_, i) => photo("P" + i)));
  assert.throws(() => addPhotoRefs(full, [photo("extra")]), /up to/);
});

test("photos are kept once the item has secured a loan, even a cleared one", () => {
  assert.equal(canRemovePhotos({ id: "A1" }, []), true);
  assert.equal(canRemovePhotos({ id: "A1" }, [{ id: "L1", collateralId: "A1", status: "CLEARED" }]), false);
});

test("backup restore accepts only valid photos that belong to the backup", () => {
  const data = { collateral: [addPhotoRefs({ id: "A1" }, [photo("P1")]), { id: "A2" }] };
  assert.deepEqual(photoIds(data), ["P1"]);
  const photos = [photo("P1"), photo("other"), { id: "P1", data: "https://example.com/x.jpg" }];
  assert.deepEqual(photosInBackup({ data, photos }).map(p => p.data), [photo("P1").data]);
  assert.deepEqual(photosInBackup({ data }), []); // backups made before photos existed
  assert.equal(isPhotoRecord({ id: "P", data: "data:image/jpeg;base64," + "A".repeat(MAX_DATA_LENGTH) }), false);
});

test("adding a photo syncs only that collateral record", () => {
  const prev = { customers: [{ id: "C1" }], collateral: [{ id: "A1" }, { id: "A2" }], loans: [], events: [] };
  const next = { ...prev, collateral: [addPhotoRefs(prev.collateral[0], [photo("P1")]), prev.collateral[1]] };
  assert.deepEqual(diffRegister(prev, next).upserts.map(u => u.id), ["A1"]);
});

test("Back closes a photo, then the item, before leaving the tab", () => {
  const list = { ...HOME, tab: "collateral" }, item = { ...list, asset: "A1" }, open = { ...item, photo: "P1" };
  assert.equal(historyAction({ screen: item, prev: list }, open), "push");
  assert.equal(historyAction({ screen: open, prev: item }, item), "back");
});
