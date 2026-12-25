import { readFileSync } from 'node:fs';
import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Bytes,
  Firestore,
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  setDoc,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'demo-velvet-folio';

const validBook = {
  title: 'A Book',
  author: 'A. Writer',
  status: 'want-to-read',
  createdAt: Timestamp.fromMillis(1),
  updatedAt: Timestamp.fromMillis(2),
};

function coverImage(byteLength: number) {
  return Bytes.fromUint8Array(new Uint8Array(byteLength));
}

const validCover = {
  image: coverImage(3),
  updatedAt: Timestamp.fromMillis(3),
};

describe('Firestore rules', () => {
  let testEnvironment: RulesTestEnvironment;

  beforeAll(async () => {
    testEnvironment = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        host: '127.0.0.1',
        port: 8080,
        rules: readFileSync('firestore.rules', 'utf8'),
      },
    });
  });

  beforeEach(async () => {
    await testEnvironment.clearFirestore();
  });

  afterAll(async () => {
    await testEnvironment.cleanup();
  });

  function dbFor(uid: string): Firestore {
    return testEnvironment.authenticatedContext(uid).firestore();
  }

  function bookDoc(db: Firestore, uid = 'alice', bookId = 'book-1') {
    return doc(db, `users/${uid}/books/${bookId}`);
  }

  function coverDoc(db: Firestore, uid = 'alice', bookId = 'book-1') {
    return doc(db, `users/${uid}/covers/${bookId}`);
  }

  it('allows a signed-in user to read and write their own book', async () => {
    const db = dbFor('alice');
    await assertSucceeds(setDoc(bookDoc(db), validBook));
    await assertSucceeds(getDoc(bookDoc(db)));
  });

  it('allows a signed-in user to delete their own book and cover', async () => {
    const db = dbFor('alice');
    await assertSucceeds(setDoc(bookDoc(db), validBook));
    await assertSucceeds(setDoc(coverDoc(db), validCover));
    await assertSucceeds(deleteDoc(bookDoc(db)));
    await assertSucceeds(deleteDoc(coverDoc(db)));
  });

  it('rejects unauthenticated reads and writes', async () => {
    const db = testEnvironment.unauthenticatedContext().firestore();
    await assertFails(setDoc(bookDoc(db), validBook));
    await assertFails(getDoc(bookDoc(db)));
    await assertFails(setDoc(coverDoc(db), validCover));
  });

  it('rejects reading and writing another user library', async () => {
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      const adminDb = context.firestore();
      await setDoc(bookDoc(adminDb), validBook);
      await setDoc(coverDoc(adminDb), validCover);
    });

    const bobDb = dbFor('bob');
    await assertFails(getDoc(bookDoc(bobDb)));
    await assertFails(setDoc(bookDoc(bobDb), validBook));
    await assertFails(deleteDoc(bookDoc(bobDb)));
    await assertFails(getDoc(coverDoc(bobDb)));
    await assertFails(setDoc(coverDoc(bobDb), validCover));
    await assertFails(deleteDoc(coverDoc(bobDb)));
  });

  it('allows a signed-in user to read and write their own user document', async () => {
    const db = dbFor('alice');
    const userDoc = doc(db, 'users/alice');
    await assertSucceeds(setDoc(userDoc, { displayName: 'Alice' }));
    await assertSucceeds(getDoc(userDoc));
  });

  it('rejects another user writing the user document', async () => {
    const db = dbFor('bob');
    await assertFails(setDoc(doc(db, 'users/alice'), { displayName: 'Not Alice' }));
  });

  it('validates book title length', async () => {
    const db = dbFor('alice');
    await assertFails(setDoc(bookDoc(db), { ...validBook, title: '' }));
    await assertFails(setDoc(bookDoc(db), { ...validBook, title: '   ' }));
    await assertFails(setDoc(bookDoc(db), { ...validBook, title: 'x'.repeat(201) }));
    await assertSucceeds(setDoc(bookDoc(db), { ...validBook, title: 'x'.repeat(200) }));
  });

  it('validates optional author length and https cover URL', async () => {
    const db = dbFor('alice');
    await assertFails(setDoc(bookDoc(db), { ...validBook, author: 'x'.repeat(161) }));
    await assertFails(setDoc(bookDoc(db), { ...validBook, coverUrl: 'http://example.test/a.jpg' }));
    await assertSucceeds(
      setDoc(bookDoc(db), { ...validBook, coverUrl: 'https://example.test/a.jpg' }),
    );
  });

  it('validates book reading state and progress', async () => {
    const db = dbFor('alice');
    await assertFails(setDoc(bookDoc(db), { ...validBook, status: 'reading' }));
    await assertSucceeds(setDoc(bookDoc(db), { ...validBook, status: 'currently-reading' }));
    await assertSucceeds(setDoc(bookDoc(db), { ...validBook, status: 'read' }));

    await assertFails(setDoc(bookDoc(db), { ...validBook, totalPages: 0 }));
    await assertFails(setDoc(bookDoc(db), { ...validBook, currentPage: -1 }));
    await assertFails(
      setDoc(bookDoc(db), { ...validBook, currentPage: 251, totalPages: 250 }),
    );
    await assertSucceeds(
      setDoc(bookDoc(db), { ...validBook, currentPage: 250, totalPages: 250 }),
    );
  });

  it('rejects unknown book fields and missing required fields', async () => {
    const db = dbFor('alice');
    await assertFails(setDoc(bookDoc(db), { ...validBook, extra: true }));
    const { title: _title, ...missingTitle } = validBook;
    await assertFails(setDoc(bookDoc(db), missingTitle));
  });

  it('validates cover image type and 500 KB limit', async () => {
    const db = dbFor('alice');
    await assertFails(
      setDoc(coverDoc(db, 'alice', 'too-large'), {
        ...validCover,
        image: coverImage(500 * 1024 + 1),
      }),
    );
    await assertFails(
      setDoc(coverDoc(db, 'alice', 'not-bytes'), { ...validCover, image: 'not bytes' }),
    );
    await assertSucceeds(
      setDoc(coverDoc(db, 'alice', 'at-limit'), {
        ...validCover,
        image: coverImage(500 * 1024),
      }),
    );
  });
});
