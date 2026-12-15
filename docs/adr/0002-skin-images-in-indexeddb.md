# Skin images live in IndexedDB, skin records stay in storage.local

Custom skins carry two uploaded images each, a banner and a cover, up to 5 MB apiece, and a user can keep 50 custom skins. Stored as base64 in `storage.local`, the worst case is about 667 MB, far past Chrome's 10 MB quota. We decided to split storage: each skin's name, color scheme and image ids stay in `storage.local`, and the images themselves are stored as raw `Blob`s in IndexedDB, keyed by image id. Images are never changed in place; a new upload gets a new id, so a change to the skin record in `storage.local` is what tells open pages to reload.

## Considered options

- **Everything in `storage.local` at 64 KB per image.** Fits the quota without new permissions, but rules out animated banners and most photos, and base64 adds a third to every image.
- **Everything in `storage.local` with `unlimitedStorage`.** One storage system, but every read of the skin list drags every image through JSON.

## Consequences

- The extension requests `unlimitedStorage`, so that Firefox does not treat the IndexedDB data as storage it may evict.
- Deleting a skin must delete its images from IndexedDB as well, or they are orphaned.
- Skin export files embed the images as base64 data URLs and have their own size limit of 15 MB, separate from the 1 MiB limit for preset files.
