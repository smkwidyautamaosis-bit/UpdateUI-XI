/*
 * Nama File: pengaturan-lokasi.js
 * Deskripsi: Logika untuk halaman pengaturan lokasi sekolah oleh Admin.
*/

document.addEventListener('DOMContentLoaded', () => {
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'admin') {
        window.location.href = 'login.html';
        return;
    }

    loadCurrentSettings();

    const form = document.getElementById('location-form');
    form.addEventListener('submit', saveSettings);

    const getLocationBtn = document.getElementById('get-location-btn');
    getLocationBtn.addEventListener('click', autoFillLocation);
});

async function loadCurrentSettings() {
    try {
        const docRef = db.collection('settings').doc('school_location');
        const doc = await docRef.get();
        if (doc.exists) {
            const data = doc.data();
            document.getElementById('latitude-input').value = data.latitude || '';
            document.getElementById('longitude-input').value = data.longitude || '';
            document.getElementById('radius-input').value = data.radius || 50;
        }
    } catch (error) {
        showToast("Gagal memuat pengaturan saat ini.", "error");
    }
}

async function saveSettings(e) {
    e.preventDefault();
    const latitude = parseFloat(document.getElementById('latitude-input').value);
    const longitude = parseFloat(document.getElementById('longitude-input').value);
    const radius = parseInt(document.getElementById('radius-input').value, 10);

    if (isNaN(latitude) || isNaN(longitude) || isNaN(radius)) {
        showToast("Semua kolom harus diisi dengan angka yang valid.", "error");
        return;
    }

    try {
        const docRef = db.collection('settings').doc('school_location');
        await docRef.set({
            latitude: latitude,
            longitude: longitude,
            radius: radius
        });
        showToast("Pengaturan lokasi berhasil disimpan!", "success");
    } catch (error) {
        showToast("Gagal menyimpan pengaturan.", "error");
    }
}

function autoFillLocation() {
    if (!navigator.geolocation) {
        showToast("Browser Anda tidak mendukung Geolocation.", "error");
        return;
    }

    showToast("Mendapatkan lokasi saat ini...", "info");
    navigator.geolocation.getCurrentPosition(
        (position) => {
            document.getElementById('latitude-input').value = position.coords.latitude;
            document.getElementById('longitude-input').value = position.coords.longitude;
            showToast("Lokasi berhasil didapatkan!", "success");
        },
        () => {
            showToast("Gagal mendapatkan lokasi. Pastikan Anda memberikan izin.", "error");
        },
        { enableHighAccuracy: true }
    );
}

