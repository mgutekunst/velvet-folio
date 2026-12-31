import type { Firestore } from 'firebase/firestore';

export const DELETE_BATCH_SIZE = 450;
const USER_COLLECTIONS = ['books', 'covers'] as const;

export async function deleteUserLibrary(db: Firestore, uid: string): Promise<void> {
  const { collection, getDocs, writeBatch } = await import('firebase/firestore');

  for (const collectionName of USER_COLLECTIONS) {
    const snapshot = await getDocs(collection(db, 'users', uid, collectionName));
    const docs = [...snapshot.docs];
    for (let start = 0; start < docs.length; start += DELETE_BATCH_SIZE) {
      const batch = writeBatch(db);
      for (const entry of docs.slice(start, start + DELETE_BATCH_SIZE)) {
        batch.delete(entry.ref);
      }
      await batch.commit();
    }
  }
}
