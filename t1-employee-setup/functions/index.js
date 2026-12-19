
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { setGlobalOptions } = require('firebase-functions/v2');

initializeApp();
setGlobalOptions({ region: 'asia-southeast2' });

// Menandai bahwa karyawan sudah mengganti password awal.
exports.completeEmployeePasswordChange = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Silakan login terlebih dahulu.');
  }

  const claims = request.auth.token || {};

  if (claims.role !== 'employee' || !claims.adminUid) {
    throw new HttpsError('permission-denied', 'Fungsi ini hanya untuk akun karyawan T1.');
  }

  if (claims.mustChangePassword !== true) {
    return { ok: true, alreadyCompleted: true };
  }

  const auth = getAuth();
  const user = await auth.getUser(request.auth.uid);
  const latest = user.customClaims || {};

  if (latest.role !== 'employee' || latest.adminUid !== claims.adminUid) {
    throw new HttpsError('permission-denied', 'Peran akun tidak cocok. Hubungi Admin.');
  }

  await auth.setCustomUserClaims(user.uid, {
    ...latest,
    role: 'employee',
    adminUid: claims.adminUid,
    mustChangePassword: false
  });

  return { ok: true };
});
