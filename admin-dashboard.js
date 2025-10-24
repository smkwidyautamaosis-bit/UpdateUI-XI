/*
 * Nama File: admin-dashboard.js
 * Deskripsi: Logika spesifik untuk halaman dashboard admin.
*/

document.addEventListener('DOMContentLoaded', () => {
    initializeAdminDashboard();
});

let isInitialLoad = true;
let notificationQueue = [];
let isNotifying = false;

function initializeAdminDashboard() {
    const today = getLocalDateString();
    
    db.collection('absensi').doc(today).collection('data')
      .orderBy('timestamp', 'desc')
      .onSnapshot(snapshot => {
        let allDocs = [];
        snapshot.docChanges().forEach(change => {
            if (change.type === 'added') {
                const data = change.doc.data();
                allDocs.push(data); // Tambahkan ke daftar untuk render tabel

                // Hanya proses notifikasi untuk data baru setelah load awal
                if (!isInitialLoad) {
                    notificationQueue.push(data);
                    processNotificationQueue();
                }
            }
        });

        // Setelah loop pertama, tandai bahwa load awal selesai
        if (isInitialLoad) {
            isInitialLoad = false;
        }

        // Render ulang tabel dengan semua data (termasuk yang lama)
        renderDailyRecapTable(snapshot.docs.map(doc => doc.data()));

    }, error => {
        console.error("Gagal memuat data real-time:", error);
        showToast('Gagal memuat data harian.', 'error');
    });

    const selesaiAbsensiBtn = document.getElementById('selesai-absensi-btn');
    if (selesaiAbsensiBtn) {
        selesaiAbsensiBtn.addEventListener('click', handleSelesaiAbsensi);
    }
}

function renderDailyRecapTable(docs) {
    const tableBody = document.getElementById('rekap-table-body');
    if (!tableBody) return;
    
    tableBody.innerHTML = '';
    if (docs.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Belum ada data absensi hari ini.</td></tr>';
        return;
    }
    docs.forEach(data => {
        const statusClass = data.status === 'Hadir (Telat)' ? 'status-telat' : 
                            data.status === 'Alpha' ? 'status-alpha' : 'status-hadir';
        const namaLink = `<a href="profil.html?nis=${data.nis}" class="nama-link">${data.nama || '-'}</a>`;

        tableBody.innerHTML += `
            <tr>
                <td>${data.nis || '-'}</td>
                <td>${namaLink}</td>
                <td>${(data.kelas || '').replace(/_/g, ' ')}</td>
                <td>${data.waktu || '-'}</td>
                <td><span class="status ${statusClass}">${data.status || 'Hadir'}</span></td>
            </tr>
        `;
    });
}


async function handleSelesaiAbsensi() {
    // Fungsi ini tetap sama
    if (!confirm("Apakah Anda yakin? Siswa yang belum hadir akan dikirim ke halaman konfirmasi untuk ditinjau.")) {
        return;
    }
    showToast("Mengirim siswa untuk dikonfirmasi...", "info");
    const today = getLocalDateString();
    const batch = db.batch();
    let pendingCount = 0;
    try {
        const attendedSnapshot = await db.collection('absensi').doc(today).collection('data').get();
        const attendedNis = new Set(attendedSnapshot.docs.map(doc => doc.id));
        
        const pendingSnapshot = await db.collection('pending_confirmations').where('tanggal', '==', today).get();
        const alreadyPendingNis = new Set(pendingSnapshot.docs.map(doc => doc.data().nis));

        for (const kelas of window.KELAS_LIST) {
            const allSiswaSnapshot = await db.collection('siswa').doc(kelas).collection('data').get();
            allSiswaSnapshot.forEach(doc => {
                const siswa = doc.data();
                if (!attendedNis.has(siswa.nis) && !alreadyPendingNis.has(siswa.nis)) {
                    const pendingRecord = {
                        nis: siswa.nis, nama: siswa.nama, kelas: siswa.kelas,
                        tanggal: today, status: 'pending'
                    };
                    const docRef = db.collection('pending_confirmations').doc(`${today}_${siswa.nis}`);
                    batch.set(docRef, pendingRecord);
                    pendingCount++;
                }
            });
        }
        if (pendingCount > 0) {
            await batch.commit();
            showToast(`${pendingCount} siswa berhasil dikirim ke halaman Konfirmasi.`, "success");
        } else {
            showToast("Tidak ada siswa baru yang perlu dikonfirmasi.", "info");
        }
    } catch (error) {
        console.error("Gagal mengirim siswa untuk konfirmasi:", error);
        showToast("Terjadi kesalahan. Cek konsol.", "error");
    }
}


// --- SISTEM ANTRIAN NOTIFIKASI ---
function processNotificationQueue() {
    if (isNotifying || notificationQueue.length === 0) {
        return;
    }
    isNotifying = true;
    const data = notificationQueue.shift();
    showRealtimeNotification(data, () => {
        isNotifying = false;
        processNotificationQueue();
    });
}

function showRealtimeNotification(data, callback) {
    const notifElement = document.getElementById('realtime-notification');
    const notifText = document.getElementById('notif-text');
    const notifDetails = document.getElementById('notif-details');

    if (!notifElement || !notifText || !notifDetails) return;

    notifText.textContent = data.nama;
    notifDetails.textContent = `Kelas ${data.kelas.replace(/_/g, ' ')} - ${data.waktu}`;
    
    notifElement.classList.add('show');
    
    speakText(`Selamat datang di Smk Widya Utama, ${data.nama}`, () => {
        setTimeout(() => {
            notifElement.classList.remove('show');
            if (callback) callback();
        }, 2000); // Tunggu 2 detik setelah suara selesai sebelum hide
    });
}

function speakText(text, callback) {
    if (!('speechSynthesis' in window)) {
        if (callback) callback();
        return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'id-ID';
    utterance.rate = 0.95;
    
    utterance.onend = () => {
        if (callback) callback();
    };
    
    const speakNow = () => {
        const voices = window.speechSynthesis.getVoices();
        let selectedVoice = voices.find(voice => voice.lang === 'id-ID');
        if (selectedVoice) utterance.voice = selectedVoice;
        window.speechSynthesis.speak(utterance);
    };

    if (window.speechSynthesis.getVoices().length > 0) {
        speakNow();
    } else {
        window.speechSynthesis.onvoiceschanged = speakNow;
    }
}

