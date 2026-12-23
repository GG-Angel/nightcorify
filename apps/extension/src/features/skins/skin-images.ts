const databaseName = 'nightcorify';
const storeName = 'skinImages';

function settle<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.addEventListener('success', () => resolve(request.result));
    request.addEventListener('error', () => reject(request.error ?? new Error('IndexedDB request failed.')));
  });
}

let database: Promise<IDBDatabase> | undefined;

function forgetDatabase() {
  database = undefined;
}

function openDatabase(): Promise<IDBDatabase> {
  const request = indexedDB.open(databaseName, 1);
  request.addEventListener('upgradeneeded', () => request.result.createObjectStore(storeName));
  request.addEventListener('success', () => request.result.addEventListener('close', forgetDatabase));
  request.addEventListener('error', forgetDatabase);
  return settle(request);
}

async function withStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => Promise<T>): Promise<T> {
  database ??= openDatabase();
  const transaction = (await database).transaction(storeName, mode);
  const done = new Promise<void>((resolve, reject) => {
    transaction.addEventListener('complete', () => resolve());
    transaction.addEventListener('error', () => reject(transaction.error ?? new Error('IndexedDB write failed.')));
    transaction.addEventListener('abort', () => reject(transaction.error ?? new Error('IndexedDB write aborted.')));
  });
  const [result] = await Promise.all([work(transaction.objectStore(storeName)), done]);
  return result;
}

export function storeSkinImages(blobs: readonly Blob[]): Promise<string[]> {
  if (!blobs.length) {
    return Promise.resolve([]);
  }

  return withStore('readwrite', (store) =>
    Promise.all(blobs.map((blob) => settle(store.add(blob, crypto.randomUUID())).then(String))),
  );
}

export function loadSkinImage(id: string): Promise<Blob | undefined> {
  return withStore('readonly', async (store) => {
    const stored: unknown = await settle(store.get(id));
    return stored instanceof Blob ? stored : undefined;
  });
}

export function deleteSkinImages(ids: readonly string[]): Promise<void> {
  if (!ids.length) {
    return Promise.resolve();
  }

  return withStore('readwrite', async (store) => {
    await Promise.all(ids.map((id) => settle(store.delete(id))));
  });
}
