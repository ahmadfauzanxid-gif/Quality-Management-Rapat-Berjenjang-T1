
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { setGlobalOptions } = require('firebase-functions/v2');

initializeApp();

setGlobalOptions({
  region: 'asia-southeast2'
});

const auth = getAuth();
const db = getFirestore();

const ADMIN_UID = 'rZMa8JiXRxS6xhZHxPZveaEZLjD3';
const INITIAL_PASSWORD = '123456';

// Membuat akun karyawan sendiri berdasarkan ID Card terdaftar.
exports.createEmployeeAccount = onCall(async (request) => {
  const idCard = String(request.data?.idCard || '').trim();

  if (!/^\d{5,20}$/.test(idCard)) {
    throw new HttpsError(
      'invalid-argument',
      'ID Card tidak valid.'
    );
  }

  // Pastikan ID Card sudah terdaftar di Dashboard T1.
  const employeeRef = db
    .collection('dashboardT1')
    .doc(ADMIN_UID)
    .collection('employees');

  const employeeSnapshot = await employeeRef
    .where('idCard', '==', idCard)
    .limit(1)
    .get();

  if (employeeSnapshot.empty) {
    throw new HttpsError(
      'not-found',
      'ID Card belum terdaftar. Hubungi Admin.'
    );
  }

  const employee = employeeSnapshot.docs[0].data();
  const email = `${idCard}@karyawan-t1.firebaseapp.com`;

  try {
    const user = await auth.createUser({
      email,
      password: INITIAL_PASSWORD,
      displayName: employee.name || employee.nama || idCard
    });

    await auth.setCustomUserClaims(user.uid, {
      role: 'employee',
      adminUid: ADMIN_UID,
      mustChangePassword: true
    });

    return {
      ok: true,
      message: 'Akun karyawan berhasil dibuat.',
      idCard
    };

  } catch (error) {
    if (error.code === 'auth/email-already-exists') {
      throw new HttpsError(
        'already-exists',
        'Akun untuk ID Card ini sudah tersedia.'
      );
    }

    throw new HttpsError(
      'internal',
      'Gagal membuat akun karyawan.'
    );
  }
});

// Menandai bahwa karyawan sudah mengganti password awal.
exports.completeEmployeePasswordChange = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError(
      'unauthenticated',
      'Silakan login terlebih dahulu.'
    );
  }

  const claims = request.auth.token || {};

  if (
    claims.role !== 'employee' ||
    claims.adminUid !== ADMIN_UID
  ) {
    throw new HttpsError(
      'permission-denied',
      'Fungsi ini hanya untuk akun karyawan T1.'
    );
  }

  if (claims.mustChangePassword !== true) {
    return { ok: true, alreadyCompleted: true };
  }

  const user = await auth.getUser(request.auth.uid);
  const latest = user.customClaims || {};

  if (
    latest.role !== 'employee' ||
    latest.adminUid !== ADMIN_UID
  ) {
    throw new HttpsError(
      'permission-denied',
      'Peran akun tidak cocok.'
    );
  }

  await auth.setCustomUserClaims(user.uid, {
    ...latest,
    role: 'employee',
    adminUid: ADMIN_UID,
    mustChangePassword: false
  });

  return { ok: true };
});
