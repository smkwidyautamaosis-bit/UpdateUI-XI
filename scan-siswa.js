/*
 * Nama File: scan-siswa.js
 * Deskripsi: Logika untuk halaman scan absensi oleh siswa.
 * Versi: 2.4 (Default ke Kamera Belakang)
*/

// --- PENGATURAN PENTING ---
const SCHOOL_COORDINATES = {
    latitude: -7.002952775091485,
    longitude: 107.62314415727063
};
const MAX_RADIUS_METERS = 100;
// --- AKHIR PENGATURAN ---

let html5QrcodeScanner;
let isProcessingScan = false;

document.addEventListener('DOMContentLoaded', function() {
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'siswa') {
        window.location.href = 'login.html';
        return;
    }

    document.getElementById('student-name').textContent = user.name || 'Siswa';
    document.getElementById('student-class').textContent = (user.kelas || 'Belum ada kelas').replace(/_/g, ' ');

    const qrReaderElement = document.getElementById("qr-reader");
    if (qrReaderElement) {
        // --- PERUBAHAN DI SINI ---
        // Menambahkan konfigurasi untuk preferensi kamera
        const config = { 
            fps: 10, 
            qrbox: { width: 250, height: 250 },
            // Menambahkan preferensi kamera belakang
            // facingMode: "environment" -> Kamera belakang
            // facingMode: "user" -> Kamera depan
            defaultCameraConstraints: { // Opsi yang lebih modern
                 facingMode: "environment" 
            }
        };
        // Melewati config saat inisialisasi
        html5QrcodeScanner = new Html5QrcodeScanner("qr-reader", config, false);
        // --- AKHIR PERUBAHAN ---
    }

    const startScanBtn = document.getElementById('start-scan-btn');
    if (startScanBtn) {
        startScanBtn.addEventListener('click', () => {
            const scanContainer = document.getElementById('scan-container');
            const statusContainer = document.getElementById('status-container');

            scanContainer.style.display = 'block';
            startScanBtn.style.display = 'none';
            statusContainer.innerHTML = `<p class="status-text">Arahkan kamera ke QR Code sekolah...</p>`;

            // Render scanner (sekarang menggunakan config yang sudah diset)
            html5QrcodeScanner.render(onScanSuccess, onScanFailure);
        });
    }
});


function onScanFailure(error) {
    // Bisa digunakan untuk logging atau menampilkan pesan jika perlu
    // console.warn(`QR error = ${error}`);
}

async function onScanSuccess(decodedText) {
    if (isProcessingScan) return;
    isProcessingScan = true;
    try {
        await html5QrcodeScanner.pause(true); // Jeda scanner saat memproses
    } catch (e) {
        console.warn("Gagal menjeda scanner:", e);
    }


    const statusContainer = document.getElementById('status-container');
    const updateStatus = (message, isError = false) => {
        statusContainer.innerHTML = `<p class="status-text ${isError ? 'error' : ''}">${message}</p>`;
    };

    try {
        updateStatus("QR Terdeteksi. Memvalidasi...");
        if (decodedText !== SCHOOL_QR_CODE_CONTENT) { // SCHOOL_QR_CODE_CONTENT dari main.js
            throw new Error("QR Code tidak valid. Pastikan Anda memindai QR absensi sekolah.");
        }

        const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
        const today = getLocalDateString();
        const attendanceRef = db.collection('absensi').doc(today).collection('data').doc(user.nis);

        updateStatus("Memeriksa riwayat absensi hari ini...");
        const attendanceDoc = await attendanceRef.get();
        if (attendanceDoc.exists) {
            throw new Error("Anda sudah melakukan absensi hari ini.");
        }

        updateStatus("Memvalidasi lokasi Anda...");
        const currentLocation = await getCurrentLocation();
        const distance = calculateDistance(SCHOOL_COORDINATES, currentLocation);

        updateStatus(`Jarak Anda dari sekolah: ${distance.toFixed(0)} meter.`);

        if (distance > MAX_RADIUS_METERS) {
            throw new Error(`Anda berada ${distance.toFixed(0)} meter dari sekolah. Absensi hanya bisa dilakukan dalam radius ${MAX_RADIUS_METERS} meter.`);
        }

        updateStatus("Lokasi valid. Menyimpan data absensi...");
        const now = new Date();
        const lateThreshold = new Date();
        lateThreshold.setHours(6, 30, 0, 0);
        const status = now > lateThreshold ? 'Hadir (Telat)' : 'Hadir';

        const attendanceRecord = {
            nis: user.nis,
            nama: user.name,
            kelas: user.kelas,
            status: status,
            waktu: now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            timestamp: firebase.firestore.FieldValue.serverTimestamp(),
            metode: 'qr_siswa_gps',
            lokasi: {
                latitude: currentLocation.latitude,
                longitude: currentLocation.longitude,
                jarak: Math.round(distance)
            }
        };

        await attendanceRef.set(attendanceRecord);

        updateStatus(`Absensi berhasil! Selamat datang, ${user.name}.`);
        html5QrcodeScanner.clear().catch(e => console.error("Gagal membersihkan scanner:", e)); // Hentikan scanner setelah sukses
        document.getElementById('scan-container').style.display = 'none';
        // Tambahkan tombol untuk scan ulang jika diperlukan
        const startScanBtn = document.getElementById('start-scan-btn');
        if (startScanBtn) {
            startScanBtn.textContent = 'Absensi Berhasil';
            startScanBtn.disabled = true; // Nonaktifkan tombol setelah berhasil
            startScanBtn.style.display = 'block'; // Tampilkan lagi tombolnya
            startScanBtn.style.backgroundColor = 'var(--success-color)'; // Beri warna hijau
        }


    } catch (error) {
        updateStatus(error.message, true);
        setTimeout(() => {
            // Cek status scanner sebelum resume
            if (html5QrcodeScanner && html5QrcodeScanner.getState() === Html5QrcodeScannerState.PAUSED) {
                 html5QrcodeScanner.resume();
            }
            updateStatus("Silakan coba pindai lagi...");
            isProcessingScan = false;
        }, 4000);
    }
}
